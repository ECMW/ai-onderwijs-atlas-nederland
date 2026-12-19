"""Generate a script-independent overview from the verified public catalogue."""
import json
import re
from html import escape
from pathlib import Path
from string import Template
from urllib.parse import quote

from catalogue_feed import official_sources
from public_assets import versioned_html
from source_library import _canonical_locator
from validate_data import valid_lesson_start
from worksheet_pages import load_worksheets, render_pupil_pages


SECTOR_GROUPS = (
    ("po", "Primair onderwijs", {"PO"}),
    ("vo", "Voortgezet onderwijs", {"VO"}),
    ("mbo", "Middelbaar beroepsonderwijs", {"MBO"}),
    ("ho", "Hoger onderwijs", {"HBO", "WO"}),
    ("overig", "Overige onderwijssectoren", set()),
)
SECTOR_GUIDES = {
    "PO": ("Basisonderwijs", "AI-lesmateriaal voor het basisonderwijs"),
    "VO": ("Voortgezet onderwijs", "AI-lesmateriaal voor het voortgezet onderwijs"),
    "MBO": ("Mbo", "AI-lesmateriaal voor het mbo"),
    "HBO": ("Hbo", "AI-lesmateriaal voor het hbo"),
    "WO": ("Universiteit", "AI-lesmateriaal voor het wetenschappelijk onderwijs"),
}
LANGUAGES = {"nl": "Nederlands", "en": "Engels", "de": "Duits", "fr": "Frans", "es": "Spaans",
             "Meertalig": "Meertalig (talen niet gespecificeerd)", "unknown": "Taal niet vastgesteld"}


COST_LABELS = {"free": "Gratis", "paid": "Betaald", "freemium": "Gratis en betaald"}
ACCESS_LABELS = {"public": "Publiek toegankelijk", "registration_required": "Registratie nodig",
                 "registration": "Registratie nodig",
                 "paid": "Betaalde toegang", "restricted": "Beperkte toegang"}


TEAM_AUDIENCES = {
    "Schoolteams", "Schoolleiders", "Bestuurders", "Beleidsmakers", "Informatiemanagers",
    "IT-professionals", "ICT-professionals", "ICT-coördinatoren", "Privacyprofessionals",
    "Examencommissies", "Onderwijsinstellingen", "HR-professionals", "Inkoop",
}
LEARNER_AUDIENCES = {"Leerlingen", "Studenten", "MBO-studenten", "Promovendi"}
NO_ACCOUNT = re.compile(r"\b(?:zonder (?:inloggen|apparaat of account|(?:ai-)?account)|"
                        r"(?:geen (?:ai-)?account|(?:ai-)?account is niet) (?:nodig|vereist))\b")
LEARNER_ACCESS = re.compile(r"(?:^|[.!?]\s+)(?:leerlingen|studenten) "
                            r"(?:hoeven niet in te loggen|hebben geen eigen account nodig)[.!]")


