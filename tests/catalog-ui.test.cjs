const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const catalogue = fs.readFileSync(path.join(__dirname, '..', 'catalog.js'), 'utf8');
const boot = "  addEventListener('hashchange', route); addEventListener('popstate', route); route();";
assert.equal(catalogue.split(boot).length, 2, 'Test hook must replace exactly the route startup');
const instrumented = catalogue.replace(boot, `  window.testCatalogue = {
    doctorateEntries, openDoctorates, agendaEntries, agendaList, agendaHref, meeting: window.AtlasTime.meeting,
    pilotSheetText, renderPilotDecision, renderWorksheet, renderMinutesCheck, renderStudentAssignment, renderExamCases,
    renderLearningEvidence, renderPracticeGuide, practiceCasesMarkup,
    commercialLabel, commercialBadge, commercialDetails, offerFacts, costLabel, publicationDate, addedDate, datedOffers, newOffersMarkup, papersMarkup, paperRis, requestPaperEdition, matchingPapers, comparisonTitle, sortRecords, stateHref, parseState, hasIntent, resultsMarkup, simpleCard,
    facet, bindFacetLists, facetSelectionLabel, contributionFormUrl, contributionPrompt, teaserCard, booksMarkup, bookContextMarkup,
    recordContextMarkup, queryMatchQuality, queryMatches, sortRecords,
    homeFilterPanel, catalogFilterPanel, recordsForCriteria, renderDetail, researchPage, renderAssessment, readAssessmentDraft, assessmentParts, renderTeamTrial,
    lessonQueryGroups: window.AtlasSearch.lessonQueryGroups, suggestionData, criteriaForQuery, lessonDestination, relatedThemes, renderPracticeRules, filterKeys: FILTER_KEYS,
    effectiveStatus, statusLabel, practicalDateRows, trustTone, filterValues, serializeFilterValues,
    accessLabel, accessOptions: Object.values(ACCESS_LABELS), recordThemes, themeOptions, route, syncFactDisclosure,
    searchForm, bindSearchPage, bindResultsControls, bindFilterDrawer, bindLessonCopy, sourceActionLabel, sourceCitation, copySourceCitation, meetingSheetMarkup, renderComparison, renderToolChoice,
    options: SORT_OPTIONS, getState: () => state, setState: value => { state = value; }
  };`);

function record(id, date, title = id) {
  return { id, title, publicationDate: date, recordType: 'guidance', legacyType: 'Handreiking',
    providerName: 'Voorbeeld', description: 'Uitleg over privacy', themes: ['Privacy en AVG'],
    sectors: ['HBO'], audiences: ['Docenten'], keywords: [], status: 'available',
    verificationStatus: 'verified', lastVerified: '2099-12-31',
    changeHistory: [{ date: '2099-12-31', type: 'added' }],
    sourceUrls: [{ url: 'https://example.org/' + id, sourceType: 'official' }] };
}
function load(records = [], hash = '#zoeken', overrides = {}) {
  const media = () => ({ matches: false });
  const context = vm.createContext({
    window: { ATLAS_RECORDS: { records, metadata: {}, worksheets: require('../data/worksheets.json') }, matchMedia: media },
    document: { querySelector: selector => selector === 'main' ? {} : null },
    localStorage: { getItem: () => null }, location: { hash }, matchMedia: media,
    URLSearchParams, Intl, ...overrides
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'atlas-search.js'), 'utf8'), context);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'atlas-time.js'), 'utf8'), context);
  vm.runInContext(instrumented, context);
  context.window.testCatalogue.parseState();
  return context.window.testCatalogue;
}

test('open PhDs use explicit position labels, country and topics, then actual application deadlines', () => {
  const opening = (id, fields = {}) => ({...record(id), recordType:'funding_call', status:'open_call',
    subtype:'Betaalde duale promotieplaats', applicationDeadline:'2027-01-10', geographicScope:'Nederland', ...fields});
  const api = load([
    opening('unknown', {applicationDeadline:''}),
    opening('date'),
    opening('time', {applicationDeadlineAt:'2027-01-10T10:00:00+01:00'}),
    opening('first', {subtype:'PhD', keywords:['promotieplaats','Noorwegen','wiskundedidactiek'],
      geographicScope:'Europa', themes:['Onderzoek','AI-geletterdheid'], applicationDeadline:'2027-01-04'}),
    opening('german', {keywords:['Duitsland'], geographicScope:'Europa', applicationDeadline:'2027-01-13'}),
    opening('future', {applicationOpenDate:'2027-01-11', applicationDeadline:'2027-01-14'}),
    opening('hidden', {publicationExclusion:{}}), opening('closed', {status:'closed_call'}),
    opening('grant', {subtype:'Financiering',keywords:['promoveren','PhD']}),
    opening('pilot', {recordType:'programme', keywords:['promotieplaats']}),
  ]);
  const all = api.doctorateEntries();
  const list = date => api.openDoctorates(all, Date.parse(date));
  const ids = date => Array.from(list(date), e => e.record.id);
  const start = '2027-01-04T22:59:59Z';
  assert.deepEqual(ids(start), ['first','time','date','german','unknown']);
  assert.deepEqual(Array.from(list(start)[0].topics), ['Wiskundedidactiek','AI-geletterdheid']);
  assert.deepEqual(Array.from(list(start), e => e.country), ['Noorwegen','Nederland','Nederland','Duitsland','Nederland']);
  assert.deepEqual(ids('2027-01-04T23:00:00Z'), ['time','date','german','unknown']);
  assert.deepEqual(ids('2027-01-10T09:00:00Z'), ['date','german','unknown']);
  assert.deepEqual(ids('2027-01-10T23:00:00Z'), ['german','future','unknown']);
});

test('short speaking tasks match inspreken while other uses of zelf keep their terms', () => {
  const {lessonQueryGroups} = load();
  const groups = query => JSON.parse(JSON.stringify(lessonQueryGroups(query)));
  for (const phrase of ['zelf inspreken', 'zelf laten inspreken']) {
    assert.deepEqual(groups(phrase), [[['inspreken']]]);
  }
  assert.deepEqual(groups('zonder zelf inspreken'), [[['zonder']], [['zelf']], [['inspreken']]]);
  assert.deepEqual(groups('zelf beoordelen'), [[['zelf']], [['beoordelen']]]);
});

test('only an unambiguous end time retires a meeting on the day, in Dutch local time', () => {
  const date = '2026-12-16', end = Date.parse(date + 'T09:00:00Z');
  const label = 'Masterclass 09.00 tot 10.00 uur';
  const single = {...record('single'), recordType:'training', legacyType:'Training', startDate:date, endDate:date,
    trainingDetails:{participation:label}};
  const series = {...single, id:'series', endDate:'2026-12-17',
    trainingDetails:{sessions:[{date,label},{date:'2026-12-17',label:'Vervolg'}]}};
  const unknown = {...single,id:'unknown',trainingDetails:{}};
  const api = load([single, series, unknown]);
  assert.equal(api.meeting(label, end-1), 'ongoing');
  assert.equal(api.meeting(label, end), 'ended');
  assert.equal(api.meeting('09:00–10:00 uur', Date.parse('2026-06-08T08:00:00Z')), 'ended');
  for (const ambiguous of ['09.00 uur', 'ca. '+label, 'Inschrijven van 09:00-10:00 uur', label+' GMT',
    label+' of 11.00-12.00 uur', '23.00–01.00 uur']) assert.equal(api.meeting(ambiguous, end), 'unknown');
  const finished = [];
  const active = api.agendaEntries(date,'','',false,end,finished);
  assert.equal(finished.length,2);
  assert.deepEqual(Array.from(active, e => e.record.id),['unknown','series']);
  assert.match(api.agendaList(active,date), /Eindtijd niet bevestigd/);
  assert.equal(api.effectiveStatus(single,date,end-1),'available');
  assert.equal(api.effectiveStatus(single,date,end),'archived');
  assert.equal(api.effectiveStatus(series,date,end),'available');
  assert.equal(api.effectiveStatus(unknown,date,end),'available');
});

test('agenda separates sessions, independent starts and individual meetings in Dutch date order', () => {
  const training = (id, fields) => ({...record(id), recordType:'training', legacyType:'Training', ...fields});
  const api = load([
    training('series', {costType:'paid', startDate:'2027-01-03', endDate:'2027-04-04',
      trainingDetails:{sessions:[{date:'2027-01-03',label:'Eerste'}, {date:'2027-02-01',label:'Vervolg & afronding'}]}}),
    training('choices', {costType:'free', sectors:['PO','VO'], trainingDetails:{startDates:['2027-01-10','2027-02-03']}}),
    training('single', {startDate:'2027-01-11', title:'<lezen>'}),
    training('duplicate', {costType:'paid', trainingDetails:{startDates:['2027-01-22'], sessions:[{date:'2027-01-22',label:'Op locatie'}]}}),
    training('past', {startDate:'2026-01-01',endDate:'2027-04-01'}),
    training('archived', {startDate:'2027-02-03',status:'archived'}),
    training('ended', {startDate:'2027-01-10', endDate:'2027-01-10'}),
    training('invalid', {startDate:'2027-02-30'}),
    training('undated', {endDate:'2027-01-12'}),
    training('private', {startDate:'2027-01-12',publicationExclusion:{}}),
    {...record('call'),recordType:'funding_call',startDate:'2027-01-15'}
  ]);
  const today = '2027-01-11';
  const entries = api.agendaEntries(today);
  const ids = list => Array.from(list, e => e.record.id);
  assert.deepEqual(ids(entries), ['single','duplicate','series','choices']);
  assert.deepEqual(ids(api.agendaEntries(today, 'VO','Gratis')), ['choices']);
  assert.deepEqual(ids(api.agendaEntries(today, 'HBO','Betaald')), ['duplicate','series']);
  assert.deepEqual(ids(api.agendaEntries(today, 'HBO','Kosten onbekend')), ['single']);
  assert.equal(api.agendaEntries('2027-02-04').length, 0);
  const html = api.agendaList(entries, today);
  assert.match(html, /Vandaag/);
  assert.match(html, /&lt;lezen&gt;/);
  assert.match(html, /Vervolg &amp; afronding/);
  assert.equal((html.match(/<h2>/g)||[]).length, 2);
  assert.match(api.agendaList([],today), /Geen komende bijeenkomsten/);
  assert.equal(api.agendaHref('MBO','Gratis'), '#agenda?sector=MBO&cost=Gratis');
  assert.equal(api.agendaHref('onbekend','<tag>'), '#agenda');
});

test('public registration requires current session-specific evidence, not free access or a form alone', () => {
  const day = '2027-01-14', later = '2027-01-21', checkedOn = '2027-01-01';
  const proof = {dates:[day], checkedOn};
  const item = (id, evidence, changes = {}) => ({...record(id), recordType:'training', accessType:'registration_required',
    costType:'free', startDate:day, lastVerified:checkedOn, trainingDetails:{publicRegistration:evidence}, ...changes});
  const api = load([
    item('no-evidence', undefined), item('no-form', proof, {accessType:'public'}),
    item('internal', proof, {accessType:'restricted'}), item('link-only', proof, {verificationStatus:'recently_checked'}),
    item('stale', {...proof,checkedOn:'2026-12-17'}), item('invalid', {...proof,checkedOn:'2026-12-32'}),
    item('future', {...proof,checkedOn:'2027-01-12'}, {lastVerified:'2027-01-12'}),
    item('moved', {...proof, dates:[later]}), item('deadline', {...proof,validBefore:'2027-01-04'}),
    item('paid', proof, {costType:'paid'}), item('series', proof, {trainingDetails:{
      publicRegistration:proof, sessions:[{date:day,label:'Open'}, {date:later,label:'Vervolg'}]}})
  ]);
  const open = (today,sector='',cost='') => api.agendaEntries(today,sector,cost,true);
  const names = entries => Array.from(entries, e => e.record.id);
  assert.deepEqual(names(open('2027-01-04')), ['paid','series']);
  assert.deepEqual(names(open('2027-01-04','HBO','Gratis')), ['series']);
  assert.deepEqual(names(open('2027-01-04','HBO','Betaald')), ['paid']);
  assert.deepEqual(names(open('2027-01-04','VO')), []);
  assert.ok(names(open('2027-01-03')).includes('deadline'));
  assert.deepEqual(names(open(day)), []);
  assert.equal(api.agendaEntries('2027-01-04').length, 12);
  assert.equal(api.agendaHref('', '', true), '#agenda?open=1');
  assert.equal(api.agendaHref('HBO','Gratis',true), '#agenda?sector=HBO&cost=Gratis&open=1');
  assert.match(api.agendaList(open('2027-01-04'), '2027-01-04', true), /Inschrijving gecontroleerd/);
  assert.match(api.agendaList([], day, true), /Wis de filters/);
});

test('a later record check cannot renew an expired registration or open follow-up dates', () => {
  const proof = {checkedOn:'2027-01-01', dates:['2027-02-01','2027-03-03'], validBefore:'2027-02-01'};
  const api = load([{...record('webinars'),recordType:'training',accessType:'registration_required',
    trainingDetails:{startDates:proof.dates,publicRegistration:proof}}]);
  const count = day => api.agendaEntries(day,'','',true).length;
  assert.equal(count('2027-01-14'),2);
  assert.equal(count('2027-01-15'),0);
  proof.checkedOn = '2027-01-31';
  assert.equal(count('2027-01-31'),2);
  assert.equal(count('2027-02-01'),0);
});

test('agenda uses stated start times within a day and keeps unknown times last', () => {
  const entries = ['15.30–16.30 uur', '09:00 tot 10:00 uur', 'Prijs € 12.50', '11.00 uur'].map((participation, i) =>
    ({...record(String(i)), recordType:'training', legacyType:'Training', startDate:'2027-01-14', trainingDetails:{participation}}));
  assert.deepEqual(Array.from(load(entries).agendaEntries('2027-01-01'), row => row.record.id), ['1','3','0','2']);
});

test('worksheets copy the pupil task separately from teacher answers and the edited instruction', async () => {
  const worksheets = require('../data/worksheets.json');
  for (const [id, worksheet] of Object.entries(worksheets)) {
    const classPath = 'lesmateriaal/leerling/' + id.slice('werkblad-'.length) + '/';
    const location = { hash: '#' + id };
    const controls = new Map();
    const main = {querySelector(selector) {
      if (!controls.has(selector)) controls.set(selector, {isConnected: true});
      return controls.get(selector);
    }};
    const copied = [];
    const clipboard = {writeText: async text => copied.push(text)};
    const api = load([], location.hash, {
      window: {ATLAS_RECORDS: {records: [], metadata: {}, worksheets}}, location,
      document: {querySelector: () => main},
      sessionStorage: {getItem: () => 'https://example.org/'},
      navigator: {clipboard}
    });
    api.renderWorksheet(id);
    assert.match(main.innerHTML, /href="#zoeken\?q=les&amp;type=materials"/);
    assert.ok(main.innerHTML.includes('href="' + classPath + '">Open leerlingblad'));
    await controls.get('[data-work-copy]').onclick();
    assert.match(copied[0], /1\. .+\n\n2\. .+\n\n3\. /);
    for (const task of worksheet.tasks) assert.ok(copied[0].includes(task));
    for (const entry of worksheet.caseFile || []) {
      assert.ok(main.innerHTML.includes(entry.label));
      assert.ok(copied[0].includes(entry.label + '\n' + entry.text));
      assert.ok(copied[0].includes('Fictief dossier'));
    }
    assert.ok(!copied[0].includes('Ik vraag de planning na en laat u weten wat ik hoor.'));
    assert.doesNotMatch(copied[0], /25% stijging|20% daling|zichtbaar worteltje|waarschijnlijke denkfout|https?:/);
    main.querySelector('#work-prompt').value = 'Mijn aangepaste instructie';
    await controls.get('[data-work-prompt]').onclick();
    assert.equal(copied[1], 'Mijn aangepaste instructie');
    await controls.get('[data-work-link]').onclick();
    assert.equal(copied[2], 'https://aionderwijsatlas.nl/' + classPath);

    clipboard.writeText = async () => { throw new Error('Clipboard unavailable'); };
    const fallback = main.querySelector('.lesson-copy');
    fallback.focus = () => {};
    fallback.select = () => { fallback.selected = true; };
    await controls.get('[data-work-link]').onclick();
    assert.equal(fallback.value, copied[2]);
    assert.equal(fallback.hidden, false);
    assert.equal(fallback.selected, true);

    location.hash += '?van=lesgids&sector=VO&vak=Biologie';
    api.renderWorksheet(id);
    assert.ok(main.innerHTML.includes('href="lesmateriaal/#selectie?sector=VO&amp;vak=Biologie"'));
    location.hash += '&terug=https%3A%2F%2Fexample.org';
    api.renderWorksheet(id);
    assert.match(main.innerHTML, /href="#zoeken\?q=les&amp;type=materials"/);
  }
});

test('a previous data edition without worksheets still links to the independent pupil page', () => {
  const main = {};
  const api = load([], '#werkblad-oefenvragen', {window:{ATLAS_RECORDS:{records:[], metadata:{}}}, document: {querySelector: () => main}});
  api.renderWorksheet('werkblad-oefenvragen');
  assert.match(main.innerHTML, /Het werkblad kon niet worden geladen/);
  assert.match(main.innerHTML, /href="lesmateriaal\/leerling\/oefenvragen\/">Open leerlingblad/);
  assert.doesNotMatch(main.innerHTML, /data-work-copy|Kopieer mijn instructie/);
});

test('merged detail links redirect only to a present public record', () => {
  let redirected;
  const data = [record('kept')];
  const main = {};
  const api = load(data, '#item/old', {
    window: { ATLAS_RECORDS: {records: data, metadata: {recordRedirects: {old:'kept', missing:'absent'}}} },
    document: {querySelector: selector => selector === 'main' ? main : null},
    location: {hash: '#item/old', replace: value => { redirected = value; }}
  });
  api.renderDetail('old');
  assert.equal(redirected, '#item/kept');
  redirected = null;
  api.renderDetail('missing');
  assert.equal(redirected, null);
  assert.ok(main.innerHTML.includes('Niet gevonden'));
});

test('lesson detail returns fresh tabs to the local directory selection and rejects foreign or unknown return targets', () => {
  for (const [context, expected] of [
    ['van=lesgids&vak=' + 'a'.repeat(1024), 'lesmateriaal/#selectie?vak=' + 'a'.repeat(1024)],
    ['van=lesgids&vak=' + 'a'.repeat(1025), '#zoeken'],
    ['van=lesgids&sector=VO&vak=Biologie&doel=poolvos', 'lesmateriaal/#selectie?sector=VO&amp;vak=Biologie&amp;doel=poolvos'],
    ['van=lesgids&sector=VO&groep=vo', 'lesmateriaal/#selectie?sector=VO&amp;groep=vo&amp;kaart=les-een'],
    ['van=lesgids&sector=MBO%2CVO&groep=vo', 'lesmateriaal/#selectie?sector=MBO%2CVO&amp;groep=vo&amp;kaart=les-een'],
    ['van=lesgids&groep=werkbladen', 'lesmateriaal/'], ['van=lesgids&groep=ander', '#zoeken'],
    ['van=lesgids', 'lesmateriaal/'], ['van=https%3A%2F%2Fexample.org', '#zoeken'],
    ['van=lesgids&terug=https%3A%2F%2Fexample.org', '#zoeken'], ['van=lesgids&minuten=-4', '#zoeken'],
    ['van=lesgids&sector=niet-bestaand', '#zoeken'], ['van=lesgids&vak=Nederlands&vak=Duits', '#zoeken']
  ]) {
    const main = {querySelectorAll:() => []};
    const document = {querySelector:selector => selector === 'main' ? main : selector === '.lesson-detail a[href^="#leerlingblad?"]' ? null : {}, querySelectorAll:() => []};
    load([record('les-een')], '#item/les-een?' + context, {document}).renderDetail('les-een');
    assert.ok(main.innerHTML.includes('class="back-results" href="' + expected + '"'), context);
  }
});

test('paper list sorts by the published day, keeps equal dates stable and distinguishes publication types', () => {
  const paper = {id:'one', title:'A study', authors:['A. Boer','B. Chen'], published:'2026-11-20',
    publicationType:'journal-article', source:'Journal of Education', url:'https://doi.org/10.1000/paper', summary:'Education & AI.'};
  const data = {checkedAt:'2026-11-22', sources:[{name:'Crossref',url:'https://crossref.org/',checkedAt:'2026-11-22'},
    {name:'arXiv',url:'https://arxiv.org/',checkedAt:'2026-11-18'}],
    papers:[{...paper, title:'Older', published:'2026-11-15', publicationType:'peer-reviewed'},
      {...paper, id:'two', title:'Second paper', publicationType:'preprint',source:'arXiv',url:'https://arxiv.org/abs/1234'},
      paper, {...paper, id:'unsafe', title:'Invisible', url:'javascript:alert(1)'}]};
  const api = load([], '#papers', {URL});
  const html = api.papersMarkup(data);
  const list = html.split('<ol class="papers-list">')[1];
  assert.match(list, /Gepubliceerd tijdschriftartikel[\s\S]+A study[\s\S]+Preprint[\s\S]+Second paper[\s\S]+Peer-reviewed artikel[\s\S]+Older/);
  assert.equal((html.match(/Peer-reviewed artikel/g) || []).length, 1);
  assert.match(html, /A\. Boer, B\. Chen · <cite>Journal of Education/);
  assert.match(html, /href="https:\/\/doi\.org\/10\.1000\/paper"/);
  assert.match(html, /Education &amp; AI\./);
  assert.match(html, /datetime="2026-11-22"/);
  assert.match(html, /controle verschilt per bron/);
  assert.match(html, /arXiv ↗<\/a> · laatst gecontroleerd op <time datetime="2026-11-18"/);
  assert.doesNotMatch(html, /javascript:|Invisible/);
  assert.deepEqual(data.papers.map(item => item.title), ['Older','Second paper','A study','Invisible']);
  const sparse = api.papersMarkup({papers:[]});
  assert.match(sparse, /geen papers voor deze selectie/);
  assert.match(sparse, /controle onbekend/);
  assert.throws(() => api.papersMarkup({metadata:{}}));
});

test('papers show indexed dates and link only to published cards with the same official DOI', () => {
  const url = 'https://doi.org/10.1016/j.compedu.2026.105820';
  const paper = {title:'Example AI', published:'2026-12-10', dateSource:'OpenAlex', url};
  const card = {...record('sqd', '2026-12-10', 'Leraren & AI'),
    sourceUrls:[{url:'https://example.org/', sourceType:'official'}, {url, sourceType:'official'}]};
  const render = (row, work) => load([row], '#papers', {URL}).papersMarkup({papers:[work]});
  assert.match(render(card, paper), /Datum volgens OpenAlex/);
  assert.match(render(card, paper), /href="#item\/sqd">Bekijk in de Atlas – Leraren &amp; AI/);
  assert.doesNotMatch(render(card, {...paper, url:url+'1', dateSource:null}), /#item\/sqd|Datum volgens/);
  assert.doesNotMatch(render({...card, publicationExclusion:{}}, paper), /#item\/sqd/);
  assert.doesNotMatch(render({...card, sourceUrls:[card.sourceUrls[0], {url, sourceType:'other'}]}, paper), /#item\/sqd/);
});

test('a pilot sheet leaves missing evidence and the mandate visible in all three decisions', () => {
  const api = load([]);
  const entries = {doel:' Fictieve documenten ', rollen:'Opleidingsmanager beslist', bewijs:'', herzien:'De docent kan stoppen'};
  const sheet = api.pilotSheetText(entries, 'proef');
  assert.match(sheet, /Doel en afbakening\nFictieve documenten/);
  assert.match(sheet, /Wie voert uit en wie mag besluiten\?\nOpleidingsmanager beslist/);
  assert.match(sheet, /Bewijs voor het besluit\n\[In te vullen\]/);
  assert.match(sheet, /Herbeoordeling en stopafspraak\nDe docent kan stoppen/);
  assert.match(sheet, /Voorgestelde keuze\nEerst een kleine proef/);
  assert.match(api.pilotSheetText({}, 'uitvoeren'), /wie akkoord gaf/);
  assert.match(api.pilotSheetText({}, 'uitstellen'), /wie die uitzoekt/);
  assert.match(api.pilotSheetText({}, ''), /\[Nog te kiezen\]/);
});

test('school teams can find the decision sheet by title or decision question within matching filters', () => {
  const route = '#pilotbesluit?van=zoeken';
  for (const audience of ['Schoolleiders', 'IT-professionals', 'Privacyprofessionals']) {
    const api = load([], '#zoeken?' + new URLSearchParams({sector:'VO',audience}));
    for (const query of ['Besluitblad AI-proef', 'Besluiten over een AI-proef', 'Wie beslist of onze AI-pilot doorgaat?']) {
      api.setState(api.criteriaForQuery(query));
      assert.match(api.resultsMarkup(), /1 besluitblad voor/, query);
      assert.equal(api.suggestionData(query)[0].items[0].href, route, query);
    }
  }
  for (const [query, filters] of [['Subsidie voor een AI-pilot', {}], ['Besluitenlijst', {}],
    ['Besluitblad AI-proef', {type:'Subsidie'}], ['Besluitblad AI-proef', {audience:'Leerlingen'}]]) {
    const api = load([], '#zoeken?' + new URLSearchParams({q:query,...filters}));
    assert.ok(!api.resultsMarkup().includes(route), query);
    assert.ok(!api.suggestionData(query).flatMap(group => group.items).some(item => item.href === route), query);
  }
});

test('the agreements task links to a decision sheet that carries its return filters into another tab', () => {
  const criteria = {q:'afspraken', type:'materials,knowledge', sector:'VO', audience:'Schoolleiders', language:'nl'};
  const search = '#zoeken?' + new URLSearchParams(criteria);
  const html = load([], search).resultsMarkup();
  const href = html.match(/data-agreement-decision href="([^"]+)"/)[1].replaceAll('&amp;', '&');
  const main = {querySelector:() => ({querySelector:() => ({})})};
  const sheet = load([], href, {document:{querySelector:() => main}, sessionStorage:{getItem:() => '#zoeken?q=subsidie'}});
  sheet.renderPilotDecision();
  const back = main.innerHTML.match(/data-pilot-back href="([^"]+)">Terug naar AI-afspraken/)[1].replaceAll('&amp;', '&');
  assert.ok(back.startsWith('#zoeken?'));
  assert.deepEqual(Object.fromEntries(new URLSearchParams(back.split('?')[1])), criteria);
  assert.doesNotMatch(load([], search.replace('Schoolleiders','Leerlingen')).resultsMarkup(), /data-agreement-decision/);
});

test('a second navigation event for the same pilot sheet preserves its current fields and focus', () => {
  const panel = {};
  const main = {innerHTML:'untouched', querySelector: selector => selector === '.pilot-page' ? panel : null};
  const api = load([], '#pilotbesluit', {document:{querySelector: selector => selector === 'main' ? main : null}, clearTimeout() {}});
  api.route();
  assert.equal(main.innerHTML, 'untouched');
});

test('pilot sources resolve to public cards and the sheet copies its fields only on request', async () => {
  let copied;
  let current = 'proef';
  const doCopy = {isConnected:true}, fallback = {}, feedback = {}, advice = {};
  const form = {querySelector: selector => ({
    '[data-copy-pilot]':doCopy, '[data-pilot-advice]':advice, '[data-pilot-feedback]':feedback,
    '[data-pilot-copy]':fallback, 'input:checked':{value:current}
  })[selector], querySelectorAll: () => [{dataset:{pilotField:'doel'},value:'Mijn werkblad'}]};
  const main = {querySelector: () => form};
  const api = load([], '#pilotbesluit', {document:{querySelector: selector => selector === 'main' ? main : null},
    navigator:{clipboard:{writeText: async text => {copied = text;}}}});
  api.renderPilotDecision();
  const ids = ['schoolafspraken-over-het-gebruik-van-generatieve-ai','npuls-raise-risicobeoordeling-ai','surf-kennisnet-waardenwijzer-2025'];
  const index = new Set(JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'search-index.json'), 'utf8')).map(row => row.id));
  for (const id of ids) {
    assert.ok(index.has(id));
    assert.ok(main.innerHTML.includes('href="#item/' + id + '" target="_blank" rel="noopener noreferrer"'));
  }
  form.oninput();
  assert.match(advice.textContent, /fictieve voorbeelden/);
  assert.equal(copied, undefined);
  current = 'uitstellen';
  await doCopy.onclick({currentTarget:doCopy});
  assert.match(copied, /Mijn werkblad/);
  assert.match(copied, /Voorgestelde keuze\nUitstellen of afzien/);
  assert.equal(feedback.textContent, 'Besluitblad gekopieerd.');
});

test('three teacher questions keep their cited outcomes when the rolling paper edition is unavailable', () => {
  const main = {};
  const api = load([], '#wat-werkt', {document: {querySelector: selector => selector === 'main' ? main : null}});
  api.renderLearningEvidence();
  const markup = main.innerHTML;
  const registry = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'sources', 'sources.json'), 'utf8')).sources;
  const urls = new Set(registry.filter(source => source.status === 'active').map(source => source.url_or_doi));
  const articles = [...markup.matchAll(/<article[^>]*>([\s\S]*?)<\/article>/g)].map(match => match[1]);
  assert.equal(articles.length, 3);
  for (const article of articles) {
    const doi = article.match(/href="(https:\/\/doi\.org\/[^"]+)"/)[1];
    assert.ok(urls.has(doi), doi);
    assert.match(article, /<details[\s\S]+<summary>Wie deden mee en wat is vergeleken\?/);
    assert.match(article, /Zelf doen[\s\S]+Check voor morgen/);
    assert.match(article, /<time datetime="\d{4}-\d{2}-\d{2}"/);
  }
  assert.match(articles[0], /d = 0,19[\s\S]+nieuw betoog[\s\S]+459/);
  assert.match(articles[1], /17% lager[\s\S]+één Turkse middelbare school/);
  assert.match(articles[2], /50,54[\s\S]+47,48[\s\S]+49,51[\s\S]+185/);
  assert.match(markup, /52 gerandomiseerde en quasi-experimentele onderzoeken/);
});

test('the guide connects both Dutch cases and the future discussion to published catalogue records', () => {
  const markup = load([]).practiceCasesMarkup();
  const publicIds = new Set(JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'search-index.json'), 'utf8')).map(row => row.id));
  const ids = [...markup.matchAll(/href="#item\/([^"]+)"/g)].map(match => match[1]);
  assert.deepEqual(ids, ['open-leermateriaal-ai-in-de-klas-pilotscholen', 'uva-pilots-generatieve-ai-beveiligde-omgeving',
    'tno-scenariospel-werkzekerheid', 'unesco-ai-competency-framework-students']);
  assert.ok(ids.every(id => publicIds.has(id)));
  assert.match(markup, /Fortior[\s\S]+geen meting van leerwinst/);
  assert.match(markup, /Future Planet Studies[\s\S]+geen tijdmeting/);
  assert.match(markup, /Maak één keuze[\s\S]+Kom erop terug[\s\S]+gespreksvoorstel van de Atlas/);
});

test('a paper only shows open access for an explicit verified open value', () => {
  const api = load([], '#papers', {URL});
  const paper = {title:'Evidence in education', published:'2026-11-20', url:'https://doi.org/10.1000/study'};
  assert.match(api.papersMarkup({papers:[{...paper, access:'open'}]}), /class="paper-meta">.*Open access<\/span><\/p>/);
  for (const access of [undefined, 'Open', 'unknown', false]) {
    assert.doesNotMatch(api.papersMarkup({papers:[{...paper, access}]}), /Open access/);
  }
});

test('RIS preserves source author names, Unicode and full dates without allowing extra fields or records', () => {
  const api = load([], '#papers', {URL});
  const study = {title:'Éducation\r\nER  -\u2028TY  - FAKE', published:'2026-03-09', source:'Tijdschrift Ō',
    authors:['Elke van der Meer','Björk'], risAuthors:['van der Meer, Elke','Björk'], publicationType:'peer-reviewed',
    url:'https://doi.org/10.1234/article'};
  const other = {...study, id:'10.1000/new', title:'Second paper', published:'2025-05-31', authors:['Ana de la Cruz'],
    risAuthors:['wrong','length'], publicationType:'preprint', url:'https://example.org/preprint', source:'arXiv'};
  assert.deepEqual(api.paperRis([study,other]).split('\r\n'), [
    'TY  - JOUR', 'AU  - van der Meer, Elke', 'AU  - Björk', 'TI  - Éducation ER  - TY  - FAKE', 'PY  - 2026',
    'DA  - 2026/03/09', 'T2  - Tijdschrift Ō', 'DO  - 10.1234/article', 'UR  - https://doi.org/10.1234/article', 'ER  -', '',
    'TY  - UNPB', 'AU  - Ana de la Cruz', 'TI  - Second paper', 'PY  - 2025', 'DA  - 2025/05/31',
    'T2  - arXiv', 'DO  - 10.1000/new', 'UR  - https://example.org/preprint', 'ER  -', ''
  ]);
  const sparse = api.paperRis([{...other, id:'not-a-doi', risAuthors:[' '], publicationType:'unclassified'}]);
  assert.match(sparse, /^TY  - GEN\r\nAU  - Ana de la Cruz/);
  assert.doesNotMatch(sparse, /^DO  - /m);
});

function searchInterestFixture() {
  const calls = [], location = {hash:'#zoeken?q=xyz&sector=WO&audience=Docenten'};
  const input = {value:'xyz', setAttribute() {}};
  const form = {querySelector: selector => selector === 'input' ? input : {}};
  const filters = {querySelector: selector => selector === '.subject-filter' ? {querySelector: () => ({})} : {}};
  const fields = {main:{}, '.atlas-search':form, '.atlas-search input':input, '.catalog-grid':{},
    '#filters':filters, '.mobile-filter':{}, '.site-header':{querySelectorAll:() => []}};
  const document = {querySelector: selector => fields[selector], querySelectorAll: () => []};
  let heading, pending, resolveRequest;
  fields['#results-panel'] = {
    set innerHTML(html) {
      if (pending) pending.isConnected = false;
      pending = html.includes('data-pending-papers') ? {isConnected:true, remove() {}} : null;
      const attrs = new Set(html.match(/data-atlas-(?:empty-search|search-hits)/g));
      heading = {hasAttribute: key => attrs.has(key), setAttribute: key => attrs.add(key), querySelector: () => ({})};
      fields['.result-head h2'] = {closest:() => heading, focus() {}};
    },
    querySelector: selector => ({'.result-head':heading, '[data-pending-papers]':pending, '.results-content':{}})[selector],
    querySelectorAll: () => []
  };
  const interest = {
    keuze: (key, value) => calls.push([key,value]),
    zoek: value => { calls.push(['submit',value]); return result => calls.push(['result',result]); }
  };
  const api = load([],location.hash,{document, location, URL, CSS:{escape:value => value},
    window:{ATLAS_RECORDS:{records:[],metadata:{}}, AtlasInteresse:interest},
    fetch: () => new Promise(resolve => {resolveRequest = resolve;}),
    history:{pushState(_state,_title,hash) {location.hash = hash;}}, clearTimeout() {}, setTimeout() {}});
  api.bindSearchPage();
  return {calls, location, interest,
    type(value,isTrusted = true) { input.value = value; input.oninput({isTrusted}); },
    submit(isTrusted = true) { form.onsubmit({isTrusted, preventDefault() {}}); },
    filter(facet,value,checked = true,isTrusted = true) {
      filters.onchange({isTrusted,target:{dataset:{facet},value,checked}});
    },
    async papers(papers) {
      const ready = api.requestPaperEdition();
      resolveRequest({ok:papers !== null, json:async () => ({papers})});
      await ready;
    }
  };
}

test('only deliberate search edits and positive facet selections reach the local interest counter', () => {
  const ui = searchInterestFixture();
  ui.submit(); // A shared query with a role and sector is not a new edit.
  ui.type('xyz',false); ui.submit();
  ui.type('xyz'); ui.submit(false);
  ui.type('xyz'); ui.filter('sector','WO',false); ui.submit(); // Result refresh replaced the input.
  ui.filter('audience','Docenten',false);
  ui.filter('organization','PRIVATE');
  ui.filter('sector','HBO',true,false);
  ui.filter('sector','HBO',false);
  assert.deepEqual(ui.calls,[]);
  ui.filter('sector','MBO');
  ui.filter('audience','Studenten');
  ui.filter('theme','AI-geletterdheid');
  ui.filter('type','materials');
  ui.filter('scholingsvorm','Zelfstudie');
  assert.deepEqual(ui.calls,[['sector','MBO'],['doelgroep','Studenten'],['thema','AI-geletterdheid'],
    ['type','materials'],['scholing','Zelfstudie']]);
  ui.type('zzz'); ui.submit(); ui.submit();
  assert.deepEqual(ui.calls.slice(5),[['submit','zzz'],['result','leeg']]);
  ui.interest.zoek = ui.interest.keuze = () => { throw Error('unavailable'); };
  ui.filter('sector','VO');
  ui.type('abc'); ui.submit();
  assert.match(ui.location.hash,/q=abc/);
});

