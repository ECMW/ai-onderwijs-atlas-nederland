import json
import shutil
import sys
import tempfile
import unittest
from html.parser import HTMLParser
from pathlib import Path
from xml.etree import ElementTree

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
from offer_directory import BASE_URL, directory_content, generate_offer_directory, offer_content, read_public_projection
from lesson_directory import generate_lesson_directory, source_minutes
from material_alternatives import classroom_alternatives


class Page(HTMLParser):
    def __init__(self, path):
        super().__init__()
        self.links = []
        self.canonical = None
        self.schemas = []
        self.headings = []
        self.scripts = []
        self.share_urls = []
        self.choice_cards = []
        self.in_choices = False
        self.open_graph = {}
        self.active = None
        self.feed(path.read_text(encoding="utf-8"))

    def handle_starttag(self, tag, attrs):
        fields = dict(attrs)
        if tag == "table" and fields.get("class") == "assessment-choices":
            self.in_choices = True
        if tag == "a" and "href" in fields:
            self.links.append(fields["href"])
            if self.in_choices and "data-assessment-card" in fields:
                self.choice_cards.append((fields["data-assessment-card"], fields["href"]))
        elif tag == "link" and fields.get("rel") == "canonical":
            self.canonical = fields["href"]
        elif tag == "script":
            if fields.get("type") != "application/ld+json":
                if "defer" not in fields or not fields.get("src"):
                    raise AssertionError("Onverwacht uitvoerbaar script")
                self.scripts.append(fields["src"].split("?v=")[0])
                return
            self.active = self.schemas
        elif tag == "input" and fields.get("type") == "url" and "readonly" in fields:
            self.share_urls.append(fields["value"])
        elif tag == "meta" and fields.get("property", "").startswith("og:"):
            self.open_graph[fields["property"]] = fields["content"]
        elif tag == "h1":
            self.active = self.headings

    def handle_endtag(self, tag):
        if tag == "table":
            self.in_choices = False
        if tag in ("h1", "script"):
            self.active = None

    def handle_data(self, data):
        if self.active is not None:
            self.active.append(data)


