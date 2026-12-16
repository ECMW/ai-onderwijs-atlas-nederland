"""Render permanent HTML addresses from the same public projection as the Atlas."""
import json
import re
import unicodedata
from collections import defaultdict
from datetime import date, datetime, timezone
from html import escape
from pathlib import Path
from string import Template
from urllib.parse import urlencode
from xml.etree import ElementTree

from catalogue_feed import CATALOGUE_URL, FUNDING_TYPES, official_sources, record_description, write_catalogue_feed
from contribution_quality import commercial_field_errors
from lesson_directory import ACCESS_LABELS, COST_LABELS, LANGUAGES, SECTOR_GUIDES, access_labels, guide_materials, source_minutes
from public_assets import versioned_html
from validate_data import valid_lesson_start


BASE_URL = CATALOGUE_URL.removesuffix("aanbod/")
GENERATED_MARKER = '<meta name="generator" content="Atlas aanbodcatalogus">'
SLUG = re.compile(r"[a-z0-9]+(?:-[a-z0-9]+)*")
MONTHS = "januari februari maart april mei juni juli augustus september oktober november december".split()


def read_public_projection(root):
    raw = (root / "data/data-v2.js").read_text(encoding="utf-8").strip()
    projection = json.loads(raw.removeprefix("window.ATLAS_RECORDS=").removesuffix(";"))
    seen = set()
    for record in projection["records"]:
        identifier = record["id"]
        if not SLUG.fullmatch(identifier) or identifier in seen:
            raise ValueError(f"Ongeldig of dubbel publiek aanbod-ID: {identifier}")
        seen.add(identifier)
    return projection


def title_key(title):
    normalized = unicodedata.normalize("NFKD", title.casefold())
    return "".join(char for char in normalized if not unicodedata.combining(char))


def past_training(record):
    end = record.get("endDate") or ""
    return ((record.get("recordType") == "training" or record.get("legacyType") == "Training")
            and bool(date_markup(end)) and end < datetime.now(timezone.utc).date().isoformat())


def language_label(record):
    return ", ".join(LANGUAGES.get(code, code) for code in record.get("language") or [])


def funding_notice(record):
    status = record.get("status")
    if status == "closed_call":
        return "<strong>Aanvraag gesloten</strong>"
    if status not in {"planned", "in_development", "open_call"}:
        return ""
    end = record.get("applicationDeadlineAt") or record.get("applicationDeadline") or record.get("fundingDeadline")
    label = "Aangekondigd" if status == "planned" else "Controleer de openstelling"
    if not date_markup(end):
        return "" if status == "in_development" else label
    now = datetime.now(timezone.utc)
    if "T" in end:
        instant = datetime.fromisoformat(end)
        if instant.utcoffset() is None:
            return label
        past = instant <= now
    else:
        past = end < now.date().isoformat()
    if past:
        return "<strong>Aanvraag gesloten</strong>"
    return f'<strong data-atlas-end="{escape(end)}">{label}</strong>'


def meeting_marker(record):
    end = record.get("endDate")
    if not date_markup(end) or record.get("status") not in {"planned", "available"}:
        return ""
    details = record.get("trainingDetails") or {}
    labels = [s.get("label") for s in details.get("sessions") or [] if s.get("date") == end]
    same_day = end == record.get("startDate")
    info = labels[0] if len(labels) == 1 else ""
    if same_day and not details.get("sessions"):
        info = details.get("participation") or record.get("availabilityText")
    label = "Bijeenkomst" if same_day else "Laatste bijeenkomst"
    return f'<strong data-atlas-end="{escape(end)}" data-session="{escape(info or "")}">{label}</strong>'