test('only the current submitted search receives the deferred paper outcome, direct routes stay distinct', async () => {
  const ui = searchInterestFixture();
  ui.filter('sector','WO',false); ui.filter('audience','Docenten',false);
  ui.type('earlier'); ui.submit();
  ui.type('uniquetitle'); ui.submit();
  assert.deepEqual(ui.calls,[['submit','earlier'],['submit','uniquetitle']]);
  await ui.papers([{title:'Uniquetitle',published:'2026-11-22',url:'https://doi.org/10.1234/term'}]);
  assert.deepEqual(ui.calls.slice(2),[['result','treffers']]);
  ui.type('toetsvormen vergelijken'); ui.submit();
  assert.deepEqual(ui.calls.slice(3),[['submit','toetsvormen vergelijken'],['result','direct']]);
  assert.match(ui.location.hash,/^#toetsafspraak/);
});

test('a failed paper lookup is not reported as an empty search', async () => {
  for (const available of [true,false]) {
    const ui = searchInterestFixture();
    ui.filter('sector','WO',false); ui.filter('audience','Docenten',false);
    ui.type('unknownword'); ui.submit();
    assert.deepEqual(ui.calls,[['submit','unknownword']]);
    if (available) await ui.papers([]);
    else await assert.rejects(ui.papers(null), /Paperlijst niet beschikbaar/);
    assert.deepEqual(ui.calls.slice(1),available ? [['result','leeg']] : []);
  }
});

test('usage markers distinguish real catalogue outcomes and official actions', () => {
  const api = load([], '#zoeken', {URL});
  const sample = record('item', '2026-11-22');
  assert.match(api.simpleCard({...sample,offerCategory:'materials'}), /href="https:\/\/example.org\/item" data-atlas-usage="lesson-open"/);
  assert.match(api.simpleCard({...sample,recordType:'funding_call'}), /href="https:\/\/example.org\/item" data-atlas-usage="funding-open"/);
  assert.doesNotMatch(api.simpleCard(sample), /data-atlas-usage/);
  assert.doesNotMatch(api.simpleCard({...sample,offerCategory:'materials',sourceUrls:[]}), /data-atlas-usage/);
  assert.doesNotMatch(api.resultsMarkup(), /data-atlas-empty-search/);
  api.setState({all:'1',q:'',sort:'az'});
  assert.doesNotMatch(api.resultsMarkup(), /data-atlas-empty-search/);
  api.setState({q:'missing',sort:'relevant'});
  assert.match(api.resultsMarkup(), /data-pending-papers/);
  assert.doesNotMatch(api.resultsMarkup(), /data-atlas-empty-search/);
  api.setState({q:'xyz',sort:'relevant'});
  assert.match(api.resultsMarkup(), /data-atlas-empty-search/);
  const paper = {title:'Article',published:'2026-11-22',url:'https://doi.org/10.1234/test'};
  assert.match(api.papersMarkup({papers:[paper]}), /data-atlas-usage="paper-doi-open"/);
  assert.doesNotMatch(api.papersMarkup({papers:[{...paper,url:'https://example.org/paper'}]}), /data-atlas-usage/);
});

test('a current paper is searchable by distinctive title words and exact DOI without cataloguing it as an offer', async () => {
  const title = 'Beyond AI alone: a three-level meta-analysis';
  const url = 'https://doi.org/10.1000/example.A.1';
  const paper = {title, url, published:'2026-11-22', source:'Journal'};
  let requests = 0;
  const api = load([], '#zoeken', {URL, fetch:async () => {
    requests++;
    return {ok:true, json:async () => ({papers:[paper,{...paper,url:'javascript:bad()'}]})};
  }});
  await Promise.all([api.requestPaperEdition(), api.requestPaperEdition()]);
  assert.equal(requests, 1);
  for (const q of [title, 'Beyond AI alone', '10.1000/example.a.1', url, 'doi: 10.1000/example.A.1']) {
    assert.equal(api.matchingPapers(q).length, 1);
    api.setState({q});
    const html = api.resultsMarkup();
    assert.match(html, /1 paper voor/);
    assert.ok(html.includes('href="' + url + '"'));
    assert.doesNotMatch(html, /data-atlas-empty-search|Geen exacte match/);
    assert.equal(api.suggestionData(q).find(section => section.label === 'Papers').items[0].href, url);
  }
  assert.equal(api.matchingPapers('10.1000/example.A').length, 0);
  api.setState({q:title, sector:'VO'});
  assert.doesNotMatch(api.resultsMarkup(), /aria-label="Papers"/);
});

test('phone comparison labels distinguish materials whose titles begin with the same long phrase', () => {
  const api = load();
  const items = [{title:'Kunstmatige intelligentie in de klas – taal'}, {title:'Kunstmatige intelligentie in de klas – rekenen'}];
  assert.match(api.comparisonTitle(items[0],items), /… taal<\/span>/);
  assert.match(api.comparisonTitle(items[1],items), /… rekenen<\/span>/);
  assert.equal(api.comparisonTitle(items[0], [...items,{title:'Derde'}]), items[0].title);
});

test('specific paper searches offer the papers page and keep regular matching records', () => {
  const data = [{...record('method'), title:'Wetenschappelijke artikelen', description:'Papers voor onderzoekers'}];
  for (const query of ['paper', 'recente papers', 'artikelen over AI in het onderwijs', 'wetenschappelijke artikelen']) {
    const api = load(data, '#zoeken?' + new URLSearchParams({q:query}));
    assert.ok(api.suggestionData(query).flatMap(section => section.items).some(item => item.href === '#papers'));
    assert.match(api.resultsMarkup(), /href="#papers">Papers over AI en onderwijs<\/a>/);
    if (query === 'wetenschappelijke artikelen') assert.match(api.resultsMarkup(), /data-record-id="method"/);
  }
  const api = load(data, '#zoeken?q=AI');
  assert.ok(!api.suggestionData('AI').flatMap(section => section.items).some(item => item.href === '#papers'));
});

test('education practice questions lead to applicable public records and retain specific details', () => {
  const api = load([
    {...record('lesson'), title:'Les over AI voor groep 7', themes:['AI-geletterdheid'], sectors:['PO'], offerCategory:'materials', costType:'free'},
    {...record('lesson-design'), title:'Lesontwerp met AI', themes:['Lesgeven en leren met AI'], sectors:['MBO'], offerCategory:'materials'},
    {...record('assessment'), title:'Een toets aanpassen', themes:['Toetsing en examinering'], sectors:['HBO'], offerCategory:'knowledge'},
    {...record('agreements'), title:'Afspraken voor het schoolteam', themes:['Beleid en governance'], sectors:['VO']},
    {...record('workshop'), title:'Workshop voor het onderwijsteam', trainingDetails:{format:'Met begeleider', participation:'Op locatie'}, sectors:['WO'], recordType:'training', legacyType:'Training'}
  ]);
  const examples = [
    ['Waar vind ik gratis lesmateriaal voor het basisonderwijs?', {sector:'PO', type:'materials', cost:'Gratis'}, 'lesson'],
    ['Een les over AI geven voor groep 7', {theme:'AI-geletterdheid', type:'materials', q:'groep 7'}, 'lesson'],
    ['Ik wil met AI een les voorbereiden voor het middelbaar beroepsonderwijs', {theme:'Lesgeven en leren met AI', sector:'MBO'}, 'lesson-design'],
    ['Hoe herontwerp ik een toets voor het hoger beroepsonderwijs?', {theme:'Toetsing en examinering', sector:'HBO'}, 'assessment'],
    ['Teamafspraken maken voor de middelbare school', {q:'afspraken', sector:'VO'}, 'agreements'],
    ['Teamscholing vinden voor het hoger onderwijs', {type:'Training', sector:'HBO,WO'}, 'workshop']
  ];
  for (const [query, expected, id] of examples) {
    const criteria = api.criteriaForQuery(query);
    for (const [key, value] of Object.entries(expected)) assert.equal(criteria[key], value, query);
    assert.deepEqual(Array.from(api.recordsForCriteria(criteria), record => record.id), [id], query);
  }
});

test('sector names stay visible in ordinary searches and questions respect selected filters', () => {
  const data = [{...record('hbo'), title:'HBO cursus'}, {...record('vo'), sectors:['VO']}, {...record('wo'), sectors:['WO']}];
  const api = load(data);
  for (const [query, ids] of [['voortgezet onderwijs', ['vo']], ['hoger onderwijs', ['hbo', 'wo']], ['hogeschool', ['hbo']]]) {
    const criteria = api.criteriaForQuery(query);
    assert.equal(criteria.q, query);
    assert.deepEqual(Array.from(api.recordsForCriteria(criteria), record => record.id), ids);
  }
  for (const query of ['Universiteit Utrecht', 'Hogeschool Rotterdam', 'Schoolafspraken over het gebruik van generatieve AI']) {
    assert.equal(api.criteriaForQuery(query).q, query);
  }
  const explicit = {sector:'WO', theme:'Privacy en AVG', type:'Boek', cost:'Betaald', sort:'published'};
  const combined = api.criteriaForQuery('Ik zoek gratis lesmateriaal voor de basisschool over klimaat', explicit);
  for (const [key, value] of Object.entries(explicit)) assert.equal(combined[key], value);
  assert.equal(combined.q, 'klimaat');
});

test('practice links count matching offers and retain the chosen sectors and audience', () => {
  const lesson = { ...record('lesson'), title: 'Een les over AI', offerCategory: 'materials' };
  const data = [lesson, { ...lesson, id: 'other-audience', audiences: ['Onderzoekers'] },
    { ...lesson, id: 'other-sector', sectors: ['PO'] }];
  const api = load(data, '#zoeken?sector=HBO,WO&audience=Docenten');
  const html = api.resultsMarkup();
  assert.ok(html.includes('Meerdere sectoren'));
  const links = [...html.matchAll(/<a class="practice-link" href="([^"]+)"><strong>([^<]+)/g)];
  assert.deepEqual(links.map(match => match[2]), ['Een les voorbereiden', 'AI-afspraken maken', 'Subsidies en calls', 'Onderzoek doen of promoveren']);
  assert.match(load(data, links[1][1].replaceAll('&amp;', '&')).resultsMarkup(), /href="#teamproef"/);
  const href = links[0][1].replaceAll('&amp;', '&');
  const params = new URLSearchParams(href.split('?')[1]);
  assert.equal(params.get('sector'), 'HBO,WO');
  assert.equal(params.get('audience'), 'Docenten');
  assert.equal(params.get('type'), 'materials');
  assert.ok(html.includes('<small>1 resultaat '));
  const destination = load(data, href).resultsMarkup();
  assert.match(destination, /class="practice-back"/);
  assert.ok(destination.includes('data-record-id="lesson"'));
  assert.ok(!destination.includes('data-record-id="other-'));
});

test('assessment guide is a separate search hit by title, subject and teaching question', () => {
  const href = 'thema/ai-en-toetsing/';
  for (const q of ['Keuzegids: AI & Toetsing', 'Keuzegids AI en toetsing: welke bron past bij jouw vraag?',
    'AI en toetsing', 'toetsing en AI', 'AI bij toetsen in het hbo', 'AI en toetsing voor het mbo',
    'Hoe pas ik mijn bestaande toets aan?', 'Hoe pas ik mijn bestaande hbo-toets aan?',
    'Wat mogen mijn studenten met AI doen?', 'Hoe maken we binnen de opleiding gezamenlijke afspraken?']) {
    const api = load([]);
    assert.equal(api.suggestionData(q).flatMap(group => group.items).filter(item => item.href === href).length, 1, q);
    api.setState(api.criteriaForQuery(q));
    const html = api.resultsMarkup();
    assert.ok(html.includes('data-question-route href="' + href + '">Keuzegids AI en toetsing</a>'), q);
    assert.match(html, /data-atlas-search-hits/);
    assert.doesNotMatch(html, /data-atlas-empty-search|class="empty"/);
    assert.match(api.catalogFilterPanel([], [], []), /class="apply btn">Toon 1 keuzegids</);
  }
  const api = load([record('gids', undefined, 'AI en toetsing')]);
  const criteria = api.criteriaForQuery('AI en toetsing');
  assert.equal(criteria.q, 'AI en toetsing');
  assert.ok(!criteria.theme);
  api.setState(criteria);
  assert.match(api.resultsMarkup(), /1 resultaat en 1 keuzegids/);
});

test('assessment guide respects sectors and filters and leaves student support and fraud routes intact', () => {
  const q = 'Keuzegids AI en toetsing';
  const href = 'thema/ai-en-toetsing/';
  for (const sector of ['MBO','HBO','WO']) {
    const api = load([], '#zoeken?' + new URLSearchParams({q, sector, audience:'Examencommissies'}));
    assert.ok(api.resultsMarkup().includes(href), sector);
  }
  for (const filter of [{sector:'PO'}, {sector:'VO'}, {type:'Training'}, {language:'en'}, {vak:'Biologie'},
    {theme:'Privacy en AVG'}, {audience:'Leerlingen'}, {sector:'MBO',q:'AI en toetsing hbo'}]) {
    const api = load([], '#zoeken?' + new URLSearchParams({q,...filter}));
    assert.ok(!api.suggestionData(filter.q || q).flatMap(group => group.items).some(item => item.href === href));
    const html = api.resultsMarkup();
    assert.ok(!html.includes(href));
    assert.match(html, /Zonder [^<]+ <strong>1 keuzegids<\/strong>/);
  }
  const api = load([]);
  for (const query of ['AI en toetsing VO', 'AI en toetsing in het po', 'Toetsen nakijken met AI',
    'Mag ik AI gebruiken bij mijn opdracht?', 'AI-fraude melden bij een toets', 'training AI en toetsing']) {
    assert.ok(!api.suggestionData(query).flatMap(group => group.items).some(item => item.href === href), query);
  }
});

test('teachers can reach an assessment agreement from the redesign route, agreement route and named search', () => {
  const recordList = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/records.json'), 'utf8'));
  const items = recordList.filter(row => ['visie-op-toetsing-examinering-en-ai-en-handreikingen', 'toetsing-en-generatieve-ai-in-het-voortgezet-onderwijs'].includes(row.id));
  const home = load(items, '#zoeken?sector=HBO').resultsMarkup();
  const destination = home.match(/<a class="practice-link" href="([^"]+)"><strong>Een toets herontwerpen/)[1].replaceAll('&amp;', '&');
  const html = load(items, destination).resultsMarkup();
  assert.match(html, /href="#toetsafspraak">Maak een toetsafspraak/);
  assert.ok(html.includes('data-record-id="visie-op-toetsing-examinering-en-ai-en-handreikingen"'));
  assert.ok(load(items, '#zoeken?q=afspraken&type=materials,knowledge').resultsMarkup().includes('href="#toetsafspraak"'));
  assert.ok(load(items, '#zoeken?q=toetsafspraak').suggestionData('Toetsafspraak maken')
    .some(section => section.items.some(item => item.href === '#toetsafspraak')));
  for (const query of ['AI-bestendige toets', 'toets AI resilient']) {
    const api = load(items, '#zoeken?q=' + encodeURIComponent(query));
    assert.ok(api.suggestionData(query).some(section => section.items.some(item => item.href === '#toetsafspraak?start=eigen')));
    assert.match(api.resultsMarkup(), /href="#toetsafspraak\?start=eigen"/);
  }
  assert.ok(!load(items, '#zoeken?q=toets&sector=PO').resultsMarkup().includes('href="#toetsafspraak"'));
  assert.ok(!load(items, '#zoeken?q=privacy').resultsMarkup().includes('href="#toetsafspraak"'));
});

test('empty searches name the removable filter and count records and worksheets at the destination', () => {
  const guidance = {...record('dpia', '2026-01-02', 'DPIA voor scholen'), sectors:['MBO']};
  const empty = load([guidance], '#zoeken?q=dpia&sector=MBO&type=materials').resultsMarkup();
  assert.match(empty, /href="#zoeken\?[^"]*sector=MBO[^"]*">Zonder Les- en werkmaterialen <strong>1 resultaat<\/strong>/);
  assert.doesNotMatch(empty, /Zonder materials/);
  const worksheetOnly = load([], '#zoeken?sector=MBO&vak=Logistiek&cost=Betaald').resultsMarkup();
  assert.match(worksheetOnly, /Zonder Betaald <strong>1 werkblad<\/strong>/);
});

test('links out of an empty search bring keyboard focus and the new result count into view', () => {
  const link = {};
  const panel = {
    querySelector: () => null,
    querySelectorAll: selector => selector === '.empty a[href^="#zoeken"]' ? [link] : [],
    contains: element => element === heading
  };
  const heading = {focus() { document.activeElement = this; }, getBoundingClientRect: () => ({top:-100,bottom:-60,height:40})};
  const document = {querySelector: selector => ({
    main:panel, '#results-panel':panel, '.result-head h2':heading, '.site-header':{getBoundingClientRect: () => ({bottom:100})}
  })[selector]};
  let onNavigation, movement;
  const api = load([], '#zoeken', {
    window:{ATLAS_RECORDS:{records:[],metadata:{}},innerHeight:844},
    document, scrollY:500, scrollTo() {}, scrollBy: change => { movement = change.top; },
    requestAnimationFrame: callback => callback(),
    addEventListener: (event, callback) => { assert.equal(event,'hashchange'); onNavigation = callback; }
  });
  api.bindResultsControls();
  link.onclick({ctrlKey:true});
  assert.equal(onNavigation, undefined);
  link.onclick({});
  onNavigation();
  assert.equal(document.activeElement, heading);
  assert.ok(movement < -100);
});