def lesson_conditions(record, *, classroom=False):
    """Derive only explicitly documented conditions for this source."""
    if classroom:
        sources = official_sources(record)
        if not sources or sources[0]["url"] != record["lessonStart"]["sourceUrl"]:
            return "unknown", "unknown"

    text = (record.get("availabilityText") or "").casefold()
    access = record.get("accessType")
    # Preview access and the requirements of one part do not cover a package.
    if re.search(r"\b(?:preview|proefversie|voorbeeldles|eerste oefening|les \d+|niet zonder|niet mogelijk|"
                 r"(?:zonder (?:account|ai-account|computer|inloggen|apparaat)|op papier)\b[^.,;]*"
                 r"\b(?:niet|geen|onmogelijk|alleen))\b", text):
        return "unknown", "unknown"

    # Check the instructions for contradictory requirements too, e.g. a
    # public lesson plan asking each student to use a personal login.
    lesson = record["lessonStart"] if classroom else {}
    fields = " ".join(filter(None, (text, record.get("description"), record.get("purpose"),
                                    lesson.get("preparation"), lesson.get("task")))).casefold()
    account = "unknown"
    if access in ("registration", "registration_required"):
        account = "required"
    elif access == "public":
        # A lesson can require a service account even when the PDF is public.
        evidence = NO_ACCOUNT.search(text)
        remaining = NO_ACCOUNT.sub("", LEARNER_ACCESS.sub("", fields))
        # Opening a guide says nothing about separate activities or handing in
        # work through a course platform. Preserve the material in ordinary searches.
        separate_access = re.search(
            r"\b(?:moodle|brightspace|blackboard|inleverroute|instellingslogin|schoollogin|"
            r"(?:inleveren|uploaden) (?:in|via|op) (?:de |het )?(?:canvas|elo|leeromgeving))\b", fields
        ) or (re.search(r"\b(?:per activiteit|losse activiteiten|per werkvorm)\b", text)
              and re.search(r"\b(?:gids|bundel|handleiding|activiteitenbank)\b", text))
        if re.search(r"\b(?:(?:school|student(?:en)?|leerling)?account (?:is )?(?:nodig|vereist|per student)|"
                     r"vraagt [^.]*-account)\b", remaining):
            account = "required"
        elif not separate_access:
            barrier = (r"account|inlog|login|log(?:t|gen)? in\b|in te loggen|aanmeld|registratie|"
                       r"ai-omgeving|beeldgenerator|toegangsbeperkingen")
            if evidence and not re.search(barrier, remaining):
                account = "ai-free" if "ai-account" in evidence[0] else "free"
            elif LEARNER_ACCESS.search(text):
                # Only a whole-lesson statement can qualify. Do not ignore a
                # second requirement for learners, even if the teacher signs in.
                rest = re.sub(r"\b(?:docent(?:en)?account|de (?:docent|leerkracht) logt in)\b", "", remaining)
                if not re.search(barrier, rest):
                    account = "learner-free"

    # “Unplugged” alone can refer to one activity in a digital course.
    device = "unknown"
    requires = re.sub(r"\bgeen (?:computer|laptop|apparaat) (?:nodig|vereist)\b", "", fields)
    if re.search(r"\b(?:computer|laptop|apparaat) (?:en (?:een )?[\w-]+account )?(?:nodig|vereist|per student)\b", requires):
        device = "required"
    elif (re.search(r"\b(?:zonder (?:computers?|apparaat)|geen (?:computer|apparaat) (?:nodig|vereist))\b",
                    text + " " + (record.get("purpose") or "").casefold())
          or re.search(r"\b(?:bruikbaar op papier|op papier (?:te gebruiken|uit te voeren)|de opdracht kan op papier)\b", text)
          or "zonder computer" in (record.get("keywords") or [])):
        device = "free"
    return account, device


def filter_attributes(record, *, classroom=False):
    account, device = lesson_conditions(record, classroom=classroom)
    languages = ",".join(record.get("language") or ["unknown"])
    cost = COST_LABELS.get(record.get("costType"), "Kosten onbekend")
    roles = set(record.get("audiences") or [])
    users = []
    if classroom or roles.intersection(LEARNER_AUDIENCES):
        users.append("klas")
    if roles.intersection(TEAM_AUDIENCES):
        users.append("team")
    terms = [record.get("title"), record.get("description"), record.get("purpose"),
             record.get("availabilityText"), record.get("subtype"), *sorted(roles),
             *(record.get("keywords") or []), *(record.get("themes") or [])]
    search_text = escape(" ".join(term for term in terms if term))
    return (f'data-gebruik="{" ".join(users)}" data-search-context="{search_text}" '
            f'data-directory-language="{escape(languages)}" data-directory-cost="{escape(cost)}" '
            f'data-account="{account}" data-device="{device}"')


def access_labels(record):
    """Keep cost and any access condition consistent with the title index."""
    cost, access = record.get("costType"), record.get("accessType")
    labels = [COST_LABELS.get(cost, "Kosten onbekend")]
    if access != "public" and not (access == "paid" and cost == "paid"):
        labels.append(ACCESS_LABELS.get(access, "Toegang niet vastgesteld"))
    return labels