def directory_facts(record):
    kind = record.get("legacyType") or ""
    status = record.get("status")
    material = record.get("offerCategory") == "materials"
    label = "Oproep" if kind == "Call" else kind
    if material and kind in {"Handreiking", "Product"}:
        label = record.get("subtype") or kind
    labels = [escape(label)]
    if kind in FUNDING_TYPES:
        # A published deadline does not guarantee that applications are still accepted.
        notice = funding_notice(record)
        if notice:
            labels.append(notice)
            deadline = date_markup(record.get("applicationDeadlineAt") or record.get("applicationDeadline") or record.get("fundingDeadline"))
            if deadline:
                labels.append(f"Deadline {deadline}")
    elif kind != "Organisatie":
        if kind == "Training" and not past_training(record) and (marker := meeting_marker(record)):
            labels.extend([marker, date_markup(record["endDate"])])
        labels.extend([escape(", ".join(record.get("sectors") or [])), escape(language_label(record))])
        minutes = record.get("sourceMinutes")
        if material and isinstance(minutes, int) and minutes > 0:
            labels.append(f"{minutes} min")
        labels.extend(access_labels(record))
    if record.get("commercialStatus") == "commercial" and not commercial_field_errors(record):
        labels.append("Commercieel aanbod")
    state = {"archived": "Gearchiveerd",
             "in_development": "In ontwikkeling", "pilot": "Pilot"}.get(status)
    if past_training(record):
        state = "Afgelopen"
    if state and state != label:
        labels.insert(1, f"<strong>{state}</strong>")
    return " · ".join(label for label in labels if label)


def directory_content(records):
    groups = defaultdict(list)
    for record in sorted(records, key=lambda row: (title_key(row["title"]), row["id"])):
        letter = title_key(record["title"])[0].upper()
        groups[letter if "A" <= letter <= "Z" else "0–9"].append(record)
    jumps = []
    sections = []
    for letter in sorted(groups):
        anchor = f"letter-{letter.lower()}" if letter != "0–9" else "overige"
        jumps.append(f'<a href="#{anchor}">{letter}</a>')
        items = []
        for record in groups[letter]:
            title = escape(record["title"])
            provider = record.get("providerName")
            name = f' <span class="offer-provider">· {escape(provider)}</span>' if provider and provider != record["title"] else ""
            items.append(f'<li><div><a href="{record["id"]}/">{title}</a>{name}</div>'
                         f'<div class="offer-summary">{directory_facts(record)}</div></li>')
        sections.append(f'<section><h2 id="{anchor}">{letter}</h2><ul class="offer-index" role="list">{"".join(items)}</ul></section>')
    return f"""<header><h1>Aanbod van A tot Z</h1>
      <p>Kent u de titel? Kies een beginletter. Met de filters zoekt u in {len(records)} vermeldingen op sector, doelgroep en kosten.</p>
      <nav aria-label="Meer zoekmogelijkheden"><a href="../#zoeken">Zoek met filters</a><a href="../lesmateriaal/">Kies een les</a><a href="../#praktijkgids">Hulp bij AI-vragen</a></nav>
      <details class="offer-method"><summary>Hoe kiest de Atlas het aanbod?</summary>
        <div id="selectie">
          <p>E.C.M. Willems beheert de AI &amp; Onderwijs Atlas Nederland. De Atlas verzamelt bronnen over AI die bruikbaar zijn in het onderwijs of bij onderwijsonderzoek. Elke vermelding verwijst naar de oorspronkelijke aanbieder.</p>
          <p><strong>Voor de les</strong> tellen het leerdoel, de doelgroep en wat er nodig is om de opdracht uit te voeren. Leerlingen kunnen bijvoorbeeld leren hoe AI beelden maakt. In een zorgopleiding beoordelen studenten of de activiteiten die AI voorstelt bij hun cliënten passen.</p>
          <p><strong>Voor onderzoek</strong> neemt de Atlas ook bredere methoden en oproepen op. Zo kan een regeling voor internationale samenwerking ruimte bieden aan onderzoek naar AI in de klas. Bekijk bij elke oproep wie mag aanvragen.</p>
          <p><strong>De controledatum</strong> bij de bron geeft aan wanneer de informatie is nagekeken. Een vermelding is geen keurmerk. Ook een commerciële aanbieder kan gratis materiaal delen. Soms is registratie nodig.</p>
          <a href="../#bijdragen">Materiaal voorstellen of een fout melden</a>
        </div>
      </details>
    </header>
    <nav class="offer-letters" aria-label="Ga naar een beginletter">{"".join(jumps)}</nav>
    {"".join(sections)}
    <p><a href="index.json">Catalogus als JSON</a></p>"""