test('assessment specialists can find the two approaches by task and return to the same public filters', () => {
  const search = load([], '#zoeken?sector=MBO&vak=Logistiek');
  for (const query of ['toetsvormen vergelijken', 'Hoe vergelijk ik twee toetsvormen?', 'Hoe kan ik twee toetsaanpakken vergelijken voor mijn leerdoel?']) {
    const expected = '#toetsafspraak?vergelijk=1&sector=MBO&vak=Logistiek';
    assert.ok(search.suggestionData(query).some(section => section.items.some(item => item.href === expected)));
    const sharedSearch = load([], '#zoeken?sector=MBO&vak=Logistiek&q=' + encodeURIComponent(query));
    assert.ok(sharedSearch.resultsMarkup().includes('href="' + expected.replaceAll('&', '&amp;') + '"'));
  }
  for (const query of ['toetsing', 'onderzoek over toetsvormen vergelijken', 'vergelijk AI-tools']) {
    assert.ok(!search.suggestionData(query).some(section => section.items.some(item => item.href.startsWith('#toetsafspraak?vergelijk=1'))));
  }
  const ui = assessmentFormFixture();
  const api = load([], '#toetsafspraak?vergelijk=1&sector=MBO&vak=Logistiek', {document:ui.document});
  api.renderAssessment();
  assert.match(ui.main.innerHTML, /assessment-compare" open><summary>Vergelijk twee toetsaanpakken/);
  assert.match(ui.main.innerHTML, /href="#zoeken\?sector=MBO&amp;vak=Logistiek">← Naar uw zoekselectie/);
});

test('the team card keeps private notes out of links, supports a later review and prints the actual decision', async () => {
  const memory = new Map();
  const tab = new Map();
  const store = map => ({getItem: key => map.get(key) || null, setItem: (key, value) => map.set(key, value), removeItem: key => map.delete(key)});
  const fields = ['group', 'owner', 'date', 'rule', 'observation', 'decision'].map(name => ({name, value: ''}));
  const form = {elements: fields};
  const nodes = new Map();
  const main = {querySelector(selector) {
    if (selector === '.trial-form form') return form;
    if (!nodes.has(selector)) nodes.set(selector, {isConnected: true, focus(){}, select(){}});
    return nodes.get(selector);
  }};
  let printed = 0;
  let copied = '';
  const open = (hash, session = tab, device = store(memory)) => {
    const api = load([], hash, {
      sessionStorage: store(session), localStorage: device,
      document: {querySelector: selector => selector === 'main' ? main : null},
      window: {ATLAS_RECORDS: {records: [], metadata: {}}, print() { printed++; }},
      navigator: {clipboard: {writeText(text) { copied = text; }}}
    });
    api.renderTeamTrial();
    return api;
  };
  const api = open('#teamproef?casus=feedback');
  assert.match(main.innerHTML, /dezelfde tekst met één tip/);
  assert.match(main.innerHTML, /name="rule"[^>]*>We proberen de AI-tip/);
  assert.equal(memory.size, 0);
  assert.equal(tab.size, 0);
  assert.ok(api.suggestionData('teamproef met AI').some(section => section.items.some(item => item.href === '#teamproef')));
  Object.assign(fields[0], {value:'Nederlands <klas 2>'});
  Object.assign(fields[2], {value:'2026-12-08'});
  Object.assign(fields[3], {value:'Vergelijk de uitleg bij dezelfde tekst.'});
  Object.assign(fields[4], {value:'De korte tip was begrijpelijker.'});
  Object.assign(fields[5], {value:'Aanpassen en opnieuw proberen'});
  form.oninput();
  assert.equal(memory.size, 0);
  assert.equal(tab.size, 1);
  assert.match(main.querySelector('.trial-print').innerHTML, /Nederlands &lt;klas 2&gt;/);
  await main.querySelector('[data-trial-copy]').onclick();
  assert.ok(copied.includes('Nederlands <klas 2>') && copied.includes('Aanpassen en opnieuw proberen'));
  assert.match(copied, /#teamproef\?casus=feedback$/);
  assert.match(copied, /8 dec\.? 2026/);
  main.querySelector('[data-trial-print]').onclick();
  assert.equal(printed, 1);
  main.querySelector('[data-trial-save]').onclick();
  assert.equal(memory.size, 1);
  open('#teamproef?casus=feedback', new Map());
  assert.match(main.innerHTML, /value="Nederlands &lt;klas 2&gt;"/);
  assert.match(main.innerHTML, /class="trial-review" open/);
  assert.match(main.innerHTML, /<option selected>Aanpassen en opnieuw proberen/);
  open('#teamproef?casus=lesvoorbereiding', new Map());
  assert.match(main.innerHTML, /totale voorbereidingstijd/);
  assert.doesNotMatch(main.innerHTML, /Nederlands &lt;klas 2&gt;/);
  const recalledTab = new Map();
  open('#teamproef', recalledTab);
  main.querySelector('[data-trial-remove]').onclick();
  assert.equal(memory.size, 0);
  assert.equal(JSON.parse(recalledTab.get('atlas.teamproef.feedback')).group, 'Nederlands <klas 2>');
  const blocked = {getItem(){throw Error();},setItem(){throw Error();}};
  tab.set('atlas.teamproef.feedback', 'beschadigd');
  open('#teamproef?casus=__proto__', tab, blocked);
  assert.match(main.innerHTML, /name="rule"[^>]*>We proberen de AI-tip/);
  main.querySelector('[data-trial-save]').onclick();
  assert.match(main.querySelector('.trial-feedback').textContent, /Kopieer de kaart/);
});

test('assessment agreements distinguish independent work, optional AI feedback and verifying a supplied answer', () => {
  const api = load();
  const goal = 'Twee bronnen op betrouwbaarheid beoordelen.';
  const parts = mode => Object.fromEntries(api.assessmentParts({goal, mode, evidence:'', criterion:''}));
  assert.match(parts('zelfstandig')['Wat je laat zien'], /een gegeven verandert/);
  assert.match(parts('feedback')['Gebruik van AI'], /eerst zelf een concept/);
  assert.match(parts('feedback')['Wat je laat zien'], /Werkte je zonder AI/);
  assert.match(parts('controleren')['Gebruik van AI'], /AI-antwoord van je docent/);
  assert.match(parts('controleren')['Wat je laat zien'], /vindplaats in de bron/);
  for (const mode of ['zelfstandig', 'feedback', 'controleren']) {
    assert.equal(parts(mode).Leerdoel, goal);
    assert.ok(parts(mode)['Hierop word je beoordeeld']);
  }
  assert.equal(api.assessmentParts({goal:' ',mode:'zelfstandig',criterion:''}).length, 0);
  assert.equal(api.assessmentParts({goal,mode:'__proto__',criterion:''}).length, 0);
});

function assessmentFormFixture() {
  const goal = {value:'',setCustomValidity() {},focus() { this.focused = true; },reportValidity() { this.validated = true; }};
  const mode = {value:''}, evidence = {value:''}, criterion = {value:''}, task = {...goal}, alternative = {value:''};
  const start = {value:'',focus() {}}, clear = {}, jump = {};
  const compareGoal = {}, applied = {}, preview = {focus() { this.focused = true; }};
  const picks = ['zelfstandig','feedback'].map(key => ({dataset:{assessmentApply:key}}));
  const compare = {open:true,querySelector:() => compareGoal,querySelectorAll:() => picks};
  const radios = ['zelfstandig','feedback','controleren'].map(key => ({value:key, set checked(value) {
    if (value) mode.value = key;
    else if (mode.value === key) mode.value = '';
  }}));
  const form = {elements:{namedItem:() => mode}, querySelector:s => ({
    '#assessment-goal':goal,'#assessment-evidence':evidence,'#assessment-criterion':criterion,'#assessment-task':task,
    '#assessment-alternative':alternative,'[data-assessment-clear]':clear,'.assessment-compare':compare,'[data-assessment-apply-note]':applied
  })[s], querySelectorAll:() => radios};
  const copy = {isConnected:true,focus() { this.focused = true; }}, review = {}, feedback = {}, field = {hidden:true,focus() {},select() { this.selected = true; }};
  const result = {querySelector:s => ({'[data-assessment-copy]':copy,'[data-assessment-review]':review,'[role="status"]':feedback,textarea:field})[s]};
  const main = {querySelector:s => ({'.assessment-form':form,'[data-assessment-result]':result,'#assessment-start':start,'#assessment-preview-title':preview,'[data-assessment-jump]':jump})[s]};
  const document = {querySelector:s => s === 'main' ? main : null};
  return {document, main, form, goal, mode, task, evidence, criterion, alternative, start, clear, compare, compareGoal, picks, applied, preview, result, copy, review, feedback, field};
}

test('the spotlight opens the saved own question, requires its text and preserves the full question when switching examples', async () => {
  const ui = assessmentFormFixture();
  const longQuestion = 'Onderbouw met een gegeven uit de casus. '.repeat(35) + 'Einde van de vraag.';
  const stored = new Map([
    ['atlas.toetsafspraak.start','adviesmail'],
    ['atlas.toetsafspraak', JSON.stringify({task:longQuestion,mode:'feedback',goal:'Een bron wegen.'})]
  ]);
  const location = {hash:'#toetsafspraak?start=eigen'};
  const history = {replaceState:(_state, _title, hash) => { location.hash = hash; }};
  const storage = {getItem:key => stored.get(key),setItem:(key,value) => stored.set(key,value)};
  let copied;
  const api = load([], location.hash, {document:ui.document, location, history, sessionStorage:storage,
    navigator:{clipboard:{writeText:async text => { copied = text; }}}});
  api.renderAssessment();
  assert.ok(ui.main.innerHTML.includes(longQuestion));
  assert.match(ui.main.innerHTML, /id="assessment-task" rows="4" required/);
  assert.ok(ui.main.innerHTML.indexOf('id="assessment-task"') < ui.main.innerHTML.indexOf('id="assessment-goal"'));
  assert.ok(!ui.main.innerHTML.includes('value="adviesmail" selected'));
  ui.goal.value = 'Een bron wegen.';
  ui.mode.value = 'feedback';
  ui.task.value = '  ';
  ui.form.oninput();
  assert.ok(!ui.result.innerHTML.includes('data-assessment-copy'));
  ui.picks[1].onclick();
  assert.ok(ui.task.focused && ui.task.validated);
  ui.task.value = longQuestion;
  ui.form.oninput();
  await ui.copy.onclick();
  assert.ok(copied.includes(longQuestion) && copied.includes('Lever je concept en eindversie in.'));
  ui.evidence.value = 'Verdedig één bronkeuze aan de hand van de casus.';
  ui.form.oninput();
  await ui.copy.onclick();
  assert.ok(copied.includes(ui.evidence.value));
  ui.start.value = 'voedselweb';
  ui.start.onchange();
  assert.equal(location.hash, '#toetsafspraak?start=voedselweb');
  assert.ok(ui.main.innerHTML.includes('value="voedselweb" selected'));
  ui.start.value = '';
  ui.start.onchange();
  assert.equal(location.hash, '#toetsafspraak?start=eigen');
  assert.ok(ui.main.innerHTML.includes(longQuestion) && ui.main.innerHTML.includes(ui.evidence.value));
  assert.match(ui.main.innerHTML, /id="assessment-task" rows="4" required/);
  assert.equal(stored.get('atlas.toetsafspraak.start'), '');
  assert.equal(load([], location.hash, {sessionStorage:storage}).readAssessmentDraft().task,longQuestion);
});

test('the editable concept preserves choices in its tab and copies the exact classroom text or selects it for manual copying', async () => {
  const stored = new Map(), storage = {getItem:k => stored.get(k), setItem:(k,v) => stored.set(k,v)};
  const {document, main, form, goal, mode, task, evidence, criterion, alternative, clear, compare, compareGoal, picks, applied, preview, result, copy, feedback, field} = assessmentFormFixture();
  let copied = '';
  const navigator = {clipboard:{writeText:async value => { copied = value; }}};
  const location = {hash:'#toetsafspraak'};
  const api = load([], location.hash, {document,sessionStorage:storage,navigator,location});
  api.renderAssessment();
  assert.ok(!result.innerHTML.includes('data-assessment-copy'));
  const comparison = main.innerHTML.match(/<details class="assessment-custom assessment-compare">([\s\S]*?)<\/details>/)[1];
  assert.equal((comparison.match(/Wat kunt u daaruit afleiden/g)||[]).length,2);
  assert.match(comparison,/een gegeven verandert[\s\S]+hoe de leerling een advies weegt/);
  assert.match(comparison,/Wat organiseert u\?[\s\S]+twee inlevermomenten/);
  assert.ok(comparison.includes('href="https://npuls.nl/_assets/9235efab-b04a-4c63-aeb9-ccd71518a0cf/Npuls-Handreiking-2-AI-B5.pdf"'));
  picks[0].onclick();
  assert.ok(goal.focused && goal.validated && compare.open);
  assert.equal(mode.value,'');
  goal.value = 'Argumenten uit <twee bronnen> wegen.';
  evidence.value = 'Een geannoteerde schets met twee controleerbare verwijzingen.';
  criterion.value = 'De gekozen passage draagt het argument.';
  mode.value = 'controleren';
  form.oninput();
  assert.equal(compareGoal.textContent,'Uw leerdoel: '+goal.value);
  assert.match(result.innerHTML, /&lt;twee bronnen&gt;/);
  assert.ok(result.innerHTML.includes('Suggestie voor de beoordeling'));
  await copy.onclick();
  const expected = api.assessmentParts({goal:goal.value,mode:mode.value,evidence:evidence.value,criterion:criterion.value}).map(pair => pair.join('\n')).join('\n\n');
  assert.equal(copied, expected);
  assert.ok(copied.includes(criterion.value) && copied.includes(evidence.value) && !copied.includes('Geef iedereen hetzelfde'));
  assert.match(feedback.textContent, /gekopieerd/);
  assert.equal(location.hash, '#toetsafspraak');
  const fresh = () => load([], '#toetsafspraak', {sessionStorage:storage}).readAssessmentDraft();
  assert.equal(fresh().goal, goal.value);
  assert.equal(fresh().mode, mode.value);
  assert.equal(fresh().evidence, evidence.value);
  assert.equal(fresh().criterion, criterion.value);
  navigator.clipboard.writeText = async () => { throw Error('Geblokkeerd'); };
  await copy.onclick();
  assert.equal(field.value, expected);
  assert.ok(field.selected && !field.hidden);
  task.value = 'Werk met twee bronnen.'; alternative.value = 'Werk met papier.';
  for (const pick of picks) {
    compare.open = true;
    pick.onclick();
    assert.equal(fresh().mode,pick.dataset.assessmentApply);
    assert.equal(compare.open,false);
    assert.ok(preview.focused);
    assert.match(applied.textContent,/Controleer of de ingevulde opdracht/);
    assert.deepEqual([fresh().goal,fresh().task,fresh().alternative,fresh().evidence,fresh().criterion],
      [goal.value,task.value,alternative.value,evidence.value,criterion.value]);
  }
  clear.onclick();
  assert.ok(goal.focused && !fresh().goal && !fresh().mode && !fresh().criterion && !fresh().evidence);
  assert.ok(!result.innerHTML.includes('data-assessment-copy'));
  for (const damaged of ['{', 'null', '{"goal":false,"mode":"__proto__","criterion":[]}']) {
    stored.set('atlas.toetsafspraak', damaged);
    assert.ok(!fresh().goal && !fresh().mode);
  }
});

test('switching AI roles preserves custom instructions and requires a review before copying, including after a reload', async () => {
  const stored = new Map();
  const storage = {getItem:key => stored.get(key),setItem:(key,value) => stored.set(key,value)};
  let copied;
  function open(choice = '') {
    const ui = assessmentFormFixture();
    const hash = '#toetsafspraak?start=' + (choice || 'eigen');
    const api = load([], hash, {document:ui.document, sessionStorage:storage,
      navigator:{clipboard:{writeText:async text => { copied = text; }}}});
    const draft = api.readAssessmentDraft(choice);
    for (const key of ['task','goal','mode','evidence','criterion','alternative']) ui[key].value = draft[key];
    api.renderAssessment();
    return ui;
  }
  const pending = ui => {
    assert.match(ui.applied.textContent,/Controleer of de ingevulde opdracht/);
    assert.match(ui.result.innerHTML,/data-assessment-review aria-describedby="assessment-apply-note"/);
    assert.doesNotMatch(ui.result.innerHTML,/data-assessment-copy/);
  };
  let ui = open();
  assert.match(ui.main.innerHTML,/id="assessment-apply-note" data-assessment-apply-note role="status"/);
  ui.task.value = 'Schrijf een adviesbrief aan de beheerder.';
  ui.goal.value = 'Een advies onderbouwen.';
  ui.evidence.value = 'Vraag AI om twee suggesties.';
  ui.mode.value = 'feedback';
  ui.form.oninput();
  assert.match(ui.result.innerHTML,/data-assessment-copy/);
  ui.picks[1].onclick();
  assert.match(ui.result.innerHTML,/data-assessment-copy/);
  ui.mode.value = 'zelfstandig';
  ui.form.oninput();
  pending(ui);
  assert.match(ui.result.innerHTML,/Vraag AI om twee suggesties/);
  const adjusted = 'Verdedig mondeling één keuze uit je adviesbrief.';
  ui.evidence.value = adjusted;
  ui.form.oninput();
  const notice = ui.applied.textContent;
  pending(ui);
  assert.equal(JSON.parse(stored.get('atlas.toetsafspraak')).reviewRequired,true);
  const example = open('adviesmail');
  assert.match(example.result.innerHTML,/data-assessment-copy/);
  example.picks[0].onclick();
  pending(example);
  assert.equal(JSON.parse(stored.get('atlas.toetsafspraak.adviesmail')).reviewRequired,true);
  ui = open();
  pending(ui);
  assert.equal(ui.applied.textContent, notice);
  assert.equal(ui.evidence.value,adjusted);
  ui.review.onclick();
  assert.match(ui.result.innerHTML,/data-assessment-copy/);
  assert.doesNotMatch(ui.result.innerHTML,/data-assessment-review/);
  assert.equal(ui.applied.textContent,'');
  assert.ok(ui.copy.focused);
  await ui.copy.onclick();
  assert.ok(copied.includes(adjusted) && copied.includes(ui.task.value));
  assert.match(open().result.innerHTML,/data-assessment-copy/);
  const restoredExample = open('adviesmail');
  pending(restoredExample);
  restoredExample.clear.onclick();
  assert.equal(restoredExample.mode.value,'feedback');
  assert.match(restoredExample.result.innerHTML,/data-assessment-copy/);
  assert.equal(JSON.parse(stored.get('atlas.toetsafspraak.adviesmail')).reviewRequired,false);
});

test('rapid input survives the second navigation event without hiding a different assignment route', () => {
  const ui = assessmentFormFixture();
  const location = {hash:'#toetsafspraak?van=praktijkgids'};
  const select = ui.main.querySelector;
  ui.main.querySelector = s => s === '.assessment-page' ? ui.form : select(s);
  ui.main.focus = () => {};
  const api = load([], location.hash, {
    location, document:{...ui.document, querySelectorAll:() => []},
    CSS:{escape:s=>s}, clearTimeout() {}, scrollTo() {}
  });
  api.route();
  assert.match(ui.main.innerHTML, /optioneel/);
  const original = ui.main.innerHTML;
  ui.main.innerHTML = 'filled';
  api.route();
  assert.equal(ui.main.innerHTML, 'filled');
  location.hash = '#toetsafspraak?start=eigen';
  api.route();
  assert.notEqual(ui.main.innerHTML, original);
  assert.match(ui.main.innerHTML, /Maak eigen werk zichtbaar/);
});

test('the help route can produce a feedback agreement without pasting the assignment', () => {
  const ui = assessmentFormFixture();
  const api = load([], '#toetsafspraak?van=praktijkgids', {document:ui.document});
  api.renderAssessment();
  assert.match(ui.main.innerHTML, /href="#praktijkgids" data-guide-back/);
  assert.match(ui.main.innerHTML, /Uw bestaande toetsvraag of opdracht \(optioneel\)/);
  ui.goal.value = 'Onderbouw een keuze met twee bronnen.';
  ui.mode.value = 'feedback';
  ui.form.oninput();
  assert.match(ui.result.innerHTML, /Maak eerst zelf een concept/);
  assert.match(ui.result.innerHTML, /data-assessment-copy/);
});

test('each custom assessment field triggers review on changing roles and empty fields use the new defaults immediately', () => {
  for (const key of ['evidence','criterion','alternative']) {
    const ui = assessmentFormFixture();
    const api = load([], '#toetsafspraak?start=eigen', {document:ui.document});
    api.renderAssessment();
    ui.task.value = 'Toets de conclusie aan de twee gegeven bronnen.';
    ui.goal.value = 'Een conclusie verantwoorden.';
    ui.mode.value = 'controleren';
    ui.form.oninput();
    ui.picks[1].onclick();
    assert.match(ui.result.innerHTML,/data-assessment-copy/);
    ui[key].value = 'Gebruik één tip om de conclusie te verbeteren.';
    ui.form.oninput();
    assert.match(ui.result.innerHTML,/data-assessment-copy/);
    ui.picks[0].onclick();
    assert.doesNotMatch(ui.result.innerHTML,/data-assessment-copy/);
    assert.match(ui.result.innerHTML,/data-assessment-review/);
    assert.ok(ui.result.innerHTML.includes(ui[key].value));
    ui[key].value = '  ';
    ui.form.oninput();
    assert.match(ui.result.innerHTML,/data-assessment-copy/);
    assert.doesNotMatch(ui.result.innerHTML,/data-assessment-review|Gebruik één tip/);
    assert.equal(ui.applied.textContent,'');
  }
});

test('two adaptable assessments each supply classroom instructions, independent work, a no-AI route and three rubric levels', () => {
  const api = load();
  for (const [key, task] of [['voedselweb','rupsen'], ['adviesmail','30 studenten']]) {
    const draft = api.readAssessmentDraft(key);
    const parts = Object.fromEntries(api.assessmentParts(draft));
    assert.ok(parts.Opdracht.includes(task));
    assert.ok(parts['Wat je laat zien'] && parts['Zonder AI']);
    assert.match(parts['Hierop word je beoordeeld'], /In opbouw —[\s\S]+Voldoende —[\s\S]+Sterk —/);
    assert.ok(draft.task.length <= 1000 && draft.criterion.length <= 500);
  }
  const saved = {
    'atlas.toetsafspraak':JSON.stringify({goal:'Eigen leerdoel',mode:'feedback'}),
    'atlas.toetsafspraak.voedselweb':JSON.stringify({goal:'Mijn aangepaste ecologievraag',mode:'zelfstandig',task:'Teken en motiveer.'})
  };
  const restored = load([], '#toetsafspraak', {sessionStorage:{getItem:key=>saved[key]}});
  assert.equal(restored.readAssessmentDraft().goal,'Eigen leerdoel');
  assert.equal(restored.readAssessmentDraft('voedselweb').task,'Teken en motiveer.');
  assert.equal(restored.readAssessmentDraft('adviesmail').mode,'feedback');
});

const classroomLessons = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/records.json'), 'utf8'))
  .filter(item => item.lessonStart);
const lessonRoute = '#zoeken?q=les&type=materials';

test('the lesson route and direct searches show usable lessons in teaching-level order', () => {
  for (const hash of [lessonRoute, '#zoeken?q=lesstart', '#zoeken?q=lesstarts']) {
    const html = load(classroomLessons, hash).resultsMarkup();
    const levels = [...html.matchAll(/<summary><span class="lesson-level">([^<]+)</g)].map(match => match[1]);
    for (const level of ['Groep 7–8', 'Vmbo · leerjaar 2–3', 'Mbo · mediavormgeving', 'Hbo en wo · bachelor']) {
      assert.ok(levels.includes(level), level);
    }
    assert.ok(levels.indexOf('Groep 7–8') < levels.indexOf('Vmbo · leerjaar 2–3'));
    for (const item of classroomLessons) {
      assert.ok(html.includes(`class="lesson-material" href="${item.lessonStart.sourceUrl}"`));
    }
  }
  assert.ok(!load(classroomLessons, '#zoeken?q=privacy').resultsMarkup().includes('class="lesson-choice"'));
});

test('a specific lesson level and audience take precedence over a collection’s broader scope', () => {
  const scenarioIds = ['digiduck-ai-lespakket-groep-7-8', 'ai-slim-bekeken-doorlopende-leerlijn'];
  const scenario = classroomLessons.filter(item => scenarioIds.includes(item.id));
  const html = load(scenario, lessonRoute + '&sector=PO&audience=Docenten').resultsMarkup();
  assert.match(html, /name="atlas-lesson-starts" open/);
  assert.match(html, /data-lesson-id="digiduck-ai-lespakket-groep-7-8"/);
  assert.ok(!html.includes('data-lesson-id="ai-slim-bekeken-doorlopende-leerlijn"'));
  assert.ok(html.includes('data-record-id="ai-slim-bekeken-doorlopende-leerlijn"'));
  assert.ok(html.includes('>Lesstart · Groep 7–8</a>'));
  assert.ok(!html.includes('>Lesstart · Vmbo'));
  const ordinary = load(classroomLessons, '#zoeken?q=afvalsorteerder').resultsMarkup();
  assert.ok(ordinary.includes('>Lesstart · Vmbo · leerjaar 2–3</a>'));
  const mbo = load(classroomLessons, lessonRoute + '&sector=MBO&audience=Docenten').resultsMarkup();
  assert.match(mbo, /data-lesson-id="mbo-mediawijs-open-ai-leermaterialen"/);
  assert.ok(!load(classroomLessons, lessonRoute + '&sector=PO&cost=Betaald').resultsMarkup().includes('class="lesson-starts"'));
});

test('item details show only available lessons backed by a known official material link', () => {
  const lesson = classroomLessons.find(item => item.id === 'digiduck-ai-lespakket-groep-7-8');
  for (const [item, available] of [
    [lesson, true], [{ ...lesson, status: 'archived' }, false],
    [{ ...lesson, sourceUrls: [lesson.sourceUrls[0], { url:lesson.lessonStart.sourceUrl, sourceType:'secondary' }] }, false]
  ]) {
    const main = { querySelectorAll: () => [] };
    const document = { querySelector: selector => selector === 'main' ? main : {}, querySelectorAll: () => [] };
    load([item], '#item/' + item.id, { document }).renderDetail(item.id);
    assert.equal(main.innerHTML.includes('Lesstart voor de klas'), available);
    const header = main.innerHTML.split('</header>')[0];
    assert.equal(header.includes('href="#leerlingblad?item=' + item.id + '"'), available);
    if (available) assert.ok(header.indexOf('class="detail-maker-links"') < header.indexOf('Leerlingblad van de Atlas'));
    assert.equal(main.innerHTML.includes('href="#leerlingblad?item=' + item.id + '"'), available);
    assert.ok(main.innerHTML.includes(item.description.split('. ')[0]));
    assert.equal(load([item], lessonRoute).resultsMarkup().includes('class="lesson-choice"'), available);
  }
});

test('materials without a pupil sheet link to their first official source directly under the title', () => {
  const material = {...record('materiaal'), offerCategory:'materials', sourceUrls:[
    {sourceType:'secondary', url:'https://example.org/context'},
    {sourceType:'official', url:'https://example.org/les'},
    {sourceType:'official', url:'https://example.org/bronnen'}
  ]};
  for (const [item, available] of [
    [material, true], [{...material, status:'archived'}, false],
    [{...material, sourceUrls:[material.sourceUrls[0]]}, false], [{...material, offerCategory:'guidance'}, false]
  ]) {
    const main = {querySelectorAll:() => []};
    const document = {querySelector:selector => selector === 'main' ? main : {}, querySelectorAll:() => []};
    load([item], '#item/materiaal', {document}).renderDetail('materiaal');
    const header = main.innerHTML.split('</header>')[0];
    assert.equal(header.includes('Bekijk materiaal'), available);
    if (available) {
      assert.match(header, /<\/h1>\s*<p class="material-key-facts">HBO<\/p><p class="material-summary">Uitleg over privacy<\/p><div class="detail-maker-links"><a class="btn" href="https:\/\/example\.org\/les" data-atlas-usage="lesson-open" data-atlas-item-id="materiaal" target="_blank" rel="noopener noreferrer">/);
      assert.match(header, /data-atlas-material-detail="materiaal">\s*<header/);
    }
  }
});

test('opening a pupil sheet from either detail action preserves the selected lesson directory entry', () => {
  const lesson = classroomLessons.find(item => item.id === 'hhmi-introduction-to-systems');
  const handlers = [], saved = new Map();
  const main = {querySelectorAll:selector => selector === 'a[href^="#leerlingblad?"]'
    ? [0, 1].map(() => ({addEventListener:(_event, listener) => handlers.push(listener)})) : []};
  const document = {querySelector:selector => selector === 'main' ? main : {}, querySelectorAll:() => []};
  const sessionStorage = {getItem:key => saved.get(key), setItem:(key, value) => saved.set(key, value)};
  const route = '#item/' + lesson.id + '?van=lesgids&sector=VO&vak=Biologie&groep=vo';
  load([lesson], route, {document, sessionStorage}).renderDetail(lesson.id);
  assert.equal(handlers.length, 2);
  for (const click of handlers) {
    saved.clear();
    click();
    assert.equal(saved.get('atlas.lastSearch'), 'lesmateriaal/#selectie?sector=VO&vak=Biologie&groep=vo&kaart=' + lesson.id);
  }
});

test('copying a classroom assignment includes the learner task, reflection and both sources', async () => {
  const item = classroomLessons.find(row => row.id === 'mbo-mediawijs-open-ai-leermaterialen');
  const lesson = item.lessonStart;
  let copied = '';
  for (const [navigator, allowed] of [
    [{ clipboard: { writeText: async value => { copied = value; } } }, true], [{}, false]
  ]) {
    const feedback = {};
    const field = { hidden:true, focus() {}, select() { this.selected = true; } };
    const panel = { dataset: { lessonId:item.id },
      querySelector: selector => selector === '.lesson-copy' ? field : feedback };
    const button = { closest: () => panel, isConnected:true };
    load([item], lessonRoute, { navigator }).bindLessonCopy({ querySelectorAll: () => [button] });
    await button.onclick();
    const text = allowed ? copied : field.value;
    for (const part of [lesson.question, 'Leerdoel: ' + lesson.learningGoal, lesson.task, lesson.reflection, lesson.sourceUrl,
      `https://aionderwijsatlas.nl/#item/${item.id}`]) assert.ok(text.includes(part));
    assert.ok(!text.includes(lesson.preparation));
    assert.equal(field.hidden, allowed);
    assert.equal(/gekopieerd/i.test(feedback.textContent), allowed);
    if (!allowed) assert.equal(field.selected, true);
  }
});

test('a shared learner sheet opens independently, prints one assignment and shares its public URL', async () => {
  const location = { hash:'', href:'http://localhost:8000/?atlas-no-count=1' };
  const archived = { ...classroomLessons[0], id:'vorige-editie', status:'archived' };
  const older = { ...classroomLessons[0], id:'les-zonder-leerdoel', lessonStart:{...classroomLessons[0].lessonStart} };
  delete older.lessonStart.learningGoal;
  const data = { records:[...classroomLessons, archived, older], metadata:{} };
  const main = { focus() {} }, print = {}, share = {}, feedback = {};
  const document = { body:{classList:{remove() {}}}, querySelectorAll: () => [],
    querySelector: selector => ({ main, '[data-print-sheet]':print, '[data-share-sheet]':share, '#action-feedback':feedback })[selector] || null };
  let printCount = 0, copied = '';
  const api = load(data.records, '#home', { document, location, window:{ATLAS_RECORDS:data, print:() => printCount++},
    navigator:{clipboard:{writeText:async text => { copied = text; }}}, CSS:{escape:text => text}, scrollTo() {}, clearTimeout() {} });
  const cards = load(classroomLessons, lessonRoute).resultsMarkup();
  for (const item of classroomLessons) {
    location.hash = '#leerlingblad?item=' + item.id;
    assert.ok(cards.includes(`href="${location.hash}">Open leerlingblad</a>`));
    api.route();
    assert.ok(main.innerHTML.includes(item.lessonStart.question));
    if (item.lessonStart.learningGoal) assert.ok(main.innerHTML.includes(item.lessonStart.learningGoal));
    assert.ok(main.innerHTML.includes(item.lessonStart.task));
    assert.ok(main.innerHTML.includes(item.lessonStart.reflection));
    assert.ok(main.innerHTML.includes(`href="${item.lessonStart.sourceUrl}"`));
    assert.ok(!main.innerHTML.includes(item.lessonStart.preparation));
    assert.equal((main.innerHTML.match(/<h1 /g) || []).length, 1);
    for (const other of classroomLessons.filter(row => row !== item)) assert.ok(!main.innerHTML.includes(other.lessonStart.question));
    print.onclick();
    await share.onclick();
    assert.equal(copied, 'https://aionderwijsatlas.nl/' + location.hash);
    assert.match(feedback.textContent, /leerlingblad gekopieerd/);
  }
  assert.equal(printCount, classroomLessons.length);
  location.hash = '#leerlingblad?item=' + older.id;
  api.route();
  assert.ok(main.innerHTML.includes(older.lessonStart.task));
  assert.ok(!main.innerHTML.includes('learner-goal'));
  for (const hash of ['#leerlingblad', '#leerlingblad?item=onbekend', '#leerlingblad?item=vorige-editie']) {
    location.hash = hash;
    api.route();
    assert.ok(main.innerHTML.includes('Kies een andere lesstart'));
    assert.ok(!main.innerHTML.includes('data-print-sheet'));
  }
});

test('commercial labels require evidence and are independent of price', () => {
  const api = load();
  const paid = { ...record('course', null), costType: 'paid' };
  assert.equal(api.commercialLabel(paid), '');
  assert.equal(api.commercialBadge(paid), '');
  const free = { ...record('tool', null), costType: 'free', commercialStatus: 'commercial',
    commercialEvidence: {url: 'https://example.org/tool', note: 'Commercial product with a free tier.', checkedOn: '2026-09-09'} };
  assert.equal(api.costLabel(free), 'Gratis');
  assert.equal(api.commercialLabel(free), 'Commercieel aanbod');
  delete free.commercialEvidence;
  assert.equal(api.commercialLabel(free), '');
  assert.equal(api.commercialBadge(free), '');
});

test('books page separates Dutch reading, study and practice books with metadata', () => {
  const books = [
    {...record('essay'), recordType:'book', legacyType:'Boek', title:'Essayboek', authors:['A. Auteur'], isbn:'9780000000001', bookCategory:'reading', language:['nl'], pageCount:80, publicationYear:2025},
    {...record('study'), recordType:'book', legacyType:'Boek', title:'Studieboek', authors:['B. Auteur'], isbn:'9780000000002', bookCategory:'study', language:['nl']},
    {...record('practice'), recordType:'book', legacyType:'Boek', title:'Praktijkboek', authors:['C. Auteur'], isbn:'9780000000003', bookCategory:'practice', language:['nl']},
    {...record('english'), recordType:'book', legacyType:'Boek', title:'English book', authors:['D. Author'], isbn:'9780000000004', bookCategory:'reading', language:['en']}
  ];
  const html = load(books).booksMarkup();
  for (const heading of ['Leesboeken en essays', 'Studieboeken', 'Praktijk- en handboeken']) assert.ok(html.includes(heading));
  for (const title of ['Essayboek', 'Studieboek', 'Praktijkboek']) assert.ok(html.includes(title));
  for (const [label, value] of [['Auteur(s)','A. Auteur'], ['Jaar','2025'], ['ISBN','9780000000001'], ['Omvang','80 pagina&#39;s'], ['Uitgever','Voorbeeld']]) {
    assert.ok(html.includes(`<div><dt>${label}</dt><dd>${value}</dd></div>`), label);
  }
  assert.match(html, /<article class="result-card book-card"[^>]*>[\s\S]*?<h2>[\s\S]*?<dl class="offer-facts">[\s\S]*?<\/dl>\s*<p class="description">[^<]+<\/p>\s*<\/div><div class="card-actions/);
  assert.ok(!html.includes('English book'));
});

test('book searches preserve edition, sector and bibliographic identity', () => {
  const book = {...record('handboek'), recordType:'book', bookCategory:'study', language:['nl'], isbn:'9789001053420',
    authors:['A. Auteur'], publicationYear:2024};
  const api = load([book]);
  for (const isbn of ['9789001053420', 'ISBN-13: 978-90-01-05342-0', '978 90 01 05342 0']) {
    assert.ok(api.queryMatches(book, isbn));
    const params = new URLSearchParams({q:isbn, sector:'HBO', groep:'study'});
    assert.ok(api.booksMarkup(params).includes('data-record-id="handboek"'));
    params.set('sector', 'onbekend');
    assert.ok(!api.booksMarkup(params).includes('data-record-id="handboek"'));
  }
  assert.ok(!api.queryMatches(book, '9789001053421'));
  assert.ok(api.sourceCitation(book).includes('A. Auteur (2024)'));
  assert.ok(api.sourceCitation(book).includes('ISBN 9789001053420'));
  assert.ok(api.sourceCitation(book).includes('/aanbod/handboek/'));
});

test('book details expose availability and the record-specific evidence limit', () => {
  const html = load().bookContextMarkup({
    recordType: 'book',
    availabilityText: 'Verkrijgbaar bij de uitgever.',
    notes: 'Auteurssynthese; geen effectbewijs <zonder bron>.',
  });
  assert.ok(html.includes('<h2>Praktisch en beschikbaarheid</h2>'));
  assert.ok(html.includes('Verkrijgbaar bij de uitgever.'));
  assert.ok(html.includes('<h2>Duiding en bewijsgrens</h2>'));
  assert.ok(html.includes('geen effectbewijs &lt;zonder bron&gt;'));
});

test('material details expose practical restrictions and evidence limits without treating verification as validation', () => {
  const api = load();
  const html = api.recordContextMarkup({ recordType:'guidance', availabilityText:'Download; fysiek exemplaar alleen voor leden.',
    notes:'Concept, geen gevalideerde scan <script>bad()</script>.', verificationNote:'Alleen bestaan en doelgroep gecontroleerd.' });
  assert.ok(html.includes('fysiek exemplaar alleen voor leden'));
  assert.ok(html.includes('geen gevalideerde scan &lt;script&gt;'));
  assert.ok(!html.includes('<script>bad()'));
  assert.ok(html.includes('Alleen bestaan en doelgroep gecontroleerd.'));
  assert.equal(api.recordContextMarkup({recordType:'guidance'}).trim(), '');
});

test('provider names do not match arbitrary shorter words inside the query', () => {
  const data = [{...record('provider'),providerName:'AIGovernanceofficer.nl'},
    {...record('unrelated'),description:'Informatie over onderwijs',themes:[],keywords:[]}];
  const api=load(data);
  assert.deepEqual(Array.from(api.recordsForCriteria({q:'AIGovernanceofficer'}),r=>r.id),['provider']);
  assert.equal(api.queryMatches(data[1], 'governanceofficer'),false);
  assert.equal(api.queryMatches(data[1], 'AI'),false);
});

test('synonyms preserve the other search terms and match complete words', () => {
  const data=[{...record('uu'),title:'AVG handreiking',providerName:'Universiteit Utrecht',description:'Gegevensbescherming'},
    {...record('other'),title:'AVG',providerName:'Andere aanbieder'},
    {...record('partial'),title:'Recall procedure',description:'Informatie',themes:[],keywords:[]}];
  const api=load(data);
  assert.deepEqual(Array.from(api.recordsForCriteria({q:'privacy Utrecht'}),r=>r.id),['uu']);
  assert.equal(api.queryMatches(data[2],'call'),false);
  assert.equal(api.queryMatches({...data[2],title:'Call voor projecten'},'call'),true);
});

test('spelling tolerance keeps exact results first and supports known Meesterproef spelling', () => {
  const data=[{...record('typo'),title:'Privacyy handreiking',description:'Informatie',themes:[]},
    {...record('exact'),title:'Privacy handreiking',description:'Informatie',themes:[]}];
  const api=load(data,'#zoeken?q=privacy');
  assert.ok(api.queryMatches(data[1],'privcy'));
  assert.equal(api.sortRecords(data).map(r=>r.id).join(','),'exact,typo');
  const canonical=JSON.parse(fs.readFileSync(path.join(__dirname,'../data/records.json'),'utf8'));
  const actual=load(canonical,'#zoeken?q=masterproef');
  assert.equal(actual.sortRecords(Array.from(actual.recordsForCriteria({q:'masterproef'})))[0].id,'meesterproef-studio');
});

test('ordinary queries stay visible and never replace an explicitly selected filter', () => {
  const api=load();
  for (const q of ['privacy','AI Act','workshop','HBO']) {
    const criteria=api.criteriaForQuery(q,{sector:'PO',type:'Training',sort:'published'});
    assert.equal(criteria.q,q);
    assert.equal(criteria.sector,'PO');
    assert.equal(criteria.type,'Training');
    assert.equal(criteria.sort,'published');
    assert.ok(!criteria.theme);
  }
});

test('spelling correction never changes requested years or document numbers', () => {
  const api=load();
  assert.equal(api.queryMatches({...record('old'),title:'AI rapport 2025'},'2026'),false);
  assert.equal(api.queryMatches({...record('current'),title:'AI rapport 2026'},'2026'),true);
});

test('costs combine with access, sector and query without treating unknown as free', () => {
  const data=[{...record('free'),costType:'free',accessType:'public'},
    {...record('members'),costType:'free',accessType:'restricted'},
    {...record('paid'),costType:'paid',accessType:'public'},record('unknown')];
  const api=load(data,'#zoeken?q=privacy&sector=HBO&cost=Gratis&access=Publiek%20toegankelijk');
  assert.equal(api.recordsForCriteria(api.getState()).map(r=>r.id).join(','),'free');
  assert.equal(load(data,api.stateHref()).recordsForCriteria(api.getState()).map(r=>r.id).join(','),'free');
  assert.equal(api.recordsForCriteria({cost:'Gratis'}).map(r=>r.id).join(','),'free,members');
});

test('books and materials page reuses the selected public Dutch materials with costs, access and official sources', () => {
  const data = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/records.json'), 'utf8'));
  const selectedIds = [
    'vu-handboek-ai-geletterdheid-studenten', 'open-inspiratielessen-over-ai',
    'mbo-mediawijs-open-ai-leermaterialen', 'eerlijk-over-ai-ai-coach-opleiding-open-source',
    'ai-waaier-voor-toetsen', 'han-toolkit-ai-bestendig-toetsen',
    'ai-voor-docenten-gesprekskaarten-ai-onderwijs', 'ai-voor-docenten-kies-handleidingen-kaarten',
    'techyourfuture-les-basiskennis-ai', 'mediawijs-edubox-artificiele-intelligentie',
    'data-maatschappij-ai-omgeving-posters', 'hu-care-werkvormen-ai-geletterdheid'
  ];
  const api = load(data);
  const html = api.booksMarkup();
  assert.ok(html.includes('<h1>Boeken en materialen</h1>'));
  const materials = html.slice(html.indexOf('<section id="boeken-materialen"'));
  assert.ok(materials.includes('<h2 tabindex="-1">Les- en werkmaterialen</h2>'));
  const cards = [...materials.matchAll(/<article class="result-card"[\s\S]*?<\/article>/g)].map(match => match[0]);
  assert.equal(cards.length, selectedIds.length);
  for (const id of selectedIds) {
    const item = data.find(item => item.id === id);
    const card = cards.find(card => card.includes(`data-record-id="${id}"`));
    assert.ok(card, id);
    assert.equal(html.split(`data-record-id="${id}"`).length - 1, 1, 'Each selected material appears once');
    assert.ok(card.includes(`<dt>Kosten</dt><dd>${api.costLabel(item)}</dd>`));
    assert.ok(card.includes(`<dt>Toegang</dt><dd>${api.accessLabel(item)}</dd>`));
    const source = item.sourceUrls.find(source => source.sourceType === 'official');
    assert.ok(card.includes(`href="${source.url.replaceAll('&', '&amp;')}"`), id);
    assert.ok(card.includes('Bekijk materiaal'));
  }
  const allMaterialsLink = materials.match(/href="(#zoeken\?type=materials)"/);
  assert.ok(allMaterialsLink, 'Visitors can open the complete materials filter');
  const search = load(data, allMaterialsLink[1]);
  assert.equal(search.getState().type, 'materials');
  const resultIds = search.recordsForCriteria(search.getState()).map(item => item.id);
  for (const id of selectedIds) assert.ok(resultIds.includes(id), id);
  for (const item of data.filter(item => item.recordType === 'book')) {
    assert.ok(!materials.includes(`data-record-id="${item.id}"`), 'Books keep their separate groups');
  }
});

test('materials selection excludes other records and respects language, category and publication changes', () => {
  const data = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/records.json'), 'utf8'));
  const material = data.find(item => item.id === 'vu-handboek-ai-geletterdheid-studenten');
  const other = {...material, id:'other-material', title:'Overig Nederlandstalig materiaal'};
  assert.ok(!load([...data, other]).booksMarkup().includes('data-record-id="other-material"'));
  for (const change of [
    {language:['en']}, {offerCategory:'software'}, {offerCategory:'knowledge'},
    {publicationExclusion:{reason:'Review required'}}, {verificationStatus:'unverified'}, {sourceUrls:[]}
  ]) {
    const changed = data.map(item => item.id === material.id ? {...item, ...change} : item);
    assert.ok(!load(changed).booksMarkup().includes(`data-record-id="${material.id}"`), JSON.stringify(change));
  }
});

test('book group links scroll below the sticky header and move focus while invalid or missing groups open the page top', () => {
  const data = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/records.json'), 'utf8'));
  const html = load(data).booksMarkup();
  const groups = ['reading', 'study', 'practice', 'materials'];
  for (const group of groups) assert.ok(html.includes(`href="#boeken?groep=${group}"`));
  assert.equal((html.match(/<h2 tabindex="-1">/g) || []).length, 4);
  for (const [group, missing] of [...groups.map(group => [group, false]), ['', false], ['unknown', false], ['__proto__', false], ['materials', true]]) {
    const events = [];
    const main = {focus:()=>events.push('main-focus')};
    const heading = {focus:options=>{assert.equal(options.preventScroll, true); events.push('group-focus');}};
    const section = {style:{}, querySelector:selector=>selector==='h2'?heading:null,
      scrollIntoView:options=>{assert.equal(options.block, 'start'); events.push('group-scroll');}};
    const header = {classList:{remove(){}}, getBoundingClientRect:()=>({height:96})};
    const selector = `#boeken-${group === 'materials' ? 'materialen' : group}`;
    const doc = {
      querySelector:requested=>requested==='main'?main:requested==='.site-header'?header:
        !missing && groups.includes(group) && requested===selector?section:null,
      querySelectorAll:()=>[]
    };
    const hash = `#boeken${group ? `?groep=${group}` : ''}`;
    const api = load(missing ? [] : data, hash, {document:doc, CSS:{escape:value=>value}, scrollTo:()=>events.push('top-scroll'), clearTimeout:()=>{}});
    api.route();
    assert.ok(main.innerHTML.includes('<h1>Boeken en materialen</h1>'));
    if (groups.includes(group) && !missing) {
      assert.deepEqual(events, ['group-scroll', 'group-focus'], hash);
      assert.equal(section.style.scrollMarginTop, '112px', 'The destination clears the sticky navigation');
    } else {
      assert.deepEqual(events, ['top-scroll', 'main-focus'], hash);
    }
  }
});

test('only confirmed commercial offers receive public labels on cards and details', () => {
  const data = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/records.json'), 'utf8'));
  const api = load(data);
  const npuls = data.find(item => item.id === 'train-de-trainer-visietool-toetsen-examineren-en-ai');
  const surf = data.find(item => item.id === 'surf-onderwijsdagen-actief-leren-ai-2026');
  const nolai = data.find(item => item.id === 'nolai-meetup-oktober-2026');
  const uva = data.find(item => /universiteit van amsterdam|uva/i.test(item.providerName));
  const unclassified = {...record('unclassified-provider'), costType:'paid'};
  const nonCommercial = {...record('non-commercial'), commercialStatus:'non_commercial',
    commercialEvidence:{url:'https://example.org/evidence', note:'Evidence for this specific offering.', checkedOn:'2026-09-09'}};
  assert.ok(uva);
  for (const item of [npuls, surf, nolai, uva, unclassified, nonCommercial]) {
    for (const html of [api.simpleCard(item), api.teaserCard(item)]) {
      assert.ok(!html.includes('commercial-label'), item.id);
      assert.ok(!html.includes('Commerciële aard niet vastgesteld'), item.id);
    }
    assert.equal(api.commercialDetails(item), '');
    assert.ok(!api.offerFacts(item).some(row => /commerci/i.test(row[0])));
  }
  assert.ok(api.simpleCard(npuls).includes('Kosten onbekend'));
  assert.ok(api.simpleCard(surf).includes('Betaald'));
});

test('confirmed commercial offers retain their source evidence regardless of price', () => {
  const data = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/records.json'), 'utf8'));
  const api = load(data);
  for (const costType of ['free', 'paid', 'unknown']) {
    const item = {...record('classified'), costType, commercialStatus:'commercial',
      commercialEvidence:{url:'https://example.org/evidence', note:'Evidence for this specific offering.', checkedOn:'2026-09-09'}};
    assert.ok(api.simpleCard(item).includes('Commercieel aanbod'));
    assert.ok(api.teaserCard(item).includes('Commercieel aanbod'));
    assert.ok(api.commercialDetails(item).includes('https://example.org/evidence'));
    delete item.commercialEvidence;
    assert.equal(api.commercialDetails(item), '');
  }
});

test('expired dated training and application calls never retain an active status', () => {
  const api = load();
  const training = {...record('training'), recordType:'training', legacyType:'Training', endDate:'2026-08-25'};
  const call = {...record('call'), recordType:'funding_call', legacyType:'Call', status:'open_call',
    applicationDeadline:'2026-09-04'};
  const original = JSON.stringify([training, call]);
  assert.equal(api.statusLabel(training, '2026-08-25'), 'Direct beschikbaar');
  assert.equal(api.statusLabel(training, '2026-08-26'), 'Niet meer actueel');
  assert.equal(api.statusLabel({...training, status:'planned'}, '2026-08-26'), 'Niet meer actueel');
  assert.equal(api.statusLabel(call, '2026-09-04'), 'Open voor aanvragen');
  assert.equal(api.statusLabel(call, '2026-09-05'), 'Aanvraag gesloten');
  assert.equal(api.statusLabel({...call, status:'closed_call'}, '2026-09-01'), 'Aanvraag gesloten');
  assert.equal(api.statusLabel({...call, applicationDeadline:null, fundingDeadline:'2026-09-04'}, '2026-09-05'), 'Aanvraag gesloten');
  for (const endDate of [null, 'unknown', '2026-02-30', '2026-8-25']) {
    assert.equal(api.statusLabel({...training, endDate}, '2026-09-09'), 'Direct beschikbaar');
    assert.equal(api.statusLabel({...call, applicationDeadline:endDate}, '2026-09-09'), 'Open voor aanvragen');
  }
  assert.equal(api.statusLabel({...record('guide'), endDate:'2026-01-01'}, '2026-09-09'), 'Direct beschikbaar');
  assert.equal(api.statusLabel({...call, status:'planned'}, '2026-09-03'), 'Gepland');
  assert.equal(api.statusLabel({...call, status:'planned'}, '2026-09-09'), 'Aanvraag gesloten');
  assert.equal(JSON.stringify([training, call]), original, 'Display status must not rewrite canonical data');
});

test('results show the effective status and practical dates before source actions', () => {
  const api = load();
  const call = {...record('call'), recordType:'funding_call', status:'closed_call',
    applicationDeadline:'invalid', fundingDeadline:'2026-09-15'};
  const card = api.simpleCard(call);
  assert.match(card, /Aanvraag gesloten[\s\S]*<dt>Aanvraagdeadline<\/dt><dd><time datetime="2026-09-15">[^<]+<\/time>[\s\S]*class="card-actions/);
  const course = {...record('course'), recordType:'training', startDate:'2027-01-14', endDate:'2027-05-13'};
  assert.match(api.simpleCard(course), /<dt>Periode<\/dt><dd><time datetime="2027-01-14">.*datetime="2027-05-13"/);
  assert.match(api.simpleCard({...course, endDate:course.startDate}), /<dt>Datum<\/dt><dd><time/);
  assert.match(api.simpleCard({...course, endDate:null}), /<dt>Startdatum<\/dt><dd><time/);
  assert.match(api.simpleCard({...course, startDate:null}), /<dt>Einddatum<\/dt><dd><time/);
  assert.doesNotMatch(api.simpleCard({...course, startDate:null, endDate:'2027-02-30'}), /<time/);
});

test('the compact catalogue keeps order, detail links, funding deadlines and checked choices', () => {
  const items = [
    {...record('call', '', 'Ronde & voorwaarden'), recordType: 'funding_call', status: 'closed_call',
      fundingDeadline: '2026-09-15', providerName: 'Onderzoek & Onderwijs', sectors: ['HBO', 'WO']},
    record('guide', '', 'Een <voorbeeld>')
  ];
  const route = '#zoeken?sort=az';
  const cards = load(items, route).resultsMarkup();
  const sessionStorage = {getItem: key => ({'atlas.resultLayout': 'list', 'atlas.sheetPicks': 'item=call'})[key]};
  const list = load(items, route, {sessionStorage}).resultsMarkup();
  const ids = html => [...html.matchAll(/<article[^>]* data-record-id="([^"]+)"/g)].map(match => match[1]);
  assert.deepEqual(ids(list), ids(cards));
  assert.match(cards, /value="cards" checked/);
  assert.match(list, /value="list" checked/);
  assert.match(list, /<h2><a href="#item\/guide">Een &lt;voorbeeld&gt;<\/a>/);
  assert.match(list, /Onderzoek &amp; Onderwijs · HBO, WO/);
  const recent = load(items, '#zoeken?sort=added', {sessionStorage}).resultsMarkup();
  assert.match(recent, /Toegevoegd 31 dec 2099/);
  assert.match(list, /Aanvraag gesloten[\s\S]*?Aanvraagdeadline <time datetime="2026-09-15">/);
  assert.match(list, /data-sheet-pick="call" aria-label="Vergelijken: Ronde &amp; voorwaarden" checked/);
  assert.doesNotMatch(list, /class="offer-facts"|class="description"/);
});

test('materials show format, access and the time of the linked resource on cards and compact results', () => {
  const item = {...record('lesson'), offerCategory:'materials', subtype:'Werkblad & <antwoorden>',
    accessType:'public', costType:'free', sourceMinutes:15, providerName:'Maker & team'};
  const api = load([item]);
  const list = value => load([value], '#zoeken?sort=az', {
    sessionStorage:{getItem:key => key === 'atlas.resultLayout' ? 'list' : null}
  }).resultsMarkup();
  const heading = value => api.simpleCard(value).split('<h2>')[0];
  const lesson = {...item, sourceMinutes:undefined, lessonStart:{
    sourceUrl:item.sourceUrls[0].url, sourceMinutes:70, sectors:['HBO']
  }};
  const pack = {...lesson, sourceUrls:[{url:'https://example.org/package', sourceType:'official'}, ...item.sourceUrls]};
  assert.match(api.simpleCard(item), /class="material-maker"><dt>Aanbieder<\/dt><dd>Maker &amp; team/);
  for (const show of [heading, list]) {
    assert.match(show(item), /15 min volgens de maker · Gratis materiaal/);
    assert.match(show(item), /Werkblad &amp; &lt;antwoorden&gt;/);
    assert.match(show(lesson), /70 min volgens de maker/);
    assert.doesNotMatch(show(pack), /70 min/);
    assert.doesNotMatch(show({...item,sourceMinutes:0}), /min volgens/);
    assert.doesNotMatch(show({...item,sourceMinutes:undefined,availabilityText:'Het inleiden kost 5 minuten.'}), /5 min/);
    assert.doesNotMatch(show({...item,offerCategory:'knowledge'}), /min volgens|Gratis materiaal/);
    for (const accessType of ['registration_required','registration','restricted','unknown']) {
      assert.doesNotMatch(show({...item,accessType}), /Gratis materiaal/);
    }
    assert.doesNotMatch(show({...item,costType:'unknown'}), /Gratis materiaal/);
    assert.doesNotMatch(show({...item,status:'pilot'}), /min volgens|Gratis materiaal/);
  }
  assert.match(list({...item,accessType:'registration'}), /Gratis · Registratie nodig/);
  assert.match(list({...item,costType:'paid',accessType:'paid'}), /Betaald/);
  assert.match(heading({...item,subtype:null}), /Les- en werkmaterialen/);
});

test('the description precedes offer facts, actions and the comparison control', () => {
  const item = {...record('workshop', '2026-10-05'), recordType:'training', legacyType:'Training',
    description:'Beschrijving met <persoonlijke> keuze.', language:['nl'], costType:'free', sectors:['HBO','WO'],
    applicationDeadline:'2026-11-20', startDate:'2026-12-01', endDate:'2026-12-03', commercialStatus:'commercial',
    commercialEvidence:{url:'https://example.org/workshop', note:'De aanbieder bevestigt de voorwaarden.', checkedOn:'2026-10-05'}};
  const api = load([item], '#zoeken?sort=published');
  const html = api.simpleCard(item, true);
  const facts = html.match(/<dl class="offer-facts">([\s\S]*?)<\/dl>/)[1];
  const factGroup = /<div><dt>([^<]+)<\/dt><dd>[\s\S]*?<\/dd><\/div>/g;
  const labels = [...facts.matchAll(factGroup)].map(match => match[1]);
  assert.equal(facts.replace(factGroup, '').trim(), '');
  assert.deepEqual(labels, ['Verschenen op','Aanbieder','Status','Aanmelddeadline','Periode','Commercieel karakter','Kosten','Toegang','Taal','Voor wie','Sectoren']);
  assert.match(facts, /commercial-label is-commercial/);
  assert.match(facts, /<div class="sector-chips"><span>HBO<\/span><span>WO<\/span><\/div>/);
  const sections = ['class="type-label"','<h2>','<p class="description">Beschrijving met &lt;persoonlijke&gt; keuze.</p>','<dl','</dl>',
    'class="card-actions','>Bekijk details</a>','>Delen via e-mail</a>','data-sheet-pick='];
  const order = sections.map(section => html.indexOf(section));
  assert.ok(order.every((position,index) => position >= 0 && (!index || position > order[index-1])));
  assert.doesNotMatch(api.simpleCard(item), /data-sheet-pick=|<dt>Verschenen op<\/dt>/);
});

test('a clipped label or value gains one keyboard control and releases it when both fit', () => {
  let button, focusedTitle = false;
  const document = {
    querySelector: selector => selector === 'main' ? {} : null,
    createElement: tag => {
      assert.equal(tag, 'button');
      return {setAttribute(name, value) { this[name] = value; }, remove() { button = null; }};
    }
  };
  const {syncFactDisclosure} = load([], '#zoeken', {document});
  const label = {textContent:'Commercieel karakter', clientWidth:120, scrollWidth:120};
  const value = {clientWidth:120, scrollWidth:120, querySelector:() => button, append:control => { button = control; }};
  const group = {children:[label, value], closest:() => ({querySelector:() => ({focus:() => { focusedTitle = true; }})})};
  syncFactDisclosure(group);
  assert.equal(button, undefined);
  label.scrollWidth = 140;
  syncFactDisclosure(group);
  const first = button;
  assert.equal(first.type, 'button');
  assert.equal(first['aria-label'], 'Lees het volledige kenmerk: Commercieel karakter');
  assert.equal(first['aria-haspopup'], 'dialog');
  label.scrollWidth = 120;
  value.scrollWidth = 240;
  syncFactDisclosure(group);
  assert.equal(button, first);
  value.clientWidth = 240;
  document.activeElement = button;
  syncFactDisclosure(group);
  assert.equal(button, null);
  assert.equal(focusedTitle, true);
});

test('funding cards preserve the documented amount and only show a valid checked opening date', () => {
  const api = load();
  const amount = 'Maximaal € 30.000 per aanvraag; totaal voor de ronde € 500.000.';
  const call = {...record('funding'), recordType:'funding_call', status:'planned', applicationOpenDate:'2027-01-05',
    applicationDeadline:'2027-03-30', fundingAmount:amount, applicantTypes:['Hogescholen']};
  const facts = api.simpleCard(call).match(/<dl class="offer-facts">([\s\S]*?)<\/dl>/)[1];
  assert.ok(facts.includes('<dt>Bedrag</dt><dd>' + amount + '</dd>'));
  assert.match(facts, /<dt>Aanvragen vanaf<\/dt><dd><time datetime="2027-01-05">/);
  assert.match(facts, /<dt>Aanvraagdeadline<\/dt><dd><time datetime="2027-03-30">/);
  assert.match(facts, /<dt>Aanvragers<\/dt><dd>Hogescholen<\/dd>/);
  assert.match(facts, /class="funding-key-fact"><dt>Aanvragers/);
  assert.match(facts, /class="funding-key-fact"><dt>Aanvraagdeadline/);
  assert.doesNotMatch(facts, /<dt>Kosten<\/dt>/);
  for (const fundingAmount of [null, '  Nog niet ingevuld ', 'Varieert']) {
    assert.doesNotMatch(api.simpleCard({...call, fundingAmount, applicationOpenDate:'2027-02-30'}), /<dt>(Bedrag|Aanvragen vanaf)<\/dt>/);
  }
  assert.doesNotMatch(api.simpleCard({...call, verificationStatus:'needs_review'}), /<dt>(Bedrag|Aanvragen vanaf)<\/dt>/);
});

test('cards group details and email beside an optional primary source, before the comparison choice', () => {
  const item = {...record('call'), recordType:'funding_call'};
  const api = load([item]);
  for (const sourceUrls of [item.sourceUrls, []]) {
    const card = api.simpleCard({...item, sourceUrls}, true);
    const mainActions = card.match(/<div class="offer-main-actions">([\s\S]*?)<\/div>\s*<\/div>\s*<label class="sheet-pick">/)[1];
    const secondary = mainActions.split('<div class="offer-secondary-actions">');
    assert.equal(secondary.length, 2);
    if (sourceUrls.length) assert.match(secondary[0], /class="card-cta primary"[^>]*>Officiële oproep en voorwaarden/);
    else assert.equal(secondary[0].trim(), '');
    const labels = [...secondary[1].matchAll(/<a [^>]*>([^<]+)<\/a>/g)].map(match => match[1]);
    assert.deepEqual(labels, ['Bekijk details','Delen via e-mail']);
    assert.ok(card.indexOf('<p class="description">') < card.indexOf(mainActions));
  }
  const book = {...record('boek'),recordType:'book',bookCategory:'reading',language:['nl']};
  const bookPage = load([book]).booksMarkup().match(/<article class="result-card book-card"[\s\S]*?<\/article>/)[0];
  assert.match(bookPage, /class="card-cta primary"[^>]*>Bekijk details/);
  assert.match(bookPage, /Uitgevers- of auteursbron/);
  assert.doesNotMatch(bookPage, /offer-secondary-actions|share-email/);
});

test('a zoned call deadline closes exactly at the published instant and appears in Dutch local time', () => {
  const api = load();
  const call = {...record('timed-call'), recordType:'funding_call', legacyType:'Call', status:'open_call',
    applicationDeadline:'2026-12-01', applicationDeadlineAt:'2026-12-01T14:00:00+01:00', applicantTypes:['Bekostigde hogescholen']};
  const cutoff = Date.parse('2026-12-01T13:00:00Z');
  assert.equal(api.effectiveStatus(call, '2026-12-01', cutoff - 1), 'open_call');
  assert.equal(api.effectiveStatus(call, '2026-12-01', cutoff), 'closed_call');
  for (const status of ['planned', 'in_development']) {
    const announced = {...call, status};
    assert.equal(api.effectiveStatus(announced, '2026-12-01', cutoff - 1), status);
    assert.equal(api.effectiveStatus(announced, '2026-12-01', cutoff), 'closed_call');
    assert.equal(api.effectiveStatus({...announced, applicationDeadlineAt:null}, '2026-12-02', cutoff), 'closed_call');
    assert.equal(api.effectiveStatus({...announced, applicationDeadlineAt:null, applicationDeadline:null}, '2026-12-02', cutoff), status);
  }
  assert.equal(api.effectiveStatus({...call, applicationDeadlineAt:'2026-12-01T14:00'}, '2026-12-01', cutoff), 'open_call');
  assert.equal(api.effectiveStatus({...call, applicationDeadlineAt:null}, '2026-12-02', cutoff), 'closed_call');
  assert.equal(api.effectiveStatus({...call, applicationOpenDate:'2026-12-01'}, '2026-11-30', cutoff - 86400000), 'planned');
  const html = api.simpleCard(call);
  assert.match(html, /<time datetime="2026-12-01T14:00:00\+01:00">[^<]+14:00<\/time> \(Nederlandse tijd\)/);
  assert.match(html, /Aanvragers<\/dt><dd>Bekostigde hogescholen/);
  assert.match(html, /Officiële oproep en voorwaarden/);
  assert.doesNotMatch(html, /<dt>Kosten<\/dt>/);
  const sameDay = [
    {...call, id:'date-only', applicationDeadline:'2099-12-01', applicationDeadlineAt:null},
    {...call, id:'later', applicationDeadline:'2099-12-01', applicationDeadlineAt:'2099-12-01T14:00:00+01:00'},
    {...call, id:'earlier', applicationDeadline:'2099-12-01', applicationDeadlineAt:'2099-12-01T15:00:00+03:00'}
  ];
  const funding = load(sameDay, '#zoeken?type=Subsidie+of+call');
  assert.deepEqual(Array.from(funding.sortRecords(sameDay), record => record.id), ['earlier', 'later', 'date-only']);
});

test('returning to an open detail after its published cutoff refreshes the status', () => {
  const call = {...record('cutoff'), recordType:'funding_call', legacyType:'Call', status:'open_call',
    applicationDeadline:'2026-12-01', applicationDeadlineAt:'2026-12-01T14:00:00+01:00'};
  let now = Date.parse(call.applicationDeadlineAt) - 1;
  let onVisibility;
  const main = {querySelector: () => null};
  const document = {hidden:false, addEventListener(name, handler) { if (name === 'visibilitychange') onVisibility = handler; },
    querySelector: selector => selector === 'main' ? main : selector === '.catalog-grid' ? null : {},
    querySelectorAll: () => []};
  const window = {document, setTimeout() {}, clearTimeout() {}, addEventListener() {},
    ATLAS_RECORDS:{records:[call],metadata:{}}};
  const api = load([call], '#item/cutoff', {window, document, Date:class extends Date { static now() { return now; } }});
  api.renderDetail('cutoff');
  assert.match(main.innerHTML, /Open voor aanvragen/);
  document.hidden = true;
  onVisibility();
  now++;
  document.hidden = false;
  onVisibility();
  assert.match(main.innerHTML, /Aanvraag gesloten/);
  assert.doesNotMatch(main.innerHTML, /Open voor aanvragen/);
});

test('funding entry shows open and announced rounds, with matching status links and sector-preserving return', () => {
  const grant = {...record('open'), recordType:'funding_call', legacyType:'Call', status:'open_call',
    availabilityText:'Doorlopend tot het subsidieplafond is bereikt', sectors:['HBO']};
  const data = [grant, {...grant, id:'planned', status:'planned'}, {...grant, id:'developing', status:'in_development'}, {...grant, id:'closed', status:'closed_call'},
    {...grant, id:'portal', recordType:'subsidy', legacyType:'Subsidie', status:'available', availabilityText:'Doorlopend / per call'},
    {...grant, id:'other', sectors:['WO']}];
  const home = load(data, '#zoeken?sector=HBO').resultsMarkup();
  const entry = home.match(/<a class="practice-link" href="([^"]+)"><strong>Subsidies en calls<\/strong>[\s\S]*?<small>1 open · 2 aangekondigd/)[1].replaceAll('&amp;', '&');
  const api = load(data, entry);
  const html = api.resultsMarkup();
  assert.equal(api.getState().status, 'Open voor aanvragen,Gepland,In ontwikkeling');
  assert.match(html, /Doorlopend tot het subsidieplafond is bereikt/);
  assert.match(html, /data-record-id="open"/);
  assert.match(html, /data-record-id="planned"/);
  assert.match(html, /data-record-id="developing"/);
  assert.doesNotMatch(html, /data-record-id="(?:closed|other|portal)"/);
  assert.match(html, /href="#zoeken\?sector=HBO">← Andere taak/);
  const nav = html.match(/<nav aria-label="Aanvraagstatus">([\s\S]+?)<\/nav>/)[1];
  assert.match(nav, /aria-current="page">Open en aangekondigd \(3\)/);
  assert.equal((nav.match(/aria-current="page"/g) || []).length, 1);
  for (const [href, label] of [...nav.matchAll(/<a href="([^"]+)"[^>]*>([^<]+)<\/a>/g)].map(match => match.slice(1))) {
    const target = load(data, href.replaceAll('&amp;', '&'));
    assert.equal(target.getState().sector, 'HBO');
    assert.equal(target.recordsForCriteria(target.getState()).length, Number(label.match(/\((\d+)\)/)[1]));
    if (label === 'Open (1)') assert.equal(target.getState().status, 'Open voor aanvragen');
    if (label === 'Aangekondigd (2)') assert.equal(target.getState().status, 'Gepland,In ontwikkeling');
    assert.ok(target.resultsMarkup().includes('>Open en aangekondigd (3)</a>'));
  }
  assert.match(nav, /Regelingen en overige oproepen \(1\)/);
  const legacy = load(data, '#zoeken?sector=HBO&type=Subsidie+of+call&status=Gepland').resultsMarkup()
    .match(/<nav aria-label="Aanvraagstatus">([\s\S]+?)<\/nav>/)[1];
  assert.match(legacy, /aria-current="page">Aangekondigd \(2\)/);
  assert.equal((legacy.match(/aria-current="page"/g) || []).length, 1);
  const all = load(data, entry.replace(/&status=[^&]+/, '')).resultsMarkup();
  const sorted = [...all.matchAll(/data-record-id="([^"]+)"/g)].map(match => match[1]);
  assert.equal(sorted[0], 'open');
  assert.deepEqual(sorted.slice(1,3).sort(), ['developing', 'planned']);
  assert.deepEqual(sorted.slice(3), ['portal', 'closed']);
  assert.match(api.simpleCard(data.find(item => item.id === 'portal')), /Regeling of informatiebron/);
  const empty = load(data, entry.replace('sector=HBO', 'sector=PO')).resultsMarkup();
  assert.match(empty, /Geen subsidies of calls bij deze selectie/);
  assert.match(load(data, '#zoeken?sector=PO').resultsMarkup(), /0 open · 0 aangekondigd/);
  assert.match(empty, /href="#zoeken\?[^"]*sector=PO[^"]*">Bekijk alle aanvraagstatussen/);
  assert.match(api.simpleCard({...grant, availabilityText:''}), /Geen uiterste datum bevestigd/);
});

test('a subsidy query offers current calls in the selected sector and respects explicit status and type', () => {
  const grant = {...record('enige-ronde', null, 'Een ronde'), recordType:'funding_call', legacyType:'Call', status:'open_call'};
  const data = [grant, {...grant, id:'afgelopen', fundingDeadline:'2000-01-01'}, {...grant, id:'elders', sectors:['PO']}];
  const api = load(data, '#zoeken?sector=HBO');
  const shortcut = api.suggestionData('subsidie').flatMap(section => section.items).find(item => item.label === 'Bekijk open rondes');
  assert.equal(shortcut.count, 1);
  const target = Object.fromEntries(new URLSearchParams(shortcut.href.split('?')[1]));
  assert.equal(target.sector, 'HBO');
  assert.equal(target.status, 'Open voor aanvragen');
  assert.deepEqual(Array.from(api.recordsForCriteria(target), r => r.id), ['enige-ronde']);
  for (const hash of ['#zoeken?type=Training', '#zoeken?status=Gesloten', '#zoeken?sector=VO']) {
    assert.ok(!load(data, hash).suggestionData('subsidie').flatMap(section => section.items).some(item => item.label === 'Bekijk open rondes'));
  }
});

test('funding tile and status links update when an open call closes while an announced round remains', () => {
  let now = Date.parse('2026-11-23T12:59:59.999Z');
  const clock = {Date:class extends Date { static now() { return now; } }};
  const grant = {...record('cutoff'), recordType:'funding_call', legacyType:'Call', status:'open_call'};
  const data = [{...grant, applicationDeadlineAt:'2026-11-23T14:00:00+01:00'}, {...grant, id:'future', applicationOpenDate:'2026-11-25'}];
  const home = load(data, '#home', clock);
  assert.match(home.resultsMarkup(), /1 open · 1 aangekondigd/);
  now++;
  const tile = home.resultsMarkup().match(/<a class="practice-link" href="([^"]+)"><strong>Subsidies en calls<\/strong>[\s\S]*?<small>0 open · 1 aangekondigd/);
  const landing = load(data, tile[1].replaceAll('&amp;', '&'), clock).resultsMarkup();
  assert.doesNotMatch(landing, /data-record-id="cutoff"/);
  assert.match(landing, /data-record-id="future"/);
  assert.match(landing, /aria-current="page">Open en aangekondigd \(1\)/);
  assert.match(landing, /<span>Open \(0\)<\/span>/);
  assert.match(load(data, '#zoeken?type=Subsidie+of+call&status=Open+voor+aanvragen', clock).resultsMarkup(), /Geen open oproepen bij deze selectie/);
  const announced = landing.match(/<a href="([^"]+)">Aangekondigd \(1\)<\/a>/)[1];
  assert.equal(load(data, announced.replaceAll('&amp;', '&'), clock).getState().status, 'Gepland,In ontwikkeling');
});

test('funding details show the documented scope of an amount, application conditions and official source before generic facts', () => {
  const call = {...record('call'), recordType:'funding_call', legacyType:'Call', status:'open_call',
    applicantTypes:['Consortia'], eligibility:'Minstens drie rechtspersonen uit drie landen.',
    availabilityText:'Het projectopzetformulier is beschikbaar.',
    sourceUrls:[{url:'https://example.org/call', sourceType:'official'}, {url:'https://example.org/ronde.pdf', sourceType:'official', label:'Voorwaarden van deze ronde'}],
    fundingAmount:'Per aanvraag maximaal € 50.000; rondebudget € 500.000, te verifiëren.'};
  function detail(item) {
    const main = {};
    const document = {querySelector: selector => selector === 'main' ? main : {}, querySelectorAll: () => []};
    load([item], '#item/call', {document}).renderDetail('call');
    return main.innerHTML;
  }
  const html = detail(call);
  assert.match(html, /Aanvraag en voorwaarden[\s\S]+Consortia[\s\S]+drie rechtspersonen uit drie landen/);
  assert.equal(html.split(call.eligibility).length, 2);
  assert.match(html, /<dt>Bedrag<\/dt><dd>Per aanvraag maximaal € 50.000; rondebudget € 500.000, te verifiëren\.<\/dd>/);
  assert.match(html, /Officiële bronnen[\s\S]*https:\/\/example.org\/call[\s\S]*<dt>Kosten/);
  assert.match(html, /Praktisch en beschikbaarheid<\/h3><p>Het projectopzetformulier is beschikbaar\.<\/p>\s+<h3>Officiële bronnen/);
  assert.equal(html.split(call.availabilityText).length, 2);
  assert.doesNotMatch(detail({...call, availabilityText:'Doorlopend aanvragen'}), /Praktisch en beschikbaarheid/);
  assert.doesNotMatch(detail({...call, availabilityText:null}), /Praktisch en beschikbaarheid/);
  assert.match(html, /href="https:\/\/example.org\/ronde\.pdf"[^>]+>Voorwaarden van deze ronde/);
  assert.doesNotMatch(detail({...call, fundingAmount:null, totalBudget:500000}), /<dt>Bedrag|500000/);
});

test('expired availability is consistent across cards and availability filters', () => {
  const data = [
    {...record('old-training'), recordType:'training', legacyType:'Training', endDate:'2000-01-01'},
    {...record('old-call'), recordType:'funding_call', legacyType:'Call', status:'open_call', fundingDeadline:'2000-01-01'},
    record('current-guide')
  ];
  const api = load(data);
  assert.deepEqual(Array.from(api.recordsForCriteria({status:'Direct beschikbaar'}), item=>item.id), ['current-guide']);
  assert.equal(api.recordsForCriteria({status:'Open voor aanvragen'}).length, 0);
  assert.deepEqual(Array.from(api.recordsForCriteria({status:'Aanvraag gesloten'}), item=>item.id), ['old-call']);
  for (const item of data.slice(0,2)) {
    assert.equal(api.trustTone(item), 'is-neutral');
    assert.ok(!api.simpleCard(item).includes('is-confirmed'));
    assert.ok(!api.teaserCard(item).includes('Direct beschikbaar'));
  }
});

test('provider filters preserve whole comma-containing names and legacy shared URLs', () => {
  const data = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/records.json'), 'utf8'));
  const all = load(data);
  const publicRecords = all.recordsForCriteria({});
  const providers = [...new Set(publicRecords.map(item=>item.providerName).filter(name=>name.includes(',')))];
  assert.ok(providers.length >= 3);
  for (const name of providers) {
    const expected = publicRecords.filter(item=>item.providerName === name).map(item=>item.id).sort();
    const api = load(data, '#zoeken?organization=' + encodeURIComponent(name));
    assert.deepEqual(Array.from(api.recordsForCriteria(api.getState()), item=>item.id).sort(), expected, name);
    assert.equal(api.facetSelectionLabel('organization'), name);
    assert.equal(api.filterValues('organization', api.getState().organization).length, 1);
  }
  const multi = [providers[0], 'Npuls', providers[1]];
  const encoded = all.serializeFilterValues('organization', multi);
  all.setState({organization:encoded, sector:'HBO', sort:'published'});
  const restored = load(data, all.stateHref());
  assert.deepEqual(Array.from(restored.filterValues('organization', restored.getState().organization)), multi);
  assert.equal(restored.getState().sector, 'HBO');
  assert.equal(restored.getState().sort, 'published');
  const legacy = load(data, '#zoeken?organization=Kennisnet%2CNpuls');
  assert.deepEqual(Array.from(legacy.filterValues('organization', legacy.getState().organization)), ['Kennisnet','Npuls']);
  const longest = 'MBO Digitaal, mbo-instellingen, SURF en Npuls';
  assert.deepEqual(Array.from(all.filterValues('organization', longest + ',Kennisnet')), [longest, 'Kennisnet']);
  assert.deepEqual(Array.from(all.filterValues('organization', all.serializeFilterValues('organization', [longest,'Kennisnet']))), [longest,'Kennisnet']);
});

test('access facets distinguish confirmed conditions and keep unknown access unknown', () => {
  const options = {public:'Publiek toegankelijk', registration_required:'Registratie nodig',
    paid:'Betaalde toegang', restricted:'Beperkte toegang', unknown:'Toegang niet vastgesteld'};
  const data = Object.keys(options).map(accessType=>({...record(accessType), accessType, costType:'free'}));
  const api = load(data);
  for (const [key,label] of Object.entries(options)) {
    assert.equal(api.accessLabel(data.find(item=>item.id===key)), label);
    assert.deepEqual(Array.from(api.recordsForCriteria({access:label}), item=>item.id), [key]);
    assert.ok(api.facet('access', 'Toegang', api.accessOptions).includes(label));
  }
  assert.deepEqual(Array.from(api.recordsForCriteria({access:'Toegang nog niet bevestigd'}), item=>item.id), ['unknown']);
  assert.equal(api.costLabel(data.find(item=>item.id==='paid')), 'Gratis', 'Access and price remain separate');
});

test('explicit theme aliases match existing entrances while distinct topics remain selectable', () => {
  const data = [
    {...record('law'), themes:['AI Act','AI Act en wetgeving','Governance']},
    {...record('implementation'), themes:['Implementatie','Curriculum','AI-infrastructuur','ethiek']},
    {...record('specific'), themes:['mediawijsheid','digitale geletterdheid','Mensenrechten','Open leermateriaal']}
  ];
  const api = load(data);
  assert.deepEqual(Array.from(api.recordThemes(data[0])), ['AI Act en wetgeving','Beleid en governance']);
  assert.deepEqual(Array.from(api.recordThemes(data[1])), ['Implementatie en adoptie','Curriculumontwikkeling','Data en infrastructuur','Publieke waarden en ethiek']);
  assert.deepEqual(Array.from(api.recordsForCriteria(api.criteriaForQuery('AI Act')), item=>item.id), ['law']);
  assert.deepEqual(Array.from(api.recordsForCriteria({theme:'AI Act'}), item=>item.id), ['law']);
  assert.deepEqual(Array.from(api.recordThemes(data[2])), data[2].themes);
  for (const topic of data[2].themes) {
    assert.ok(api.themeOptions().includes(topic));
    assert.ok(api.facet('theme', 'Onderwerp', api.themeOptions()).includes(topic));
  }
  const current = load(JSON.parse(fs.readFileSync(path.join(__dirname, '../data/records.json'), 'utf8')));
  const laws = current.recordsForCriteria({theme:'AI Act en wetgeving'}).map(item=>item.id);
  for (const id of ['digitale-overheid-ai-verordening-tijdlijn-2026','algoritmekader-iama-2026']) assert.ok(laws.includes(id), id);
});

test('VSO is absent from sector filters and visible sector labels', () => {
  const item = {...record('vso-offer'), sectors:['PO','VO','VSO']};
  const api = load([item]);
  assert.ok(!api.homeFilterPanel([]).includes('name="sector" value="VSO"'));
  assert.ok(!api.simpleCard(item).includes('<span>VSO</span>'));
  assert.ok(!api.offerFacts(item).includes('VSO'));
});
test('offer cards show all public sectors and expose paid or restricted access before the source', () => {
  const item = {
    ...record('leskaart'),
    offerCategory: 'materials',
    sectors: ['PO', 'VO', 'MBO', 'HBO', 'WO'],
    sourceUrls: [
      {url: 'https://example.org/secondary', sourceType: 'secondary'},
      {url: 'https://example.org/leskaart', sourceType: 'official'}
    ]
  };
  const html = load([item]).simpleCard(item);
  for (const sector of item.sectors) assert.ok(html.includes(`<span>${sector}</span>`), sector);
  const officialAction = html.match(/<a [^>]*href="https:\/\/example\.org\/leskaart"[^>]*>Bekijk materiaal&nbsp;↗<\/a>/);
  assert.ok(officialAction);
  assert.ok(html.includes('<dt>Toegang</dt>'));
  const paid = load([item]).simpleCard({...item, accessType:'paid', costType:'paid'});
  assert.ok(paid.indexOf('<dt>Toegang</dt>') < paid.indexOf('class="card-cta primary"'));
  assert.ok(officialAction.index < html.indexOf('>Bekijk details</a>'));
  assert.ok(html.includes('>Delen via e-mail</a>'));
  assert.ok(!html.includes('https://example.org/secondary'));
});
test('home and search filters lead with sector, then offer type, before other refinements', () => {
  const data = [{ ...record('training'), recordType: 'training', legacyType: 'Training' }];
  const api = load(data);
  const assertGroupOrder = (markup, labels) => {
    const positions = labels.map(label => markup.indexOf(label));
    assert.ok(positions.every(position => position >= 0), `Expected all filter groups: ${labels.join(', ')}`);
    assert.deepEqual(positions, [...positions].sort((left, right) => left - right));
  };

  const home = api.homeFilterPanel([]);
  assertGroupOrder(home, ['Voor welke sector?', 'Vakgebied', 'Wat zoekt u?', 'Waar zoekt u hulp bij?', 'Waar is het aanbod beschikbaar?', 'Voor wie?', 'Beschikbaarheid']);

  const search = api.catalogFilterPanel(['Training'], ['Docenten'], ['Voorbeeld']);
  assertGroupOrder(search, ['Voor welke sector?', 'Vakgebied', 'Wat zoekt u?', 'Onderwerp', 'Regio', 'Doelgroep', 'Beschikbaarheid', 'Aanbieder', 'Meer filters']);
});

test('subjects use explicit public metadata, allow multiple choices and combine with sector and offer type', () => {
  const data = [
    { ...record('math'), subjects: ['Wiskunde', 'Econometrie'], sectors: ['VO'], offerCategory: 'materials' },
    { ...record('biology'), subjects: ['Biologie'], sectors: ['VO'], offerCategory: 'materials' },
    { ...record('higher'), subjects: ['Wiskunde'], sectors: ['HBO'], offerCategory: 'materials' },
    { ...record('reference'), subjects: ['Biologie'], sectors: ['VO'], offerCategory: 'knowledge' },
    { ...record('legacy'), keywords: ['Biologie'], sectors: ['VO'], offerCategory: 'materials' }
  ];
  const api = load(data);
  const ids = criteria => Array.from(api.recordsForCriteria(criteria), item => item.id);
  assert.equal(api.facetSelectionLabel('vak'), 'Alle vakgebieden');
  assert.deepEqual(ids({}), data.map(item => item.id));
  assert.deepEqual(ids({vak: 'Biologie'}), ['biology', 'reference']);
  assert.deepEqual(ids({vak: 'Wiskunde,Biologie', sector: 'VO', type: 'materials'}), ['math', 'biology']);
  assert.deepEqual(ids({vak: 'Econometrie', sector: 'HBO'}), []);
  assert.deepEqual(ids({q: 'Econometrie'}), ['math']);
  assert.ok(ids({q: 'Biologie'}).includes('legacy'));

  const selected = load(data, '#zoeken?vak=Biologie%2CEconometrie&sector=VO&type=materials&sort=az');
  const panel = selected.catalogFilterPanel(['materials', 'knowledge'], ['Docenten'], ['Voorbeeld']);
  const block = panel.match(/<form class="subject-filter">[\s\S]+?<\/form>/)[0];
  assert.match(block, /value="Biologie, Econometrie"/);
  assert.doesNotMatch(block, /checkbox|<select|page-step/);
  assert.match(block, /name="vak" type="text"[^>]+list="subject-search-options"/);
  assert.match(block, /aria-describedby="subject-search-hint"/);
  assert.match(block, /id="subject-search-hint">[^<]+vaklabel[^<]+tekst/);
  const list = block.match(/<datalist id="subject-search-options">(.+?)<\/datalist>/)[1];
  const sheetSubjects = Object.values(require('../data/worksheets.json')).flatMap(sheet => sheet.subjects);
  const expectedSubjects = [...new Set(['Biologie', 'Econometrie', 'Wiskunde', ...sheetSubjects])].sort((a, b) => a.localeCompare(b, 'nl'));
  assert.deepEqual([...list.matchAll(/<option value="([^"]+)">/g)].map(match => match[1]), expectedSubjects);
  const results = selected.resultsMarkup();
  assert.match(results, /data-remove="vak\|Econometrie"/);
  assert.match(results, /data-record-id="biology"[\s\S]*data-record-id="math"/);
  const shared = new URLSearchParams(selected.stateHref().split('?')[1]);
  assert.equal(shared.get('vak'), 'Biologie,Econometrie');
  assert.equal(shared.get('sector'), 'VO');
  const sheet = load(data, '#overlegblad?' + shared).meetingSheetMarkup();
  assert.match(sheet, /<dt>Vakgebied<\/dt><dd>Biologie of Econometrie<\/dd>/);
  assert.equal((sheet.match(/class="sheet-entry"/g) || []).length, 2);
  assert.match(load(data, '#zoeken?vak=Biologie&sector=HBO').resultsMarkup(), /Geen exacte match/);
});

test('free subject text matches record content and lesson tasks; facet counts stay consistent', () => {
  const data = [
    {...record('text', null, 'Media en mens'), keywords:['visuele cultuur'], sectors:['VO']},
    {...record('lesson'), lessonStart:{task:'Onderzoek cultuur met visuele patronen'}, sectors:['HBO']},
    {...record('provider'), providerName:'Visuele cultuur academie', sectors:['VO']}
  ];
  const api = load(data, '#zoeken?vak=VISUELE%20cultuur');
  assert.deepEqual(Array.from(api.recordsForCriteria(api.getState()), r=>r.id), ['text','lesson']);
  assert.deepEqual(Array.from(api.recordsForCriteria({vak:'  visuele   CULTUUR  ',sector:'VO'}), r=>r.id), ['text']);
  assert.equal(api.recordsForCriteria({vak:'blubberologie'}).length,0);
  const panel=api.catalogFilterPanel([],[],[]);
  assert.match(panel, /data-facet="sector" value="VO"[^>]*><span>VO[^<]*<\/span><small>1<\/small>/);
  assert.match(panel, /<label for="subject-search">Vakgebied<\/label>/);
  assert.match(panel, /<button[^>]+type="submit">Toepassen<\/button>/);
  assert.deepEqual(Array.from(api.filterValues('vak','mens, natuur & techniek')),['mens, natuur & techniek']);
});

test('provider search retains its threshold and remains scoped to providers', () => {
  const api = load();
  function list(key, length) {
    const options = Array.from({length}, (_, index) => String(index + 1));
    return api.facet(key, key, options, new Map(options.map(value => [value, 1])));
  }
  assert.doesNotMatch(list('organization', 12), /class="facet-search"/);
  assert.match(list('organization', 13), /aria-label="Zoek binnen aanbieders"/);
  assert.doesNotMatch(list('sector', 13), /class="facet-search"/);
});

test('provider facets show matching choices and keep a zero-count selection removable', () => {
  const options = Array.from({length: 17}, (_, index) => 'Aanbieder ' + index);
  const counts = new Map(options.map((value, index) => [value, index < 9 ? 0 : 1]));
  const api = load([], '#zoeken?organization=Aanbieder+1');
  const markup = api.facet('organization', 'Aanbieder', options, counts);
  assert.match(markup, /data-facet-option="Aanbieder 0" hidden><input[^>]* disabled>/);
  assert.match(markup, /data-facet-option="Aanbieder 1" ><input[^>]*checked[^>]*>/);
  assert.match(markup, /data-facet-option="Aanbieder 9" ><input[^>]+><span>Aanbieder 9<\/span><small>1<\/small>/);
  assert.doesNotMatch(markup, /class="facet-more"[^>]*hidden/);
  const eightMatches = load().facet('organization', 'Aanbieder', options, counts);
  assert.match(eightMatches, /class="facet-more"[^>]*hidden/);
});

test('the minutes exercise counts in search, filters, and recovery while catalogue totals stay separate', () => {
  const base = '#zoeken?q=notulen&sector=MBO&audience=Ondersteunend+personeel';
  const api = load([], base);
  const results = api.resultsMarkup();
  assert.match(results, />1 oefening voor ‘notulen’<\/h2>/);
  for (const phrase of ['Controleer een AI-conceptverslag', 'conceptnotulen', 'vergadernotities', 'AI-notulen', 'actielijst controleren']) {
    assert.ok(api.suggestionData(phrase).flatMap(group => group.items).some(item => item.href === '#notulen-controleren'), phrase);
  }
  assert.match(results, /data-atlas-search-hits/);
  assert.doesNotMatch(results, /data-atlas-empty-search|class="empty"/);
  assert.match(api.catalogFilterPanel([], [], []), /class="apply btn">Toon 1 oefening</);
  assert.match(api.catalogFilterPanel([], [], []), /data-facet-option="nl"[^>]*><input[^>]+><span>Nederlands<\/span><small>1 oefening<\/small>/);
  const mixed = load([{...record('notulen'), audiences:['Ondersteunend personeel'], sectors:['MBO']}], base);
  assert.match(mixed.resultsMarkup(), /1 resultaat en 1 oefening voor/);
  for (const excluded of ['language=en','type=Training','vak=Biologie','audience=Leerlingen']) {
    const blocked = load([], '#zoeken?q=notulen&' + excluded);
    assert.match(blocked.resultsMarkup(), /data-atlas-empty-search/);
    assert.doesNotMatch(blocked.resultsMarkup(), /data-question-route href="#notulen-controleren"/);
    assert.match(blocked.resultsMarkup(), /Zonder [^<]+ <strong>1 oefening<\/strong>/);
    assert.ok(!blocked.suggestionData('notulen').flatMap(group => group.items).some(item => item.href === '#notulen-controleren'));
  }
});

test('exam boards find the two appeal decisions through their role and specific evidence questions', () => {
  const route = '#vermoeden-ai-gebruik';
  const main = {querySelector:() => null};
  const query = 'Mag de examencommissie een AI-detector als bewijs gebruiken?';
  const prior = '#zoeken?' + new URLSearchParams({q:query,audience:'Examencommissies',sector:'HBO'});
  const api = load([], prior, {document:{querySelector:() => main},sessionStorage:{getItem:() => prior}});
  api.renderExamCases();
  assert.match(main.innerHTML, /uitspraak-cbe-25-223\.pdf#page=3/);
  assert.match(main.innerHTML, /B2025060135-XXX\.pdf#page=6/);
  assert.ok(main.innerHTML.includes('href="' + prior.replaceAll('&','&amp;') + '"'));
  for (const text of [query, 'AI-detectie als bewijs', 'Wat doen we bij een vermoeden van AI-fraude?', 'Vermoeden van ongeoorloofd AI-gebruik']) {
    api.setState(api.criteriaForQuery(text));
    assert.match(api.resultsMarkup(), /1 leeswijzer voor/);
    assert.ok(api.suggestionData(text).flatMap(group => group.items).some(item => item.href === route));
  }
  for (const sector of ['HBO','WO']) assert.ok(load([], '#zoeken?audience=Examencommissies&sector=' + sector).resultsMarkup().includes('href="' + route + '"'));
  const mbo = load([], '#zoeken?' + new URLSearchParams({q:query,audience:'Examencommissies',sector:'MBO'}));
  assert.match(mbo.resultsMarkup(), /href="#mbo-examenmelding"/);
  assert.ok(mbo.suggestionData(query).flatMap(group => group.items).some(item => item.href === '#mbo-examenmelding'));
  assert.ok(!mbo.resultsMarkup().includes('href="' + route + '"'));
  for (const report of ['AI-fraude melden', 'Melding ongeoorloofd AI-gebruik', 'AI-fraude melden bij een beroepsgericht examen', 'Melding van AI-fraude bij een toets']) {
    const search = load([], '#zoeken?' + new URLSearchParams({q:report, audience:'Examencommissies', sector:'MBO'}));
    assert.match(search.resultsMarkup(), /href="#mbo-examenmelding"/, report);
    assert.ok(search.suggestionData(report).flatMap(group => group.items).some(item => item.href === '#mbo-examenmelding'), report);
  }
  for (const other of ['AI-fraude melden bij mijn bank', 'AI-gebruik melden bij mijn examen', 'Hoe vermeld ik mijn AI-gebruik?']) {
    const search = load([], '#zoeken?' + new URLSearchParams({q:other, sector:'MBO'}));
    assert.doesNotMatch(search.resultsMarkup(), /href="#mbo-examenmelding"/, other);
    assert.ok(!search.suggestionData(other).flatMap(group => group.items).some(item => item.href === '#mbo-examenmelding'), other);
  }
  assert.match(load([], '#zoeken?audience=Examencommissies&sector=MBO%2CVO').resultsMarkup(), /href="#mbo-examenmelding"/);
  for (const filter of [{sector:'PO'}, {audience:'Leerlingen'}, {type:'Subsidie'}, {language:'en'}]) {
    const blocked = load([], '#zoeken?' + new URLSearchParams({q:query,...filter}));
    assert.ok(!blocked.resultsMarkup().includes('href="' + route + '"'));
    assert.ok(!blocked.suggestionData(query).flatMap(group => group.items).some(item => item.href === route));
  }
  assert.ok(!api.suggestionData('Mag ik AI gebruiken bij mijn opdracht?').flatMap(group => group.items).some(item => item.href === route));
});

test('a learner can find the assignment guide by asking about permission or disclosure', () => {
  const href = '#ai-bij-mijn-opdracht';
  for (const [query, step] of [
    ['Mag ik AI gebruiken bij mijn opdracht?', ''], ['AI bij mijn opdracht', ''],
    ['Mag ik als leerling ChatGPT gebruiken?', ''], ['Mag ik AI gebruiken voor mijn huiswerk?', ''],
    ['Mag ik mijn verslag door AI laten nakijken?', ''],
    ['Regels AI voor studenten', ''], ['Welke regels gelden voor mij als student in het mbo bij AI?', ''],
    ['Richtlijnen AI voor studenten', ''], ['Mag ik AI gebruiken voor het opstellen van mijn verslag?', ''],
    ['Moet ik ChatGPT vermelden?', '?stap=vermelden'], ['AI-gebruik vermelden', '?stap=vermelden'],
    ['Hoe vermeld ik mijn AI-gebruik?', '?stap=vermelden'], ['Hoe geef ik aan dat ik ChatGPT heb gebruikt?', '?stap=vermelden']
  ]) {
    const api = load([], '#zoeken?audience=Studenten%2CLeerlingen');
    api.setState(api.criteriaForQuery(query));
    const items = api.suggestionData(query).flatMap(group => group.items);
    assert.equal(items[0]?.href, href + step, query);
    const results = api.resultsMarkup();
    assert.ok(results.includes(`data-question-route href="${href + step}">Mag ik AI gebruiken bij mijn opdracht?</a>`), query);
    assert.ok(results.includes(`>1 keuzehulp voor ‘${query}’</h2>`), query);
    assert.match(results, /data-atlas-search-hits/);
    assert.doesNotMatch(results, /data-atlas-empty-search|class="empty"/);
  }
  const api = load([]);
  for (const query of ['AI', 'ChatGPT', 'Bronvermelding', 'AI voor leerlingen', 'AI-tools vergelijken',
    'Mag ik leerlingwerk uploaden naar ChatGPT?', 'AI-afspraken voor studenten opstellen',
    'Mag ik AI gebruiken bij het nakijken van mijn studenten?', 'Mag ik opdrachten van studenten door AI laten nakijken?',
    'AI-subsidies voor studenten']) {
    assert.ok(!api.suggestionData(query).flatMap(group => group.items).some(item => item.href.startsWith(href)), query);
  }
});

test('the assignment guide respects filters and counts separately from catalogue records', () => {
  const query = 'AI-gebruik vermelden';
  const base = '#zoeken?' + new URLSearchParams({q:query});
  const settings = {sector:'MBO', audience:'Studenten', language:'nl', cost:'Gratis', access:'Publiek toegankelijk', status:'Direct beschikbaar', type:'materials'};
  const api = load([], base + '&' + new URLSearchParams(settings));
  api.resultsMarkup();
  const filters = api.catalogFilterPanel(['materials'], ['Studenten','Leerlingen'], []);
  assert.match(filters, /class="apply btn">Toon 1 keuzehulp</);
  assert.match(filters, /data-facet-option="Leerlingen"[^>]*><input[^>]+><span>Leerlingen<\/span><small>1 keuzehulp<\/small>/);
  const mixed = load([record('uitleg', undefined, query)], base);
  assert.match(mixed.resultsMarkup(), /1 resultaat en 1 keuzehulp voor/);
  for (const selection of [{language:'en'}, {audience:'Docenten'}, {sector:'PO'}, {type:'Subsidie of call,Subsidie'},
    {theme:'Subsidies en financiering'}, {cost:'Kosten onbekend'}, {access:'Registratie nodig'}, {status:'Gepland'}, {vak:'Biologie'}]) {
    const blocked = load([], base + '&' + new URLSearchParams(selection));
    const results = blocked.resultsMarkup();
    assert.match(results, /data-atlas-empty-search/);
    assert.doesNotMatch(results, /data-question-route href="#ai-bij-mijn-opdracht/);
    if (selection.type) assert.match(results, /Geen subsidies of calls/);
    else assert.match(results, /Zonder [^<]+ <strong>1 keuzehulp<\/strong>/);
    assert.ok(!blocked.suggestionData(query).flatMap(group => group.items).some(item => item.href.startsWith('#ai-bij-mijn-opdracht')));
  }
});

test('learner rule searches distinguish AI agreements from notebook output rows and teacher assessment guidance', () => {
  const catalogue = require('../data/records.json');
  const notebook = catalogue.find(item => item.id === 'ubc-praxis-double-machine-learning');
  const teacherGuide = catalogue.find(item => item.id === 'ecio-ai-toetsing-praktische-handvatten');
  const classroom = catalogue.find(item => item.id === 'microsoft-generatieve-ai-veilig-verantwoord-klassentoolkit');
  const agreement = {...record('afspraken', undefined, 'AI bij je opdracht'), sectors:['WO'],
    audiences:['Studenten'], description:'Lees de afspraken voor AI-gebruik tijdens je opdracht.'};
  const api = load([notebook, teacherGuide, classroom, agreement]);
  const studentQuery = 'regels AI voor studenten';
  for (const sector of ['', 'WO']) {
    assert.deepEqual(Array.from(api.recordsForCriteria({q:studentQuery, sector}), item => item.id), ['afspraken']);
  }
  assert.deepEqual(Array.from(api.recordsForCriteria({q:'regels AI voor leerlingen'}), item => item.id), [classroom.id]);
  for (const q of ['pensioenregeling', 'econometrie', 'regels voor lasso']) {
    assert.ok(api.recordsForCriteria({q}).some(item => item.id === notebook.id), q);
  }
});

test('a selected learner profile opens the assignment guide directly', () => {
  const route = /class="practice-link" data-question-route href="#ai-bij-mijn-opdracht"/;
  for (const selection of ['audience=Studenten&sector=HBO', 'audience=Leerlingen&sector=VO', 'audience=Docenten,Studenten&sector=WO']) {
    assert.match(load([], '#zoeken?' + selection).resultsMarkup(), route);
  }
  for (const selection of ['', 'audience=Docenten', 'audience=Studenten&language=en', 'audience=Studenten&vak=Biologie', 'audience=Leerlingen&sector=PO']) {
    assert.doesNotMatch(load([], '#zoeken?' + selection).resultsMarkup(), route);
  }
});

test('a worksheet-only customer mail search offers its MBO filter with a worksheet count', () => {
  const data = [{...record('onverwant'), sectors:['PO','MBO'], offerCategory:'materials'}];
  const api = load(data, '#zoeken?q=klantmail');
  const markup = api.catalogFilterPanel(['materials'], ['Docenten'], []);
  assert.match(markup, /data-facet-option="MBO" ><input[^>]+><span>MBO<\/span><small>1 werkblad<\/small>/);
  assert.match(markup, /data-facet-option="PO" hidden><input[^>]+ disabled>/);
  const incompatible = load(data, '#zoeken?q=klantmail&vak=Biologie').catalogFilterPanel(['materials'], [], []);
  assert.doesNotMatch(incompatible, /<small>1 werkblad<\/small>/);
});

test('expanding a facet focuses its first newly visible enabled checkbox and collapsing keeps focus on the button', () => {
  let expanded = false;
  let focus = 'button';
  const inputs = ['visible', 'already selected', 'first hidden', 'next hidden'].map((name, index) => ({
    getClientRects: () => index < 2 || expanded ? [{}] : [], focus: () => { focus = name; }
  }));
  const options = {classList: {contains: () => expanded, toggle: () => expanded = !expanded},
    querySelectorAll(selector) { assert.equal(selector, 'input:enabled'); return inputs; }};
  const more = {previousElementSibling: options, setAttribute(name, value) { this[name] = value; }};
  const api = load([], '#zoeken', {document: {querySelector: selector => selector === 'main' ? {} : null,
    querySelectorAll: selector => selector === '.facet-more' ? [more] : []}});
  api.bindFacetLists();
  more.onclick();
  assert.equal(focus, 'first hidden');
  assert.equal(more['aria-expanded'], 'true');
  focus = 'button';
  more.onclick();
  assert.equal(focus, 'button');
  assert.equal(more['aria-expanded'], 'false');
  inputs.splice(2);
  more.onclick();
  assert.equal(focus, 'button', 'no newly available checkbox leaves focus on the button');
});

test('the classroom task drilldown and return link preserve the selected subject', () => {
  const data = [{...record('example', null, 'Les voor de klas'), subjects: ['Biologie'], sectors: ['VO'], offerCategory: 'materials'}];
  const root = load(data, '#zoeken?sector=VO&vak=Biologie').resultsMarkup();
  const link = root.match(/<a class="practice-link" href="([^"]+)"><strong>Een les voorbereiden/)[1].replaceAll('&amp;', '&');
  assert.equal(new URLSearchParams(link.split('?')[1]).get('vak'), 'Biologie');
  const back = load(data, link).resultsMarkup().match(/aria-label="Praktijkvragen"><a href="([^"]+)"/)[1].replaceAll('&amp;', '&');
  assert.equal(new URLSearchParams(back.split('?')[1]).get('vak'), 'Biologie');
});

test('free Dutch teaching materials keep sector and subject and can find material with no lesson keyword', () => {
  const sample = {...record('experiment', null, 'Dataproef met grafieken'), offerCategory:'materials', subjects:['Biologie'], sectors:['VO'], language:['nl'], costType:'free'};
  const data = [sample, {...sample,id:'english',language:['en']}, {...sample,id:'paid',costType:'paid'}, {...sample,id:'sector',sectors:['HBO']}];
  const start = load(data, '#zoeken?q=les&type=materials&sector=VO&vak=Biologie');
  assert.equal(start.recordsForCriteria(start.getState()).length, 0);
  const href = start.resultsMarkup().match(/href="([^"]+)">Gratis Nederlandstalig lesmateriaal<\/a>/)[1].replaceAll('&amp;', '&');
  const next = load(data, href);
  assert.deepEqual(Object.fromEntries(new URLSearchParams(href.split('?')[1])), {sector:'VO', vak:'Biologie', type:'materials', cost:'Gratis', language:'nl'});
  assert.deepEqual(Array.from(next.recordsForCriteria(next.getState()), record => record.id), ['experiment']);
});

test('research page exposes only public record links, current call statuses and precise PhD navigation suggestions', () => {
  const eur = record('eur-generative-ai-in-research-emodule'), talis = record('oecd-talis-2024-database-ai-onderwijs');
  const aido = {...record('npuls-aido-praktijkgericht-ai-en-dataonderzoek-2026'), status:'planned'};
  const main = {querySelectorAll:()=>[], querySelector:()=>({})};
  const setup = data => load(data, '#onderzoek?sector=MBO&vak=Wiskunde', {document:{querySelector: selector => selector === 'main' ? main : null}});
  const api = setup([eur, {...talis, publicationExclusion: 'test'}, aido]);
  api.researchPage();
  assert.match(main.innerHTML, /href="#item\/eur-generative-ai-in-research-emodule"/);
  assert.doesNotMatch(main.innerHTML, /href="#item\/oecd-talis|href="#item\/professional-doctorate/);
  assert.match(main.innerHTML, /Npuls AIDO voor mbo, hbo en wo<\/a> · Gepland/);
  const open = main.innerHTML.match(/data-open-funding href="([^"]+)">Bekijk open subsidies en calls/)[1];
  assert.deepEqual(Object.fromEntries(new URLSearchParams(open.replaceAll('&amp;', '&').split('?')[1])), {
    sector:'MBO', vak:'Wiskunde', type:'Subsidie of call,Subsidie', status:'Open voor aanvragen'
  });
  setup([talis]).researchPage();
  assert.match(main.innerHTML, /href="#item\/oecd-talis-2024-database-ai-onderwijs"/);
  assert.match(main.innerHTML, /zelfrapportage[\s\S]+formulier/);
  for (const query of ['phd','promotieplek','promoveren','promovendi','promotieplaatsen','phd vacatures']) {
    assert.ok(api.suggestionData(query).flatMap(group => group.items).some(item => item.href === '#promotieplaatsen'));
    assert.ok(api.suggestionData(query).flatMap(group => group.items).some(item => item.href.startsWith('#onderzoek')));
    const results = load([], '#zoeken?q=' + query + '&sector=WO').resultsMarkup();
    assert.match(results, /href="#onderzoek\?[^"]*sector=WO[^"]*">Onderzoek doen of promoveren<\/a>/);
  }
  assert.ok(!api.suggestionData('onderzoek').flatMap(group => group.items).some(item => item.href.startsWith('#onderzoek')));
});

test('route changes release an open mobile filter overlay and its detached keyboard handler', () => {
  const bodyClasses = new Set(['locked']);
  const panelClasses = new Set(['open']);
  const opener = {expanded:'true',setAttribute(name,value){if(name==='aria-expanded')this.expanded=value;}};
  const main = {focus(){}};
  const doc = {
    body:{classList:{remove:value=>bodyClasses.delete(value)}},
    onkeydown:()=>{throw new Error('stale filter handler');},
    querySelector:selector=>selector==='main'?main:selector==='#filters'?{classList:{remove:value=>panelClasses.delete(value)}}:selector==='.mobile-filter'?opener:null,
    querySelectorAll:()=>[]
  };
  const api = load([], '#over', {document:doc, CSS:{escape:value=>value}, scrollTo:()=>{}, clearTimeout:()=>{}});
  api.route();
  assert.equal(bodyClasses.has('locked'), false);
  assert.equal(panelClasses.has('open'), false);
  assert.equal(opener.expanded, 'false');
  assert.equal(doc.onkeydown, null);
});

test('search buttons have an explicit accessible name across both search forms', () => {
  const api = load();
  for (const id of ['home-search','catalog-search']) {
    assert.match(api.searchForm(id), /<button class="btn" aria-label="Zoeken">Zoeken<\/button>/);
  }
});

test('the mobile filter opener survives a results update and restores focus on close', () => {
  const classes = () => {
    const members = new Set();
    return { add: key => members.add(key), remove: key => members.delete(key), contains: key => members.has(key) };
  };
  const attributes = {};
  const opener = { setAttribute: (name, value) => { attributes[name] = value; }, focus: () => { focused = 'opener'; } };
  let focused;
  const closer = {focus: () => { focused = 'close'; }};
  const apply = {};
  const filters = {
    classList: classes(), setAttribute() {}, removeAttribute() {},
    querySelector: selector => ({'.close': closer, '.apply': apply, summary: {focus: () => { focused = 'facet'; }}})[selector]
  };
  const results = {querySelectorAll: () => [], querySelector: () => null};
  const media = {};
  const document = {
    body: {classList: classes()},
    querySelector: selector => ({'main': {}, '#results-panel': results, '.result-head h2': {focus: () => { focused = 'results'; }}})[selector]
  };
  const api = load([], '#zoeken', {document, matchMedia: () => media});
  api.bindFilterDrawer(filters, opener);
  opener.onclick();
  api.bindResultsControls();
  assert.equal(attributes['aria-expanded'], 'true');
  assert.ok(filters.classList.contains('open'));
  assert.ok(document.body.classList.contains('locked'));
  assert.equal(focused, 'close');
  document.onkeydown({key: 'Escape'});
  assert.equal(focused, 'opener');
  assert.equal(attributes['aria-expanded'], 'false');
  opener.onclick();
  apply.onclick();
  assert.equal(focused, 'results');
  opener.onclick();
  media.onchange({matches: false});
  assert.equal(focused, 'facet');
  assert.equal(attributes['aria-expanded'], 'false');
  assert.ok(!document.body.classList.contains('locked'));
});

test('team queries distinguish a facilitated session, a workshop kit and individual study', () => {
  const fixtures = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/records.json'), 'utf8'));
  const api = load(fixtures);
  const session = 'kennisnet-ppo-onderzoekssessie-generatieve-ai-vo';
  for (const q of ['gratis teamscholing voor het VO', 'studiedag VO', 'teamtraining in het voortgezet onderwijs']) {
    const criteria = api.criteriaForQuery(q);
    assert.equal(criteria.q, '');
    assert.equal(criteria.sector, 'VO');
    if (q.includes('gratis')) assert.equal(criteria.cost, 'Gratis');
    assert.ok(api.recordsForCriteria(criteria).some(item => item.id === session));
    assert.ok(!api.recordsForCriteria(criteria).some(item => item.id === 'tintara-ai-cursus-13-plus'));
  }
  assert.equal(api.criteriaForQuery('gratis studiedag met begeleider').scholingsvorm, 'Met begeleider');
  assert.equal(api.criteriaForQuery('zelf een teamsessie geven').scholingsvorm, 'Zelf een teamsessie geven');
  const criteria = api.criteriaForQuery('gratis teamscholing', {sector:'HBO', cost:'Betaald'});
  assert.equal(criteria.cost, 'Betaald');
  assert.equal(criteria.sector, 'HBO');
  assert.equal(api.criteriaForQuery('privacy', criteria).scholingsvorm, '');
  for (const [mode, id] of [['Met begeleider', session], ['Zelf een teamsessie geven','kit-workshop-ai-assistenten-in-het-onderwijs'], ['Zelfstudie','tintara-ai-cursus-13-plus']]) {
    const ids = api.recordsForCriteria({scholingsvorm:mode}).map(record => record.id);
    assert.ok(ids.includes(id));
    assert.equal(ids.includes(session), mode === 'Met begeleider');
  }
  const recurring = fixtures.find(item => item.id === 'fontys-ai-voor-onderwijs-basis');
  assert.equal(api.statusLabel(recurring, '2027-06-01'), 'Direct beschikbaar');
  assert.match(api.practicalDateRows(recurring, false, '2027-02-19')[0][1], /19 feb.*14 mei/);
  assert.match(api.practicalDateRows(recurring, false, '2027-04-01')[0][1], /^14 mei/);
  assert.equal(api.practicalDateRows(recurring, false, '2027-06-01')[0][1], 'Informeer bij de aanbieder');
});

test('team workshops respect the requested guidance, sector, cost and search terms', () => {
  const api = load(JSON.parse(fs.readFileSync(path.join(__dirname, '../data/records.json'), 'utf8')));
  const guided = 'nolai-professionaliseringskalender-ai-2026-2027';
  const kit = 'eerlijk-over-ai-ai-coach-opleiding-open-source';
  const ids = criteria => api.recordsForCriteria(criteria).map(item => item.id);
  for (const q of ['gratis teamscholing met begeleiding PO', 'gratis teamworkshop met een begeleider voor het basisonderwijs',
    'gratis AI-workshop voor ons team met een trainer PO', 'gratis teamworkshop onder begeleiding PO', 'gratis begeleide teamscholing PO']) {
    const result = api.criteriaForQuery(q);
    assert.equal(result.scholingsvorm, 'Met begeleider', q);
    assert.equal(result.q, '');
    assert.equal(result.cost, 'Gratis');
    assert.equal(result.sector, 'PO');
    assert.ok(ids(result).includes(guided));
    assert.ok(!ids(result).includes(kit));
  }
  const both = api.criteriaForQuery('gratis workshop voor mijn team in het basisonderwijs');
  assert.ok(ids(both).includes(guided) && ids(both).includes(kit));
  for (const q of ['gratis teamscholing zonder begeleiding PO', 'zelf een teamworkshop geven PO']) {
    const own = api.criteriaForQuery(q);
    assert.equal(own.scholingsvorm, 'Zelf een teamsessie geven');
    assert.ok(ids(own).includes(kit) && !ids(own).includes(guided));
  }
  const manual = api.criteriaForQuery('teamworkshop met begeleiding mbo privacy', {sector:'HBO'});
  assert.equal(manual.sector, 'HBO');
  assert.match(manual.theme, /Privacy/);
  assert.equal(api.criteriaForQuery('workshop voor leerlingen').q, 'workshop voor leerlingen');
  assert.equal(api.criteriaForQuery('begeleiding bij stage').q, 'begeleiding bij stage');
  assert.equal(api.criteriaForQuery('teamworkshop met trainersopleiding').q, 'trainersopleiding');
});

test('an explicit workshop format works without the word team and keeps other search terms', () => {
  const api = load(JSON.parse(fs.readFileSync(path.join(__dirname, '../data/records.json'), 'utf8')));
  for (const q of ['workshop met begeleider wo', 'begeleide AI-workshops wo', 'training onder begeleiding wo']) {
    const criteria = api.criteriaForQuery(q);
    assert.equal(criteria.type, 'Training', q);
    assert.equal(criteria.scholingsvorm, 'Met begeleider');
    assert.equal(criteria.sector, 'WO');
    assert.equal(criteria.q, '');
    const ids = api.recordsForCriteria(criteria).map(item => item.id);
    assert.ok(ids.includes('radboud-onderwijs-ai-workshops') && ids.includes('uu-drieluik-ai-workshops'));
    assert.ok(!ids.includes('jisc-ai-literacy-module-understanding-ai'));
  }
  const free = api.criteriaForQuery('gratis training met een trainer wo Radboud');
  assert.equal(free.cost, 'Gratis');
  assert.equal(free.q, 'radboud');
  assert.equal(api.criteriaForQuery('workshop zonder begeleiding mbo').scholingsvorm, 'Zelf een teamsessie geven');
  assert.equal(api.criteriaForQuery('privacy', free).scholingsvorm, '');
  for (const q of ['training voor leerlingen met begeleiding', 'workshop met trainersopleiding', 'workshop over begeleiding']) {
    assert.equal(api.criteriaForQuery(q).q, q);
  }
});

test('ordinary training searches preserve visible words and find named trainers', () => {
  const api = load();
  for (const q of ['workshops', 'trainers', 'trainingen', 'workshop', 'trainer']) {
    const criteria = api.criteriaForQuery(q);
    assert.equal(criteria.q, q);
    assert.ok(!criteria.type);
  }
  const criteria = api.criteriaForQuery('trainer Tanja van Grinsven');
  assert.equal(criteria.q, 'trainer Tanja van Grinsven');
  const data = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/records.json'), 'utf8'));
  const live = load(data);
  assert.ok(live.recordsForCriteria(criteria).some(item => item.id === 'han-ai-voor-docenten-basis'));
  const training = load(data, '#zoeken?type=Training');
  const html = training.resultsMarkup();
  assert.ok(html.includes('<h2>Workshops en trainers</h2>'));
  const titles = training.recordsForCriteria({type:'Training'}).map(item => item.title);
  assert.ok(titles.includes('In-school AI workshop op maat'));
  assert.ok(titles.includes('Copilot Chat: adoptietraining op locatie'));
});

test('restoring more catalog cards keeps their sort order and the meeting sheet includes every record', () => {
  const rows = Array.from({length:53}, (_, i) => record('test-' + String(i).padStart(2,'0')));
  const route = '#zoeken?sort=az';
  const history = {state:{atlasResults:{route, shown:48}}};
  const api = load(rows, route, {window:{ATLAS_RECORDS:{records:rows, metadata:{}}, history}});
  const visibleIds = html => [...html.matchAll(/data-record-id="([^"]+)"/g)].map(match => match[1]);
  assert.deepEqual(visibleIds(api.resultsMarkup()), rows.slice(0,48).map(row => row.id));
  history.state.atlasResults.route = '#home';
  assert.deepEqual(visibleIds(api.resultsMarkup()), rows.slice(0,24).map(row => row.id));
  assert.equal((api.meetingSheetMarkup().match(/class="sheet-entry"/g) || []).length,53);
});

test('excluded software stays out of results and filters while materials and legacy links remain usable', () => {
  const data = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/records.json'), 'utf8'));
  const api = load(data);
  const ids = criteria => Array.from(api.recordsForCriteria(criteria), item => item.id);
  const software = ids({ type: 'software' });
  const materials = ids({ type: 'materials' });
  const knowledge = ids({ type: 'knowledge' });
  const educationApps = ['aigo-patientsim', 'aigo-transcribe-tool', 'aigo-docschoon', 'aigo-kennisclip-generator', 'aigo-dicteermachine'];
  const iris = 'iris-connect-ai-inzichten';
  const irisRecord = data.find(item => item.id === iris);
  const irisPublished = irisRecord.changeHistory.some(entry => entry.date >= '2026-11-19');
  const publicApps = educationApps.filter(id => data.some(item => item.id === id && !item.publicationExclusion));
  if (irisPublished) publicApps.push(iris);
  const etalia = data.find(item => item.id === 'etalia' && !item.publicationExclusion);
  if (etalia) {
    assert.equal(etalia.recordType, 'pilot');
    assert.equal(etalia.providerName, 'Etalia');
    assert.ok(ids({type:'Pilot'}).includes(etalia.id));
    assert.ok(ids({theme:'Onderzoek', status:'Pilot'}).includes(etalia.id));
    publicApps.push(etalia.id);
  }
  const smartium = data.find(item => item.id === 'smartium' && !item.publicationExclusion);
  if (smartium) {
    assert.equal(smartium.recordType, 'product');
    assert.equal(smartium.providerName, 'Consultium');
    assert.ok(ids({type:'software', sector:'WO', audience:'Studenten', vak:'Geneeskunde'}).includes(smartium.id));
    assert.ok(!ids({type:'Pilot'}).includes(smartium.id));
    publicApps.push(smartium.id);
  }
  const trainer = data.find(item => item.id === 'ai-zorg-academy-zorggesprek' && !item.publicationExclusion);
  if (trainer) {
    assert.equal(trainer.recordType, 'product');
    assert.equal(trainer.providerName, 'AI Zorg Academy · Practoraat Zorg en Technologie');
    assert.ok(ids({type:'software', sector:'MBO', audience:'Studenten', vak:'Verpleegkunde'}).includes(trainer.id));
    assert.ok(!materials.includes(trainer.id));
    assert.ok(!ids({type:'Pilot'}).includes(trainer.id));
    publicApps.push(trainer.id);
  }
  assert.deepEqual(software.sort(), publicApps.sort());
  for (const sector of ['PO', 'HBO']) {
    assert.equal(ids({ theme: 'Professionalisering', sector }).includes(iris), irisPublished, sector);
  }
  const excluded = data.filter(item => item.publicationExclusion);
  assert.equal(excluded.filter(item => item.offerCategory === 'software' && item.id !== iris).length, 11);
  const publicIds = ids({});
  for (const item of excluded) assert.ok(!publicIds.includes(item.id), item.id);
  for (const id of ['selfie-for-teachers', 'ai-waaier-voor-toetsen', 'vista-promptdatabase-ai-onderwijs', 'open-inspiratielessen-over-ai']) {
    assert.ok(materials.includes(id), id);
    assert.ok(!software.includes(id), id);
  }
  assert.ok(knowledge.includes('ai-act-service-desk'));
  for (const item of data.filter(item => !['verified','recently_checked'].includes(item.verificationStatus))) {
    assert.ok(!publicIds.includes(item.id), 'Unverified source must stay out of the public catalogue: ' + item.id);
  }
  assert.equal(new Set([...software, ...materials, ...knowledge]).size, software.length + materials.length + knowledge.length);
  assert.ok(!ids({ type: 'Voorziening' }).includes('uva-hva-ai-chat'));
  assert.ok(ids({ type: 'Hulpmiddel' }).includes('ai-waaier-voor-toetsen'));
  const combined = ids({ type: 'software,knowledge' });
  assert.equal(combined.length, software.length + knowledge.length);
  const form = api.homeFilterPanel([]);
  assert.ok(!form.includes('name="type" value="software"'));
  assert.ok(form.includes('name="type" value="knowledge"'));
  assert.ok(!form.includes('name="type" value="Hulpmiddel"'));
  assert.ok(!form.includes('name="type" value="Voorziening"'));
  const unknown = {...record('new-tool'), legacyType:'Product', recordType:'product'};
  assert.equal(load([unknown]).recordsForCriteria({type:'software'}).length, 0);
  assert.equal(load([unknown]).recordsForCriteria({type:'unclassified'}).length, 1);
});

test('explicitly admitted education software remains searchable while excluded software stays hidden', () => {
  const admitted = {...record('education-app'), recordType:'product', legacyType:'Product', offerCategory:'software'};
  const excluded = {...admitted, id:'excluded-app', publicationExclusion:{reason:'Outside scope',decidedOn:'2026-09-09'}};
  const unverified = {...admitted, id:'unverified-app', verificationStatus:'needs_review'};
  assert.deepEqual(Array.from(load([admitted,excluded,unverified]).recordsForCriteria({type:'software'}), item=>item.id), ['education-app']);
});

test('choosing an AI application is framed as an assessment, not a safety endorsement', () => {
  const api = load([], '#zoeken?theme=Veilige%20AI-omgeving');
  const html = api.resultsMarkup();
  assert.ok(html.includes('Beoordeel de toepassing in uw eigen situatie'));
  assert.ok(html.includes('geen keurmerk'));
});

test('every offering keeps the same facts including explicit unknowns', () => {
  const api = load();
  const complete = {...record('complete', '2026-09-01'), costType:'free', accessType:'public', geographicScope:'Nederland'};
  const sparse = {...record('sparse', null), providerName:'', audiences:[], sectors:[], lastVerified:'', changeHistory:[]};
  const first = Array.from(api.offerFacts(complete), row => row[0]);
  const second = Array.from(api.offerFacts(sparse), row => row[0]);
  assert.deepEqual(first, second);
  assert.ok(api.offerFacts(sparse).every(row => row[1]));
  assert.ok(api.simpleCard(sparse).includes('Kosten onbekend'));
  assert.ok(api.simpleCard(sparse).includes('Toegang niet vastgesteld'));
});

test('new contributions and product detail code carry the non-endorsement notice', () => {
  const api = load([record('notice', null)]);
  assert.ok(api.newOffersMarkup().includes('<h1>Nieuw aanbod</h1>'));
  assert.ok(api.newOffersMarkup().includes('geen goedkeuring, kwaliteitsbeoordeling of aanbeveling'));
});

test('new additions use the earliest valid added date, never a verification or edit date', () => {
  const api = load();
  const item = record('history', '2020-01-01');
  item.changeHistory = [{type: 'updated', date: '2026-09-09'}, {type: 'added', date: '2026-02-30'},
    {type: 'added', date: '2026-09-01'}, {type: 'added', date: '2026-07-12'}];
  assert.equal(api.addedDate(item), '2026-07-12');
  item.changeHistory = [{type: 'verified', date: '2026-09-09'}];
  assert.equal(api.addedDate(item), '');
});

test('newest additions and newest publications are separate ordered views', () => {
  const oldOffer = record('just-added', '2020-01-01');
  oldOffer.changeHistory = [{type: 'added', date: '2026-09-09'}];
  const newOffer = record('just-published', '2026-09-08');
  newOffer.changeHistory = [{type: 'added', date: '2026-09-08'}];
  const api = load([oldOffer, newOffer]);
  assert.deepEqual(Array.from(api.datedOffers('added'), entry => entry.record.id), ['just-added', 'just-published']);
  assert.deepEqual(Array.from(api.datedOffers('published'), entry => entry.record.id), ['just-published', 'just-added']);
  assert.ok(api.newOffersMarkup('added').includes('Het aanbod zelf kan al langer bestaan'));
  assert.ok(api.newOffersMarkup('published').includes('Gepubliceerd op'));
});

test('sorting Nieuw aanbod reads each publication date once, including unknown dates', () => {
  const items = [record('b', '2026-09-09'), record('unknown', ''), record('a', '2026-09-09')];
  let reads = 0;
  const api = load(items);
  for (const item of items) {
    const date = item.publicationDate;
    Object.defineProperty(item, 'publicationDate', {get() { reads++; return date; }});
  }
  assert.deepEqual(Array.from(api.datedOffers('published'), entry => entry.record.id), ['a', 'b']);
  assert.equal(reads, items.length);
});

test('new offers show the active date mode, full notice and date next to each title', () => {
  const api = load([record('example', '2026-09-09')]);
  for (const [current, other, activeLabel, dateLabel] of [
    ['added', 'published', 'Nieuw in de Atlas', 'Toegevoegd'],
    ['published', 'added', 'Recent gepubliceerd', 'Gepubliceerd op']
  ]) {
    const html = api.newOffersMarkup(current);
    const nav = html.match(/<nav class="new-offers-modes"[^>]*>([\s\S]*?)<\/nav>/)[1];
    assert.ok(nav.includes(`<span aria-current="page">${activeLabel}</span>`));
    assert.deepEqual([...nav.matchAll(/href="([^"]+)"/g)].map(match => match[1]), [`#nieuw?volgorde=${other}`]);
    assert.match(html, /<header[^>]*>\s*<h1>Nieuw aanbod<\/h1><p class="listing-notice">Opname in de Atlas betekent geen goedkeuring, kwaliteitsbeoordeling of aanbeveling van het aanbod of de aanbieder\.<\/p><\/header>/);
    assert.match(html, /<details class="new-offers-explanation"><summary>[^<]+<\/summary>[\s\S]*?bekende (publicatie|toevoeg)datum\.<\/p>\s*<\/details>/);
    const firstCard = html.match(/<article class="result-card"[\s\S]*?<\/article>/)[0];
    assert.ok(firstCard.includes(`<dl class="offer-facts"><div><dt>${dateLabel}</dt><dd><time datetime="`));
    assert.equal((firstCard.match(/<time /g) || []).length, 1);
  }
});

test('unknown recency dates are disclosed rather than invented from verification', () => {
  const unknown = record('unknown-date', null); unknown.changeHistory = [];
  const api = load([unknown]);
  for (const mode of ['added', 'published']) {
    const html = api.newOffersMarkup(mode);
    assert.ok(html.includes('Bij één vermelding ontbreekt deze datum'));
    assert.ok(!html.includes('data-record-id="unknown-date"'));
    assert.ok(html.includes('#zoeken?all=1'));
  }
});

test('new offering pages keep the chosen date mode and cover all dated records once', () => {
  const data = Array.from({length: 26}, (_, i) => record('item-' + i, i < 25 ? '2026-09-09' : '2026-09-08', String(i).padStart(2, '0')));
  const api = load(data);
  const first = api.newOffersMarkup('published', 1), second = api.newOffersMarkup('published', 2);
  assert.equal((first.match(/data-record-id=/g) || []).length, 25);
  assert.equal((second.match(/data-record-id=/g) || []).length, 1);
  assert.ok(first.includes('#nieuw?volgorde=published&pagina=2'));
  assert.ok(first.includes('data-record-id="item-24"'));
  assert.ok(second.includes('data-record-id="item-25"'));
  assert.ok(!second.includes('data-record-id="item-24"'));
  assert.equal(api.newOffersMarkup('invalid', -8), api.newOffersMarkup('added', 1));
});

test('all latest-day additions including Meesterproef remain on the first new-offers page', () => {
  const data = Array.from({length: 34}, (_, i) => ({...record('new-' + i, null, 'Aanbod ' + i),
    changeHistory: [{type: 'added', date: '2026-10-09'}]}));
  data.push({...record('meesterproef-studio', null, 'Meesterproef Studio'),
    changeHistory: [{type: 'added', date: '2026-10-09'}, {type: 'verified', date: '2026-10-10'}]});
  data.push({...record('older', '2020-01-01'), changeHistory: [{type: 'added', date: '2026-10-08'}]});
  const api = load(data), first = api.newOffersMarkup('added', 1), second = api.newOffersMarkup('added', 2);
  assert.equal((first.match(/data-record-id=/g) || []).length, 35);
  assert.ok(first.includes('data-record-id="meesterproef-studio"'));
  assert.ok(!first.includes('data-record-id="older"'));
  assert.ok(second.includes('data-record-id="older"'));
  assert.ok(!second.includes('data-record-id="meesterproef-studio"'));
});

test('only real calendar dates qualify; check and import dates are never fallbacks', () => {
  const api = load();
  assert.equal(api.publicationDate(record('leap', '2024-02-29')), '2024-02-29');
  for (const value of [null, undefined, '', '2026-02-29', '2026-02-30', '2026-13-01', '04-09-2026']) {
    assert.equal(api.publicationDate(record('unknown', value)), '');
  }
});
test('newest and oldest sort keep unknown dates last and break ties consistently', () => {
  const data = [record('unknown', null), record('new', '2026-09-03'),
    record('old-b', '2024-02-29', 'B'), record('invalid', '2026-02-30'),
    record('old-a', '2024-02-29', 'A')];
  const api = load(data);
  api.setState({ sort: 'published' });
  assert.deepEqual(api.sortRecords([...data]).map(r => r.id), ['new', 'old-a', 'old-b', 'invalid', 'unknown']);
  api.setState({ sort: 'published-oldest' });
  assert.deepEqual(api.sortRecords([...data]).map(r => r.id), ['old-a', 'old-b', 'new', 'invalid', 'unknown']);
});
test('sort URLs preserve filters and allow discovery without a search term', () => {
  const api = load([], '#zoeken?sort=published&sector=HBO&audience=Docenten%2COnderzoekers');
  assert.equal(api.getState().sort, 'published');
  assert.equal(api.getState().audience, 'Docenten,Onderzoekers');
  assert.equal(new URLSearchParams(api.stateHref().split('?')[1]).get('sector'), 'HBO');
  api.setState({ sort: 'published' });
  assert.equal(api.hasIntent(), true);
});
test('removed and invalid sorting modes safely fall back without discarding filters', () => {
  for (const sort of ['checked', 'available', 'new', 'nonsense']) {
    const api = load([], '#zoeken?sort=' + sort + '&sector=PO');
    assert.equal(api.getState().sort, 'relevant');
    assert.equal(api.getState().sector, 'PO');
  }
  assert.deepEqual(Object.keys(load().options), ['relevant', 'added', 'published', 'published-oldest', 'az']);
});

test('newest Atlas sorting uses the first valid addition and never a fresh verification', () => {
  const item = (id, history, title = id) => ({...record(id, '2099-12-31', title), changeHistory: history});
  const added = date => ({date, type:'added'});
  const data = [
    item('unknown', []),
    item('old', [added('2020-01-01'), added('2026-10-23'), {date:'2099-12-31',type:'verified'}]),
    item('b', [added('2026-10-23')], 'Same'),
    item('a', [added('2026-10-23')], 'Same'),
    item('invalid', [added('2026-02-30')])
  ];
  const api = load(data, '#zoeken?sort=added&sector=HBO');
  assert.equal(api.getState().sort, 'added');
  assert.deepEqual(api.sortRecords([...data]).map(r => r.id), ['a','b','old','invalid','unknown']);
  const params = new URLSearchParams(api.stateHref().split('?')[1]);
  assert.equal(params.get('sort'), 'added');
  assert.equal(params.get('sector'), 'HBO');
  const html = api.resultsMarkup();
  assert.ok(html.indexOf('data-record-id="a"') < html.indexOf('data-record-id="old"'));
  assert.ok(html.includes('<div><dt>Toegevoegd</dt><dd><time'));
  assert.ok(html.includes('Toevoegdatum onbekend'));
  assert.ok(html.includes('Een broncontrole verandert de toevoegdatum niet'));
});
test('chronological results are globally ordered, not grouped by type', () => {
  const api = load([record('unknown', null), record('dated', '2026-09-03')],
    '#zoeken?theme=Privacy%20en%20AVG&sort=published');
  const html = api.resultsMarkup();
  assert.ok(!html.includes('class="result-group"'));
  assert.ok(html.indexOf('data-record-id="dated"') < html.indexOf('data-record-id="unknown"'));
  assert.ok(html.includes('Publicatiedatum bekend bij 1 van 2 resultaten'));
  assert.ok(html.includes('<time datetime="2026-09-03">'));
  assert.ok(html.includes('Publicatiedatum onbekend'));
  assert.ok(html.includes('aria-describedby="sort-summary"'));
  assert.ok(!html.includes('option value="checked"'));
  assert.ok(!html.includes('option value="available"'));
});
test('title sorting and its explanation remain available', () => {
  const api = load([record('z', null, 'Zebra'), record('a', null, 'Atlas')], '#zoeken?sort=az');
  const html = api.resultsMarkup();
  assert.ok(html.indexOf('data-record-id="a"') < html.indexOf('data-record-id="z"'));
  assert.ok(html.includes('Gesorteerd op titel, van A tot Z.'));
});

test('multi-select filter pulldowns expose selected values and counts', () => {
  const item = record('both', '2026-09-03');
  item.sectors = ['HBO', 'WO'];
  const api = load([item], '#zoeken?sector=HBO%2CWO&sort=published');
  const html = api.facet('sector', '2. Sector', ['HBO', 'WO']);
  assert.ok(/<details[^>]*\sopen(?:\s|>)/.test(html));
  assert.ok(html.includes('Kies één of meer opties tegelijk.'));
  assert.ok(html.includes('HBO, WO'));
  assert.ok(html.includes('aria-label="2 geselecteerd"'));
  assert.equal((html.match(/type="checkbox"/g) || []).length, 2);
  assert.equal((html.match(/ checked /g) || []).length, 2);
});
test('empty filter values have clear placeholders and URL values are escaped', () => {
  const api = load();
  assert.equal(api.facetSelectionLabel('sector'), 'Alle sectoren');
  assert.equal(api.facetSelectionLabel('organization'), 'Alle aanbieders');
  api.setState({ sector: '<img src=x>', sort: 'published' });
  const html = api.facet('sector', 'Sector', []);
  assert.ok(html.includes('&lt;img src=x&gt;'));
  assert.ok(!html.includes('<img'));
});

test('results consistently show availability and retain source links and pilot status', () => {
  const item = record('example', '2026-09-03');
  const api = load([item], '#zoeken?sort=published');
  const html = api.resultsMarkup();
  assert.ok(html.includes('>Direct beschikbaar<'));
  assert.ok(!html.includes('>Officiële bron<'));
  assert.ok(!html.includes('data-quick="status|'));
  assert.ok(!html.includes('data-quick="source|'));
  assert.ok(html.includes('href="https://example.org/example"'));
  assert.ok(api.simpleCard({ ...item, status: 'pilot' }).includes('>Pilot<'));
});

test('each flat and grouped result opens an email draft with its own public item link', () => {
  const item = { ...record('email-cafe', null, 'AI & onderwijs: "café" + 100%? #leren'),
    providerName: 'Onderzoek & Opleiding' };
  const other = record('second-result', null);
  for (const hash of ['#zoeken?sector=HBO', '#zoeken?theme=Privacy%20en%20AVG']) {
    const api = load([item, other], hash, {
      location: { hash, href: `http://localhost:8000/?atlas-no-count=1${hash}` }
    });
    const html = api.resultsMarkup();
    const cards = [...html.matchAll(/<article class="result-card"[\s\S]*?<\/article>/g)];
    assert.equal(cards.length, 2);
    for (const [card] of cards) {
      const anchors = [...card.matchAll(/<a[^>]+href="(mailto:[^"]+)"[^>]*>Delen via e-mail<\/a>/g)];
      assert.equal(anchors.length, 1);
      const email = new URL(anchors[0][1].replaceAll('&amp;', '&'));
      assert.equal(email.pathname, '', 'The visitor chooses the recipient');
      assert.deepEqual([...email.searchParams.keys()], ['subject', 'body']);
      const expected = card.includes('data-record-id="email-cafe"') ? item : other;
      assert.equal(email.searchParams.get('subject'), `AI & Onderwijs Atlas: ${expected.title}`);
      const body = email.searchParams.get('body');
      assert.ok(body.includes(expected.title));
      assert.ok(body.includes(`Aanbieder: ${expected.providerName}`));
      assert.ok(body.endsWith(`https://aionderwijsatlas.nl/aanbod/${expected.id}/`));
      assert.ok(!/localhost|atlas-no-count|sector=|theme=/.test(body));
      assert.ok(card.includes('aria-label="Delen via e-mail:'));
    }
    assert.ok(html.includes('aria-label="Delen via e-mail: AI &amp; onderwijs: &quot;café&quot;'));
  }
});

test('sharing an offer keeps its permanent link available when copying is blocked and respects cancellation', async () => {
  const item = record('deelbare-kaart');
  const button = { isConnected: true };
  const field = { hidden: true, focus() {}, select() { this.selected = true; } };
  const feedback = {};
  const main = { querySelectorAll: () => [] };
  const elements = { main, '[data-share-item]': button, '[data-item-url]': field, '#detail-feedback': feedback };
  const document = { querySelector: key => elements[key] || {}, querySelectorAll: () => [] };
  const navigator = { share: async () => { throw Object.assign(new Error(), { name: 'AbortError' }); } };
  load([item], '#item/' + item.id, { document, navigator }).renderDetail(item.id);
  await button.onclick();
  assert.equal(field.hidden, true);
  assert.equal(feedback.textContent, undefined);
  delete navigator.share;
  await button.onclick();
  assert.equal(field.hidden, false);
  assert.equal(field.selected, true);
  assert.equal(field.value, 'https://aionderwijsatlas.nl/aanbod/deelbare-kaart/');
});

test('source citations preserve official references without inventing authors or publication dates', () => {
  const item = {
    ...record('citation-caf\u00e9/ruimte', '2001-02-03', 'Bron & onderwijs: "caf\u00e9"'),
    providerName: 'Onderzoek & Opleiding',
    sourceUrls: [
      { url: 'https://secondary.example.org/background', sourceType: 'secondary' },
      { url: 'https://official.example.org/report?chapter=1&lang=nl', sourceType: 'official' },
      { url: 'https://official.example.org/appendix', sourceType: 'official' },
      { url: 'https://authoritative.example.org/commentary', sourceType: 'authoritative' }
    ]
  };
  const hash = '#zoeken?sector=HBO';
  const api = load([item], hash, { location: { hash, href: `http://localhost:8000/?atlas-no-count=1${hash}` } });
  const text = api.sourceCitation(item);
  assert.ok(text.includes(item.title));
  assert.ok(text.includes(`Aanbieder: ${item.providerName}`));
  assert.ok(text.includes('2001'));
  assert.ok(text.includes('https://official.example.org/report?chapter=1&lang=nl'));
  assert.ok(text.includes('https://official.example.org/appendix'));
  assert.ok(text.includes(`https://aionderwijsatlas.nl/aanbod/${encodeURIComponent(item.id)}/`));
  assert.ok(!/secondary\.example|authoritative\.example|localhost|atlas-no-count|sector=|2099|Auteur:/i.test(text));
  for (const publicationDate of [null, '', '2001-02-30']) {
    const undated = api.sourceCitation({ ...item, publicationDate });
    assert.ok(!/2001|2099/.test(undated), 'Invalid or missing publication dates must not fall back to source-check or import dates');
  }
  const sparse = api.sourceCitation({ ...item, providerName: '', publicationDate: null, sourceUrls: [] });
  assert.ok(!/undefined|null/.test(sparse));
  assert.ok(sparse.includes(`https://aionderwijsatlas.nl/aanbod/${encodeURIComponent(item.id)}/`));
});

test('copying a source citation reports success only after the clipboard accepts it', async () => {
  const item = record('clipboard-success', '2001-02-03');
  const feedback = { textContent: '' };
  const fallback = { hidden: true };
  const textarea = { value: '', readOnly: true, focus() {}, select() { throw new Error('Manual fallback should not run after successful copying'); } };
  const copied = [];
  let acceptWrite;
  const api = load([item], '#zoeken', {
    navigator: { clipboard: { writeText: text => { copied.push(text); return new Promise(resolve => { acceptWrite = resolve; }); } } },
    document: { querySelector: selector => ({ main: {}, '#detail-feedback': feedback, '#citation-fallback': fallback, '#source-citation': textarea })[selector] || null }
  });
  const copying = api.copySourceCitation(item);
  assert.ok(!/gekopieerd/i.test(feedback.textContent), 'Copying is not successful while the clipboard write is pending');
  acceptWrite();
  await copying;
  assert.deepEqual(copied, [api.sourceCitation(item)]);
  assert.match(feedback.textContent, /gekopieerd/i);
  assert.equal(fallback.hidden, true);
});

test('blocked or unavailable clipboards expose the complete citation for manual copying', async () => {
  for (const navigator of [
    { clipboard: { writeText: async () => { throw new Error('Clipboard permission denied'); } } },
    {}
  ]) {
    const item = record('clipboard-fallback', null, 'Handreiking & toelichting');
    const feedback = { textContent: '' };
    const fallback = { hidden: true };
    let selected = false;
    const textarea = { value: '', readOnly: true, focus() {}, select() { selected = true; } };
    const api = load([item], '#zoeken', {
      navigator,
      document: { querySelector: selector => ({ main: {}, '#detail-feedback': feedback, '#citation-fallback': fallback, '#source-citation': textarea })[selector] || null }
    });
    await api.copySourceCitation(item);
    assert.equal(fallback.hidden, false);
    assert.equal(textarea.value, api.sourceCitation(item));
    assert.equal(selected, true);
    assert.ok(!/gekopieerd/i.test(feedback.textContent), 'A rejected clipboard write must not be announced as successful');
  }
});

test('a delayed clipboard rejection cannot change a different page or use detached fallback controls', async () => {
  for (const replacement of [null, { value: '', readOnly: true, focus() { throw new Error('An old copy action must not steal focus'); }, select() {} }]) {
    const item = record('citation-before-navigation', null);
    const originalFallback = { hidden: true };
    const feedback = { textContent: '' };
    const originalField = { value: '', readOnly: true, focus() {}, select() {} };
    const current = { main: {}, '#detail-feedback': feedback, '#citation-fallback': originalFallback, '#source-citation': originalField };
    let rejectWrite;
    const api = load([item], '#zoeken', {
      navigator: { clipboard: { writeText: () => new Promise((resolve, reject) => { rejectWrite = reject; }) } },
      document: { querySelector: selector => current[selector] || null }
    });
    const copying = api.copySourceCitation(item);
    current['#detail-feedback'] = replacement ? { textContent: '' } : null;
    current['#citation-fallback'] = replacement ? { hidden: true } : null;
    current['#source-citation'] = replacement;
    rejectWrite(new Error('Permission denied after navigation'));
    await assert.doesNotReject(copying);
    assert.equal(originalFallback.hidden, true);
    if (replacement) {
      assert.equal(replacement.value, '');
      assert.equal(current['#citation-fallback'].hidden, true);
      assert.equal(current['#detail-feedback'].textContent, '');
    }
  }
});

test('chosen meeting sheets travel by URL, retain order and only show public records', () => {
  const items = [record('first'), record('second'), {...record('private'), verificationStatus:'needs_review'}];
  const api = load(items, '#overlegblad?item=second&item=private&item=missing&item=first&item=second');
  const html = api.meetingSheetMarkup();
  assert.match(html, /Gekozen voor het overleg/);
  assert.match(html, /data-share-sheet/);
  assert.equal((html.match(/class="sheet-entry"/g) || []).length, 2);
  assert.ok(html.indexOf('<h2>second</h2>') < html.indexOf('<h2>first</h2>'));
  assert.ok(!html.includes('example.org/private'));
  assert.ok(!load(items, '#overlegblad?item=missing').meetingSheetMarkup().includes('class="sheet-entry"'));
  const storage = {getItem: key => key === 'atlas.sheetPicks' ? 'item=second' : ''};
  const search = load(items, '#zoeken', {sessionStorage:storage}).resultsMarkup();
  assert.match(search, /href="#overlegblad\?item=second"/);
  assert.match(search, /data-sheet-pick="second"[^>]* checked/);
});

test('the last operated card offers the next available actions and remembers its checkbox on return', () => {
  const records = [record('a'), record('b')];
  const route = '#zoeken?type=materials&sector=VO';
  const history = {state: {}, replaceState(next) { this.state = next; }};
  const summary = {};
  let inline;
  function checkbox(id) {
    const links = {
      insertAdjacentHTML(_position, html) {
        inline = {id, html, remove() { inline = null; }};
      },
      querySelector: () => inline
    };
    return {dataset: {sheetPick: id}, closest: () => links};
  }
  const inputs = records.map(row => checkbox(row.id));
  const panel = {
    querySelector: selector => ({
      '[data-picked-actions]': summary, '[data-inline-picks]': inline,
      '[data-result-list]': {children: {length: 48}}
    })[selector],
    querySelectorAll: selector => selector === '[data-sheet-pick]' ? inputs : []
  };
  const api = load(records, route, {
    document: {querySelector: selector => selector === 'main' || selector === '#results-panel' ? panel : null},
    window: {ATLAS_RECORDS: {records, metadata: {}}, history},
    scrollY: 800
  });
  api.bindResultsControls();
  function choose(index, checked) {
    inputs[index].checked = checked;
    inputs[index].onchange();
  }
  choose(0, true);
  assert.equal(inline.id, 'a');
  assert.match(inline.html, /data-inline-compare[^>]*hidden/);
  assert.match(inline.html, /data-inline-sheet href="#overlegblad\?item=a"\s*>Open mijn overlegblad \(1\)/);
  assert.match(inline.html, /<span\s*>Kies nog een/);
  choose(1, true);
  assert.equal(inline.id, 'b');
  assert.match(inline.html, /data-inline-compare href="#vergelijken\?item=a&amp;item=b"\s*>/);
  assert.match(inline.html, /data-inline-sheet href="#overlegblad\?item=a&amp;item=b"\s*>/);
  inline.onclick({target: {closest: () => true}});
  assert.deepEqual({...history.state.atlasResults}, {route, shown: 48, y: 800, focusId: 'b', focusControl: 'pick'});
  choose(1, false);
  assert.equal(inline.id, 'b');
  assert.match(inline.html, /data-inline-compare[^>]*hidden/);
  assert.match(inline.html, /Open mijn overlegblad \(1\)/);
  choose(0, false);
  assert.equal(inline, null);
  assert.equal(summary.hidden, true);
});

test('the tool guide contrasts two published teaching situations, preserves source limits and keeps decisions on the page', () => {
  const ids = ['aigo-transcribe-tool', 'aigo-dicteermachine'];
  const tools = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/records.json'), 'utf8')).filter(item => ids.includes(item.id));
  assert.equal(tools.length, 2);
  function render(records) {
    const choices = {}, feedback = {};
    const main = {querySelector:selector => selector === 'fieldset' ? choices : feedback};
    const api = load(records, '#toolkeuze', {document: {querySelector:selector => selector === 'main' ? main : null}});
    api.renderToolChoice();
    return {html:main.innerHTML, choose:index => { choices.onchange({target:{value:String(index)}}); return feedback.textContent; }};
  }
  const guide = render(tools);
  assert.match(guide.html, /<header>[\s\S]+welke opnames u mag verwerken en waar u het transcript mag bewaren\. <a href="#pilotbesluit">Open het besluitblad en de handreikingen<\/a>[\s\S]+<\/header>[\s\S]+Een bestaande opname uitschrijven/);
  assert.match(guide.html, /Een bestaande opname uitschrijven[\s\S]+Tijdens het spreken een concept schrijven/);
  assert.match(guide.html, /#vergelijken\?item=aigo-transcribe-tool&amp;item=aigo-dicteermachine/);
  assert.match(guide.html, /#zoeken\?type=software/);
  assert.match(guide.html, /minimumleeftijd en ondersteuning van schermlezers[\s\S]+niet vastgesteld/);
  assert.match(guide.html, /privacywerking en de effecten op leren niet onafhankelijk getoetst/);
  assert.match(guide.html, /datetime="2026-12-14"/);
  assert.match(guide.html, /click to browse/);
  assert.match(guide.html, /Start dicteren/);
  for (const card of guide.html.matchAll(/<article[^>]*>([\s\S]*?)<\/article>/g)) {
    assert.match(card[1], /Leshandeling[\s\S]+Gratis · Publiek toegankelijk[\s\S]+Gegevens en privacy[\s\S]+Toegankelijkheid/);
    assert.match(card[1], /https:\/\/github\.com\/AIgovernanceofficer\/[\w-]+#readme/);
  }
  assert.doesNotMatch(guide.html, /data-atlas-usage|<iframe|<audio|<input type="file"/);
  assert.match(guide.choose(0), /leerdoel/);
  assert.match(guide.choose(1), /fictieve oefenzin/);
  assert.match(guide.choose(2), /passage als tekst/);
  const limited = render([{...tools[0],publicationExclusion:{reason:'private'}}, {...tools[1],costType:'unknown'}]);
  assert.doesNotMatch(limited.html, /#vergelijken|Transcribe-tool/);
  assert.match(limited.html, /Kosten onbekend/);
  assert.match(render([]).html, /momenteel niet beschikbaar/);
});

function compareAt(data, hash, sessionValues = {}) {
  const location = {hash, href: 'http://localhost/?voorbeeld=1' + hash};
  const stored = new Map(Object.entries(sessionValues));
  const nodes = new Map();
  function control(selector) {
    if (!nodes.has(selector)) nodes.set(selector, {checked: hash.includes('verschillen=1')});
    return nodes.get(selector);
  }
  const knownRows = [{hidden:false}];
  const main = {querySelector:control, querySelectorAll:selector => selector === '[data-compare-equal]' ? knownRows : []};
  const clipboard = {text:'', async writeText(value) { this.text = value; }};
  const api = load(data.records, hash, {
    window:{ATLAS_RECORDS:data}, location, document:{querySelector:selector => selector === 'main' ? main : control(selector)},
    sessionStorage:{getItem:key => stored.get(key), setItem:(key, value) => stored.set(key, value)},
    history:{replaceState:(_state, _title, value) => { location.hash = value; }}, navigator:{clipboard}
  });
  api.renderComparison();
  return {main, control, knownRows, stored, clipboard, location};
}

test('comparison links resolve public selections in order, keep unknowns and source links visible', () => {
  const a = {...record('a', null, 'A & B'), sectors:['VO', 'MBO'], language:['en', 'nl'], costType:'unknown', accessType:'public'};
  const b = {...record('b'), sectors:['MBO', 'VO'], language:['nl', 'en'], costType:'unknown', accessType:'registration_required'};
  const unavailable = {...record('private'), publicationExclusion:{reason:'niet publiek'}};
  const data = {records:[a,b,unavailable], metadata:{recordRedirects:{old:'a'}}};
  const view = compareAt(data, '#vergelijken?item=b&item=private&item=old&item=a&verschillen=1');
  const html = view.main.innerHTML;
  assert.ok(html.includes('U vergelijkt 2 vermeldingen'));
  assert.ok(html.indexOf('href="#item/b"') < html.indexOf('href="#item/a"'));
  assert.ok(html.includes('A &amp; B') && html.includes('niet meer in de publieke Atlas'));
  assert.ok(!html.includes('example.org/private'));
  assert.match(html, /<tr data-compare-equal hidden><th scope="row">Sector/);
  assert.match(html, /<tr data-compare-equal hidden><th scope="row">Taal/);
  assert.match(html, /<tr><th scope="row">Kosten<\/th><td>Kosten onbekend<\/td><td>Kosten onbekend/);
  assert.match(html, /<tr><th scope="row">Toegang<\/th><td>Registratie nodig<\/td><td>Publiek toegankelijk/);
  assert.match(html, /<tr><th scope="row">Officiële bron/);
  assert.ok(html.includes('https://example.org/a') && html.includes('https://example.org/b'));
  assert.ok(html.includes('#overlegblad?item=b&amp;item=a'));
});

test('a personal comparison becomes shareable on fresh load and preserves the chosen view', async () => {
  const data = {records:['a','b','c'].map(id => record(id)), metadata:{}};
  const values = {'atlas.sheetPicks':'item=c&item=a&item=b','atlas.compareSearch':'#zoeken?sector=HBO'};
  const view = compareAt(data, '#vergelijken', values);
  assert.equal(view.location.hash, '#vergelijken?item=c&item=a&item=b');
  assert.ok(view.main.innerHTML.includes('compare-many'));
  assert.ok(view.main.innerHTML.includes('href="#zoeken?sector=HBO"'));
  const toggle = view.control('#compare-differences');
  toggle.checked = true;
  toggle.onchange();
  assert.equal(view.knownRows[0].hidden, true);
  await view.control('[data-share-comparison]').onclick();
  const url = new URL(view.clipboard.text);
  assert.equal(url.origin + url.pathname, 'https://aionderwijsatlas.nl/');
  assert.equal(url.hash, '#vergelijken?item=c&item=a&item=b&verschillen=1');
  assert.ok(compareAt(data, url.hash).main.innerHTML.includes('U vergelijkt 3 vermeldingen'));
  toggle.checked = false;
  toggle.onchange();
  assert.equal(view.knownRows[0].hidden, false);
  assert.ok(!view.location.hash.includes('verschillen=1'));
});

test('a recipient can add shared public items to their own picks and read reuse terms on the comparison and sheet', () => {
  const first = {...record('a'), offerCategory:'materials', license:'Naamsvermelding & delen',
    sourceUrls:[{url:'https://example.org/licentie', label:'Licentie bij de maker', sourceType:'official'}]};
  const second = {...record('b'), offerCategory:'materials'};
  const data = {records:[first, second, record('local')], metadata:{}};
  const href = '#vergelijken?item=a&item=b&verschillen=1';
  const view = compareAt(data, href, {'atlas.sheetPicks':'item=local&item=b'});
  const rights = view.main.innerHTML.match(/<tr><th scope="row">Mag ik dit aanpassen of delen\?<\/th>(.*?)<\/tr>/)[1];
  const sheet = load(data.records, href.replace('vergelijken', 'overlegblad')).meetingSheetMarkup();
  for (const html of [rights, sheet]) {
    assert.ok(html.includes('Naamsvermelding &amp; delen'));
    assert.ok(html.includes('https://example.org/licentie'));
    assert.ok(html.includes('geen gebruiksvoorwaarden vastgelegd'));
  }
  assert.equal(view.stored.get('atlas.sheetPicks'), 'item=local&item=b');
  view.control('[data-comparison-choose]').onclick();
  assert.equal(view.stored.get('atlas.sheetPicks'), 'item=local&item=b&item=a');
  assert.equal(view.location.hash, href);
});

test('incomplete and outdated links let visitors continue choosing without silently changing their own selection', () => {
  const data = {records:[record('local'), record('a')], metadata:{}};
  const view = compareAt(data, '#vergelijken?item=removed&item=a', {'atlas.sheetPicks':'item=local'});
  assert.ok(view.main.innerHTML.includes('Kies een tweede vermelding'));
  assert.ok(!view.main.innerHTML.includes('<table'));
  assert.equal(view.stored.get('atlas.sheetPicks'), 'item=local');
  view.control('[data-comparison-choose]').onclick();
  assert.equal(view.stored.get('atlas.sheetPicks'), 'item=local&item=a');
  const empty = compareAt(data, '#vergelijken?item=removed', {'atlas.sheetPicks':'item=local&item=a'});
  assert.ok(!empty.main.innerHTML.includes('<table'));
  assert.ok(empty.main.innerHTML.includes('Kies aanbod om te vergelijken'));
});

test('themed results and meeting sheets both include every matching record', () => {
  const matching = Array.from({ length: 5 }, (_, index) => record(`meeting-${index}`, null, `Overlegitem ${index}`));
  const excluded = { ...record('excluded-sheet-item', null), publicationExclusion: { reason: 'Outside public scope', decidedOn: '2026-09-01' } };
  const unverified = { ...record('unverified-sheet-item', null), verificationStatus: 'needs_review' };
  const differentTheme = { ...record('different-theme', null), themes: ['Onderzoek'], description: 'Onderzoeksprogramma' };
  const api = load([...matching, excluded, unverified, differentTheme], '#zoeken?theme=Privacy%20en%20AVG');
  assert.equal([...api.resultsMarkup().matchAll(/<article class="result-card"/g)].length, 5, 'The full matching catalogue remains visible');
  const html = api.meetingSheetMarkup();
  for (const item of matching) {
    assert.ok(html.includes(item.title));
    assert.ok(html.includes(item.sourceUrls[0].url));
    assert.ok(html.includes(`https://aionderwijsatlas.nl/aanbod/${item.id}/`));
  }
  for (const item of [excluded, unverified, differentTheme]) assert.ok(!html.includes(item.id));
  assert.ok(!/2099|Broncontrole|Waarom zie ik dit/.test(html));
});

test('meeting sheets preserve chronological ordering, complete criteria and current filter membership', () => {
  const shared = { providerName: 'Onderzoek & Opleiding', geographicScope: 'Nederland', accessType: 'registration_required' };
  const oldest = { ...record('meeting-old', '2001-02-03', 'Oudste vermelding'), ...shared };
  const newest = { ...record('meeting-new', '2020-05-06', 'Nieuwste vermelding'), ...shared };
  const undated = { ...record('meeting-undated', null, 'Ongedateerde vermelding'), ...shared };
  const otherSector = { ...record('meeting-other-sector', '2021-01-01', 'Verkeerde sector'), ...shared, sectors: ['PO'] };
  const params = new URLSearchParams({ q: 'privacy', theme: 'Privacy en AVG', audience: 'Docenten', sector: 'HBO',
    status: 'Direct beschikbaar', geography: 'Nederland', organization: shared.providerName, access: 'Registratie nodig', sort: 'published' });
  const api = load([oldest, undated, otherSector, newest], `#zoeken?${params}`);
  const html = api.meetingSheetMarkup();
  assert.ok(html.indexOf(newest.title) < html.indexOf(oldest.title));
  assert.ok(html.indexOf(oldest.title) < html.indexOf(undated.title));
  assert.ok(!html.includes(otherSector.title));
  const criteria = html.match(/<dl\b[^>]*class="[^"]*\bmeeting-criteria\b[^"]*"[^>]*>([\s\S]*?)<\/dl>/)?.[1];
  assert.ok(criteria, 'The printable search context must be a distinct criteria list');
  for (const value of ['privacy', 'Privacy en AVG', 'Docenten', 'HBO', 'Direct beschikbaar', 'Nederland', 'Onderzoek &amp; Opleiding', 'Registratie nodig']) {
    assert.ok(criteria.includes(value), `Print criteria must retain ${value}, including choices after the first four`);
  }
  api.setState({ ...api.getState(), sort: 'published-oldest' });
  const ascending = api.meetingSheetMarkup();
  assert.ok(ascending.indexOf(oldest.title) < ascending.indexOf(newest.title));
  assert.ok(ascending.indexOf(newest.title) < ascending.indexOf(undated.title));
});

test('no saving controls remain on cards or results; contributions are visible', () => {
  const item = record('example', '2026-09-03');
  const api = load([item], '#zoeken?sort=published');
  for (const html of [api.simpleCard(item), api.teaserCard(item), api.resultsMarkup()]) {
    assert.ok(!/data-favorite|data-save-search|Bewaar/.test(html));
  }
  assert.ok(api.resultsMarkup().includes('Aanbod toevoegen of feedback geven'));
  assert.ok(api.contributionPrompt().includes('href="#bijdragen"'));
});

test('each contribution opens the account-free form and corrections retain the public item ID', () => {
  const api = load();
  const item = record('item-with-id', null, 'Naam & uitleg? #test');
  for (const kind of ['material', 'addition', 'correction', 'feedback']) {
    const url = new URL(api.contributionFormUrl(kind, item));
    assert.equal(url.origin, 'https://ai-onderwijs-atlas-inzenden.ecmw.chatgpt.site');
    assert.equal(url.searchParams.get('soort'), kind);
    assert.equal(url.searchParams.get('item'), kind === 'correction' ? item.id : null);
    assert.equal(url.searchParams.toString().includes('Naam'), false);
  }
  assert.equal(new URL(api.contributionFormUrl('correction')).searchParams.has('item'), false);
});

test('funding task appears under help and reuses existing subsidy and call filters', () => {
  const data = [
    { ...record('grant'), legacyType: 'Subsidie', sectors: ['PO'] },
    { ...record('call'), legacyType: 'Call', status: 'open_call' },
    record('guidance')
  ];
  const api = load(data);
  const html = api.homeFilterPanel([]);
  const help = html.split('Waar zoekt u hulp bij?</summary>')[1].split('</details>')[0];
  assert.ok(help.includes('Subsidies en calls vinden'));
  assert.ok(help.includes('name="type" value="Subsidie of call,Subsidie"'));
  assert.ok(html.includes('value="Subsidie of call"'));
  assert.ok(html.includes('value="Subsidie"'));
  assert.ok(!html.includes('value="Subsidies"'));
  assert.deepEqual(Array.from(api.recordsForCriteria({ type:'Subsidie of call,Subsidie' }), r=>r.id), ['grant','call']);
  assert.deepEqual(Array.from(api.recordsForCriteria({ type:'Subsidie of call,Subsidie', sector:'HBO', status:'Open voor aanvragen' }), r=>r.id), ['call']);
});

test('suggested counts use exactly the linked criteria and exclude filtered-out records', () => {
  const data = [record('hbo'), { ...record('po-a'), sectors:['PO'] },
    { ...record('po-b'), sectors:['PO'] }, { ...record('researcher'), sectors:['PO'], audiences:['Onderzoekers'] }];
  const api = load(data, '#zoeken?sector=PO&audience=Docenten&sort=published');
  const before = JSON.stringify(api.getState());
  const sections = api.suggestionData('privacy');
  assert.ok(sections.length > 0);
  for (const item of sections.flatMap(section=>section.items)) {
    if (item.href.startsWith('#zoeken')) {
      const criteria = Object.fromEntries(new URLSearchParams(item.href.split('?')[1]));
      assert.equal(criteria.sector, 'PO');
      assert.equal(criteria.audience, 'Docenten');
      assert.equal(criteria.sort, 'published');
      const count = api.recordsForCriteria(criteria).length;
      assert.ok(count > 0);
      assert.equal(item.count, count);
    } else assert.ok(['#item/po-a','#item/po-b'].includes(item.href));
  }
  assert.equal(JSON.stringify(api.getState()),before);
});

test('the practice guide connects each teaching stage to published material and real task pages', () => {
  const dataWindow = {};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'data', 'data-v2.js'), 'utf8'), {window:dataWindow});
  const records = dataWindow.ATLAS_RECORDS.records;
  const main = {querySelectorAll:() => []};
  const api = load(records, '#praktijkgids', {document:{querySelector:selector => selector === 'main' ? main : null}});
  api.renderPracticeGuide();
  assert.match(main.innerHTML, /<h1 tabindex="-1">Hulp bij AI-vragen<\/h1>/);
  const groups = Array.from(main.innerHTML.matchAll(/<section class="guide-group"><h2>([^<]+)<\/h2>/g), m => m[1]);
  assert.deepEqual(groups, ['Les en toetsing', 'AI op school', 'Onderzoek en financiering']);
  const questions = Array.from(main.innerHTML.matchAll(/<a class="practice-link" href="([^"]+)"><strong>([^<]+)<\/strong><span>([^<]+)<\/span>/g));
  assert.equal(questions.length, 12);
  assert.equal(new Set(questions.map(m => m[1])).size, 12);
  assert.ok(questions.every(m => m[2].endsWith('?')));
  assert.match(questions.find(m => m[1].startsWith('#notulen-controleren'))[3], /fictief overleg/);
  assert.match(questions.find(m => m[1] === '#item/microsoft-hax-workbook')[3], /richtlijnen 8 en 9/);
  assert.match(questions.find(m => m[1] === '#item/data-maatschappij-data-collection-bias-assessment')[3], /pagina 8.*pagina 9/);
  assert.match(questions.find(m => m[1] === 'thema/ai-en-toetsing/')[3], /Vergelijk drie bronnen/);
  assert.match(questions.find(m => m[1] === '#toetsafspraak?van=praktijkgids')[3], /Maak een toetsafspraak/);
  const ids = new Set(records.map(record => record.id));
  assert.ok(main.innerHTML.includes('href="lesmateriaal/#selectie?gebruik=klas&amp;minuten=15&amp;toon=resultaten"'));
  const linkedIds = Array.from(main.innerHTML.matchAll(/href="#item\/([^"]+)"/g), match => match[1]);
  for (const id of linkedIds) assert.ok(ids.has(id), id);
  for (const id of ['digiduck-ai-lespakket-groep-7-8','stanford-craft-ai-ecosystemen','mbo-mediawijs-open-ai-leermaterialen','vu-ai-wijs-informatie-zoeken-beoordelen-2026']) {
    assert.ok(linkedIds.includes(id), id);
  }
  for (const href of ['lesmateriaal/', '#toetsafspraak?van=praktijkgids', '#toolkeuze?van=praktijkgids', '#regels-in-de-praktijk?van=praktijkgids', '#wat-werkt?van=praktijkgids']) {
    assert.ok(main.innerHTML.includes(`href="${href}"`), href);
  }
});

test('help preserves a way back when switching between announced and open calls', () => {
  const grant = {...record('grant'), recordType:'funding_call', legacyType:'Call', status:'open_call'};
  const query = '#zoeken?type=Subsidie+of+call%2CSubsidie';
  const page = hash => load([grant], hash).resultsMarkup();
  const help = page(query + '&van=praktijkgids');
  assert.match(help, /href="#praktijkgids" data-guide-back/);
  const open = help.match(/<a href="([^"]+)"[^>]*>Open \(1\)/);
  assert.ok(open);
  const link = open[1].replaceAll('&amp;', '&');
  assert.equal(new URLSearchParams(link.split('?')[1]).get('van'), 'praktijkgids');
  assert.match(page(link), /href="#praktijkgids" data-guide-back/);
  assert.doesNotMatch(page(query), /data-guide-back/);
});

test('help only links to resources available in this edition', () => {
  const main = {querySelectorAll:() => []};
  const api = load([], '#praktijkgids', {document:{querySelector:() => main}});
  api.renderPracticeGuide();
  assert.doesNotMatch(main.innerHTML, /#item\/(microsoft-hax-workbook|data-maatschappij-data-collection-bias-assessment)/);
  assert.equal(main.innerHTML.match(/class="practice-link"/g).length, 10);
});

test('students can copy each edited assignment template and recover when their clipboard is unavailable', async () => {
  const panels = [new Map(), new Map()].map(controls => ({querySelector(selector) {
    if (!controls.has(selector)) controls.set(selector, {isConnected:true, focus() {}, select() { this.selected = true; }});
    return controls.get(selector);
  }}));
  const main = {querySelector:() => null, querySelectorAll:() => panels};
  const copied = [];
  const clipboard = {writeText: async value => copied.push(value)};
  const api = load([], '#ai-bij-mijn-opdracht?stap=vermelden', {
    document:{querySelector:() => main}, navigator:{clipboard},
    sessionStorage:{getItem:() => '#zoeken?sector=MBO&q=ChatGPT'}
  });
  api.renderStudentAssignment();
  assert.match(main.innerHTML, /href="#zoeken\?sector=MBO&amp;q=ChatGPT"/);
  assert.match(main.innerHTML, /name="student-situatie" open><summary>Hoe vermeld ik dat ik AI heb gebruikt/);
  for (const [index, panel] of panels.entries()) {
    const draft = panel.querySelector('textarea'), button = panel.querySelector('button');
    draft.value = 'Eigen tekst ' + index;
    draft.oninput();
    assert.equal(button.disabled, false);
    await button.onclick();
  }
  assert.deepEqual(copied, ['Eigen tekst 0', 'Eigen tekst 1']);
  clipboard.writeText = async () => { throw Error('clipboard blocked'); };
  const panel = panels[1], fallback = panel.querySelector('.lesson-copy');
  await panel.querySelector('button').onclick();
  assert.equal(fallback.value, 'Eigen tekst 1');
  assert.ok(fallback.selected && !fallback.hidden);
  panel.querySelector('textarea').value = ' ';
  panel.querySelector('textarea').oninput();
  assert.ok(panel.querySelector('button').disabled && fallback.hidden);
  assert.equal(panels[0].querySelector('button').disabled, false);
});

test('minute-taking practice copies the visitor’s own corrections and keeps an editable answer when the clipboard is blocked', async () => {
  const controls = new Map();
  const main = {querySelector(key) {
    if (!controls.has(key)) controls.set(key, {isConnected:true, focus() {}, select() {}});
    return controls.get(key);
  }};
  const copied = [];
  const clipboard = {writeText: async value => { copied.push(value); }};
  const api = load([], '#notulen-controleren?van=praktijkgids', {document:{querySelector:() => main}, navigator:{clipboard}});
  api.renderMinutesCheck();
  assert.match(main.innerHTML, /href="#praktijkgids">Terug naar Hulp bij AI-vragen/);
  assert.match(main.innerHTML, /data-minutes-copy disabled/);
  const answer = controls.get('#minutes-answer'), copy = controls.get('[data-minutes-copy]');
  const fallback = controls.get('.lesson-copy');
  answer.value = '   ';
  answer.oninput();
  assert.ok(copy.disabled);
  answer.value = 'Besloten: op school. De datum staat nog open.';
  answer.oninput();
  assert.equal(copy.disabled, false);
  await copy.onclick();
  assert.deepEqual(copied, [answer.value]);
  clipboard.writeText = async () => {throw Error('blocked');};
  await copy.onclick();
  assert.equal(fallback.value, answer.value);
  assert.equal(fallback.hidden, false);
  answer.value = '';
  answer.oninput();
  assert.ok(copy.disabled && fallback.hidden);
});

test('the selected support role can start minute-taking practice without guessing a search term', () => {
  const support = '#zoeken?audience=Ondersteunend+personeel&sector=MBO';
  assert.match(load([], support).resultsMarkup(), /class="practice-link" data-question-route href="#notulen-controleren"/);
  for (const selection of [support + '&language=en', support + '&vak=Biologie', '#zoeken?audience=Leerlingen', '#zoeken']) {
    assert.doesNotMatch(load([], selection).resultsMarkup(), /class="practice-link" data-question-route href="#notulen-controleren"/);
  }
});

test('comparing AI tools is reachable directly from the search box', () => {
  const api = load([], '#zoeken?sector=VO&vak=Biologie');
  for (const query of ['AI-tools vergelijken', 'Welke AI-toepassing past bij mijn les?']) {
    api.setState(api.criteriaForQuery(query));
    assert.equal(api.suggestionData(query)[0].items[0].href, '#toolkeuze');
    assert.match(api.resultsMarkup(), /data-question-route href="#toolkeuze"/);
    assert.equal(api.getState().vak, 'Biologie');
  }
});

test('worksheet routes help with preparation queries without counting worksheets as catalogue records', () => {
  const exercises = '#werkblad-oefenvragen', biology = '#werkblad-biologiepracticum';
  for (const [query, href, filters] of [
    ['tijd besparen', exercises], ['Hoe kan ik als docent tijd besparen bij mijn les?', exercises],
    ['lesvoorbereiding', exercises], ['oefenvragen maken', exercises], ['Hoe maak ik quizvragen?', exercises],
    ['biologie practicum', biology], ['Hoe bereid ik een practicum voor biologie voor?', biology],
    ['practicum', biology, 'sector=VO&vak=Biologie&type=materials'], ['kiemproef', biology]
  ]) {
    const api = load([], '#zoeken?' + (filters || ''));
    assert.equal(api.suggestionData(query)[0].items[0].href, href, query);
    api.setState(api.criteriaForQuery(query));
    assert.equal(api.recordsForCriteria(api.getState()).length, 0, query);
    const html = api.resultsMarkup();
    assert.ok(html.includes(`data-question-route href="${href}"`), query);
    assert.match(html, /1 werkblad voor ‘/);
    assert.match(html, /data-atlas-search-hits/);
    assert.doesNotMatch(html, /data-atlas-empty-search/);
    assert.match(api.catalogFilterPanel([], [], []), /class="apply btn">Toon 1 werkblad</);
    assert.match(html, /Geen andere treffers in de catalogus/);
    assert.doesNotMatch(html, /0 resultaten voor|Uw zoekopdracht levert/);
  }
});

test('worksheet links from search and lesson navigation follow the chosen subject, sector and material filters', () => {
  const exercises = '#werkblad-oefenvragen', biology = '#werkblad-biologiepracticum';
  for (const [query, filters] of [
    ['biologie practicum', 'sector=MBO'], ['biologie practicum', 'vak=Geschiedenis'],
    ['practicum', 'vak=Scheikunde'], ['biologie practicum voor hoger onderwijs', ''],
    ['tijd besparen bij de administratie', ''], ['training oefenvragen', ''], ['oefenvragen', 'type=Training'],
    ['tijd besparen', 'language=en'], ['tijd besparen', 'organization=Voorbeeld']
  ]) {
    const api = load([], '#zoeken?' + filters);
    const options = api.suggestionData(query).flatMap(section => section.items);
    assert.ok(!options.some(option => option.href.startsWith('#werkblad-')), query + ' / ' + filters);
    api.setState(api.criteriaForQuery(query));
    assert.doesNotMatch(api.resultsMarkup(), /data-question-route href="#werkblad-/, query + ' / ' + filters);
  }
  const lesson = filters => load([], '#zoeken?q=les&type=materials&' + filters).resultsMarkup();
  const vo = lesson('sector=VO&vak=Biologie'), mbo = lesson('sector=MBO&vak=Nederlands');
  assert.ok(!vo.includes(`data-question-route href="${exercises}"`));
  assert.ok(vo.includes(`data-question-route href="${biology}"`));
  assert.ok(!mbo.includes(`data-question-route href="${exercises}"`));
  assert.ok(lesson('vak=Rekenen').includes(`data-question-route href="${exercises}"`));
  assert.match(mbo, /href="lesmateriaal\/#selectie\?sector=MBO&amp;vak=Nederlands"/);
  assert.match(lesson('sector=MBO,VO&vak=Nederlands'), /href="lesmateriaal\/#selectie\?sector=MBO%2CVO&amp;vak=Nederlands"/);
  assert.match(lesson('sector=VO&vak=Biologie,Handel'), /href="lesmateriaal\/#selectie\?sector=VO&amp;vak=Biologie%2CHandel"/);
  assert.match(mbo, /1 werkblad voor ‘les’/);
  assert.equal((mbo.match(/data-question-route href="#werkblad-klantmail"/g) || []).length, 1);
  assert.ok(!mbo.includes(biology));
  const entry = {...record('biology',null,'Een biologie practicum'), subjects:['Biologie']};
  const mixed = load([entry], '#zoeken?q=biologie%20practicum').resultsMarkup();
  assert.match(mixed, /1 resultaat en 1 werkblad voor ‘biologie practicum’/);
  assert.ok(mixed.includes(`data-question-route href="${biology}"`));
  assert.doesNotMatch(mixed, /Geen andere treffers/);
});

test('the customer email worksheet follows mbo lesson intent and keeps conflicting selections out', () => {
  const href = '#werkblad-klantmail';
  for (const [query, filters, expected] of [
    ['klantmail', '', true], ['klantmail controleren', 'vak=Handel', true],
    ['klantmail schrijven mbo', 'vak=Nederlands', true], ['zakelijke e-mail controleren', '', true],
    ['AI-antwoord aan een klant controleren', 'sector=MBO', true],
    ['klantmail middelbaar beroepsonderwijs', '', true],
    ['klantmail voor het hoger onderwijs', '', false], ['klantmail controleren vmbo', '', false],
    ['klantmail schrijven', 'sector=VO', false],
    ['klantmail', 'vak=Biologie', false], ['klantmail', 'type=Training', false],
    ['software voor klantmails', '', false], ['klantmail automatisch versturen', '', false],
    ['hoe werkt mijn mailbox', '', false]
  ]) {
    const api = load([], '#zoeken?' + filters);
    const options = api.suggestionData(query).flatMap(section => section.items);
    assert.equal(options.some(option => option.href === href), expected, query + ' / ' + filters);
    api.setState(api.criteriaForQuery(query));
    assert.equal(api.resultsMarkup().includes(`data-question-route href="${href}"`), expected, query + ' / ' + filters);
  }
  const lesson = filters => load([], '#zoeken?q=les&type=materials&' + filters).resultsMarkup();
  assert.ok(lesson('sector=MBO&vak=Handel').includes(href));
  assert.ok(!lesson('sector=MBO&vak=Geschiedenis').includes(href));
  assert.ok(!lesson('sector=VO&vak=Nederlands').includes(href));
});

test('subject filters find classroom worksheets before a query and retain free-text catalogue matches', () => {
  const recordWithTopic = {...record('vakhandel', null, 'Voorbeeld voor Handel'), sectors:['MBO'], offerCategory:'materials'};
  const customer = 'data-question-route href="#werkblad-klantmail"';
  const logistic = 'data-question-route href="#werkblad-picklijst"';
  const search = params => load([recordWithTopic], '#zoeken?' + params).resultsMarkup();
  const handel = search('sector=MBO&vak=Handel&type=materials');
  assert.ok(handel.includes(customer));
  assert.ok(handel.includes('1 resultaat en 1 werkblad</h2>'));
  assert.ok(!handel.includes(logistic));
  for (const params of ['sector=MBO&vak=Logistiek', 'q=picklijst', 'q=mbo%20logistiek']) {
    const html = search(params);
    assert.ok(html.includes(logistic), params);
    assert.ok(!html.includes(customer), params);
    assert.match(html, /data-atlas-search-hits/);
  }
  for (const params of ['sector=VO&vak=Logistiek', 'sector=MBO&vak=Logistiek&type=Training',
                        'vak=Logistiek&access=Registratie%20nodig', 'sector=MBO&vak=Logistiek&audience=Bestuurders']) {
    assert.ok(!search(params).includes(logistic), params);
  }
  assert.match(search('sector=MBO&vak=Logistiek&q=onjuistezoekterm'), /Toon 1 werkblad zonder zoekterm/);
  assert.ok(!search('').includes(logistic));
});

test('teacher questions offer real routes without silently changing the selected subject or sector', () => {
  const dataWindow = {};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'data', 'data-v2.js'), 'utf8'), {window:dataWindow});
  const records = dataWindow.ATLAS_RECORDS.records;
  const api = load(records, '#zoeken?sector=VO&vak=Biologie&type=materials');
  const q = 'Waar vind ik een les over ecosystemen voor de onderbouw?';
  const criteria = api.criteriaForQuery(q);
  assert.equal(criteria.q, q);
  assert.equal(criteria.sector, 'VO');
  assert.equal(criteria.vak, 'Biologie');
  const option = api.suggestionData(q)[0].items[0];
  const broader = Object.fromEntries(new URLSearchParams(option.href.split('?')[1]));
  assert.deepEqual([broader.q, broader.sector, broader.vak, broader.type], ['ecosystemen', 'VO', 'Biologie', 'materials']);
  const matched = api.recordsForCriteria(broader);
  assert.equal(option.count, matched.length);
  assert.ok(matched.some(r => r.id === 'hhmi-introduction-to-systems' || r.id === 'stanford-craft-ai-ecosystemen'));
  assert.ok(matched.every(r => r.sectors.includes('VO') && r.subjects.includes('Biologie') && r.offerCategory === 'materials'));
  api.setState(criteria);
  assert.match(api.resultsMarkup(), /Bekijk lesmateriaal over ecosystemen/);
  assert.match(api.resultsMarkup(), /of het niveau bij uw klas past/);
  const blocked = load(records, '#zoeken?sector=VO&vak=onbekend-proefvak');
  assert.ok(!blocked.suggestionData(q).flatMap(s => s.items).some(s => s.href.includes('q=ecosystemen')));
  assert.equal(blocked.criteriaForQuery(q).vak, 'onbekend-proefvak');
  const training = load(records, '#zoeken?type=Training');
  assert.ok(!training.suggestionData(q).flatMap(s => s.items).some(s => s.href.includes('q=ecosystemen')));
  assert.equal(load(records).criteriaForQuery('Een biologieles over ecosystemen in het voortgezet onderwijs').vak, 'Biologie');
  assert.equal(blocked.criteriaForQuery('Een biologieles over ecosystemen').vak, 'onbekend-proefvak');
});

test('school privacy and learning-effect questions offer guidance outside the filtered catalogue totals', () => {
  const privacy = {...record('generatieve-ai-en-privacy-hier-moeten-scholen-op-letten'), title:'Generatieve AI en privacy', sectors:['PO', 'VO', 'MBO']};
  const api = load([privacy], '#zoeken?sector=HBO&vak=Econometrie');
  for (const q of ['Mag ik leerlingwerk uploaden naar ChatGPT?', 'Kan ik het werk van mijn studenten delen met AI?', 'privacy leerlinggegevens']) {
    const criteria = api.criteriaForQuery(q);
    api.setState(criteria);
    assert.equal(criteria.q, q);
    assert.equal(api.recordsForCriteria(criteria).length, 0);
    const routes = api.suggestionData(q)[0].items;
    assert.deepEqual(Array.from(routes, item => item.href), ['#regels-in-de-praktijk', '#item/' + privacy.id]);
    assert.match(routes[1].meta, /algemene uitleg voor PO, VO, MBO/);
    assert.match(api.resultsMarkup(), /data-atlas-empty-search/);
    assert.doesNotMatch(api.resultsMarkup(), /geen aantoonbaar werkend alternatief/);
    assert.equal(api.getState().vak, 'Econometrie');
    assert.equal(api.getState().sector, 'HBO');
  }
  for (const q of ['Helpt AI-feedback leerlingen beter te leren?', 'Wat weten we over het effect van feedback door AI?', 'Heeft AI-feedback op leerlingwerk effect?', 'AI-feedback']) {
    api.setState(api.criteriaForQuery(q));
    assert.equal(api.suggestionData(q)[0].items[0].href, '#wat-werkt');
    assert.match(api.resultsMarkup(), /data-question-route href="#wat-werkt"/);
  }
  for (const query of ['feedback geven op de Atlas', 'Hoe bespreek ik leerlingwerk zonder AI?', 'Welke privacyregeling heeft Hogeschool Utrecht?', 'regenwormquantum123', '']) {
    api.setState(api.criteriaForQuery(query));
    assert.doesNotMatch(api.resultsMarkup(), /data-question-route/);
  }
  const withoutRecord = load([]);
  assert.ok(!withoutRecord.suggestionData('leerlingwerk')[0].items.some(item => item.href.startsWith('#item/')));
});

test('an unfamiliar open question can keep its topic and filters on an explicit retry', () => {
  const topic = {...record('speels'), title:'Gamificatie voor docenten', sectors:['VO'], subjects:['Wiskunde']};
  const api = load([topic], '#zoeken?sector=VO&vak=Wiskunde');
  const q = 'Heeft de Atlas iets over gamificatie?';
  api.setState(api.criteriaForQuery(q));
  assert.equal(api.recordsForCriteria(api.getState()).length, 0);
  assert.match(api.resultsMarkup(), /class="alternative" href="[^"]*q=gamificatie[^"]*sector=VO[^"]*vak=Wiskunde/);
  assert.equal(api.getState().q, q);
  api.setState(api.criteriaForQuery('Heeft de Atlas iets over zirconiumblauw?'));
  assert.doesNotMatch(api.resultsMarkup(), /class="alternative"|data-question-route/);
});

test('practice rules distinguish law, school guidance and a specific reuse licence', () => {
  const main = {};
  const api = load([], '#regels-in-de-praktijk', {document:{querySelector:sel => sel === 'main' ? main : null}});
  api.renderPracticeRules();
  assert.match(main.innerHTML, /id="rules-heading"/);
  assert.match(main.innerHTML, /kan een leerling herkenbaar zijn/);
  assert.match(main.innerHTML, /deze toepassing, dit account en dit gebruik/);
  assert.match(main.innerHTML, /eur-lex\.europa\.eu\/eli\/reg\/2016\/679/);
  assert.match(main.innerHTML, /kennisnet\.nl\/artificial-intelligence\/privacy-en-ai-hier-moeten-scholen-op-letten\//);
  assert.match(main.innerHTML, /kennisnet\.nl\/artificial-intelligence\/schoolafspraken-over-het-gebruik-van-generatieve-ai\//);
  assert.match(main.innerHTML, /creativecommons\.org\/licenses\/by\/4\.0\/legalcode\.nl/);
  assert.match(main.innerHTML, /time datetime="2026-11-22"/);
});

test('suggestions and Enter use the same natural-language query interpretation', () => {
  const api=load();
  const criteria=api.criteriaForQuery('ik ben docent en onderzoeker en zoek iets over ai act', {sector:'HBO',sort:'published'});
  assert.equal(criteria.audience,'Docenten,Onderzoekers');
  assert.equal(criteria.theme,'AI Act en wetgeving');
  assert.equal(criteria.sector,'HBO');
  assert.equal(criteria.sort,'published');
});

test('subsidy searches include subsidies and calls even without a financing theme', () => {
  const data=[{...record('grant'),legacyType:'Subsidie'}, {...record('call'),legacyType:'Call'},record('guide')];
  const api=load(data);
  for(const query of ['subsidie','subsidies','call','calls']) {
    const criteria=api.criteriaForQuery(query);
    assert.deepEqual(Array.from(api.recordsForCriteria(criteria),r=>r.id),['grant','call']);
    assert.ok(!criteria.theme);
  }
});

test('retired freshness links keep remaining filters without showing the retired facet', () => {
  const data=[record('hbo'),{...record('po'),sectors:['PO']}];
  for(const suffix of ['','&sector=PO']) {
    const api=load(data,'#zoeken?freshness=Recent%20gecontroleerd'+suffix);
    assert.ok(api.hasIntent());
    assert.equal(api.getState().freshness,undefined);
    assert.ok(!api.filterKeys.includes('freshness'));
    assert.ok(!api.stateHref().includes('freshness'));
    assert.ok(!api.resultsMarkup().includes('Recent gecontroleerd'));
    assert.equal(api.recordsForCriteria(api.getState()).length,suffix?1:2);
  }
});

test('related theme counts represent destinations and retain contextual filters', () => {
  const data=[{...record('po'),sectors:['PO'],themes:['Privacy en AVG','AI Act en wetgeving']},
    {...record('po-law'),sectors:['PO'],themes:['AI Act en wetgeving']},
    {...record('hbo'),themes:['Privacy en AVG','AI Act en wetgeving']}];
  const api=load(data,'#zoeken?theme=Privacy%20en%20AVG&sector=PO&audience=Docenten');
  assert.deepEqual(Array.from(api.relatedThemes('Privacy en AVG'),pair=>Array.from(pair)),[['AI Act en wetgeving',2]]);
  assert.ok(api.resultsMarkup().includes('sector=PO'));
});

test('actual catalogue suggestions have exact counts across roles, sectors and topics', () => {
  const dataWindow={};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'..','data','data-v2.js'),'utf8'),{window:dataWindow});
  let checked=0;
  for(const filters of ['', '&sector=PO&audience=Docenten', '&sector=HBO&audience=Docenten%2COnderzoekers', '&type=Training', '&organization=Kennisnet']) {
    const api=load(dataWindow.ATLAS_RECORDS.records,'#zoeken?sort=published'+filters);
    for(const query of ['privacy','toets','AI Act','SURF','subsidies','training']) {
      const expectedIds = new Set(api.recordsForCriteria(api.criteriaForQuery(query)).map(r=>r.id));
      for(const item of api.suggestionData(query).flatMap(s=>s.items)) {
        if(item.href.startsWith('#zoeken')) {
          const actual=api.recordsForCriteria(Object.fromEntries(new URLSearchParams(item.href.split('?')[1]))).length;
          assert.ok(actual>0);
          assert.equal(item.count,actual,query+' '+filters+' '+item.label);
        } else assert.ok(expectedIds.has(decodeURIComponent(item.href.slice(6))));
        checked++;
      }
    }
  }
  assert.ok(checked>50);
});