class OfferDirectoryTests(unittest.TestCase):
    def test_title_index_separates_cost_access_and_source_language(self):
        lesson = {"id": "les", "title": "Les <A>", "providerName": "A & B",
                  "offerCategory": "materials", "legacyType": "Handreiking",
                  "language": ["en"], "sectors": ["PO"], "accessType": "registration_required",
                  "costType": "free", "sourceMinutes": 45}
        index = directory_content([lesson])
        self.assertIn('href="les/">Les &lt;A&gt;</a>', index)
        self.assertIn("A &amp; B", index)
        self.assertIn("PO · Engels · 45 min", index)
        self.assertIn("Gratis · Registratie nodig", index)
        self.assertIn("Hoe kiest de Atlas het aanbod?", index)
        self.assertIn('href="../#bijdragen"', index)
        paid = directory_content([dict(lesson, accessType="public", costType="paid")])
        self.assertIn("Betaald", paid)
        self.assertNotIn("Gratis", paid)
        self.assertNotIn("Commercieel aanbod", paid)
        unknown = directory_content([dict(lesson, accessType="restricted", costType="unknown")])
        self.assertIn("Kosten onbekend · Beperkte toegang", unknown)
        self.assertNotIn("Gratis", unknown)
        commercial = dict(lesson, commercialStatus="commercial", subtype="Casus <zorg>")
        self.assertNotIn("Commercieel aanbod", directory_content([commercial]))
        commercial["commercialEvidence"] = {"url": "https://example.org/les", "checkedOn": "2025-01-02",
                                            "note": "Commercieel aanbod met een gratis les."}
        index = directory_content([commercial])
        self.assertIn("Casus &lt;zorg&gt;", index)
        self.assertIn("Gratis · Registratie nodig · Commercieel aanbod", index)

    def test_title_index_distinguishes_deadlines_and_past_training(self):
        call = {"id": "ronde", "title": "Ronde", "legacyType": "Call", "status": "closed_call",
                "applicationDeadline": "2026-11-24", "costType": "unknown"}
        closed = directory_content([call])
        self.assertIn("Aanvraag gesloten", closed)
        self.assertNotIn("Kosten onbekend", closed)
        self.assertIn("Aangekondigd", directory_content([dict(call, status="planned", applicationDeadline="2099-12-01")]))
        current = directory_content([dict(call, status="open_call", applicationDeadline="2099-12-01")])
        self.assertIn("1 december 2099", current)
        self.assertNotIn("Aanvraag gesloten", current)
        self.assertIn("Gearchiveerd", directory_content([dict(call, status="archived")]))
        past = directory_content([{"title": "Training", "id": "les", "legacyType": "Training",
                                   "status": "available", "endDate": "2020-05-01"}])
        self.assertIn("Afgelopen", past)

    def test_source_date_is_placed_with_the_links_once(self):
        lesson = {"id": "les", "title": "Les", "providerName": "Maker", "lastVerified": "2026-12-10",
                  "sourceUrls": [{"url": "https://example.org/les", "sourceType": "official"}]}
        page, _ = offer_content(lesson, "Beschrijving")
        sources = page.split("<h2>Officiële bronnen</h2>")[1].split("</section>")[0]
        self.assertIn("Bron gecontroleerd op", sources)
        self.assertEqual(page.count("10 december 2026"), 1)
        self.assertIn('href="../#selectie"', sources)
        page, _ = offer_content(dict(lesson, lastVerified="ongeldig"), "Beschrijving")
        self.assertNotIn("Bron gecontroleerd op", page)
        self.assertIn("Controledatum niet bekend", page)

    def test_duration_of_one_lesson_does_not_inherit_the_wrong_package(self):
        lesson = {"sourceUrl": "https://example.org/lesson"}
        package = {"sourceMinutes": 90, "sourceUrls": [{"url": "https://example.org/package", "sourceType": "official"}]}
        self.assertEqual(source_minutes(package), 90)
        self.assertIsNone(source_minutes(package, lesson))
        self.assertEqual(source_minutes(package, dict(lesson, sourceMinutes=15)), 15)

    def test_deadline_is_honoured_at_build_and_tracked_afterwards(self):
        call = {"id": "ronde", "title": "Ronde", "legacyType": "Call", "status": "open_call",
                "providerName": "Fonds", "applicationDeadlineAt": "2020-12-01T14:00:00+01:00",
                "sourceUrls": [{"url": "https://example.org/call", "sourceType": "official"}]}
        for html in (directory_content([call]), offer_content(call, "")[0]):
            self.assertIn("Aanvraag gesloten", html)
            self.assertNotIn("data-atlas-end", html)
        self.assertIn("Bekijk open subsidies en calls", offer_content(call, "")[0])
        for end in ("2099-12-01", "2099-12-01T14:00:00+01:00"):
            future = dict(call, applicationDeadline=end[:10], applicationDeadlineAt=end if "T" in end else None)
            for html in (directory_content([future]), offer_content(future, "")[0]):
                self.assertIn(f'data-atlas-end="{end}"', html)
                self.assertNotIn("Aanvraag gesloten", html)

    def test_book_identity_remains_readable_on_its_permanent_page(self):
        book = {"id": "boek", "title": "Boek", "recordType": "book", "providerName": "Uitgever",
                "authors": ["A & B"], "isbn": "9789001053420", "publicationYear": 2024,
                "sourceUrls": [{"url": "https://example.org/boek", "sourceType": "official"}]}
        page, _ = offer_content(book, "Studieboek")
        self.assertIn("A &amp; B · 2024 · ISBN 9789001053420", page.split("</header>")[0])

    def test_free_registration_still_requires_an_account(self):
        material = {"id": "les", "title": "Les", "providerName": "Maker", "offerCategory": "materials",
                    "status": "available", "accessType": "registration", "costType": "free",
                    "sourceUrls": [{"url": "https://example.org/les", "sourceType": "official"}]}
        page, _ = offer_content(material, "Opdracht")
        self.assertIn("<dt>Toegang</dt><dd>Registratie nodig</dd>", page)
        self.assertIn("<dt>Kosten</dt><dd>Gratis</dd>", page)

    def test_material_distinguishes_sharing_a_link_from_reusing_content(self):
        material = {"id": "les", "title": "Les", "providerName": "Maker", "offerCategory": "materials",
                    "status": "available", "sourceUrls": [{"url": "https://example.org/les", "sourceType": "official"}]}
        page, _ = offer_content(material, "Opdracht")
        self.assertIn("Controleer bij de maker", page)
        self.assertIn("Vaste link voor je studiewijzer of collega", page)
        self.assertIn('hidden aria-label="Kopieer vaste link voor je studiewijzer of collega"', page)
        licensed, _ = offer_content(dict(material, license="CC BY 4.0"), "Opdracht")
        self.assertIn("CC BY 4.0", licensed)
        self.assertNotIn("Controleer bij de maker", licensed)

    def test_available_material_shows_its_escaped_purpose_after_the_source_links(self):
        material = {"id": "les", "title": "Werkblad", "providerName": "Maker", "offerCategory": "materials",
                    "status": "available", "purpose": "  Herkomst van tekst & <beeld> controleren.  ",
                    "sourceUrls": [{"url": "https://example.org/les", "sourceType": "official"},
                                   {"url": "https://example.org/blad", "sourceType": "official"}]}
        page, _ = offer_content(material, "Opdracht")
        goal = "<section><h2>Doel en gebruik</h2><p>Herkomst van tekst &amp; &lt;beeld&gt; controleren.</p></section>"
        self.assertEqual(page.count(goal), 1)
        self.assertLess(page.index('href="https://example.org/blad"'), page.index(goal))
        self.assertLess(page.index(goal), page.index('class="material-share"'))

    def test_material_purpose_skips_placeholders_repeated_text_and_unavailable_offers(self):
        material = {"id": "les", "title": "Werkblad", "providerName": "Maker", "offerCategory": "materials",
                    "status": "available", "purpose": "Herkomst controleren.", "availabilityText": "Open het werkblad.",
                    "sourceUrls": [{"url": "https://example.org/les", "sourceType": "official"}]}
        for variant in ({"purpose": None}, {"purpose": "  "}, {"purpose": " Nog niet ingevuld. "},
                        {"purpose": "Niet vastgesteld"}, {"purpose": "Onbekend"}, {"purpose": "Werkblad"},
                        {"purpose": "  OPEN het werkblad "}, {"purpose": "de afzender  zoeken."},
                        {"status": "archived"}, {"status": "pilot"}, {"offerCategory": "knowledge"}):
            with self.subTest(variant=variant):
                page, _ = offer_content({**material, **variant}, "De afzender zoeken")
                self.assertNotIn("<h2>Doel en gebruik</h2>", page)

    def test_closed_training_shows_last_session_and_current_search(self):
        training = {"id": "cursus", "title": "Cursus", "providerName": "Maker", "recordType": "training",
                    "sectors": ["MBO", "HBO"], "status": "available", "startDate": "2020-06-02", "endDate": "2020-06-10",
                    "sourceUrls": [{"url": "https://example.org/cursus", "sourceType": "official"}]}
        page, _ = offer_content(training, "Bijeenkomsten")
        self.assertIn('Afgelopen op <time datetime="2020-06-10">10 juni 2020', page)
        self.assertIn('type=Training&amp;status=Direct+beschikbaar&amp;sector=MBO%2CHBO', page)
        self.assertIn('../../#bijdragen?item=cursus', page)
        self.assertNotIn('Afgelopen op', offer_content(dict(training, endDate="2099-06-10"), "")[0])
        series = dict(training, sectors=["WO"], endDate="2099-06-10", trainingDetails={"sessions": [
            {"date": "2099-06-01", "label": "Eerste 09.00–10.00 uur"},
            {"date": "2099-06-10", "label": 'Slot "A" 14.00–15.00 uur'}]})
        page = offer_content(series, "")[0]
        self.assertIn('data-session="Slot &quot;A&quot; 14.00–15.00 uur"', page)
        self.assertIn('../../#agenda?sector=WO', page)

    def test_alternatives_require_a_shared_task_and_compatible_learners(self):
        lesson = {"id": "eerste", "offerCategory": "materials", "status": "available", "title": "Nepbeeld",
                  "sectors": ["PO"], "audiences": ["Leerlingen"], "keywords": ["nepbeeld", "groep 7-8", "10–12 jaar"],
                  "subjects": ["Mediawijsheid"], "language": ["nl"]}
        other = dict(lesson, id="tweede", title="Een beeld controleren", keywords=["nepbeeld", "groep 8", "11–13 jaar"])
        variants = [dict(other, id="onderbouw", keywords=["nepbeeld", "groep 1-2"]),
                    dict(other, id="andere-leeftijd", keywords=["nepbeeld", "6-8 jaar"]),
                    dict(other, id="andere-taak", keywords=["groep 7-8", "10–12 jaar"]), dict(other, id="andere-sector", sectors=["MBO"]),
                    dict(other, id="team", audiences=["Schoolteams"]), dict(other, id="oud", status="archived"),
                    dict(other, id="andere-taal", language=["en"])]
        subject_only = [dict(lesson, id=name, keywords=["mediawijsheid", "werkblad"]) for name in ("a", "b")]
        self.assertEqual(classroom_alternatives(subject_only), {})
        matches = classroom_alternatives([lesson, other, *variants])
        self.assertEqual(matches["eerste"], [{"id": "tweede", "match": "nepbeeld · groep 8"}])

    def test_funding_conditions_and_deadlines_on_a_shared_page(self):
        record = {"id": "ronde", "title": "Een ronde", "legacyType": "Call", "providerName": "Fonds",
                  "audiences": ["Studenten"], "applicantTypes": ["Hogescholen"],
                  "eligibility": "Samen met een school & een bedrijf.",
                  "sourceUrls": [{"sourceType": "official", "url": "https://example.org/ronde"}],
                  "applicationOpenDate": "2026-11-13", "applicationDeadline": "2027-03-19",
                  "applicationDeadlineAt": "2027-03-19T14:00:00+01:00"}
        content, _ = offer_content(record, "Doel")
        self.assertIn("<dt>Wie kan aanvragen?</dt><dd>Hogescholen</dd>", content)
        self.assertIn("<dt>Voor wie</dt><dd>Studenten</dd>", content)
        self.assertIn("Samen met een school &amp; een bedrijf.", content)
        self.assertIn("13 november 2026", content)
        self.assertIn('datetime="2027-03-19T14:00:00+01:00">19 maart 2027 om 14:00 uur (UTC+01:00)', content)
        del record["applicationDeadlineAt"]
        date_only, _ = offer_content(record, "Doel")
        self.assertIn('datetime="2027-03-19">19 maart 2027</time>', date_only)
        del record["applicationDeadline"], record["applicantTypes"], record["eligibility"]
        unknown, _ = offer_content(record, "Doel")
        self.assertIn("Geen uiterste datum bevestigd", unknown)
        self.assertIn("Zie de officiële voorwaarden", unknown)
        self.assertNotIn("<dt>Wie kan aanvragen?</dt><dd>Studenten", unknown)
        legacy, _ = offer_content(dict(record, fundingDeadline="doorlopend"), "")
        self.assertIn("Geen uiterste datum bevestigd", legacy)

    def test_shared_pages_show_practical_access_and_only_available_official_lessons(self):
        workshop = {"id": "scholing", "title": "Workshop", "providerName": "Instelling", "accessType": "restricted",
                    "eligibility": "Voor medewerkers van de instelling.",
                    "sourceUrls": [{"sourceType": "official", "url": "https://example.org/workshop"}]}
        content, _ = offer_content(workshop, "Scholing")
        self.assertIn("Beperkte toegang", content)
        self.assertIn(workshop["eligibility"], content)
        lesson = dict(workshop, status="available", sectors=["MBO"], lessonStart={
            "question": "Hoe?", "level": "Mbo", "preparation": "Lees de bron.", "task": "Vergelijk.",
            "reflection": "Wat zie je?", "sectors": ["MBO"], "sourceUrl": "https://example.org/workshop"})
        link = f'../../#leerlingblad?item={lesson["id"]}'
        self.assertIn(link, offer_content(lesson, "")[0])
        self.assertNotIn(link, offer_content(dict(lesson, status="archived"), "")[0])
        missing = dict(lesson, lessonStart=dict(lesson["lessonStart"], sourceUrl="https://example.org/anders"))
        self.assertNotIn(link, offer_content(missing, "")[0])
        for item, expected in ((lesson, 0), (missing, 1)):
            page, _ = offer_content(dict(item, offerCategory="materials", purpose="Vergelijk."), "Opdracht")
            self.assertEqual(page.count("<h2>Doel en gebruik</h2>"), expected)
            self.assertEqual(page.count("Vergelijk."), 1)

    def test_public_directory_details_and_sitemap_share_one_projection(self):
        projection = read_public_projection(ROOT)
        with tempfile.TemporaryDirectory() as tmp:
            site = Path(tmp)
            generate_offer_directory(ROOT, site)
            directory = site / "aanbod"
            index = Page(directory / "index.html")
            self.assertEqual(index.canonical, BASE_URL + "aanbod/")
            self.assertEqual(json.loads(index.schemas[0])["@type"], "CollectionPage")
            self.assertIn("index.json", index.links)
            self.assertIn("../lesmateriaal/", index.links)
            self.assertEqual(index.scripts, ["../atlas-time.js"])
            ids = {r["id"] for r in projection["records"]}
            self.assertEqual({link[:-1] for link in index.links if link.endswith("/") and not link.startswith("../")}, ids)
            self.assertEqual({p.parent.name for p in directory.glob("*/index.html")}, ids)
            expected = {BASE_URL, index.canonical, BASE_URL + "lesmateriaal/"}
            theme = Page(site / "thema/ai-en-toetsing/index.html")
            self.assertEqual(theme.canonical, BASE_URL + "thema/ai-en-toetsing/")
            self.assertEqual(theme.open_graph["og:url"], theme.canonical)
            self.assertEqual(theme.scripts, ["../../material-share.js", "../../analytics.js"])
            self.assertEqual(theme.share_urls, [theme.canonical])
            expected.add(theme.canonical)
            choices = [("waaier", "ai-waaier-voor-toetsen"), ("toolkit", "toolkit-ai-in-je-toetsontwerp"),
                       ("visie", "visie-op-toetsing-examinering-en-ai-en-handreikingen")]
            self.assertEqual(theme.choice_cards, [(key, f"../../aanbod/{item}/") for key, item in choices])
            for _, identifier in choices:
                record = next(r for r in projection["records"] if r["id"] == identifier)
                self.assertEqual(theme.links.count(f"../../aanbod/{identifier}/"), 2)
                self.assertIn(record["sourceUrls"][0]["url"], theme.links)
            self.assertIn("../../lesmateriaal/#selectie?sector=MBO%2CHBO%2CWO&q=toetsvragen&toon=resultaten", theme.links)
            generate_lesson_directory(ROOT, site / "lesmateriaal/index.html")
            guide = Page(site / "lesmateriaal/index.html")
            for code in ("PO", "VO", "MBO", "HBO", "WO"):
                slug = code.lower()
                sector = Page(site / "lesmateriaal" / slug / "index.html")
                self.assertIn(f"./{slug}/", guide.links)
                self.assertEqual(sector.canonical, f"{BASE_URL}lesmateriaal/{slug}/")
                self.assertEqual(sector.open_graph["og:url"], sector.canonical)
                self.assertEqual(json.loads(sector.schemas[0])["@type"], "CollectionPage")
                self.assertEqual(sector.scripts, ["../../analytics.js"])
                self.assertIn(f"../#selectie?sector={code}", sector.links)
                material_ids = [link.split("/")[-2] for link in sector.links
                                if link.startswith("../../aanbod/") and link != "../../aanbod/"]
                self.assertTrue(material_ids)
                self.assertEqual(len(material_ids), len(set(material_ids)))
                sector_html = (site / "lesmateriaal" / slug / "index.html").read_text(encoding="utf-8")
                self.assertEqual(sector_html.count('<p class="offer-summary">'), len(material_ids))
                self.assertRegex(sector_html, r'<p class="offer-summary">\d+ min · ')
                for record_id in material_ids:
                    self.assertIn(f"../aanbod/{record_id}/", guide.links)
                worksheets = projection.get("worksheets", {})
                pupil_links = [f"../leerling/{key.removeprefix('werkblad-')}/"
                               for key, sheet in worksheets.items() if code in sheet["sectors"]]
                self.assertCountEqual([link for link in sector.links if link.startswith("../leerling/")],
                                      pupil_links)
                for key, sheet in worksheets.items():
                    if code in sheet["sectors"]:
                        self.assertIn(f"../../#{key}", sector.links)
                for link in pupil_links:
                    self.assertTrue((site / "lesmateriaal" / slug / link / "index.html").is_file())
                expected.add(sector.canonical)
            expected.update(BASE_URL + "lesmateriaal/leerling/" + key.removeprefix("werkblad-") + "/"
                            for key in projection.get("worksheets", {}))
            for record in projection["records"]:
                with self.subTest(id=record["id"]):
                    page = Page(directory / record["id"] / "index.html")
                    canonical = index.canonical + record["id"] + "/"
                    expected.add(canonical)
                    self.assertEqual(page.canonical, canonical)
                    self.assertEqual(page.links.count("../../thema/ai-en-toetsing/"),
                                     int(f"../../aanbod/{record['id']}/" in theme.links))
                    material = record.get("offerCategory") == "materials"
                    timed = "data-atlas-end=" in (directory / record["id"] / "index.html").read_text(encoding="utf-8")
                    expected_scripts = ["../../material-share.js", "../../analytics.js"] if material else []
                    if timed:
                        expected_scripts.append("../../atlas-time.js")
                    self.assertEqual(page.scripts, expected_scripts)
                    share_urls = [canonical, canonical + "?via=linkedin", canonical + "?via=whatsapp"]
                    self.assertEqual(page.share_urls, share_urls if material else [])
                    self.assertEqual(page.open_graph["og:url"], canonical)
                    self.assertEqual(page.open_graph["og:title"], record["title"])
                    self.assertEqual(page.headings, [record["title"]])
                    self.assertIn("../../#item/" + record["id"], page.links)
                    self.assertIn("../../#bijdragen?item=" + record["id"], page.links)
                    sources = {s["url"] for s in record["sourceUrls"] if s.get("sourceType") == "official"}
                    schema = json.loads(page.schemas[0])
                    self.assertEqual(schema["url"], canonical)
                    self.assertEqual(set(schema["citation"]), sources)
                    self.assertTrue(sources.issubset(page.links))
                    if record.get("legacyType") in {"Call", "Subsidie"} and record.get("purpose"):
                        self.assertEqual(schema["description"], record["purpose"])
            sitemap_index = ElementTree.parse(ROOT / "sitemap.xml").findall(".//{*}loc")
            self.assertEqual([url.text for url in sitemap_index], [BASE_URL + "atlas-sitemap.xml"])
            urls = [url.text for url in ElementTree.parse(site / "atlas-sitemap.xml").findall(".//{*}loc")]
            self.assertCountEqual(urls, expected)

    def test_escaping_withdrawal_and_input_validation(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            site = root / "site"
            (root / "scripts").mkdir()
            (root / "data").mkdir()
            for name in ("scripts/offer_page.html", "scripts/assessment_guide.html", "platform.css", "brand.css",
                         "offer-directory.css", "analytics.js", "material-share.js", "atlas-time.js"):
                shutil.copyfile(ROOT / name, root / name)
            record = {"id": "proef", "title": "A & B <test>", "description": '</script><b>"test"</b>',
                      "sourceUrls": [{"sourceType": "official", "url": "https://www.example.org/?a=1&b=2", "label": "A & B"},
                                     {"sourceType": "official", "url": "javascript:alert(1)", "label": "Onveilig"}]}

            def project(records):
                (root / "data/data-v2.js").write_text(
                    "window.ATLAS_RECORDS=" + json.dumps({"records": records}) + ";", encoding="utf-8")
                generate_offer_directory(root, site)

            with self.assertRaisesRegex(ValueError, "Geen openbare officiële bron"):
                project([dict(record, id="toolkit-ai-in-je-toetsontwerp", sourceUrls=[])])
            project([dict(record, id="ai-waaier-voor-toetsen", status="archived")])
            unavailable = Page(site / "thema/ai-en-toetsing/index.html")
            self.assertEqual(unavailable.choice_cards, [])
            self.assertFalse(any("../../aanbod/" in link and link != "../../aanbod/" for link in unavailable.links))
            project([record])
            page_path = site / "aanbod/proef/index.html"
            page = Page(page_path)
            self.assertEqual(page.headings, [record["title"]])
            self.assertEqual(json.loads(page.schemas[0])["description"], record["description"])
            self.assertNotIn("javascript:alert(1)", page.links)
            self.assertNotIn(record["description"], page_path.read_text(encoding="utf-8"))
            neighbor = site / "aanbod/eigen/index.html"
            neighbor.parent.mkdir()
            neighbor.write_text("Handmatig bestand", encoding="utf-8")
            material = dict(record, offerCategory="materials", status="available", sectors=["VO"])
            project([material, dict(material, id="archief", sectors=["PO"], status="archived")])
            guide_path = site / "lesmateriaal/vo/index.html"
            self.assertIn("../../aanbod/proef/", Page(guide_path).links)
            self.assertFalse((site / "lesmateriaal/po/index.html").exists())
            project([])
            self.assertFalse(page_path.exists())
            self.assertFalse(guide_path.exists())
            self.assertNotIn("lesmateriaal/vo/", (site / "atlas-sitemap.xml").read_text(encoding="utf-8"))
            self.assertTrue(neighbor.exists())
            self.assertNotIn("proef", (site / "atlas-sitemap.xml").read_text(encoding="utf-8"))
            for invalid in ([record, record], [dict(record, id="../concept")]):
                with self.assertRaises(ValueError):
                    project(invalid)
