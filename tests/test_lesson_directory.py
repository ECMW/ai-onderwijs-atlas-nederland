import json
import shutil
import sys
import tempfile
import unittest
from html import escape
from html.parser import HTMLParser
from pathlib import Path
from xml.etree import ElementTree

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
from generate_data import generate
from lesson_directory import generate_lesson_directory, lesson_card, material_card, worksheet_card, filter_attributes
from offer_directory import write_sitemap


class Links(HTMLParser):
    def __init__(self, page):
        super().__init__()
        self.links = []
        self.feed(page)

    def handle_starttag(self, tag, attrs):
        if tag == 'a':
            self.links.append(dict(attrs))


class LessonDirectoryTests(unittest.TestCase):
    def test_shared_guide_identifies_itself_and_serves_a_matching_preview_image(self):
        with tempfile.TemporaryDirectory() as build:
            path = Path(build) / 'lesmateriaal/index.html'
            generate_lesson_directory(ROOT, path)
            html = path.read_text(encoding='utf-8')
        head = html.split('</head>')[0]
        self.assertIn('property="og:title" content="Lesmateriaal over AI voor in de klas"', head)
        self.assertIn('property="og:url" content="https://aionderwijsatlas.nl/lesmateriaal/"', head)
        description = head.split('name="description" content="', 1)[1].split('"', 1)[0]
        self.assertIn(f'property="og:description" content="{description}"', head)
        image = 'assets/lesgids-preview.png'
        self.assertIn(f'property="og:image" content="https://aionderwijsatlas.nl/{image}"', head)
        png = (ROOT / image).read_bytes()
        self.assertEqual(png[:8], b'\x89PNG\r\n\x1a\n')
        for offset, dimension in [(16, 'width'), (20, 'height')]:
            pixels = int.from_bytes(png[offset:offset + 4], 'big')
            self.assertIn(f'property="og:image:{dimension}" content="{pixels}"', head)

    def test_staged_directory_links_to_each_generated_classroom_copy(self):
        sheets = json.loads((ROOT / 'data/worksheets.json').read_text(encoding='utf-8'))
        with tempfile.TemporaryDirectory() as build:
            site = Path(build) / 'lesmateriaal'
            generate_lesson_directory(ROOT, site / 'index.html')
            page = (site / 'index.html').read_text(encoding='utf-8')
            self.assertEqual(page.count('<article data-worksheet>'), len(sheets))
            self.assertIn('list="lesson-subjects"', page)
            subjects = page.split('<datalist id="lesson-subjects">')[1].split('</datalist>')[0]
            for subject in ['Rekenen', 'Logistiek', 'Geschiedenis', 'Nederlands']:
                self.assertEqual(subjects.count(f'value="{subject}"'), 1)
            for identifier, sheet in sheets.items():
                pupil_path = f"leerling/{identifier.removeprefix('werkblad-')}/"
                self.assertIn(f'href="./{pupil_path}"', page)
                self.assertIn(f'href="../#{identifier}" hidden', page)
                pupil = (site / pupil_path / 'index.html').read_text(encoding='utf-8')
                self.assertIn(f'rel="canonical" href="https://aionderwijsatlas.nl/lesmateriaal/{pupil_path}"', pupil)
                for text in [sheet['title'], sheet['goal'], *sheet['tasks']]:
                    self.assertIn(escape(text), pupil)
                for entry in sheet.get('caseFile', []):
                    self.assertIn(escape(entry['label']), pupil)
                    self.assertIn(escape(entry['text']), pupil)
                    self.assertIn('Fictief dossier', pupil)
                self.assertNotIn('Ik vraag de planning na en laat u weten wat ik hoor.', pupil)
                self.assertNotIn('catalog.js', pupil)
                self.assertNotIn('analytics.js', pupil)
                self.assertNotIn('<details', pupil)
                self.assertNotIn('25% stijging', pupil)
                self.assertNotIn('zichtbaar worteltje', pupil)

    def test_direct_material_keeps_original_links_and_sector_without_a_lesson_start(self):
        with tempfile.TemporaryDirectory() as directory:
            page = Path(directory) / 'lesmateriaal/index.html'
            generate_lesson_directory(ROOT, page)
            html = page.read_text(encoding='utf-8')
            card = next(block for block in html.split('<article data-material') if 'href="../aanbod/codehs-sorting-with-decision-trees/"' in block.split('</article>')[0])
            card = card.split('</article>')[0]
            self.assertIn('data-directory-sectors="PO"', card)
            self.assertIn('>CodeHS<', card)
            self.assertIn('>Engels<', card)
            self.assertIn('Print het leerlingblad', card)
            self.assertIn('data-filter-query', html)

    def test_own_worksheet_has_a_static_pupil_link_and_an_independent_teacher_link(self):
        sheet = {'title': 'Tellen & vergelijken', 'level': 'Vmbo', 'sectors': ['VO'],
                 'subjects': ['Biologie'], 'goal': 'Eigen metingen vergelijken', 'activity': 'Kiemproef',
                 'tasks': ['Vergelijk "droog" & "nat".', 'Tel de kiemplantjes.']}
        card = worksheet_card('werkblad-biologiepracticum', sheet)
        self.assertIn('data-exercises="Vergelijk &quot;droog&quot; &amp; &quot;nat&quot;. Tel de kiemplantjes."', card)
        self.assertIn('<article data-worksheet>', card)
        self.assertIn('<strong class="lesson-time">Gratis</strong>', card)
        self.assertIn('<dd data-directory-sectors="VO">', card)
        self.assertIn('Tellen &amp; vergelijken', card)
        self.assertNotIn('data-directory-minutes', card)
        pupil, teacher = Links(card).links
        self.assertEqual(pupil['href'], './leerling/biologiepracticum/')
        self.assertNotIn('hidden', pupil)
        self.assertEqual(teacher['href'], '../#werkblad-biologiepracticum')
        self.assertEqual(teacher['class'], 'directory-card-link')
        self.assertIn('hidden', teacher)

    def test_generated_and_staged_directory_use_public_available_lessons_only(self):
        original = next(row for row in json.loads((ROOT / 'data/records.json').read_text(encoding='utf-8'))
                        if row.get('lessonStart') and row.get('subjects'))
        public = {**original, 'id': 'les-een', 'title': 'Een les "<met>" & uitleg'}
        public['lessonStart'] = {**public['lessonStart'], 'learningGoal': 'Bron A & B vergelijken',
                                 'activityType': 'Vergelijkend lezen', 'sourceMinutes': 45}
        local_url = 'https://localhost/verborgen'
        records = [
            public,
            {**public, 'id': 'uitsluiting', 'title': 'Uitgesloten les', 'publicationExclusion': {'reason': 'test'}},
            {**public, 'id': 'verouderd', 'title': 'Onbevestigde les', 'verificationStatus': 'stale'},
            {**public, 'id': 'archief', 'title': 'Gearchiveerde les', 'status': 'archived'},
            {**public, 'id': 'geenbron', 'title': 'Onbevestigde leslink',
             'lessonStart': {**public['lessonStart'], 'sourceUrl': 'https://example.org/ander'}},
            {**public, 'id': 'intern', 'title': 'Interne bron',
             'sourceUrls': [{'sourceType': 'official', 'url': local_url}],
             'lessonStart': {**public['lessonStart'], 'sourceUrl': local_url}},
        ]
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / 'data').mkdir()
            (root / 'scripts').mkdir()
            shutil.copyfile(ROOT / 'scripts/lesson_directory.html', root / 'scripts/lesson_directory.html')
            for asset in ('platform.css', 'brand.css', 'analytics.js', 'atlas-search.js', 'lesgids-filter.js'):
                shutil.copyfile(ROOT / asset, root / asset)
            (root / 'index.html').write_text('<title>Atlas</title>', encoding='utf-8')
            (root / 'data/metadata.json').write_text('{}', encoding='utf-8')
            (root / 'data/records.json').write_text(json.dumps(records), encoding='utf-8')
            generate(root)
            local = (root / 'lesmateriaal/index.html').read_text(encoding='utf-8')
            staged = root / 'publicatie/lesmateriaal/index.html'
            generate_lesson_directory(root, staged)
            self.assertEqual(local, staged.read_text(encoding='utf-8'))
            self.assertEqual(local.count('<article>'), 1)
            self.assertIn(escape(public['title']), local)
            self.assertIn(escape(public['lessonStart']['question']), local)
            self.assertIn(escape(public['lessonStart']['task']), local)
            self.assertIn(f'href="{escape(public["lessonStart"]["sourceUrl"])}" data-atlas-usage="lesson-open"', local)
            self.assertEqual(local.count('data-atlas-usage='), 1)
            marked = [link for link in Links(local).links if 'data-atlas-item-id' in link or 'data-atlas-item-title' in link]
            self.assertEqual(marked, [{'href': public['lessonStart']['sourceUrl'], 'data-atlas-usage': 'lesson-open',
                                       'data-atlas-item-id': public['id'], 'data-atlas-item-title': public['title']}])
            self.assertIn('href="../aanbod/les-een/"', local)
            self.assertIn('href="../#zoeken?type=materials"', local)
            self.assertIn('href="../#bijdragen">Lesmateriaal voorstellen</a>', local)
            self.assertIn('data-atlas-lesson-directory', local)
            self.assertIn('name="referrer" content="no-referrer"', local)
            self.assertIn('data-filter-sector', local)
            self.assertIn('<option value="HBO">Hoger beroepsonderwijs</option>', local)
            self.assertIn('<option value="WO">Wetenschappelijk onderwijs</option>', local)
            self.assertRegex(local, r'src="\.\./analytics\.js\?v=[a-f0-9]{16}"')
            self.assertRegex(local, r'src="\.\./lesgids-filter\.js\?v=[a-f0-9]{16}"')
            self.assertIn('<dd data-directory-goal>Bron A &amp; B vergelijken</dd>', local)
            self.assertIn(f'data-goal-context="{escape(public.get("purpose") or "")}"', local)
            primary = local.split('<details data-more-filters>')[0]
            for field in ('subject', 'goal', 'minutes'):
                self.assertIn(f'data-filter-{field}', primary)
            self.assertIn('<dd data-directory-activity>Vergelijkend lezen</dd>', local)
            self.assertIn('<data value="45" data-directory-minutes>45 minuten</data>', local)
            self.assertRegex(local, r'<form data-directory-filter [^>]*hidden>')
            for field in ('subject', 'goal', 'activity', 'minutes'):
                self.assertIn(f'data-filter-{field}', local)
            self.assertNotIn('window.ATLAS_RECORDS', local)
            for record in records[1:]:
                self.assertNotIn(record['title'], local)
            self.assertNotIn(local_url, local)
            sectors = ['VO', 'MBO', 'HBO', 'WO']
            public.update(sectors=sectors, lessonStart={**public['lessonStart'], 'sectors': sectors})
            (root / 'data/records.json').write_text(json.dumps([public]), encoding='utf-8')
            generate(root)
            across = (root / 'lesmateriaal/index.html').read_text(encoding='utf-8')
            self.assertEqual(across.count('<article>'), 3)
            for group in ('vo', 'mbo', 'ho'):
                self.assertIn(f'<section aria-labelledby="{group}">', across)
            for sectors_in_group in ('VO', 'MBO', 'HBO WO'):
                self.assertEqual(across.count(f'data-directory-sectors="{sectors_in_group}"'), 1)

    def test_invalid_identifiers_or_titles_keep_the_source_link_without_an_item_marker(self):
        record = next(row for row in json.loads((ROOT / 'data/records.json').read_text(encoding='utf-8')) if row.get('lessonStart'))
        for fields in ({'id': 'x" data-fake="ja'}, {'title': ' '}, {'title': 'Twee\nregels'}):
            with self.subTest(fields=fields):
                primary = Links(lesson_card({**record, **fields})).links[0]
                self.assertEqual(primary, {'href': record['lessonStart']['sourceUrl'], 'data-atlas-usage': 'lesson-open'})

    def test_cost_and_conditions_visible_before_opening_each_card(self):
        source = {'url': 'https://example.org/les'}
        for cost, access, expected in [
            ('free', 'public', 'Gratis'),
            ('free', 'registration_required', 'Gratis · Registratie nodig'),
            ('free', 'registration', 'Gratis · Registratie nodig'),
            ('paid', 'paid', 'Betaald'),
            ('freemium', 'restricted', 'Gratis en betaald · Beperkte toegang'),
            ('unknown', 'unknown', 'Kosten onbekend · Toegang niet vastgesteld'),
        ]:
            with self.subTest(cost=cost, access=access):
                record = {'title': 'Kijk "kritisch" & <kies>', 'id': 'voorbeeld', 'costType': cost,
                          'accessType': access, 'availabilityText': 'Lees de instructies.'}
                card = material_card(record, ['MBO'], [source])
                self.assertIn(f'<strong class="lesson-time">{expected}</strong>', card.split('<details>')[0])
                self.assertIn('aria-label="Praktische informatie bij Kijk &quot;kritisch&quot; &amp; &lt;kies&gt;"', card)
                self.assertIn(f'aria-description="{expected}"', card)
                self.assertNotIn('data-directory-minutes', card)
                self.assertIn('>Praktische informatie</summary>', card)
        record.pop('availabilityText')
        self.assertNotIn('<details>', material_card(record, ['MBO'], [source]))

    def test_requirements_are_specific_to_the_linked_lesson_and_activity(self):
        source = {'url': 'https://example.org/les', 'sourceType': 'official'}
        record = {'accessType': 'public', 'costType': 'free', 'sourceUrls': [source],
                  'keywords': ['unplugged'], 'lessonStart': {'sourceUrl': source['url']}}
        for info, account, device in [
            ('Gratis online pdf en offline versie.', 'unknown', 'unknown'),
            ('Preview zonder account. Andere les zonder computer.', 'unknown', 'unknown'),
            ('Zonder account te lezen. Voor de cursus is een GitHub-account nodig.', 'required', 'unknown'),
            ('Lesbrief zonder account. Registratie voor de oefening.', 'unknown', 'unknown'),
            ('Geen account nodig. De opdracht kan op papier.', 'free', 'free'),
            ('Geen computer vereist. Geen account vereist.', 'free', 'free'),
            ('Zonder account kan je niet starten.', 'unknown', 'unknown'),
            ('Zonder computer werkt het niet.', 'unknown', 'unknown'),
            ('De opdracht kan op papier niet worden voltooid.', 'unknown', 'unknown'),
            ('Je kunt zonder account geen werkblad openen.', 'unknown', 'unknown'),
            ('Zonder inloggen kun je de les niet downloaden.', 'unknown', 'unknown'),
            ('Een AI-account is niet nodig. Een laptop nodig.', 'ai-free', 'required'),
            ('De docent gebruikt een docentaccount. Leerlingen hoeven niet in te loggen.', 'learner-free', 'unknown'),
            ('De docent logt in. Leerlingen hoeven niet in te loggen. De lesbrief opent zonder account.', 'learner-free', 'unknown'),
            ('Docentenaccount vereist. Leerlingen hoeven niet in te loggen.', 'learner-free', 'unknown'),
            ('De leerling logt in. De lesbrief opent zonder account.', 'unknown', 'unknown'),
            ('Studenten hebben geen eigen account nodig.', 'learner-free', 'unknown'),
            ('Alleen voor missie 2 hoeven leerlingen niet in te loggen.', 'unknown', 'unknown'),
            ('Leerlingen hoeven niet in te loggen. Inleveren via Moodle.', 'unknown', 'unknown'),
            ('Leerlingen hoeven niet in te loggen. Voor uploaden is een schoolaccount nodig.', 'required', 'unknown'),
            ('Zonder account te lezen. Verslag uploaden in Brightspace.', 'unknown', 'unknown'),
            ('De gids is zonder account te openen. De software verschilt per activiteit.', 'unknown', 'unknown'),
            ('Zonder computer. Voor de volledige les is een computer nodig.', 'unknown', 'required'),
        ]:
            with self.subTest(info=info):
                attributes = filter_attributes({**record, 'availabilityText': info}, classroom=True)
                self.assertIn(f'data-account="{account}" data-device="{device}"', attributes)
        record['availabilityText'] = 'Zonder computer en zonder account.'
        record['lessonStart']['preparation'] = 'Een laptop nodig en een persoonlijk account per student.'
        self.assertIn('data-account="required" data-device="required"', filter_attributes(record, classroom=True))
        record['lessonStart']['sourceUrl'] = 'https://example.org/andere-les'
        self.assertIn('data-account="unknown" data-device="unknown"', filter_attributes(record, classroom=True))
        record['accessType'] = 'registration_required'
        self.assertIn('data-account="required"', filter_attributes(record))

    def test_directory_distinguishes_account_scope_and_equipment_on_real_lesson_cards(self):
        records = {row['id']: row for row in json.loads((ROOT / 'data/records.json').read_text(encoding='utf-8'))}
        for identifier, account, device in [
            ('codehs-sorting-with-decision-trees', 'free', 'free'),
            ('thetech-machine-learning-unplugged', 'free', 'free'),
            ('siems-world-mag-ai-deze-bestelling-doorzetten', 'free', 'unknown'),
            ('mbomediawijs-chatgpt-als-mentor', 'required', 'required'),
            ('european-ai-tools-ai-bronnen-controleren-oefening', 'ai-free', 'unknown'),
            ('flair-ai-source-checking-lab', 'ai-free', 'unknown'),
            ('goettingen-ai-tools-research-disclosure-log', 'free', 'unknown'),
            ('gerion-feedbackgesprek-arts-in-opleiding', 'required', 'unknown'),
        ]:
            with self.subTest(identifier=identifier):
                row = records[identifier]
                card = lesson_card(row) if row.get('lessonStart') else material_card(row, row['sectors'], row['sourceUrls'])
                self.assertIn(f'data-account="{account}" data-device="{device}"', card)

    def test_duration_belongs_to_the_linked_lesson(self):
        record = next(r for r in json.loads((ROOT / "data/records.json").read_text(encoding="utf-8"))
                      if r["id"] == "thetech-machine-learning-unplugged")
        source = record["sourceUrls"][0]
        record = {**record, "sourceMinutes": 45, "lessonStart": {**record["lessonStart"], "sourceUrl": source["url"]}}
        record["lessonStart"].pop("sourceMinutes", None)
        record.update(costType='free', accessType='public', availabilityText='Lesbrief met werkblad.')
        for card, task in ((material_card(record, ["PO"], [source]), 'data-directory-activity'),
                           (lesson_card(record), 'data-directory-task')):
            self.assertEqual(card.count('value="45" data-directory-minutes'), 1)
            self.assertLess(card.index('data-directory-minutes'), card.index(task))
            self.assertLess(card.index(task), card.index('<dl'))
            self.assertIn('aria-description="45 minuten · Gratis"', card)
        self.assertIn('aria-label="Voorbereiding en nabespreking bij ' + escape(record["lessonStart"]["question"]) + '"',
                      lesson_card(record))
        record["lessonStart"]["sourceUrl"] = "https://example.org/ander-onderdeel"
        self.assertNotIn("data-directory-minutes", lesson_card(record))
        self.assertIn('aria-description="Gratis"', lesson_card(record))
        record["lessonStart"]["sourceMinutes"] = 20
        self.assertIn('value="20" data-directory-minutes', lesson_card(record))
        self.assertIn('aria-description="20 minuten · Gratis"', lesson_card(record))

    def test_cards_omit_unknown_durations_and_do_not_infer_goals_or_activities(self):
        record = next(row for row in json.loads((ROOT / 'data/records.json').read_text(encoding='utf-8')) if row.get('lessonStart'))
        lesson = {key: value for key, value in record['lessonStart'].items()
                  if key not in ('sourceMinutes', 'learningGoal', 'activityType')}
        for minutes in (None, True, 0, -1, '45', 12.5):
            with self.subTest(minutes=minutes):
                card = lesson_card({**record, 'lessonStart': {**lesson, 'sourceMinutes': minutes}})
                self.assertNotIn('data-directory-minutes', card)
                self.assertNotIn('data-directory-goal', card)
                self.assertNotIn('data-directory-activity', card)
                self.assertIn(escape(lesson['task']), card)

    def test_sitemap_and_page_use_the_same_canonical_address(self):
        address = 'https://aionderwijsatlas.nl/lesmateriaal/'
        with tempfile.TemporaryDirectory() as tmp:
            write_sitemap(Path(tmp), {"records": []})
            urls = ElementTree.parse(Path(tmp) / 'atlas-sitemap.xml').findall('.//{*}loc')
        self.assertEqual([item.text for item in urls].count(address), 1)
        template = (ROOT / 'scripts/lesson_directory.html').read_text(encoding='utf-8')
        self.assertIn(f'rel="canonical" href="{address}"', template)