def date_markup(value):
    if not isinstance(value, str) or not value:
        return ""
    try:
        instant = datetime.fromisoformat(value) if "T" in value else None
        day = instant.date() if instant else date.fromisoformat(value)
    except ValueError:
        return ""
    label = f"{day.day} {MONTHS[day.month - 1]} {day.year}"
    if instant and instant.utcoffset() is not None:
        offset = instant.strftime("%z")
        label += f" om {instant:%H:%M} uur (UTC{offset[:3]}:{offset[3:]})"
    return f'<time datetime="{escape(value)}">{escape(label)}</time>'


def funding_section(record):
    applicants = ", ".join(record.get("applicantTypes") or [])
    conditions = record.get("eligibility") or ""
    opening = date_markup(record.get("applicationOpenDate"))
    deadline = date_markup(record.get("applicationDeadlineAt") or record.get("applicationDeadline") or record.get("fundingDeadline"))
    amount = record.get("fundingAmount")
    rows = [("Wie kan aanvragen?", escape(applicants or conditions or "Zie de officiële voorwaarden")),
            ("Deelnamevoorwaarden", escape(conditions) if applicants and conditions != applicants else ""),
            ("Indienen vanaf", opening), ("Uiterste indiening", deadline or "Geen uiterste datum bevestigd"),
            ("Bedrag", escape(amount) if amount and amount != "Nog niet ingevuld" else "")]
    facts = "".join(f"<div><dt>{label}</dt><dd>{value}</dd></div>" for label, value in rows if value)
    return f'<section><h2>Aanvraag en voorwaarden</h2><dl class="offer-application">{facts}</dl></section>'


def availability_notice(record):
    if record.get("recordType") != "training" and record.get("legacyType") != "Training":
        if record.get("legacyType") in FUNDING_TYPES and (notice := funding_notice(record)):
            search = urlencode({"type": "Subsidie of call,Subsidie", "status": "Open voor aanvragen"})
            return f'<p>{notice} · <a href="../../#zoeken?{escape(search)}">Bekijk open subsidies en calls</a></p>'
        if record.get("status") in {"closed_call", "archived"}:
            label = "Aanvraag gesloten" if record.get("status") == "closed_call" else "Gearchiveerd"
            deadline = date_markup(record.get("applicationDeadlineAt") or record.get("applicationDeadline") or record.get("fundingDeadline"))
            return f'<p><strong>{label}</strong>{f" · Uiterste indiening {deadline}" if deadline else ""}</p>'
        return ""
    end = record.get("endDate") or ""
    last = date_markup(end)
    if past_training(record):
        label = f"<strong>Afgelopen op {last}</strong>"
    elif record.get("status") == "archived":
        label = "Deze scholing is gearchiveerd."
    elif last and (marker := meeting_marker(record)):
        label = f'{marker} · {last}'
    else:
        return ""
    search = {"type": "Training", "status": "Direct beschikbaar"}
    if record.get("sectors"):
        search["sector"] = ",".join(record["sectors"])
    sectors = record.get("sectors") or []
    agenda = "?sector=" + sectors[0] if len(sectors) == 1 and sectors[0] in SECTOR_GUIDES else ""
    return (f'<p class="training-notice">{label} · <a href="../../#agenda{agenda}">Bekijk komende bijeenkomsten</a> · '
            f'<a href="../../#zoeken?{escape(urlencode(search))}">Direct beschikbare scholing</a></p>')


