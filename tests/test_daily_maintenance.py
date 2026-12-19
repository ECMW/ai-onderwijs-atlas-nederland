import json
import sys
import unittest
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

from maintenance_core import classify, source_due
from maintenance_normalize import FetchResult, fold, normalize_html
from maintenance_proposals import active_proposals, proposals_for_event
from maintenance_validation import enrich, validate, enrich_and_validate
from maintenance_reporting import build_daily_report, daily_report_markdown, proposal_markdown


class DailyMaintenanceTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.config = json.loads((ROOT / "config/maintenance.json").read_text(encoding="utf-8"))
        cls.pages = json.loads((ROOT / "tests/fixtures/maintenance/pages.json").read_text(encoding="utf-8"))

    def setUp(self):
        self.source = {"id": "source-test", "name": "Test", "owner": "Test",
                       "baseUrl": "https://example.test/aanbod", "sourceRole": "primary",
                       "trustLevel": "official", "organizationId": "org-test",
                       "allowedRecordTypes": ["training"]}

    def result(self, page, status=200, final="https://example.test/aanbod"):
        return FetchResult(True, status, final, self.pages[page])

    def baseline(self):
        event, state = classify(self.source, {}, self.result("base"), self.config)
        self.assertEqual("NEW", event["type"])
        return state

    def test_01_new_listing_creates_add_proposal(self):
        state = self.baseline()
        event, _ = classify(self.source, state, self.result("new_item"), self.config)
        proposals = proposals_for_event(self.source, event, [], self.config)
        self.assertTrue(any(p["action"] == "add" for p in proposals))

    def test_02_material_change_updates_matching_record(self):
        state = self.baseline()
        event, _ = classify(self.source, state, self.result("new_item"), self.config)
        records = [{"id": "training-ai", "title": "Training AI-geletterdheid",
                    "sourceUrls": [{"label": "Official", "url": "https://example.test/training",
                                    "sourceType": "official"}]}]
        proposals = proposals_for_event(self.source, event, records, self.config)
        self.assertTrue(any(p["action"] == "update" and p["target"] == "training-ai" for p in proposals))
        enrich_and_validate(proposals)

    def test_03_formatting_only_is_ignored(self):
        state = self.baseline()
        event, _ = classify(self.source, state, self.result("same_cosmetic"), self.config)
        self.assertEqual("NO_CHANGE", event["type"])

    def test_new_call_url_with_identical_listing_text_reaches_review(self):
        source = dict(self.source, allowedRecordTypes=["subsidy", "funding_call"])

        def listing(round_id):
            page = self.result("base")
            link = f'<a href="/calls/{round_id}">Subsidie voor onderwijsinnovatie</a>'
            page.body = page.body.replace("</main>", link + "</main>")
            return page

        _, baseline = classify(source, {}, listing("eerste-ronde"), self.config)
        event, state = classify(source, baseline, listing("tweede-ronde"), self.config)
        self.assertEqual("CHANGED", event["type"])
        self.assertEqual([], event["removedUnits"])
        proposals = enrich_and_validate(proposals_for_event(source, event, [], self.config))
        self.assertEqual(["https://example.test/calls/tweede-ronde"], [p["target"] for p in proposals])
        self.assertFalse(proposals[0]["publicationAllowed"])
        repeated, _ = classify(source, state, listing("tweede-ronde"), self.config)
        self.assertEqual([], repeated["addedUnits"])
        self.assertEqual(["https://example.test/calls/eerste-ronde"], [u["url"] for u in repeated["removedUnits"]])

    def test_04_deadline_change_has_high_priority_proposal(self):
        state = self.baseline()
        event, _ = classify(self.source, state, self.result("deadline_changed"), self.config)
        proposals = proposals_for_event(self.source, event, [], self.config)
        self.assertTrue(event["deadlineChanged"])
        self.assertIn("Deadline", proposals[0]["title"])
        enriched = enrich(proposals[0])
        self.assertIsNone(enriched["targetRecordId"])
        self.assertTrue(enriched["oldValues"]["deadlineFacts"])
        self.assertTrue(enriched["proposedValues"]["deadlineFacts"])
        enrich_and_validate(proposals)

    def test_listing_absence_needs_verification_and_keeps_proposal_identity(self):
        unit = {"url": "https://example.test/ai", "label": "AI"}
        event = {"type": "CHANGED", "actionable": True, "detectedAt": "2026-11-21T00:00:00Z",
                 "removedUnits": [unit]}
        record = {"id": "ai", "title": "AI", "sourceUrls": [unit]}
        original = proposals_for_event(self.source, event, [record], self.config)[0]
        report = build_daily_report([event], enrich_and_validate([original.copy()]))
        self.assertEqual(1, report["summary"]["researchQueueSize"])
        self.assertEqual([], report["timeSensitive"])
        self.assertEqual(original["id"], report["priorityVerification"][0]["proposalId"])

    def test_deadline_clock_changes_from_both_old_and_current_snapshots(self):
        def fetch(deadline):
            result = self.result("base")
            result.body = result.body.replace("12 juni 2026", deadline)
            return result

        for legacy in (True, False):
            with self.subTest(legacy=legacy):
                _, state = classify(self.source, {}, fetch("12 juni 2026 om 14.00 uur (CEST)"), self.config)
                if legacy:
                    state["snapshot"]["deadlineFacts"][0].pop("deadlineTime")
                event, state = classify(self.source, state, fetch("12 juni 2026, 12:00 CEST"), self.config)
                self.assertEqual("CHANGED", event["type"])
                self.assertTrue(event["deadlineChanged"])
                self.assertEqual("12:00 CEST", event["current"]["deadlineFacts"][0]["deadlineTime"])
                event, _ = classify(self.source, state, fetch("12 juni 2026, 12:00 CET"), self.config)
                self.assertTrue(event["deadlineChanged"])

    def test_equivalent_clocks_markup_and_unrelated_times_are_not_deadline_changes(self):
        for before, after in [
            (" at 2:00 p.m. GMT", " om <strong>14.00</strong> uur UTC"),
            (" om 14 uur CET", " at 2 PM (CET)"),
            (" at 2 pm GMT+1", " 14:00 UTC+01:00"),
            (". Webinar om 14:00", ". Webinar om 12:00"),
            ("</p><p>14:00 webinar", "</p><p>12:00 webinar"),
        ]:
            with self.subTest(before=before, after=after):
                old, new = self.result("base"), self.result("base")
                old.body = old.body.replace("12 juni 2026", "24 November 2026" + before)
                new.body = new.body.replace("12 juni 2026", "24 November 2026" + after)
                _, state = classify(self.source, {}, old, self.config)
                event, _ = classify(self.source, state, new, self.config)
                self.assertEqual("NO_CHANGE", event["type"])

    def test_media_literacy_deadline_keeps_inline_clock_and_stops_at_block_boundaries(self):
        for suffix, expected in [
            (" | 17:00 uur", "17:00"),
            (" <span>|</span> <b>17:00</b> uur", "17:00"),
            (", <span>17u00</span>", "17:00"),
            ("</p><p>17:00 uur", ""),
            (" |</p><p><b>17:00</b> uur", ""),
        ]:
            with self.subTest(suffix=suffix):
                snapshot = normalize_html(f"<p>Deadline: 20 januari 2027{suffix}</p>",
                                          self.source["baseUrl"], self.config)
                self.assertEqual([("20 januari 2027", expected)],
                                 [(d["dateText"], d["deadlineTime"]) for d in snapshot["deadlineFacts"]])

    def test_ctl_application_window_drives_review_when_date_or_clock_changes(self):
        for label in ("Aanvraagperiode", "U kunt subsidie aanvragen van"):
            with self.subTest(label=label):
                base = self.result("base")
                base.body = base.body.replace("Deadline 12 juni 2026",
                                              f"{label} 5 tot en met 30 oktober 2026 om 16.00 uur")
                _, state = classify(self.source, {}, base, self.config)
                for replacement in ("29 oktober 2027 om 16.00", "30 oktober 2026 om 15.30"):
                    revised = self.result("base")
                    revised.body = base.body.replace("30 oktober 2026 om 16.00", replacement)
                    event, _ = classify(self.source, state, revised, self.config)
                    self.assertTrue(event["deadlineChanged"])
                    self.assertTrue(event["actionable"])
                    self.assertEqual("update", proposals_for_event(self.source, event, [], self.config)[0]["action"])

    def test_french_application_portal_signals_a_midnight_deadline_change(self):
        old, new = self.result("base"), self.result("base")
        old.body = old.body.replace("<p>Deadline 12 juni 2026</p>",
                                    "<p>Lancement : 20/10/2026 à 11h53</p><h2>Clôture</h2><p>22/01/2027 à 00h00</p>")
        new.body = old.body.replace("00h00", "12h00")
        _, state = classify(self.source, {}, old, self.config)
        self.assertEqual([("22/01/2027", "00:00")], [(d["dateText"], d["deadlineTime"]) for d in state["snapshot"]["deadlineFacts"]])
        event, _ = classify(self.source, state, new, self.config)
        self.assertTrue(event["deadlineChanged"])
        self.assertEqual("12:00", event["current"]["deadlineFacts"][0]["deadlineTime"])

    def test_european_call_timeline_with_english_month_and_trailing_label(self):
        snapshot = normalize_html("<p>13 May 2027</p><p>Deadline for applicants</p>",
                                  self.source["baseUrl"], self.config)
        self.assertEqual(["13 may 2027"], [fact["dateText"] for fact in snapshot["deadlineFacts"]])

    def test_legacy_date_without_clock_evidence_is_baselined_once(self):
        state = self.baseline()
        state["snapshot"]["deadlineFacts"][0].pop("deadlineTime")
        with_time = self.result("base")
        with_time.body = with_time.body.replace("12 juni 2026", "12 juni 2026 <b>14:00</b>")
        event, state = classify(self.source, state, with_time, self.config)
        self.assertEqual("NO_CHANGE", event["type"])
        self.assertEqual("14:00", state["snapshot"]["deadlineFacts"][0]["deadlineTime"])
        event, _ = classify(self.source, state, self.result("base"), self.config)
        self.assertTrue(event["deadlineChanged"])

    def test_closed_prior_year_deadlines_only_leave_urgent_queue_if_all_are_historical(self):
        old = {"dateText": "13 mei 2025", "context": "sluitingsdatum 13 mei 2025 status gesloten"}
        for after, urgent in [([], False), ([dict(old, dateText="14 januari 2027")], True),
                              ([dict(old, context="status onbekend")], True)]:
            with self.subTest(after=after):
                event = {"type": "CHANGED", "actionable": True, "detectedAt": "2026-11-21T00:00:00Z",
                         "deadlineChanged": True, "previous": {"deadlineFacts": [old]},
                         "current": {"deadlineFacts": after}}
                proposals = enrich_and_validate(proposals_for_event(self.source, event, [], self.config))
                report = build_daily_report([event], proposals)
                self.assertEqual(1, report["summary"]["needsExtraVerification"])
                self.assertEqual(urgent, bool(report["timeSensitive"]))
                self.assertEqual(not urgent, bool(report["priorityVerification"]))

    def test_05_temporary_unreachable_preserves_snapshot(self):
        state = self.baseline()
        event, after = classify(self.source, state, FetchResult(False, 0, self.source["baseUrl"], error="timeout"), self.config)
        self.assertEqual("UNREACHABLE", event["type"])
        self.assertFalse(event["actionable"])
        self.assertEqual(state["snapshot"], after["snapshot"])

    def test_06_repeated_404_becomes_removed(self):
        state = self.baseline()
        for expected in ("UNREACHABLE", "UNREACHABLE", "REMOVED"):
            event, state = classify(self.source, state, FetchResult(False, 404, self.source["baseUrl"], error="HTTP 404"), self.config)
            self.assertEqual(expected, event["type"])

    def test_06b_removed_link_requires_two_successful_confirmations(self):
        state = self.baseline()
        first, state = classify(self.source, state, self.result("link_removed"), self.config)
        self.assertEqual("NO_CHANGE", first["type"])
        second, _ = classify(self.source, state, self.result("link_removed"), self.config)
        self.assertEqual("CHANGED", second["type"])
        self.assertEqual("https://example.test/handreiking", second["removedUnits"][0]["url"])

    def test_07_layout_collapse_is_source_changed(self):
        state = self.baseline()
        event, after = classify(self.source, state, self.result("collapsed"), self.config)
        self.assertEqual("SOURCE_CHANGED", event["type"])
        self.assertEqual(state["snapshot"], after["snapshot"])
        self.assertEqual(1, after["consecutiveStructuralFailures"])

    def test_08_possible_duplicate_is_reported(self):
        state = self.baseline()
        event, _ = classify(self.source, state, self.result("new_item"), self.config)
        records = [{"id": "existing", "title": "Training AI-geletterdheid", "sourceUrls": []}]
        proposals = proposals_for_event(self.source, event, records, self.config)
        duplicate = next(p for p in proposals if p["possibleDuplicates"])
        self.assertEqual("existing", duplicate["possibleDuplicates"][0]["id"])

    def test_09_discovery_source_cannot_support_add(self):
        state = self.baseline()
        event, _ = classify(self.source, state, self.result("new_item"), self.config)
        discovery = dict(self.source, sourceRole="discovery")
        proposals = proposals_for_event(discovery, event, [], self.config)
        self.assertTrue(proposals)
        self.assertTrue(all(p["action"] != "add" for p in proposals))
        ambiguous = dict(self.source, sourceRole="primary", allowedRecordTypes=["training", "guidance"])
        ambiguous_proposals = proposals_for_event(ambiguous, event, [], self.config)
        self.assertTrue(all(p["action"] != "add" for p in ambiguous_proposals))

    def test_10_invalid_enum_is_rejected(self):
        proposal = {"id": "p", "action": "add", "target": "x", "detectedAt": "2026-01-01T00:00:00Z",
                    "reason": "test", "confidence": "low", "source": {"sourceId": "source-test",
                    "sourceUrl": "https://example.test", "sourceRole": "primary"}, "evidenceHash": "x",
                    "possibleDuplicates": [], "suggestedRecord": {"recordType": "invented", "status": "available",
                    "verificationStatus": "needs_review", "sourceUrls": ["https://example.test"]}}
        with self.assertRaises(ValueError):
            validate(enrich(proposal))

    def test_11_identical_run_is_no_change(self):
        state = self.baseline()
        event, _ = classify(self.source, state, self.result("base"), self.config)
        self.assertEqual("NO_CHANGE", event["type"])

    def test_12_existing_proposal_is_updated_not_duplicated(self):
        item = {"id": "proposal-1", "evidenceHash": "evidence", "detectedAt": "2026-01-01T00:00:00Z"}
        first, ledger = active_proposals([dict(item)], {"decisions": []}, {})
        second, ledger = active_proposals([dict(item)], {"decisions": []}, ledger)
        self.assertEqual(1, len(second))
        self.assertEqual(2, second[0]["occurrences"])
        self.assertEqual(1, len(ledger))

    def test_12b_repeated_failure_keeps_same_proposal_id(self):
        base = {"type": "UNREACHABLE", "sourceId": self.source["id"],
                "detectedAt": "2026-01-01T00:00:00Z", "reason": "timeout", "actionable": True}
        first = proposals_for_event(self.source, dict(base, failureCount=3), [], self.config)[0]
        second = proposals_for_event(self.source, dict(base, failureCount=4), [], self.config)[0]
        self.assertEqual(first["id"], second["id"])
        self.assertEqual(4, second["evidence"]["failureCount"])

    def test_13_rejected_unchanged_proposal_is_suppressed(self):
        item = {"id": "proposal-1", "evidenceHash": "same", "detectedAt": "2026-01-01T00:00:00Z"}
        decisions = {"decisions": [{"proposalId": "proposal-1", "evidenceHash": "same", "decision": "rejected"}]}
        active, _ = active_proposals([item], decisions, {})
        self.assertEqual([], active)

    def test_pending_proposal_survives_no_change_and_later_new_signal(self):
        first = {"id": "proposal-1", "evidenceHash": "one", "detectedAt": "2026-01-01T00:00:00Z"}
        second = {"id": "proposal-2", "evidenceHash": "two", "detectedAt": "2026-01-02T00:00:00Z"}
        _, ledger = active_proposals([first], {"decisions": []}, {})
        unchanged, ledger = active_proposals([], {"decisions": []}, ledger)
        self.assertEqual(["proposal-1"], [p["id"] for p in unchanged])
        self.assertEqual(1, unchanged[0]["occurrences"])
        later, _ = active_proposals([second], {"decisions": []}, ledger)
        self.assertEqual(["proposal-1", "proposal-2"], [p["id"] for p in later])

    def test_decision_removes_pending_evidence_but_new_evidence_can_reappear(self):
        item = {"id": "proposal-1", "evidenceHash": "old", "detectedAt": "2026-01-01T00:00:00Z"}
        for decision in ("accepted", "rejected"):
            with self.subTest(decision=decision):
                _, ledger = active_proposals([item], {"decisions": []}, {})
                decisions = {"decisions": [{"proposalId": item["id"], "evidenceHash": "old", "decision": decision}]}
                active, ledger = active_proposals([], decisions, ledger)
                self.assertEqual([], active)
                self.assertNotIn("proposal", ledger[item["id"]])
                active, _ = active_proposals([dict(item, evidenceHash="new")], decisions, ledger)
                self.assertEqual("new", active[0]["evidenceHash"])

    def test_legacy_counter_only_ledger_is_compatible(self):
        ledger = {"old": {"evidenceHash": "x", "occurrences": 3, "lastSeen": "2026-01-01T00:00:00Z"}}
        active, after = active_proposals([], {"decisions": []}, ledger)
        self.assertEqual([], active)
        self.assertEqual(ledger, after)

    def test_update_patch_cannot_smuggle_record_replacement(self):
        event = {"type": "CHANGED", "sourceId": self.source["id"],
                 "detectedAt": "2026-01-01T00:00:00Z", "actionable": True, "deadlineChanged": True,
                 "previous": {"deadlineFacts": []}, "current": {"deadlineFacts": []}}
        proposal = enrich(proposals_for_event(self.source, event, [], self.config)[0])
        validate(proposal)
        proposal["proposedValues"]["verificationStatus"] = "verified"
        with self.assertRaisesRegex(ValueError, "Unexpected update evidence fields"):
            validate(proposal)

    def test_update_source_signal_rejects_non_public_scheme(self):
        event = {"type": "CHANGED", "sourceId": self.source["id"],
                 "detectedAt": "2026-01-01T00:00:00Z", "actionable": True,
                 "addedUnits": [{"url": "https://example.test/training", "label": "Training AI"}]}
        records = [{"id": "existing", "title": "Training AI", "sourceUrls": []}]
        proposal = enrich(proposals_for_event(self.source, event, records, self.config)[0])
        proposal["proposedValues"]["sourceSignal"]["url"] = "javascript:alert(1)"
        with self.assertRaisesRegex(ValueError, "Invalid source signal URL"):
            validate(proposal)

    def test_normalization_filters_irrelevant_links_and_repairs_text(self):
        html = "<main><p>AI en onderwijs</p><a href='/ai'>AI handreiking</a><a href='/contact'>Contact</a></main>"
        snapshot = normalize_html(html, "https://example.test", self.config)
        self.assertEqual(["https://example.test/ai"], [item["url"] for item in snapshot["units"]])
        self.assertEqual("\u2018onderwijs\u2019", fold("\u00e2\u20ac\u02dconderwijs\u00e2\u20ac\u2122"))

    def test_source_registry_has_operational_fields(self):
        sources = json.loads((ROOT / "data/sources.json").read_text(encoding="utf-8"))
        required = {"id", "name", "owner", "baseUrl", "sourceType", "sourceRole", "trustLevel", "themes", "sectors",
                    "schedule", "extraction", "allowedRecordTypes", "operational"}
        self.assertTrue(sources)
        self.assertTrue(all(required <= source.keys() for source in sources))

    def test_ap_overviews_signal_new_publications_without_archiving_older_links(self):
        sources = {s["id"]: s for s in json.loads((ROOT / "data/sources.json").read_text(encoding="utf-8"))}
        for path in ("documenten", "actueel"):
            with self.subTest(path=path):
                source = sources["source-ap-" + path]
                self.assertTrue(source["enabled"])
                self.assertTrue(source_due(source, {"lastAttempt": "2026-12-19T08:30:00Z"},
                                           at=datetime(2026, 12, 19, 9, tzinfo=timezone.utc)))
                self.assertEqual("discovery", source["sourceRole"])
                self.assertEqual("https://autoriteitpersoonsgegevens.nl/" + path, source["baseUrl"])
                snippet = f'<main><a href="/{path}/ai-in-de-klas">AI in de klas</a></main>'
                units = normalize_html(snippet, source["baseUrl"], self.config)["units"]
                self.assertEqual([source["baseUrl"] + "/ai-in-de-klas"], [u["url"] for u in units])
                event = {"type": "CHANGED", "actionable": True, "detectedAt": "2026-12-19T09:00:00Z",
                         "addedUnits": units}
                proposals = enrich_and_validate(proposals_for_event(source, event, [], self.config))
                self.assertEqual(["investigate"], [p["action"] for p in proposals])
                self.assertFalse(proposals[0]["publicationAllowed"])
                event.update(addedUnits=[], removedUnits=units)
                record = {"id": "test", "title": "AI in de klas", "sourceUrls": units}
                self.assertEqual([], proposals_for_event(source, event, [record], self.config))

    def test_proposal_has_machine_and_human_report_paths(self):
        event = {"type": "UNREACHABLE", "sourceId": self.source["id"],
                 "detectedAt": "2026-01-01T00:00:00Z", "reason": "timeout",
                 "failureCount": 3, "actionable": True}
        proposal = proposals_for_event(self.source, event, [], self.config)[0]
        enrich(proposal)
        report = build_daily_report([event], [proposal])
        self.assertTrue(report["proposalLinks"][0]["jsonPath"].endswith(".json"))
        self.assertTrue(report["proposalLinks"][0]["markdownPath"].endswith(".md"))
        self.assertIn("officiële detailbron", proposal_markdown(proposal))

    def test_empty_research_queue_still_reports_source_failures(self):
        event = {"type": "UNREACHABLE", "sourceId": "source-test", "reason": "timeout"}
        report = build_daily_report([event], [])
        self.assertEqual("source_research", report["reportType"])
        self.assertEqual(0, report["summary"]["researchQueueSize"])
        self.assertEqual([event], report["failedSources"])
        self.assertIn("timeout", daily_report_markdown(report))

    def test_source_signal_stays_in_research_even_without_recorded_uncertainties(self):
        event = {"type": "CHANGED", "actionable": True, "detectedAt": "2026-11-22T00:00:00Z",
                 "addedUnits": [{"url": "https://example.test/training", "label": "Training AI"}]}
        record = {"id": "existing", "title": "Training AI", "sourceUrls": []}
        proposals = enrich_and_validate(proposals_for_event(self.source, event, [record], self.config))
        self.assertEqual("update", proposals[0]["action"])
        self.assertEqual([], proposals[0]["uncertainties"])
        self.assertIn("sourceSignal", proposals[0]["proposedValues"])
        report = build_daily_report([event], proposals)
        summary = report["summary"]
        self.assertEqual(1, summary["researchQueueSize"])
        self.assertEqual(summary["researchQueueSize"], summary["proposalsForReview"])
        self.assertNotIn("readyForDecision", summary)
        self.assertNotIn("actionRequired", summary)
        self.assertEqual(proposals, report["proposals"])
        self.assertEqual(proposals[0]["proposalId"], report["proposalLinks"][0]["proposalId"])
        # Older artifacts used these counts to request human attention for the same signal.
        old_summary = dict(summary, readyForDecision=1, actionRequired=True)
        del old_summary["researchQueueSize"]
        old_markdown = daily_report_markdown(dict(report, summary=old_summary))
        self.assertEqual(daily_report_markdown(report), old_markdown)
        self.assertIn("Signalen in de werkvoorraad voor brononderzoek: **1**", old_markdown)


if __name__ == "__main__":
    unittest.main()
