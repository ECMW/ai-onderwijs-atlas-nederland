"""Read-only preflight for an Atlas data commit and its linked GitHub screening."""

import argparse
import json
from pathlib import Path
import re
import subprocess
import sys

if __package__:
    from .contribution_quality import review_records
else:
    from contribution_quality import review_records

ROOT = Path(__file__).resolve().parents[1]
REPO = "ECMW/ai-onderwijs-atlas-nederland"
RUNS = f"https://github.com/{REPO}/actions/runs/"
VALIDATIONS = {"Atlas quality gate", "Validate contribution"}


def require(ok, message):
    if not ok:
        raise ValueError(message)


def read(*command):
    return subprocess.check_output(command, cwd=ROOT, encoding="utf-8", timeout=60).strip()


def preflight(base, head):
    """Use committed files, with the same scope and source checks as the trusted reviewer."""
    require(not read("git", "status", "--porcelain"), "De werkboom bevat wijzigingen.")
    require(read("git", "merge-base", base, head) == base, "Werk de kandidaat bij vanaf main.")
    files = read("git", "diff", "--no-renames", "--name-only", base, head).splitlines()

    def data(sha, name):
        return json.loads(read("git", "show", f"{sha}:data/{name}.json"))

    report = review_records(
        data(base, "records"), data(head, "records"), files, trusted_automation=True,
        base_decisions=data(base, "proposal-decisions"),
        candidate_decisions=data(head, "proposal-decisions"),
    )
    require(report["eligible"], "\n".join(report["errors"]))
    return report["addedIds"] + report["modifiedIds"]


def screening_id(status, head):
    require(status["sha"] == head and status["state"] == "success", "Commitstatus ontbreekt of is niet groen.")
    sources = [s for s in status["statuses"] if s["context"] == "Atlas broncontrole"]
    require(len(sources) == 1 and sources[0]["state"] == "success", "Atlas broncontrole ontbreekt of is niet groen.")
    match = re.fullmatch(re.escape(RUNS) + r"([1-9]\d*)", sources[0]["target_url"] or "")
    require(match, "De broncontrole verwijst niet naar een Atlas-run.")
    return match[1]


def verify_screen(run, base):
    # workflow_run runs on the default branch. The commit status links the candidate to this run.
    require(run["workflowName"] == "Automatic contribution screening" and run["event"] == "workflow_run"
            and run["headSha"] == base and run["status"] == "completed" and run["conclusion"] == "success",
            "De gekoppelde broncontrole is nog niet geslaagd op de actuele basis.")
    jobs = {job["name"]: job["conclusion"] for job in run["jobs"]}
    require(jobs.get("resolve") == jobs.get("screen") == "success", "De inhoudelijke broncontrole is niet afgerond.")


def verify_pr(pr, base, head, run_id):
    require(pr["state"] == "OPEN" and pr["isDraft"] is False and pr["isCrossRepository"] is False
            and pr["headRefName"].startswith("agent/daily-atlas-") and pr["headRefOid"] == head
            and pr["baseRefName"] == "main" and pr["baseRefOid"] == base, "Onjuiste PR, kandidaat of hoofdbranch.")
    require(pr["mergeable"] == "MERGEABLE" and pr["mergeStateStatus"] == "CLEAN"
            and pr["reviewDecision"] in ("", "APPROVED"), "Samenvoegen is geblokkeerd of nog onzeker.")
    labels = {label["name"] for label in pr["labels"]}
    require("atlas:automation-checks-passed" in labels and "atlas:needs-attention" not in labels,
            "Het resultaat van de controle ontbreekt of vraagt beoordeling.")
    validations = set()
    linked = False
    for check in pr["statusCheckRollup"]:
        if check["__typename"] == "CheckRun":
            require(check["status"] == "COMPLETED" and check["conclusion"] == "SUCCESS",
                    f"Controle {check['name']} is nog niet geslaagd.")
            if check["name"] == "validate":
                validations.add(check["workflowName"])
        else:
            require(check["__typename"] == "StatusContext" and check["state"] == "SUCCESS",
                    "Onbekende of onvoltooide commitstatus.")
            if check["context"] == "Atlas broncontrole":
                linked = check["targetUrl"] == RUNS + run_id
    require(VALIDATIONS <= validations and linked, "De twee validaties of dezelfde broncontrole ontbreken op de PR.")


def github_check(number, base, head):
    def gh(*args):
        return json.loads(read("gh", *args))

    run_id = screening_id(gh("api", f"repos/{REPO}/commits/{head}/status"), head)
    verify_screen(gh("run", "view", run_id, "--repo", REPO, "--json",
                     "workflowName,event,headSha,status,conclusion,jobs"), base)
    read("gh", "pr", "checks", number, "--repo", REPO, "--required")
    pr = gh("pr", "view", number, "--repo", REPO, "--json",
            "state,isDraft,isCrossRepository,headRefName,headRefOid,baseRefName,baseRefOid,"
            "mergeable,mergeStateStatus,reviewDecision,labels,statusCheckRollup")
    verify_pr(pr, base, head, run_id)
    print(f"PR #{number} · {RUNS}{run_id}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("number", nargs="?", type=int, help="Nummer van de eigen dagelijkse gegevens-PR")
    parser.add_argument("--local", action="store_true", help="Alleen broncontrole vóór push, geen mergebesluit")
    args = parser.parse_args()
    if args.local == (args.number is not None):
        parser.error("Kies --local of een PR-nummer.")
    try:
        base = read("git", "rev-parse", "origin/main")
        head = read("git", "rev-parse", "HEAD")
        records = preflight(base, head)
        if not args.local:
            github_check(str(args.number), base, head)
        require(read("git", "rev-parse", "HEAD") == head and not read("git", "status", "--porcelain"),
                "De kandidaat is tijdens de controle gewijzigd.")
        print("Alleen lokaal getoetst." if args.local else "GitHub en broncontrole geslaagd.",
              head, "op basis van", base, ", ".join(records))
    except (ValueError, KeyError, TypeError, OSError, subprocess.SubprocessError) as exc:
        print(f"Niet samenvoegen. {exc}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
