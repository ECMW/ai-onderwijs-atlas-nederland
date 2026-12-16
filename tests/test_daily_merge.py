import copy
import unittest

from scripts.check_daily_merge import RUNS, screening_id, verify_pr, verify_screen


class DailyMergeTests(unittest.TestCase):
    def setUp(self):
        self.base, self.head = "b" * 40, "a" * 40
        self.status = {"sha": self.head, "state": "success", "statuses": [
            {"context": "Atlas broncontrole", "state": "success", "target_url": RUNS + "42"}]}
        self.run = {"workflowName": "Automatic contribution screening", "event": "workflow_run",
                    "status": "completed", "conclusion": "success", "headSha": self.base,
                    "jobs": [{"name": name, "conclusion": "success"} for name in ("resolve", "screen")]}
        self.pr = {
            "state": "OPEN", "isDraft": False, "isCrossRepository": False, "headRefOid": self.head,
            "headRefName": "agent/daily-atlas-2026-12-16", "baseRefName": "main", "baseRefOid": self.base,
            "mergeStateStatus": "CLEAN", "mergeable": "MERGEABLE", "reviewDecision": "",
            "labels": [{"name": "atlas:automation-checks-passed"}],
            "statusCheckRollup": [
                {"__typename": "CheckRun", "workflowName": name, "name": "validate",
                 "status": "COMPLETED", "conclusion": "SUCCESS"}
                for name in ("Atlas quality gate", "Validate contribution")
            ] + [{"__typename": "StatusContext", "context": "Atlas broncontrole", "state": "SUCCESS",
                  "targetUrl": RUNS + "42"}],
        }

    def check(self, pr):
        verify_pr(pr, self.base, self.head, "42")

    def test_only_the_completed_linked_screen_counts(self):
        self.assertEqual(screening_id(self.status, self.head), "42")
        verify_screen(self.run, self.base)
        self.check(self.pr)

    def test_two_green_validations_cannot_outrun_screening(self):
        with self.assertRaises(ValueError):
            self.check(dict(self.pr, statusCheckRollup=self.pr["statusCheckRollup"][:2]))
        for patch in ({"state": "pending"}, {"sha": self.base}, {"statuses": []},
                      {"statuses": [dict(self.status["statuses"][0], state="failure")]},
                      {"statuses": [dict(self.status["statuses"][0], target_url=RUNS.replace("ECMW", "other") + "42")]}):
            with self.subTest(patch=patch), self.assertRaises(ValueError):
                screening_id(dict(self.status, **patch), self.head)

    def test_unfinished_skipped_and_outdated_source_runs(self):
        for patch in ({"status": "in_progress"}, {"conclusion": "failure"}, {"headSha": self.head},
                      {"workflowName": "Validate contribution"}, {"jobs": self.run["jobs"][:1]},
                      {"jobs": [self.run["jobs"][0], {"name": "screen", "conclusion": "skipped"}]}):
            with self.subTest(patch=patch), self.assertRaises(ValueError):
                verify_screen(dict(self.run, **patch), self.base)

    def test_changes_after_validation_and_unrelated_runs_block_merge(self):
        for patch in ({"baseRefOid": "c" * 40}, {"headRefOid": "d" * 40}, {"isDraft": True},
                      {"isCrossRepository": True}, {"headRefName": "feature/other"}, {"labels": []},
                      {"mergeable": "UNKNOWN"}, {"reviewDecision": "REVIEW_REQUIRED"},
                      {"labels": self.pr["labels"] + [{"name": "atlas:needs-attention"}]}):
            with self.subTest(patch=patch), self.assertRaises(ValueError):
                self.check(dict(self.pr, **patch))
        for index, key, value in ((0, "conclusion", "FAILURE"), (1, "status", "IN_PROGRESS"),
                                  (1, "workflowName", "Atlas quality gate"), (2, "targetUrl", RUNS + "41")):
            changed = copy.deepcopy(self.pr)
            changed["statusCheckRollup"][index][key] = value
            with self.subTest(key=key), self.assertRaises(ValueError):
                self.check(changed)