def material_purpose(record, description, lesson=None):
    if record.get("offerCategory") != "materials" or record.get("status") != "available":
        return ""
    purpose = record.get("purpose")
    if not isinstance(purpose, str):
        return ""

    def key(text):
        return " ".join((text or "").split()).casefold().rstrip(".!?")

    goal = key(purpose)
    if goal in {"", "nog niet ingevuld", "niet vastgesteld", "onbekend"}:
        return ""
    shown = [record["title"], record.get("subtype"), description, record.get("availabilityText")]
    if lesson:
        shown.extend([lesson["question"], lesson["task"]])
    if any(key(text) == goal for text in shown):
        return ""
    return f'<section><h2>Doel en gebruik</h2><p>{escape(purpose.strip())}</p></section>'


def offer_content(record, description, provider_terms=None, alternatives=(), *, in_assessment_guide=False):
    sources = official_sources(record)
    if not sources:
        raise ValueError(f'Geen openbare officiële bron voor {record["id"]}')
    funding = record.get("legacyType") in FUNDING_TYPES
    rows = [("Aanbieder", record.get("providerName") or "Aanbieder niet vermeld"), ("Type aanbod", record.get("legacyType")),
            ("Onderwijssector", ", ".join(record.get("sectors") or [])), ("Voor wie", ", ".join(record.get("audiences") or [])),
            ("Vakgebied", ", ".join(record.get("subjects") or []))]
    if not funding:
        rows.extend([("Toegang", ACCESS_LABELS.get(record.get("accessType"), "Toegang niet vastgesteld")),
                     ("Kosten", COST_LABELS.get(record.get("costType"), "Kosten onbekend"))])
    rows.append(("Taal", language_label(record)))
    facts = [f"<div><dt>{label}</dt><dd>{escape(value)}</dd></div>" for label, value in rows if value]
    verified = date_markup(record.get("lastVerified"))
    checked = f"Bron gecontroleerd op {verified}. " if verified else "Controledatum niet bekend. "
    material = record.get("offerCategory") == "materials"
    marker = " data-material-source" if material else ""
    links = "".join(f'<li><a href="{escape(s["url"])}"{marker}>{escape(s.get("label") or record["providerName"])}</a></li>' for s in sources)
    funding_note = "<p>Controleer de voorwaarden bij de aanbieder.</p>" if funding else ""
    practical = funding_section(record) if funding else ""
    lesson = record.get("lessonStart")
    if (lesson and record.get("status") == "available" and valid_lesson_start(record)
            and any(source["url"] == lesson["sourceUrl"] for source in sources)):
        practical = f"""<section><h2>Opdracht voor de klas</h2><p>{escape(lesson['question'])}</p>
          <nav aria-label="Klasopdracht"><a href="../../#leerlingblad?item={record['id']}">Open leerlingblad</a></nav>
          <details><summary>Lees de opdracht</summary><p>{escape(lesson['task'])}</p></details></section>"""
    purpose = material_purpose(record, description, lesson if practical and not funding else None)
    reuse = ""
    if record.get("offerCategory") == "materials":
        source = next((s for s in sources if "licentie bij de maker" in s.get("label", "").lower()), None)
        if not source:
            source = next((s for s in sources if any(
                term in s.get("label", "").lower() for term in ("licentie", "gebruiksvoorwaarden")
            )), None)
        if not source and provider_terms:
            source = next((provider_terms[org] for org in record.get("organizationIds", [])
                           if org in provider_terms), None)
        url = (source or sources[0])["url"]
        license_text = record.get("license") or (
            "De Atlas heeft hiervoor geen gebruiksvoorwaarden vastgelegd. "
            "Controleer bij de maker of je het materiaal mag aanpassen of in je leeromgeving mag plaatsen."
        )
        reuse = (f'<details><summary>Mag ik dit aanpassen of delen?</summary><p>{escape(license_text)}</p>'
                f'<a href="{escape(url)}">Bekijk de bron bij de maker</a></details>')
    conditions = record.get("eligibility")
    access_details = (f"<details><summary>Bekijk de deelnamevoorwaarden</summary><p>{escape(conditions)}</p></details>"
                      if not funding and conditions and conditions != "Nog niet ingevuld" else "")
    book_facts = ""
    if record.get("recordType") == "book":
        year = record.get("publicationYear") or (record.get("publicationDate") or "")[:4]
        fields = [", ".join(record.get("authors") or []), str(year or ""),
                  f'ISBN {record["isbn"]}' if record.get("isbn") else ""]
        book_facts = " · ".join(escape(field) for field in fields if field)
    lesson_facts = ""
    availability = ""
    if record.get("offerCategory") == "materials":
        minutes = record.get("sourceMinutes")
        labels = [record.get("subtype"), ", ".join(record.get("sectors") or []),
                  f"{minutes} minuten" if minutes else ""]
        lesson_facts = " · ".join(escape(label) for label in labels if label)
        availability = record.get("availabilityText") or ""
    training = record.get("trainingDetails") or {}
    training_facts = escape(training.get("participation", ""))
    dates = ", ".join(date_markup(day) for day in training.get("startDates", []))
    training_dates = f"<p>Gepubliceerde startdata: {dates}</p>" if dates else ""
    sources_section = (f"<section><h2>Officiële bronnen</h2>{funding_note}<ul>{links}</ul>"
                       f'<p class="offer-check">{checked}<a href="../#selectie">Hoe kiest de Atlas het aanbod?</a></p></section>')
    comparison = (f'<p><a href="../../{ASSESSMENT_PATH}">Vergelijk bronnen over AI en toetsing in de keuzegids</a></p>'
                  if in_assessment_guide else "")
    show_training_source = bool(training) and record.get("status") == "available" and len(sources) == 1
    other_lessons = ""
    if alternatives:
        items = "".join(f'<li><a href="../{escape(other["id"])}/">{escape(other["title"])}</a>'
                        f'<p>{escape(reason)}</p></li>' for other, reason in alternatives)
        other_lessons = f'<details class="lesson-options"><summary>Vergelijkbaar lesmateriaal ({len(alternatives)})</summary><ul>{items}</ul></details>'
    guide_link = ' · <a href="../../lesmateriaal/" data-lesson-directory-link>Lesgids</a>' if material else ""
    content = f"""<nav aria-label="Broodkruimel"><a href="../">Aanbod van A tot Z</a>{guide_link}</nav>
    <header><h1>{escape(record["title"])}</h1>{availability_notice(record)}
      {f'<p class="material-key-facts">{book_facts or lesson_facts or training_facts}</p>' if book_facts or lesson_facts or training_facts else ''}{training_dates}
      {sources_section if show_training_source else ""}
      <p>{escape(description)}</p>{f'<p>{escape(availability)}</p>' if availability and availability != description else ''}</header>
    {reuse}{practical if funding else ""}
    {"" if show_training_source else sources_section}{comparison}{purpose}
    {share_material(record["id"]) if material else ""}
    {other_lessons}
    {practical if not funding else ""}
    <dl class="offer-facts">{''.join(facts)}</dl>{access_details}
    <nav aria-label="Naar de interactieve Atlas"><a href="../../#item/{record["id"]}">Open deze kaart in de interactieve Atlas</a> · <a href="../../#item/{record["id"]}?actie=vergelijken">Kies voor vergelijking of overleg</a> · <a href="../../#bijdragen?item={record["id"]}">Geef een correctie door over deze vermelding</a></nav>"""
    return content, [source["url"] for source in sources]