def card_context(record, minutes, action, heading):
    """Keep the visible control short and its search text independent of the card title."""
    conditions = " · ".join(access_labels(record))
    duration = duration_html = ""
    if type(minutes) is int and minutes > 0:
        duration = f"{minutes} " + ("minuut" if minutes == 1 else "minuten")
        duration_html = f'<data value="{minutes}" data-directory-minutes>{duration}</data> volgens de maker · '
    facts = f'<strong class="lesson-time">{duration_html}{conditions}</strong>'
    description = " · ".join(filter(None, (duration, conditions)))
    summary = (f'<summary aria-label="{action} bij {escape(heading)}" '
               f'aria-description="{description}">{action}</summary>')
    return facts, summary


def source_minutes(record, lesson=None):
    """Keep package duration separate from the time of a specific activity."""
    if not lesson:
        return record.get("sourceMinutes")
    if lesson.get("sourceMinutes") is not None:
        return lesson["sourceMinutes"]
    sources = official_sources(record)
    if sources and sources[0]["url"] == lesson["sourceUrl"]:
        return record.get("sourceMinutes")
    return None


def lesson_card(record, sector_group=None):
    lesson = record["lessonStart"]
    level = escape(lesson["level"])
    subjects = ", ".join(escape(name) for name in record.get("subjects", []))
    languages = ", ".join(LANGUAGES[code] for code in record.get("language", []) if code in LANGUAGES)
    sectors = " ".join(value for value in lesson["sectors"] if not sector_group or value in sector_group)
    facts = [f'<div><dt>Niveau</dt><dd data-directory-sectors="{escape(sectors)}">{level}</dd></div>']
    if subjects:
        facts.append(f'<div><dt>Vakgebied</dt><dd data-directory-subject>{subjects}</dd></div>')
    if languages:
        facts.append(f'<div><dt>Materiaaltaal</dt><dd>{languages}</dd></div>')
    if lesson.get("learningGoal"):
        facts.append(f'<div><dt>Leerdoel</dt><dd data-directory-goal>{escape(lesson["learningGoal"])}</dd></div>')
    if lesson.get("activityType"):
        facts.append(f'<div><dt>Activiteit</dt><dd data-directory-activity>{escape(lesson["activityType"])}</dd></div>')
    minutes = source_minutes(record, lesson)
    public_id = record["id"]
    record_id = quote(public_id, safe="")
    title = record["title"]
    material_attributes = ''
    if (re.fullmatch(r"[a-z0-9][a-z0-9-]{1,99}", public_id)
            and 2 <= len(title.strip()) <= 160 and not re.search(r"[\x00-\x1f\x7f]", title)):
        material_attributes = f' data-atlas-item-id="{escape(public_id)}" data-atlas-item-title="{escape(title)}"'
    provider = escape(record.get("providerName") or "")
    attribution = f' van {provider}' if provider else ''
    context, summary = card_context(record, minutes, "Voorbereiding en nabespreking", lesson["question"])
    return f"""<article>
  <h3>{escape(lesson['question'])}</h3>
  {context}
  <p data-directory-task>{escape(lesson['task'])}</p>
  <dl {filter_attributes(record, classroom=True)} data-goal-context="{escape(record.get('purpose') or '')}">{''.join(facts)}</dl>
  <details>{summary}
    <p><strong>Voorbereiding</strong> {escape(lesson['preparation'])}</p>
    <p><strong>Nabespreking</strong> {escape(lesson['reflection'])}</p>
  </details>
  <p><a href="{escape(lesson['sourceUrl'])}" data-atlas-usage="lesson-open"{material_attributes}>{escape(title)}</a>{attribution}</p>
  <a class="directory-card-link" href="../aanbod/{record_id}/">Bekijk de leskaart<span class="directory-sr"> bij {escape(record['title'])}</span></a>
</article>"""


