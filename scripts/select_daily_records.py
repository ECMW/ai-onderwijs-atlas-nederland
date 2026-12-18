"""Selecteer lokaal onafhankelijke, controleerbare wijzigingen vóór de gegevens-PR."""

import argparse
from functools import cache
from http.client import HTTPException
import json
from pathlib import Path
import subprocess
import sys

if __package__:
    from . import contribution_quality as quality
else:
    import contribution_quality as quality

ROOT = Path(__file__).resolve().parents[1]
RECORDS = ROOT / quality.ALLOWED_CHANGED_FILE


def references(record):
    for field in ("relatedIds", "parentIds", "childIds", "organizationIds"):
        yield from record.get(field, [])
    exclusion = record.get("publicationExclusion")
    if exclusion and exclusion.get("duplicateOf"):
        yield exclusion["duplicateOf"]


def select_records(base, proposals, hold=(), source_loader=quality.check_source):
    """Houd de basis intact, ook bij een afgekeurde correctie. Volg de invoervolgorde."""
    original = {r["id"]: r for r in base}
    if len(original) != len(base) or quality.subject_field_errors(base):
        raise ValueError("Controleer eerst de integriteit van de basis.")
    if not isinstance(proposals, list) or not all(
        isinstance(r, dict) and isinstance(r.get("id"), str) and r["id"] for r in proposals
    ):
        raise ValueError("Verwacht een lijst voorstellen met elk een eigen id.")
    proposed = {r["id"]: r for r in proposals}
    if len(proposed) != len(proposals) or set(hold) - proposed.keys():
        raise ValueError("Dubbele voorstel-ID of onbekende uit te stellen ID.")
    changes = {key: r for key, r in proposed.items() if r != original.get(key)}
    selected = set()
    held = {}
    later = []

    @cache
    def load(url):
        # Eén waarneming per URL binnen deze selectie. De PR-controles lezen opnieuw.
        try:
            return source_loader(url)
        except (OSError, HTTPException) as exc:
            return quality.SourceCheck(url, False, None, None, None, None, "", type(exc).__name__)

    def group_for(key):
        pending = [key]
        group = set()
        while pending:
            current = pending.pop()
            if current in group or current not in changes:
                continue
            group.add(current)
            for record in (original.get(current, {}), changes[current]):
                pending.extend(references(record))
        return group

    def candidate(ids):
        result = original.copy()
        result.update((key, record) for key, record in changes.items() if key in ids)
        return list(result.values())

    def review(ids):
        owners = {}
        for key in ids:
            row = changes[key]
            if key in original:
                history = original[key].get("changeHistory", [])
                new = row.get("changeHistory", [])
                if not new or new[:len(history)] != history:
                    return [f"{key}: bewaar de bestaande wijzigingshistorie."]
            official = [s["url"] for s in row.get("sourceUrls", []) if s.get("sourceType") == "official"]
            for index, url in enumerate(official):
                if key not in original:
                    identity = (quality.canonical_url(url), row.get("recordType"))
                    owner = owners.setdefault(identity, key)
                    if owner != key:
                        return [f"{key} en {owner}: dezelfde officiële bron en hetzelfde type."]
                # De reguliere beoordelaar controleert de eerste drie officiële links.
                if index >= 3 and (not url.startswith("https://") or not load(url).reachable):
                    return [f"{key}: aanvullende officiële bron niet bereikbaar: {url}"]
        return quality.review_records(
            base, candidate(ids), [quality.ALLOWED_CHANGED_FILE],
            source_loader=load, trusted_automation=True,
        )["errors"]

    for key in changes:
        if key in selected:
            continue
        try:
            group = group_for(key)
            blocked = group.intersection(hold)
            if blocked:
                held[key] = ["Aangehouden na controle: " + ", ".join(sorted(blocked))]
                continue
            if len(group) > quality.MAX_RECORD_CHANGES:
                held[key] = ["Samenhangende wijzigingen passen niet in één gegevens-PR."]
                continue
            ids = sorted(selected | group)
            if len(ids) > quality.MAX_RECORD_CHANGES:
                later.append(key)
                continue
            errors = review(ids)
        except (TypeError, KeyError, AttributeError, IndexError, ValueError) as exc:
            errors = [f"Ongeldige recordstructuur bij {key}: {type(exc).__name__}"]
        if errors:
            held[key] = errors
        else:
            selected.update(ids)

    accepted = [key for key in changes if key in selected]
    if accepted and review(accepted):
        raise ValueError("Controle van de samengestelde selectie mislukt.")
    return candidate(accepted), {
        "selected": accepted, "held": held, "next": later,
        "unchanged": [key for key in proposed if key not in changes],
    }


def git(*args):
    return subprocess.check_output(["git", *args], cwd=ROOT, encoding="utf-8").strip()


def require_base(sha, apply):
    if not sha or git("rev-parse", "origin/main") != sha:
        raise ValueError("Vergelijk de voorstellen opnieuw met de actuele basis.")
    if apply and (git("rev-parse", "HEAD") != sha or git("status", "--porcelain")
                  or not git("branch", "--show-current").startswith("agent/daily-atlas-")):
        raise ValueError("Schrijven kan alleen in een schone dagelijkse werkboom op origin/main.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input", type=Path, help="Privébestand met baseSha en records")
    parser.add_argument("--hold", action="append", default=[], metavar="ID", help="Parkeer deze wijziging en afhankelijke wijzigingen")
    parser.add_argument("--apply", action="store_true", help="Zet alleen de selectie in data/records.json")
    args = parser.parse_args()
    try:
        job = json.loads(args.input.read_text(encoding="utf-8-sig"))
        if set(job) != {"baseSha", "records"}:
            raise ValueError("Alleen baseSha en records zijn toegestaan. Behandel voorstelbesluiten apart.")
        sha = job["baseSha"]
        require_base(sha, args.apply)
        base = json.loads(git("show", sha + ":" + quality.ALLOWED_CHANGED_FILE))
        rows, result = select_records(base, job["records"], args.hold)
        require_base(sha, args.apply)
        if args.apply and result["selected"]:
            RECORDS.write_text(json.dumps(rows, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print(json.dumps({"baseSha": sha, **result}, ensure_ascii=False, indent=2))
    except (OSError, ValueError, TypeError, KeyError, subprocess.SubprocessError) as exc:
        print(f"Geen selectie. {exc}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