test('facet counts omit only their own filter and count each record once', () => {
  const data = [
    { ...record('a'), sectors: ['HBO', 'HBO'], providerName: 'Team A, Team B' },
    { ...record('b'), sectors: ['VO'], providerName: 'Team A, Team B' },
    { ...record('c'), sectors: ['HBO'], providerName: 'Ander' },
    { ...record('d'), sectors: ['PO'], providerName: 'Ander' },
    { ...record('e'), sectors: ['HBO'], providerName: 'Team C' }
  ];
  const api = load(data);
  api.setState({ q: 'privacy', sector: 'HBO,MBO', organization: JSON.stringify(['Team A, Team B', 'Team C']) });
  const sectors = api.facet('sector', 'Sector', ['HBO', 'VO', 'PO']);
  assert.match(sectors, /<span>HBO<\/span><small>2<\/small>/);
  assert.match(sectors, /<span>VO<\/span><small>1<\/small>/);
  assert.match(sectors, /<span>PO<\/span><small>0<\/small>/);
  const providers = api.facet('organization', 'Aanbieder', ['Team A, Team B','Ander']);
  assert.match(providers, /<span>Team A, Team B<\/span><small>1<\/small>/);
  assert.match(providers, /<span>Ander<\/span><small>1<\/small>/);
  api.setState({ q: 'zzzzzz' });
  assert.match(api.facet('sector', 'Sector', ['HBO']), /<span>HBO<\/span><small>0<\/small>/);
});

