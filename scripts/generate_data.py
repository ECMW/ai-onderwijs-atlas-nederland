import json
from datetime import date
from pathlib import Path
from contribution_quality import application_deadline_errors, subject_field_errors
from lesson_directory import generate_lesson_directory
from material_alternatives import classroom_alternatives
from offer_directory import generate_offer_directory
from public_assets import versioned_html
from promote_contribution import dutch_date
from publication_scope import duplicate_redirects
from worksheet_pages import load_worksheets

R = Path(__file__).parents[1]


def is_publishable(record):
    """Alleen aantoonbaar bestaand en recent gecontroleerd aanbod publiceren."""
    if 'publicationExclusion' in record:
        return False
    if record.get('recordType') in {'identified_need', 'white_spot'}:
        return False
    if record.get('legacyType') in {'Behoefte', 'Witte vlek'}:
        return False
    if record.get('verificationStatus') not in {'verified', 'recently_checked'}:
        return False
    return any(
        source.get('url') and source.get('sourceType') == 'official'
        for source in record.get('sourceUrls', [])
    )


def generate(root: Path = R, generated_on: date | None = None) -> None:
    records = json.loads((root / 'data/records.json').read_text(encoding='utf-8'))
    meta = json.loads((root / 'data/metadata.json').read_text(encoding='utf-8'))
    published = [record for record in records if is_publishable(record)]
    # This is the date of an actual generated edition, not a claim that every
    # individual source was checked today. Record verification dates stay intact.
    public_meta = {**meta, 'updated': dutch_date(generated_on or date.today()), 'recordCount': len(published)}
    redirects, errors = duplicate_redirects(records, published)
    errors.extend(subject_field_errors(records))
    for record in records:
        errors.extend(application_deadline_errors(record))
    if errors:
        raise ValueError('; '.join(errors))
    public_meta.pop('recordRedirects', None)
    if redirects:
        public_meta['recordRedirects'] = redirects
    (root / 'data/metadata.json').write_text(
        json.dumps(public_meta, ensure_ascii=False, indent=2) + '\n', encoding='utf-8'
    )
    projection = {'metadata': public_meta, 'records': published}
    alternatives = classroom_alternatives(published)
    if alternatives:
        projection['materialAlternatives'] = alternatives
    worksheets = load_worksheets(root)
    if worksheets:
        projection['worksheets'] = worksheets
    (root / 'data/data-v2.js').write_text(
        'window.ATLAS_RECORDS=' + json.dumps(
            projection, ensure_ascii=False, separators=(',', ':')
        ) + ';\n', encoding='utf-8'
    )
    (root / 'data/search-index.json').write_text(json.dumps([
        {'id': item['id'], 'text': ' '.join(str(value) for value in [
            item['title'], item.get('providerName'), item.get('description'), *item.get('keywords', []),
            *item.get('subjects', []),
            'les lesstart lesstarts' if item.get('lessonStart') else None,
            item.get('lessonStart', {}).get('learningGoal'), item.get('lessonStart', {}).get('activityType')
        ] if value)} for item in published
    ], ensure_ascii=False), encoding='utf-8')

    # Changing data or frontend code must also change the browser cache key.
    index = root / 'index.html'
    index.write_text(versioned_html(root, index.read_text(encoding='utf-8')), encoding='utf-8')
    if (root / 'scripts/lesson_directory.html').is_file():
        generate_lesson_directory(root, root / 'lesmateriaal/index.html')
    if (root / 'scripts/offer_page.html').is_file():
        generate_offer_directory(root, root)


if __name__ == '__main__':
    generate()