def material_card(record, sectors, sources):
    title = escape(record["title"])
    record_id = quote(record["id"], safe="")
    subjects = escape(", ".join(record.get("subjects", [])))
    languages = escape(", ".join(LANGUAGES.get(code, code) for code in record.get("language", [])))
    maker = escape(record.get("providerName", ""))
    goal = escape(record.get("purpose") or "")
    practical = record.get("availabilityText")
    context, summary = card_context(record, record.get("sourceMinutes"), "Praktische informatie", record["title"])
    practical_note = (f'<details>{summary}<p>{escape(practical)}</p></details>'
                      if practical and practical != record.get("description") else "")
    links = [f'<a href="{escape(source["url"])}">{escape(source.get("label") or "Open de bron")}</a>' for source in sources]
    return f"""<article data-material data-source-goal="{goal}">
  <h3>{title}</h3>
  {context}
  <p data-directory-activity>{escape(record.get("description", ""))}</p>
  <dl {filter_attributes(record)}><div><dt>Maker</dt><dd>{maker}</dd></div>
    <div><dt>Sector</dt><dd data-directory-sectors="{escape(' '.join(sectors))}">{escape(', '.join(sectors))}</dd></div>
    <div><dt>Vakgebied</dt><dd data-directory-subject>{subjects}</dd></div>
    <div><dt>Materiaaltaal</dt><dd>{languages}</dd></div></dl>
  {practical_note}
  <p>{' · '.join(links)}</p>
  <a class="directory-card-link" href="../aanbod/{record_id}/">Bekijk de leskaart<span class="directory-sr"> bij {title}</span></a>
</article>"""


def worksheet_card(identifier, sheet):
    slug = identifier.removeprefix("werkblad-")
    title = escape(sheet["title"])
    return f"""<article data-worksheet>
  <h3>{title}</h3>
  <strong class="lesson-time">Gratis</strong>
  <dl data-gebruik="klas" data-directory-language="nl" data-directory-cost="Gratis"
      data-exercises="{escape(' '.join(sheet.get('tasks', [])))}">
    <div><dt>Niveau</dt><dd data-directory-sectors="{escape(' '.join(sheet['sectors']))}">{escape(sheet['level'])}</dd></div>
    <div><dt>Vakgebied</dt><dd data-directory-subject>{escape(', '.join(sheet['subjects']))}</dd></div>
    <div><dt>Leerdoel</dt><dd data-directory-goal>{escape(sheet['goal'])}</dd></div>
    <div><dt>Activiteit</dt><dd data-directory-activity>{escape(sheet['activity'])}</dd></div>
  </dl>
  <nav aria-label="Werkblad {title}"><a href="./leerling/{slug}/">Open leerlingblad<span class="directory-sr"> bij {title}</span></a>
    <a class="directory-card-link" href="../#{identifier}" hidden>Open docentversie<span class="directory-sr"> bij {title}</span></a></nav>
</article>"""


def guide_materials(records):
    """Apply the same admission rules to the interactive guide and sector overviews."""
    for record in records:
        if record.get("status") != "available" or record.get("offerCategory") != "materials":
            continue
        lesson = record.get("lessonStart")
        sources = official_sources(record)
        if lesson and (not valid_lesson_start(record) or not _canonical_locator(lesson["sourceUrl"])):
            continue
        if lesson or sources:
            yield record, lesson, sources


