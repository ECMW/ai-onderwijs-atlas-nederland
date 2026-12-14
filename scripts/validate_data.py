#!/usr/bin/env python3
"""Validate canonical Atlas records and the permanent source library."""
from __future__ import annotations

import argparse
from datetime import date
import json
import re
from pathlib import Path

from contribution_quality import application_deadline_errors, commercial_field_errors, subject_field_errors
from offer_categories import offer_category_errors
from publication_scope import publication_exclusion_errors
from source_library import source_library_errors


ROOT = Path(__file__).resolve().parents[1]
RECORD_TYPES = {
    "organization", "programme", "product", "service", "guidance", "training",
    "book", "subsidy", "funding_call", "pilot", "practice_example", "community",
    "standard", "legislation", "policy_document", "research_project",
    "identified_need", "white_spot",
}
STATUSES = {
    "available", "pilot", "in_development", "planned", "open_call", "closed_call",
    "archived", "needs_verification", "identified_need", "unknown",
}
VERIFICATION_STATUSES = {
    "verified", "recently_checked", "stale", "changed", "broken_source", "needs_review",
}


def isbn13_is_valid(value: object) -> bool:
    """Validate a 978/979 ISBN-13, including its check digit."""
    if not isinstance(value, str) or not re.fullmatch(r"97[89]\d{10}", value):
        return False
    digits = [int(character) for character in value]
    expected = (10 - sum(
        digit * (1 if index % 2 == 0 else 3)
        for index, digit in enumerate(digits[:12])
    ) % 10) % 10
    return digits[-1] == expected


def _calendar_day(value: object) -> bool:
    if not isinstance(value, str):
        return False
    try:
        return date.fromisoformat(value).isoformat() == value
    except ValueError:
        return False


def _ordered_days(days: object) -> bool:
    return (isinstance(days, list) and bool(days) and all(_calendar_day(day) for day in days)
            and days == sorted(set(days)))


def _valid_public_registration(record: dict, days: list) -> bool:
    details = record["trainingDetails"]
    if "publicRegistration" not in details:
        return True
    proof = details["publicRegistration"]
    if (not isinstance(proof, dict) or set(proof) - {"checkedOn", "dates", "validBefore"}
            or details["format"] != "Met begeleider"
            or record.get("accessType") != "registration_required"):
        return False
    checked, dates = proof.get("checkedOn"), proof.get("dates")
    verified = record.get("lastVerified")
    if (not _calendar_day(checked) or not _calendar_day(verified) or checked > verified
            or not _ordered_days(dates) or not all(day in days for day in dates)
            or checked >= dates[0]):
        return False
    until = proof.get("validBefore")
    return "validBefore" not in proof or (_calendar_day(until) and checked < until <= dates[-1])


def valid_training_details(record: dict) -> bool:
    details = record["trainingDetails"]
    if (record.get("recordType") != "training" or not isinstance(details, dict)
            or details.get("format") not in ("Met begeleider", "Zelf een teamsessie geven", "Zelfstudie")
            or not isinstance(details.get("participation"), str) or not details["participation"].strip()):
        return False
    start, end = record.get("startDate"), record.get("endDate")
    starts = details.get("startDates", [])
    if "startDates" in details and (start or end or not _ordered_days(starts)):
        return False
    if "sessions" not in details:
        return _valid_public_registration(record, starts or [start])
    sessions = details["sessions"]
    if details["format"] != "Met begeleider" or not isinstance(sessions, list):
        return False
    if not all(isinstance(item, dict) and set(item) == {"date", "label"}
               and isinstance(item["label"], str) and item["label"].strip() for item in sessions):
        return False
    days = [item["date"] for item in sessions]
    return (_ordered_days(days) and set(starts).issubset(days)
            and _valid_public_registration(record, days)
            and (start is None or (_calendar_day(start) and start <= days[0]))
            and (end is None or (_calendar_day(end) and days[-1] <= end)))