test('facet options refresh when an open call expires during a browser session', () => {
  let now = Date.parse('2026-11-17T22:59:55Z');
  class Clock extends Date { static now() { return now; } }
  const data = [{ ...record('call'), recordType: 'funding_call', legacyType: 'Call',
    status: 'open_call', applicationDeadline: '2026-11-17' }];
  const api = load(data, '#zoeken', { Date: Clock });
  const statuses = () => api.facet('status', 'Beschikbaarheid', ['Open voor aanvragen', 'Aanvraag gesloten']);
  assert.match(statuses(), /<span>Open voor aanvragen<\/span><small>1<\/small>/);
  now = Date.parse('2026-11-17T23:01:05Z');
  assert.doesNotMatch(statuses(), /<span>Open voor aanvragen<\/span>/);
  assert.match(statuses(), /<span>Aanvraag gesloten<\/span><small>1<\/small>/);
});

test('language can be combined with sector and is preserved in task links and the meeting sheet', () => {
  const data = [
    { ...record('nl'), title: 'Les A', offerCategory: 'materials', language: ['nl'] },
    { ...record('both'), title: 'Les B', offerCategory: 'materials', language: ['nl', 'en'] },
    { ...record('en'), title: 'Les C', offerCategory: 'materials', language: ['en'] },
    { ...record('multilingual'), title: 'Les D', offerCategory: 'materials', language: ['Meertalig'] },
    { ...record('unknown'), title: 'Les E', offerCategory: 'materials' },
    { ...record('po'), title: 'Les F', sectors: ['PO'], offerCategory: 'materials', language: ['nl'] }
  ];
  const api = load(data, '#zoeken?sector=HBO&language=nl');
  const selected = criteria => Array.from(api.recordsForCriteria(criteria), item => item.id);
  assert.deepEqual(selected(api.getState()), ['nl', 'both']);
  assert.deepEqual(selected({ language: 'nl,en', sector: 'HBO' }), ['nl', 'both', 'en']);
  assert.deepEqual(selected({ language: 'Meertalig' }), ['multilingual']);
  assert.deepEqual(selected({ language: 'unknown' }), ['unknown']);
  const filters = api.catalogFilterPanel(['materials'], ['Docenten'], ['Voorbeeld']);
  assert.match(filters, /data-facet="language" value="nl"\s+checked\s*><span>Nederlands<\/span><small>2<\/small>/);
  assert.match(filters, /<span>Engels<\/span><small>2<\/small>/);
  assert.match(api.resultsMarkup(), /class="practice-link" href="[^"]*language=nl[^"]*type=materials/);
  assert.match(api.resultsMarkup(), /data-remove="language\|nl">Nederlands ×/);
  assert.match(api.resultsMarkup(), /<dt>Taal<\/dt><dd>Nederlands, Engels<\/dd>/);
  assert.match(api.meetingSheetMarkup(), /<dt>Taal<\/dt><dd>Nederlands<\/dd>/);
  assert.match(api.stateHref(), /language=nl/);
});

test('a numbered school year cannot displace the lesson topic as the catalogue grows', () => {
  for (const year of ['groep', 'klas', 'leerjaar']) {
    const records = ['Beslisboom maken', 'Beslisboom testen', 'Samen in een ' + year].map((title,i) =>
      ({...record('les-' + i), title, sectors:['PO']}));
    const html = load(records, '#zoeken?sector=PO&q=beslisboom+' + year + '+4').resultsMarkup();
    assert.match(html, /class="alternative" href="[^"]*q=beslisboom&amp;sector=PO"/);
  }
});

test('ordinary Dutch material queries find the maker and preserve sector when broadening', () => {
  const materials = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/data-v2.js'), 'utf8')
    .trim().slice('window.ATLAS_RECORDS='.length, -1)).records;
  const api = load(materials);
  const hits = q => api.recordsForCriteria({q}).map(record => record.id).sort();
  assert.deepEqual(hits('beslisbomen'), hits('beslisboom'));
  assert.ok(hits('beslisboom').includes('codehs-sorting-with-decision-trees'));
  assert.ok(api.recordsForCriteria({q:'AI in een podcast vermelden'}).some(row => row.providerName === 'NPO'));
  const html = load(materials, '#zoeken?sector=PO&q=beslisboom+groep+4').resultsMarkup();
  assert.match(html, /href="(?=[^"]*sector=PO)(?=[^"]*q=beslisboom(?:&amp;|"))[^"]*">Zoek alleen op/);
});