def share_material(identifier):
    canonical = f"{CATALOGUE_URL}{identifier}/"
    rows = []
    for label, url in (
        ("Vaste link voor je studiewijzer of collega", canonical),
        ("Link voor LinkedIn", canonical + "?via=linkedin"),
        ("Link voor WhatsApp", canonical + "?via=whatsapp"),
    ):
        rows.append(f'<div><label>{label}<input type="url" readonly value="{escape(url)}"></label>'
                    f'<button type="button" hidden aria-label="Kopieer {label[0].lower() + label[1:]}">Kopieer</button></div>')
    return ('<details class="material-share"><summary id="delen">Deel dit materiaal</summary>'
            + "".join(rows) + '<p role="status"></p></details>')


def render_page(template, title, description, canonical, content, schema_type, sources=(), material_id=None,
                *, sector_guide=False, site_title="AI & Onderwijs Atlas Nederland"):
    schema = {"@context": "https://schema.org", "@type": schema_type, "url": canonical,
              "name": title, "description": description, "inLanguage": "nl"}
    if sources:
        schema["citation"] = list(sources)
    marker = " data-atlas-lesson-directory" if sector_guide else ""
    if material_id:
        marker = f' data-atlas-public-material="{escape(material_id)}" data-atlas-material-title="{escape(title)}"'
    return template.substitute(
        title=escape(title), description=escape(description), canonical=escape(canonical), content=content,
        material_marker=marker, site_title=escape(site_title),
        schema=json.dumps(schema, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c"),
    )


ASSESSMENT_PATH = "thema/ai-en-toetsing/"


def write_sitemap(site, projection, sector_codes=(), assessment_guide=False):
    urls = ["", "lesmateriaal/", "aanbod/"]
    urls.extend(f"lesmateriaal/{code.lower()}/" for code in sector_codes)
    if assessment_guide:
        urls.append(ASSESSMENT_PATH)
    for key in projection.get("worksheets", {}):
        slug = key.removeprefix("werkblad-")
        if not key.startswith("werkblad-") or not SLUG.fullmatch(slug):
            raise ValueError(f"Ongeldig werkblad-ID: {key}")
        urls.append(f"lesmateriaal/leerling/{slug}/")
    urls.extend(f'aanbod/{r["id"]}/' for r in projection["records"])
    document = ElementTree.Element("urlset", xmlns="http://www.sitemaps.org/schemas/sitemap/0.9")
    for path in sorted(urls):
        ElementTree.SubElement(ElementTree.SubElement(document, "url"), "loc").text = BASE_URL + path
    ElementTree.indent(document)
    ElementTree.ElementTree(document).write(site / "atlas-sitemap.xml", encoding="utf-8", xml_declaration=True)


def write_sector_guides(site, records, worksheets, template):
    selections = defaultdict(list)
    for record, lesson, sources in guide_materials(records):
        lesson_sectors = set(lesson["sectors"]) if lesson else set()
        material_sectors = set(record.get("sectors", [])) if sources else set()
        for code in SECTOR_GUIDES.keys() & (lesson_sectors | material_sectors):
            selections[code].append((record, lesson if code in lesson_sectors else None))
    sector_codes = []
    for code, (_, title) in SECTOR_GUIDES.items():
        path = site / "lesmateriaal" / code.lower() / "index.html"
        canonical = f"{BASE_URL}lesmateriaal/{code.lower()}/"
        sheets = [(key, sheet) for key, sheet in worksheets.items() if code in sheet["sectors"]]
        if code not in selections and not sheets:
            if (path.is_file() and not path.is_symlink() and path.resolve() == site.resolve() / path.relative_to(site)
                    and GENERATED_MARKER in path.read_text(encoding="utf-8")):
                path.unlink()
            continue
        entries = sorted(selections[code], key=lambda item: title_key(item[0]["title"]))
        classroom, other = [], []
        for record, lesson in entries:
            link = f'<a href="../../aanbod/{record["id"]}/">{escape(record["title"])}</a>'
            maker = escape(record.get("providerName") or "")
            credit = f' <span class="offer-provider">· {maker}</span>' if maker else ""
            facts = [language_label(record), *access_labels(record)]
            minutes = source_minutes(record, lesson)
            if isinstance(minutes, int) and minutes > 0:
                facts.insert(0, f"{minutes} min")
            summary = escape(" · ".join(filter(None, facts)))
            entry = f'<li>{link}{credit}<p class="offer-summary">{summary}</p>'
            if lesson:
                classroom.append(f'{entry}<p>{escape(lesson["level"])} · {escape(lesson["question"])}</p></li>')
            else:
                other.append(f'{entry}</li>')
        handouts = []
        for key, sheet in sorted(sheets, key=lambda item: title_key(item[1]["title"])):
            slug = key.removeprefix("werkblad-")
            name = escape(sheet["title"])
            level = escape(sheet["level"])
            handouts.append(
                f'<li><a href="../leerling/{slug}/">{name}</a>'
                f'<p>{level} · <a href="../../#{key}" aria-label="Docentversie bij {name}">Docentversie</a></p></li>')
        sections = "".join(f'<section><h2>{heading}</h2><ul>{"".join(items)}</ul></section>'
                           for heading, items in (("Werkbladen van de Atlas", handouts),
                                                  ("Lesstarts voor de klas", classroom), ("Les- en werkmateriaal", other))
                           if items)
        intro = ""
        if entries:
            count = "1 materiaal" if len(entries) == 1 else f"{len(entries)} materialen"
            intro = f"Bekijk {count} met de naam van de maker en een link naar de oorspronkelijke bron."
        if sheets:
            intro = (intro + " Open een leerlingblad van de Atlas om het te delen of af te drukken.").strip()
        example = next((lesson["question"] for _, lesson in entries if lesson and lesson["sectors"] == [code]), "")
        description = " ".join(filter(None, (title + ".", example, intro)))
        content = (f'<nav aria-label="Broodkruimel"><a href="../">Lesgids voor alle onderwijssectoren</a></nav>'
                   f'<header><h1>{title}</h1><p>{intro}</p>'
                   f'<a href="../#selectie?sector={code}">Zoek in de lesgids voor deze sector op vak, lestijd of trefwoord</a></header>{sections}')
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(render_page(template, title, description, canonical, content, "CollectionPage", sector_guide=True),
                        encoding="utf-8")
        sector_codes.append(code)
    return sector_codes


def write_assessment_guide(site, records_by_id, template, body):
    title = "Keuzegids AI en toetsing: welke bron past bij jouw vraag?"
    description = ("Twijfel je over AI bij opdrachten of tentamens? Vergelijk drie Nederlandse "
                   "handreikingen voor toetsafspraken, toetsontwerp en opleidingsbeleid.")
    choices = {
        "waaier": ("ai-waaier-voor-toetsen", "AI-waaier van Npuls", "Open de AI-waaier bij Npuls"),
        "toolkit": ("toolkit-ai-in-je-toetsontwerp", "Toolkit van De Haagse Hogeschool",
                    "Open de toolkit op SURF Communities"),
        "visie": ("visie-op-toetsing-examinering-en-ai-en-handreikingen", "Visie en vier handreikingen van Npuls",
                  "Open de visie en handreikingen bij Npuls"),
    }
    links, source_by_id = {}, {}
    for key, (identifier, label, action) in choices.items():
        record = records_by_id.get(identifier)
        sources = official_sources(record) if record else []
        if not sources or record.get("status") == "archived":
            links[f"{key}_card"] = "Momenteel niet beschikbaar"
            links[key] = "Deze bron is momenteel niet beschikbaar via de Atlas."
            continue
        url = sources[0]["url"]
        source_by_id[identifier] = url
        card = f'<a data-assessment-card="{key}" href="../../aanbod/{identifier}/">'
        links[f"{key}_card"] = f'{card}{escape(label)}</a>'
        links[key] = (f'<a data-assessment-source href="{escape(url)}">{escape(action)}</a> · '
                      f'{card}Bekijk de Atlas-kaart voor {escape(record["title"])}</a>')
    canonical = BASE_URL + ASSESSMENT_PATH
    content = Template(body.read_text(encoding="utf-8")).substitute(title=escape(title), canonical=escape(canonical), **links)
    path = site / ASSESSMENT_PATH / "index.html"
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(render_page(template, title, description, canonical,
                                content, "CollectionPage", source_by_id.values(), site_title="AI & Onderwijs Atlas"),
                    encoding="utf-8")
    return set(source_by_id)


def generate_offer_directory(root: Path, site: Path) -> None:
    projection = read_public_projection(root)
    records = projection["records"]
    directory = site / "aanbod"
    directory.mkdir(exist_ok=True, parents=True)
    source = Template((root / "scripts/offer_page.html").read_text(encoding="utf-8"))

    def page_template(base, document_dir, sharing=False, sector_guide=False, timed=False):
        measured = sharing or sector_guide
        scripts = [f'<meta name="atlas-goatcounter-site" content="ecmw">'] if measured else []
        if timed:
            scripts.append(f'<script defer src="{base}/atlas-time.js"></script>')
        if sharing:
            scripts.append(f'<script defer src="{base}/material-share.js"></script>')
        if measured:
            scripts.append(f'<script defer src="{base}/analytics.js"></script>')
        footer = ('<footer><details><summary>Over de bezoekersmeting</summary>'
                  '<div data-footer-notes></div></details></footer>') if measured else ""
        markup = source.safe_substitute(base=base, material_scripts="\n  ".join(scripts), material_footer=footer)
        return Template(versioned_html(root, markup, document_dir=document_dir))

    index_template = page_template("..", root / "aanbod", timed=True)
    timed_template = page_template("../..", root / "aanbod/item", timed=True)
    detail_template = page_template("../..", root / "aanbod/item")
    assessment_body = root / "scripts/assessment_guide.html"
    share_template = (page_template("../..", root / "aanbod/item", sharing=True)
                      if assessment_body.is_file() or any(r.get("offerCategory") == "materials" for r in records) else None)
    index = render_page(index_template, "Aanbod van A tot Z",
                        "Vind materialen, hulpmiddelen, onderzoeken en financieringsmogelijkheden over AI in het Nederlandse onderwijs.",
                        CATALOGUE_URL, directory_content(records), "CollectionPage")
    (directory / "index.html").write_text(index, encoding="utf-8")
    provider_terms = {record["id"]: source for record in records for source in official_sources(record)
                      if source.get("label") == "Gebruiksvoorwaarden bij de maker"}
    by_id = {record["id"]: record for record in records}
    assessment_ids = (write_assessment_guide(site, by_id, share_template, assessment_body)
                      if assessment_body.is_file() else set())
    alternatives = projection.get("materialAlternatives", {})
    for record in records:
        description = record_description(record)
        suggestions = [(by_id[item["id"]], item["match"]) for item in alternatives.get(record["id"], [])]
        content, sources = offer_content(record, description, provider_terms, suggestions,
                                         in_assessment_guide=record["id"] in assessment_ids)
        path = directory / record["id"]
        path.mkdir(exist_ok=True)
        material = record.get("offerCategory") == "materials"
        template = share_template if material else timed_template if 'data-atlas-end=' in content else detail_template
        page = render_page(template, record["title"], description,
                           f'{CATALOGUE_URL}{record["id"]}/', content, "WebPage", sources,
                           material_id=record["id"] if material else None)
        (path / "index.html").write_text(page, encoding="utf-8")
    write_catalogue_feed(directory / "index.json", records)
    worksheets = projection.get("worksheets", {})
    sector_template = page_template("../..", root / "lesmateriaal/po", sector_guide=True)
    sector_codes = write_sector_guides(site, records, worksheets, sector_template)
    write_sitemap(site, projection, sector_codes, assessment_body.is_file())
    # Rebuilding in place must also withdraw a page once its public record disappears.
    current = {record["id"] for record in records}
    for page in directory.glob("*/index.html"):
        if (page.parent.name not in current and SLUG.fullmatch(page.parent.name)
                and not page.parent.is_symlink() and not page.is_symlink()
                and page.resolve().is_relative_to(directory.resolve())
                and GENERATED_MARKER in page.read_text(encoding="utf-8")):
            page.unlink()
