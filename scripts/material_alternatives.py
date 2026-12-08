"""Find classroom materials with an overlapping task in the public catalogue."""
import re
from itertools import chain

from lesson_directory import LEARNER_AUDIENCES


NON_TOPIC_TAG = re.compile(
    r"ai|kunstmatige intelligentie|les|lesstarts?|lesmateriaal|werkblad|docentenhandleiding|brugklas|"
    r"groep(?:en)?\s+\d.*|leerjaar\s+\d.*|(?:vanaf\s+)?\d+(?:\s*[-–]\s*\d+)?\s*jaar", re.I
)


def lesson_levels(record):
    grades, ages = set(), set()
    for text in chain(record.get("keywords", []), [(record.get("lessonStart") or {}).get("level", ""), record.get("subtype") or ""]):
        if re.search(r"\bbrugklas\b", text, re.I):
            grades.add("brugklas")
        for group in re.findall(r"\bgroep(?:en)?\s+([1-8](?:\s*(?:[-–/,]|t/m|tot en met|en)\s*[1-8])*)\b", text, re.I):
            grades.update(f"groep {n}" for n in re.findall(r"[1-8]", group))
            for first, last in re.findall(r"([1-8])\s*(?:[-–]|t/m|tot en met)\s*([1-8])", group, re.I):
                grades.update(f"groep {n}" for n in range(int(first), int(last) + 1))
        for first, last in re.findall(r"\b(\d{1,2})\s*[-–]\s*(\d{1,2})\s*jaar\b", text, re.I):
            ages.update(range(int(first), int(last) + 1))
    return grades, ages


def classroom_alternatives(records):
    lessons = []
    for record in records:
        if record.get("offerCategory") != "materials" or record.get("status") != "available":
            continue
        # A lesson start may concern a narrower sector than its parent collection.
        sectors = (record.get("lessonStart") or {}).get("sectors", [])
        if LEARNER_AUDIENCES.intersection(record.get("audiences", [])):
            sectors = record.get("sectors", [])
        if not sectors:
            continue
        subjects = set(record.get("subjects", []))
        subject_names = {subject.casefold() for subject in subjects}
        keywords = {word.casefold(): word for word in record.get("keywords", [])
                    if word.casefold() not in subject_names and not NON_TOPIC_TAG.fullmatch(word)}
        lessons.append((record, set(sectors), subjects, keywords, lesson_levels(record)))

    alternatives = {}
    for source, sectors, subjects, keywords, (grades, ages) in lessons:
        ranked = []
        for target, other_sectors, other_subjects, other_keywords, (other_grades, other_ages) in lessons:
            common_sectors = sectors.intersection(other_sectors)
            if source["id"] == target["id"] or not common_sectors:
                continue
            shared_grades = grades.intersection(other_grades)
            if (grades and other_grades and not shared_grades) or (ages and other_ages and ages.isdisjoint(other_ages)):
                continue
            shared_subjects = subjects.intersection(other_subjects)
            shared_keywords = keywords.keys() & other_keywords.keys()
            if not shared_subjects or not shared_keywords:
                continue
            languages = set(source.get("language", [])).intersection(target.get("language", []))
            if not languages.difference({"unknown", "Meertalig"}):
                continue
            # A maker's keyword appearing in the other lesson's title is a more
            # specific signal than a common catalogue tag such as mediawijsheid.
            title_matches = sorted(word for word in keywords.keys() | other_keywords.keys()
                                   if (word in keywords and re.search(rf"(?<!\w){re.escape(word)}(?!\w)", target["title"], re.I))
                                   or (word in other_keywords and re.search(rf"(?<!\w){re.escape(word)}(?!\w)", source["title"], re.I)))
            topic = title_matches[0] if title_matches else sorted(shared_keywords)[0]
            labels = [keywords.get(topic) or other_keywords[topic], ", ".join(sorted(shared_grades or common_sectors)),
                      target.get("subtype")]
            reason = " · ".join(label for label in labels if label)
            rank = (bool(title_matches), bool(shared_grades or ages.intersection(other_ages)),
                    len(shared_keywords), len(shared_subjects), len(common_sectors))
            ranked.append((rank, target["id"], reason))
        if ranked:
            ranked.sort(key=lambda entry: entry[1])
            ranked.sort(key=lambda entry: entry[0], reverse=True)
            alternatives[source["id"]] = [{"id": item, "match": reason} for _, item, reason in ranked[:3]]
    return alternatives