test('teacher questions and short searches find existing materials in all five sectors', () => {
  const materials = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/data-v2.js'), 'utf8')
    .trim().slice('window.ATLAS_RECORDS='.length, -1)).records;
  const api = load(materials);
  const cases = [
    ['PO', 'veiligonline-werkblad-echt-of-nep',
      'Hoe laat ik groep 8 nepfoto’s en nepstemmen herkennen?', 'nepfoto’s herkennen',
      'Hoe kan ik groep 8 nepfoto’s laten herkennen?'],
    ['PO', 'ai-slim-bekeken-het-volgende-woord',
      'Hoe leg ik groep 7 uit hoe een chatbot het volgende woord voorspelt?', 'chatbot volgende woord'],
    ['VO', 'schooltv-nepvideos-en-deepfake',
      'Hoe bespreek ik nepvideo’s en nagemaakte stemmen in de klas?', 'nepfilmpjes',
      'Hoe kan ik leerlingen nepvideo’s en nagemaakte stemmen laten bespreken?'],
    ['VO', 'goethe-hidden-cost-ai-energie-grondstoffen',
      'Les over het stroom- en waterverbruik van AI', 'AI stroomverbruik'],
    ['MBO', 'engineering-fit-ai-beelden-klantbriefing',
      'Hoe laat ik studenten twee AI-plaatjes vergelijken met een klantbriefing?', 'AI-afbeeldingen klantbriefing',
      'Hoe kan ik studenten twee AI-plaatjes laten vergelijken met een klantbriefing?'],
    ['MBO', 'ecbo-reageren-op-gastreviews',
      'Hoe laat ik studenten reageren op een slechte recensie van een restaurantgast?', 'horeca recensies'],
    ['HBO', 'european-ai-tools-ai-bronnen-controleren-oefening',
      'Hoe laat ik studenten cijfers van Eurostat checken?', 'Eurostat cijfers controleren',
      'Hoe kan ik studenten de cijfers van Eurostat laten controleren?'],
    ['HBO', 'eddai-toolbox-klinisch-redeneren',
      'Hoe oefen ik klinisch redeneren met AI bij verpleegkunde?', 'klinisch redeneren'],
    ['WO', 'flair-ai-source-checking-lab',
      'Hoe laat ik studenten checken of de literatuurverwijzingen van AI echt bestaan?', 'verzonnen referenties',
      'Hoe kan ik studenten laten checken of de literatuurverwijzingen van AI echt bestaan?',
      'Hoe controleer ik of de bronnen van AI echt bestaan?'],
    ['WO', 'goettingen-ai-tools-research-disclosure-log',
      'Hoe kunnen studenten hun AI-gebruik bij een scriptie bijhouden?', 'AI logboek scriptie'],
    ['HBO', 'shb-ukb-checklist-genai-content',
      'Hoe beoordeel ik een AI-tekst voor mijn scriptie?'],
    ['MBO', 'ai-zorg-academy-familiegesprek-voorbereiden',
      'Hoe bereid ik een familiegesprek voor met AI?'],
    ['WO', 'cochrane-ai-selectie-literatuuronderzoek',
      'Hoe selecteer ik artikelen met AI voor mijn literatuuronderzoek?'],
    ['MBO', 'capabel-fotograaf-ai-beeld-kledingcampagne',
      'Hoe beoordeel ik een AI-beeld met een klantbriefing?'],
    ['HBO', 'hogeschool-rotterdam-beter-leren-schrijven-met-ai',
      'Hoe kan ik studenten een tekst laten herschrijven met AI-feedback?']
  ];
  for (const [sector, id, ...queries] of cases) {
    for (const q of queries) {
      const state = api.criteriaForQuery(q, {sector, sort:'relevant'});
      assert.equal(state.sector, sector);
      api.setState(state);
      const hits = api.sortRecords(api.recordsForCriteria(state));
      assert.ok(hits.slice(0, 3).some(row => row.id === id), sector + ' / ' + q);
    }
  }
});

