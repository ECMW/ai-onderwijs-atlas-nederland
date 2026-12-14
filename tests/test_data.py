import json,re,unittest
from pathlib import Path
import sys
R=Path(__file__).parents[1]; D=json.loads((R/'data/records.json').read_text(encoding='utf-8'))
sys.path.insert(0,str(R/'scripts'))
from validate_data import isbn13_is_valid, valid_lesson_start, valid_training_details
class DataTests(unittest.TestCase):
 def test_public_registration_requires_checked_dates_and_registration_access(self):
  proof = {'checkedOn': '2026-12-14', 'dates': ['2027-01-21', '2027-02-18'], 'validBefore': '2027-01-21'}
  details = {'format': 'Met begeleider', 'participation': 'Per reeks', 'publicRegistration': proof,
             'sessions': [{'date': day, 'label': 'Webinar'} for day in proof['dates']]}
  course = {'recordType': 'training', 'accessType': 'registration_required',
            'lastVerified': '2026-12-14', 'trainingDetails': details}
  self.assertTrue(valid_training_details(course))
  for invalid in [None, True, [], {}, dict(proof, extra=True), dict(proof, dates=[]),
                  dict(proof, dates=['2027-01-22']), dict(proof, dates=proof['dates'][::-1]),
                  dict(proof, checkedOn='2026-12-15'), dict(proof, validBefore='2026-12-14'),
                  dict(proof, validBefore='2027-02-30'), dict(proof, validBefore='2027-03-01')]:
   with self.subTest(invalid=invalid):
    self.assertFalse(valid_training_details(dict(course, trainingDetails=dict(details, publicRegistration=invalid))))
  for access in ('restricted', 'public', 'unknown'):
   self.assertFalse(valid_training_details(dict(course, accessType=access)))
  single = dict(details, publicRegistration={'checkedOn':'2026-12-14', 'dates':['2027-01-21']})
  single.pop('sessions')
  self.assertFalse(valid_training_details(dict(course, trainingDetails=single)))
  self.assertTrue(valid_training_details(dict(course, startDate='2027-01-21', trainingDetails=single)))
  self.assertTrue(valid_training_details(dict(course, trainingDetails=dict(single, startDates=proof['dates']))))
  self.assertFalse(valid_training_details(dict(course, startDate='2027-01-21', trainingDetails=dict(single, format='Zelfstudie'))))

 def test_unique_ids(self): self.assertEqual(len(D),len({x['id'] for x in D}))
 def test_titles(self): self.assertTrue(all(x.get('title') for x in D))
 def test_verified_complete(self): self.assertTrue(all(x.get('lastVerified') and x.get('sourceUrls') for x in D if x['verificationStatus']=='verified'))
 def test_white_spots(self): self.assertFalse(any(x['recordType']=='white_spot' and x['status']=='available' for x in D))
 def test_public_projection_is_verified_existing_material(self):
  payload=(R/'data/data-v2.js').read_text(encoding='utf-8').removeprefix('window.ATLAS_RECORDS=').removesuffix(';\n')
  projection=json.loads(payload); public=projection['records']
  self.assertTrue(public)
  self.assertTrue(all(x['recordType'] not in ('white_spot','identified_need') for x in public))
  self.assertTrue(all(x['legacyType'] not in ('Witte vlek','Behoefte') for x in public))
  self.assertTrue(all(x['verificationStatus'] in ('verified','recently_checked') for x in public))
  self.assertTrue(all(any(s.get('url') and s.get('sourceType')=='official' for s in x.get('sourceUrls',[])) for x in public))
  eligible=[x for x in D if 'publicationExclusion' not in x and x['recordType'] not in ('white_spot','identified_need') and x['legacyType'] not in ('Witte vlek','Behoefte') and x['verificationStatus'] in ('verified','recently_checked') and any(s.get('url') and s.get('sourceType')=='official' for s in x.get('sourceUrls',[]))]
  self.assertEqual({x['id'] for x in public},{x['id'] for x in eligible})
  self.assertEqual(projection['metadata']['recordCount'],len(public))
  self.assertEqual(json.loads((R/'data/metadata.json').read_text(encoding='utf-8'))['recordCount'],len(public))
 def test_public_data_script_is_cache_busted(self):
  html=(R/'index.html').read_text(encoding='utf-8')
  self.assertRegex(html,r'<script src="data/data-v2\.js\?v=[^"]+"></script>')
 def test_urls(self): self.assertTrue(all(re.match(r'^https?://',s['url']) for x in D for s in x.get('sourceUrls',[])))
 def test_relations(self):
  ids={x['id'] for x in D}; self.assertTrue(all(r in ids for x in D for r in x.get('relatedIds',[])))
 def test_no_html(self): self.assertFalse(any(re.search(r'<[^>]+>',str(x.get('description') or '')) for x in D))
 def test_lesson_start_requires_its_own_level_task_and_official_source(self):
  item=next(row for row in D if row.get('lessonStart'))
  lesson=item['lessonStart']
  self.assertTrue(valid_lesson_start(item))
  older={key:value for key,value in lesson.items() if key not in ('learningGoal','activityType','sourceMinutes')}
  self.assertTrue(valid_lesson_start({**item,'lessonStart':older}))
  self.assertTrue(valid_lesson_start({**item,'lessonStart':{**older,'sourceMinutes':60}}))
  for patch in [{'sectors':[]},{'sectors':['onbekend']},{'task':'  '},{'sourceUrl':'https://example.org/other'},
                {'learningGoal':' '},{'activityType':[]},{'sourceMinutes':True},{'sourceMinutes':'50'},
                {'sourceMinutes':0},{'sourceMinutes':-1},{'sourceMinutes':2.5},{'sourceMinutes':None}]:
   with self.subTest(patch=patch):
    self.assertFalse(valid_lesson_start({**item,'lessonStart':{**lesson,**patch}}))
  self.assertFalse(valid_lesson_start({**item,'sourceUrls':[{'url':lesson['sourceUrl'],'sourceType':'secondary'}]}))
 def test_course_editions_do_not_expire_the_whole_course(self):
  details = {'format': 'Met begeleider', 'participation': 'Per persoon', 'startDates': ['2027-02-19', '2027-05-14']}
  course = {'recordType': 'training', 'trainingDetails': details}
  self.assertTrue(valid_training_details(course))
  self.assertFalse(valid_training_details(dict(course, endDate='2027-02-19')))
  for dates in [['2027-02-30'], ['2027-05-14', '2027-02-19'], ['2027-05-14'] * 2, [], '2027-05-14']:
   with self.subTest(dates=dates):
    self.assertFalse(valid_training_details(dict(course, trainingDetails=dict(details, startDates=dates))))
 def test_training_sessions_are_real_ordered_days_with_labels(self):
  one = {'date': '2028-02-29', 'label': 'Eerste bijeenkomst'}
  two = {'date': '2028-03-01', 'label': 'Vervolg'}
  details = {'format': 'Met begeleider', 'participation': 'Online', 'sessions': [one, two]}
  course = {'recordType': 'training', 'trainingDetails': details}
  self.assertTrue(valid_training_details(course))
  for sessions in [None, [], one, '2028-02-29', [None], ['2028-02-29'], [{}], [{'date': one['date']}],
                   [dict(one, label='  ')], [dict(one, label=1)], [dict(one, extra=True)],
                   [dict(one, date=None)], [dict(one, date=[])], [dict(one, date='2027-02-29')],
                   [dict(one, date='20280229')], [dict(one, date='2028-W09-2')], [two, one],
                   [one, dict(one, label='Andere titel')]]:
   with self.subTest(sessions=sessions):
    self.assertFalse(valid_training_details(dict(course, trainingDetails=dict(details, sessions=sessions))))
  for mode in ['Zelfstudie', 'Zelf een teamsessie geven']:
   self.assertFalse(valid_training_details(dict(course, trainingDetails=dict(details, format=mode))))
 def test_training_sessions_respect_period_and_cover_separate_starts(self):
  sessions = [{'date': day, 'label': 'Online'} for day in ['2027-02-19', '2027-02-26', '2027-05-14']]
  details = {'format': 'Met begeleider', 'participation': 'Inschrijven', 'sessions': sessions}
  course = {'recordType': 'training', 'trainingDetails': details}
  self.assertTrue(valid_training_details(dict(course, startDate='2027-02-19', endDate='2027-05-14')))
  self.assertTrue(valid_training_details(dict(course, startDate='2026-10-01', endDate='2027-06-01')))
  for bounds in [{'startDate': '2027-02-20'}, {'endDate': '2027-05-13'},
                 {'startDate': '2026-02-29'}, {'endDate': '2027-05-32'}]:
   with self.subTest(bounds=bounds):
    self.assertFalse(valid_training_details(dict(course, **bounds)))
  editions = dict(details, startDates=['2027-02-19', '2027-05-14'])
  self.assertTrue(valid_training_details(dict(course, trainingDetails=editions)))
  self.assertFalse(valid_training_details(dict(course, trainingDetails=dict(editions, sessions=sessions[:-1]))))
 def test_book_isbns_are_valid_and_unique(self):
  books=[x for x in D if x.get('recordType')=='book']; isbns=[x.get('isbn') for x in books]
  self.assertTrue(all(x.get('legacyType')=='Boek' for x in books))
  self.assertTrue(all(isbn13_is_valid(value) for value in isbns)); self.assertEqual(len(isbns),len(set(isbns)))
 def test_book_required_lists_are_nonempty_and_typed(self):
  books=[x for x in D if x.get('recordType')=='book']
  self.assertTrue(all(isinstance(x.get('authors'),list) and x['authors'] for x in books))
  self.assertTrue(all(isinstance(x.get('language'),list) and 'nl' in x['language'] for x in books))
 def test_isbn13_rejects_bad_checksum_prefix_and_type(self):
  self.assertTrue(isbn13_is_valid('9789490574901'))
  self.assertFalse(isbn13_is_valid('9789490574902'))
  self.assertFalse(isbn13_is_valid('9779490574901'))
  self.assertFalse(isbn13_is_valid(9789490574901))
if __name__=='__main__': unittest.main()