def valid_lesson_start(record: dict) -> bool:
    lesson = record["lessonStart"]
    fields = ("level", "question", "preparation", "task", "reflection", "sourceUrl")
    if not isinstance(lesson, dict) or not all(isinstance(lesson.get(key), str) and lesson[key].strip() for key in fields):
        return False
    for key in ("learningGoal", "activityType"):
        if key in lesson and (not isinstance(lesson[key], str) or not lesson[key].strip()):
            return False
    if "sourceMinutes" in lesson and (type(lesson["sourceMinutes"]) is not int or lesson["sourceMinutes"] < 1):
        return False
    sectors = lesson.get("sectors")
    if not isinstance(sectors, list) or not sectors or not all(sector in record.get("sectors", []) for sector in sectors):
        return False
    return any(source.get("sourceType") == "official" and source.get("url") == lesson["sourceUrl"]
               for source in record.get("sourceUrls", []))


def validation_errors(root: Path) -> tuple[list[str], int]:
    records = json.loads((root / "data" / "records.json").read_text(encoding="utf-8"))
    errors: list[str] = subject_field_errors(records)
    identifiers = [record.get("id") for record in records]
    if len(identifiers) != len(set(identifiers)):
        errors.append("IDs zijn niet uniek")
    book_isbns: list[str] = []

    for record in records:
        errors.extend(application_deadline_errors(record))
        errors.extend(commercial_field_errors(record))
        errors.extend(offer_category_errors(record))
        errors.extend(publication_exclusion_errors(record))
        identifier = record.get("id")
        if "trainingDetails" in record and not valid_training_details(record):
            errors.append(f"{identifier}: ongeldige scholingsvorm, deelname-informatie, startdata, bijeenkomsten of openbare inschrijving")
        if "sourceMinutes" in record and (record.get("offerCategory") != "materials"
                                          or type(record["sourceMinutes"]) is not int or record["sourceMinutes"] < 1):
            errors.append(f"{identifier}: sourceMinutes vereist lesmateriaal met een positieve hele bronduur")
        if "lessonStart" in record and not valid_lesson_start(record):
            errors.append(f"{identifier}: onvolledige lesstart, afwijkende sector of ontbrekende officiële lesbron")
        if not isinstance(identifier, str) or not identifier.strip():
            errors.append("Record mist een geldige ID")
        if not record.get("title"):
            errors.append(f"{identifier}: titel ontbreekt")
        if record.get("recordType") not in RECORD_TYPES:
            errors.append(f"{identifier}: ongeldig recordType")
        if (
            record.get("status") not in STATUSES
            or record.get("verificationStatus") not in VERIFICATION_STATUSES
        ):
            errors.append(f"{identifier}: ongeldige status")
        if (
            record.get("verificationStatus") == "verified"
            and (not record.get("lastVerified") or not record.get("sourceUrls"))
        ):
            errors.append(f"{identifier}: verified zonder datum/bron")
        if record.get("recordType") == "white_spot" and record.get("status") == "available":
            errors.append(f"{identifier}: witte vlek beschikbaar")
        if record.get("recordType") == "book":
            authors = record.get("authors")
            language = record.get("language")
            isbn = record.get("isbn")
            if (
                record.get("legacyType") != "Boek"
                or record.get("bookCategory") not in {"reading", "study", "practice"}
                or not isinstance(authors, list)
                or not authors
                or not all(isinstance(author, str) and author.strip() for author in authors)
                or not isbn13_is_valid(isbn)
                or not isinstance(language, list)
                or "nl" not in language
            ):
                errors.append(f"{identifier}: boek mist legacyType Boek, geldige boeksoort, auteur(s), ISBN-13 of Nederlandse taalcode")
            if isinstance(isbn, str):
                book_isbns.append(isbn)
        for source in record.get("sourceUrls", []):
            if not re.match(r"^https?://[^\s]+$", source.get("url", "")):
                errors.append(f"{identifier}: ongeldige URL")
        for related_id in (
            record.get("relatedIds", [])
            + record.get("parentIds", [])
            + record.get("childIds", [])
        ):
            if related_id not in identifiers:
                errors.append(f"{identifier}: relatie naar onbekend ID {related_id}")

    for isbn in sorted({value for value in book_isbns if book_isbns.count(value) > 1}):
        errors.append(f"Dubbel ISBN-13 bij boeken: {isbn}")

    errors.extend(source_library_errors(root))
    return errors, len(records)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--root", type=Path, default=ROOT)
    args = parser.parse_args()
    errors, record_count = validation_errors(args.root.resolve())
    print("\n".join(errors) if errors else f"OK: {record_count} records")
    return 1 if errors else 0


if __name__ == "__main__":
    raise SystemExit(main())