test('alternative source-check wording finds the same materials while respecting sector and extra terms', () => {
  const rows = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/data-v2.js'), 'utf8')
    .trim().slice('window.ATLAS_RECORDS='.length, -1)).records;
  const api = load(rows);
  const hits = (query, base = {}) => {
    const state = api.criteriaForQuery(query, {sort:'relevant', ...base});
    api.setState(state);
    return Array.from(api.sortRecords(api.recordsForCriteria(state)), row => row.id);
  };
  const expected = new Set(hits('broncontrole'));
  const exercise = 'european-ai-tools-ai-bronnen-controleren-oefening';
  assert.ok(expected.has(exercise));
  assert.ok(expected.has('wur-citation-log-genai-literatuur'));
  for (const q of ['bronverificatie', 'bronnencontrole', 'bronnen checken', 'bronnen verifiëren',
    'bron-check', 'Hoe verifieer ik bronnen?', 'Hoe kunnen we bronnen controleren?']) {
    assert.deepEqual(new Set(hits(q)), expected, q);
  }
  assert.ok(hits('bronverificatie').slice(0, 3).includes(exercise));
  const filtered = hits('bronverificatie', {sector:'HBO'});
  assert.ok(filtered.slice(0, 3).includes(exercise));
  assert.ok(filtered.every(id => rows.find(row => row.id === id).sectors.includes('HBO')));
  assert.deepEqual(new Set(hits('Hoe verifieer ik bronnen in het hbo?')), new Set(filtered));
  assert.ok(!expected.has('ad-fontes-keuzehulp-handschriftherkenning'));
  assert.ok(!expected.has('ai-zorg-academy-familiegesprek-voorbereiden'));
  assert.ok(hits('Hoe controleer ik of bronnen echt bestaan?').slice(0, 3).includes('flair-ai-source-checking-lab'));
  assert.equal(hits('bronverificatie sterrenkunde').length, 0);

  const params = q => Object.fromEntries(new URLSearchParams(api.lessonDestination(q, {}).href.split('?')[1]));
  assert.deepEqual(params('Les over verificatie van bronnen hbo'), {sector:'HBO', q:'verificatie van bronnen'});
  assert.deepEqual(params('Bronverificatie in het mbo binnen 45 minuten zonder account'),
    {sector:'MBO', q:'bronverificatie zonder account', minuten:'45'});
  assert.deepEqual(params('Werkblad voor bronverificatie in hbo geschiedenis'),
    {sector:'HBO', vak:'Geschiedenis', q:'werkblad bronverificatie'});
});

test('alternative spelling and number find relevant published cards without dropping the remaining words', () => {
  const rows = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/data-v2.js'), 'utf8')
    .trim().slice('window.ATLAS_RECORDS='.length, -1)).records;
  const api = load(rows);
  for (const [q, id] of [
    ['promotiebeurzen voor leraren 2027', 'nwo-promotiebeurs-voor-leraren-2027-i'],
    ['fake news bingo', 'isditwaar-nepnieuwsbingo'],
    ['informatievaardigheid', 'european-ai-tools-ai-bronnen-controleren-oefening'],
    ['beeldcheck', 'mediawijs-hoe-kan-je-beelden-controleren'],
    ['examenregels', 'toetsing-en-generatieve-ai-in-het-voortgezet-onderwijs'],
    ['multiplechoicevragen', 'uantwerpen-genai-meerkeuzevragen'],
    ['multiple choice vragen', 'uantwerpen-genai-meerkeuzevragen']
  ]) {
    const state = api.criteriaForQuery(q, {sort:'relevant'});
    api.setState(state);
    assert.ok(api.sortRecords(api.recordsForCriteria(state)).slice(0, 3).some(r => r.id === id), q);
  }
  const funding = rows.find(row => row.id === 'nwo-promotiebeurs-voor-leraren-2027-i');
  for (const q of ['lerarenbeurs', 'promotiebeurzen voor leraren 2026']) assert.ok(!api.queryMatches(funding, q), q);
  assert.ok(api.queryMatches(record('literacy', null, 'AI-geletterdheid'), 'aigeletterdheid'));
});

test('source checks and multi-word alternatives need evidence for the entire concept', () => {
  const api = load();
  const card = title => ({...record('example', null, title), offerCategory:'materials'});
  for (const title of ['Broncode op fouten controleren', 'Bronvermelding en de toetsen controleren',
    'Feiten controleren', 'Factchecken', 'De bron van het geluid en huiswerk controleren']) {
    assert.ok(!api.queryMatches(card(title), 'bronverificatie'), title);
  }
  assert.ok(!api.queryMatches(card('Fake afbeeldingen in een newsletter'), 'nepnieuws'));
  assert.ok(!api.queryMatches(card('Multiple choice met open vragen'), 'meerkeuzevragen'));
  assert.ok(api.queryMatches(card('Bronnen verifiëren'), 'broncontrole'));
  assert.ok(!api.queryMatches(card('Broncontrole'), 'bronverificatie zonder account'));
  assert.ok(!api.queryMatches(card('Broncontrole'), 'bronverificatie groep 7'));
  assert.ok(!api.queryMatches(card('Broncontrole'), 'bronverificatie voor geschiedenis'));
});

test('teacher tasks keep their meaning with an explicit or typed sector', () => {
  const materials = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/data-v2.js'), 'utf8')
    .trim().slice('window.ATLAS_RECORDS='.length, -1)).records;
  const api = load(materials);
  const hits = (query, sector = '') => {
    const state = api.criteriaForQuery(query, {sector, sort:'relevant'});
    api.setState(state);
    return api.sortRecords(api.recordsForCriteria(state)).map(row => row.id);
  };
  for (const [sector, id, ...queries] of [
    ['PO', 'uk-dfe-ai-education-support-materials', 'bericht aan ouders', 'oudermail'],
    ['VO', 'ai-gesnapt-differentieren', 'Hoe maak ik een tekst makkelijker?', 'tekst vereenvoudigen'],
    ['MBO', 'ai-gesnapt-de-anti-kopieer-opdracht', 'opdracht opnieuw ontwerpen', 'opdracht herontwerpen'],
    ['HBO', 'european-ai-tools-ai-bronnen-controleren-oefening',
      'AI-uitspraak checken aan oorspronkelijke bron', 'Hoe controleer ik een AI-uitspraak aan de oorspronkelijke bron?'],
    ['WO', 'uantwerpen-chatgpt-taalcoach-frans', 'schrijffeedback', 'Hoe geef ik feedback op schrijfwerk?']
  ]) {
    for (const query of queries) {
      assert.ok(hits(query, sector).slice(0, 3).includes(id), sector + ' / ' + query);
      assert.ok(hits(query + ' ' + sector).slice(0, 3).includes(id), query + ' ' + sector);
    }
  }
  const eurostat = 'european-ai-tools-ai-bronnen-controleren-oefening';
  for (const query of ['uitspraak', 'AI-uitspraak oefenen', 'AI-uitspraak checken aan oorspronkelijke bron koken']) {
    assert.ok(!hits(query, 'HBO').includes(eurostat), query);
  }
  assert.ok(!hits('opdracht opnieuw inleveren', 'MBO').includes('ai-gesnapt-de-anti-kopieer-opdracht'));
});

test('complete practical questions surface the relevant source with and without explicit sectors', () => {
  const rows = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/data-v2.js'), 'utf8')
    .trim().slice('window.ATLAS_RECORDS='.length, -1)).records;
  const api = load(rows);
  for (const [sector, id, ...questions] of [
    ['PO', 'ipon-not-rekenen-en-wiskunde-ai',
      'Hoe leer ik kinderen rekenen als AI alles kan uitrekenen?',
      'Hoe leer ik in het po kinderen rekenen als AI alles kan uitrekenen?',
      'Waarom moeten leerlingen nog zelf leren rekenen?'],
    ['VO', 'barend-last-toetsing-in-tijden-van-ai',
      'Hoe beoordeel ik een verslag dat met AI is geschreven?',
      'Hoe beoordeel je een reflectieverslag met AI?',
      'Hoe beoordelen we een verslag dat geschreven is met AI?',
      'Hoe beoordeel ik in het vo een verslag dat door AI werd geschreven?'],
    ['MBO', 'ecio-ai-en-privacy-stagegegevens',
      'Hoe laat ik mbo-studenten AI gebruiken tijdens hun stage?',
      'Hoe kan ik AI gebruiken tijdens mijn stage?'],
    ['WO', 'goettingen-ai-tools-research-disclosure-log',
      'Hoe controleer ik AI-gebruik bij kwalitatief onderzoek?',
      'Hoe controleren we AI-gebruik bij kwalitatief onderzoek?']
  ]) {
    for (const question of questions) {
      for (const base of [{sector}, {}]) {
        const criteria = api.criteriaForQuery(question, base);
        api.setState(criteria);
        const matches = api.sortRecords(api.recordsForCriteria(criteria));
        assert.equal(matches[0]?.id, id, question);
        if (base.sector) assert.ok(matches.every(item => item.sectors.includes(sector)));
      }
    }
  }
});

test('assessment questions distinguish redesign from marking and keep explicit requirements', () => {
  const guide = 'thema/ai-en-toetsing/';
  const api = load([]);
  for (const q of ['Bestaande toets aanpassen vanwege AI',
    'Hoe pas ik mijn hbo-toets aan als studenten ChatGPT gebruiken?',
    'Hoe kan ik in het mbo een toets aanpassen als studenten AI gebruiken?',
    'Hoe pas ik mijn toets aan als studenten ChatGPT gebruiken?']) {
    api.setState({});
    const criteria = api.criteriaForQuery(q, {});
    assert.equal(criteria.q, 'toetsontwerp', q);
    assert.ok(!api.lessonDestination(q, {}), q);
    assert.equal(api.suggestionData(q).flatMap(group => group.items).filter(item => item.href === guide).length, 1, q);
    api.setState(criteria);
    assert.ok(api.resultsMarkup().includes(guide), q);
  }
  for (const q of ['Toetsen nakijken met AI', 'Hoe kijk ik toetsen na met AI?',
    'Hoe pas ik mijn bestaande hbo-toets scheikunde aan vanwege AI?',
    'Hoe pas ik mijn toets aan met ChatGPT?', 'Hoe pas ik een toets aan vanwege AI zonder account?']) {
    api.setState(api.criteriaForQuery(q, {}));
    assert.ok(!api.resultsMarkup().includes(guide), q);
  }
  const filters = {sector:'PO', cost:'paid', language:'Engels'};
  const restricted = api.criteriaForQuery('Bestaande toets aanpassen vanwege AI', filters);
  for (const [key, value] of Object.entries(filters)) assert.equal(restricted[key], value);
  api.setState(restricted);
  assert.ok(!api.resultsMarkup().includes(guide));
});

test('assessment questions find the intended source across sectors without changing who checks what', () => {
  const rows = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/data-v2.js'), 'utf8')
    .trim().slice('window.ATLAS_RECORDS='.length, -1)).records;
  const api = load(rows);
  for (const [sector, id, ...questions] of [
    ['PO', 'whitepaper-nakijken-met-ai-vijf-vragen',
      'Waar moet ik op letten als ik in het basisonderwijs met AI wil nakijken?',
      'Hoe kan ik de toetsen van mijn leerlingen in het primair onderwijs nakijken met AI?'],
    ['VO', 'toetsing-en-generatieve-ai-in-het-voortgezet-onderwijs',
      'Hoe kom ik er bij een werkstuk achter wat een leerling zelf kan als AI is gebruikt?',
      'Hoe kom ik er in het vo bij een werkstuk achter wat een leerling zelf kan als AI is gebruikt?'],
    ['MBO', 'surf-ai-bij-examinering-nakijken',
      'Hoe kijk ik in het mbo een toets na met AI?',
      'Hoe houd ik als mbo-examinator zelf controle als AI een cijfer voorstelt?',
      'Hoe kijk ik in het mbo toetsen na met AI?'],
    ['HBO', 'hva-genai-toetsscan',
      'Hoe controleer ik met mijn hbo-team of onze toets nog bij de leerdoelen past als studenten AI gebruiken?'],
    ['WO', 'uantwerpen-genai-meerkeuzevragen',
      'Hoe maak ik met AI geloofwaardige foute antwoorden voor een meerkeuzevraag op een tentamen?',
      'Hoe maak ik in het wo met AI geloofwaardige foute antwoorden voor een meerkeuzevraag op een tentamen?'],
    ['HBO', 'york-ai-assisted-marking-feedback-human-oversight',
      'Hoe kan ik in het hbo toetsen van mijn studenten met AI nakijken?'],
    ['WO', 'york-ai-assisted-marking-feedback-human-oversight',
      'Hoe kan ik toetsen nakijken met AI in het wo?']
  ]) {
    for (const question of questions) {
      for (const base of [{sector}, {}]) {
        assert.ok(!api.lessonDestination(question, base), question);
        const criteria = api.criteriaForQuery(question, base);
        api.setState(criteria);
        const matches = api.sortRecords(api.recordsForCriteria(criteria));
        assert.equal(matches[0]?.id, id, question);
        if (base.sector) assert.ok(matches.every(item => item.sectors.includes(sector)));
      }
    }
  }
  const checkAnswer = api.criteriaForQuery('Hoe kan ik een AI-antwoord nakijken?', {});
  api.setState(checkAnswer);
  assert.equal(api.sortRecords(api.recordsForCriteria(checkAnswer))[0]?.id, 'vu-accuse-ai-antwoord-nakijken');
  for (const q of ['Hoe kijk ik in het mbo een toets na met AI in het Engels?',
    'Hoe kijk ik in het mbo een toets na met AI voor aardrijkskunde?',
    'Hoe laat ik leerlingen een toets nakijken met AI?']) {
    const criteria = api.criteriaForQuery(q, {});
    assert.ok(!api.recordsForCriteria(criteria).some(item => item.id === 'surf-ai-bij-examinering-nakijken'), q);
  }
});