def generate_lesson_directory(root: Path, destination: Path) -> None:
    raw = (root / "data/data-v2.js").read_text(encoding="utf-8").strip()
    published = json.loads(raw.removeprefix("window.ATLAS_RECORDS=").removesuffix(";"))["records"]
    grouped = {key: [] for key, _, _ in SECTOR_GROUPS}
    materials = []
    subjects = set()
    for record, lesson, sources in guide_materials(published):
        subjects.update(record.get("subjects") or [])
        if not lesson:
            materials.append((record, record.get("sectors", []), sources))
            continue
        extra = [sector for sector in record.get("sectors", []) if sector not in lesson["sectors"]]
        if extra and sources:
            materials.append((record, extra, sources))
        matches = [key for key, _, sectors in SECTOR_GROUPS if sectors.intersection(lesson["sectors"])]
        for key in matches or ["overig"]:
            grouped[key].append(record)
    links, sections = [], []
    worksheets = load_worksheets(root)
    subjects.update(subject for sheet in worksheets.values() for subject in sheet["subjects"])
    if worksheets:
        links.append('<a href="#werkbladen">Werkbladen</a>')
        cards = ''.join(worksheet_card(key, sheet) for key, sheet in worksheets.items())
        sections.append(f'<section aria-labelledby="werkbladen"><h2 id="werkbladen">Werkbladen van de Atlas</h2>{cards}</section>')
    sectors_present = {sector for rows in grouped.values() for row in rows for sector in row["lessonStart"]["sectors"]}
    sectors_present.update(sector for sheet in worksheets.values() for sector in sheet["sectors"])
    if materials:
        sectors_present.update(sector for _, sectors, _ in materials for sector in sectors)
        links.insert(0, '<a href="#materialen">Lesmateriaal van makers</a>')
        cards = "".join(material_card(*item) for item in sorted(materials, key=lambda x: x[0]["title"].casefold()))
        sections.append(f'<section aria-labelledby="materialen"><h2 id="materialen">Lesmateriaal van makers</h2>{cards}</section>')
    sector_labels = {"PO": "Primair onderwijs", "VO": "Voortgezet onderwijs", "MBO": "Middelbaar beroepsonderwijs",
                     "HBO": "Hoger beroepsonderwijs", "WO": "Wetenschappelijk onderwijs"}
    sector_labels.update({value: value for value in sorted(sectors_present - sector_labels.keys())})
    for key, title, group in SECTOR_GROUPS:
        if not grouped[key]:
            continue
        links.append(f'<a href="#{key}">{title}</a>')
        cards = [lesson_card(row, group) for row in sorted(grouped[key], key=lambda row: row["title"].casefold())]
        sections.append(f'<section aria-labelledby="{key}"><h2 id="{key}">{title}</h2>{"".join(cards)}</section>')
    languages = dict(LANGUAGES)
    for record in published:
        if record.get("offerCategory") == "materials":
            for code in record.get("language") or []:
                languages.setdefault(code, code)
    template = Template((root / "scripts/lesson_directory.html").read_text(encoding="utf-8"))
    sector_links = [f'<a href="./{code.lower()}/">{label}</a>'
                    for code, (label, _) in SECTOR_GUIDES.items() if code in sectors_present]
    page = template.substitute(
        guide_title="Lesmateriaal over AI voor in de klas",
        guide_description="Zoek AI-lesmateriaal voor po, vo, mbo, hbo en wo. Combineer vak, leerdoel en beschikbare lestijd en open de les of het werkblad bij de maker.",
        sector_guides=(f'<nav aria-label="Lesmateriaal per onderwijssector">{" ".join(sector_links)}</nav>'
                       if sector_links else ""),
        language_options="".join(f'<option value="{escape(key)}">{escape(label)}</option>' for key, label in languages.items()),
        cost_options="".join(f'<option>{label}</option>' for label in [*COST_LABELS.values(), "Kosten onbekend"]),
        sector_options="".join(f'<option value="{escape(key)}">{escape(title)}</option>' for key, title in sector_labels.items()),
        subject_options="".join(f'<option value="{escape(subject)}"></option>' for subject in sorted(subjects, key=str.casefold)),
        navigation=(f'<details class="directory-jumps"><summary>Spring naar een onderdeel</summary>'
                    f'<nav aria-label="Onderdelen van de lesgids">{"".join(links)}</nav></details>') if links else "",
        sections="\n".join(sections) or "<p>Er zijn momenteel geen beschikbare lesstarts.</p>",
    )
    destination.parent.mkdir(parents=True, exist_ok=True)
    destination.write_text(versioned_html(root, page, document_dir=root / "lesmateriaal"), encoding="utf-8")
    if worksheets:
        render_pupil_pages(worksheets, destination.parent, root)
