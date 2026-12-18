import copy
from contextlib import redirect_stderr, redirect_stdout
from io import StringIO
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from scripts import select_daily_records as daily
from scripts.contribution_quality import SourceCheck, review_records


def card(key, **overrides):
    return {
        "id": key, "title": f"Les {key}", "providerName": "Onderwijsinstituut",
        "recordType": "guidance", "description": "Les met vragen over de invloed van AI op het beoordelen van een bron.",
        "status": "available", "audiences": ["Docenten"], "sectors": ["VO"],
        "themes": ["AI-geletterdheid"], "lastVerified": "2026-12-18",
        "verificationStatus": "verified",
        "changeHistory": [{"date": "2026-12-18", "type": "added"}],
        "sourceUrls": [{"url": f"https://voorbeeld.nl/{key}", "sourceType": "official"}],
        **overrides,
    }


def fetched(url):
    if url.endswith("/fout"):
        return SourceCheck(url, False, 403, None, None, None, "")
    if url.endswith("/timeout"):
        raise TimeoutError
    return SourceCheck(url, True, 200, url, "text/html", "Les", "onderwijsinstituut")


class SelectionTests(unittest.TestCase):
    def select(self, records, base=None, hold=()):
        return daily.select_records(base or [], records, hold, fetched)

    def test_bad_source_does_not_block_independent_cards_or_weaken_final_gate(self):
        proposals = [card("goed"), card("fout"), card("timeout"), card("ook-goed")]
        original = copy.deepcopy(proposals)
        rows, result = self.select(proposals)
        self.assertEqual(rows, [proposals[0], proposals[3]])
        self.assertEqual(result["selected"], ["goed", "ook-goed"])
        self.assertEqual(set(result["held"]), {"fout", "timeout"})
        self.assertEqual(proposals, original)
        flags = {"source_loader": fetched, "trusted_automation": True}
        self.assertFalse(review_records([], proposals[:2], **flags)["eligible"])
        self.assertTrue(review_records([], rows, **flags)["eligible"])

    def test_failed_correction_preserves_old_card_and_history(self):
        base = [card("oud"), card("tweede")]
        changes = copy.deepcopy(base)
        for row in changes:
            row["changeHistory"].append({"date": "2026-12-18", "type": "updated"})
        changes[0]["sourceUrls"] = card("fout")["sourceUrls"]
        changes[1]["title"] = "Tweede, bijgewerkt"
        rows, result = self.select(changes, base)
        self.assertEqual(rows, [base[0], changes[1]])
        self.assertEqual(result["selected"], ["tweede"])
        self.assertEqual(list(result["held"]), ["oud"])

    def test_bad_dependency_and_redirect_are_never_published_alone(self):
        proposals = [
            card("volger", relatedIds=["kind"]), card("kind", parentIds=["fout"]),
            card("nieuw", organizationIds=["fout"]),
            card("dubbel", publicationExclusion={"duplicateOf": "fout"}),
            card("fout"), card("los", organizationIds=["externe-organisatie"]),
        ]
        rows, result = self.select(proposals)
        self.assertEqual(rows, proposals[-1:])
        self.assertEqual(len(result["held"]), 5)

    def test_keep_valid_cycle_together_and_keep_independent_parent(self):
        records = [card("eerste", childIds=["volgende"]), card("volgende", parentIds=["eerste"]),
                   card("fout", relatedIds=["goed"]), card("goed")]
        rows, result = self.select(records)
        self.assertEqual(rows, records[:2] + records[-1:])
        self.assertEqual(list(result["held"]), ["fout"])

    def test_hold_after_github_failure_does_not_trigger_a_blind_retry(self):
        records = [card("eerste", relatedIds=["tweede"]), card("tweede"), card("derde")]
        def only_third(url):
            self.assertEqual(url, "https://voorbeeld.nl/derde")
            return fetched(url)

        rows, result = daily.select_records([], records, ["tweede"], only_third)
        self.assertEqual(rows, records[2:])
        self.assertEqual(set(result["held"]), {"eerste", "tweede"})

    def test_five_valid_changes_per_request_and_the_rest_next(self):
        proposals = [card("fout")] + [card(f"les-{i}") for i in range(10)]
        rows, result = self.select(proposals)
        self.assertEqual(rows, proposals[1:6])
        self.assertEqual(result["next"], [r["id"] for r in proposals[6:]])
        final, second = self.select(proposals[6:], base=rows)
        self.assertEqual(final, proposals[1:])
        self.assertFalse(second["next"])
        self.assertFalse(review_records([], final, source_loader=fetched, trusted_automation=True)["eligible"])

    def test_connected_pair_waits_if_only_one_place_remains(self):
        proposals = [card(f"les-{i}") for i in range(4)]
        proposals.extend([card("links", relatedIds=["rechts"]), card("rechts", relatedIds=["links"]), card("los")])
        rows, result = self.select(proposals)
        self.assertEqual(rows, proposals[:4] + proposals[-1:])
        self.assertEqual(result["next"], ["links", "rechts"])

    def test_bad_fourth_link_holds_whole_record_and_cache_is_local(self):
        calls = []

        def observe(url):
            calls.append(url)
            return fetched(url)

        links = [card(key)["sourceUrls"][0] for key in ["links", "rechts", "boven", "fout"]]
        proposals = [card("los"), card("lees", sourceUrls=links), card("ook")]
        for n in (1, 2):
            rows, result = daily.select_records([], proposals, source_loader=observe)
            self.assertEqual(rows, [proposals[0], proposals[2]])
            self.assertIn("lees", result["held"])
            self.assertEqual(calls.count("https://voorbeeld.nl/los"), n)

    def test_repeated_id_or_invalid_hold_is_a_global_error(self):
        with self.assertRaises(ValueError):
            self.select([card("les"), card("les")])
        with self.assertRaises(ValueError):
            self.select([card("les")], hold=["bestaat-niet"])

    def test_same_source_and_bad_metadata_do_not_hide_another_card(self):
        a = card("a1")
        records = [a, card("a2", sourceUrls=a["sourceUrls"]), card("a3", sourceUrls=None),
                   card("a4", verificationStatus="needs_review"), card("a5")]
        rows, result = self.select(records)
        self.assertEqual(rows, [a, records[-1]])
        self.assertEqual(set(result["held"]), {"a2", "a3", "a4"})

    def test_all_held_means_no_change_or_implicit_removal(self):
        base = [card("basis")]
        rows, result = self.select([card("basis"), card("fout")], base)
        self.assertEqual(rows, base)
        self.assertEqual(result["unchanged"], ["basis"])
        self.assertEqual(result["selected"], [])
        self.assertEqual(list(result["held"]), ["fout"])

    def test_apply_refuses_wrong_or_dirty_worktree(self):
        for state in (["andere-basis"], ["basis", "achter"], ["basis", "basis", "M data/records.json"],
                      ["basis", "basis", "", "main"]):
            with self.subTest(state=state), patch.object(daily, "git", side_effect=state), self.assertRaises(ValueError):
                daily.require_base("basis", True)

    def test_cli_writes_only_selected_rows_after_second_base_check(self):
        with tempfile.TemporaryDirectory() as tmp:
            source = Path(tmp) / "voorstellen.json"
            dest = Path(tmp) / "records.json"
            source.write_text(json.dumps({"baseSha": "basis", "records": [card("goed"), card("fout")]}))
            clean = ["basis", "basis", "", "agent/daily-atlas-test"]
            select = daily.select_records
            for final in (["nieuwer"], clean):
                with patch.object(daily, "RECORDS", dest), patch.object(daily, "git", side_effect=clean + ["[]"] + final), \
                     patch.object(daily, "select_records", side_effect=lambda *a: select(*a, source_loader=fetched)), \
                     patch("sys.argv", ["select", str(source), "--apply"]), redirect_stdout(StringIO()), redirect_stderr(StringIO()):
                    code = daily.main()
                if final == clean:
                    self.assertEqual(code, 0)
                    self.assertEqual(json.loads(dest.read_text(encoding="utf-8")), [card("goed")])
                else:
                    self.assertEqual(code, 1)
                    self.assertFalse(dest.exists())