test('procurement is an optional related search with the same filters, never a supplier verdict', () => {
  const rows = [{...record('inkoop', undefined, 'AI beoordelen voor inkoop'), audiences:['Bestuurders']}];
  const api = load(rows);
  for (const q of ['Hoe beoordeel ik als schoolleider een AI-leverancier?', 'AI-leverancier beoordelen',
    'Hoe beoordelen we AI-leveranciers?']) {
    const state = api.criteriaForQuery(q, {sector:'HBO'});
    api.setState(state);
    if (q.includes('schoolleider')) assert.equal(state.audience, 'Bestuurders');
    assert.equal(api.recordsForCriteria(state).length, 0);
    const href = api.resultsMarkup().match(/class="alternative" href="([^"]+)">Verwant onderwerp/);
    assert.ok(href, q);
    const next = load(rows, href[1].replaceAll('&amp;', '&')).getState();
    assert.equal(next.q, 'AI beoordelen vóór inkoop');
    assert.equal(next.sector, 'HBO');
    assert.equal(next.audience, state.audience || '');
    assert.equal(next.afgeleid, state.afgeleid);
    assert.equal(api.recordsForCriteria(next)[0].id, 'inkoop');
  }
  for (const extra of [{type:'Boek'}, {q:'AI-leverancier beoordelen zonder keurmerk'}]) {
    api.setState({sector:'HBO', q:'AI-leverancier beoordelen', ...extra});
    assert.doesNotMatch(api.resultsMarkup(), /Verwant onderwerp|<strong>zonder<\/strong>/);
  }
  const direct = load([...rows, record('supplier', undefined, 'AI-leverancier beoordelen')], '#zoeken?sector=HBO&q=AI-leverancier+beoordelen');
  assert.doesNotMatch(direct.resultsMarkup(), /Verwant onderwerp/);
  assert.match(direct.resultsMarkup(), /data-record-id="supplier"/);
});

test('question wording preserves constraints, classroom context and the distinction between time and maths', () => {
  const api = load([]);
  const guidance = {...record('lesson', undefined, 'Leerlingen leren rekenen met AI'), audiences:['Leerlingen']};
  const query = 'Hoe leer ik kinderen rekenen met AI';
  assert.ok(api.queryMatches(guidance, query));
  for (const condition of ['zonder computer', 'groep 7', 'in 2027', 'met breuken', 'en procenten', 'niet met een chatbot']) {
    assert.ok(!api.queryMatches(guidance, query + ' ' + condition), condition);
  }
  const other = {...guidance, title:'AI en privacy', description:'De makers rekenen op ongeveer 15 minuten.'};
  for (const q of [query, 'rekenen met AI', 'AI en privacy in de klas', 'Hoe bespreek ik AI met kinderen?']) {
    assert.ok(!api.queryMatches(other, q), q);
  }
  assert.ok(api.queryMatches(other, '15 minuten'));
});

test('lesson questions keep their task when the catalogue extracts a sector or theme', () => {
  const materials = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/data-v2.js'), 'utf8')
    .trim().slice('window.ATLAS_RECORDS='.length, -1)).records;
  const api = load(materials);
  for (const [sector, id, question] of [
    ['PO', 'futurenl-de-computerkunstenaar', 'Hoe kan ik leerlingen in het po een poes laten tekenen?'],
    ['VO', 'schooltv-nepvideos-en-deepfake', 'Hoe bespreek ik in het vo nepvideo’s en nagemaakte stemmen?'],
    ['MBO', 'engineering-fit-ai-beelden-klantbriefing', 'Hoe kan ik studenten in het mbo twee AI-beelden laten vergelijken met een klantbriefing?'],
    ['HBO', 'european-ai-tools-ai-bronnen-controleren-oefening', 'Hoe kan ik studenten in het hbo de cijfers van Eurostat laten controleren?'],
    ['WO', 'flair-ai-source-checking-lab', 'Hoe kunnen we studenten in het wo de literatuurverwijzingen van AI laten controleren?'],
    ['', 'surf-pec-praatplaat-ai-en-privacy', 'Hoe bespreek ik privacy met een praatplaat?'],
    ['', 'surf-pec-fg-gesprekskaart-ai-algoritmen', 'Hoe bespreek ik privacy met de FG?']
  ]) {
    const state = api.criteriaForQuery(question, {});
    if (sector) assert.equal(state.sector, sector);
    else assert.equal(state.theme, 'Privacy en AVG');
    assert.ok(api.recordsForCriteria(state).some(row => row.id === id), question);
  }
  const search = q => api.criteriaForQuery(q, {});
  assert.equal(search('Hoe kan ik studenten in het hbo cijfers laten controleren zonder computer?').q, 'studenten cijfers controleren zonder computer');
  assert.equal(search('Hoe bespreek ik in het vo twee foto’s uit 2025?').q, 'twee foto s uit 2025');
  assert.equal(search('Hoe kan ik in het mbo de keuze aan studenten laten?').q, 'keuze studenten laten');
  assert.equal(search('bespreek privacy met een praatplaat').q, 'bespreek privacy met een praatplaat');
  assert.equal(search('Hoe bespreek ik privacy met een praatplaat?').q, 'praatplaat');
});

test('classroom phrasing keeps conditions, numbers and unrelated catalog searches intact', () => {
  const api = load([]);
  const lesson = title => ({...record('lesson', undefined, title), offerCategory:'materials'});
  const energy = lesson('AI energieverbruik en waterverbruik');
  const question = 'Ik zoek een les over stroom- en waterverbruik van AI';
  assert.ok(api.queryMatches(energy, question));
  assert.ok(!api.queryMatches(lesson('AI energieverbruik'), question));
  assert.ok(!api.queryMatches(lesson('AI waterverbruik'), question));
  assert.ok(!api.queryMatches({...energy, offerCategory:'training'}, question));
  assert.ok(!api.queryMatches(energy, question + ' zonder computer'));
  assert.ok(!api.queryMatches(energy, question + ' 2027'));
  const photos = lesson('Groep 7 nepfoto controleren');
  assert.ok(api.queryMatches(photos, "Hoe leer ik groep 7 nepfoto's herkennen?"));
  assert.ok(api.queryMatches(photos, 'Hoe kan ik groep 7 nepfoto’s leren herkennen?'));
  assert.ok(!api.queryMatches(photos, 'Hoe leer ik groep 8 nepfoto’s herkennen?'));
  assert.ok(!api.queryMatches(photos, 'Hoe leer ik groep 7 nepfoto’s en nepstemmen herkennen?'));
  assert.ok(api.queryMatches(lesson('AI-beelden vergelijken klantbriefing'),
    'Hoe kan ik AI-afbeeldingen vergelijken met de briefing van de klant?'));
  assert.ok(!api.queryMatches(lesson('AI-beelden vergelijken'), 'AI-plaatjes klantbriefing'));
  assert.ok(!api.queryMatches(lesson('Review van een gast'), 'slechte recensie'));
  const task = 'Hoe kan ik groep 7 nepfoto’s laten herkennen';
  assert.ok(api.queryMatches(photos, task));
  assert.ok(!api.queryMatches({...photos, offerCategory:'training'}, task));
  assert.ok(!api.queryMatches(photos, 'nepfoto laten herkennen'));
  assert.ok(!api.queryMatches(photos, task.replace('7', '8')));
  for (const condition of [' zonder computer', ' in 15 minuten', ' zonder account', ' met nepstemmen']) {
    assert.ok(!api.queryMatches(photos, task + condition), condition);
  }
  assert.ok(!api.queryMatches(photos, task.replace('laten', 'niet laten')));
  assert.ok(!api.queryMatches(photos, task.replace('laten herkennen', 'laten beoordelen')));
  const references = lesson('AI literatuurverwijzingen controleren op bestaan');
  assert.ok(api.queryMatches(references, 'Hoe controleer ik of de bronnen van AI echt bestaan?'));
  assert.ok(!api.queryMatches(references, 'Hoe controleer ik bronnen van AI?'));
  assert.ok(!api.queryMatches(lesson('Familiegesprek met AI'), 'Hoe bereid ik een familiegesprek voor met AI?'));
  const practice = 'Hoe kan ik klinisch redeneren oefenen bij verpleegkunde?';
  assert.ok(api.queryMatches(lesson('Werkvormen verpleegkunde klinisch redeneren'), practice));
  assert.ok(!api.queryMatches(lesson('Werkvormen voor het team'), 'oefenen'));
  assert.ok(!api.queryMatches(lesson('Nieuws over klinisch redeneren in de verpleegkunde'), practice));
  assert.ok(!api.queryMatches(lesson('Nieuws over klinisch redeneren'), 'Hoe oefen ik klinisch redeneren?'));
});

test('school subjects and everyday lesson questions find the intended published sources', () => {
  const materials = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/data-v2.js'), 'utf8')
    .trim().slice('window.ATLAS_RECORDS='.length, -1)).records;
  const api = load(materials);
  for (const [id, question, keywords] of [
    ['samen-leren-redeneren-generatieve-ai',
      'Hoe laat ik leerlingen bij Nederlands argumenten over AI bespreken?', 'les Nederlands argumentatie AI'],
    ['hogeschool-rotterdam-beter-leren-schrijven-met-ai',
      'Hoe laat ik studenten bij Nederlands hun tekst herschrijven met AI-feedback?', 'schrijfles Nederlands feedback'],
    ['ozobot-ethieklab-ai-voor-de-rechter',
      'Hoe bespreek ik in de burgerschapsles of een robot eerlijk kiest?', 'burgerschap groep 6 vooroordelen'],
    ['college-mensenrechten-solliciteren-robotrecruiter',
      'Hoe bespreek ik discriminatie bij solliciteren in de burgerschapsles?', 'burgerschapsles sollicitatie'],
    ['lsu-reading-the-flood-archiefbronnen',
      'Hoe laat ik leerlingen bij geschiedenis een oude foto vergelijken met AI?', 'geschiedenisles bronnenonderzoek'],
    ['gtn-sprekerlabels-controleren',
      'Hoe controleer ik bij geschiedenis wie wat zegt in een transcript?', 'geschiedenis transcript sprekers'],
    ['ai-zorg-academy-spraakrapportage-controleren',
      'Hoe laat ik studenten fouten opsporen in een ingesproken zorgverslag?', 'zorgopleiding rapportage controleren'],
    ['siems-world-mag-ai-deze-bestelling-doorzetten',
      'Hoe laat ik studenten bij logistiek een bestelling controleren?', 'logistiek order controleren']
  ]) {
    for (const q of [question, keywords]) {
      const state = api.criteriaForQuery(q, {sort:'relevant'});
      api.setState(state);
      assert.ok(api.sortRecords(api.recordsForCriteria(state)).slice(0, 3).some(row => row.id === id), q);
    }
  }
  const photo = {...record('photo', null, 'Geschiedenis van de foto'), offerCategory:'materials'};
  assert.ok(!api.queryMatches(photo, 'oude foto'));
  assert.ok(!api.queryMatches({...photo, title:'Geschiedenis van het archief'}, 'oude foto'));
});

test('worksheet format and image recognition survive the route from the home page to lessons', () => {
  const api = load([]);
  const params = q => Object.fromEntries(new URLSearchParams(api.lessonDestination(q, {}).href.split('?')[1]));
  assert.deepEqual(params('Werkblad nepnieuws en bronnen checken voor brugklas havo vwo'),
    {sector:'VO', q:'werkblad nepnieuws bronnen checken brugklas havo vwo'});
  assert.equal(api.lessonDestination('Beleidsplan werkblad brugklas havo vwo', {}), undefined);
  const check = params('Opdracht AI-plaatjes herkennen voor groep 7 en 8');
  assert.deepEqual(check, {sector:'PO', q:'ai plaatjes herkennen groep 7 en 8'});
  const lesson = {...record('check'), title:'Nepfoto controleren', offerCategory:'materials',
    description:'Groep 7 en 8 bespreken een met AI gemaakte foto.'};
  assert.ok(api.queryMatches(lesson, check.q));
  assert.ok(api.queryMatches(lesson, 'AI-beelden herkennen'));
  assert.ok(!api.queryMatches(lesson, 'AI-plaatjes maken'));
  assert.ok(!api.queryMatches({...lesson, description:'Groep 7 en 8 vergelijken een foto.'}, check.q));
  assert.ok(!api.queryMatches({...lesson, title:'AI-plaatjes maken'}, check.q));
});

test('assessment searches keep the task and AI but do not require a separate occurrence of met', () => {
  const guidance = {...record('exam'), title:'AI gebruiken bij het nakijken van toetsen', costType:'free',
    language:['nl'], audiences:['Docenten'], sectors:['MBO'], keywords:['examens', 'beoordelen']};
  const api = load([guidance]);
  const hits = q => api.recordsForCriteria(api.criteriaForQuery(q, {})).length;
  for (const q of ['Gratis handreiking toetsen nakijken met AI mbo voor docenten',
    'toetsen nakijken met AI mbo', 'mbo examens beoordelen met AI', 'toetsen nakijken mbo']) {
    assert.equal(hits(q), 1, q);
  }
  for (const q of ['toetsen nakijken met AI mbo voor studenten', 'toetsen nakijken met AI mbo in het Engels',
    'betaalde handreiking toetsen nakijken met AI mbo', 'toetsen nakijken met AI vo',
    'toetsen nakijken zonder AI mbo', 'toetsen nakijken met AI zonder account']) {
    assert.equal(hits(q), 0, q);
  }
  assert.ok(!api.queryMatches({...guidance, title:'Toetsen nakijken'}, 'toetsen nakijken met AI'));
  assert.ok(!api.queryMatches({...guidance, title:'Een boek over nakijken door AI'}, 'boek nakijken met AI'));
  assert.ok(!api.queryMatches({...guidance, title:'Training nakijken door AI'}, 'training nakijken met AI'));
});

test('full teacher requests reach the relevant public material, including after filter extraction', () => {
  const rows = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/data-v2.js'), 'utf8')
    .trim().slice('window.ATLAS_RECORDS='.length, -1)).records;
  const api = load(rows);
  for (const [sector, id, question] of [
    ['PO', 'generation-ai-zelfrijdende-auto-scratch', 'Hoe laat ik basisschoolleerlingen in Scratch een zelfrijdende auto maken?'],
    ['VO', 'stanford-craft-ai-ethiek-muziek', 'Hoe bespreek ik in het voortgezet onderwijs of je met AI de stem van een artiest mag gebruiken?'],
    ['MBO', 'ki-schools-kok-menutekst', 'Ik wil horecastudenten een AI-menutekst op ingrediënten en allergenen laten controleren.'],
    ['MBO', 'ki-schools-kok-menutekst', 'Ik zoek een opdracht voor horecastudenten om een AI-menutekst op ingrediënten en allergenen te controleren.'],
    ['HBO', 'bjet-ai-literacy-teacher-education-rubric-2026', 'Ik wil pabostudenten een AI-lesplan met een rubric beoordelen.'],
    ['HBO', 'bjet-ai-literacy-teacher-education-rubric-2026', 'Hoe kunnen studenten een AI-lesplan met een rubric beoordelen?'],
    ['HBO', 'saxion-sollicitatiegesprek-oefenen', 'Hoe laat ik hbo-studenten in tweetallen een sollicitatiegesprek oefenen met AI-vragen?'],
    ['WO', 'cwik-ai-gebruik-onderzoekslogboek', 'Ik wil promovendi hun AI-gebruik tijdens onderzoek laten vastleggen en verantwoorden.'],
    ['WO', 'uantwerpen-chatgpt-taalcoach-frans', 'Hoe leren wo-studenten de feedback van ChatGPT op hun Franse tekst beoordelen?']
  ]) {
    for (const base of [{}, {sector}]) {
      const guide = api.lessonDestination(question, base);
      const criteria = guide ? Object.fromEntries(new URLSearchParams(guide.href.split('?')[1])) : api.criteriaForQuery(question, base);
      if (base.sector || guide) assert.equal(criteria.sector, sector, question);
      api.setState(criteria);
      assert.equal(api.sortRecords(api.recordsForCriteria(criteria))[0]?.id, id, question);
    }
  }
  const research = api.criteriaForQuery('Ik zoek onderzoek naar leerlingen en studenten', {});
  assert.equal(research.sector, 'Onderzoek');
  const lesson = title => ({...record('lesson', undefined, title), offerCategory:'materials'});
  const menu = 'Ik wil horecastudenten een AI-menu op allergenen laten controleren';
  for (const missing of ['Studenten AI-menu allergenen controleren', 'Horeca AI-menu allergenen controleren',
    'Horeca studenten AI-menu controleren', 'Horeca studenten AI-menu allergenen vertalen']) {
    assert.ok(!api.queryMatches(lesson(missing), menu), missing);
  }
  assert.ok(!api.queryMatches(lesson('Studenten gebruiken kunstmatige intelligentie en AI'),
    'Ik wil kunststudenten AI laten gebruiken'));
});

test('lesson account requirements survive sector questions without dropping time, topic or a second condition', () => {
  const api = load([]);
  const params = q => Object.fromEntries(new URLSearchParams(api.lessonDestination(q, {}).href.split('?')[1]));
  for (const [question, sector, minuten, topic] of [
    ['Ik zoek voor groep 8 een les waarin leerlingen een AI-afbeelding van dieren controleren, zonder leerlingaccount, in 30 minuten.',
      'PO', '30', 'groep 8 leerlingen ai afbeelding dieren controleren'],
    ['Ik zoek voor het vo een les over fake of fact, zonder leerlingaccount, in 10 minuten.',
      'VO', '10', 'fake fact'],
    ['Ik zoek voor het mbo een les over spraakrapportage controleren in 10 minuten zonder studentenaccount.',
      'MBO', '10', 'spraakrapportage controleren'],
    ['Ik zoek voor het hbo een les over ethiek in de zorg in 25 minuten zonder studentenaccount.',
      'HBO', '25', 'ethiek zorg'],
    ['Ik zoek voor het wo een les over selectiebias in trainingsdata in 60 minuten zonder studentenaccount.',
      'WO', '60', 'selectiebias trainingsdata']
  ]) {
    for (const wording of ['zonder account', 'volledig zonder account', 'geen leerlingaccount nodig',
      'zonder een eigen leerling-account', 'zonder studentenaccount', 'geen studentaccounts vereist']) {
      const q = question.replace(/zonder (?:leerling|studenten)account/, wording);
      const scope = /leerling|student/.test(wording) ? 'zonder leerling- of studentenaccount' : 'zonder account';
      assert.deepEqual(params(q), {sector, minuten, q:topic + ' ' + scope}, q);
    }
  }
  const learner = 'zonder leerling- of studentenaccount';
  assert.deepEqual(params('zonder leerlingaccount'), {q:learner});
  assert.deepEqual(params(learner), {q:learner});
  assert.deepEqual(params('po dobbelsteen 45 minuten docentaccount toegestaan maar geen leerlingaccount'),
    {sector:'PO', minuten:'45', q:'dobbelsteen ' + learner});
  assert.equal(params('hbo oorzaak en gevolg zonder account voor studenten').q, 'oorzaak gevolg ' + learner);
  assert.equal(params('mbo zonder leerlingaccount maar een docentaccount is toegestaan').q, learner);
  assert.equal(params('vo zonder leerlingaccount en account').q, 'zonder account');
  assert.match(params('mbo inleveren zonder leerlingaccount').q, /inleveren/);
  assert.match(params('vo met docentaccount verplicht zonder leerlingaccount').q, /docentaccount verplicht/);
  assert.equal(params('vo mediawijsheid zonder computer en leerlingaccounts').q,
    'mediawijsheid zonder computer ' + learner);
  assert.equal(params('vo mediawijsheid zonder AI-account en studentenaccount').q, 'mediawijsheid zonder ai-account ' + learner);
  assert.equal(params('vo mediawijsheid zonder eigen AI-account').q, 'mediawijsheid zonder ai-account');
  assert.match(params('groep 8 dieren zonder leerlingaccount met eigen login verplicht').q, /login verplicht/);
  for (const other of ['wo training selectiebias 60 minuten zonder studentenaccount',
    'wo trainingsdag over trainingsdata zonder account', 'AI-tools zonder leerlingaccount']) {
    assert.ok(!api.lessonDestination(other, {}), other);
  }
});

test('the guide receives the activity, grade and maximum time, even without a sector code', () => {
  const api = load([]);
  const params = q => Object.fromEntries(new URLSearchParams(api.lessonDestination(q, {}).href.split('?')[1]));
  assert.deepEqual(params('Ik zoek voor groep 8 een les waarin leerlingen een AI-afbeelding van dieren controleren, zonder account, in 30 minuten.'),
    {sector:'PO', q:'groep 8 leerlingen ai afbeelding dieren controleren zonder account', minuten:'30'});
  assert.deepEqual(params('Ik zoek een mbo-les van een uur over gezichtsherkenning bij een concert.'),
    {sector:'MBO', q:'gezichtsherkenning concert', minuten:'60'});
  const song = 'Ik wil leerlingen in 45 minuten vergelijken wat zij zelf en een AI aan een songtekst toevoegen en auteursrecht bespreken.';
  for (const [duration, minuten] of [['45 minuten','45'], ['drie kwartier','45'], ['60 min','60'], ['een kwartier','15']]) {
    assert.deepEqual(params(song.replace('45 minuten', duration)),
      {q:'leerlingen vergelijken wat zij zelf ai aan songtekst toevoegen auteursrecht bespreken', minuten});
  }
  for (const time of ['minstens een uur', 'een kwartier tot een uur', 'een uur voorbereiding']) {
    assert.equal(api.lessonDestination(song.replace('45 minuten', time), {}), undefined);
  }
  const long = 'Ik zoek voor mijn leerlingen in het voortgezet onderwijs een les waarin zij vergelijken wat zij zelf en een AI aan een songtekst toevoegen en auteursrecht bespreken, zonder account, in 45 minuten.';
  assert.deepEqual(params(long), {sector:'VO', q:'leerlingen zij vergelijken wat zij zelf ai aan songtekst toevoegen auteursrecht bespreken zonder account', minuten:'45'});
  assert.equal(api.lessonDestination(song, {type:'Training'}), undefined);
});

test('a smartphone without laptops does not imply a lesson without devices', () => {
  const materials = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/data-v2.js'), 'utf8')
    .trim().slice('window.ATLAS_RECORDS='.length, -1)).records;
  const api = load(materials);
  const destination = q => new URLSearchParams(api.lessonDestination(q, {}).href.split('?')[1]);
  const question = 'Ik zoek een praktijkopdracht voor mijn mbo-les digitale geletterdheid waarin studenten zelf een AI-chatbot prompts leren geven. Harde lesvoorwaarde: de opdracht moet uitvoerbaar zijn op een smartphone (geen laptops beschikbaar in het lokaal) en mag maximaal 20 minuten duren.';
  const mobile = destination(question);
  assert.equal(mobile.get('sector'), 'MBO');
  assert.equal(mobile.get('vak'), 'Digitale geletterdheid');
  assert.equal(mobile.get('minuten'), '20');
  assert.match(mobile.get('q'), /smartphone.*geen laptops/);
  assert.doesNotMatch(mobile.get('q'), /zonder computer/);

  const mixed = destination('mbo prompts op de telefoon in 20 minuten zonder account en laptops');
  assert.match(mixed.get('q'), /telefoon.*zonder laptops.*zonder account/);
  assert.doesNotMatch(mixed.get('q'), /zonder computer/);

  const unplugged = destination('mbo digitale geletterdheid 20 min prompts zonder computers of telefoons voor leerlingen');
  assert.match(unplugged.get('q'), /zonder computer/);
  assert.equal(unplugged.get('minuten'), '20');
});

test('multi-part lesson searches preserve level, goal and hard constraints across both entry points', () => {
  const materials = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/data-v2.js'), 'utf8')
    .trim().slice('window.ATLAS_RECORDS='.length, -1)).records;
  const api = load(materials);
  for (const [q, sector, vak, minutes, rest] of [
    ['Lesopdracht over nepbeelden herkennen voor groep 7 en 8', 'PO', null, null, 'nepbeelden herkennen groep 7 en 8'],
    ['Oefening informatievaardigheden en broncheck voor onderbouw havo vwo', 'VO', 'Informatievaardigheden', null, 'broncheck onderbouw havo vwo'],
    ['Lesmateriaal over algoritmische vooroordelen voor mbo ict studenten', 'MBO', null, null, 'algoritmische vooroordelen ict studenten'],
    ['Casus over ai en privacy in de zorg voor verpleegkunde hbo', 'HBO', 'Verpleegkunde', null, 'casus ai privacy zorg'],
    ['Werkvorm over ai bij kwalitatief onderzoek voor wo bachelorstudenten', 'WO', null, null, 'ai kwalitatief onderzoek bachelorstudenten'],
    ['Waar vind ik een les voor het voortgezet onderwijs over waterverbruik van AI?', 'VO', null, null, 'waterverbruik ai'],
    ['Waar kan ik een les over klinisch redeneren voor hbo vinden?', 'HBO', null, null, 'klinisch redeneren'],
    ['Hoe kan ik in het basisonderwijs bij biologie in 30 minuten dieren laten indelen zonder computer?', 'PO', 'Biologie', '30', 'dieren indelen zonder computer'],
    ['Hoe kan ik in het VO bij biologie dieren laten indelen?', 'VO', 'Biologie', null, 'dieren indelen'],
    ['groep 7 digitale geletterdheid algoritmes 30 min zonder computer', 'PO', 'Digitale geletterdheid', '30', 'groep 7 algoritmes zonder computer'],
    ['havo nederlands bronkritiek chatgpt 1 lesuur geen account', 'VO', 'Nederlands', null, 'havo bronkritiek chatgpt zonder account 1 lesuur'],
    ['mbo burgerschap nepnieuws herkennen 20 minuten', 'MBO', 'Burgerschap', '20', 'nepnieuws herkennen'],
    ['hbo verpleegkunde ethiek ai casus 45 min', 'HBO', 'Verpleegkunde', '45', 'ethiek ai casus'],
    ['wo academisch schrijven plagiaat en ai zonder inlog', 'WO', null, null, 'academisch schrijven plagiaat ai zonder account'],
    ['Hoe kan ik in het vo bij biologie in een half uur dieren laten indelen zonder computer?', 'VO', 'Biologie', '30', 'dieren indelen zonder computer'],
    ['mbo logistiek bestelling 15 min zonder account', 'MBO', 'Logistiek', '15', 'bestelling zonder account'],
    ['Ik heb 15 minuten voor een les logistiek in het mbo over een bestelling zonder account', 'MBO', 'Logistiek', '15', 'bestelling zonder account'],
    ['mbo logistiek 15 minuten geen account of computer nodig', 'MBO', 'Logistiek', '15', 'zonder account zonder computer'],
    ['po muziek 30 min zonder computer en account', 'PO', 'Muziek', '30', 'zonder computer zonder account'],
    ['wo informatievaardigheden zonder inloggen', 'WO', 'Informatievaardigheden', null, 'zonder account'],
    ['wo informatievaardigheden Eurostat zonder AI-account binnen 15 minuten', 'WO', 'Informatievaardigheden', '15', 'eurostat zonder ai-account']
  ]) {
    const {href} = api.lessonDestination(q, {});
    const params = new URLSearchParams(href.split('?')[1]);
    assert.deepEqual(['sector','vak','minuten','q'].map(key => params.get(key)), [sector,vak,minutes,rest], q);
    assert.equal(api.suggestionData(q)[0].items[0].href, href + '&toon=resultaten');
  }
  const guideFilters = text => Object.fromEntries(new URLSearchParams(api.lessonDestination(text, {}).href.split('?')[1]));
  for (const question of ['Gratis Engelstalige werkvorm over kwalitatief onderzoek voor wo bachelorstudenten',
    'Werkvorm over kwalitatief onderzoek voor wo bachelorstudenten in het Engels gratis']) {
    assert.deepEqual(guideFilters(question), {sector:'WO', language:'en', cost:'Gratis', q:'kwalitatief onderzoek bachelorstudenten'});
  }
  assert.deepEqual(guideFilters('Les voor het vak Engels in het Nederlands vo'), {sector:'VO', vak:'Engels', language:'nl'});
  const exam = 'AI gebruiken bij nakijken van toetsen in het mbo';
  const dutch = api.criteriaForQuery(exam + ' gratis in het Nederlands', {});
  assert.equal(dutch.q, exam);
  assert.equal(dutch.language, 'nl');
  assert.equal(dutch.cost, 'Gratis');
  const hasGuidance = criteria => api.recordsForCriteria(criteria).some(r => r.id === 'surf-ai-bij-examinering-nakijken');
  assert.ok(hasGuidance(dutch));
  assert.equal(hasGuidance(api.criteriaForQuery(exam + ' in het Engels', {})), false);
  assert.equal(hasGuidance(api.criteriaForQuery('Betaalde training over AI in het Nederlands', {})), false);
  assert.equal(api.criteriaForQuery('betaalde training', {}).cost, 'Betaald');
  assert.equal(api.criteriaForQuery('Engelstalige oefening', {language:'nl'}).language, 'nl');
  const changed = api.criteriaForQuery('Engels', dutch);
  assert.ok(!changed.language && !changed.cost);
  for (const phrase of ['niet gratis', 'gratis of betaald', 'in het Engels en Nederlands', 'Engelstalige les in het Nederlands']) {
    assert.equal(api.criteriaForQuery(phrase, {}).q, phrase);
  }
  const q = 'MBO logistiek bestelling 15 min zonder account';
  assert.match(api.lessonDestination('bestelling 10 min zonder account', {sector:'MBO'}).href, /sector=MBO&q=bestelling\+zonder\+account&minuten=10/);
  const free = api.lessonDestination('Ik zoek een gratis les in het Nederlands voor mbo logistiek van 15 minuten zonder account', {});
  assert.match(free.href, /sector=MBO&vak=Logistiek&language=nl&cost=Gratis&q=zonder\+account&minuten=15/);
  for (const base of [{type:'Training'}, {organization:'Example'}, {sector:'PO'}, {vak:'Nederlands'}]) {
    assert.equal(api.lessonDestination(q, base), undefined);
  }
  for (const other of ['Ik zoek een cursus voor mbo van 45 minuten', 'Les voor mbo en hbo over AI',
    'Hbo verpleegkunde webinar 60 minuten', 'AI-tools zonder account', 'Mbo logistiek 10-20 min',
    'Mbo logistiek 4,5 minuten', 'Mbo logistiek 15 minuten voorbereiding', 'Mbo logistiek minstens 10 minuten']) {
    assert.equal(api.lessonDestination(other, {}), undefined, other);
  }
});

test('a timed subject search links to the lesson guide without counting a result or dropping filters', () => {
  const search = (q, filters = {}) => {
    const api = load([], '#zoeken?' + new URLSearchParams({q, ...filters}));
    return api.resultsMarkup();
  };
  const empty = search('Biologie dieren indelen binnen 45 minuten', {sector:'VO', language:'nl', type:'materials'});
  assert.match(empty, /0 resultaten voor/);
  assert.match(empty, /href="lesmateriaal\/#selectie\?sector=VO&amp;vak=Biologie&amp;language=nl&amp;q=dieren\+indelen&amp;minuten=45"/);
  assert.match(search('dieren indelen 45 min', {vak:'Biologie'}), /vak=Biologie&amp;q=dieren\+indelen&amp;minuten=45/);
  for (const q of ['Biologie 0 minuten', 'Biologie 15-45 minuten', 'Biologie minimaal 45 minuten',
      'Biologie 45 minuten per week', 'Training 45 minuten', 'Biologie 4,5 minuten']) {
    assert.doesNotMatch(search(q), /timed-lesson/, q);
  }
  for (const filters of [{vak:'Nederlands'}, {type:'Training'}, {organization:'Voorbeeld'}, {audience:'Docenten'}]) {
    assert.doesNotMatch(search('Biologie 45 minuten', filters), /timed-lesson/);
  }
});

test('lesson handoff keeps the free search separate from a chosen learning goal', () => {
  const materials = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/data-v2.js'), 'utf8')
    .trim().slice('window.ATLAS_RECORDS='.length, -1)).records;
  const api = load(materials);
  for (const [q, sector, subject, term, time] of [
    ['Hoe kan ik in het vo bij Engels factchecken binnen 55 minuten?', 'VO', 'Engels', 'factchecken', '55'],
    ['Engels factchecken in het vo binnen 55 minuten', 'VO', 'Engels', 'factchecken', '55'],
    ['Hoe kan ik studenten in het mbo bij Nederlands laten presenteren binnen 60 minuten?', 'MBO', 'Nederlands', 'studenten presenteren', '60'],
    ['Nederlands presenteren mbo 60 minuten', 'MBO', 'Nederlands', 'presenteren', '60']
  ]) {
    api.setState(api.criteriaForQuery(q, {}));
    const url = api.resultsMarkup().match(/class="btn timed-lesson" href="([^"]+)"/);
    assert.ok(url, q);
    const params = new URLSearchParams(url[1].split('?')[1].replaceAll('&amp;', '&'));
    assert.deepEqual(Object.fromEntries(params), {sector, vak:subject, q:term, minuten:time});
  }
  api.setState({q:'Engels factchecken in het vo binnen 55 minuten', sector:'MBO'});
  assert.doesNotMatch(api.resultsMarkup(), /timed-lesson/);
});

test('worksheet search can refine the subject with exercise text without matching an incidental detail alone', () => {
  const search = (q, filters = {}) => {
    const api = load([]);
    api.setState(api.criteriaForQuery(q, filters));
    return api.resultsMarkup();
  };
  const question = 'Hoe oefen ik procentuele stijging en daling in de rekenles?';
  const maths = /data-question-route href="#werkblad-oefenvragen"/;
  assert.match(search(question), maths);
  assert.match(search('rekenen percentages', {vak:'Rekenen'}), maths);
  assert.match(search('Hoe maak ik met de klas een picklijst op basis van de voorraad?'), /data-question-route href="#werkblad-picklijst"/);
  for (const q of ['bibliotheek', 'fietsen', 'procentuele stijging huurprijzen', 'rekenles breuken', question + ' 2027']) {
    assert.doesNotMatch(search(q), maths, q);
  }
  for (const filters of [{sector:'PO'}, {vak:'Geschiedenis'}, {type:'Training'}]) {
    assert.doesNotMatch(search(question, filters), maths);
  }
});

test('a replacement query drops inferred choices and keeps manually selected values', () => {
  const api = load([]);
  const first = api.criteriaForQuery('privacy leerlingwerk', {sector:'VO'});
  assert.equal(first.theme, 'Privacy en AVG');
  assert.equal(first.sector, 'VO');
  const next = api.criteriaForQuery('deepfake', {...first, theme:'Privacy en AVG,Toetsing en examinering'});
  assert.equal(next.theme, 'Toetsing en examinering');
  assert.equal(next.sector, 'VO');
  assert.ok(!next.afgeleid);
  assert.equal(api.criteriaForQuery('deepfake', {theme:'Privacy en AVG'}).theme, 'Privacy en AVG');
});

test('classroom activity takes priority within lesson preparation while explicit sorts still work', () => {
  const governance = {...record('governance'), offerCategory:'materials', title:'A - Teambeleid'};
  const lesson = classroomLessons.find(row => row.id === 'mbo-mediawijs-open-ai-leermaterialen');
  const items = [governance, lesson];
  assert.equal(load(items, '#zoeken?type=materials&sector=MBO').sortRecords([...items])[0].id, lesson.id);
  assert.equal(load(items, '#zoeken?type=materials&sector=MBO&sort=az').sortRecords([...items])[0].id, governance.id);
});

test('everyday research and device terms keep the task and its other search words', () => {
  const api = load([]);
  const document = (description, keywords = []) => ({description, keywords});
  const audio = document('Interview uitwerken met transcripties');
  assert.ok(api.queryMatches(audio, 'interview transcriberen'));
  assert.ok(!api.queryMatches(audio, 'raadvergadering transcriberen'));
  const assessment = document('DPIA voor een onderwijsinstelling');
  assert.ok(api.queryMatches(assessment, 'gegevensbeschermingseffectbeoordeling'));
  const paper = document('Les voor groep 8', ['unplugged']);
  assert.ok(api.queryMatches(paper, 'zonder computer'));
  assert.ok(!api.queryMatches(document('Lees op de computer zonder leerlingaccount'), 'zonder computer'));
  assert.ok(!api.queryMatches(paper, 'zonder computer biologie'));
});

test('training links name verified destinations and use a neutral fallback', () => {
  const api = load([]);
  const training = {...record('scholing'), recordType: 'training', legacyType: 'Training'};
  for (const label of ['Open workshopkit', 'Volg de zelfstudie', 'Bekijk de cursus bij de aanbieder']) {
    assert.equal(api.sourceActionLabel({...training, sourceUrls:[{...training.sourceUrls[0], label}]}), label);
  }
  assert.equal(api.sourceActionLabel(training), 'Bekijk scholingsinformatie');
  assert.equal(api.sourceActionLabel({...training, offerCategory:'materials'}), 'Bekijk materiaal');
});
