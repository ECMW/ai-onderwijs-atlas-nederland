(() => {
  'use strict';

  const source = window.ATLAS_RECORDS;
  const main = document.querySelector('main');
  const atlasTitle = document.title;
  if (window.ATLAS_STARTUP && (window.ATLAS_STARTUP.status === 'failed' || !window.ATLAS_STARTUP.validData())) {
    window.ATLAS_STARTUP.fail();
    return;
  }
  if (!source || !main) return;

  // The fragment already identifies the visitor's current page and filters.
  const skipLink = document.querySelector('a.skip');
  if (skipLink) skipLink.onclick = event => {
    event.preventDefault();
    main.focus({preventScroll:true});
    window.scrollTo({top:0, behavior:'instant'});
  };

  const allRecords = source.records || [];
  const records = allRecords.filter(record =>
    !Object.hasOwn(record, 'publicationExclusion') &&
    !['identified_need', 'white_spot'].includes(record.recordType) &&
    !['Behoefte', 'Witte vlek'].includes(record.legacyType) &&
    (record.sourceUrls || []).some(sourceItem => sourceItem.url && sourceItem.sourceType === 'official') &&
    ['verified', 'recently_checked'].includes(record.verificationStatus)
  );
  const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[char]));
  const {normalize, SYNONYMS, QUERY_STOPWORDS, queryGroups, lessonQuestionTopic, lessonQueryGroups, matchesWithContext, levenshtein, phrasePresent, wordMatches, groupsMatch} = window.AtlasSearch;

  const THEME_RULES = {
    'AI-geletterdheid': ['ai geletterdheid', 'ai literacy', 'digitale geletterdheid'],
    'Lesgeven en leren met AI': ['lesgeven', 'didactiek', 'leren met ai', 'onderwijspraktijk'],
    'Toetsing en examinering': ['toetsing', 'toetsen', 'examinering', 'toetsontwerp', 'itemgeneratie'],
    'Privacy en AVG': ['privacy', 'avg', 'persoonsgegevens', 'dpia', 'gegevensbescherming'],
    'AI Act en wetgeving': ['ai act', 'ai verordening', 'wetgeving', 'juridisch', 'compliance'],
    'Beleid en governance': ['beleid', 'voorbeeldbeleid', 'beleidskader', 'governance', 'bestuurbaarheid', 'richtlijn', 'toezicht'],
    'Veilige AI-omgeving': ['veilige ai', 'ai werkplek', 'publieke infrastructuur', 'soeverein'],
    'Implementatie en adoptie': ['implementatie', 'adoptie', 'invoering', 'opschaling'],
    'Professionalisering': ['professionalisering', 'training', 'scholing', 'leergemeenschap'],
    'Curriculumontwikkeling': ['curriculum', 'leerplan'],
    'Onderzoek': ['onderzoek', 'onderwijslab', 'proeftuin'],
    'Data en infrastructuur': ['infrastructuur', 'data', 'rekenkracht', 'federatief', 'identity'],
    'Standaarden en interoperabiliteit': ['standaard', 'interoperabiliteit', 'referentiearchitectuur'],
    'Subsidies en financiering': ['subsidie', 'financiering', 'call', 'bekostiging'],
    'Praktijkvoorbeelden': ['praktijkvoorbeeld', 'pilot', 'casus'],
    'Publieke waarden en ethiek': ['publieke waarden', 'ethiek', 'autonomie', 'menselijke maat']
  };
  // These existing editorial labels describe the same catalogue categories.
  // Other specific topics remain distinct and stay selectable in the filters.
  const THEME_ALIASES = {
    'ai act': 'AI Act en wetgeving', governance: 'Beleid en governance',
    implementatie: 'Implementatie en adoptie', curriculum: 'Curriculumontwikkeling',
    'ai infrastructuur': 'Data en infrastructuur', ethiek: 'Publieke waarden en ethiek'
  };
  const STATUS_LABELS = {
    available: 'Direct beschikbaar', open_call: 'Open voor aanvragen', closed_call: 'Aanvraag gesloten', pilot: 'Pilot',
    in_development: 'In ontwikkeling', planned: 'Gepland', needs_verification: 'Te verifiëren',
    archived: 'Niet meer actueel'
  };
  const TYPE_LABELS = {
    Organisatie: 'Organisatie', Product: 'Hulpmiddel', Handreiking: 'Handreiking',
    Voorziening: 'Voorziening', Training: 'Training', Boek: 'Boek', Praktijkvoorbeeld: 'Praktijkvoorbeeld',
    Pilot: 'Pilot', Subsidie: 'Subsidie', Call: 'Subsidie of call', Programma: 'Programma',
    Wetgeving: 'Wetgeving', Standaard: 'Standaard', Behoefte: 'Geïdentificeerde behoefte',
    'Witte vlek': 'Geïdentificeerde behoefte'
  };
  const OFFER_CATEGORIES = {
    software: 'AI-software', materials: 'Les- en werkmaterialen',
    knowledge: 'Handreikingen, kennisbanken en ondersteuning',
    unclassified: 'Aanbodvorm nog niet ingedeeld'
  };
  const PRIMARY_AUDIENCES = ['Docenten', 'Bestuurders', 'IT-professionals', 'Onderzoekers'];
  const PROFILE_ROLES = ['Docenten', 'Onderwijsontwikkelaars', 'Toetsmakers', 'Examencommissies', 'Schoolleiders', 'Bestuurders',
    'Beleidsmakers', 'IT-professionals', 'Privacyprofessionals', 'Ondersteunend personeel', 'Onderzoekers', 'Studenten', 'Leerlingen'];
  const SECTORS = ['PO', 'VO', 'MBO', 'HBO', 'WO', 'Onderzoek', 'Overheid'];
  const ACCESS_LABELS = {
    public: 'Publiek toegankelijk', registration_required: 'Registratie nodig', registration: 'Registratie nodig',
    paid: 'Betaalde toegang', restricted: 'Beperkte toegang', unknown: 'Toegang niet vastgesteld'
  };
  const LANGUAGE_LABELS = {
    nl: 'Nederlands', en: 'Engels', de: 'Duits', fr: 'Frans', es: 'Spaans',
    Meertalig: 'Meertalig (talen niet gespecificeerd)', unknown: 'Taal niet vastgesteld'
  };
  const PERSONA_KEY = 'atlas.persona';
  const FILTER_KEYS = ['theme', 'audience', 'sector', 'vak', 'status', 'type', 'geography', 'organization', 'cost', 'language', 'access', 'source', 'scholingsvorm'];
  const SORT_OPTIONS = {
    relevant: 'Meest relevant',
    added: 'Nieuwste in de Atlas eerst',
    published: 'Nieuwste publicatie eerst',
    'published-oldest': 'Oudste publicatie eerst',
    az: 'Titel A–Z'
  };
  const ROLE_ALIASES = {
    docent: 'Docenten', leraar: 'Docenten', leerkracht: 'Docenten',
    bestuurder: 'Bestuurders', schoolleider: 'Bestuurders', manager: 'Bestuurders',
    onderzoeker: 'Onderzoekers', wetenschapper: 'Onderzoekers', lector: 'Onderzoekers',
    'it professional': 'IT-professionals', ict: 'IT-professionals', it: 'IT-professionals'
  };
  const TYPE_QUERY_RULES = {
    materials: ['lesmateriaal', 'lesmaterialen', 'werkmateriaal', 'werkmaterialen', 'kaartenset'],
    knowledge: ['kennisbank', 'kennisbanken', 'ondersteuning'],
    Handreiking: ['handreiking', 'handleiding'], Training: ['training', 'trainingen', 'cursus', 'workshop', 'workshops', 'trainer', 'trainers'],
    Boek: ['boek', 'boeken', 'leesboek', 'studieboek', 'praktijkboek', 'handboek'],
    Praktijkvoorbeeld: ['praktijkvoorbeeld', 'voorbeeld uit de praktijk'],
    Hulpmiddel: ['hulpmiddel'], Organisatie: ['organisatie', 'kennisorganisatie', 'instelling'],
    'Subsidie of call,Subsidie': ['subsidie', 'subsidies', 'call', 'calls']
  };
  const SECTOR_QUERY_NAMES = {
    ...window.AtlasSearch.schoolNames,
    'HBO,WO': ['hoger onderwijs']
  };
  const TRAINING_FORMATS = ['Met begeleider', 'Zelf een teamsessie geven', 'Zelfstudie'];
  const TEAM_FORMATS = TRAINING_FORMATS.slice(0, 2).join(',');
  const GUIDANCE_PHRASE = /\b(?:(?:met|zonder) (?:begeleiding|(?:een )?(?:begeleider|trainer))|onder begeleiding)\b/;
  const PRACTICE_QUERIES = [
    { terms: ['les over ai', 'lessen over ai', 'lesgeven over ai', 'les over generatieve ai', 'lessen over generatieve ai'], type: 'materials', theme: 'AI-geletterdheid', fallback: 'les' },
    { terms: ['met ai een les voorbereiden', 'met ai lessen voorbereiden', 'les voorbereiden met ai', 'les met ai voorbereiden', 'les ontwerpen met ai'], type: 'materials,knowledge', theme: 'Lesgeven en leren met AI', keyword: 'lesontwerp' },
    { terms: ['les met ai', 'lessen met ai', 'lesgeven met ai', 'met ai een les'], theme: 'Lesgeven en leren met AI' },
    { terms: ['lesmateriaal', 'lesmaterialen', 'lespakket', 'werkblad'], type: 'materials', fallback: 'les' },
    { terms: ['toets', 'toetsen', 'tentamen', 'examen'], action: /\b(?:herontwerp|herontwerpen|ontwerp|ontwerpen|herzie|herzien|aanpassen|pas)\b/, type: 'materials,knowledge', theme: 'Toetsing en examinering', keyword: 'toets' },
    { terms: ['teamafspraken', 'schoolafspraken', 'afspraken maken', 'afspraken over ai'], theme: 'Beleid en governance', keyword: 'afspraken' },
    { terms: ['zelf een teamsessie geven', 'zelf een teamworkshop geven', 'zelf een studiedag geven', 'zelf een studiedag organiseren', 'workshopkit', 'trainerskit'], type:'Training', scholingsvorm:'Zelf een teamsessie geven' },
    { terms: ['studiedag', 'studiedagen', 'teamscholing', 'teamtraining', 'team scholen', 'teamworkshop', 'teamworkshops',
      'training voor mijn team', 'training voor ons team', 'scholing voor mijn team', 'scholing voor ons team',
      'workshop voor mijn team', 'workshop voor ons team', 'workshop voor het team'], type: 'Training', scholingsvorm: TEAM_FORMATS },
    { terms: ['zelfstudie'], type: 'Training', scholingsvorm: 'Zelfstudie' }
  ];
  const REQUEST_WORDS = new Set([
    'we', 'hoe', 'waar', 'wat', 'welk', 'welke', 'vind', 'vinden', 'kan', 'kunnen', 'geef', 'geven',
    'maak', 'maken', 'met', 'op', 'in', 'aan', 'bij', 'mijn', 'ons', 'onze', 'herontwerp', 'herontwerpen',
    'ontwerp', 'ontwerpen', 'herzie', 'herzien', 'pas', 'aanpassen', 'voorbereiden'
  ]);
  const PRACTICAL_PRIORITY = {
    software: 50, materials: 50, knowledge: 70,
    Handreiking: 70, Voorziening: 65, Training: 60, Boek: 58, Praktijkvoorbeeld: 55,
    Hulpmiddel: 50, 'Subsidie of call': 45, Subsidie: 45, Pilot: 40,
    Wetgeving: 35, Standaard: 30, Programma: 25, Organisatie: 5,
    'Geïdentificeerde behoefte': 0
  };
  const TASKS = [
    { label: 'Hulp bij toetsing', detail: 'Toetsontwerp, examinering en nakijken', query: { theme: 'Toetsing en examinering' } },
    { label: 'AI Act begrijpen', detail: 'Regels, rollen en risicoclassificatie', query: { theme: 'AI Act en wetgeving' } },
    { label: 'Subsidie vinden', detail: 'Nederlandse én internationale calls', query: { type: 'Subsidie of call,Subsidie' } },
    { label: 'AI-geletterdheid', detail: 'Raamwerken en professionalisering', query: { theme: 'AI-geletterdheid' } },
    { label: 'Een AI-toepassing kiezen', detail: 'Criteria, bronnen en voorwaarden afwegen', query: { theme: 'Veilige AI-omgeving' } },
    { label: 'Beleid en afspraken maken', detail: 'Afspraken, governance en implementatie', query: { theme: 'Beleid en governance' } },
    { label: 'Praktijkvoorbeelden', detail: 'Ervaringen uit instellingen en scholen', query: { type: 'Praktijkvoorbeeld' } },
    { label: 'Workshops en trainers', detail: 'Trainingen, begeleiders en leren met uw team', query: { type: 'Training' } },
    { label: 'Boeken en materialen', detail: 'Nederlandstalige boeken over AI, onderwijs, data en publieke waarden', href: '#boeken' },
    { label: 'Organisatie vinden', detail: 'Vind een organisatie per sector of onderwerp', query: { type: 'Organisatie' } }
  ];
  const BOOKS_MATERIAL_IDS = new Set([
    'vu-handboek-ai-geletterdheid-studenten',
    'open-inspiratielessen-over-ai',
    'mbo-mediawijs-open-ai-leermaterialen',
    'eerlijk-over-ai-ai-coach-opleiding-open-source',
    'ai-waaier-voor-toetsen',
    'han-toolkit-ai-bestendig-toetsen',
    'ai-voor-docenten-gesprekskaarten-ai-onderwijs',
    'ai-voor-docenten-kies-handleidingen-kaarten',
    'techyourfuture-les-basiskennis-ai',
    'mediawijs-edubox-artificiele-intelligentie',
    'data-maatschappij-ai-omgeving-posters',
    'hu-care-werkvormen-ai-geletterdheid'
  ]);

  let state = {};
  let resultRecords = [];
  let resultCountLabel = '0 resultaten';
  let compactResults = sessionGet('atlas.resultLayout') === 'list';
  const RESULT_BATCH = 24;

  function resultView() {
    const view = window.history?.state?.atlasResults;
    return view?.route === (location.hash || '#home') ? view : {};
  }
  function isResultRoute(route) {
    return /^#(?:home|zoeken|organisaties|boeken)(?:\?|$)/.test(route);
  }
  function resultFocusTarget(container, focusId, focusControl) {
    if (!focusId) return null;
    const control = focusControl === 'pick' ? '[data-sheet-pick]'
      : focusControl === 'details' ? '.offer-secondary-actions a[href^="#item/"]' : 'h2 a';
    return container.querySelector(`[data-record-id="${CSS.escape(focusId)}"] ${control}`);
  }
  function saveResultView(view) {
    window.history?.replaceState?.({ ...window.history.state, atlasResults: { ...view, route: location.hash || '#home' } }, '');
  }
  function restoreCardFocus(target, y) {
    target?.focus({preventScroll: true});
    requestAnimationFrame(() => {
      if (target && !main.contains(target)) return;
      if (target && document.activeElement !== target) {
        if (document.activeElement !== main && document.activeElement !== document.body) return;
        target.focus({preventScroll: true});
      }
      scrollTo({top: y || 0, behavior: 'instant'});
      if (!target) return;
      const rect = target.getBoundingClientRect();
      const headerBottom = document.querySelector('.site-header')?.getBoundingClientRect().bottom || 0;
      if (rect.top < headerBottom || rect.bottom > window.innerHeight) {
        const freeSpace = Math.max(0, window.innerHeight - headerBottom - rect.height);
        scrollBy({top: rect.top - headerBottom - freeSpace / 2, behavior: 'instant'});
      }
    });
  }
  function saveReturnView(view, route = location.hash || '#home') {
    saveResultView(view);
    sessionSet('atlas.returnView', JSON.stringify({...view, route}));
    sessionSet('atlas.lastSearch', route);
  }
  function restoreReturnView() {
    const route = sessionGet('atlas.restoreResults');
    if (!route || route !== (location.hash || '#home')) return false;
    sessionSet('atlas.restoreResults', '');
    try {
      const view = JSON.parse(sessionGet('atlas.returnView'));
      if (view?.route === route) saveResultView(view);
    } catch { /* Older visits can have a scroll position without a card. */ }
    return true;
  }
  function resultListMarkup() {
    const shown = Math.min(resultRecords.length, Math.max(RESULT_BATCH, Number(resultView().shown) || 0));
    const footer = resultRecords.length > RESULT_BATCH ? `<div class="result-batches">
      <span data-result-progress role="status">${shown} van ${resultRecords.length} resultaten getoond</span>
      <button type="button" class="btn secondary" data-more-results ${shown === resultRecords.length ? 'hidden' : ''}>Toon meer resultaten</button></div>` : '';
    return `<div class="result-layout" role="group" aria-label="Resultaatweergave"><span>Weergave</span>
      <label><input type="radio" name="result-layout" value="cards"${compactResults ? '' : ' checked'}> Kaarten</label>
      <label><input type="radio" name="result-layout" value="list"${compactResults ? ' checked' : ''}> Lijst</label></div>
      <div class="result-list${compactResults ? ' compact-results' : ''}" data-result-list>${resultRecords.slice(0, shown).map(catalogueResult).join('')}</div>${footer}`;
  }
  let debounceTimer;
  let todayCache = { value: '', checkedAt: 0 };
  const dutchCalendar = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Europe/Amsterdam', year: 'numeric', month: '2-digit', day: '2-digit'
  });

  let temporaryProfile;
  function profileCriteria(value) {
    // Older browsers may hold a single role or a list of roles under the same key.
    const roles = Array.isArray(value) ? value : typeof value === 'string' ? [value] : typeof value?.audience === 'string' ? value.audience.split(',') : [];
    return {
      audience: PROFILE_ROLES.filter(role => roles.includes(role)).join(','),
      sector: SECTORS.includes(value?.sector) ? value.sector : '',
      vak: typeof value?.vak === 'string' ? filterValues('vak', value.vak.slice(0, 160)).join(',') : ''
    };
  }
  function readProfile() {
    if (temporaryProfile) return temporaryProfile;
    let value;
    try { value = localStorage.getItem(PERSONA_KEY); } catch { /* Browser storage is optional. */ }
    try { return profileCriteria(JSON.parse(value)); } catch { return profileCriteria(value); }
  }
  function saveProfile(profile) {
    try {
      if (Object.values(profile).some(Boolean)) localStorage.setItem(PERSONA_KEY, JSON.stringify(profile));
      else localStorage.removeItem(PERSONA_KEY);
      temporaryProfile = undefined;
    } catch { temporaryProfile = profile; }
  }
  function sessionGet(key) { try { return sessionStorage.getItem(key) || ''; } catch { return ''; } }
  function sessionSet(key, value) { try { sessionStorage.setItem(key, String(value)); } catch { /* sessieopslag kan geblokkeerd zijn */ } }
  const publicRecordsById = new Map(records.map(record => [record.id, record]));
  function selectedPublicIds(ids) {
    return [...new Set(ids.map(id => publicRecordsById.has(id) ? id : source.metadata?.recordRedirects?.[id])
      .filter(id => publicRecordsById.has(id)))];
  }
  const sheetPicks = new Set(selectedPublicIds(new URLSearchParams(sessionGet('atlas.sheetPicks')).getAll('item')));
  function selectedHref(page, ids = sheetPicks, differences = false) {
    const params = new URLSearchParams();
    for (const id of ids) params.append('item', id);
    if (differences) params.set('verschillen', '1');
    return '#' + page + (params.size ? '?' + params : '');
  }
  function persistSheetPicks() {
    sessionSet('atlas.sheetPicks', selectedHref('overlegblad').split('?')[1] || '');
  }
  const personaLabel = value => ({ Docenten: 'Docent', Onderwijsontwikkelaars: 'Onderwijsontwikkelaar', Toetsmakers: 'Toetsmaker',
    Examencommissies: 'Examencommissielid', Schoolleiders: 'Schoolleider', Bestuurders: 'Bestuurder', Beleidsmakers: 'Beleidsmaker', 'IT-professionals': 'IT-professional',
    Privacyprofessionals: 'Privacyprofessional', Onderzoekers: 'Onderzoeker', Studenten: 'Student', Leerlingen: 'Leerling' }[value] || value);

  // “De makers rekenen op 15 minuten” is a duration, not a maths topic.
  const recordText = record => normalize([
    record.title, record.description, record.purpose, record.providerName, record.availabilityText,
    record.lessonStart ? 'les lesstart lesstarts' : '', record.lessonStart?.question, record.lessonStart?.level,
    record.lessonStart?.task, record.lessonStart?.learningGoal, record.lessonStart?.activityType,
    ...(record.authors || []), record.isbn, record.bookCategory, record.legacyType, record.subtype, record.status, ...(record.audiences || []), ...(record.sectors || []),
    ...(record.subjects || []), ...(record.themes || []), ...(record.keywords || [])
  ].join(' ')).replace(/\brekenen (?=op (?:ongeveer |circa )?\d+ (?:minuten|uur)\b)/g, '');
  const recordThemes = record => {
    const explicit = record.themes || [];
    if (explicit.length) return [...new Set(explicit.map(canonicalTheme))];
    const text = recordText(record);
    return Object.entries(THEME_RULES)
      .filter(([, terms]) => terms.some(term => text.includes(normalize(term))))
      .map(([theme]) => theme);
  };
  function canonicalTheme(value) {
    const key = normalize(value);
    return Object.hasOwn(THEME_ALIASES, key) ? THEME_ALIASES[key] : value;
  }
  function themeOptions() {
    return [...new Set([...Object.keys(THEME_RULES), ...records.flatMap(recordThemes)])];
  }
  const typeLabel = record => TYPE_LABELS[record.legacyType] || record.legacyType || record.recordType;
  const offerType = record => {
    if (Object.hasOwn(OFFER_CATEGORIES, record.offerCategory) && record.offerCategory !== 'unclassified') return record.offerCategory;
    if (typeLabel(record) === 'Handreiking') return 'knowledge';
    if (['Hulpmiddel', 'Voorziening'].includes(typeLabel(record))) return 'unclassified';
    return typeLabel(record);
  };
  const offerLabel = record => filterOptionLabel('type', offerType(record));
  function todayInNetherlands() {
    const now = Date.now();
    if (!todayCache.value || now - todayCache.checkedAt >= 60_000) {
      todayCache = { checkedAt: now, value: dutchCalendar.format(now) };
    }
    return todayCache.value;
  }
  const isFunding = record => ['funding_call', 'subsidy'].includes(record.recordType) || ['Call', 'Subsidie'].includes(record.legacyType);
  function deadlineInstant(record) {
    const value = record.applicationDeadlineAt;
    return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/i.test(value) &&
      validDate(value.slice(0, 10)) && Number.isFinite(Date.parse(value)) ? value : '';
  }
  function effectiveStatus(record, today = todayInNetherlands(), now = Date.now()) {
    if (validDate(today)) {
      if (isFunding(record) && ['open_call', 'planned', 'in_development'].includes(record.status)) {
        const instant = deadlineInstant(record);
        const deadline = validDate(record.applicationDeadline) || validDate(record.fundingDeadline);
        if (instant ? now >= Date.parse(instant) : deadline && deadline < today) return 'closed_call';
        if (record.status === 'open_call' && validDate(record.applicationOpenDate) > today) return 'planned';
      }
      const end = validDate(record.endDate);
      if ((record.recordType === 'training' || record.legacyType === 'Training') &&
          ['available', 'planned'].includes(record.status) && end &&
          (end < today || (end === today && window.AtlasTime.meeting(window.AtlasTime.lastSession(record), now) === 'ended'))) return 'archived';
    }
    return record.status;
  }
  const statusLabel = (record, today) => {
    if (['Behoefte', 'Witte vlek'].includes(record.legacyType)) return 'Geïdentificeerde behoefte';
    return STATUS_LABELS[effectiveStatus(record, today)] || 'Te verifiëren';
  };
  const displayStatus = record => isFunding(record) && record.status === 'available' ? 'Regeling of informatiebron' : statusLabel(record);
  const worksheets = Object.entries(source.worksheets || {});
  const catalogueSubjectNames = new Map(records.flatMap(record =>
    (record.subjects || []).map(name => [normalize(name), name])));
  const subjectNames = new Map([...catalogueSubjectNames, ...worksheets.flatMap(([, sheet]) =>
    sheet.subjects.map(name => [normalize(name), name]))]);
  const subjectOptions = [...subjectNames.values()].sort((a, b) => a.localeCompare(b, 'nl'))
    .map(name => `<option value="${escapeHtml(name)}"></option>`).join('');
  const subjectWords = new WeakMap();
  function subjectMatches(record, value) {
    const term = normalize(value);
    if (!term) return false;
    const name = catalogueSubjectNames.get(term);
    if (name) return (record.subjects || []).includes(name);
    if (!subjectWords.has(record)) {
      const content = [record.title, record.description, record.purpose, ...(record.subjects || []),
        ...(record.keywords || []), ...(record.themes || []), record.lessonStart?.level,
        record.lessonStart?.question, record.lessonStart?.task].filter(Boolean);
      subjectWords.set(record, new Set(normalize(content.join(' ')).split(' ')));
    }
    const words = subjectWords.get(record);
    return term.split(' ').every(word => words.has(word));
  }
  const organizationNames = [...new Set(records.map(record => record.providerName).filter(Boolean))]
    .sort((left, right) => right.length - left.length);
  function filterValues(key, value) {
    const raw = String(value || '');
    if (key === 'vak') {
      const text = raw.trim().replace(/\s+/g, ' ');
      if (!text) return [];
      // Previously shared links could select several catalogue subjects.
      const parts = text.split(',').map(item => item.trim());
      if (parts.every(item => subjectNames.has(normalize(item)))) {
        return [...new Set(parts.map(item => subjectNames.get(normalize(item))))];
      }
      return [text];
    }
    if (key === 'organization') {
      // New comma-containing selections use a JSON array; old shared URLs keep
      // working by matching the longest complete known provider name first.
      if (raw.startsWith('[')) {
        try {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed) && parsed.every(item => typeof item === 'string')) return [...new Set(parsed.filter(Boolean))];
        } catch { /* Preserve unrecognised legacy text as an exact selection. */ }
      }
      const selected = [];
      let remaining = raw;
      while (remaining) {
        const name = organizationNames.find(item => remaining === item || remaining.startsWith(item + ','));
        const next = name || remaining.split(',')[0];
        if (next) selected.push(next);
        remaining = remaining.slice(next.length + 1);
      }
      return [...new Set(selected)];
    }
    return [...new Set(raw.split(',').filter(Boolean).map(item => key === 'theme' ? canonicalTheme(item)
      : key === 'access' && item === 'Toegang nog niet bevestigd' ? ACCESS_LABELS.unknown : item))];
  }
  function serializeFilterValues(key, selected) {
    const unique = [...new Set(selected)];
    return key === 'organization' && (unique.length > 1 || unique.some(item => item.includes(','))) ? JSON.stringify(unique) : unique.join(',');
  }
  const values = key => filterValues(key, state[key]);
  const queryTerms = query => {
    const normalized = normalize(query);
    const terms = normalized ? [normalized] : [];
    SYNONYMS.forEach(group => {
      if (group.some(term => phrasePresent(normalized, term))) terms.push(...group.map(normalize));
    });
    return [...new Set(terms)];
  };
  function trainingFormat(record) {
    if (record.recordType !== 'training') return '';
    if (TRAINING_FORMATS.includes(record.trainingDetails?.format)) return record.trainingDetails.format;
    const action = primarySource(record)?.label;
    if (action === 'Open workshopkit') return 'Zelf een teamsessie geven';
    if (action === 'Volg de zelfstudie' || /zelfstudie|zelfstandige online cursus|e-learning/i.test(record.subtype || '')) return 'Zelfstudie';
    if (/workshop op school voor docenten|trainingsdag op de eigen locatie/i.test(record.description || '')) return 'Met begeleider';
    return '';
  }
  const facetValues = {
    scholingsvorm: record => [trainingFormat(record)].filter(Boolean),
    theme: recordThemes,
    sector: record => record.sectors || [],
    status: record => [statusLabel(record)],
    type: record => [offerType(record), typeLabel(record)],
    audience: record => record.audiences || [],
    organization: record => [record.providerName],
    geography: record => [record.geographicScope || 'Reikwijdte niet ingevuld'],
    cost: record => [costLabel(record)],
    language: recordLanguages,
    access: record => [accessLabel(record)],
    source: record => [(record.sourceUrls || []).length ? 'Met officiële bron' : 'Bron nog niet vastgelegd']
  };
  function activeFilters(criteria) {
    return FILTER_KEYS.map(key => [key, filterValues(key, criteria[key])])
      .filter(([, selected]) => selected.length);
  }

  function parseState() {
    const params = new URLSearchParams(location.hash.split('?')[1] || '');
    const sort = params.get('sort');
    state = { q: params.get('q') || '', sort: Object.hasOwn(SORT_OPTIONS, sort) ? sort : 'relevant' };
    FILTER_KEYS
      .forEach(key => state[key] = params.get(key) || '');
    state.vak = filterValues('vak', state.vak).join(',');
    if (params.get('afgeleid')) state.afgeleid = params.get('afgeleid');
    if (!state.audience && params.get('aud')) state.audience = params.get('aud');
    // Earlier dashboard links used the record type under either parameter name.
    const types = params.get('cat') || state.type;
    state.type = types.split(',').map(value => Object.hasOwn(TYPE_LABELS, value) ? TYPE_LABELS[value] : value).join(',');
    // Retired freshness links still open the catalogue, without a misleading filter.
    if (params.get('all') === '1' || (params.has('freshness') && !hasIntent())) state.all = '1';
  }
  function markNavigation(path) {
    document.querySelectorAll('.site-header nav a').forEach(link => link.removeAttribute('aria-current'));
    document.querySelector(`.site-header nav a[href="#${CSS.escape(path)}"]`)?.setAttribute('aria-current', 'page');
  }
  function setUrl() {
    const params = new URLSearchParams();
    Object.entries(state).forEach(([key, value]) => {
      if (value && !(key === 'sort' && value === 'relevant')) params.set(key, value);
    });
    const hasSearchShell = Boolean(document.querySelector('.catalog-grid'));
    history.pushState(null, '', `#zoeken${params.size ? `?${params}` : ''}`);
    markNavigation('zoeken');
    hasSearchShell ? updateSearchResults() : renderSearch();
  }
  function stateHref(overrides = {}) {
    const next = { ...state, ...overrides };
    keepOrigins(next, inferredChoices(state).filter(([key]) => !Object.hasOwn(overrides, key)));
    const params = new URLSearchParams();
    Object.entries(next).forEach(([key, value]) => {
      if (value && !(key === 'sort' && value === 'relevant')) params.set(key, value);
    });
    return `#zoeken${params.size ? `?${params}` : ''}`;
  }
  const searchDocuments = new WeakMap();
  const searchPlans = new Map();
  const ASSIGNMENT_RULE_TERMS = new Set(['regels', 'afspraken', 'richtlijnen']);
  const RULE_TOPIC = /\b(?:(?:school|klas|gebruiks|toets|spel|gedrags)?regels|(?:school|klas|gebruiks|toets)?afspraken|richtlijnen)\b/;
  function isbnKey(query) {
    const digits = String(query || '').trim().replace(/^ISBN(?:[ -]?(?:10|13))?[:\s]+/i, '').replace(/[\s\p{Pd}\u00ad]/gu, '').toUpperCase();
    return /^(?:97[89]\d{10}|\d{9}[0-9X])$/.test(digits) ? digits : '';
  }
  // A question can reach the catalogue intact or after sector/role extraction.
  // Keep the literal search first. Only the extra reading uses verb forms
  // and question grammar, and it still requires every subject and condition.
  function questionGroups(query) {
    if (!/^(?:hoe|waarom|beoordelen|controleren|verantwoorden)\b|\b(?:tijdens hun|als ai)\b/.test(query) ||
        !/\b(?:ai|leerlingen|studenten|kinderen)\b/.test(query) || /\b(?:zonder|geen|niet|in de klas)\b/.test(query)) return null;
    let topic = lessonQuestionTopic(query)
      .replace(/^hoe (?:beoordeel je|beoordelen jullie) /, 'beoordelen ')
      .replace(/^(?:controleren je|hoe controleren (?:we|wij)) /, 'controleren ')
      .replace(/^hoe (?:verantwoord (?:ik|je)|verantwoorden (?:we|wij)) /, 'verantwoorden ')
      .replace(/^waarom (?:moeten|zouden) /, '')
      .replace(/\bals ai (?:alles(?: kan)?|kan)\b/g, 'ai')
      .replace(/\b(?:dat|die) (?:(?:met|door) )?ai (?:is |werd )?geschreven\b/g, 'ai geschreven')
      .replace(/\b(?:dat|die) geschreven (?:is|werd) (?:(?:met|door) )?ai\b/g, 'geschreven ai')
      .replace(/\b(?:is|werd) geschreven\b/g, 'geschreven')
      .replace(/\bnog zelf\b/g, 'zelf');
    if (/\btoets\b/.test(query) && /\bleerdoelen\b/.test(query)) {
      topic = query.replace(/^hoe (?:controleer|check) ik /, '')
        .replace(/\b(?:met|mijn|onze|of|nog|bij|de|past|aansluit op|als|in|het)\b/g, ' ');
    }
    if (/\bcijfer\b/.test(query) && /\bcontrole\b/.test(query)) {
      topic = query.replace(/^hoe (?:houd|behoud) ik /, '')
        .replace(/\bvoorstelt\b/, 'voorgesteld').replace(/\b(?:als|een|in|het)\b/g, ' ');
    }
    if (/\b(?:werkstuk|verslag|opdracht)\b/.test(topic)) {
      topic = topic.replace(/^hoe kom ik er (.+?) achter wat /, '$1 ')
        .replace(/\bals ai is gebruikt\b/, 'ai');
    }
    if (/\bmeerkeuze(?:vraag|vragen)\b/.test(topic)) {
      topic = topic.replace(/\bgeloofwaardige\b/g, 'geloofwaardig')
        .replace(/\b(?:foute|onjuiste) (?:antwoorden|antwoordopties)\b/g, 'afleiders');
    }
    const groups = queryGroups(topic, undefined, true);
    // “AI met kinderen” alone would match nearly everything for pupils.
    if (groups.length < 3) return null;
    const forms = {
      kinderen: 'leerlingen', uitrekenen: 'rekenen', controleren: 'gecontroleerd',
      beoordelen: 'beoordeeld', verantwoorden: 'verantwoording'
    };
    for (const group of groups) {
      const word = group[0][0];
      if (group.length === 1 && group[0].length === 1 && Object.hasOwn(forms, word)) group.push([forms[word]]);
    }
    return groups;
  }
  function searchPlan(query) {
    const isbn = isbnKey(query);
    const normalized = isbn || normalize(query);
    const cacheKey = isbn ? 'isbn:' + isbn : normalized;
    if (searchPlans.has(cacheKey)) return searchPlans.get(cacheKey);
    const tokens = normalized.split(' '), groups = queryGroups(normalized);
    // An unqualified sector name is also searchable through the sector metadata.
    // Keep an institution's complete name available for a literal provider search.
    const sector = Object.entries(SECTOR_QUERY_NAMES).find(([, names]) => names.includes(normalized));
    const assignmentRules = tokens.some(token => ASSIGNMENT_RULE_TERMS.has(token)) && studentAssignmentQuestion(normalized);
    const learnerAudiences = assignmentRules ? ['Studenten', 'Leerlingen'].filter(role =>
      tokens.includes(normalize(role)) || tokens.includes(normalize(personaLabel(role)))) : [];
    const plan = {normalized, isbn, groups, lessonGroups:lessonQueryGroups(normalized), assignmentRules, learnerAudiences,
      questionGroups:questionGroups(normalized),
      sectors: sector ? sector[0].split(',') : [], scores: new WeakMap()};
    if (searchPlans.size >= 50) searchPlans.delete(searchPlans.keys().next().value);
    searchPlans.set(cacheKey, plan);
    return plan;
  }
  function queryMatchQuality(record, query) {
    const plan = searchPlan(query);
    if (!plan.normalized) return 3;
    if (plan.isbn) return isbnKey(record.isbn) === plan.isbn ? 3 : 0;
    if (plan.scores.has(record)) return plan.scores.get(record);
    if (plan.learnerAudiences.length && !plan.learnerAudiences.some(role => record.audiences?.includes(role))) {
      plan.scores.set(record, 0);
      return 0;
    }
    if (!searchDocuments.has(record)) {
      const text = recordText(record);
      searchDocuments.set(record, {text, words: [...new Set(text.split(' '))]});
    }
    const indexed = searchDocuments.get(record);
    const {text, words} = indexed;
    if (plan.assignmentRules && indexed.ruleTopic === undefined) {
      // Search the subject of the material. Procedural instructions can refer to rows in a table as “regels”.
      indexed.ruleTopic = RULE_TOPIC.test(normalize([record.title, record.description, record.purpose, record.subtype,
        ...(record.keywords || []), record.lessonStart?.question, record.lessonStart?.learningGoal].join(' ')));
    }
    const tokenMatches = (token, fuzzy) => plan.assignmentRules && ASSIGNMENT_RULE_TERMS.has(token)
      ? indexed.ruleTopic : wordMatches(words, token, fuzzy);
    const groups = record.offerCategory === 'materials' || record.lessonStart ? plan.lessonGroups : plan.groups;
    const allGroupsMatch = fuzzy => groupsMatch(groups, text, token => tokenMatches(token, fuzzy));
    const sectorMatch = plan.sectors.some(sector => (record.sectors || []).includes(sector));
    const questionMatch = () => plan.questionGroups && groupsMatch(plan.questionGroups, text, token => tokenMatches(token, false));
    const score = phrasePresent(text, plan.normalized) ? 3
      : sectorMatch || allGroupsMatch(false) ? 2
      : allGroupsMatch(true) || questionMatch() ? 1 : 0;
    plan.scores.set(record, score);
    return score;
  }
  function queryMatches(record, query) { return queryMatchQuality(record, query) > 0; }
  function relevance(record, criteria = state) {
    const practical = PRACTICAL_PRIORITY[typeLabel(record)] || 10;
    const trusted = record.verificationStatus === 'verified' && (record.sourceUrls || []).length ? 5 : 0;
    if (!criteria.q) return practical + (statusLabel(record) === 'Direct beschikbaar' ? 4 : 0) + trusted;
    const query = normalize(criteria.q);
    const title = normalize(record.title);
    let score = queryMatchQuality(record, criteria.q) * 100 + (title === query ? 100 : phrasePresent(title, query) ? 60 : 0);
    if (searchPlan(criteria.q).questionGroups && query.split(' ').some(word => word.length >= 4 && phrasePresent(title, word))) score += 25;
    if (/^ai in de (?:klas|les)$/.test(query) && record.offerCategory === 'materials' && record.status === 'available') score += 150;
    const terms = queryTerms(criteria.q);
    if (!query.includes(' ') && terms.some(term => phrasePresent(title, term))) score += 100;
    terms.forEach(term => {
      if (normalize(recordThemes(record).join(' ')).includes(term)) score += 25;
      if (normalize((record.keywords || []).join(' ')).includes(term)) score += 20;
      if (normalize(record.description).includes(term)) score += 8;
    });
    query.split(' ').filter(Boolean).forEach(token => {
      if (title.split(' ').some(word => levenshtein(token, word) <= (token.length >= 8 ? 2 : 1))) score += 12;
    });
    score += filterValues('theme', criteria.theme).filter(value => recordThemes(record).includes(value)).length * 6;
    score += String(criteria.sector || '').split(',').filter(value => (record.sectors || []).includes(value)).length * 4;
    score += String(criteria.audience || '').split(',').filter(value => (record.audiences || []).includes(value)).length * 4;
    return score + practical / 10 + (statusLabel(record) === 'Direct beschikbaar' ? 3 : 0) + trusted;
  }
  function validDate(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return '';
    const parsed = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value ? value : '';
  }
  function publicationDate(record) { return validDate(record.publicationDate); }
  const isPublicationSort = () => ['published', 'published-oldest'].includes(state.sort);

  function addedDate(record) {
    // The first documented addition is distinct from later checks or edits.
    return (record.changeHistory || []).filter(change => change.type === 'added')
      .map(change => validDate(change.date)).filter(Boolean).sort()[0] || '';
  }
  function datedOffers(mode) {
    const dateOf = mode === 'published' ? publicationDate : addedDate;
    return records.map(record => ({record, date: dateOf(record)}))
      .filter(entry => entry.date)
      .sort((a, b) => b.date.localeCompare(a.date) || a.record.title.localeCompare(b.record.title, 'nl') ||
        a.record.id.localeCompare(b.record.id));
  }
  function newOffersMarkup(mode = 'added', requestedPage = 1) {
    mode = mode === 'published' ? 'published' : 'added';
    const published = mode === 'published';
    const sorted = datedOffers(mode), batches = [];
    // Keep a day's additions together, including large imports. An arbitrary
    // card limit must not hide part of the latest batch behind the next page.
    for (let start = 0; start < sorted.length;) {
      let end = Math.min(start + 24, sorted.length);
      while (end < sorted.length && sorted[end].date === sorted[end - 1].date) end++;
      batches.push(sorted.slice(start, end));
      start = end;
    }
    const pages = Math.max(1, batches.length);
    const page = Math.min(pages, Math.max(1, Number.isSafeInteger(requestedPage) ? requestedPage : 1));
    const shown = batches[page - 1] || [], unknown = records.length - sorted.length;
    const href = number => `#nieuw?volgorde=${mode}&pagina=${number}`;
    const label = published ? 'Gepubliceerd op' : 'Toegevoegd';
    const modeChoice = (value, title) => value === mode
      ? `<span aria-current="page">${title}</span>`
      : `<a href="#nieuw?volgorde=${value}">${title}</a>`;
    return `<section class="new-offers new-offers-page"><header class="page-intro"><h1>Nieuw aanbod</h1><p class="listing-notice">${LISTING_NOTICE}</p></header>
      <nav class="new-offers-modes" aria-label="Sorteer op datum">
        ${modeChoice('added', 'Nieuw in de Atlas')}
        ${modeChoice('published', 'Recent gepubliceerd')}
      </nav>
      <details class="new-offers-explanation"><summary>Hoe werkt deze sortering?</summary>
        <p>${published ? 'De nieuwste publicatie bij de aanbieder staat bovenaan.' : 'De nieuwste toevoeging aan de Atlas staat bovenaan. Het aanbod zelf kan al langer bestaan.'} Een latere broncontrole verandert deze volgorde niet. Vermeldingen met dezelfde datum blijven op één pagina.</p>
        <p>${sorted.length} ${sorted.length === 1 ? 'vermelding heeft' : 'vermeldingen hebben'} een bekende ${published ? 'publicatiedatum' : 'toevoegdatum'}.${unknown ? ` Bij ${unknown === 1 ? 'één vermelding' : `${unknown} vermeldingen`} ontbreekt deze datum. U vindt ${unknown === 1 ? 'die vermelding' : 'deze vermeldingen'} bij <a href="#zoeken?all=1">al het aanbod</a>.` : ''}</p>
      </details>
      <div class="result-list">${shown.length ? shown.map(({record, date}) => simpleCard(record, false, {date, label})).join('') : '<div class="empty"><p>Er zijn nog geen vermeldingen met deze datum vastgelegd.</p><a href="#zoeken?all=1">Bekijk al het aanbod</a></div>'}</div>
      ${pages > 1 ? `<nav class="new-offers-pagination" aria-label="Meer nieuwe bijdragen">${page > 1 ? `<a class="btn secondary" href="${href(page - 1)}">Vorige</a>` : ''}<span>Pagina ${page} van ${pages}</span>${page < pages ? `<a class="btn secondary" href="${href(page + 1)}">Volgende</a>` : ''}</nav>` : ''}</section>`;
  }
  const agendaMonth = new Intl.DateTimeFormat('nl-NL', {month:'long', year:'numeric', timeZone:'UTC'});
  const agendaDay = new Intl.DateTimeFormat('nl-NL', {weekday:'short', timeZone:'UTC'});
  const agendaSectors = SECTORS.filter(s => s !== 'Overheid');
  const agendaCosts = ['Gratis', 'Betaald', 'Kosten onbekend'];

  function agendaHref(sector, cost, openOnly = false) {
    const params = new URLSearchParams();
    if (agendaSectors.includes(sector)) params.set('sector', sector);
    if (agendaCosts.includes(cost)) params.set('cost', cost);
    if (openOnly) params.set('open', '1');
    return '#agenda' + (params.toString() ? '?' + params : '');
  }

  // A working form is not sufficient evidence of unrestricted admission.
  // Expire the separate registration check even if the course itself was rechecked.
  function openRegistration(record, date, today) {
    const proof = record.trainingDetails?.publicRegistration;
    if (!proof || record.accessType !== 'registration_required' || record.verificationStatus !== 'verified' ||
        !Array.isArray(proof.dates) || !proof.dates.includes(date) || date <= today) return false;
    const checked = validDate(proof.checkedOn);
    if (!checked || checked > today || checked > validDate(record.lastVerified)) return false;
    if (proof.validBefore !== undefined && validDate(proof.validBefore) <= today) return false;
    return Date.parse(today) - Date.parse(checked) < 14 * 86400000;
  }

  function agendaEntries(today, sector, cost, openOnly = false, now = Date.now(), finished = []) {
    const entries = [];
    for (const record of records) {
      if (record.recordType !== 'training' || !['planned', 'available'].includes(record.status) ||
          (validDate(record.endDate) && record.endDate < today)) continue;
      if (sector && !record.sectors?.includes(sector)) continue;
      if (cost && costLabel(record) !== cost) continue;
      const details = record.trainingDetails;
      // A course end or registration deadline is not a new meeting.
      const sessions = details?.sessions || (details?.startDates || [record.startDate]).map(date => ({date}));
      for (const {date, label} of sessions) {
        if (!validDate(date) || date < today) continue;
        if (openOnly && !openRegistration(record, date, today)) continue;
        const info = label || details?.participation || record.availabilityText || '';
        // Only use a stated clock time to order meetings on the same day.
        const clock = info.match(/\b([01]?\d|2[0-3])[.:]([0-5]\d)(?=\s*(?:uur\b|[–-]|tot\b))/i);
        const minutes = clock ? Number(clock[1]) * 60 + Number(clock[2]) : 1440;
        const state = date === today ? window.AtlasTime.meeting(label || (record.startDate === record.endDate ? info : ''), now) : '';
        (state === 'ended' ? finished : entries).push({record, date, info, minutes, state});
      }
    }
    const order = (a, b) => a.date.localeCompare(b.date) || a.minutes - b.minutes || a.record.title.localeCompare(b.record.title, 'nl');
    finished.sort(order);
    return entries.sort(order);
  }

  function agendaList(entries, today, openOnly = false) {
    if (!entries.length) return openOnly
      ? '<p class="agenda-empty">Geen open inschrijvingen voor iedereen bevestigd bij deze keuze. Wis de filters om alle bijeenkomsten te zien.</p>'
      : '<p class="agenda-empty">Geen komende bijeenkomsten voor deze keuze. Probeer een andere sector of kies alle kosten.</p>';
    const months = new Map();
    for (const entry of entries) {
      const month = entry.date.slice(0, 7);
      if (!months.has(month)) months.set(month, []);
      months.get(month).push(entry);
    }
    return [...months.values()].map(group => `<section class="agenda-month">
      <h2>${agendaMonth.format(new Date(group[0].date))}</h2>
      <ol>${group.map(({record, date, info, state}) => {
        const name = costLabel(record);
        const sectors = (record.sectors || []).filter(s => agendaSectors.includes(s)).join(' · ');
        return `<li class="agenda-row">
          <time datetime="${date}"><span>${date === today ? 'Vandaag' : agendaDay.format(new Date(date))}</span><strong>${Number(date.slice(8))}</strong></time>
          <div class="agenda-info">
            <h3><a data-agenda-id="${date}-${escapeHtml(record.id)}" href="#item/${encodeURIComponent(record.id)}">${escapeHtml(record.title)}</a></h3>
            <p class="agenda-meta">${escapeHtml(record.providerName)}${sectors ? ' · ' + escapeHtml(sectors) : ''}</p>
            ${state === 'unknown' ? '<p><strong>Eindtijd niet bevestigd.</strong> Controleer de tijd bij de aanbieder.</p>' : ''}
            ${state === 'ongoing' ? '<p><strong>Nu bezig</strong></p>' : ''}
            ${state === 'ended' ? '<p><strong>Afgelopen</strong></p>' : info ? `<p>${escapeHtml(info)}</p>` : ''}
            ${openOnly ? `<p class="agenda-checked">Inschrijving gecontroleerd op ${escapeHtml(dateLabel(record.trainingDetails.publicRegistration.checkedOn))}</p>` : ''}
          </div>
          <span class="agenda-cost${record.costType === 'free' ? ' free' : ''}">${name}</span>
        </li>`;
      }).join('')}</ol>
    </section>`).join('');
  }

  let refreshListing;
  function renderAgenda() {
    const params = new URLSearchParams(location.hash.split('?')[1] || '');
    const option = (value, label, key) => `<option value="${value}"${params.get(key) === value ? ' selected' : ''}>${label}</option>`;
    document.title = 'Agenda voor AI in het onderwijs | ' + atlasTitle;
    main.innerHTML = `<section class="agenda-page">
      <header><h1 tabindex="-1">Agenda</h1>
        <p>Masterclasses, webinars en bijeenkomsten op datum. U ziet de lokale tijd in Nederland.</p>
      </header>
      <div class="agenda-controls">
        <label>Onderwijssector<select id="agenda-sector"><option value="">Alle sectoren</option>
          ${agendaSectors.map(s => option(s, SECTOR_NAMES[s] ? s + ' – ' + SECTOR_NAMES[s] : s, 'sector')).join('')}</select></label>
        <label>Kosten<select id="agenda-cost"><option value="">Alle kosten</option>
          ${agendaCosts.map(c => option(c, c, 'cost')).join('')}</select></label>
        <button class="btn secondary" type="button" data-agenda-reset>Wis filters</button>
        <label class="agenda-open"><input id="agenda-open" type="checkbox"${params.get('open') === '1' ? ' checked' : ''}>
          Voor iedereen toegankelijk en inschrijving open</label>
      </div>
      <p class="agenda-note" hidden>U ziet alleen inschrijvingen die in de afgelopen 14 dagen zijn gecontroleerd. Kijk bij de organisator of er nog plek is.</p>
      <div class="agenda-summary"><strong role="status" aria-atomic="true"></strong>
        <button type="button" data-agenda-share>Deel deze agenda</button></div>
      <p id="action-feedback" aria-live="polite"></p>
      <div data-agenda-list></div>
      <a href="#zoeken?type=Training">Alle scholing, ook zonder vaste datum</a>
    </section>`;
    const sector = main.querySelector('#agenda-sector');
    const cost = main.querySelector('#agenda-cost');
    const list = main.querySelector('[data-agenda-list]');
    const reset = main.querySelector('[data-agenda-reset]');
    const open = main.querySelector('#agenda-open');
    const href = () => agendaHref(sector.value, cost.value, open.checked);
    let signature = '';
    const refresh = () => {
      const now = Date.now(), today = dutchCalendar.format(now), finished = [];
      const entries = agendaEntries(today, sector.value, cost.value, open.checked, now, finished);
      const next = [today, href(), ...entries.filter(e => e.date === today).map(e => e.record.id + e.state)].join('|');
      if (next === signature) return;
      signature = next;
      const selected = document.activeElement?.dataset?.agendaId;
      const expanded = list.querySelector('details')?.open;
      main.querySelector('.agenda-note').hidden = !open.checked;
      list.dataset.day = today;
      const earlier = finished.length
        ? `<details class="agenda-earlier"${expanded ? ' open' : ''}><summary>Eerder vandaag (${finished.length})</summary>${agendaList(finished, today)}</details>` : '';
      list.innerHTML = earlier + agendaList(entries, today, open.checked);
      if (selected) {
        const current = list.querySelector(`[data-agenda-id="${CSS.escape(selected)}"]`);
        const past = current?.closest('details');
        (past && !past.open ? past.querySelector('summary') : current || sector).focus({preventScroll:true});
      }
      main.querySelector('.agenda-summary strong').textContent = entries.length === 1 ? '1 bijeenkomst' : entries.length + ' bijeenkomsten';
      reset.disabled = !sector.value && !cost.value && !open.checked;
      setActionFeedback('');
      sessionSet('atlas.lastSearch', href());
      if (location.hash !== href()) window.history.replaceState(window.history.state, '', href());
    };
    refreshListing = refresh;
    sector.onchange = cost.onchange = open.onchange = refresh;
    reset.onclick = () => { sector.value = cost.value = ''; open.checked = false; refresh(); sector.focus(); };
    main.querySelector('[data-agenda-share]').onclick = () => shareCurrentSelection('Komende bijeenkomsten over AI in het onderwijs', PUBLIC_ATLAS + href(), 'de agenda');
    list.onclick = event => {
      const link = event.target.closest('[data-agenda-id]');
      if (link) saveReturnView({agendaId: link.dataset.agendaId, y: scrollY});
    };
    refresh();
    restoreReturnView();
    const view = resultView();
    const target = view.agendaId && list.querySelector(`[data-agenda-id="${CSS.escape(view.agendaId)}"]`);
    if (target) {
      const earlier = target.closest('details');
      if (earlier) earlier.open = true;
      restoreCardFocus(target, view.y);
    }
    return !!target;
  }

  function deadlineDay(record) {
    return validDate(record.applicationDeadline) || validDate(record.fundingDeadline) || deadlineInstant(record).slice(0, 10);
  }
  function compareDeadlines(a, b) {
    const byDay = (deadlineDay(a) || '9999-12-31').localeCompare(deadlineDay(b) || '9999-12-31');
    if (byDay) return byDay;
    const first = deadlineInstant(a), second = deadlineInstant(b);
    if (first && second) return Date.parse(first) - Date.parse(second);
    return Number(Boolean(second)) - Number(Boolean(first));
  }

  function doctorateEntries() {
    const entries = [];
    for (const record of records) {
      if (record.recordType !== 'funding_call') continue;
      const keywords = new Set((record.keywords || []).map(normalize));
      if (!/\bpromotieplaats(?:en)?\b/.test(normalize(record.subtype || '')) && !keywords.has('promotieplaats')) continue;
      // Older European calls specify their country as a keyword instead of a scope.
      const scope = record.geographicScope?.split(';')[0].trim();
      const country = scope && !['Europa', 'Internationaal'].includes(scope)
        ? (scope === 'Vlaanderen' ? 'België' : scope)
        : ['Duitsland', 'Noorwegen'].find(name => keywords.has(normalize(name))) || 'Land niet vermeld';
      const fields = ['Juridische informatica', 'Kritisch denken', 'Lerarenopleiding', 'Medisch onderwijs',
        'Technisch onderwijs', 'Wiskundedidactiek'].filter(name => keywords.has(normalize(name)));
      const topics = [...new Set([...fields, ...(record.subjects || []), ...recordThemes(record)])]
        .filter(topic => topic && topic !== 'Onderzoek');
      entries.push({record, country, topics});
    }
    return entries.sort((a, b) => compareDeadlines(a.record, b.record) || a.record.title.localeCompare(b.record.title, 'nl'));
  }

  function openDoctorates(entries, now) {
    const today = dutchCalendar.format(now);
    return entries.filter(({record}) => effectiveStatus(record, today, now) === 'open_call');
  }

  function renderDoctorates() {
    const all = doctorateEntries();
    const params = new URLSearchParams(location.hash.split('?')[1] || '');
    document.title = 'Open promotieplaatsen rond AI en onderwijs | ' + atlasTitle;
    main.innerHTML = `<section class="agenda-page doctorate-page">
      <header><h1 tabindex="-1">Open promotieplaatsen</h1>
        <p>De eerstvolgende sluitingsdatum staat bovenaan. Bekijk de voorwaarden en solliciteer bij de aanbieder.</p>
      </header>
      <div class="agenda-controls">
        <label>Land<select id="doctorate-country"></select></label>
        <label>Onderwerp<select id="doctorate-topic"></select></label>
        <button class="btn secondary" type="button" data-doctorate-reset>Wis filters</button>
      </div>
      <div class="agenda-summary"><strong role="status" aria-atomic="true"></strong>
        <button type="button" data-doctorate-share>Deel deze selectie</button></div>
      <p id="action-feedback" aria-live="polite"></p>
      <div data-doctorate-list></div>
      <a href="#onderzoek">Meer over onderzoek doen en promoveren</a>
    </section>`;
    const country = main.querySelector('#doctorate-country');
    const topic = main.querySelector('#doctorate-topic');
    const list = main.querySelector('[data-doctorate-list]');
    const reset = main.querySelector('[data-doctorate-reset]');
    const href = () => {
      const query = new URLSearchParams();
      if (country.value) query.set('land', country.value);
      if (topic.value) query.set('onderwerp', topic.value);
      return '#promotieplaatsen' + (query.toString() ? '?' + query : '');
    };
    function options(select, label, entries, field, key) {
      const selected = signature ? select.value : params.get(key);
      const values = new Set(entries.flatMap(e => e[field]));
      // A shared selection must not silently broaden when the last matching call closes.
      if (selected && all.flatMap(e => e[field]).includes(selected)) values.add(selected);
      const names = [...values].sort((a, b) => a.localeCompare(b, 'nl'));
      select.innerHTML = `<option value="">${label}</option>` + names.map(name =>
        `<option${name === selected ? ' selected' : ''}>${escapeHtml(name)}</option>`).join('');
    }
    let signature = '';
    function refresh(force = false) {
      const now = Date.now(), today = dutchCalendar.format(now);
      const entries = openDoctorates(all, now);
      const next = [today, ...entries.map(entry => entry.record.id)].join('|');
      if (!force && next === signature) return;
      if (next !== signature) {
        options(country, 'Alle landen', entries, 'country', 'land');
        options(topic, 'Alle onderwerpen', entries, 'topics', 'onderwerp');
        signature = next;
      }
      const filtered = entries.filter(e => (!country.value || e.country === country.value) &&
        (!topic.value || e.topics.includes(topic.value)));
      const focused = document.activeElement?.dataset?.doctorateId;
      list.innerHTML = filtered.length ? `<ol class="doctorate-list" role="list">${filtered.map(({record, country, topics}) =>
        `<li class="agenda-row">
          <div class="doctorate-date">${deadlineDay(record) ? `Sluit <strong>${escapeHtml(practicalDateRows(record, false, today)[0][1])}</strong>` : 'Sluitingsdatum onbekend'}</div>
          <div class="agenda-info">
            <h2><a data-doctorate-id="${escapeHtml(record.id)}" href="#item/${encodeURIComponent(record.id)}">${escapeHtml(record.title)}</a></h2>
            <p class="agenda-meta">${escapeHtml(country)} · ${escapeHtml(record.providerName)}</p>
            ${topics.length ? `<p>${escapeHtml(topics.join(' · '))}</p>` : ''}
          </div>
        </li>`).join('')}</ol>`
        : `<p class="agenda-empty">${entries.length ? 'Geen promotieplaatsen voor deze combinatie. Wis de filters of kies een ander land of onderwerp.' : 'Er staan nu geen open promotieplaatsen in de Atlas. Bekijk ook de vacaturebanken op de onderzoekspagina.'}</p>`;
      if (focused) (linkFor(focused) || country).focus({preventScroll:true});
      main.querySelector('.agenda-summary strong').textContent = filtered.length === 1 ? '1 open promotieplaats' : filtered.length + ' open promotieplaatsen';
      reset.disabled = !country.value && !topic.value;
      setActionFeedback('');
      sessionSet('atlas.lastSearch', href());
      if (location.hash !== href()) window.history.replaceState(window.history.state, '', href());
    }
    const linkFor = id => list.querySelector(`[data-doctorate-id="${CSS.escape(id)}"]`);
    refreshListing = refresh;
    country.onchange = topic.onchange = () => refresh(true);
    reset.onclick = () => { country.value = topic.value = ''; refresh(true); country.focus(); };
    main.querySelector('[data-doctorate-share]').onclick = () => shareCurrentSelection('Open promotieplaatsen rond AI en onderwijs', PUBLIC_ATLAS + href(), 'deze selectie');
    list.onclick = event => {
      const link = event.target.closest('[data-doctorate-id]');
      if (link) saveReturnView({doctorateId:link.dataset.doctorateId, y:scrollY});
    };
    refresh();
    restoreReturnView();
    const view = resultView();
    const target = view.doctorateId && linkFor(view.doctorateId);
    if (target) restoreCardFocus(target, view.y);
    return !!target;
  }

  function renderNewOffers() {
    const params = new URLSearchParams(location.hash.split('?')[1] || '');
    sessionSet('atlas.lastSearch', location.hash);
    main.innerHTML = newOffersMarkup(params.get('volgorde'), Number(params.get('pagina') || 1));
    main.querySelectorAll('.result-card a[href^="#item/"]').forEach(link => {
      link.onclick = () => saveReturnView({
        focusId: link.closest('[data-record-id]').dataset.recordId,
        focusControl: link.closest('h2') ? 'title' : 'details',
        y: scrollY
      });
    });
    restoreReturnView();
    const view = resultView();
    const target = resultFocusTarget(main, view.focusId, view.focusControl);
    if (!target) return false;
    restoreCardFocus(target, view.y);
    return true;
  }

  function paperUrl(value) {
    if (typeof value !== 'string') return '';
    try {
      const url = new URL(value);
      return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : '';
    } catch { return ''; }
  }
  function paperUsage(url) {
    return /^https?:\/\/(?:dx\.)?doi\.org\/10\.\d{4,9}\//i.test(url) ? ' data-atlas-usage="paper-doi-open"' : '';
  }
  function paperDate(value) {
    return `<time datetime="${value}">${escapeHtml(dateLabel(value))}</time>`;
  }
  function listedPapers(data) {
    if (!Array.isArray(data?.papers)) throw new Error('Paperlijst ontbreekt');
    return data.papers.filter(paper => typeof paper?.title === 'string' && paper.title.trim() &&
      validDate(paper.published) && paperUrl(paper.url))
      .sort((a, b) => b.published.localeCompare(a.published) || a.title.localeCompare(b.title, 'nl') ||
      String(a.id || a.url).localeCompare(String(b.id || b.url), 'en'));
  }
  function paperAuthors(paper) {
    return Array.isArray(paper.authors) ? paper.authors.filter(name => typeof name === 'string' && name.trim()) : [];
  }
  function paperDoi(paper) {
    const url = new URL(paper.url);
    const doiPath = /^(dx\.)?doi\.org$/.test(url.hostname) ? url.pathname.slice(1) : '';
    return [paper.id, doiPath].find(value => typeof value === 'string' && /^10\.\d{4,9}\/[^\s\x00-\x1f\x7f]+$/i.test(value));
  }
  function paperQuery(query) {
    return normalize(query).length >= 5;
  }
  function matchingPapers(query) {
    if (!lastPaperEdition || !paperQuery(query)) return [];
    const key = query.trim().replace(/^(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:\s*)/i, '').toLowerCase();
    const title = normalize(query);
    const byDoi = /^10\.\d{4,9}\//.test(key);
    return listedPapers(lastPaperEdition).filter(paper => byDoi
      ? paperDoi(paper)?.toLowerCase() === key
      : (' ' + normalize(paper.title) + ' ').includes(' ' + title + ' '));
  }
  function paperRis(papers) {
    const types = {preprint:'UNPB', 'peer-reviewed':'JOUR', 'journal-article':'JOUR'};
    return papers.map(paper => {
      const doi = paperDoi(paper);
      const type = Object.hasOwn(types, paper.publicationType) ? types[paper.publicationType] : 'GEN';
      const names = paperAuthors(paper);
      const authors = Array.isArray(paper.risAuthors) && paper.risAuthors.length === paper.authors?.length &&
        paper.risAuthors.every(name => typeof name === 'string' && name.trim()) ? paper.risAuthors : names;
      const fields = [['TY', type], ...authors.map(name => ['AU', name]), ['TI', paper.title],
        ['PY', paper.published.slice(0, 4)], ['DA', paper.published.replaceAll('-', '/')],
        ['T2', paper.source], ['DO', doi], ['UR', paperUrl(paper.url)]];
      return fields.filter(([,value]) => typeof value === 'string' && value.trim())
        .map(([tag,value]) => `${tag}  - ${value.replace(/[\x00-\x1f\x7f-\x9f\u2028\u2029]+/g, ' ').trim()}`)
        .concat('ER  -', '').join('\r\n');
    }).join('\r\n');
  }
  function downloadPaperRis(papers) {
    const file = new Blob([paperRis(papers)], {type:'application/x-research-info-systems;charset=utf-8'});
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'ai-onderwijs-atlas-papers.ris';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function papersMarkup(data, papers = listedPapers(data)) {
    const cardsByUrl = new Map();
    for (const card of records) {
      for (const source of officialSources(card)) {
        if (source.url.startsWith('https://doi.org/')) cardsByUrl.set(source.url.toLowerCase(), card);
      }
    }
    const types = {preprint:'Preprint', 'journal-article':'Gepubliceerd tijdschriftartikel', 'peer-reviewed':'Peer-reviewed artikel'};
    const sources = Array.isArray(data.sources) ? data.sources.filter(item => typeof item?.name === 'string' && item.name.trim()) : [];
    const sourceList = sources.map(item => {
      const href = paperUrl(item.url);
      const name = href ? `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${escapeHtml(item.name)} ↗</a>` : escapeHtml(item.name);
      return `<li>${name} · ${validDate(item.checkedAt) ? `laatst gecontroleerd op ${paperDate(item.checkedAt)}` : 'controledatum onbekend'}</li>`;
    }).join('');
    const entries = papers.map(paper => {
      const authors = paperAuthors(paper).join(', ');
      const publicationType = Object.hasOwn(types, paper.publicationType) ? types[paper.publicationType] : 'Publicatietype niet vastgesteld';
      const url = paperUrl(paper.url);
      const card = cardsByUrl.get(url.toLowerCase());
      const origin = paper.dateSource === 'OpenAlex' ? ' <span>· Datum volgens OpenAlex</span>' : '';
      const citation = [`${authors || 'Auteurs niet vermeld'} (${paper.published.slice(0, 4)}).`, paper.title, paper.source, url].filter(Boolean).join('\n');
      return `<li><article><p class="paper-meta">${paperDate(paper.published)}${origin} <span>· ${publicationType}</span>${paper.access === 'open' ? ' <span>· Open access</span>' : ''}</p>
        <h2><a href="${escapeHtml(url)}"${paperUsage(url)} target="_blank" rel="noopener noreferrer">${escapeHtml(paper.title)} <span aria-hidden="true">↗</span></a></h2>
        <p class="paper-byline">${escapeHtml(authors || 'Auteurs niet vermeld')}${paper.source ? ` · <cite>${escapeHtml(paper.source)}</cite>` : ''}</p>
        ${typeof paper.summary === 'string' && paper.summary.trim() ? `<p class="paper-summary">${escapeHtml(paper.summary)}</p>` : ''}
        ${card ? `<p><a href="#item/${encodeURIComponent(card.id)}">Bekijk in de Atlas – ${escapeHtml(card.title)}</a></p>` : ''}
        <div class="paper-citation"><button class="btn secondary" type="button" data-copy-paper="${escapeHtml(citation)}" aria-label="Kopieer bronvermelding: ${escapeHtml(paper.title)}">Kopieer bronvermelding</button>
          <span role="status"></span><textarea rows="4" readonly hidden aria-label="Bronvermelding van ${escapeHtml(paper.title)}"></textarea></div></article></li>`;
    }).join('');
    const checked = validDate(data.checkedAt) ? `Laatste geslaagde controle op ${paperDate(data.checkedAt)}.` : 'Datum van de laatste geslaagde controle onbekend.';
    const partial = sources.some(item => !validDate(item.checkedAt) || item.checkedAt < data.checkedAt);
    const controls = papers.length ? `<div class="paper-actions"><label><input type="checkbox" data-open-papers> Alleen open access (${papers.filter(paper => paper.access === 'open').length})</label>
        <button type="button" class="btn secondary" data-download-ris>Download voor Zotero / EndNote (.ris)</button>
        <button type="button" class="btn secondary" data-share-papers>Deel deze paperselectie</button></div><p id="action-feedback" aria-live="polite"></p>
        <p class="paper-count" role="status" data-paper-count>${papers.length} ${papers.length === 1 ? 'paper' : 'papers'}</p>
        <div data-no-open-papers hidden><p>Bij geen van deze papers is open access bevestigd.</p><button type="button" class="btn secondary" data-show-all-papers>Toon alle papers</button></div>` : '';
    return `${controls}<p class="papers-checked">${checked}${partial ? ' De laatste geslaagde controle verschilt per bron.' : ''} Publicaties na de laatste broncontrole kunnen ontbreken.</p>
      ${sourceList ? `<details class="papers-sources"><summary>Gevolgde bronnen en controledatums</summary><ul>${sourceList}</ul></details>` : '<p>De gevolgde bronnen zijn voor deze lijst niet vermeld.</p>'}
      ${papers.length < data.papers.length ? '<p role="status">Enkele vermeldingen missen een bruikbare titel, publicatiedatum of bronlink.</p>' : ''}
      ${entries ? `<ol class="papers-list">${entries}</ol>` : `<p role="status">${data.papers.length ? 'Er zijn geen complete vermeldingen om te tonen.' : 'De laatste broncontrole bevatte geen papers voor deze selectie.'}</p>`}`;
  }
  function showPaperEdition(panel, data, notice = '') {
    const papers = listedPapers(data);
    panel.innerHTML = notice + papersMarkup(data, papers);
    if (!papers.length) return;
    const toggle = panel.querySelector('[data-open-papers]');
    const download = panel.querySelector('[data-download-ris]');
    const cards = panel.querySelectorAll('.papers-list li');
    let shown = papers;
    function update() {
      shown = toggle.checked ? papers.filter(paper => paper.access === 'open') : papers;
      cards.forEach((card, index) => { card.hidden = toggle.checked && papers[index].access !== 'open'; });
      const total = `${papers.length} ${papers.length === 1 ? 'paper' : 'papers'}`;
      panel.querySelector('[data-paper-count]').textContent = toggle.checked ? `${shown.length} van ${total}` : total;
      panel.querySelector('[data-no-open-papers]').hidden = shown.length > 0;
      download.disabled = !shown.length;
    }
    toggle.checked = new URLSearchParams(location.hash.split('?')[1]).get('toegang') === 'open';
    function changeAccess() {
      const params = new URLSearchParams(location.hash.split('?')[1]);
      if (toggle.checked) params.set('toegang', 'open');
      else params.delete('toegang');
      history.replaceState(null, '', '#papers' + (params.size ? '?' + params : ''));
      update();
    }
    update();
    toggle.onchange = changeAccess;
    panel.querySelector('[data-share-papers]').onclick = () => shareCurrentSelection('Bekijk deze selectie van papers over AI en onderwijs.', PUBLIC_ATLAS + location.hash, 'de paperselectie');
    panel.querySelector('[data-show-all-papers]').onclick = () => { toggle.checked = false; changeAccess(); toggle.focus(); };
    download.onclick = event => {
      if (!shown.length) return;
      downloadPaperRis(shown);
      if (event?.isTrusted) window.dispatchEvent(new Event('atlas-ris-downloaded'));
    };
  }
  let lastPaperEdition;
  let paperRequest;
  function requestPaperEdition() {
    if (!paperRequest) {
      paperRequest = fetch('data/papers.json', {cache:'no-cache'}).then(async response => {
        if (!response.ok) throw new Error('Paperlijst niet beschikbaar');
        const data = await response.json();
        listedPapers(data);
        lastPaperEdition = data;
      }).finally(() => { paperRequest = undefined; });
    }
    return paperRequest;
  }
  async function loadPapers(panel) {
    const status = main.querySelector('[data-paper-status]');
    status.textContent = 'Papers worden geladen. U kunt de links hierboven al gebruiken.';
    panel.setAttribute('aria-busy', 'true');
    panel.innerHTML = '';
    try {
      await requestPaperEdition();
      if (main.querySelector('[data-papers]') !== panel) return;
      showPaperEdition(panel, lastPaperEdition);
      status.textContent = '';
    } catch {
      if (main.querySelector('[data-papers]') !== panel) return;
      status.textContent = lastPaperEdition ? 'Verversen is niet gelukt. Hieronder staat de eerder geladen editie.'
        : 'De paperlijst kon niet worden geladen. Kies een van de links hierboven of probeer opnieuw.';
      const notice = '<button class="btn secondary" type="button">Probeer opnieuw</button>';
      if (lastPaperEdition) showPaperEdition(panel, lastPaperEdition, notice);
      else panel.innerHTML = notice;
      panel.querySelector('button').onclick = () => { document.querySelector('#papers-heading')?.focus(); loadPapers(panel); };
    } finally {
      panel.removeAttribute('aria-busy');
    }
  }
  function renderPapers() {
    main.innerHTML = `<section class="new-offers papers-page"><header class="page-intro"><h1 id="papers-heading" tabindex="-1">Papers over AI en onderwijs</h1>
      <details class="papers-sources"><summary>Hoe kiest de Atlas de papers?</summary>
        <p>De Atlas controleert de gevolgde tijdschriften dagelijks op oorspronkelijk onderzoek, overzichtsartikelen en overige tijdschriftartikelen met een expliciete AI-term in de titel.</p>
        <p>Per tijdschrift ziet u maximaal 6 papers uit de laatste 60 dagen tot en met de controledatum. De nieuwste staan bovenaan. We gebruiken waar mogelijk de eerste online publicatiedatum. Ontbreekt die bij Computers &amp; Education, dan tonen we de datum van OpenAlex. Die kan op de registratie van de DOI zijn gebaseerd.</p></details>
      <p><a href="#wat-werkt">Drie onderzoeken over leren met AI</a> · <a href="#onderzoek">Onderzoek doen of promoveren</a></p>
      </header><div role="status" aria-live="polite" data-paper-status></div><div data-papers></div></section>`;
    const panel = main.querySelector('[data-papers]');
    panel.onclick = event => {
      const button = event.target.closest('[data-copy-paper]');
      if (!button) return;
      const controls = button.closest('.paper-citation');
      return copyTextWithFallback(button, button.dataset.copyPaper, controls.querySelector('[role="status"]'), controls.querySelector('textarea'),
        'Bronvermelding gekopieerd.', 'Kopieer de geselecteerde bronvermelding.');
    };
    loadPapers(panel);
  }

  function renderLearningEvidence() {
    const cards = [
      {
        id: 'schrijven-feedback',
        question: 'Helpt AI-feedback een leerling om een betoog te verbeteren?',
        finding: 'Met AI-feedback verbeterden leerlingen hun eerste tekst iets meer dan bij zelfstandig herschrijven zonder feedback (d = 0,19). Bij een nieuw betoog vonden de onderzoekers geen aantoonbaar verschil.',
        comparison: '459 Duitse bovenbouwleerlingen schreven een betoog in het Engels als vreemde taal. Via loting binnen elke klas kreeg een deel feedback van GPT-3.5. De andere leerlingen kregen alleen de opdracht hun betoog te herzien.',
        limit: 'De teksten werden automatisch beoordeeld. De studie vergeleek één feedbackronde met geen feedback. Hoe AI-feedback zich verhoudt tot feedback van een docent of medeleerling blijft open.',
        independent: 'Laat de leerling zelf een standpunt formuleren, een argument kiezen en de alinea herschrijven. Vraag welke suggestie de leerling overneemt of verwerpt en waarom.',
        check: 'Geef morgen een andere stelling. Laat elke leerling zonder AI een alinea schrijven en beoordeel met hetzelfde criterium of het argument het standpunt ondersteunt.',
        doi: '10.1016/j.caeai.2023.100199', citation: 'Meyer e.a. · Computers and Education: Artificial Intelligence',
        date: '2023-12-29', dateLabel: '29 december 2023 online (jaargang 2024)'
      },
      {
        id: 'wiskunde-hints',
        question: 'Wat kan een leerling nog zelf na wiskunde oefenen met een chatbot?',
        finding: 'Tijdens het oefenen scoorden beide chatgroepen hoger. Op de toets direct erna scoorde de groep met de gewone chat gemiddeld 17% lager dan de groep zonder AI. Bij de hinttutor was het verschil met de groep zonder AI statistisch niet aantoonbaar.',
        comparison: 'Bijna 1.000 leerlingen van één Turkse middelbare school oefenden in vier wiskundelessen. Klassen werden door loting ingedeeld bij gewone GPT-4-chat, een tutor met door docenten voorbereide hints of oefenen met boek en aantekeningen. Iedereen maakte daarna een toets zonder hulpmiddelen.',
        limit: 'De 17% is een relatief verschil in toetsscore. Dit onderzoek volgde één school, één vak en één model. Of het effect later aanhield, is onbekend.',
        independent: 'Laat leerlingen zelf de eerste rekenstap zetten. Geef zo nodig één hint en laat ze uitleggen waarom de volgende stap uit hun eigen berekening volgt.',
        check: 'Geef morgen een vergelijkbare opgave met andere getallen, zonder chat of hints. Kijk afzonderlijk naar de gekozen aanpak en het antwoord.',
        doi: '10.1073/pnas.2422633122', citation: 'Bastani e.a. · PNAS',
        date: '2025-06-25', dateLabel: '25 juni 2025'
      },
      {
        id: 'ecologie-bronteksten',
        question: 'Kunnen studenten bij ecologie de bronteksten vervangen door een chatbot?',
        finding: 'Op de kennistoets zonder hulpmiddelen scoorde de groep met alleen tekst gemiddeld 50,54 punten. De groep met alleen de chatbot behaalde 47,48 punten, een aantoonbaar verschil. Tekst plus chatbot (49,51 punten) leverde geen aantoonbaar voordeel op boven alleen tekst.',
        comparison: '185 studenten van één Duitse universiteit werkten aan vragen over voedselverrijking en herstel van meren. Loting bepaalde welk materiaal zij kregen: twee bronteksten, een chatbot die alleen die teksten mocht gebruiken, of beide.',
        limit: 'Dit was één korte ecologietaak. Verdiepende vragen in de chats hingen samen met hogere toetsscores. De onderzoekers hebben het stellen van zulke vragen niet door loting toegewezen.',
        independent: 'Laat een student een verklaring van de chatbot naast de brontekst leggen. Vraag welke passage de verklaring ondersteunt en welke stap nog onderbouwing vraagt.',
        check: 'Leg morgen een ander voorbeeld van een meer voor. Laat studenten eerst zonder hulpmiddelen uitleggen wat er gebeurt en daarna in de tekst aanwijzen waarop hun uitleg steunt.',
        doi: '10.1007/s10956-026-10374-w', citation: 'Dietrich e.a. · Journal of Science Education and Technology',
        date: '2026-11-12', dateLabel: '12 november 2026'
      }
    ];
    main.innerHTML = `<section class="new-offers papers-page" aria-labelledby="evidence-heading">
      ${fromPracticeGuide() ? guideBack : ''}
      <header class="page-intro"><h1 id="evidence-heading" tabindex="-1">Wat lukt nog zonder AI?</h1>
        <p>Een beter resultaat met hulp zegt nog niet wat iemand daarna zelfstandig kan. Laat een nieuwe opdracht zonder AI maken en beoordeel die met hetzelfde criterium. Bekijk hieronder hoe dit uitpakt bij schrijven, wiskunde en ecologie.</p></header>
      <ul class="papers-list">${cards.map(card => `<li><article aria-labelledby="${card.id}">
        <h2 id="${card.id}">${escapeHtml(card.question)}</h2><p class="paper-summary">${escapeHtml(card.finding)}</p>
        <details class="papers-sources"><summary>Wie deden mee en wat is vergeleken?</summary>
          <p class="paper-summary">${escapeHtml(card.comparison)}</p><p class="paper-summary">${escapeHtml(card.limit)}</p></details>
        <p class="paper-summary"><strong>Zelf doen</strong> · ${escapeHtml(card.independent)}</p>
        <p class="paper-summary"><strong>Check voor morgen</strong> · ${escapeHtml(card.check)}</p>
        <p class="paper-meta"><a href="https://doi.org/${card.doi}">${escapeHtml(card.citation)}</a> · <time datetime="${card.date}">${escapeHtml(card.dateLabel)}</time></p>
      </article></li>`).join('')}</ul>
      <aside class="source-policy"><h2>Hoe breed gelden deze resultaten?</h2>
        <p>Stanford SCALE bundelde op 10 november 2026 in totaal 52 gerandomiseerde en quasi-experimentele onderzoeken. Hulp bij oefenen en feedback gaf wisselende resultaten. Veel onderzoek betrof het hoger onderwijs. Of leerwinst op lange termijn aanhoudt, is nog onzeker. <a href="https://scale.stanford.edu/ai/evidence-base-review/evidence-base-ai-k12-november-review">Lees het overzicht van Stanford SCALE</a>.</p>
        <p>De lesvoorstellen en checks zijn redactionele uitwerkingen van de Atlas. U kunt ermee zien wat uw leerlingen of studenten zelfstandig laten zien.</p>
      </aside></section>`;
  }

  function practiceCasesMarkup() {
    return `<section class="guide-block" aria-labelledby="praktijkvoorbeelden-heading">
      <h2 id="praktijkvoorbeelden-heading">Hoe ging het op een school en een universiteit?</h2>
      <div class="guide-examples">
        <article><h3>Fortior · Een les voor het ontdeklab</h3>
          <p>Voor de leerlijn wetenschap en technologie van groep 1 tot en met 8 maakte Fortior al lessen met experts. Het team gaf een eigen chatbot stapsgewijs informatie om nieuwe lesideeën in hetzelfde format te ontwerpen.</p>
          <p><strong>Wat kwam eruit?</strong> Volgens Fortior waren de ideeën bruikbaar als opstap voor leerlingen die al zelfstandiger werkten. De lessen waren korter en minder gedetailleerd. Ook de afbeeldingen vroegen nog aandacht. Het praktijkverhaal rapporteert geen meting van leerwinst of bespaarde tijd.</p>
          <p><strong>Vraag voor uw team</strong> · Welke instructiestap of afbeelding moet een collega eerst met een beginnende leerling doorlopen?</p>
          <p><a href="#item/open-leermateriaal-ai-in-de-klas-pilotscholen">Bekijk de Atlas-kaart van de pilotscholen</a> · <a href="https://www.openleermateriaal.nl/ai-in-de-klas-zo-doen-pilots-het/">Praktijkverhaal bij Impuls Open Leermateriaal</a> (4 oktober 2025)</p>
        </article>
        <article><h3>Universiteit van Amsterdam · Feedback op de eerste onderzoeksvraag</h3>
          <p>Studenten in de bachelor Future Planet Studies legden hun onderzoeksvraag voor aan een speciaal ingestelde chatbot. Die reageerde met vragen en feedback op onderdelen. De student moest de onderzoeksvraag zelf aanscherpen.</p>
          <p><strong>Wat viel op?</strong> De projectbegeleider meldde dat studenten met die eerste stap verder konden en dat begeleiders tijd wonnen. Deelname aan de pilots was vrijwillig. De bron geeft voor dit vak geen tijdmeting of vergelijking van de kwaliteit van onderzoeksvragen.</p>
          <p><strong>Vraag voor uw team</strong> · Kan de student na de feedback zelf uitleggen waarom de vraag uitvoerbaar is en welke afbakening nodig was?</p>
          <p><a href="#item/uva-pilots-generatieve-ai-beveiligde-omgeving">Bekijk de Atlas-kaart van de UvA-pilots</a> · <a href="https://communities.surf.nl/vraagbaak-online-onderwijs/artikel/uva-doet-ai-onderwijspilots-in-eigen-beveiligde-omgeving-het">Interview met de UvA-projectbegeleiders bij SURF</a> (15 november 2024)</p>
        </article>
      </div></section>
      <section class="guide-block" aria-labelledby="toekomstgesprek-heading">
        <h2 id="toekomstgesprek-heading">Wat willen we dat iemand straks zelf kan beslissen?</h2>
        <p>Stel dat een beginnend professional morgen een overtuigend AI-advies krijgt dat niet past bij de persoon tegenover hem of haar. Welke ervaring heeft die professional vandaag nodig om dat te herkennen, bij te sturen en de keuze uit te leggen?</p>
        <p><strong>Maak één keuze voor de volgende les</strong> · Laat studenten eerst zelf een afweging maken en daarna AI om een tegenargument vragen. Of geef een AI-advies als vertrekpunt en laat studenten eerst de ontbrekende informatie zoeken bij de mensen om wie het gaat. Bespreek welke aanpak de vaardigheid oefent die u wilt behouden.</p>
        <p><strong>Kom erop terug</strong> · Geef de volgende les een nieuwe situatie zonder AI. Laat elke student benoemen wiens perspectief telt, wat onzeker blijft en wie de beslissing kan herzien.</p>
        <p>Dit is een gespreksvoorstel van de Atlas. TNO gebruikt vier mogelijke toekomstbeelden voor werk en verschillende betrokkenen om keuzes van nu te bespreken. UNESCO benoemt mensgericht en kritisch oordelen als leerdoel. <a href="#item/tno-scenariospel-werkzekerheid">TNO-scenariospel werkzekerheid</a> · <a href="#item/unesco-ai-competency-framework-students">UNESCO-kader voor leerlingen</a></p>
      </section>`;
  }

  function sortRecords(list) {
    if (state.sort === 'az') return list.sort((a, b) => a.title.localeCompare(b.title, 'nl'));
    if (state.sort === 'added' || isPublicationSort()) {
      const dateOf = state.sort === 'added' ? addedDate : publicationDate;
      const dates = new Map(list.map(record => [record, dateOf(record)]));
      return list.sort((a, b) => {
        const aDate = dates.get(a), bDate = dates.get(b);
        // Gebruik uitsluitend de gekozen datumsoort; onbekende datums blijven onderaan.
        if (Boolean(aDate) !== Boolean(bDate)) return aDate ? -1 : 1;
        const order = state.sort === 'published-oldest' ? aDate.localeCompare(bDate) : bDate.localeCompare(aDate);
        return order || a.title.localeCompare(b.title, 'nl') || a.id.localeCompare(b.id);
      });
    }
    const ranked = sortByRelevance(list, state);
    if (!isFundingSelection()) return ranked;
    const priority = {open_call:0, planned:1, in_development:1, closed_call:3, archived:3};
    const ranks = new Map(ranked.map(record => [record, priority[effectiveStatus(record)] ?? 2]));
    return ranked.sort((a, b) => {
      const byStatus = ranks.get(a) - ranks.get(b);
      if (byStatus || ranks.get(a) !== 0) return byStatus;
      return compareDeadlines(a, b);
    });
  }
  function classroomPriority(record, sectors) {
    if (record.offerCategory !== 'materials' || effectiveStatus(record) !== 'available' || !primarySource(record)) return 0;
    if (lessonForSectors(record, sectors)) return 2;
    const forLearners = (record.audiences || []).some(role => /(?:^|[- ])(?:leerlingen|studenten)$/i.test(role));
    const format = normalize([record.subtype, ...(record.keywords || [])].join(' '));
    return Number(forLearners && /\b(?:werkblad|knipblad|leerlingblad|lespakket|oefening|practicum|lessenreeks)\b/.test(format));
  }
  function sortByRelevance(list, criteria) {
    const scores = new Map(list.map(record => [record, relevance(record, criteria)]));
    if (criteria.type === 'materials' && isLessonSelection(criteria)) {
      const sectors = filterValues('sector', criteria.sector);
      const priorities = new Map(list.map(record => [record, classroomPriority(record, sectors)]));
      return list.sort((a, b) => priorities.get(b) - priorities.get(a) || scores.get(b) - scores.get(a));
    }
    return list.sort((a, b) => scores.get(b) - scores.get(a));
  }
  function facetCounts() {
    const keys = Object.keys(facetValues);
    const counts = Object.fromEntries(keys.map(key => [key, new Map()]));
    const selected = activeFilters(state).filter(([key]) => key !== 'vak');
    const subjects = values('vak');
    for (const record of records) {
      const options = Object.fromEntries(keys.map(key => [key, new Set(facetValues[key](record))]));
      const failed = selected.filter(([key, choices]) => !choices.some(value => options[key].has(value)));
      const queryMatchesRecord = (!subjects.length || subjects.some(value => subjectMatches(record, value))) && queryMatches(record, state.q);
      for (const key of keys) {
        // A choice counts matches with the other filters still applied.
        const matchesOthers = !failed.length || (failed.length === 1 && failed[0][0] === key);
        const increment = Number(queryMatchesRecord && matchesOthers);
        for (const option of options[key]) {
          counts[key].set(option, (counts[key].get(option) || 0) + increment);
        }
      }
    }
    return counts;
  }
  function hasIntent() {
    return Boolean(state.all === '1' || state.q || FILTER_KEYS.some(key => values(key).length) || state.sort !== 'relevant');
  }

  // Recognise the teacher's action before a question about students is
  // sent to the lesson directory. Marking and redesign need different sources.
  function assessmentAction(text) {
    if (!/\b(?:ai|chatgpt)\b/.test(text) ||
        /\b(?:niet|geen|zonder|mag|mogen|fraude|uploaden|les|lessen|lesmateriaal|werkblad|training|cursus|boek)\b/.test(text)) return '';
    if (/\b(?:nakijken|na te kijken)\b|^hoe kijk(?:en)? .*?\bna\b/.test(text) &&
        /\b(?:toets(?:en)?|tentamens?|examens?|met ai (?:wil |laten )?nakijken|nakijken met ai)\b/.test(text)) return 'mark';
    if (/\b(?:toets(?:en)?|tentamen|examen)\b/.test(text) && /\b(?:aanpassen|pas .* aan|herontwerp|herontwerpen|herzie|herzien|bestendig)\b/.test(text)) return 'design';
    if (/^hoe /.test(text) && (/\btoets\b/.test(text) && /\bleerdoelen\b/.test(text) ||
        /\bcijfer\b/.test(text) && /\bcontrole\b/.test(text) ||
        /\bmeerkeuze(?:vraag|vragen)\b/.test(text) ||
        /^hoe kom ik er .* achter wat /.test(text) && /\b(?:werkstuk|verslag|opdracht)\b/.test(text))) return 'question';
    return '';
  }
  // Only fold known sentence frames. Keep every other word (e.g. the
  // subject, an exam format or a product) as an additional requirement.
  function assessmentTopic(action, text) {
    if (!action) return '';
    const question = text.replace(/\b(?:in het|voor het)\b/g, ' ').replace(/\s+/g, ' ').trim();
    if (action === 'question') return question;
    const topic = question.replace(/^waar moet ik op letten als ik /, '')
      .replace(/^(?:hoe )?(?:kan ik|kunnen we|kunnen wij|ik wil|we willen) /, '');
    if (action === 'mark') {
      const words = topic.replace(/^hoe kijk(?:en)? (?:ik|we|wij) (?:(.+?) )?na\b/, '$1 nakijken')
        .replace(/\bna te kijken\b/g, 'nakijken')
        .replace(/\bmet behulp van\b/g, 'met')
        .replace(/\bai (?:gebruiken|inzetten) om\b/g, 'ai')
        .replace(/\bvan (?:mijn |de )?(?:leerlingen|studenten)\b/g, ' ')
        .replace(/\b(?:een|de|deze|het|mijn|met|wil|laten|toets|toetsen|in|voor)\b/g, ' ').replace(/\s+/g, ' ').trim();
      return /^(?:nakijken ai|ai nakijken)$/.test(words) ? 'nakijken met AI' : words;
    }
    if (action === 'design') {
      if (/\bai bestendig\b/.test(topic)) return topic.replace(/\b(?:mijn|een|de|maken)\b/g, ' ').replace(/\s+/g, ' ').trim();
      const extra = topic.replace(/\b(?:als|wanneer|nu) (?:mijn |de )?(?:studenten|leerlingen) (?:generatieve )?(?:ai|chatgpt) gebruiken\b/g, '')
        .replace(/\b(?:vanwege|door|met|bij|aan) (?:generatieve )?ai\b/g, '')
        .replace(/\bvoor (?:studenten|leerlingen) die (?:generatieve )?(?:ai|chatgpt) gebruiken\b/g, '')
        .replace(/\b(?:hoe|ik|we|wij|mijn|onze|een|de|bestaande|aanpassen|pas|aan|herontwerp|herontwerpen|herzie|herzien)\b/g, ' ')
        .replace(/\s+/g, ' ').trim();
      return ['toetsontwerp', extra].filter(Boolean).join(' ');
    }
    return '';
  }
  function interpretNaturalQuery(rawQuery, normalized, practice) {
    // In a classroom task "onderzoek" describes the activity. Do not
    // restrict results to organisations in the separate research sector.
    const classroom = window.AtlasSearch.classroomQuestion(normalized);
    const researchContext = classroom && /\b(?:tijdens|bij|in) (?:hun |het )?onderzoek\b/.test(normalized);
    let residual = ` ${normalized} `;
    const found = { audience: [], theme: [], sector: [], type: [], scholingsvorm: [] };
    const consume = phrase => { residual = residual.replaceAll(` ${normalize(phrase)} `, ' '); };
    if (practice) {
      if (practice.type) found.type.push(practice.type);
      if (practice.scholingsvorm) {
        let format = practice.scholingsvorm;
        if (format === TEAM_FORMATS) {
          const guidance = residual.match(GUIDANCE_PHRASE);
          if (guidance) {
            format = guidance[0].startsWith('zonder ') ? 'Zelf een teamsessie geven' : 'Met begeleider';
            consume(guidance[0]);
          } else if (practice.terms.some(term => phrasePresent(residual, 'begeleide ' + term))) {
            format = 'Met begeleider';
            consume('begeleide');
          }
        }
        found.scholingsvorm.push(format);
      }
      if (practice.theme) found.theme.push(practice.theme);
      practice.terms.forEach(consume);
      if (practice.keyword === 'afspraken') ['met mijn team', 'met ons team', 'met het team'].forEach(consume);
    }
    Object.entries(SECTOR_QUERY_NAMES).forEach(([sector, names]) => {
      for (const name of names) {
        if (phrasePresent(residual, name)) { found.sector.push(...sector.split(',')); consume(name); }
      }
    });
    const remaining = residual;
    Object.entries(ROLE_ALIASES).forEach(([alias, role]) => {
      if (phrasePresent(remaining, alias)) { found.audience.push(role); consume('als ' + alias); consume(alias); }
    });
    Object.entries(THEME_RULES).forEach(([theme, terms]) => {
      if (researchContext && theme === 'Onderzoek') return;
      const matches = terms.filter(term => phrasePresent(remaining, term));
      if (matches.length) { found.theme.push(theme); matches.forEach(consume); }
    });
    SECTORS.forEach(sector => {
      if (researchContext && sector === 'Onderzoek') return;
      if (phrasePresent(normalized, sector)) { found.sector.push(sector); consume(sector); }
    });
    Object.entries(TYPE_QUERY_RULES).forEach(([type, terms]) => {
      const matches = terms.filter(term => phrasePresent(remaining, term));
      if (matches.length) { found.type.push(type); matches.forEach(consume); }
    });
    if (found.type.includes('Subsidie of call,Subsidie')) {
      found.theme = found.theme.filter(theme => theme !== 'Subsidies en financiering');
    }
    // Keep the question intact until the lesson parser has seen "hoe kan ik ... laten".
    const action = assessmentAction(normalized);
    if (action === 'mark' && !found.theme.length) found.theme.push('Toetsing en examinering');
    const structured = Object.values(found).some(items => items.length);
    const remainingQuery = residual.trim();
    const assessment = assessmentTopic(action, remainingQuery);
    const topic = structured && !practice && (classroom || remainingQuery.startsWith('hoe '))
      ? lessonQuestionTopic(remainingQuery) : remainingQuery;
    const words = topic.split(/\s+/);
    const keep = structured && !practice ? window.AtlasSearch.lessonPhraseWords(words) : null;
    const rest = words.filter((token, i) => keep?.has(i) ||
      (token && !QUERY_STOPWORDS.has(token) && !REQUEST_WORDS.has(token) && !(classroom && token === 'hun') && !(practice && token === 'ai')));
    if (practice?.keyword) rest.push(practice.keyword);
    if (!rest.length && practice?.fallback) rest.push(practice.fallback);
    return { q: assessment || (structured ? rest.join(' ') : rawQuery.trim()), ...Object.fromEntries(Object.entries(found).map(([key, items]) => [key, [...new Set(items)].join(',')])) };
  }
  const inferredFilterKeys = ['audience', 'theme', 'sector', 'type', 'cost', 'language', 'vak', 'scholingsvorm'];
  function inferredChoices(criteria) {
    return (criteria.afgeleid || '').split('|').map(pair => pair.split(':')).filter(([key, value]) =>
      inferredFilterKeys.includes(key) && value && filterValues(key, criteria[key]).includes(value));
  }
  function keepOrigins(criteria, choices) {
    if (choices.length) criteria.afgeleid = choices.map(pair => pair.join(':')).join('|');
    else delete criteria.afgeleid;
  }
  function explicitQueryBase(criteria) {
    const base = {...criteria};
    for (const [key, value] of inferredChoices(criteria)) {
      base[key] = serializeFilterValues(key, filterValues(key, base[key]).filter(item => item !== value));
    }
    delete base.afgeleid;
    return base;
  }
  function explicitWorkshop(query) {
    // Keep ordinary workshop titles and questions about pupil guidance as text.
    const guided = query.match(/\bbegeleide (?:ai )?(?:workshops?|training(?:en)?)\b/);
    if (guided) return {terms: [guided[0]], type: 'Training', scholingsvorm: 'Met begeleider'};
    const guidance = query.match(GUIDANCE_PHRASE);
    if (!guidance) return;
    const noun = ['workshop', 'workshops', 'training', 'trainingen'].find(word => phrasePresent(query, word + ' ' + guidance[0]));
    if (noun) return {terms: [noun], type: 'Training', scholingsvorm: TEAM_FORMATS};
  }
  function criteriaForQuery(rawQuery, previous = state) {
    // Keep ordinary searches visible and combine them with explicit filters.
    const raw = rawQuery.trim();
    if (raw && raw === previous.q) return {...previous};
    const {text:query, cost, language} = window.AtlasSearch.queryRequirements(raw);
    const base = explicitQueryBase(previous);
    const normalized = normalize(query);
    const practice = PRACTICE_QUERIES.find(rule => (!rule.action || rule.action.test(normalized)) &&
      rule.terms.some(term => phrasePresent(normalized, term))) || explicitWorkshop(normalized);
    const isQuestion = /^(?:ik|wij|we|hoe|waar|welke?|kan ik|kunnen we)\b/.test(normalized);
    const taskFragment = practice && (practice.scholingsvorm || practice.action || /\b(?:vinden|zoeken|geven|maken|voorbereiden)\b/.test(normalized) ||
      /^(?:een )?(?:les(?:sen|geven)? (?:over|met) ai|teamafspraken|teamscholing|teamtraining)\b/.test(normalized));
    const task = teacherQuestion(normalized);
    const natural = isQuestion || taskFragment || task;
    if (!natural && !cost && !language) return {...base, q:query};
    // In a decision question the AI pilot is the subject, not a request for pilot case studies.
    const filterText = task === 'pilotDecision' ? normalized.replace(/\bai pilot\b/g, ' ') : normalized;
    const interpreted = natural ? interpretNaturalQuery(query, filterText, practice) : {q:query};
    const criteria = { ...base, q: task ? query : interpreted.q };
    if (cost && !base.cost) criteria.cost = cost;
    if (language && !base.language) criteria.language = language;
    if (task === 'ecology' && !base.vak && /\b(?:biologie|biologieles)\b/.test(normalized) && subjectNames.has('biologie')) {
      criteria.vak = subjectNames.get('biologie');
    }
    ['audience', 'theme', 'sector', 'type', 'scholingsvorm'].forEach(key => {
      if (interpreted[key] && !base[key]) criteria[key] = interpreted[key];
    });
    const inferred = inferredFilterKeys.filter(key => criteria[key] && !base[key])
      .flatMap(key => filterValues(key, criteria[key]).map(value => [key, value]));
    keepOrigins(criteria, inferred);
    return criteria;
  }
  function applyNaturalQuery(rawQuery) { state = criteriaForQuery(rawQuery); }

  function latestChangeDate(record, type = '') {
    const dates = (record.changeHistory || [])
      .filter(change => (!type || change.type === type) && change.type !== 'migrated')
      .map(change => change.date).filter(Boolean).sort();
    return dates.at(-1) || '';
  }
  function dateLabel(value) {
    if (!value) return 'Nog niet gecontroleerd';
    const date = new Date(`${value}T12:00:00`);
    return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat('nl-NL', { day: 'numeric', month: 'short', year: 'numeric' }).format(date);
  }
  function recordsForCriteria(criteria = {}) {
    const selected = activeFilters(criteria);
    return records.filter(record => queryMatches(record, criteria.q) &&
      selected.every(([key, choices]) => key === 'vak'
        ? choices.some(value => subjectMatches(record, value))
        : facetValues[key](record).some(value => choices.includes(value))));
  }
  function criteriaHref(criteria = {}) {
    const params = new URLSearchParams();
    Object.entries(criteria).forEach(([key, value]) => value && params.set(key, value));
    return `#zoeken${params.size ? `?${params}` : ''}`;
  }
  function taskTile(task, personas = []) {
    const criteria = { ...task.query, audience: personas.join(',') };
    const count = task.href === '#boeken' ? booksPageRecords().length : recordsForCriteria(criteria).length;
    return `<a class="task-tile" href="${escapeHtml(task.href || criteriaHref(criteria))}"><strong>${escapeHtml(task.label)}</strong><span>${escapeHtml(task.detail)}</span><small>${count} resultaten</small></a>`;
  }
  function trustTone(record) {
    const status = effectiveStatus(record);
    if (['needs_verification', 'unknown'].includes(status) || !['verified', 'recently_checked'].includes(record.verificationStatus)) return 'is-uncertain';
    if (['available', 'open_call'].includes(status)) return 'is-confirmed';
    return 'is-neutral';
  }
  function officialSources(record) {
    return (record.sourceUrls || []).filter(item => item.sourceType === 'official' && /^https?:\/\//i.test(item.url || ''));
  }
  function primarySource(record) { return officialSources(record)[0] || null; }
  function sourceUsage(record) {
    if (isFunding(record)) return ' data-atlas-usage="funding-open"';
    return record.offerCategory === 'materials' ? ` data-atlas-usage="lesson-open" data-atlas-item-id="${escapeHtml(record.id)}"` : '';
  }
  const TRAINING_ACTIONS = new Set(['Open workshopkit', 'Volg de zelfstudie', 'Bekijk de cursus bij de aanbieder', 'Bekijk de sessie en meld uw team aan']);
  function sourceActionLabel(record) {
    if (record.recordType === 'training') {
      const action = primarySource(record)?.label;
      if (TRAINING_ACTIONS.has(action)) return action;
    }
    if (isFunding(record)) return record.recordType === 'funding_call' ? 'Officiële oproep en voorwaarden' : 'Officiële regeling en voorwaarden';
    if (record.offerCategory === 'materials') return 'Bekijk materiaal';
    if (record.legacyType === 'Raamwerk') return 'Bekijk raamwerk';
    if (record.recordType === 'guidance' && record.subtype) {
      return ({ Kennissite: 'Bekijk kennisbank', Kennisartikel: 'Lees artikel', Whitepaper: 'Lees whitepaper',
        Kader: 'Bekijk kader', Toetsingskader: 'Bekijk kader', Checklist: 'Bekijk checklist',
        Toolkit: 'Bekijk toolkit', Stappenplan: 'Bekijk stappenplan',
        'PDF-handreiking': 'Bekijk handreiking', 'Methodologische handreiking': 'Bekijk handreiking'
      })[record.subtype] || 'Bekijk informatie';
    }
    return ({ organization: 'Naar organisatie', training: 'Bekijk scholingsinformatie', funding_call: 'Bekijk call',
      subsidy: 'Bekijk subsidie', guidance: 'Bekijk handreiking', legislation: 'Lees wetgeving',
      standard: 'Bekijk standaard', practice_example: 'Bekijk voorbeeld', research_project: 'Bekijk onderzoek',
      pilot: 'Bekijk pilot', programme: 'Bekijk programma', community: 'Naar community',
      policy_document: 'Bekijk beleid', product: 'Bekijk aanbod', service: 'Bekijk aanbod'
    })[record.recordType] || 'Bekijk bron';
  }
  const PUBLIC_ATLAS = 'https://aionderwijsatlas.nl/';
  function publicItemUrl(record) {
    return `${PUBLIC_ATLAS}aanbod/${encodeURIComponent(record.id)}/`;
  }
  function sourceCitation(record) {
    if (record.recordType === 'book') {
      const {authors, year, isbn} = bookIdentity(record);
      return [[authors, year && `(${year})`].filter(Boolean).join(' '), record.title, record.providerName,
        isbn && `ISBN ${isbn}`, ...officialSources(record).map(item => item.url),
        publicItemUrl(record)].filter(Boolean).join('\n');
    }
    return [record.title,
      ...(record.providerName ? [`Aanbieder: ${record.providerName}`] : []),
      ...(publicationDate(record) ? [`Publicatiedatum: ${dateLabel(publicationDate(record))}`] : []),
      ...officialSources(record).map(item => `${item.label || 'Officiële bron'}: ${item.url}`),
      `AI & Onderwijs Atlas Nederland: ${publicItemUrl(record)}`
    ].join('\n');
  }
  async function copySourceCitation(record) {
    const feedback = document.querySelector('#detail-feedback');
    const fallback = document.querySelector('#citation-fallback');
    const text = sourceCitation(record);
    try {
      await navigator.clipboard.writeText(text);
      if (document.querySelector('#citation-fallback') !== fallback) return;
      fallback.hidden = true;
      feedback.textContent = 'Bronvermelding gekopieerd.';
    } catch {
      if (document.querySelector('#citation-fallback') !== fallback) return;
      fallback.hidden = false;
      const field = document.querySelector('#source-citation');
      field.value = text;
      field.focus();
      field.select();
      feedback.textContent = 'Kopieer de geselecteerde bronvermelding.';
    }
  }
  const LISTING_NOTICE = 'Opname in de Atlas betekent geen goedkeuring, kwaliteitsbeoordeling of aanbeveling van het aanbod of de aanbieder.';
  function factValue(value) {
    return value && value !== 'Nog niet ingevuld' ? value : 'Niet vastgesteld';
  }
  function costLabel(record) {
    return ({ free: 'Gratis', paid: 'Betaald', freemium: 'Gratis en betaald' })[record.costType] || 'Kosten onbekend';
  }
  function accessLabel(record) {
    return ACCESS_LABELS[record.accessType] || ACCESS_LABELS.unknown;
  }
  function recordLanguages(record) {
    return record.language?.length ? [...new Set(record.language)] : ['unknown'];
  }
  function languageLabel(code) {
    return Object.hasOwn(LANGUAGE_LABELS, code) ? LANGUAGE_LABELS[code] : code;
  }
  function languageList(record) {
    return recordLanguages(record).map(languageLabel).join(', ');
  }
  function commercialLabel(record) {
    const evidence = record.commercialEvidence;
    const supported = evidence && /^https:\/\//.test(evidence.url || '') && evidence.note && validDate(evidence.checkedOn);
    if (supported && record.commercialStatus === 'commercial') return 'Commercieel aanbod';
    return '';
  }
  function commercialBadge(record) {
    const label = commercialLabel(record);
    if (!label) return '';
    return `<span class="commercial-label${label === 'Commercieel aanbod' ? ' is-commercial' : ''}">${escapeHtml(label)}</span>`;
  }
  function commercialDetails(record) {
    if (!commercialLabel(record)) return '';
    const evidence = record.commercialEvidence;
    return `<h2>Commercieel aanbod</h2><p>${escapeHtml(evidence.note)} <a href="${escapeHtml(evidence.url)}" target="_blank" rel="noopener noreferrer">Bron voor deze vermelding ↗</a> · Broncontrole ${escapeHtml(dateLabel(evidence.checkedOn))}.</p>`;
  }
  function offerFacts(record) {
    const funding = isFunding(record);
    const bookFacts = record.recordType === 'book' ? [
      ['Auteur(s)', factValue((record.authors || []).join(', '))],
      ['Boeksoort', bookCategoryLabel(record.bookCategory)],
      ['ISBN', factValue(record.isbn)],
      ['Omvang', record.pageCount ? `${record.pageCount} pagina's` : 'Niet vastgesteld']
    ] : [];
    return [
      ['Aanbieder', factValue(record.providerName)],
      ['Soort aanbod', offerLabel(record)],
      ...bookFacts,
      ['Vorm', factValue(record.subtype)],
      ['Voor wie', factValue((record.audiences || []).join(', '))],
      ['Sector', factValue((record.sectors || []).filter(sector => sector !== 'VSO').join(', '))],
      ...(record.subjects?.length ? [['Vakgebied', record.subjects.join(', ')]] : []),
      ['Beschikbaarheid', displayStatus(record)],
      ['Kosten', costLabel(record)],
      ['Toegang', accessLabel(record)],
      ['Taal', languageList(record)],
      ['Geografische reikwijdte', factValue(record.geographicScope)],
      ['Verschenen op', publicationDate(record) ? dateLabel(publicationDate(record)) : 'Publicatiedatum onbekend'],
      ['Nieuw in de Atlas sinds', addedDate(record) ? dateLabel(addedDate(record)) : 'Datum niet vastgelegd'],
      ['Broncontrole', validDate(record.lastVerified) ? dateLabel(record.lastVerified) : 'Datum niet vastgelegd'],
      ...(!funding ? [['Deadline', factValue(record.applicationDeadline || record.fundingDeadline)]] : [])
    ];
  }

  function searchForm(id) {
    return `<form class="atlas-search" role="search" autocomplete="off">
      <label for="${id}">Uw vraag of zoekterm</label>
      <div class="search-row"><input id="${id}" type="search" role="combobox" value="${escapeHtml(state.q)}" placeholder="Bijv. vo biologie 45 min" aria-controls="search-suggestions" aria-autocomplete="list" aria-expanded="false"><button class="btn" aria-label="Zoeken">Zoeken</button></div>
      <div class="suggestions" id="search-suggestions" hidden></div>
    </form>`;
  }
  function popularLinks(className = '', persona = '') {
    const candidates = ['Toetsing', 'AI Act', 'Privacy', 'Prompting', 'Subsidies', 'Veilige AI', 'Curriculum', 'AI-geletterdheid'];
    const available = candidates.filter(query => records.some(record => queryTerms(query).some(term => recordText(record).includes(term))));
    return `<div class="popular ${className}">${available.map(query => { const count = recordsForCriteria({ q: query, audience: persona }).length; return `<a href="#zoeken?q=${encodeURIComponent(query)}${persona ? `&audience=${encodeURIComponent(persona)}` : ''}"><span>${escapeHtml(query)}</span><small>${count}</small></a>`; }).join('')}</div>`;
  }
  function directUsable() {
    const pool = records.filter(record => statusLabel(record) === 'Direct beschikbaar' && (record.sourceUrls || []).length && !['Organisatie', 'Geïdentificeerde behoefte'].includes(typeLabel(record)))
      .sort((a, b) => (PRACTICAL_PRIORITY[typeLabel(b)] || 0) - (PRACTICAL_PRIORITY[typeLabel(a)] || 0) || a.title.localeCompare(b.title, 'nl'));
    const selected = [], usedTypes = new Set();
    pool.forEach(record => { if (selected.length < 4 && !usedTypes.has(typeLabel(record))) { selected.push(record); usedTypes.add(typeLabel(record)); } });
    pool.forEach(record => { if (selected.length < 4 && !selected.includes(record)) selected.push(record); });
    return selected;
  }
  function teaserCard(record, label = '') {
    const sourceItem = primarySource(record);
    return `<article class="teaser-card"><div class="teaser-top"><span class="type-label">${escapeHtml(label || offerLabel(record))}</span></div>
      <h3><a href="#item/${escapeHtml(record.id)}">${escapeHtml(record.title)}</a></h3>
      <p class="provider">${escapeHtml(record.providerName || 'Aanbieder niet vastgesteld')}</p>${commercialBadge(record)}
      <div class="teaser-meta"><span class="status-text ${trustTone(record)}">${escapeHtml(statusLabel(record))}</span>${sourceItem ? '<span>Officiële bron</span>' : ''}</div>
      <a class="teaser-link" href="#item/${escapeHtml(record.id)}">Bekijk aanbod <span aria-hidden="true">→</span></a></article>`;
  }
  function emailShareHref(record) {
    const itemUrl = publicItemUrl(record);
    const subject = `AI & Onderwijs Atlas: ${record.title}`.replace(/[\r\n]+/g, ' ');
    const body = [
      'Bekijk dit aanbod in de AI & Onderwijs Atlas Nederland:', '',
      record.title,
      ...(record.providerName ? [`Aanbieder: ${record.providerName}`] : []),
      '', itemUrl
    ].join('\r\n');
    return `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  }
  function fundingApplicants(record) {
    return (record.applicantTypes || []).join(', ') || record.eligibility || 'Zie de officiële voorwaarden';
  }
  function fundingAmount(record) {
    const amount = typeof record.fundingAmount === 'string' ? record.fundingAmount.trim() : '';
    return amount === 'Nog niet ingevuld' ? '' : amount;
  }
  function practicalDateRows(record, markup = true, today = todayInNetherlands()) {
    const deadline = validDate(record.applicationDeadline) || validDate(record.fundingDeadline);
    if (isFunding(record)) {
      const instant = deadlineInstant(record);
      if (instant) {
        const label = new Intl.DateTimeFormat('nl-NL', {dateStyle:'medium', timeStyle:'short', timeZone:'Europe/Amsterdam'}).format(new Date(instant));
        return [['Aanvraagdeadline', `${markup ? `<time datetime="${escapeHtml(instant)}">${escapeHtml(label)}</time>` : label} (Nederlandse tijd)`]];
      }
      if (!deadline) {
        const period = record.availabilityText?.trim();
        const text = period && /doorlopend|per call|subsidieplafond|ophaalmoment/i.test(period) ? period : 'Geen uiterste datum bevestigd';
        return [['', markup ? escapeHtml(text) : text]];
      }
    }
    const parts = [];
    const time = date => markup ? `<time datetime="${date}">${escapeHtml(dateLabel(date))}</time>` : dateLabel(date);
    const training = record.recordType === 'training' || record.legacyType === 'Training';
    if (deadline) parts.push([training ? 'Aanmelddeadline' : 'Aanvraagdeadline',
      time(deadline) + (isFunding(record) && deadline === today ? ' · sluitingstijd niet bevestigd' : '')]);
    if (training) {
      if (record.trainingDetails?.startDates?.length) {
        const dates = record.trainingDetails.startDates.filter(date => validDate(date) && date >= today);
        parts.push(dates.length ? ['Startdata', dates.map(time).join(' / ')] : ['Volgende startdatum', 'Informeer bij de aanbieder']);
        return parts;
      }
      const start = validDate(record.startDate);
      const end = validDate(record.endDate);
      if (start && end && start < end) parts.push(['Periode', `${time(start)} – ${time(end)}`]);
      else if (start && start === end) parts.push(['Datum', time(start)]);
      else if (start && !end) parts.push(['Startdatum', time(start)]);
      else if (end && !start) parts.push(['Einddatum', time(end)]);
    }
    return parts;
  }
  function practicalDates(record, markup = true) {
    return practicalDateRows(record, markup).map(parts => parts.filter(Boolean).join(' ')).join(' · ');
  }
  function cardFact(label, valueHtml, wrap = false) {
    return `<div${wrap ? ' class="funding-key-fact"' : ''}><dt>${escapeHtml(label)}</dt><dd>${valueHtml}</dd></div>`;
  }
  let factDialog;
  let factOpener;
  function readFact(button) {
    const value = button.parentElement, label = value.previousElementSibling.textContent;
    if (!factDialog) {
      factDialog = document.createElement('dialog');
      factDialog.className = 'fact-dialog';
      factDialog.setAttribute('aria-labelledby', 'full-fact-label');
      factDialog.setAttribute('aria-describedby', 'full-fact-value');
      factDialog.innerHTML = '<h2 id="full-fact-label"></h2><p id="full-fact-value"></p><form method="dialog"><button class="btn secondary" autofocus>Sluiten</button></form>';
      document.body.append(factDialog);
      factDialog.onclick = event => {
        if (event.target !== factDialog) return;
        const {top, bottom, left, right} = factDialog.getBoundingClientRect();
        if (event.clientY < top || event.clientY > bottom || event.clientX < left || event.clientX > right) factDialog.close();
      };
      factDialog.onclose = () => {
        const opener = factOpener;
        factOpener = null;
        if (opener?.isConnected) {
          opener.focus({preventScroll:true});
          syncFactDisclosure(opener.parentElement.parentElement);
        }
      };
    }
    const sectors = [...value.querySelectorAll('.sector-chips span')];
    factDialog.querySelector('h2').textContent = label;
    factDialog.querySelector('p').textContent = sectors.length ? sectors.map(chip => chip.textContent).join(', ') : value.textContent;
    factOpener = button;
    factDialog.showModal();
  }
  function syncFactDisclosure(group) {
    const [label, value] = group.children;
    const button = value.querySelector('.fact-disclosure');
    const clipped = label.scrollWidth > label.clientWidth || value.scrollWidth > value.clientWidth;
    if (clipped && !button) {
      const open = document.createElement('button');
      open.type = 'button';
      open.className = 'fact-disclosure';
      open.setAttribute('aria-label', `Lees het volledige kenmerk: ${label.textContent}`);
      open.setAttribute('aria-haspopup', 'dialog');
      open.onclick = () => readFact(open);
      value.append(open);
    } else if (!clipped && button && button !== factOpener) {
      if (button === document.activeElement) group.closest('.result-card')?.querySelector('h2 a')?.focus({preventScroll:true});
      button.remove();
    }
  }
  const factResize = window.ResizeObserver && window.HTMLDialogElement?.prototype.showModal
    ? new window.ResizeObserver(entries => entries.forEach(({target}) => [...target.children].forEach(syncFactDisclosure))) : null;
  function observeCardFacts() {
    if (!factResize) return;
    factResize.disconnect();
    main.querySelectorAll('.offer-facts').forEach(list => {
      list.classList.add('single-line-facts');
      factResize.observe(list);
    });
  }
  document.fonts?.addEventListener('loadingdone', observeCardFacts);
  function updateSheetPick(input) {
    const id = input.dataset.sheetPick;
    if (input.checked) sheetPicks.add(id);
    else sheetPicks.delete(id);
    persistSheetPicks();
  }
  function sheetPickMarkup(record, label = 'Kies voor vergelijking of overleg') {
    return `<label class="sheet-pick"><input type="checkbox" data-sheet-pick="${escapeHtml(record.id)}" aria-label="${label}: ${escapeHtml(record.title)}" ${sheetPicks.has(record.id) ? 'checked' : ''}> ${label}</label>`;
  }
  const sentenceBreaks = Intl.Segmenter && new Intl.Segmenter('nl', {granularity:'sentence'});
  function cardSummary(record) {
    const text = (isFunding(record) ? record.purpose || '' : record.description || record.purpose || '').trim();
    if (text && sentenceBreaks) {
      for (const {segment} of sentenceBreaks.segment(text)) return segment.trim();
    }
    return text;
  }
  function cardSourceLink(record) {
    const source = primarySource(record);
    if (!source) return '';
    const action = escapeHtml(sourceActionLabel(record));
    return `<a class="card-cta primary" href="${escapeHtml(source.url)}"${sourceUsage(record)} target="_blank" rel="noopener noreferrer" aria-label="${action}: ${escapeHtml(record.title)}">${action}&nbsp;↗</a>`;
  }
  function materialPreview(record, compact = false) {
    if (record.offerCategory !== 'materials') return [];
    const facts = [];
    const url = primarySource(record)?.url;
    const available = url && effectiveStatus(record) === 'available';
    if (available) {
      // A time for a lesson inside a package only belongs to that lesson.
      const lesson = record.lessonStart;
      const minutes = record.sourceMinutes ?? (lesson?.sourceUrl === url ? lesson.sourceMinutes : null);
      if (Number.isInteger(minutes) && minutes > 0) facts.push(`${minutes} min volgens de maker`);
    }
    if (available && record.costType === 'free' && record.accessType === 'public') {
      facts.push('Gratis materiaal');
    } else if (compact) {
      facts.push(costLabel(record));
      if (record.accessType !== 'paid' || record.costType !== 'paid') facts.push(accessLabel(record));
    }
    return facts;
  }
  function cardHeading(record) {
    const category = offerLabel(record);
    if (record.offerCategory !== 'materials') return `<span class="type-label">${escapeHtml(category)}</span>`;
    const facts = materialPreview(record);
    return `<div class="material-overview">
      ${facts.length ? `<span class="material-quick-facts">${escapeHtml(facts.join(' · '))}</span>` : ''}
      <span class="material-kind">${escapeHtml(record.subtype || category)}</span>
    </div>`;
  }
  function catalogueResult(record) {
    if (!compactResults) return simpleCard(record, true);
    const sectors = (record.sectors || []).filter(sector => sector !== 'VSO').join(', ');
    const material = record.offerCategory === 'materials';
    const context = [...materialPreview(record, true), material && record.subtype, record.providerName, sectors, languageList(record)];
    if (!isFunding(record) && record.status !== 'available') context.push(displayStatus(record));
    if (!material && ['restricted', 'paid', 'registration_required', 'registration'].includes(record.accessType)) context.push(accessLabel(record));
    if (state.sort === 'added' || isPublicationSort()) {
      const added = state.sort === 'added';
      const date = added ? addedDate(record) : publicationDate(record);
      context.push(date ? (added ? 'Toegevoegd ' : 'Verschenen op ') + dateLabel(date)
        : (added ? 'Toevoegdatum onbekend' : 'Publicatiedatum onbekend'));
    }
    const summary = context.filter(Boolean).map(escapeHtml).join(' · ');
    const funding = isFunding(record) ? `<p class="listing-funding"><strong>${escapeHtml(displayStatus(record))}</strong>
      · ${practicalDates(record)}</p>` : '';
    return `<article class="listing-row" data-record-id="${escapeHtml(record.id)}" data-offer-card>
      <div><h2><a href="#item/${escapeHtml(record.id)}">${escapeHtml(record.title)}</a></h2>
        <p class="listing-summary">${escapeHtml(cardSummary(record))}</p>
        ${record.trainingDetails?.participation ? `<p class="listing-context">${escapeHtml(record.trainingDetails.participation)}</p>` : ''}
        ${summary ? `<p class="listing-context">${summary}</p>` : ''}${funding}</div>
      <div class="offer-links">${cardSourceLink(record)}${sheetPickMarkup(record, 'Vergelijken')}</div></article>`;
  }
  function simpleCard(record, showPublicationDate = false, recency = null) {
    const sectors = (record.sectors || []).filter(sector => sector !== 'VSO');
    const material = record.offerCategory === 'materials';
    const detailLabel = lessonForSectors(record, values('sector')) ? `Lesstart · ${record.lessonStart.level}` : 'Bekijk details';
    const commercial = commercialBadge(record);
    const funding = isFunding(record);
    const checkedFunding = funding && ['verified', 'recently_checked'].includes(record.verificationStatus);
    const opening = checkedFunding && validDate(record.applicationOpenDate);
    const amount = checkedFunding && fundingAmount(record);
    let dateFact = '';
    if (recency || (showPublicationDate && (state.sort === 'added' || isPublicationSort()))) {
      const added = state.sort === 'added';
      const label = recency?.label || (added ? 'Toegevoegd' : 'Verschenen op');
      const date = recency?.date || (added ? addedDate(record) : publicationDate(record));
      dateFact = cardFact(label, date ? `<time datetime="${escapeHtml(date)}">${escapeHtml(dateLabel(date))}</time>` :
        (added ? 'Toevoegdatum onbekend' : 'Publicatiedatum onbekend'));
    }
    const costFact = cardFact('Kosten', escapeHtml(costLabel(record)));
    const accessFact = cardFact('Toegang', escapeHtml(accessLabel(record)));
    const audienceFact = cardFact('Voor wie', escapeHtml(factValue((record.audiences || []).join(', '))));
    const ordinaryAccess = material && record.accessType === 'public' && record.costType === 'free';
    return `<article class="result-card" data-record-id="${escapeHtml(record.id)}" data-offer-card>
      <div class="card-body">${cardHeading(record)}
        <h2><a href="#item/${escapeHtml(record.id)}">${escapeHtml(record.title)}</a></h2>
        <p class="description">${escapeHtml(cardSummary(record))}</p>
        <dl class="offer-facts">${dateFact}
          ${material ? `<div class="material-maker"><dt>Aanbieder</dt><dd>${escapeHtml(factValue(record.providerName))}</dd></div>` :
            cardFact('Aanbieder', escapeHtml(factValue(record.providerName)))}
          ${record.trainingDetails?.participation ? cardFact('Deelname', escapeHtml(record.trainingDetails.participation)) : ''}
          ${material && record.status === 'available' ? '' : cardFact('Status', `<span class="status-text ${trustTone(record)}">${escapeHtml(displayStatus(record))}</span>`)}
          ${opening ? cardFact('Aanvragen vanaf', `<time datetime="${opening}">${escapeHtml(dateLabel(opening))}</time>`) : ''}
          ${practicalDateRows(record).map(([label, value]) => cardFact(label || 'Aanvraagperiode', value, funding)).join('')}
          ${commercial ? cardFact('Commercieel karakter', commercial) : ''}
          ${funding ? cardFact('Aanvragers', escapeHtml(fundingApplicants(record)), true) :
            (ordinaryAccess ? '' : costFact + accessFact) + cardFact('Taal', escapeHtml(languageList(record)))}
          ${amount && amount !== 'Varieert' ? cardFact('Bedrag', escapeHtml(amount)) : ''}
          ${material ? '' : audienceFact}
          ${sectors.length ? cardFact('Sectoren', `<div class="sector-chips">${sectors.map(sector => `<span>${escapeHtml(sector)}</span>`).join('')}</div>`) : ''}
        </dl>
      </div>
      <div class="card-actions offer-links">
        <div class="offer-main-actions">
          ${cardSourceLink(record)}
          <div class="offer-secondary-actions">
            <a class="card-cta" href="#item/${escapeHtml(record.id)}" aria-label="${escapeHtml(detailLabel)}: ${escapeHtml(record.title)}">${escapeHtml(detailLabel)}</a>
            <a class="card-cta share-email" href="${escapeHtml(emailShareHref(record))}" aria-label="Delen via e-mail: ${escapeHtml(record.title)}">Delen via e-mail</a>
          </div>
        </div>
        ${showPublicationDate ? sheetPickMarkup(record) : ''}
      </div>
      ${material ? `<details class="card-extra"><summary>${ordinaryAccess ? 'Kosten, toegang en doelgroep' : 'Doelgroep'}</summary><dl class="offer-facts">${(ordinaryAccess ? costFact + accessFact : '') + audienceFact}</dl></details>` : ''}
    </article>`;
  }

  function homeShelf(title, href, items, label = '') {
    if (!items.length) return '';
    return `<section class="home-shelf"><div class="section-title"><div><h2>${escapeHtml(title)}</h2><p>${items.length} ${items.length === 1 ? 'item' : 'items'} beschikbaar</p></div><a href="${escapeHtml(href)}">Bekijk alles →</a></div><div class="content-rail">${items.slice(0, 4).map(record => teaserCard(record, label)).join('')}</div></section>`;
  }
  const filterOptionLabel = (key, value) => key === 'type' ? ({
    ...OFFER_CATEGORIES, Training: 'Trainingen en workshops'
  }[value] || value) : key === 'theme' ? ({
    'Veilige AI-omgeving': 'Een AI-toepassing kiezen',
    'Lesgeven en leren met AI': 'AI gebruiken in mijn onderwijs',
    'Beleid en governance': 'Beleid en afspraken maken'
  }[value] || value) : key === 'language' ? languageLabel(value) : value;
  function homeFilterGroup(key, title, options, selected = [], open = false, extraOptions = []) {
    const present = [...options.map(value => ({ key, value, label: filterOptionLabel(key, value) })), ...extraOptions]
      .filter(option => recordsForCriteria({ [option.key]: option.value }).length);
    return `<details class="home-filter-group" ${open ? 'open' : ''}><summary>${escapeHtml(title)}</summary><div>${present.map(option => `<label><input type="checkbox" name="${escapeHtml(option.key)}" value="${escapeHtml(option.value)}" ${selected.includes(option.value) ? 'checked' : ''}><span>${escapeHtml(option.label)}</span><small>${recordsForCriteria({ [option.key]: option.value }).length}</small></label>`).join('')}</div></details>`;
  }
  function homeFilterPanel(personas) {
    const themes = ['Veilige AI-omgeving', 'Lesgeven en leren met AI', 'Beleid en governance', 'Toetsing en examinering', 'AI Act en wetgeving', 'Privacy en AVG', 'AI-geletterdheid', 'Professionalisering', 'Praktijkvoorbeelden'];
    const types = ['materials', 'Training', 'Boek', 'knowledge', 'Praktijkvoorbeeld', 'Pilot', 'Subsidie of call', 'Subsidie', 'Wetgeving', 'Organisatie', 'Programma', 'Community', 'Standaard', 'Raamwerk', 'Beleidsdocument', 'unclassified'];
    return `<details class="home-filter-sidebar"><summary>Filter het aanbod</summary><form class="home-filter-form"><header><span class="eyebrow">Snel verfijnen</span><h2>Filter het aanbod</h2><p>Kies eerst uw sector en daarna wat u zoekt. Verfijn vervolgens met de andere opties.</p></header>
      ${homeFilterGroup('sector', 'Voor welke sector?', SECTORS)}
      ${subjectInput('home-subject-search')}
      ${homeFilterGroup('type', 'Wat zoekt u?', types)}
      ${homeFilterGroup('theme', 'Waar zoekt u hulp bij?', themes, [], false, [{ key: 'scholingsvorm', value: TEAM_FORMATS, label: 'Mijn team scholen — workshops en trainers' }, { key: 'type', value: 'Subsidie of call,Subsidie', label: 'Subsidies en calls vinden' }])}
      ${homeFilterGroup('geography', 'Waar is het aanbod beschikbaar?', ['Nederland', 'Europa', 'Internationaal'])}
      ${homeFilterGroup('audience', 'Voor wie?', PRIMARY_AUDIENCES, personas)}
      ${homeFilterGroup('status', 'Beschikbaarheid', ['Direct beschikbaar', 'Open voor aanvragen', 'Pilot', 'In ontwikkeling'])}
      <button class="btn home-filter-submit" type="submit">Bekijk aanbod</button><a class="home-all-filters" href="#zoeken">Naar uitgebreid zoeken →</a>
    </form></details>`;
  }
  function bindHomeFilters() {
    const sidebar = document.querySelector('.home-filter-sidebar');
    if (sidebar && matchMedia('(min-width:901px)').matches) sidebar.open = true;
    const form = document.querySelector('.home-filter-form');
    if (!form) return;
    const selection = () => {
      const criteria = {};
      FILTER_KEYS.forEach(key => {
        const selected = [...form.querySelectorAll(`input[name="${key}"]:checked`)].map(input => input.value);
        if (selected.length) criteria[key] = [...new Set(selected.flatMap(value => value.split(',')))].join(',');
      });
      if (criteria.scholingsvorm && !criteria.type) criteria.type = 'Training';
      const subject = form.querySelector('[name="vak"]').value;
      if (subject.trim()) criteria.vak = filterValues('vak', subject).join(',');
      return criteria;
    };
    const update = () => {
      const count = recordsForCriteria(selection()).length;
      form.querySelector('.home-filter-submit').textContent = `Bekijk ${count} ${count === 1 ? 'resultaat' : 'resultaten'}`;
    };
    const selectedTypes = new Set((selection().type || '').split(',').filter(Boolean));
    form.querySelectorAll('input').forEach(input => input.onchange = event => {
      if (input.checked) countFilterChoice(event, input.name, input.value);
      if (input.name === 'type') {
        input.value.split(',').forEach(value => input.checked ? selectedTypes.add(value) : selectedTypes.delete(value));
        // The task shortcut and existing offer-type choices control the same filters.
        form.querySelectorAll('input[name="type"]').forEach(option => {
          const types = option.value.split(',');
          const count = types.filter(value => selectedTypes.has(value)).length;
          option.checked = count === types.length;
          option.indeterminate = count > 0 && count < types.length;
        });
      }
      update();
    });
    form.onsubmit = event => { event.preventDefault(); location.hash = criteriaHref(selection()).slice(1); };
    update();
  }
  function renderHome() {
    state = { q: '', sort: 'added', ...readProfile() };
    renderSearch(true);
    refreshHomeSpotlight();
    window.dispatchEvent?.(new Event('atlas:home-rendered'));
  }

  function bookCategoryLabel(value) {
    return ({ study: 'Studieboeken', practice: 'Praktijk- en handboeken', reading: 'Leesboeken en essays' })[value] || 'Overige boeken';
  }
  function booksPageRecords() {
    return records.filter(record => (record.language || []).includes('nl') && (
      record.recordType === 'book' ||
      (record.offerCategory === 'materials' && BOOKS_MATERIAL_IDS.has(record.id))
    ));
  }
  function bookIdentity(record) {
    return {authors:(record.authors || []).join(', '), year:String(record.publicationYear || (publicationDate(record) || '').slice(0, 4)), isbn:record.isbn || ''};
  }
  function bookIdentityLine(record) {
    if (record.recordType !== 'book') return '';
    const {authors, year, isbn} = bookIdentity(record);
    return [authors, year, isbn && 'ISBN ' + isbn].filter(Boolean).join(' · ');
  }
  function bookCard(record) {
    const sourceItem = primarySource(record);
    const {authors, year, isbn} = bookIdentity(record);
    const details = [
      ['Auteur(s)', authors], ['Jaar', year],
      ['ISBN', isbn], ['Omvang', record.pageCount ? `${record.pageCount} pagina's` : ''],
      ['Uitgever', factValue(record.providerName)], ['Voor wie', factValue((record.audiences || []).join(', '))],
      ['Sector', (record.sectors || []).join(', ') || 'Niet vermeld'],
      ['Kosten', costLabel(record)]
    ];
    return `<article class="result-card book-card" data-record-id="${escapeHtml(record.id)}"><div class="card-body">
      <div class="card-top"><span class="type-label">${escapeHtml(bookCategoryLabel(record.bookCategory))}</span>${record.status === 'archived' ? '<span>Gearchiveerd</span>' : ''}</div>
      <h2><a href="#item/${escapeHtml(record.id)}">${escapeHtml(record.title)}</a></h2>
      <dl class="offer-facts">${details.filter(([, value]) => value).map(([label, value]) => cardFact(label, escapeHtml(value))).join('')}</dl>
      <p class="description">${escapeHtml(factValue(record.description))}</p>
    </div><div class="card-actions offer-links">${sheetPickMarkup(record)}<a class="card-cta primary" href="#item/${escapeHtml(record.id)}">Bekijk details</a>${sourceItem ? `<a class="card-cta" href="${escapeHtml(sourceItem.url)}"${sourceUsage(record)} target="_blank" rel="noopener noreferrer">Uitgevers- of auteursbron ↗</a>` : ''}</div></article>`;
  }
  function bookContextMarkup(record) {
    if (record.recordType !== 'book') return '';
    return recordContextMarkup(record);
  }
  function recordContextMarkup(record, availability = record.availabilityText) {
    return `${availability ? `<h2>Praktisch en beschikbaarheid</h2><p>${escapeHtml(availability)}</p>` : ''}
      ${record.notes ? `<h2>Duiding en bewijsgrens</h2><p>${escapeHtml(record.notes)}</p>` : ''}
      ${record.verificationNote ? `<details class="source-review"><summary>Wat is bij de broncontrole vastgesteld?</summary><p>${escapeHtml(record.verificationNote)}</p></details>` : ''}`;
  }

  function booksHref(query = '', sector = '', group = '') {
    const params = new URLSearchParams();
    if (group) params.set('groep', group);
    if (query) params.set('q', query);
    if (sector) params.set('sector', sector);
    return '#boeken' + (params.size ? '?' + params : '');
  }
  function booksMarkup(params = new URLSearchParams()) {
    const query = (params.get('q') || '').trim();
    const sector = params.get('sector') || '';
    const group = params.get('groep') || '';
    const all = booksPageRecords();
    const isbn = isbnKey(query);
    const terms = normalize(query).split(' ').filter(Boolean);
    const selection = all.filter(record => {
      if (sector === 'onbekend' ? record.sectors?.length : sector && !record.sectors?.includes(sector)) return false;
      if (isbn) return isbnKey(record.isbn) === isbn;
      const description = normalize([record.title, ...(record.authors || [])].join(' '));
      return terms.every(term => description.includes(term));
    });
    const books = selection.filter(record => record.recordType === 'book');
    const materials = selection.filter(record => record.recordType !== 'book').sort((a, b) => a.title.localeCompare(b.title, 'nl'));
    const categories = ['reading', 'study', 'practice'];
    const activeGroup = [...categories, 'materials'].includes(group) ? group : '';
    const link = (label, category) => `<a href="${escapeHtml(booksHref(query, sector, category))}"${activeGroup === category ? ' aria-current="page"' : ''}>${escapeHtml(label)}</a>`;
    const visible = activeGroup === 'materials' ? materials : activeGroup ? books.filter(book => book.bookCategory === activeGroup) : selection;
    return `<section class="new-offers books"><header class="page-intro"><h1>Boeken en materialen</h1>
      <form class="book-search" role="search" aria-label="Zoek in boeken en materialen"><label>Titel, auteur of ISBN<input name="q" type="search" value="${escapeHtml(query)}"></label>
      <label>Sector<select name="sector"><option value="">Alle sectoren</option>${[...SECTORS, 'onbekend'].map(value => `<option value="${value}"${value === sector ? ' selected' : ''}>${value === 'onbekend' ? 'Sector niet vermeld' : value}</option>`).join('')}</select></label>
      <button class="btn" type="submit">Zoek</button></form></header>
      <nav class="book-kinds" aria-label="Kies boeken of materialen">${activeGroup ? link('Alle soorten', '') : ''}${categories.filter(category => all.some(book => book.bookCategory === category)).map(category => link(bookCategoryLabel(category), category)).join('')}${all.some(r => r.recordType !== 'book') ? link('Les- en werkmaterialen', 'materials') : ''}</nav>
      <div class="picked-actions" data-book-actions${sheetPicks.size ? '' : ' hidden'}>${pickedActionLinks('books')}</div>
      ${query || sector ? `<p>${visible.length} ${visible.length === 1 ? 'resultaat' : 'resultaten'} · <a href="${escapeHtml(booksHref('', '', activeGroup))}">Wis zoekterm en sector</a></p>` : ''}
      ${categories.map(category => {
        if (activeGroup && category !== activeGroup) return '';
        const items = books.filter(book => book.bookCategory === category).sort((a, b) => a.title.localeCompare(b.title, 'nl'));
        return items.length ? `<section id="boeken-${category}" class="book-group"><div class="section-title"><div><h2 tabindex="-1">${escapeHtml(bookCategoryLabel(category))}</h2><p>${items.length} ${items.length === 1 ? 'titel' : 'titels'}</p></div></div><div class="result-list">${items.map(bookCard).join('')}</div></section>` : '';
      }).join('')}
      ${materials.length && (!activeGroup || activeGroup === 'materials') ? `<section id="boeken-materialen" class="book-group"><div class="section-title"><div><h2 tabindex="-1">Les- en werkmaterialen</h2><p>${materials.length} Nederlandstalige materialen voor lessen, AI-geletterdheid en toetsing.</p></div><a href="#zoeken?type=materials">Bekijk alle les- en werkmaterialen →</a></div><div class="result-list">${materials.map(record => simpleCard(record)).join('')}</div></section>` : ''}<p class="listing-notice">${LISTING_NOTICE}</p></section>`;
  }
  function fromPracticeGuide() {
    return new URLSearchParams(location.hash.split('?')[1]).get('van') === 'praktijkgids';
  }
  const guideBack = '<a href="#praktijkgids" data-guide-back>← Terug naar Hulp bij AI-vragen</a>';

  function renderPracticeGuide() {
    const groups = [
      ['Les en toetsing', [
        ['lesmateriaal/', 'Welke AI-les past bij mijn vak?', 'Kies vak, leerdoel en tijd. Probeer bijvoorbeeld burgerschap, grondrechten en 50 minuten.'],
        [ASSESSMENT_GUIDE.href, 'Hoe toets ik als studenten AI gebruiken?', 'Vergelijk drie bronnen voor toetsontwerp, afspraken en beleid in mbo, hbo en wo.'],
        ['#toetsafspraak?van=praktijkgids', 'Hoe leg ik uit welke AI-hulp is toegestaan?', 'Maak een toetsafspraak op basis van uw leerdoel en kopieer de tekst voor uw klas.'],
        ['#ai-bij-mijn-opdracht?van=praktijkgids', 'Mag ik AI gebruiken bij mijn opdracht?', 'Volg de opdracht. Gebruik bij twijfel de voorbeeldvraag voor je docent.']
      ]],
      ['AI op school', [
        ['#regels-in-de-praktijk?van=praktijkgids', 'Mag ik leerlingwerk uploaden naar een AI-tool?', 'Gebruik bij twijfel een verzonnen voorbeeld. Bekijk de controles voor leerlingwerk en lesmateriaal.'],
        ['#pilotbesluit', 'Wanneer gaan we door met een AI-proef?', 'Leg in het besluitblad vast wat de proef moet opleveren en wanneer u stopt.'],
        ['#toolkeuze?van=praktijkgids', 'Hoe zet ik spraak om in tekst?', 'Dicteer tijdens het spreken of laat een opname uitschrijven. Vergelijk beide hulpmiddelen.'],
        ['#notulen-controleren?van=praktijkgids', 'Hoe controleer ik notulen die AI heeft gemaakt?', 'Oefen met een fictief overleg. Vergelijk uw correcties met de uitgewerkte afsprakenlijst.']
      ]],
      ['Onderzoek en financiering', [
        ['#wat-werkt?van=praktijkgids', 'Wat kunnen leerlingen na het oefenen nog zonder AI?', 'Vergelijk drie onderzoeken en probeer zelf een korte controle bij schrijven, wiskunde of ecologie.'],
        [criteriaHref({...FUNDING_CRITERIA, van:'praktijkgids'}), 'Welke subsidies en onderzoeksoproepen zijn er?', 'Kies ‘Open’ om te zien wie nu kan aanvragen en tot wanneer. Bekijk ook aangekondigde rondes.'],
        ['#item/data-maatschappij-data-collection-bias-assessment', 'Hoe zie ik wie er in mijn onderzoeksdata ontbreekt?', 'Vergelijk op pagina 8 uw steekproef met de beoogde groep. Bekijk op pagina 9 de uitval (pdf, Engels).'],
        ['#item/microsoft-hax-workbook', 'Hoe ontwerp ik AI-suggesties die gebruikers kunnen corrigeren?', 'Voor ontwerpteams. Bekijk richtlijnen 8 en 9 in het HAX-werkboek (Excel, Engels).']
      ]]
    ];
    const choices = groups.map(([heading, links]) => {
      const available = links.filter(([href]) => !href.startsWith('#item/') || publicRecordsById.has(href.slice(6)));
      return `<section class="guide-group"><h2>${escapeHtml(heading)}</h2>
        <div class="practice-links guide-routes">${available.map(([href, question, hint]) =>
          `<a class="practice-link" href="${escapeHtml(href)}"><strong>${escapeHtml(question)}</strong><span>${escapeHtml(hint)}</span></a>`).join('')}</div>
      </section>`;
    }).join('');
    const practices = [
      ['PO · digitale geletterdheid', 'digiduck-ai-lespakket-groep-7-8', 'Leg uit hoe voorbeelden de voorspelling van een model beïnvloeden.',
        'Sorteer met de klas kaartjes op een zelfgekozen kenmerk. Laat een ander een nieuw kaartje indelen. Welke extra voorbeelden zouden de regel duidelijker maken?',
        'Het kind geeft een eigen voorbeeld en legt uit waarom de regel daar wel of niet werkt.'],
      ['VO · biologie', 'stanford-craft-ai-ecosystemen', 'Beoordeel een AI-toepassing voor natuurbehoud aan de hand van een biologisch doel.',
        'Vergelijk twee toepassingen uit de CRAFT-les. Kies eerst zelfstandig welke helpt bij een bedreiging voor een ecosysteem. Bespreek daarna welke gegevens die keuze zouden kunnen weerleggen.',
        'De leerling noemt een ecologisch gevolg, een benodigde meting en een situatie waarin de toepassing tekortschiet.'],
      ['MBO · mediavormgeving', 'mbo-mediawijs-open-ai-leermaterialen', 'Verantwoord welke ontwerpkeuze van de maker is.',
        'Leg een eerste beeld en een bewerking naast dezelfde ontwerpbriefing. Laat een medestudent aanwijzen wat er is veranderd. De maker licht één keuze toe.',
        'De student koppelt een concrete bewerking aan het doel van de opdrachtgever en wijst aan welk deel met AI tot stand is gekomen.'],
      ['HBO en WO · informatievaardigheden', 'vu-ai-wijs-informatie-zoeken-beoordelen-2026', 'Beoordeel of een aangehaalde bron een bewering daadwerkelijk ondersteunt.',
        'Zoek bij één bewering uit een AI-antwoord de oorspronkelijke publicatie op. Vergelijk de passage met de bewering en formuleer een conclusie die de bron wel kan dragen.',
        'De student vermeldt een vindplaats, legt een beperking uit en verantwoordt een wijziging in de eigen conclusie.']
    ];
    const cards = practices.map(([level, id, goal, task, check]) => {
      const record = publicRecordsById.get(id);
      return `<details class="guide-block"><summary>${escapeHtml(level)}</summary><h3>${escapeHtml(goal)}</h3>
        <p>${escapeHtml(task)}</p><p><strong>Waar let u op?</strong> ${escapeHtml(check)}</p>
        ${record ? `<p><a href="#item/${encodeURIComponent(id)}">Lesmateriaal: ${escapeHtml(record.title)}</a></p>` : ''}</details>`;
    }).join('');
    document.title = 'Hulp bij AI-vragen | ' + atlasTitle;
    main.innerHTML = `<article class="new-offers practice-guide"><header class="page-intro">
      <h1 tabindex="-1">Hulp bij AI-vragen</h1></header>
      <nav aria-label="Kies uw vraag">
        <div class="guide-jumps">${groups.slice(1).map(([heading], i) =>
          `<button type="button" data-guide-jump="${i + 1}">${escapeHtml(heading)} <span aria-hidden="true">↓</span></button>`).join('')}</div>
        ${choices}
      </nav>
      <section class="guide-section"><h2>AI-geletterdheid in mijn les</h2>
        <p>Kies een onderwijssector voor een leerdoel, opdracht en voorbeeld van wat u kunt beoordelen. De Atlas werkte deze voorbeelden uit bij bestaand lesmateriaal.</p>
        ${cards}
        <p>Kies voor uw leerlijn een leerdoel uit het <a href="#item/unesco-ai-competency-framework-students">UNESCO-kader voor leerlingen</a>. Bepaal met het <a href="#item/unesco-ai-competency-framework-teachers">docentenkader</a> of <a href="#item/ai-go-in-actie">AI-GO in Actie voor mbo, hbo en wo</a> wat docenten zelf moeten kunnen om het oefenen te begeleiden.</p>
        <p>Vergelijkt uw team kaders? UNESCO IITE onderzocht 36 kaders voor leraren die op 10 april 2025 beschikbaar waren. Gebruik de vergelijking om na te gaan wie de vaardigheid onderwijst, waar deze terugkomt in het curriculum en welk werk laat zien dat iemand haar beheerst. De analyse beschrijft inhoud en invoering. Of leerlingen hierdoor meer leren, is niet onderzocht. <a href="https://iite.unesco.org/publications/analytical-report-teacher-ai-competency-frameworks/">Vergelijking en checklist van UNESCO IITE</a>.</p></section>
      ${practiceCasesMarkup()}
      <p class="guide-section"><a href="lesmateriaal/#selectie?gebruik=klas&amp;minuten=15&amp;toon=resultaten">Opdrachten voor de klas van maximaal 15 minuten</a></p></article>`;
    const headings = main.querySelectorAll('.guide-group h2');
    main.querySelectorAll('[data-guide-jump]').forEach(button => button.onclick = () => {
      const heading = headings[button.dataset.guideJump];
      heading.tabIndex = -1;
      heading.focus({preventScroll:true});
      heading.scrollIntoView({block:'start'});
    });
    main.querySelectorAll('a[href^="#item/"]').forEach(link => link.onclick = () => sessionSet('atlas.lastSearch', '#praktijkgids'));
  }

  function renderBooks() {
    // Both popstate and hashchange can arrive for the same fragment navigation.
    if (document.querySelector('.books')?.dataset.booksRoute === location.hash) return true;
    const params = new URLSearchParams(location.hash.split('?')[1] || '');
    const group = params.get('groep');
    sessionSet('atlas.lastSearch', location.hash);
    main.innerHTML = booksMarkup(params);
    const form = document.querySelector('.book-search');
    if (form) form.onsubmit = event => {
      event.preventDefault();
      location.hash = booksHref(form.elements.q.value.trim(), form.elements.sector.value, group);
    };
    const bookList = document.querySelector('.books');
    if (bookList) {
      bookList.dataset.booksRoute = location.hash;
      const actions = bookList.querySelector('[data-book-actions]');
      bookList.querySelectorAll('[data-sheet-pick]').forEach(input => input.onchange = () => {
        updateSheetPick(input);
        actions.hidden = !sheetPicks.size;
        actions.innerHTML = pickedActionLinks('books');
        bookList.querySelector('[data-inline-picks]')?.remove();
        if (sheetPicks.size) input.closest('.offer-links').insertAdjacentHTML('beforeend', `<div class="picked-actions" data-inline-picks>${pickedActionLinks('inline')}</div>`);
      });
      bookList.onclick = event => {
        const anchor = event.target.closest('a');
        if (!anchor || !/^#(?:item\/|vergelijken\?|overlegblad\?)/.test(anchor.getAttribute('href'))) return;
        const card = anchor.closest('[data-record-id]');
        saveReturnView({y:scrollY, focusId:card?.dataset.recordId, focusControl:anchor.closest('[data-inline-picks]') ? 'pick' : 'title'});
        sessionSet('atlas.compareSearch', location.hash);
      };
      const restoring = restoreReturnView();
      const view = resultView();
      if (restoring || view.focusId) {
        restoreCardFocus(resultFocusTarget(bookList, view.focusId, view.focusControl), view.y);
        return true;
      }
    }
    if (!['reading', 'study', 'practice', 'materials'].includes(group)) return false;
    const section = document.querySelector(`#boeken-${group === 'materials' ? 'materialen' : group}`);
    const heading = section?.querySelector('h2');
    if (!heading) return false;
    const headerHeight = document.querySelector('.site-header')?.getBoundingClientRect().height || 0;
    section.style.scrollMarginTop = `${headerHeight + 16}px`;
    section.scrollIntoView({ block: 'start', behavior: 'instant' });
    heading.focus({ preventScroll: true });
    return true;
  }
  function renderStart() {
    main.innerHTML = `<section class="catalog start">${searchForm('catalog-search')}<div class="start-content">
      <span class="eyebrow">Zoek in de volledige atlas</span><h1>Waarmee wilt u aan de slag?</h1><p>Typ uw vraag of kies een herkenbare ingang. Resultaten verschijnen pas nadat u een keuze maakt.</p>
      <div class="task-grid compact">${TASKS.map(task => taskTile(task)).join('')}</div>
      <h2>Veel gezocht</h2>${popularLinks()}
      <a href="#mijn-atlas">Afstemmen op mijn profiel</a>
    </div></section>`;
    bindSearchForm();
  }
  function facetSelectionLabel(key) {
    const defaults = {
      theme: 'Alle onderwerpen', sector: 'Alle sectoren', vak: 'Alle vakgebieden', type: 'Alle soorten aanbod',
      geography: 'Alle regio’s', audience: 'Alle doelgroepen', status: 'Alle statussen',
      organization: 'Alle aanbieders', cost: 'Alle kosten', scholingsvorm: 'Alle scholingsvormen', language: 'Alle talen', access: 'Alle toegangsopties',
      source: 'Alle bronnen'
    };
    return values(key).map(value => filterOptionLabel(key, value)).join(', ') || defaults[key] || 'Alle opties';
  }
  function facetCountLabel(count, atlasLabel) {
    if (!atlasLabel) return String(count);
    return (count ? count + ' + ' : '') + atlasLabel;
  }
  function facetOption(key, option, count, atlasLabel, selected) {
    const checked = selected.includes(option);
    const unavailable = !count && !atlasLabel && !checked;
    return `<label data-facet-option="${escapeHtml(option)}" ${unavailable ? 'hidden' : ''}><input type="checkbox" data-facet="${key}" value="${escapeHtml(option)}" ${checked ? 'checked' : ''} ${unavailable ? 'disabled' : ''}><span>${escapeHtml(filterOptionLabel(key, option))}</span><small>${facetCountLabel(count, atlasLabel)}</small></label>`;
  }
  function subjectInput(id, value = values('vak').join(', '), profile = false) {
    return `<label for="${id}">Vakgebied${profile ? ' (optioneel)' : ''}</label>
      <input id="${id}" name="vak" type="text" autocomplete="off" list="${id}-options" aria-describedby="${id}-hint"
        ${profile ? 'maxlength="160"' : ''} placeholder="Bijv. biologie" value="${escapeHtml(value)}" data-applied="${escapeHtml(value)}">
      <datalist id="${id}-options">${subjectOptions}</datalist>
      <small id="${id}-hint">De Atlas zoekt op vaklabels. Voor vakken zonder label in de catalogus zoekt u ook in de tekst.${profile ? ' Laat leeg voor alle vakken.' : ''}</small>`;
  }
  function applySubject(input) {
    const choices = filterValues('vak', input.value);
    input.value = choices.join(', ');
    const subject = serializeFilterValues('vak', choices);
    const origins = inferredChoices(state);
    if (subject !== (state.vak || '') || origins.some(([key]) => key === 'vak')) {
      keepOrigins(state, origins.filter(([key]) => key !== 'vak'));
      state.vak = subject;
      setUrl();
    }
  }
  function facet(key, title, options, counts = facetCounts()[key], atlasLabels = new Map()) {
    const selected = values(key);
    const present = [...new Set([...options.filter(option => counts.has(option)), ...atlasLabels.keys(), ...selected])];
    const available = present.filter(option => counts.get(option) || atlasLabels.get(option) || selected.includes(option));
    const canExpand = available.slice(8).some(option => !selected.includes(option));
    const supportsMultiple = ['sector', 'audience'].includes(key);
    const startsOpen = supportsMultiple && (key !== 'sector' || selected.length > 0);
    return `<details class="facet${supportsMultiple ? ' facet-multi' : ''}" data-facet-block="${escapeHtml(key)}"${startsOpen ? ' open' : ''}><summary><span class="facet-heading">${escapeHtml(title)}<b aria-label="${values(key).length} geselecteerd" ${values(key).length ? '' : 'hidden'}>${values(key).length}</b></span><span class="facet-value">${escapeHtml(facetSelectionLabel(key))}</span></summary><div>
      ${supportsMultiple ? '<p class="facet-note">Kies één of meer opties tegelijk.</p>' : ''}
      ${key === 'organization' && present.length > 12 ? '<input class="facet-search" type="search" placeholder="Zoek aanbieder…" aria-label="Zoek binnen aanbieders">' : ''}
      <div class="facet-options ${present.length > 8 ? 'limited' : ''}">${present.map(option => facetOption(key, option, counts.get(option) || 0, atlasLabels.get(option), selected)).join('')}</div>
      ${present.length > 8 ? `<button class="facet-more" type="button" aria-expanded="false" ${canExpand ? '' : 'hidden'}>Toon meer</button>` : ''}
      <p class="facet-empty" role="status"${available.length ? ' hidden' : ''}>Geen opties bij deze selectie.</p>
    </div></details>`;
  }
  function relatedThemes(activeTheme) {
    const matching = recordsForCriteria({ ...state, theme: activeTheme });
    const counts = new Map();
    matching.forEach(record => recordThemes(record).filter(theme => theme !== activeTheme)
      .forEach(theme => counts.set(theme, (counts.get(theme) || 0) + 1)));
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4)
      .map(([theme]) => [theme, recordsForCriteria({ ...state, theme }).length]);
  }
  function teacherQuestion(normalized) {
    const examSignal = /\b(?:ai|chatgpt|aidetector|aidetectie|detectorscore)\b/.test(normalized) &&
      /\b(?:fraude|ongeoorloofd|ai ?detect(?:or(?:en|s)?|ie)|detectorscore|ai gebruik)\b/.test(normalized);
    if (examSignal) {
      const shortReport = /^(?:(?:ai fraude|ongeoorloofd ai gebruik) melden|melding (?:van )?(?:ai fraude|ongeoorloofd ai gebruik))$/.test(normalized);
      const examReport = /\b(?:examen|examens|toets|toetsen)\b/.test(normalized) &&
        /\b(?:fraude|ongeoorloofd)\b/.test(normalized) && /\b(?:melden|melding(?:en)?)\b/.test(normalized);
      if (shortReport || examReport || /\b(?:bewijs|bewijskracht|vermoedens?|examencommissies?)\b/.test(normalized)) return 'examCases';
    }
    if (/^(?:ai )?(?:notulen|conceptnotulen|vergaderverslag(?:en)?|vergadernotities|besluitenlijst)$/.test(normalized) ||
        (/\b(?:notulen|conceptnotulen|conceptverslag(?:en)?|vergaderverslag(?:en)?|vergadernotities|besluitenlijst|actielijst)\b/.test(normalized) &&
         /\b(?:controle\w*|nakijken|beoordelen)\b/.test(normalized))) return 'minutes';
    if (/\bai (?:tools?|toepassing(?:en)?|software|hulpmiddel(?:en)?)\b/.test(normalized) &&
        /\b(?:vergelijk\w*|kiezen|kies|past|passen|verantwoord)\b/.test(normalized)) return 'tools';
    if (/\b(?:ecosysteem|ecosystemen)\b/.test(normalized) &&
        /\b(?:biologieles|lessen?|les|lesmateriaal|lesidee|werkblad|onderbouw|bovenbouw)\b/.test(normalized)) return 'ecology';
    if (/\b(?:leerlingwerk|leerlingenwerk|leerlinggegevens|studentgegevens|studentenwerk|werk van (?:een |mijn |de )?(?:leerling(?:en)?|student(?:en)?))\b/.test(normalized) &&
        (/\b(?:upload\w*|invoer\w*|delen|privacy|avg|schoolafspraken|persoonsgegevens|regels)\b/.test(normalized) ||
        (/\b(?:mag|mogen|toegestaan)\b/.test(normalized) && /\b(?:ai|chatgpt|chatbot)\b/.test(normalized)) ||
        /^(?:leerlingwerk|leerlingenwerk|leerlinggegevens|studentgegevens|studentenwerk)$/.test(normalized))) return 'privacy';
    if (studentAssignmentQuestion(normalized)) return 'assignment';
    if (['besluitblad','pilotbesluit'].includes(normalized) || (/\bai ?(?:proef|pilot)\b/.test(normalized) &&
        /\b(?:besluitblad|besluitvorming|besluiten|beslissen|beslist|uitstellen|stopafspraak)\b/.test(normalized))) return 'pilotDecision';
    if (/\bfeedback\b/.test(normalized) && /\b(?:ai|chatgpt|chatbot|kunstmatige intelligentie)\b/.test(normalized) &&
        (/\b(?:leerwinst|leereffect\w*|leerresulta\w*|leereffectiviteit|leren|effect\w*|helpt|werkt|onderzoek)\b/.test(normalized) ||
        normalized === 'ai feedback')) return 'evidence';
    return '';
  }
  const AI_DISCLOSURE = /\b(?:vermeld(?:en|ing)?|verantwoord(?:en|ing)|aangeven|geef ik aan)\b/;
  function studentAssignmentQuestion(query) {
    if (!/\b(?:ai|chatgpt|kunstmatige intelligentie)\b/.test(query) ||
        /\b(?:(?:als|voor) (?:docent(?:en)?|leraar|leerkracht)|(?:mijn|van(?: de| een)?) (?:student(?:en)?|leerling(?:en)?))\b/.test(query)) return false;
    const assignment = /\b(?:opdracht|schoolopdracht|huiswerk|verslag|werkstuk|scriptie|toets|tentamen|examen)\b/.test(query);
    const learner = /\b(?:student(?:en)?|leerling(?:en)?)\b/.test(query);
    const permission = /\b(?:mag|mogen|toegestaan|toestemming|afspraken|regels|richtlijnen)\b/.test(query);
    const disclosure = AI_DISCLOSURE.test(query);
    const ownWork = assignment && /\b(?:mijn|ons|onze|mag ik|mogen we)\b/.test(query);
    if (!ownWork && /\bopstellen\b/.test(query)) return false;
    return (ownWork && (permission || disclosure || /\b(?:bij|voor|in) (?:mijn|ons|onze)\b/.test(query))) ||
      (learner && (permission || disclosure)) ||
      (disclosure && (/\b(?:moet ik|hoe .*?ik|kan ik)\b/.test(query) || /^(?:ai gebruik|gebruik van (?:ai|chatgpt)|chatgpt) (?:vermelden|verantwoorden)$/.test(query)));
  }
  const SCHOOL_PRIVACY_ID = 'generatieve-ai-en-privacy-hier-moeten-scholen-op-letten';
  const WORKSHEET_FILTERS = {
    type:['materials'], audience:['Docenten', 'Onderwijsontwikkelaars'], language:['nl'], cost:['Gratis'],
    status:[STATUS_LABELS.available], access:[ACCESS_LABELS.public], theme:['Lesgeven en leren met AI']
  };
  function worksheetRoutes(query, criteria, lessonRoute = false) {
    const topic = normalize(query);
    const filters = activeFilters(criteria);
    if (!topic && !filters.length) return [];
    if (filters.some(([key, selected]) => !['vak', 'sector'].includes(key) &&
        !selected.some(value => WORKSHEET_FILTERS[key]?.includes(value)))) return [];
    const saveTime = /\btijd (?:besparen|winnen)\b/.test(topic) && (/\b(?:les|lessen|klas)\b/.test(topic) ||
      topic.split(' ').every(word => QUERY_STOPWORDS.has(word) || REQUEST_WORDS.has(word) ||
        ['tijd', 'besparen', 'winnen', 'ai', 'als', 'docent', 'je', 'kun'].includes(word)));
    const exercises = saveTime || /\b(?:oefenvra(?:ag|gen)|oefenopgaven?|quizvragen|lesvoorbereiding|lesontwerp|les(?:sen)? voorbereiden)\b/.test(topic);
    const practicum = /\b(?:practicum|practica|biologiepracticum|kiemproe(?:f|ven))\b/.test(topic);
    const customerMail = /\b(?:klant(?:en)?mails?|zakelijke (?:e ?)?mail|(?:antwoord|(?:e ?)?mail) aan (?:een |de )?klant)\b/.test(topic) &&
      !/\b(?:mailbox|postvak|inbox|verzend\w*|verstuur\w*|versturen|automatiseer\w*|automatiseren|automatisch|software|apps?|tools?|programma)\b/.test(topic);
    if (Object.entries(TYPE_QUERY_RULES).some(([type, names]) => type !== 'materials' &&
        names.some(name => phrasePresent(topic, name)))) return [];
    const sectors = filterValues('sector', criteria.sector);
    const subjects = filterValues('vak', criteria.vak).map(normalize);
    const namedSectors = Object.entries(SECTOR_QUERY_NAMES).filter(([sector, names]) =>
      phrasePresent(topic, sector) || names.some(name => phrasePresent(topic, name))).flatMap(([key]) => key.split(','));
    if (/\b(?:vmbo|havo|vwo)\b/.test(topic)) namedSectors.push('VO');
    const intents = {
      'werkblad-oefenvragen': exercises && !practicum,
      'werkblad-biologiepracticum': practicum && (/\b(?:biologie|biologiepracticum|biologieles|kiemproe(?:f|ven))\b/.test(topic) || subjects.includes('biologie')),
      'werkblad-klantmail': customerMail
    };
    const terms = topic.split(' ').filter(word => word && !QUERY_STOPWORDS.has(word) && !REQUEST_WORDS.has(word));
    const groups = searchPlan(topic).lessonGroups;
    return worksheets.filter(([id, sheet]) => {
      if (subjects.length && !sheet.subjects.some(name => subjects.includes(normalize(name)))) return false;
      if (sectors.length && !sheet.sectors.some(sector => sectors.includes(sector))) return false;
      if (namedSectors.length && !sheet.sectors.some(sector => namedSectors.includes(sector))) return false;
      if (!topic || lessonRoute || intents[id]) return true;
      const text = normalize([id, sheet.title, sheet.level, sheet.activity, sheet.goal, ...sheet.subjects, ...sheet.sectors].join(' '));
      const words = text.split(' ');
      return terms.length > 0 && (terms.every(word => words.includes(word)) ||
        matchesWithContext(groups, text, words, sheet.tasks?.join(' ')));
    }).map(([id, sheet]) => ({href:'#' + id, label:sheet.title, meta:sheet.level + ' · ' + sheet.activity}));
  }
  function isLessonSelection(criteria) {
    return ((!criteria.q || criteria.q === 'les') && criteria.type === 'materials') || ['lesstart', 'lesstarts'].includes(normalize(criteria.q));
  }
  function matchingWorksheetRoutes(criteria) {
    return worksheetRoutes(criteria.q, criteria, isLessonSelection(criteria));
  }
  const TASK_FILTERS = {
    type:['materials'],
    language:['nl'], cost:['Gratis'], status:[STATUS_LABELS.available], access:[ACCESS_LABELS.public]
  };
  const TASK_GUIDES = {
    examCases: {
      filters:{...TASK_FILTERS, audience:['Examencommissies'], sector:['MBO','HBO','WO'], theme:['Toetsing en examinering']},
      href:'#vermoeden-ai-gebruik', label:'Een vermoeden van AI-gebruik onderzoeken', countLabel:'1 leeswijzer',
      meta:'Lees hoe een detectorscore, een bronnenlijst en de uitleg van de student zijn gewogen in twee zaken.',
      action:'Vergelijk de uitspraken'
    },
    minutes: {
      filters:{...TASK_FILTERS, audience:['Ondersteunend personeel'], sector:['PO','VO','MBO','HBO','WO']},
      href:'#notulen-controleren', label:'Controleer een AI-conceptverslag', countLabel:'1 oefening',
      meta:'Oefen met fictieve notulen: wat is besloten, wie doet wat en vóór wanneer?',
      tileLabel:'Notulen controleren', tileDetail:'Verbeter de afsprakenlijst van een schooloverleg.', action:'Open oefening'
    },
    pilotDecision: {
      filters:{...TASK_FILTERS, audience:['Schoolleiders','Bestuurders','IT-professionals','Privacyprofessionals','Beleidsmakers'],
        sector:['PO','VO','MBO','HBO','WO'], theme:['Beleid en governance','Publieke waarden en ethiek']},
      href:'#pilotbesluit?van=zoeken', label:'Besluiten over een AI-proef', countLabel:'1 besluitblad',
      meta:'Leg met uw team vast wie beslist, wat u wilt toetsen en wanneer u de proef heroverweegt.', action:'Open besluitblad'
    },
    assignment: {
      filters:{...TASK_FILTERS, audience:['Studenten','Leerlingen'], sector:['VO','MBO','HBO','WO']},
      href:'#ai-bij-mijn-opdracht', label:'Mag ik AI gebruiken bij mijn opdracht?', countLabel:'1 keuzehulp',
      meta:'Controleer de afspraken voor je opdracht en bepaal hoe je AI-gebruik vermeldt.', action:'Open keuzehulp'
    }
  };
  const ASSESSMENT_GUIDE = {
    href:'thema/ai-en-toetsing/', label:'Keuzegids AI en toetsing', countLabel:'1 keuzegids',
    meta:'Vergelijk drie bronnen voor toetsafspraken, toetsontwerp en opleidingsbeleid in mbo, hbo en wo.',
    filters:{...TASK_FILTERS, type:['materials','knowledge'], sector:['MBO','HBO','WO'], theme:['Toetsing en examinering'],
      audience:['Docenten','Examencommissies','Onderwijsadviseurs','Onderwijsontwikkelaars','Toetsdeskundigen','Beleidsmakers']}
  };
  function searchGuide(topic, question = teacherQuestion(topic)) {
    // Match the catalogue's effective query without turning title words into extra filters.
    const sector = topic.match(/ (?:(?:voor|in) )?(?:het )?(mbo|hbo|wo)$/);
    const subject = (sector ? topic.slice(0, sector.index) : topic).replace(/^keuzegids /, '');
    if (/^(?:ai (?:(?:en|bij|in) )?toets(?:ing|en)|toets(?:ing|en) (?:en |met )?ai|toetsontwerp|toetsing)$/.test(subject)) {
      if (!sector) return ASSESSMENT_GUIDE;
      return {...ASSESSMENT_GUIDE, filters:{...ASSESSMENT_GUIDE.filters, sector:[sector[1].toUpperCase()]}};
    }
    if (['keuzegids', 'keuzegids ai en toetsing welke bron past bij jouw vraag', 'toetsgids', 'bestaande toets',
      'hoe pas ik mijn bestaande toets aan', 'hoe pas ik mijn bestaande hbo toets aan',
      'hoe maken we binnen de opleiding gezamenlijke afspraken',
      'wat mogen studenten bij deze opdracht met ai doen en hoe leg ik dat uit'].includes(topic) ||
      /^wat mogen mijn studenten (?:bij (?:deze|een) (?:toets|opdracht) )?met (?:ai|chatgpt)(?: doen)?$/.test(topic)) return ASSESSMENT_GUIDE;
    return TASK_GUIDES[question];
  }
  function sectorGuide(guide, criteria) {
    if (guide !== TASK_GUIDES.examCases) return guide;
    const sectors = filterValues('sector', criteria.sector);
    if (sectors.includes('MBO') && !sectors.some(sector => sector === 'HBO' || sector === 'WO')) {
      return {...guide, href:'#mbo-examenmelding', label:'Vermoeden van AI-gebruik bij een beroepsgericht mbo-examen',
        meta:'Controleer de afspraken over AI en zoek de stappen voor de examencommissie op.',
        action:'Open de mbo-handreikingen'};
    }
    return guide;
  }
  function taskGuideMatches(guide, criteria) {
    return activeFilters(criteria).every(([key, selected]) => selected.some(value => guide.filters[key]?.includes(value)));
  }
  function atlasFacetLabels() {
    const guide = searchGuide(normalize(state.q));
    if (!guide && !matchingWorksheetRoutes({q: state.q, vak: state.vak, type: 'materials'}).length) return {};
    const counts = {};
    const facets = guide?.filters || {...WORKSHEET_FILTERS, sector: SECTORS};
    for (const [key, options] of Object.entries(facets)) {
      counts[key] = new Map();
      for (const option of options) {
        const criteria = {...state, [key]:option};
        if (guide) {
          if (taskGuideMatches(guide, criteria)) counts[key].set(option, guide.countLabel);
        } else {
          const sheets = matchingWorksheetRoutes(criteria).length;
          if (sheets) counts[key].set(option, matchesLabel(0, sheets));
        }
      }
    }
    return counts;
  }
  function teacherRoutes(query, criteria) {
    const topic = normalize(query);
    if (/^(?:subsidies?|subsidierondes?|calls?|subsidies en calls)$/.test(topic)) {
      const explicit = explicitQueryBase(criteria);
      const types = filterValues('type', explicit.type);
      const statuses = filterValues('status', explicit.status);
      const fundingTypes = types.length ? types.filter(type => FUNDING_TYPES.includes(type)) : FUNDING_TYPES;
      if (fundingTypes.length && (!statuses.length || statuses.includes(STATUS_LABELS.open_call))) {
        const open = {...explicit, q:'', type:fundingTypes.join(','), status:STATUS_LABELS.open_call};
        const count = recordsForCriteria(open).length;
        if (count) return [{label:'Bekijk open rondes', count, meta:count + (count === 1 ? ' ronde staat' : ' rondes staan') + ' open voor aanvragen.', href:criteriaHref(open)}];
      }
    }
    const question = teacherQuestion(topic);
    const guide = sectorGuide(searchGuide(normalize(criteria.q), question), criteria);
    if (guide) {
      if (!taskGuideMatches(guide, criteria)) return [];
      if (guide === TASK_GUIDES.assignment && AI_DISCLOSURE.test(topic)) return [{...guide, href:guide.href + '?stap=vermelden'}];
      return [guide];
    }
    switch (question) {
      case 'tools':
        return [{label:'Welke AI-toepassing past bij mijn les?', meta:'Vergelijk dicteren en transcriberen en controleer de voorwaarden voor uw klas.', href:'#toolkeuze'}];
      case 'privacy': {
        const guide = publicRecordsById.get(SCHOOL_PRIVACY_ID);
        const items = [{label:'Kan ik dit leerlingwerk met AI delen?', meta:'Controleer gegevens, toepassing en schoolafspraken.', href:'#regels-in-de-praktijk'}];
        if (guide && primarySource(guide)) items.push({label:guide.title, meta:`Kennisnet · algemene uitleg voor ${guide.sectors?.join(', ') || 'scholen'}`, href:'#item/' + encodeURIComponent(guide.id)});
        return items;
      }
      case 'evidence':
        return [{label:'Wat weten we over AI-feedback en leren?', meta:'Bekijk wat onderzocht is, bij welke leerlingen en met welk resultaat.', href:'#wat-werkt'}];
      case 'ecology': {
        const types = filterValues('type', criteria.type);
        if (types.length && !types.includes('materials')) return [];
        const next = {...criteria, q:'ecosystemen', type:'materials'};
        const count = recordsForCriteria(next).length;
        if (!count) return [];
        return [{label:'Bekijk lesmateriaal over ecosystemen', meta:'Controleer in de les of het niveau bij uw klas past.', href:criteriaHref(next), count}];
      }
      default: return matchingWorksheetRoutes({...criteria, q:query});
    }
  }
  function alternativeSuggestion() {
    if (!state.q || resultRecords.length) return null;
    const question = normalize(state.q);
    // Assessing the system at procurement is related to vetting its supplier.
    // Offer a separate search, never count it as a supplier assessment.
    const terms = lessonQuestionTopic(question).split(' ').filter(word =>
      !QUERY_STOPWORDS.has(word) && !['als', 'van', 'je'].includes(word));
    if (terms.length === 3 && terms.includes('ai') && terms.some(word => /^leveranciers?$/.test(word)) &&
        terms.some(word => /^(?:beoordeel|beoordelen|beoordeling)$/.test(word))) {
      const candidate = 'AI beoordelen vóór inkoop';
      const count = recordsForCriteria({...state, q:candidate}).length;
      if (count) return {candidate, count, related:true};
    }
    if (/^(?:waar|hoe|wat|welke?|heeft de atlas|hebben jullie|is er|zijn er|bestaat er|ik zoek)\b/.test(question)) {
      const framing = new Set(['er', 'te', 'van', 'vinden', 'vind', 'bestaat', 'is', 'heeft', 'hebben', 'jullie', 'atlas', 'meer', 'materiaal', 'materiaalvoorbeelden', 'beschikbaar']);
      const topic = question.split(' ').filter(word => !REQUEST_WORDS.has(word) && !QUERY_STOPWORDS.has(word) && !framing.has(word)).join(' ');
      if (topic && topic !== question) {
        const count = recordsForCriteria({...state, q:topic}).length;
        if (count) return {candidate:topic, count};
      }
    }
    // Suggest a single subject only when a title or keyword in the selection names it.
    const words = [...new Set(question.split(' '))];
    if (words.length > 1) {
      // A numbered year qualifies a topic. It is not a useful topic on its own.
      const topics = words.filter((word, i) => word.length >= 4 && !QUERY_STOPWORDS.has(word) && !REQUEST_WORDS.has(word) &&
        !['zonder', 'geen', 'niet', 'tijdens'].includes(word) &&
        !(['groep', 'klas', 'leerjaar'].includes(word) && /^\d+$/.test(words[i + 1])));
      const bounded = recordsForCriteria({...state, q:''});
      const suggestions = topics.map(candidate => {
        const named = bounded.filter(record => (record.keywords || []).some(keyword => normalize(keyword) === candidate)
          || normalize(record.title).split(' ').includes(candidate)).length;
        return {candidate, named};
      }).filter(item => item.named).sort((a,b) => a.named - b.named);
      if (suggestions.length) {
        const {candidate} = suggestions[0];
        return {candidate, count:recordsForCriteria({...state, q:candidate}).length, broader:true};
      }
    }
    const rawCandidates = [
      ...themeOptions(), ...SYNONYMS.flat(),
      ...records.map(record => record.providerName).filter(Boolean)
    ];
    const candidates = [...new Set(rawCandidates)].filter(candidate => normalize(candidate) !== normalize(state.q));
    const ranked = candidates.map(candidate => {
      const left = normalize(state.q), right = normalize(candidate);
      const distance = levenshtein(left, right);
      const overlap = phrasePresent(left, right) || phrasePresent(right, left);
      return {candidate, quality: overlap ? 0 : distance / Math.max(left.length, right.length, 1)};
    }).filter(item => item.quality <= 0.42)
      .map(item => ({...item, count: recordsForCriteria({...state, q:item.candidate}).length}))
      .filter(item => item.count > 0)
      .sort((a, b) => a.quality - b.quality || b.count - a.count);
    return ranked[0] || null;
  }
  function relaxationSuggestions(currentSheets) {
    const guide = searchGuide(normalize(state.q));
    return FILTER_KEYS.filter(key => values(key).length).map(key => {
      const criteria = { ...state, [key]: '' };
      const offers = recordsForCriteria(criteria).length;
      const sheets = matchingWorksheetRoutes(criteria).length;
      const label = values(key).map(value => filterOptionLabel(key, value)).join(' of ');
      const guideLabel = guide && taskGuideMatches(guide, criteria) ? guide.countLabel : '';
      return { key, label, offers, sheets, guideLabel, total: offers + sheets + Number(Boolean(guideLabel)) };
    }).filter(item => item.total > currentSheets).sort((a, b) => b.total - a.total).slice(0, 3);
  }
  const ASSESSMENT_CRITERIA = { q: 'toets', theme: 'Toetsing en examinering', type: 'materials,knowledge' };
  const AGREEMENT_CRITERIA = { q: 'afspraken', type: 'materials,knowledge' };
  const FUNDING_TYPES = ['Subsidie of call', 'Subsidie'];
  const ANNOUNCED_FUNDING_STATUSES = [STATUS_LABELS.planned, STATUS_LABELS.in_development];
  const CURRENT_FUNDING_STATUSES = [STATUS_LABELS.open_call, ...ANNOUNCED_FUNDING_STATUSES];
  const FUNDING_CRITERIA = { type: FUNDING_TYPES.join(','), status: CURRENT_FUNDING_STATUSES.join(',') };
  const PRACTICE_ROUTES = [
    { label: 'Een les voorbereiden', detail: 'Opdrachten voor de klas en lesmateriaal', criteria: { type: 'materials' } },
    { label: 'Een toets herontwerpen', detail: 'Een toetsafspraak maken en toetsmateriaal vinden', criteria: ASSESSMENT_CRITERIA },
    { label: 'AI-afspraken maken', detail: 'Een teamproef opzetten en afspraken vinden', criteria: AGREEMENT_CRITERIA },
    { label: 'Scholing vinden', detail: 'Cursussen, workshops en trainerskits', criteria: { type: 'Training', status: 'Direct beschikbaar' } },
    { label: 'Subsidies en calls', detail: 'Open en aangekondigde rondes, voorwaarden en deadlines', criteria: FUNDING_CRITERIA }
  ];
  const SECTOR_NAMES = {
    PO: 'Primair onderwijs', VO: 'Voortgezet onderwijs', MBO: 'Middelbaar beroepsonderwijs',
    HBO: 'Hoger beroepsonderwijs', WO: 'Wetenschappelijk onderwijs'
  };

  function renderPracticeRules() {
    const previous = sessionGet('atlas.lastSearch');
    const back = /^#zoeken(?:\?|$)/.test(previous) ? previous : '#zoeken';
    main.innerHTML = `<article class="personal-page research-page practice-rules">
      <nav class="practice-back">${fromPracticeGuide() ? guideBack : `<a href="${escapeHtml(back)}">← Terug naar zoeken</a>`}</nav>
      <header class="page-intro"><h1 id="rules-heading" tabindex="-1">Regels in de praktijk</h1><p>Twijfelt u of de toepassing voor dit werk is goedgekeurd? Gebruik een verzonnen voorbeeld en vraag na welke afspraken gelden. Controleer bij lesmateriaal van anderen ook de licentie.</p></header>
      <section><h2>Mag ik leerlingwerk uploaden naar ChatGPT?</h2>
        <ol><li><strong>Kan iemand de leerling herkennen?</strong> Bekijk de tekst, de bestandsnaam, opmerkingen en details over de klas. Ook zonder naam kan een leerling herkenbaar zijn. Kunt u hetzelfde oefenen met een zelfgeschreven voorbeeld? Gebruik dat dan.</li>
        <li><strong>Welke gegevens zijn nodig?</strong> Leg vast waarvoor u de toepassing wilt gebruiken. Voor persoonsgegevens is een grondslag nodig. Beperk de gegevens tot wat voor dit doel noodzakelijk is. <a href="https://eur-lex.europa.eu/eli/reg/2016/679/2016-05-04?locale=nl">AVG, artikelen 4, 5 en 6</a>.</li>
        <li><strong>Welke afspraak geldt bij uw instelling?</strong> Vraag de verantwoordelijke voor privacy of informatiebeveiliging of deze toepassing, dit account en dit gebruik onder de afspraken met de leverancier vallen. Zolang dat onduidelijk is, houd het echte bestand buiten de toepassing. De docent controleert zelf de feedback voordat de leerling die krijgt.</li></ol>
        <p><a href="https://www.kennisnet.nl/artificial-intelligence/privacy-en-ai-hier-moeten-scholen-op-letten/">Kennisnet over persoonsgegevens in prompts en uploads</a> geeft voorbeelden voor scholen. Gebruik de <a href="https://www.kennisnet.nl/artificial-intelligence/schoolafspraken-over-het-gebruik-van-generatieve-ai/">werkbladen voor schoolafspraken</a> om met het team een eigen werkwijze vast te leggen.</p></section>
      <section><h2>Welke AI-hulp mag bij deze mbo-toets of dit examen?</h2>
        <p>Pak de schooleigen afspraken en de instructie bij het examen erbij. Leg vóór de start vast voor welk onderdeel AI-hulp is toegestaan, wat de student zelf moet aantonen en hoe die het gebruik vermeldt. Als de instructie hierover zwijgt, laat de examencommissie of de verantwoordelijke op school dit verduidelijken.</p>
        <p>De landelijke richtlijn uit 2025 bevat een gedragscode voor studenten en een voor medewerkers. Scholen vertalen die naar hun eigen situatie. <a href="https://www.onderwijsenexaminering.nl/publicaties/gebruik-van-ai-bij-toetsing-en-examinering-in-het-mbo-landelijke-richtlijn-als-vertrekpunt/">Lees de mbo-richtlijn van Kennispunt, Npuls en partners</a> · <a href="#toetsafspraak">Werk een toetsafspraak uit</a>.</p></section>
      <section><h2>Kan ik een werkblad met CC BY 4.0 aanpassen en delen?</h2>
        <p>Stel dat u een opdracht wilt vertalen. Controleer eerst op het origineel of de rechthebbende CC BY 4.0 vermeldt en of die licentie ook geldt voor de afbeeldingen die u wilt gebruiken.</p>
        <p>Voor het materiaal onder CC BY 4.0 zijn bewerken en delen toegestaan onder de licentievoorwaarden. Vermeld de maker, verwijs naar het origineel en de licentie en geef aan wat u hebt veranderd. Behoud eerdere wijzigingsvermeldingen en de meegeleverde auteursrechtvermelding en verwijzing naar de uitsluiting van garanties. Voor een onderdeel met een andere licentie bekijkt u de afzonderlijke voorwaarden.</p>
        <p><a href="https://creativecommons.org/licenses/by/4.0/legalcode.nl">Creative Commons, officiële licentie CC BY 4.0, artikelen 2 en 3</a>.</p></section>
      <footer><p>Bronnen gecontroleerd op <time datetime="2026-11-22">22 november 2026</time>. Controleer voor uw concrete geval ook de actuele afspraken van uw instelling.</p></footer></article>`;
  }
  const ASSESSMENT_MODES = {
    zelfstandig: {
      label: 'Zelfstandig uitwerken',
      rule: 'Werk dit onderdeel zelf uit, zonder generatieve AI. Gebruik de overige hulpmiddelen die vooraf met je docent zijn afgesproken.',
      evidence: 'Lever je uitwerking in. Leg tijdens het toetsmoment één keuze uit en laat zien hoe je die keuze aanpast als een gegeven verandert.',
      criterion: 'Je kunt uitleggen welke informatie je keuze ondersteunt en wat er verandert bij de nieuwe situatie.',
      teacher: 'Bereid een kleine variant op de opdracht voor en reserveer tijd voor ieders toelichting. Leg vooraf vast waar u bij die uitleg op let.',
      interpretation: 'De toelichting laat zien of de leerling de redenering zelf kan toepassen wanneer één gegeven verandert. Hoe de leerling feedback gebruikt, blijft buiten beeld.'
    },
    feedback: {
      label: 'AI mag feedback geven',
      rule: 'Maak eerst zelf een concept. Daarna mag je AI om feedback vragen. Schrijf de uiteindelijke uitwerking zelf.',
      evidence: 'Lever je concept en eindversie in. Licht één wijziging toe. Gebruikte je AI, leg dan uit wat je met één advies hebt gedaan. Werkte je zonder AI, leg dan uit waarom je zelf de wijziging aanbracht.',
      criterion: 'Je laat aan een concreet verschil tussen de versies zien hoe je wijziging bijdraagt aan het leerdoel.',
      teacher: 'Plan twee inlevermomenten. Leg concept en eindversie naast elkaar en gebruik voor iedereen hetzelfde criterium, ook bij herziening zonder AI.',
      interpretation: 'De versies en de toelichting laten zien hoe de leerling een advies weegt. Uit een goed eindproduct alleen kunt u geen zelfstandige beheersing afleiden.'
    },
    controleren: {
      label: 'Een AI-antwoord onderzoeken',
      rule: 'Je krijgt een AI-antwoord van je docent. Zoek zelf bewijs in de oorspronkelijke bron en schrijf je eigen oordeel zonder verdere AI-hulp.',
      evidence: 'Kies één controleerbare bewering uit het antwoord. Geef de vindplaats in de bron en leg uit in hoeverre de passage de bewering ondersteunt. Verbeter de bewering waar dat nodig is.',
      criterion: 'De passage is terug te vinden en je legt precies uit welk deel van de bewering het bewijs ondersteunt.',
      teacher: 'Geef iedereen hetzelfde AI-antwoord en toegang tot de bron. Kijk of de aangehaalde passage het oordeel draagt, ook als iemand tot een andere conclusie komt.'
    }
  };
  function comparisonToolLink() {
    const params = new URLSearchParams({vergelijk: '1'});
    for (const key of FILTER_KEYS) {
      if (state[key]) params.set(key, state[key]);
    }
    return {comparison: true, label: 'Vergelijk twee toetsaanpakken', meta: 'Zelfstandig uitwerken of AI-feedback gebruiken', href: '#toetsafspraak?' + params};
  }
  function assessmentToolLink(query) {
    const term = normalize(query);
    const task = term.replace(/^(?:hoe kan ik|hoe kunnen we|kan ik|ik wil|we willen) /, '')
      .replace(/ voor (?:dit|een|mijn|ons) leerdoel$/, '');
    if (/^(?:(?:hoe )?vergelijk(?: ik| je| u| we| wij)? (?:twee |verschillende )?toets(?:vormen|aanpakken)|(?:twee |verschillende )?toets(?:vormen|aanpakken) vergelijken)$/.test(task)) {
      return comparisonToolLink();
    }
    if (['toetsafspraak', 'toetsafspraken', 'toetsafspraak maken'].includes(term)) {
      return {label:'Maak een toetsafspraak', meta:'Opdrachttekst voor uw klas', href:'#toetsafspraak'};
    }
    if (['ai bestendige toets', 'ai bestendige toetsvraag', 'toets ai bestendig maken',
      'ai resilient toetsen', 'ai resilient toets', 'toets ai resilient', 'maak uw toetsvraag ai bestendiger'].includes(term)) {
      return {label:'Maak uw toetsvraag AI-bestendiger', meta:'Werk met uw eigen toetsvraag', href:'#toetsafspraak?start=eigen'};
    }
    return null;
  }
  const ASSESSMENT_EXAMPLES = {
    voedselweb: {
      title: 'VO-biologie · Een voedselweb verklaren',
      original: 'Wat gebeurt er met koolmezen als er minder rupsen zijn?',
      answer: '“Er zijn minder rupsen, dus er komen zeker minder koolmezen.”',
      feedback: 'Je benoemt één voedselroute. Teken ook de route via vliegen en spinnen. Welke telling mis je om het woord “zeker” te kunnen verdedigen?',
      goal: 'Met twee voedselroutes uitleggen wat je wel en niet kunt voorspellen over het aantal koolmezen.',
      mode: 'controleren',
      task: 'In dit vereenvoudigde voedselweb eten rupsen eikenblad, spinnen eten vliegen en koolmezen eten zowel rupsen als spinnen. Er zijn dit voorjaar minder rupsen. Beoordeel de uitspraak “Dan komen er zeker minder koolmezen.” Teken twee routes met pijlen van voedsel naar eter. Leg in drie zinnen uit welke verandering mogelijk is en wat je nog moet weten.',
      evidence: 'Lever je eigen tekening en uitleg in. Onderstreep het woord uit de uitspraak dat je zou aanpassen en licht je keuze toe met beide routes.',
      criterion: 'Criterium: je onderbouwt de voorspelling met het voedselweb.\nIn opbouw — Je noemt een mogelijk gevolg, maar laat de bijbehorende voedselroute nog niet zien.\nVoldoende — Je tekent beide routes correct en legt uit waarom minder rupsen geen zekere daling van het aantal koolmezen betekent.\nSterk — Je benoemt bovendien een ontbrekend gegeven en legt uit hoe dat je voorspelling kan veranderen.',
      alternative: 'Gebruik de afgedrukte uitspraak uit de opdracht als stelling van de docent. Je werkt op papier met hetzelfde voedselweb en dezelfde beoordelingscriteria.'
    },
    adviesmail: {
      title: 'Mbo-Nederlands · Een adviesmail onderbouwen',
      original: 'Schrijf een overtuigende mail over langere openingstijden van de schoolkantine.',
      answer: '“Iedereen wil dat de kantine dinsdag vroeger opengaat. Dat is beter voor de hele school.”',
      feedback: 'Je voorkeur is duidelijk. “Iedereen” past niet bij 18 van de 30 reacties. Gebruik het getal en schrijf één zin waarin je de andere groep serieus neemt.',
      goal: 'Een advies aan een beheerder onderbouwen met gegevens en een afgewogen tegenargument.',
      mode: 'feedback',
      task: 'De schoolkantine kan één extra uur open: dinsdag vanaf 8.00 uur of donderdag tot 17.00 uur. In deze fictieve peiling kiezen 18 van de 30 studenten dinsdag en 12 donderdag. Schrijf de beheerder een adviesmail van 80–120 woorden. Adviseer één optie, onderbouw je keuze met de verdeling en bespreek een nadeel voor de andere groep. Eindig met een concrete vraag aan de beheerder.',
      evidence: 'Schrijf zelf je eerste versie. Vraag feedback op één bewering en beslis zelf wat je wijzigt. Lever beide versies in en licht in één zin toe welk advies je gebruikte of verwierp en waarom.',
      criterion: 'Criterium: je weegt de peiling in je advies.\nIn opbouw — Je kiest een openingstijd, maar gebruikt de verdeling nog niet juist als argument.\nVoldoende — Je gebruikt de cijfers correct en benoemt een concreet nadeel voor de andere groep.\nSterk — Je legt bovendien uit waarom je keuze ondanks dat nadeel passend is en stelt de beheerder een uitvoerbare vervolgvraag.',
      alternative: 'Herlees je eigen concept met de vraag “Klopt mijn bewering voor alle 30 studenten?” of vraag een klasgenoot dezelfde feedback. Lever dezelfde twee versies en toelichting in.'
    }
  };
  const assessmentDrafts = new Map();
  let assessmentChoice;

  function assessmentEntry(tool = null) {
    const sectors = values('sector');
    const comparing = tool?.comparison;
    if (!comparing && sectors.length && !sectors.some(sector => ['VO', 'MBO', 'HBO', 'WO'].includes(sector))) return '';
    return `<section class="assessment-entry" aria-labelledby="assessment-entry-heading"><div>
      <h2 id="assessment-entry-heading" tabindex="-1">${comparing ? 'Welke toetsaanpak past bij uw leerdoel?' : 'Wat mag AI bij deze opdracht?'}</h2>
      <p>${comparing ? 'Bekijk per aanpak wat een student laat zien en wat u daarvoor organiseert.' : 'Maak een tekst voor uw klas over de toegestane hulp, het eigen werk en de beoordeling.'}</p>
      ${comparing ? '' : `<p><a href="${escapeHtml(comparisonToolLink().href)}">Vergelijk twee toetsaanpakken</a></p>`}</div>
      <a class="btn" href="${escapeHtml(tool?.href || '#toetsafspraak')}">${escapeHtml(tool?.label || 'Maak een toetsafspraak')}</a></section>`;
  }

  function assessmentStorageKey(choice) {
    return choice ? 'atlas.toetsafspraak.' + choice : 'atlas.toetsafspraak';
  }
  function readAssessmentDraft(choice = '') {
    if (assessmentDrafts.has(choice)) return assessmentDrafts.get(choice);
    let saved;
    try { saved = JSON.parse(sessionGet(assessmentStorageKey(choice))); } catch { /* Eerste bezoek of een ouder concept. */ }
    if (!saved && Object.hasOwn(ASSESSMENT_EXAMPLES, choice)) saved = ASSESSMENT_EXAMPLES[choice];
    return {
      goal: typeof saved?.goal === 'string' ? saved.goal.slice(0, 500) : '',
      mode: typeof saved?.mode === 'string' && Object.hasOwn(ASSESSMENT_MODES, saved.mode) ? saved.mode : '',
      task: typeof saved?.task === 'string' ? saved.task : '',
      alternative: typeof saved?.alternative === 'string' ? saved.alternative.slice(0, 500) : '',
      evidence: typeof saved?.evidence === 'string' ? saved.evidence.slice(0, 500) : '',
      criterion: typeof saved?.criterion === 'string' ? saved.criterion.slice(0, 500) : '',
      reviewRequired: saved?.reviewRequired === true
    };
  }

  function assessmentParts(draft) {
    if (!draft.goal.trim() || !Object.hasOwn(ASSESSMENT_MODES, draft.mode)) return [];
    const mode = ASSESSMENT_MODES[draft.mode];
    return [['Leerdoel', draft.goal.trim()], ...(draft.task?.trim() ? [['Opdracht', draft.task.trim()]] : []),
      ['Gebruik van AI', mode.rule], ...(draft.alternative?.trim() ? [['Zonder AI', draft.alternative.trim()]] : []),
      ['Wat je laat zien', draft.evidence.trim() || mode.evidence], ['Hierop word je beoordeeld', draft.criterion.trim() || mode.criterion]];
  }

  function renderAssessment() {
    if (assessmentChoice === undefined) {
      const saved = sessionGet('atlas.toetsafspraak.start');
      assessmentChoice = Object.hasOwn(ASSESSMENT_EXAMPLES, saved) ? saved : '';
    }
    const params = new URLSearchParams(location.hash.split('?')[1]);
    const startPoint = params.get('start');
    const comparing = params.get('vergelijk') === '1';
    const originFilters = Object.fromEntries(FILTER_KEYS.filter(key => params.get(key)).map(key => [key, params.get(key)]));
    const filteredReturn = comparing && Object.keys(originFilters).length > 0;
    const ownTest = startPoint === 'eigen';
    const explicitExample = Object.hasOwn(ASSESSMENT_EXAMPLES, startPoint);
    const choice = explicitExample ? startPoint : (ownTest || comparing ? '' : assessmentChoice);
    const example = ASSESSMENT_EXAMPLES[choice];
    const draft = readAssessmentDraft(choice);
    const taskField = `<label for="assessment-task">${example ? 'Wat is de opdracht?' : 'Uw bestaande toetsvraag of opdracht'}${!ownTest && !example ? ' (optioneel)' : ''}</label>
      <textarea id="assessment-task" rows="4" ${ownTest ? 'required' : ''}>${escapeHtml(draft.task)}</textarea>`;
    const evidenceField = `<label for="assessment-evidence">${ownTest ? 'Wat moet de leerling bij deze vraag zelf laten zien?' : 'Wat wilt u terugzien?'}</label>
      <textarea id="assessment-evidence" rows="2" maxlength="500" placeholder="${ownTest ? 'Bijv. licht je bronkeuze toe en leg uit welke nieuwe informatie je oordeel zou veranderen.' : 'Bijv. een schets met een korte mondelinge toelichting.'}">${escapeHtml(draft.evidence)}</textarea>`;
    const sources = [
      ['toetsing-en-generatieve-ai-in-het-voortgezet-onderwijs', 'Kennisnet over toetsing in het vo'],
      ['visie-op-toetsing-examinering-en-ai-en-handreikingen', 'Npuls over toetsing in het mbo, hbo en wo']
    ].flatMap(([id, label]) => {
      const record = publicRecordsById.get(id);
      const official = record && effectiveStatus(record) === 'available' && primarySource(record);
      return official ? [`<li><a href="${escapeHtml(official.url)}"${sourceUsage(record)} target="_blank" rel="noopener noreferrer">${label} ↗</a></li>`] : [];
    });
    main.innerHTML = `<section class="assessment-page">
      ${params.get('van') === 'praktijkgids' ? guideBack : `<a href="${escapeHtml(criteriaHref(filteredReturn ? originFilters : ASSESSMENT_CRITERIA))}">← ${filteredReturn ? 'Naar uw zoekselectie' : 'Naar toetsmateriaal'}</a>`}
      <header><h1>${ownTest ? 'Maak eigen werk zichtbaar in uw toets' : 'Maak een toetsafspraak'}</h1>
        <p>${ownTest ? 'Neem één bestaande toetsvraag. Kies wat de leerling zelf moet kunnen aantonen. U krijgt een opdrachttekst met een bewijsstap en een beoordelingscriterium.' : 'Volg de afspraken van uw school of opleiding. Vul een leerdoel in en kies welke AI-hulp mag. U kunt de opdrachttekst daarna kopiëren of eerst een voorbeeld aanpassen.'}</p></header>
      <div class="assessment-start"><label for="assessment-start">Kies een startpunt</label>
        <select id="assessment-start"><option value="">Mijn eigen opdracht</option>
          ${Object.entries(ASSESSMENT_EXAMPLES).map(([key, item]) => `<option value="${key}" ${key === choice ? 'selected' : ''}>${escapeHtml(item.title)}</option>`).join('')}</select>
        <p class="assessment-note">Uw eigen opdracht en aanpassingen aan elk voorbeeld blijven apart bewaard in dit tabblad.</p>
        ${example ? `<button class="assessment-example" type="button" data-assessment-jump>Ga naar de kopieerbare opdracht</button>
          <details class="assessment-custom"><summary>Oorspronkelijke vraag en voorbeeldfeedback</summary>
          <dl><dt>Oorspronkelijke vraag</dt><dd>${escapeHtml(example.original)}</dd>
          <dt>Voorbeeldantwoord van een leerling</dt><dd>${escapeHtml(example.answer)}</dd>
          <dt>Feedback bij dit antwoord</dt><dd>${escapeHtml(example.feedback)}</dd></dl></details>` : ''}</div>
      <form class="assessment-form">
        ${example ? '' : taskField}
        <label for="assessment-goal">Wat moet de leerling of student zelf kunnen?</label>
        <textarea id="assessment-goal" rows="2" maxlength="500" required placeholder="Bijv. twee bronnen vergelijken en een conclusie onderbouwen.">${escapeHtml(draft.goal)}</textarea>
        <details class="assessment-custom assessment-compare"${comparing ? ' open' : ''}><summary>Vergelijk twee toetsaanpakken voor dit leerdoel</summary>
          <p data-assessment-compare-goal></p><div class="assessment-compare-grid">
          ${Object.entries(ASSESSMENT_MODES).filter(([, mode]) => mode.interpretation).map(([key, mode]) => `<section>
            <h2>${mode.label}</h2><dl>
              <dt>Wat levert de leerling in of laat die zien?</dt><dd>${mode.evidence}</dd>
              <dt>Wat kunt u daaruit afleiden?</dt><dd>${mode.interpretation}</dd>
              <dt>Wat organiseert u?</dt><dd>${mode.teacher}</dd></dl>
            <button class="btn secondary" type="button" data-assessment-apply="${key}" aria-label="Gebruik deze aanpak: ${mode.label}">Gebruik deze aanpak</button></section>`).join('')}
          </div><p class="assessment-note">De Atlas werkte de twee aanpakken uit. <a href="https://npuls.nl/_assets/9235efab-b04a-4c63-aeb9-ccd71518a0cf/Npuls-Handreiking-2-AI-B5.pdf" target="_blank" rel="noopener noreferrer">Npuls over leerdoelen, bewijs van beheersing en de uitvoerbaarheid van toetsing (pdf, p. 24–25) ↗</a></p>
        </details>
        <div class="assessment-layout"><div>
        <fieldset><legend>Welke rol krijgt AI bij deze opdracht?</legend>
          ${Object.entries(ASSESSMENT_MODES).map(([key, mode]) => `<label class="assessment-choice"><input required type="radio" name="mode" value="${key}" ${key === draft.mode ? 'checked' : ''}>${mode.label}</label>`).join('')}
        </fieldset>
        ${ownTest ? `${evidenceField}<p class="assessment-note">Laat dit veld leeg om de bewijsstap van de gekozen aanpak te gebruiken.</p>` : ''}
        <details class="assessment-custom" ${!example && (draft.evidence || draft.criterion || draft.alternative) ? 'open' : ''}>
          <summary>${example ? 'Pas opdracht, inlevervorm en beoordeling aan' : 'Pas inlevervorm en beoordeling aan'}</summary>
          ${example ? taskField : ''}
          <label for="assessment-alternative">Hoe kan de leerling zonder AI meedoen?</label>
          <textarea id="assessment-alternative" rows="2" maxlength="500">${escapeHtml(draft.alternative)}</textarea>
          ${ownTest ? '' : evidenceField}
          <label for="assessment-criterion">Waar let u op bij de beoordeling?</label>
          <textarea id="assessment-criterion" rows="2" maxlength="500" placeholder="Bijv. elke ontwerpkeuze is onderbouwd met een gegeven uit de opdracht.">${escapeHtml(draft.criterion)}</textarea>
          <p class="assessment-note">Een lege inlevervorm of beoordeling gebruikt het voorstel bij de gekozen rol van AI.</p>
        </details>
        <div class="assessment-actions"><button class="btn" type="submit">Bekijk opdrachttekst</button>
          <button class="assessment-clear" type="button" data-assessment-clear>${example ? 'Herstel dit voorbeeld' : 'Wis concept'}</button></div>
        <p class="assessment-note">Uw concept blijft in dit tabblad. Kopieer de opdrachttekst om die te bewaren.</p>
      </div>
      <section class="assessment-preview" aria-labelledby="assessment-preview-title">
        <h2 id="assessment-preview-title" tabindex="-1">Opdrachttekst voor uw klas</h2>
        <p class="assessment-note" id="assessment-apply-note" data-assessment-apply-note role="status"></p>
        <div data-assessment-result></div>
      </section></div></form>
      <details class="assessment-sources"><summary>Over de voorbeelden en bronnen</summary>
        <p>De Atlas schreef de opdrachten, fictieve leerlingantwoorden, feedback en beoordelingscriteria. Stem ze af op uw leerdoel en de afspraken op uw school.</p>
        ${sources.length ? `<p>Achtergrond bij het toetsontwerp</p><ul>${sources.join('')}</ul>` : ''}</details>
      <p><a href="#wat-werkt">Wat zegt onderzoek over AI-feedback?</a></p></section>`;
    const form = main.querySelector('.assessment-form');
    const goal = form.querySelector('#assessment-goal');
    const mode = form.elements.namedItem('mode');
    const evidence = form.querySelector('#assessment-evidence');
    const criterion = form.querySelector('#assessment-criterion');
    const task = form.querySelector('#assessment-task');
    const alternative = form.querySelector('#assessment-alternative');
    const result = main.querySelector('[data-assessment-result]');
    const start = main.querySelector('#assessment-start');
    const clear = form.querySelector('[data-assessment-clear]');
    const comparison = form.querySelector('.assessment-compare');
    const comparisonGoal = comparison.querySelector('[data-assessment-compare-goal]');
    const applied = form.querySelector('[data-assessment-apply-note]');
    let previousMode = draft.mode;
    let reviewRequired = draft.reviewRequired;
    const current = () => ({goal:goal.value, mode:mode.value, task:task.value, alternative:alternative.value, evidence:evidence.value, criterion:criterion.value});
    function updatePreview() {
      const value = current();
      const missingTask = ownTest && !value.task.trim();
      const parts = missingTask ? [] : assessmentParts(value);
      comparisonGoal.textContent = value.goal.trim() ? 'Uw leerdoel: ' + value.goal.trim() : 'Vul hierboven uw eigen leerdoel in om een aanpak te gebruiken.';
      const reviewNote = reviewRequired && ASSESSMENT_MODES[value.mode]
        ? `U koos ‘${ASSESSMENT_MODES[value.mode].label}’. Controleer of de ingevulde opdracht, het werk dat leerlingen laten zien, de beoordeling en de afspraken zonder AI bij deze aanpak passen. Pas de tekst waar nodig aan en bevestig uw controle onder de opdrachttekst.`
        : '';
      if (applied.textContent !== reviewNote) applied.textContent = reviewNote;
      clear.hidden = !reviewRequired && (example ? Object.entries(value).every(([key, text]) => text === example[key]) : !Object.values(value).some(Boolean));
      goal.setCustomValidity(value.goal && !value.goal.trim() ? 'Vul een leerdoel in.' : '');
      if (ownTest) task.setCustomValidity(missingTask ? 'Vul uw bestaande toetsvraag of opdracht in.' : '');
      if (!parts.length) {
        result.innerHTML = `<p class="assessment-prompt">${ownTest ? 'Vul uw toetsvraag en leerdoel in en kies de rol van AI.' : 'Vul een leerdoel in en kies de rol van AI.'} Hier verschijnt de tekst voor uw klas.</p>`;
        return;
      }
      const selected = ASSESSMENT_MODES[value.mode];
      result.innerHTML = `<dl>${parts.map(([label, text]) => `<div><dt>${label}</dt><dd>${escapeHtml(text)}</dd></div>`).join('')}</dl>
        ${reviewRequired
          ? '<button class="btn" type="button" data-assessment-review aria-describedby="assessment-apply-note">Ik heb de opdracht en beoordeling gecontroleerd</button>'
          : '<button class="btn" type="button" data-assessment-copy>Kopieer opdrachttekst</button>'}
        <p class="assessment-feedback" role="status"></p>
        <textarea class="lesson-copy" aria-label="Opdrachttekst om te kopiëren" readonly hidden></textarea>
        <aside><h3>Suggestie voor de beoordeling</h3><p>${selected.teacher}</p></aside>`;
      if (reviewRequired) {
        result.querySelector('[data-assessment-review]').onclick = () => {
          reviewRequired = false;
          saveAndPreview();
          result.querySelector('[data-assessment-copy]').focus();
        };
        return;
      }
      const copy = result.querySelector('[data-assessment-copy]');
      copy.onclick = () => copyTextWithFallback(copy, parts.map(pair => pair.join('\n')).join('\n\n'),
        result.querySelector('[role="status"]'), result.querySelector('textarea'),
        'Opdrachttekst gekopieerd.', 'De opdrachttekst is geselecteerd. Kopieer deze naar uw leeromgeving.');
    }
    function saveAndPreview() {
      const value = current();
      const hasCustomTerms = [value.evidence, value.criterion, value.alternative].some(text => text.trim());
      if (!hasCustomTerms || !value.mode) reviewRequired = false;
      else if (previousMode && previousMode !== value.mode) reviewRequired = true;
      previousMode = value.mode;
      const saved = {...value, reviewRequired};
      assessmentDrafts.set(choice, saved);
      sessionSet(assessmentStorageKey(choice), JSON.stringify(saved));
      updatePreview();
    }
    form.oninput = saveAndPreview;
    for (const button of comparison.querySelectorAll('[data-assessment-apply]')) {
      button.onclick = () => {
        if (ownTest && !task.value.trim()) { task.focus(); task.reportValidity(); return; }
        if (!goal.value.trim()) { goal.focus(); goal.reportValidity(); return; }
        mode.value = button.dataset.assessmentApply;
        saveAndPreview();
        comparison.open = false;
        if (!reviewRequired) applied.textContent = 'Gekozen aanpak: ' + ASSESSMENT_MODES[mode.value].label + '.';
        main.querySelector('#assessment-preview-title').focus();
      };
    }
    form.onsubmit = event => { event.preventDefault(); main.querySelector('#assessment-preview-title').focus(); };
    start.onchange = () => {
      assessmentChoice = Object.hasOwn(ASSESSMENT_EXAMPLES, start.value) ? start.value : '';
      sessionSet('atlas.toetsafspraak.start', assessmentChoice);
      if (ownTest || explicitExample || comparing) {
        params.set('start', assessmentChoice || 'eigen');
        history.replaceState(history.state, '', '#toetsafspraak?' + params);
      }
      renderAssessment();
      main.querySelector('#assessment-start').focus();
    };
    if (example) main.querySelector('[data-assessment-jump]').onclick = () => main.querySelector('#assessment-preview-title').focus();
    clear.onclick = () => {
      goal.value = example?.goal || ''; evidence.value = example?.evidence || ''; criterion.value = example?.criterion || '';
      task.value = example?.task || ''; alternative.value = example?.alternative || '';
      for (const radio of form.querySelectorAll('[name="mode"]')) radio.checked = radio.value === example?.mode;
      reviewRequired = false;
      previousMode = mode.value;
      saveAndPreview();
      (ownTest ? task : goal).focus();
    };
    updatePreview();
  }

  const TEAM_TRIALS = {
    feedback: {
      title: 'Feedback op schrijfwerk',
      goal: 'Kunnen leerlingen of studenten na de feedback zelf een tekst verbeteren en hun keuze uitleggen?',
      activity: 'Schrijf één korte voorbeeldtekst zonder persoonsgegevens. Geef zelf één tip en laat AI voor hetzelfde criterium ook een tip maken. Controleer de AI-tip. Vertel de klas hoe de twee tips tot stand kwamen.',
      comparison: 'Verdeel de tips willekeurig over de klas. Iedereen verbetert dezelfde tekst met één tip. Noteer per groep hoeveel deelnemers hun verbetering kunnen uitleggen, bijvoorbeeld 8 van de 12. Bespreek daarna beide tips.',
      voice: 'Wat heb je met jouw tip veranderd? Welke woorden hielpen je en waar had je nog uitleg nodig?',
      rule: 'We proberen de AI-tip nog een les als leerlingen of studenten hun verbetering daarmee minstens zo vaak kunnen uitleggen als met onze eigen tip. Bij een inhoudelijke fout houden we de tip tegen en bespreken we wat er misging.'
    },
    lesvoorbereiding: {
      title: 'Oefenmateriaal voorbereiden',
      goal: 'Kunnen we voorbereidingstijd winnen terwijl de klas even goed zelfstandig oefent?',
      activity: 'Maak één oefenopgave zoals u gewend bent. Laat AI een tweede opgave voor hetzelfde leerdoel voorstellen. Houd per opgave de tijd bij, inclusief nakijken, verbeteren en toegankelijk maken. Controleer ook het antwoord.',
      comparison: 'Laat de klas beide opgaven maken en wissel de volgorde af. Turf bij elke opgave wie zelfstandig de beoogde denkstap laat zien. Leg deze uitkomst naast de totale voorbereidingstijd.',
      voice: 'Bij welke opgave wist je wat je zelf moest uitzoeken? Waar zat je vast door de formulering?',
      rule: 'We gaan nog een les door als de totale voorbereiding korter is én minstens evenveel deelnemers de denkstap zelfstandig laten zien. Bij een onjuist antwoord of een onduidelijke opdracht passen we het materiaal eerst aan.'
    }
  };
  const TRIAL_DECISIONS = ['Opnieuw proberen', 'Aanpassen en opnieuw proberen', 'Stoppen'];
  const trialDrafts = new Map();
  const teamTrialQuery = query => ['teamproef', 'teamproef met ai', 'proefkaart', 'proefkaart voor het team'].includes(normalize(query));

  function teamTrialEntry() {
    return `<section class="assessment-entry" aria-labelledby="trial-entry-heading"><div>
      <h2 id="trial-entry-heading" tabindex="-1">Is dit AI-gebruik de moeite waard in onze les?</h2>
      <p>Probeer één aanpak uit. Spreek met uw team af wat u wilt zien in het werk en horen van de klas.</p></div>
      <a class="btn" href="#teamproef">Open de teamproef</a></section>`;
  }

  function readTrialDraft(raw) {
    try {
      const value = JSON.parse(raw);
      if (typeof value?.rule !== 'string') return null;
      const clean = {};
      for (const key of ['group', 'owner', 'date', 'rule', 'observation', 'decision']) {
        clean[key] = typeof value[key] === 'string' ? value[key].slice(0, 800) : '';
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(clean.date)) clean.date = '';
      if (!TRIAL_DECISIONS.includes(clean.decision)) clean.decision = '';
      return clean;
    } catch { return null; }
  }

  function savedTrial(id) {
    try { return readTrialDraft(localStorage.getItem(`atlas.teamproef.${id}`)); }
    catch { return null; }
  }

  function trialFields(id, draft) {
    const scenario = TEAM_TRIALS[id];
    return [
      ['Vraag voor deze les', scenario.goal], ['Aanpak', scenario.activity],
      ['Wat vergelijken we?', scenario.comparison], ['Vraag aan de klas', scenario.voice],
      ['Les of groep', draft.group], ['Wie koppelt terug?', draft.owner],
      ['Datum van het teamoverleg', draft.date ? dateLabel(draft.date) : ''],
      ['Wanneer gaan we door, passen we iets aan of stoppen we?', draft.rule],
      ['Wat zagen we in het werk en wat zei de klas?', draft.observation], ['Besluit', draft.decision]
    ];
  }

  function renderTeamTrial() {
    const requested = new URLSearchParams(location.hash.split('?')[1]).get('casus');
    const id = Object.hasOwn(TEAM_TRIALS, requested) ? requested :
      (!savedTrial('feedback') && savedTrial('lesvoorbereiding') ? 'lesvoorbereiding' : 'feedback');
    const scenario = TEAM_TRIALS[id];
    const storageKey = `atlas.teamproef.${id}`;
    const saved = savedTrial(id);
    const draft = trialDrafts.get(id) || readTrialDraft(sessionGet(storageKey)) || saved ||
      {group: '', owner: '', date: '', rule: scenario.rule, observation: '', decision: ''};
    const href = key => `#teamproef?casus=${key}`;
    const back = criteriaHref({...AGREEMENT_CRITERIA, sector: state.sector, vak: state.vak, audience: state.audience, language: state.language});
    const sources = [
      ['schoolafspraken-over-het-gebruik-van-generatieve-ai', 'Kennisnet over AI-afspraken op school'],
      ['ai-go-in-actie', 'Npuls over klein beginnen en bijstellen in het mbo, hbo en wo']
    ].flatMap(([recordId, label]) => {
      const record = publicRecordsById.get(recordId);
      const link = record && effectiveStatus(record) === 'available' && primarySource(record);
      return link ? [`<li><a href="${escapeHtml(link.url)}"${sourceUsage(record)} target="_blank" rel="noopener noreferrer">${label} ↗</a></li>`] : [];
    });
    main.innerHTML = `<article class="trial-page">
      <div class="trial-screen"><a href="${escapeHtml(back)}">← Naar AI-afspraken</a>
        <header><h1>Teamproef met AI</h1><p>Probeer één verandering uit in één les. Spreek eerst af wat die moet opleveren. Neem het werk en de reacties van de klas mee naar het volgende overleg.</p></header>
        <nav class="trial-choices" aria-label="Kies een praktijksituatie">${Object.entries(TEAM_TRIALS).map(([key, item]) =>
          `<a href="${href(key)}"${key === id ? ' aria-current="page"' : ''}>${item.title}<small data-trial-badge="${key}"${savedTrial(key) ? '' : ' hidden'}>Bewaard</small></a>`).join('')}</nav>
        <button type="button" class="trial-jump">Naar onze proefkaart ↓</button>
        <div class="trial-layout"><section class="trial-guide" aria-labelledby="trial-goal"><h2 id="trial-goal">${scenario.goal}</h2>
          <dl><div><dt>Aanpak</dt><dd>${scenario.activity}</dd></div><div><dt>Wat vergelijken we?</dt><dd>${scenario.comparison}</dd></div>
          <div class="trial-voice"><dt>Vraag aan de klas</dt><dd>${scenario.voice}</dd></div></dl>
          <p class="trial-note">Gebruik een hulpmiddel dat uw instelling toestaat. De klas werkt zonder AI-account. Eén les helpt u kiezen wat u hierna probeert.</p>
        </section>
        <section class="trial-form" aria-labelledby="trial-form-title"><h2 id="trial-form-title" tabindex="-1">Onze proefkaart</h2>
          <p>Vul dit samen in. Noteer alleen informatie over de groep.</p>
          <form autocomplete="off">
            <label for="trial-group">In welke les of groep?</label><input id="trial-group" name="group" maxlength="140" placeholder="Bijv. Nederlands, klas 2" value="${escapeHtml(draft.group)}">
            <div class="trial-pair"><div><label for="trial-owner">Wie koppelt terug?</label><input id="trial-owner" name="owner" maxlength="140" placeholder="Bijv. de vakdocent" value="${escapeHtml(draft.owner)}"></div>
              <div><label for="trial-date">Datum van het teamoverleg</label><input type="date" id="trial-date" name="date" value="${escapeHtml(draft.date)}"></div></div>
            <label for="trial-rule">Wanneer gaan we door, passen we iets aan of stoppen we?</label>
            <textarea id="trial-rule" name="rule" rows="4" maxlength="800" aria-describedby="trial-rule-note">${escapeHtml(draft.rule)}</textarea>
            <small id="trial-rule-note">Pas deze voorbeeldafspraak aan vóór de les.</small>
            <details class="trial-review"${draft.observation || draft.decision ? ' open' : ''}><summary>Na de les · Vul de terugblik in</summary>
              <label for="trial-observation">Wat zagen we in het werk en wat zei de klas?</label>
              <textarea id="trial-observation" name="observation" rows="3" maxlength="800" placeholder="Wat lukte, wie had extra hulp nodig en wat doen we de volgende keer?">${escapeHtml(draft.observation)}</textarea>
              <label for="trial-decision">Besluit van het team</label>
              <select id="trial-decision" name="decision"><option value="">Nog te bespreken</option>${TRIAL_DECISIONS.map(choice => `<option${choice === draft.decision ? ' selected' : ''}>${choice}</option>`).join('')}</select>
            </details></form>
          <div class="trial-actions"><button type="button" class="btn" data-trial-copy>Kopieer proefkaart</button>
            <button type="button" class="btn secondary" data-trial-print>Druk proefkaart af</button></div>
          <textarea class="lesson-copy" aria-label="Proefkaart om te kopiëren" readonly hidden></textarea>
          <div class="trial-storage"><button type="button" data-trial-save>Bewaar op dit apparaat</button>
            <button type="button" data-trial-remove${saved ? '' : ' hidden'}>Verwijder bewaarde versie</button></div>
          <p class="trial-note">Uw invulling blijft in dit tabblad. Kies ‘Bewaar op dit apparaat’ om de kaart in deze browser later terug te vinden.</p>
          <p class="trial-feedback" role="status"></p>
        </section></div>
        <details class="assessment-sources"><summary>Herkomst van de proefkaarten</summary>
          <p>De voorbeelden en beslisregels zijn geschreven door de AI &amp; Onderwijs Atlas Nederland. Ze helpen een team een eigen keuze te maken.</p>
          ${sources.length ? `<ul>${sources.join('')}</ul>` : ''}</details>
      </div><section class="trial-print" aria-label="Afdrukbare proefkaart"></section></article>`;
    const form = main.querySelector('.trial-form form');
    const copy = main.querySelector('[data-trial-copy]');
    const remove = main.querySelector('[data-trial-remove]');
    const feedback = main.querySelector('.trial-feedback');
    const manual = main.querySelector('.lesson-copy');
    const badge = main.querySelector(`[data-trial-badge="${id}"]`);
    function current() {
      return Object.fromEntries([...form.elements].filter(field => field.name).map(field => [field.name, field.value]));
    }
    function keepInTab() {
      const value = current();
      trialDrafts.set(id, value);
      sessionSet(storageKey, JSON.stringify(value));
    }
    function refreshCard() {
      const value = current();
      main.querySelector('.trial-print').innerHTML = `<h1>Teamproef met AI</h1><h2>${scenario.title}</h2>
        <dl>${trialFields(id, value).map(([label, answer]) => `<div><dt>${escapeHtml(label)}</dt><dd${answer.trim() ? '' : ' class="trial-write"'}>${escapeHtml(answer.trim())}</dd></div>`).join('')}</dl>
        <p>AI &amp; Onderwijs Atlas Nederland · <a href="${PUBLIC_ATLAS}${href(id)}">Open deze proefkaart in de Atlas</a></p>`;
    }
    form.onsubmit = event => { event.preventDefault(); };
    main.querySelector('.trial-jump').onclick = () => main.querySelector('#trial-form-title').focus();
    form.oninput = () => {
      keepInTab();
      const notice = remove.hidden ? '' : 'Uw wijzigingen blijven in dit tabblad tot u de kaart opnieuw bewaart.';
      if (feedback.textContent !== notice) feedback.textContent = notice;
      manual.hidden = true;
      refreshCard();
    };
    copy.onclick = () => {
      const text = ['Teamproef met AI · ' + scenario.title, ...trialFields(id, current()).map(([label, answer]) => `${label}\n${answer.trim() || 'Nog in te vullen'}`),
        `AI & Onderwijs Atlas Nederland\n${PUBLIC_ATLAS}${href(id)}`].join('\n\n');
      return copyTextWithFallback(copy, text, feedback, manual, 'Proefkaart gekopieerd.', 'De proefkaart is geselecteerd. Kopieer de tekst voor uw team.');
    };
    main.querySelector('[data-trial-print]').onclick = () => { refreshCard(); window.print(); };
    main.querySelector('[data-trial-save]').onclick = () => {
      try {
        localStorage.setItem(storageKey, JSON.stringify(current()));
        remove.hidden = false;
        badge.hidden = false;
        feedback.textContent = 'Proefkaart bewaard. Open deze situatie in dezelfde browser voor uw volgende overleg.';
      } catch { feedback.textContent = 'Bewaren op dit apparaat lukt niet. Kopieer de kaart of druk deze af.'; }
    };
    remove.onclick = () => {
      try {
        localStorage.removeItem(storageKey);
        keepInTab();
        remove.hidden = true;
        badge.hidden = true;
        feedback.textContent = 'De bewaarde versie is verwijderd. Uw huidige invulling blijft in dit tabblad.';
        main.querySelector('[data-trial-save]').focus();
      } catch { feedback.textContent = 'De bewaarde versie kon niet worden verwijderd.'; }
    };
    refreshCard();
  }

  function hasAvailableLesson(record) {
    const lesson = record?.lessonStart;
    return lesson && effectiveStatus(record) === 'available' &&
      officialSources(record).some(item => item.url === lesson.sourceUrl);
  }

  function lessonForSectors(record, selected) {
    return hasAvailableLesson(record) && (!selected.length || record.lessonStart.sectors.some(sector => selected.includes(sector)));
  }

  function learnerSheetHref(record) {
    return '#leerlingblad?' + new URLSearchParams({item: record.id});
  }

  function lessonStartBody(record) {
    const lesson = record.lessonStart;
    return `<div class="lesson-body" data-lesson-id="${escapeHtml(record.id)}">
      <dl class="lesson-plan">
        ${lesson.learningGoal ? `<div><dt>Leerdoel</dt><dd>${escapeHtml(lesson.learningGoal)}</dd></div>` : ''}
        ${lesson.activityType ? `<div><dt>Activiteit</dt><dd>${escapeHtml(lesson.activityType)}</dd></div>` : ''}
        ${lesson.sourceMinutes ? `<div><dt>Duur van de bronles</dt><dd>${escapeHtml(lesson.sourceMinutes)} minuten volgens de aanbieder</dd></div>` : ''}
        <div><dt>Voorbereiding</dt><dd>${escapeHtml(lesson.preparation)}</dd></div>
        <div class="lesson-assignment"><dt>Opdracht voor de klas</dt><dd>${escapeHtml(lesson.task)}</dd></div>
        <div><dt>Nabespreking</dt><dd>${escapeHtml(lesson.reflection)}</dd></div>
      </dl>
      <div class="lesson-actions">
        <button type="button" class="btn" data-copy-lesson>Kopieer klasopdracht</button>
        <a class="btn secondary" href="${escapeHtml(learnerSheetHref(record))}">Open leerlingblad</a>
        <a class="lesson-material" href="${escapeHtml(lesson.sourceUrl)}"${sourceUsage(record)} target="_blank" rel="noopener noreferrer">Open lesmateriaal ↗</a>
      </div>
      <p class="lesson-credit">Lesstart van de Atlas bij materiaal van ${escapeHtml(record.providerName)}.</p>
      <p class="lesson-feedback" role="status"></p>
      <textarea class="lesson-copy" aria-label="Klasopdracht om te kopiëren" readonly hidden></textarea>
    </div>`;
  }

  function lessonStartSection() {
    const selected = values('sector');
    const choices = resultRecords.filter(record => lessonForSectors(record, selected))
      .sort((a, b) => SECTORS.indexOf(a.lessonStart.sectors[0]) - SECTORS.indexOf(b.lessonStart.sectors[0]));
    const panels = choices.map(record => `<details class="lesson-choice" name="atlas-lesson-starts"${choices.length === 1 ? ' open' : ''}>
        <summary><span class="lesson-level">${escapeHtml(record.lessonStart.level)}</span><strong>${escapeHtml(record.lessonStart.question)}</strong></summary>
        ${lessonStartBody(record)}
      </details>`).join('');
    return panels ? `<section class="lesson-starts" aria-labelledby="lesson-heading">
      <h2 id="lesson-heading" tabindex="-1">Lesstarts voor de klas</h2>${panels}</section>` : '';
  }

  async function copyTextWithFallback(button, text, feedback, field, successMessage, manualMessage) {
    try {
      await navigator.clipboard.writeText(text);
      if (!button.isConnected) return;
      field.hidden = true;
      feedback.textContent = successMessage;
    } catch {
      if (!button.isConnected) return;
      field.value = text;
      field.hidden = false;
      field.focus();
      field.select();
      feedback.textContent = manualMessage;
    }
  }

  function bindLessonCopy(container) {
    container.querySelectorAll('[data-copy-lesson]').forEach(button => {
      button.onclick = async () => {
        const panel = button.closest('[data-lesson-id]');
        const record = publicRecordsById.get(panel.dataset.lessonId);
        const lesson = record.lessonStart;
        const text = [lesson.question, lesson.learningGoal && 'Leerdoel: ' + lesson.learningGoal, lesson.task, lesson.reflection,
          `Lesstart van de AI & Onderwijs Atlas Nederland: ${PUBLIC_ATLAS}#item/${encodeURIComponent(record.id)}`,
          `Lesmateriaal van ${record.providerName}: ${lesson.sourceUrl}`].filter(Boolean).join('\n\n');
        await copyTextWithFallback(button, text, panel.querySelector('.lesson-feedback'), panel.querySelector('.lesson-copy'),
          'Klasopdracht en bronlinks gekopieerd.', 'De opdracht is geselecteerd. Kopieer de tekst om deze te delen.');
      };
    });
  }

  function isFundingSelection() {
    const types = values('type');
    return types.length > 0 && types.every(type => FUNDING_TYPES.includes(type));
  }
  function focusAfterNavigation(link, selector) {
    if (!link) return;
    link.onclick = event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      addEventListener('hashchange', () => {
        const target = document.querySelector(selector);
        if (target) restoreCardFocus(target, scrollY);
      }, {once: true});
    };
  }
  function researchQuery(query) {
    return ['phd', 'promoveren', 'promovendus', 'promovenda', 'promovendi', 'promotieonderzoek',
      'promotieplek', 'promotieplekken', 'promotieplaats', 'promotieplaatsen', 'open promotieplaatsen', 'duaal promoveren',
      'phd vacature', 'phd vacatures'].includes(normalize(query));
  }
  function papersQuery(query) {
    return /^(?:(?:recente |nieuwe )?(?:papers?|wetenschappelijk artikel|wetenschappelijke artikelen)(?: over ai (?:en|in het) onderwijs)?|artikelen over ai (?:en|in het) onderwijs)$/.test(normalize(query));
  }
  function researchPage() {
    const backHref = location.hash.replace(/^#onderzoek/, '#zoeken');
    const params = new URLSearchParams(backHref.split('?')[1]);
    const fromFunding = filterValues('type', params.get('type')).some(type => FUNDING_TYPES.includes(type));
    const fundingHref = criteriaHref({sector:params.get('sector'), vak:params.get('vak'), ...FUNDING_CRITERIA, status:STATUS_LABELS.open_call});
    function resource(id, label, description, showStatus = false) {
      const record = publicRecordsById.get(id);
      if (!record) return '';
      const status = showStatus ? ` · ${escapeHtml(displayStatus(record))}` : '';
      return `<li><a href="#item/${encodeURIComponent(id)}">${escapeHtml(label)}</a>${status}<p>${escapeHtml(description)}</p></li>`;
    }
    const methods = [
      resource('eur-generative-ai-in-research-emodule', 'E-module Generative AI in Research', 'Oefen met verantwoord AI-gebruik bij literatuur zoeken en schrijven in deze Engelstalige zelfstudiemodule van de Erasmus Universiteit Rotterdam.'),
      resource('oecd-talis-2024-database-ai-onderwijs', 'Onderzoeksdata van TALIS 2024', 'Welke docenten geven aan dat zij AI gebruiken om lessen of activiteiten voor te bereiden? Dit is zelfrapportage. De vragenlijst is openbaar. Voor microdata vraagt de OESO om een formulier en akkoord met de gebruiksvoorwaarden.')
    ].join('');
    const practice = [
      resource('npuls-aido-praktijkgericht-ai-en-dataonderzoek-2026', 'Npuls AIDO voor mbo, hbo en wo', 'Verken met uw instelling een onderzoeksvraag over AI of data in uw eigen onderwijspraktijk.', true),
      resource('professional-doctorate-technologie-digitalisering-2026', 'Professional Doctorate in het hbo', 'Bij deze praktijkgerichte pilot vraagt een bekostigde hogeschool financiering aan voor een kandidaat. Bekijk de voorwaarden voor het voorstel en de vereiste praktijkervaring.', true)
    ].join('');
    main.innerHTML = `<article class="personal-page research-page"><nav class="practice-back"><a href="${escapeHtml(backHref)}">← ${fromFunding ? 'Terug naar subsidies en calls' : 'Terug naar praktijktaken'}</a></nav>
      <header class="page-intro"><h1 id="research-heading" tabindex="-1">Onderzoek doen of promoveren</h1></header>
      <section><h2>Ik zoek een promotieplaats</h2>
        <p><a class="btn" href="#promotieplaatsen">Bekijk open promotieplaatsen</a></p>
        <p>Filter op land en onderwerp. U solliciteert bij het project of de werkgever die de PhD-vacature publiceert. Bij MSCA Doctoral Networks vraagt het consortium de financiering aan.</p>
        <ul><li><a href="https://www.academictransfer.com/nl/functietype/phd/" target="_blank" rel="noopener noreferrer">PhD-vacatures in Nederland op AcademicTransfer ↗</a></li>
          <li><a href="https://euraxess.ec.europa.eu/jobs/search" target="_blank" rel="noopener noreferrer">Onderzoeksvacatures in Europa op EURAXESS ↗</a><p>Kies bij ‘Academic Level’ voor ‘PhD Positions’. Voor Nederland kiest u bij ‘Country’ voor ‘Netherlands’.</p></li>
          ${resource('tuebingen-ai-center-innovation-phd', 'Innovation PhD van het Tübingen AI Center', 'In deze Duitse promotiepilot combineren kandidaten met een STEM-kwalificatie op masterniveau AI-onderzoek met het ontwikkelen van een start-up.', true)}</ul></section>
      <section><h2>Ik doe al onderzoek</h2><p><a href="#papers">Recente papers over AI en onderwijs</a></p>${methods ? `<ul>${methods}</ul>` : '<p>Leg uw onderzoeksvraag, databron en keuzes rond AI-gebruik vast in uw onderzoeksplan.</p>'}</section>
      <section><h2>Met mijn onderwijsinstelling praktijkonderzoek doen</h2>
        <p>Bespreek een vraag uit uw onderwijspraktijk met de onderzoekscoördinator van uw instelling. Bekijk per regeling wie kan indienen.</p>
        <ul><li><a href="https://www.kennisrotonde.nl/vraag-en-antwoord" target="_blank" rel="noopener noreferrer">Zoek een antwoord op uw onderwijsvraag bij de Kennisrotonde ↗</a></li>${practice}</ul>
        <p><a data-open-funding href="${escapeHtml(fundingHref)}">Bekijk open subsidies en calls</a></p></section></article>`;
    main.querySelectorAll('a[href^="#item/"]').forEach(link => link.onclick = () => sessionSet('atlas.lastSearch', location.hash));
    focusAfterNavigation(main.querySelector('.practice-back a'), fromFunding ? '#funding-heading' : '#practice-title, .result-head h2');
    focusAfterNavigation(main.querySelector('[data-open-funding]'), '#funding-heading');
  }
  function fundingNavigation(context) {
    const fromGuide = fromPracticeGuide();
    const statusLink = status => stateHref({ status, ...(fromGuide ? {van:'praktijkgids'} : {}) });
    const pool = recordsForCriteria({ ...state, status: '' });
    const counts = new Map();
    for (const record of pool) {
      const status = statusLabel(record);
      counts.set(status, (counts.get(status) || 0) + 1);
    }
    const closed = [STATUS_LABELS.closed_call, STATUS_LABELS.archived];
    const other = [...counts.keys()].filter(status => !CURRENT_FUNDING_STATUSES.includes(status) && !closed.includes(status));
    const categories = [
      ['Open en aangekondigd', CURRENT_FUNDING_STATUSES], ['Open', [STATUS_LABELS.open_call]],
      ['Aangekondigd', ANNOUNCED_FUNDING_STATUSES], ['Regelingen en overige oproepen', other], ['Gesloten', closed]
    ];
    const current = values('status');
    const links = categories.map(([label, statuses]) => {
      const count = statuses.reduce((sum, status) => sum + (counts.get(status) || 0), 0);
      const selected = current.length > 0 && current.every(status => statuses.includes(status)) &&
        (statuses !== CURRENT_FUNDING_STATUSES || current.length === statuses.length);
      const content = `${label} (${count})`;
      if (!count && !selected) return `<span>${content}</span>`;
      return `<a href="${escapeHtml(statusLink(statuses.join(',')))}"${selected ? ' aria-current="page"' : ''}>${content}</a>`;
    });
    links.push(`<a href="${escapeHtml(statusLink(''))}"${!current.length ? ' aria-current="page"' : ''}>Alle (${pool.length})</a>`);
    return `<nav class="practice-back" aria-label="Praktijkvragen">${fromGuide ? guideBack : `<a href="${escapeHtml(criteriaHref(context))}">← Andere taak</a>`}</nav>
      <section class="funding-nav"><h2 id="funding-heading" tabindex="-1">Subsidies en calls</h2>
      <p>Controleer bij de aanbieder of u kunt aanvragen en of er een eerdere indienronde is.</p>
      <nav aria-label="Aanvraagstatus">${links.join('')}</nav><p><a href="${escapeHtml(stateHref().replace('#zoeken', '#onderzoek'))}">Ik zoek een promotieplaats</a></p></section>`;
  }
  function lessonDirectoryLink() {
    const params = new URLSearchParams();
    for (const key of ['sector', 'vak', 'language', 'cost']) {
      if (values(key).length) params.set(key, values(key).join(','));
    }
    const labels = [values('sector'), values('vak'), values('language').map(languageLabel), values('cost')].filter(items => items.length);
    const label = labels.length ? 'Open de lesgids voor ' + labels.map(items => items.join(' of ')).join(' · ') : 'Open de lesgids';
    return `<a href="lesmateriaal/${params.size ? '#selectie?' + escapeHtml(params.toString()) : ''}">${escapeHtml(label)}</a>`;
  }
  // The guide knows the time for each lesson, including individual sessions
  // in a series. Never move a search there if it would drop an active filter.
  function lessonDestination(raw, base) {
    const request = window.AtlasSearch.lessonRequest(raw, subjectNames);
    if (!request || window.AtlasSearch.isTrainingRequest(raw) ||
        /\b(?:tools?|apps?|cursus(?:sen)?|subsidies?|boeken?|boek|handboek|scholing|studiedag)\b/i.test(raw)) return;
    if (activeFilters(base).some(([key, selected]) => key === 'type'
      ? selected.some(type => type !== 'materials') : !['sector', 'vak', 'language', 'cost'].includes(key))) return;
    const {sector, subject, minutes, topic, needs} = request;
    if (!minutes && !request.lessonHour && !needs.length && assessmentAction(normalize(raw))) return;
    const lessonIntent = subject || base.vak || sector || base.sector || (minutes && needs.length) ||
      (!topic && (needs.includes('account') || needs.includes('learnerAccount'))) ||
      window.AtlasSearch.classroomQuestion(normalize(raw)) ||
      /\b(?:les|lesmateriaal)\b/i.test(raw);
    if (!lessonIntent) return;
    const params = new URLSearchParams();
    for (const [key, inferred] of [['sector', sector], ['vak', subject], ['language', request.language], ['cost', request.cost]]) {
      const current = filterValues(key, base[key]);
      if (inferred && current.length && !current.includes(inferred)) return;
      if (inferred || current.length) params.set(key, inferred || current.join(','));
    }
    const q = window.AtlasSearch.lessonTerms(request);
    if (q.length > window.AtlasSearch.lessonFieldLimit('q')) return;
    if (q) params.set('q', q);
    if (minutes) params.set('minuten', minutes);
    return {href:'lesmateriaal/#selectie?' + params, minutes};
  }
  function timedLessonShortcut() {
    const link = lessonDestination(state.q, state);
    if (!link) return '';
    const label = link.minutes ? ' (max. ' + link.minutes + ' min)' : '';
    return `<a class="btn timed-lesson" href="${escapeHtml(link.href)}">Zoek in de lesgids${label}</a>`;
  }
  function practiceNavigation() {
    const context = { sector: state.sector, vak: state.vak, audience: state.audience, language: state.language };
    if (state.sort !== 'relevant' && new URLSearchParams(location.hash.split('?')[1]).has('sort')) context.sort = state.sort;
    if (isFundingSelection()) return fundingNavigation(context);
    if (state.q || FILTER_KEYS.some(key => !['sector', 'vak', 'audience', 'language'].includes(key) && values(key).length)) {
      const task = PRACTICE_ROUTES.find(route => (!state.q || route.criteria.q || isLessonSelection(state)) && Object.entries(route.criteria).every(([key, value]) => state[key] === value));
      let work = '';
      if (isLessonSelection(state)) {
        const materials = stateHref({ q: '', type: 'materials', language: 'nl', cost: 'Gratis' });
        const count = resultRecords.length;
        const jump = count ? `<button class="btn secondary" type="button" data-jump-results>${count === 1 ? 'Naar het resultaat' : 'Naar de ' + count + ' resultaten'}</button> ` : '';
        work = `<p class="lesson-shortcut">${jump}<a class="btn secondary" href="${escapeHtml(materials)}">Gratis Nederlandstalig lesmateriaal</a> ${lessonDirectoryLink()}</p>` + lessonStartSection();
      }
      else if (researchQuery(state.q)) {
        work = `<p><a class="btn" href="#promotieplaatsen">Open promotieplaatsen</a> <a class="btn secondary" href="${escapeHtml(stateHref().replace('#zoeken', '#onderzoek'))}">Onderzoek doen of promoveren</a></p>`;
      }
      else if (papersQuery(state.q)) work = '<p><a class="btn secondary" href="#papers">Papers over AI en onderwijs</a></p>';
      else if (normalize(state.q) === 'afspraken') {
        if (task?.criteria === AGREEMENT_CRITERIA && taskGuideMatches(TASK_GUIDES.pilotDecision, state)) {
          const sheet = stateHref({q:'', type:'', van:'afspraken'}).replace('#zoeken', '#pilotbesluit');
          work = `<p><a data-agreement-decision href="${escapeHtml(sheet)}">Open het besluitblad voor een AI-proef</a></p>`;
        }
        work += teamTrialEntry() + assessmentEntry();
      }
      else if (teamTrialQuery(state.q)) work = teamTrialEntry();
      else {
        const tool = assessmentToolLink(state.q);
        if (/\bnakijken\b/.test(normalize(state.q)) ||
            (normalize(state.q) === 'toetsontwerp' && taskGuideMatches(ASSESSMENT_GUIDE, state))) return '';
        if (tool || values('theme').includes(ASSESSMENT_CRITERIA.theme) ||
            ['toets', 'toetsontwerp'].includes(normalize(state.q))) work = assessmentEntry(tool);
      }
      if (task) return `<nav class="practice-back" aria-label="Praktijkvragen"><a href="${escapeHtml(criteriaHref(context))}">← Andere taak</a><strong>${escapeHtml(task.label)}</strong></nav>${work}`;
      return work;
    }
    const selected = values('sector');
    const links = PRACTICE_ROUTES.map(route => {
      const criteria = { ...context, ...route.criteria };
      const matches = recordsForCriteria(criteria);
      const content = `<strong>${escapeHtml(route.label)}</strong><span>${escapeHtml(route.detail)}</span>`;
      if (route.criteria === FUNDING_CRITERIA) {
        const open = matches.filter(record => statusLabel(record) === STATUS_LABELS.open_call).length;
        return `<a class="practice-link" href="${escapeHtml(criteriaHref(criteria))}">${content}<small>${open} open · ${matches.length - open} aangekondigd <span aria-hidden="true">→</span></small></a>`;
      }
      const count = matches.length;
      const worksheets = isLessonSelection(criteria) ? matchingWorksheetRoutes(criteria).length : 0;
      if (!count && route.criteria === AGREEMENT_CRITERIA) return `<a class="practice-link" href="${escapeHtml(criteriaHref(criteria))}">${content}<small>Teamproef <span aria-hidden="true">→</span></small></a>`;
      if (!count && !worksheets) return `<span class="practice-link unavailable">${content}<small>Geen resultaten</small></span>`;
      return `<a class="practice-link" href="${escapeHtml(criteriaHref(criteria))}">${content}<small>${matchesLabel(count, worksheets)} <span aria-hidden="true">→</span></small></a>`;
    });
    const audiences = values('audience');
    for (const entry of Object.values(TASK_GUIDES)) {
      const guide = sectorGuide(entry, state);
      if (audiences.some(role => guide.filters.audience.includes(role)) && taskGuideMatches(guide, state)) {
        links.unshift(`<a class="practice-link" data-question-route href="${guide.href}"><strong>${guide.tileLabel || guide.label}</strong><span>${guide.tileDetail || guide.meta}</span><small>${guide.action} <span aria-hidden="true">→</span></small></a>`);
      }
    }
    const researchHref = criteriaHref(context).replace('#zoeken', '#onderzoek');
    links.push(`<a class="practice-link" href="${escapeHtml(researchHref)}"><strong>Onderzoek doen of promoveren</strong><span>Promotieplaatsen, onderzoeksdata en praktijkonderzoek</span><small>Bekijk routes <span aria-hidden="true">→</span></small></a>`);
    return `<section class="practice-start" aria-labelledby="practice-title"><div class="practice-heading"><h2 id="practice-title" tabindex="-1">Waar wilt u mee aan de slag?</h2>
      <label for="practice-sector">Sector<select id="practice-sector">
        <option value="">Alle sectoren</option>${selected.length > 1 ? '<option selected disabled>Meerdere sectoren</option>' : ''}
        ${SECTORS.map(sector => `<option value="${escapeHtml(sector)}" ${selected.length === 1 && selected[0] === sector ? 'selected' : ''}>${escapeHtml(SECTOR_NAMES[sector] ? `${sector} · ${SECTOR_NAMES[sector]}` : sector)}</option>`).join('')}
      </select></label></div><div class="practice-links">${links.join('')}</div>
      <p class="home-papers"><a href="#wat-werkt">Wat werkt bij leren met AI?</a> · <a href="#papers">Recente papers over AI en onderwijs</a></p></section>`;
  }
  const SPOTLIGHT_TOPICS = [
    {
      id: 'toets', title: 'Maak uw toetsvraag AI-bestendiger',
      description: 'Neem één vraag uit uw toets. Kies wat de leerling of student zelf moet laten zien en kopieer de aangepaste opdracht met beoordelingscriteria.',
      action: 'Pas mijn toetsvraag aan', href: '#toetsafspraak?start=eigen'
    },
    {
      id: 'toolkeuze', title: 'Dicteren of een opname uitschrijven?',
      description: 'Vergelijk twee toepassingen. Bekijk welke gegevens ze verwerken en welke afspraken u vooraf met uw school moet controleren.',
      action: 'Vergelijk de toepassingen', href: '#toolkeuze'
    },
    {
      id: 'lesgids', title: 'Vind een les voor uw vak',
      description: 'Kies een vak, een leerdoel en de tijd die u hebt. Bekijk de opdracht en open het materiaal bij de maker.',
      action: 'Open de lesgids', href: 'lesmateriaal/'
    },
    {
      id: 'leerlingwerk', title: 'Mag ik leerlingwerk delen met AI?',
      description: 'Loop drie vragen langs voordat u werk van een leerling in een AI-tool invoert. Bekijk welke afspraak u op school moet nagaan.',
      action: 'Bekijk de drie vragen', href: '#regels-in-de-praktijk'
    },
    {
      id: 'subsidies', title: 'Welke subsidieronde kunt u voorbereiden?',
      description: 'Bekijk de open en aangekondigde rondes. Controleer bij de verstrekker wie kan aanvragen en welke datum voor uw team telt.',
      action: 'Bekijk subsidies en calls', href: criteriaHref(FUNDING_CRITERIA)
    },
    {
      id: 'pilot', title: 'Maak afspraken over een AI-proef',
      description: 'Leg met uw team vast wat u wilt uitproberen, wie mag besluiten en wanneer u stopt of bijstuurt. Kopieer het besluitblad voor uw overleg.',
      action: 'Vul het besluitblad in', href: '#pilotbesluit'
    }
  ];
  // The edition date is local to the Netherlands. Record the evidence for a dated choice in the maintenance log.
  const SPOTLIGHT_SELECTIONS = {'2026-12-07': 'lesgids', '2026-12-21': 'toolkeuze'};
  const SPOTLIGHT_START = Date.UTC(2026, 10, 23);
  const DAY_MS = 86_400_000;
  const FORTNIGHT_MS = 14 * DAY_MS;
  let spotlightTimer;

  function spotlightEdition(day, topics = SPOTLIGHT_TOPICS, selections = SPOTLIGHT_SELECTIONS) {
    if (!topics.length) return null;
    // Use UTC for arithmetic on calendar dates, so a clock change never shortens an edition.
    const period = Math.max(0, Math.floor((Date.parse(day) - SPOTLIGHT_START) / FORTNIGHT_MS));
    const dateAt = offset => new Date(SPOTLIGHT_START + offset).toISOString().slice(0, 10);
    const topicAt = index => topics.find(topic => topic.id === selections[dateAt(index * FORTNIGHT_MS)]) || topics[index % topics.length];
    return {current: topicAt(period), previous: period ? topicAt(period - 1) : null,
      start: dateAt(period * FORTNIGHT_MS), end: dateAt((period + 1) * FORTNIGHT_MS - DAY_MS)};
  }
  function spotlightContent({current, previous, end}) {
    const endLabel = new Intl.DateTimeFormat('nl-NL', {day:'numeric', month:'long', timeZone:'UTC'}).format(Date.parse(end));
    return `<div class="spotlight-intro"><span class="spotlight-label">Uitgelicht</span>
      <span class="spotlight-date">t/m <time datetime="${end}">${endLabel}</time></span>
      <h2 id="spotlight-heading">${escapeHtml(current.title)}</h2><p>${escapeHtml(current.description)}</p></div>
      <div class="spotlight-actions"><a class="btn" href="${escapeHtml(current.href)}">${escapeHtml(current.action)} <span aria-hidden="true">→</span></a>
      ${previous ? `<a class="spotlight-previous" href="${escapeHtml(previous.href)}">Vorige keer: ${escapeHtml(previous.title)}</a>` : ''}</div>`;
  }
  function homeSpotlightMarkup() {
    const edition = spotlightEdition(dutchCalendar.format(Date.now()));
    return edition ? `<section class="home-spotlight" data-edition="${edition.start}" aria-labelledby="spotlight-heading">${spotlightContent(edition)}</section>` : '';
  }
  function refreshHomeSpotlight() {
    window.clearTimeout?.(spotlightTimer);
    if (location.hash && location.hash.split('?')[0] !== '#home') return;
    const block = main.querySelector('.home-spotlight');
    if (!block) return;
    const now = Date.now();
    const edition = spotlightEdition(dutchCalendar.format(now));
    if (block.dataset.edition !== edition.start) {
      const focused = block.contains(document.activeElement) && document.activeElement;
      block.innerHTML = spotlightContent(edition);
      block.dataset.edition = edition.start;
      if (focused) block.querySelector(focused.classList.contains('spotlight-previous') ? '.spotlight-previous' : '.btn')?.focus({preventScroll:true});
    }
    // At 00:00 UTC Amsterdam is already one or two hours into the new day.
    const nextDay = Date.parse(edition.end) + DAY_MS;
    const localHour = new Intl.DateTimeFormat('nl-NL', {hour: '2-digit', hourCycle: 'h23', timeZone: 'Europe/Amsterdam'}).format(nextDay);
    const wait = nextDay - Number(localHour) * 3_600_000 - now;
    spotlightTimer = window.setTimeout?.(refreshHomeSpotlight, Math.max(1, Math.min(wait, FORTNIGHT_MS)));
  }
  function emptyQueryActions() {
    if (!state.q?.trim()) return '';
    const withoutQuery = {...state, q: ''};
    const count = activeFilters(state).length ? recordsForCriteria(withoutQuery).length : 0;
    const sheets = matchingWorksheetRoutes(withoutQuery).length;
    return `<p><button class="btn secondary" type="button" data-edit-query>Zoekterm aanpassen</button>
      ${count || sheets ? `<button class="btn secondary" type="button" data-clear-query>Toon ${matchesLabel(count, sheets)} zonder zoekterm</button>` : ''}</p>`;
  }
  function emptyResultsMarkup(routes, worksheetCount) {
    const actions = emptyQueryActions();
    if (isFundingSelection()) {
      return `<div class="empty"><h2>${state.status === STATUS_LABELS.open_call ? 'Geen open oproepen bij deze selectie' : 'Geen subsidies of calls bij deze selectie'}</h2>
        <p>Kijk bij een andere aanvraagstatus of verruim uw filters.</p>${actions}
        ${state.status ? `<a href="${escapeHtml(stateHref({ status: '' }))}">Bekijk alle aanvraagstatussen binnen deze selectie</a>` : `<a href="${escapeHtml(criteriaHref({ sector: state.sector }))}">Bekijk ander aanbod${state.sector ? ' in deze sectorselectie' : ''}</a>`}</div>`;
    }
    const alternative = routes.length ? null : alternativeSuggestion();
    const relaxations = relaxationSuggestions(worksheetCount);
    const notice = worksheetCount ? '<p>Geen andere treffers in de catalogus.</p>' :
      `<span class="eyebrow">Geen exacte match</span><h2>We helpen u verder</h2>${alternative ?
        `<a class="alternative" href="${escapeHtml(stateHref({ q: alternative.candidate }))}">${alternative.related ? 'Verwant onderwerp' : alternative.broader ? 'Zoek alleen op' : 'Bedoelde u'} <strong>${escapeHtml(alternative.candidate)}</strong>${alternative.broader || alternative.related ? '' : '?'} <span>${alternative.count} ${alternative.count === 1 ? 'resultaat' : 'resultaten'}</span></a>` :
        `<p>${state.q ? 'Uw zoekopdracht levert binnen deze selectie geen resultaten op.' : 'Er is geen aanbod met deze combinatie van filters.'}</p>`}`;
    return `<div class="empty">${notice}
      ${actions}
      ${relaxations.length ? `<div class="relaxations"><h3>Meer resultaat door één keuze los te laten</h3>${relaxations.map(item => `<a href="${escapeHtml(stateHref({ [item.key]: '' }))}">Zonder ${escapeHtml(item.label)} <strong>${matchesLabel(item.offers, item.sheets, item.guideLabel)}</strong></a>`).join('')}</div>` : ''}
      <button class="clear-link" type="button">Begin opnieuw</button><p><a href="#bijdragen">Ontbreekt er aanbod? Laat het weten.</a></p></div>`;
  }
  function pickedActionLinks(scope) {
    return `<a class="btn" data-${scope}-compare href="${escapeHtml(selectedHref('vergelijken'))}" ${sheetPicks.size >= 2 ? '' : 'hidden'}>Vergelijk mijn keuzes (${sheetPicks.size})</a>
      <a class="btn secondary" data-${scope}-sheet href="${escapeHtml(selectedHref('overlegblad'))}" ${sheetPicks.size ? '' : 'hidden'}>Open mijn overlegblad (${sheetPicks.size})</a>
      <span ${sheetPicks.size === 1 ? '' : 'hidden'}>Kies nog een vermelding om te vergelijken.</span>`;
  }
  function matchesLabel(offers, sheets, guideLabel = '') {
    const labels = [];
    if (offers || (!sheets && !guideLabel)) labels.push(offers + (offers === 1 ? ' resultaat' : ' resultaten'));
    if (sheets) labels.push(sheets + (sheets === 1 ? ' werkblad' : ' werkbladen'));
    if (guideLabel) labels.push(guideLabel);
    return labels.join(' en ');
  }
  function withPaperCount(count, previous = '') {
    return (previous ? previous + ' en ' : '') + count + (count === 1 ? ' paper' : ' papers');
  }
  function paperResultsMarkup(papers) {
    if (!papers.length) return '';
    return `<section class="selection-guidance teacher-routes" aria-label="Papers"><h2>Papers</h2><ul>${papers.map(paper =>
      `<li><a href="${escapeHtml(paperUrl(paper.url))}"${paperUsage(paper.url)} target="_blank" rel="noopener noreferrer">${escapeHtml(paper.title)} ↗</a><span>${escapeHtml(paper.source)} · ${paperDate(paper.published)}</span></li>`).join('')}</ul></section>`;
  }
  function resultsMarkup() {
    resultRecords = sortRecords(recordsForCriteria(state));
    const chips = [
      ...(state.q ? [`<button class="chip" data-clear-query>Zoekterm: ${escapeHtml(state.q)} ×</button>`] : []),
      ...FILTER_KEYS.flatMap(key => values(key).map(value => `<button class="chip" data-remove="${key}|${escapeHtml(value)}">${escapeHtml(filterOptionLabel(key, value))} ×</button>`))
    ].join('');
    const related = values('theme').length ? relatedThemes(values('theme')[0]) : [];
    const routes = teacherRoutes(state.q, state);
    const worksheetCount = routes.filter(route => route.href.startsWith('#werkblad-')).length;
    const guideLabel = routes.find(route => route.countLabel)?.countLabel;
    const onlyAtlas = !resultRecords.length && Boolean(worksheetCount || guideLabel);
    const routeGuide = routes.length ? `<section class="selection-guidance teacher-routes" aria-label="Verder met uw vraag">${onlyAtlas ? '' : '<h2>Verder met uw vraag</h2>'}
      <ul>${routes.map(item => `<li><a data-question-route href="${escapeHtml(item.href)}">${escapeHtml(item.label)}</a><span>${escapeHtml(item.meta)}</span></li>`).join('')}</ul></section>` : '';
    resultCountLabel = matchesLabel(resultRecords.length, worksheetCount, guideLabel);
    const searchPapers = paperQuery(state.q) && !activeFilters(explicitQueryBase(state)).length;
    const papers = searchPapers ? matchingPapers(state.q) : [];
    const awaitingPapers = searchPapers && !lastPaperEdition;
    if (papers.length) resultCountLabel = withPaperCount(papers.length, resultRecords.length || onlyAtlas ? resultCountLabel : '');
    const unresolved = awaitingPapers && !resultRecords.length && !onlyAtlas;
    const heading = unresolved ? `Zoeken naar ‘${state.q}’…` : resultCountLabel + (state.q ? ` voor ‘${state.q}’` : '');
    const knownDates = isPublicationSort() && resultRecords.filter(record => publicationDate(record)).length;
    const sortSummary = state.sort === 'added'
      ? 'Nieuwste toevoegingen aan de Atlas eerst; onbekende toevoegdatums staan onderaan. Een broncontrole verandert de toevoegdatum niet.'
      : isPublicationSort()
      ? `${state.sort === 'published' ? 'Nieuwste' : 'Oudste'} publicaties eerst. Publicatiedatum bekend bij ${knownDates} van ${resultRecords.length} resultaten; onbekende datums staan onderaan.`
      : state.sort === 'az' ? 'Gesorteerd op titel, van A tot Z.' : isFundingSelection()
      ? 'Open oproepen eerst, op volgorde van bekende deadline. Daarna volgen aangekondigde rondes, overige regelingen en gesloten oproepen.' : state.type === 'materials' && isLessonSelection(state) ? 'Lesstarts en materialen met een leerling- of studentopdracht staan vooraan.' : 'Gesorteerd op relevantie en directe bruikbaarheid.';
    const selectedSearch = location.hash.split('?')[0] === '#zoeken' && (state.q?.trim() || FILTER_KEYS.some(key => values(key).length));
    const outcome = selectedSearch ? (resultRecords.length || onlyAtlas || papers.length ? ' data-atlas-search-hits' : awaitingPapers ? '' : ' data-atlas-empty-search') : '';
    const home = !location.hash || location.hash.split('?')[0] === '#home';
    const spotlight = home ? homeSpotlightMarkup() : '';
    return `${practiceNavigation()}${spotlight}${profileNavigation(home)}<header class="result-head"${outcome}><h2 tabindex="-1">${escapeHtml(heading)}</h2>
      <details class="result-options"><summary>Sorteer, vergelijk of deel</summary>
        <div class="result-options-body"><label for="sort">Sorteren</label><select id="sort" aria-describedby="sort-summary">${Object.entries(SORT_OPTIONS).map(([key, label]) => `<option value="${key}" ${state.sort === key ? 'selected' : ''}>${escapeHtml(label)}</option>`).join('')}</select>
        <p class="result-summary" id="sort-summary" aria-live="polite">${escapeHtml(sortSummary)}</p>
        <div class="selection-actions"><a href="#vergelijken" data-compare-guide>Aanbod vergelijken</a><button type="button" data-share-selection>Deel selectie</button>${resultRecords.length ? `<a data-meeting-sheet href="${escapeHtml(stateHref().replace(/^#zoeken/, '#overlegblad'))}">Overlegblad bekijken of afdrukken (${resultRecords.length})</a>` : ''}
          <a href="#zoeken">Al het aanbod</a><a href="#nieuw">Nieuw aanbod</a><a href="#bijdragen">Aanbod toevoegen of feedback geven</a></div></div>
      </details>
      ${chips ? `<div class="chips">${chips}<button class="clear-link">Wis alles</button></div>` : ''}</header>
      ${timedLessonShortcut()}
      ${routeGuide}
      ${awaitingPapers ? '<div data-pending-papers role="status">Papers worden doorzocht…</div>' : paperResultsMarkup(papers)}
      ${values('type').length === 1 && values('type')[0] === 'Training' ? trainingChoices() : ''}
      ${values('theme').includes('Veilige AI-omgeving') ? '<section class="selection-guidance"><h2>Beoordeel de toepassing in uw eigen situatie</h2><p>Gebruik de officiële bronnen om gegevensgebruik, beheer, menselijke controle, toegankelijkheid en overstapmogelijkheden te beoordelen. Wat passend is, hangt af van uw doel, gegevens, instellingen en afspraken. Deze selectie is geen keurmerk voor veilige of verantwoorde AI.</p></section>' : ''}
      <div class="picked-actions" data-picked-actions ${sheetPicks.size ? '' : 'hidden'}>${pickedActionLinks('picked')}</div>
      <div id="action-feedback" class="action-feedback" aria-live="polite"></div>
      <div class="results-content"${unresolved ? ' hidden' : ''}>${resultRecords.length ? resultListMarkup() : guideLabel || papers.length ? '' : emptyResultsMarkup(routes, worksheetCount)}</div>
      ${related.length ? `<nav class="related" aria-label="Verwante thema's"><strong>Verwante thema's</strong>${related.map(([theme, count]) => `<a href="${escapeHtml(stateHref({ theme }))}">${escapeHtml(theme)} <span>${count} ${count === 1 ? 'resultaat' : 'resultaten'}</span></a>`).join('')}</nav>` : ''}`;
  }
  function trainingChoices() {
    const links = [...TRAINING_FORMATS, ''].map(format => {
      const criteria = {...state, scholingsvorm:format};
      keepOrigins(criteria, inferredChoices(state).filter(([key]) => key !== 'scholingsvorm'));
      const label = format || 'Alle scholingsvormen';
      const count = recordsForCriteria(criteria).length;
      if (!count) return `<span>${label} (0)</span>`;
      return `<a href="${escapeHtml(criteriaHref(criteria))}"${(state.scholingsvorm || '') === format ? ' aria-current="true"' : ''}>${label} (${count})</a>`;
    });
    return `<section class="training-intro"><h2>Workshops en trainers</h2><nav aria-label="Kies een scholingsvorm">${links.join(' ')}</nav><a href="${escapeHtml(agendaHref(state.sector, state.cost))}">Bekijk de agenda op datum →</a></section>`;
  }
  function filterButtonText() {
    const count = FILTER_KEYS.reduce((sum, key) => sum + values(key).length, 0);
    return count ? `Filters openen (${count} gekozen)` : 'Filters openen';
  }
  function refreshFacetControls() {
    const counts = facetCounts();
    const atlasLabels = atlasFacetLabels();
    const focusedFacet = document.activeElement?.closest?.('[data-facet]');
    const subject = document.querySelector('#subject-search');
    const applied = values('vak').join(', ');
    if (subject && subject.dataset.applied !== applied) {
      subject.value = applied;
      subject.dataset.applied = applied;
    }
    const selections = Object.fromEntries(FILTER_KEYS.map(key => [key, values(key)]));
    document.querySelectorAll('[data-facet]').forEach(input => {
      const key = input.dataset.facet;
      const checked = selections[key].includes(input.value);
      const count = counts[key].get(input.value) || 0;
      const atlasLabel = atlasLabels[key]?.get(input.value);
      input.checked = checked;
      input.disabled = !count && !atlasLabel && !checked;
      const counter = input.closest('label')?.querySelector('small');
      if (counter) counter.textContent = facetCountLabel(count, atlasLabel);
    });
    document.querySelectorAll('[data-facet-block]').forEach(block => {
      const count = values(block.dataset.facetBlock).length;
      const badge = block.querySelector(':scope > summary b');
      if (badge) { badge.textContent = count; badge.hidden = !count; badge.setAttribute('aria-label', `${count} geselecteerd`); }
      const selected = block.querySelector('.facet-value');
      if (selected) selected.textContent = facetSelectionLabel(block.dataset.facetBlock);
      updateFacetOptions(block);
    });
    if (focusedFacet?.closest('label').hidden) focusedFacet.closest('details').querySelector('summary').focus();
    const hiddenCount = ['access', 'source'].reduce((sum, key) => sum + values(key).length, 0);
    const moreCount = document.querySelector('[data-more-count]');
    if (moreCount) moreCount.textContent = hiddenCount ? ` (${hiddenCount})` : '';
    const opener = document.querySelector('.mobile-filter');
    if (opener) opener.textContent = filterButtonText();
    const apply = document.querySelector('.apply');
    if (apply) apply.textContent = 'Toon ' + resultCountLabel;
  }
  function updateSearchResults() {
    const panel = document.querySelector('#results-panel');
    if (!panel) return renderSearch();
    const home = !location.hash || location.hash.split('?')[0] === '#home';
    const catalog = panel.closest?.('.catalog');
    if (catalog) {
      catalog.classList.toggle('catalog-home', home);
      const homeGuide = catalog.querySelector('[data-home-guide]');
      if (homeGuide) homeGuide.hidden = !home;
      catalog.querySelector('.catalog-intro h1').textContent = home ? 'Wat zoekt u voor uw onderwijs?' : 'Zoek AI-aanbod voor uw onderwijs';
    }
    const optionsOpen = panel.querySelector('.result-options')?.open;
    panel.innerHTML = resultsMarkup();
    if (optionsOpen) panel.querySelector('.result-options').open = true;
    const input = document.querySelector('.atlas-search input');
    if (input && document.activeElement !== input) {
      editedSearchFields.delete(input);
      input.value = state.q || '';
    }
    refreshFacetControls();
    bindResultsControls();
  }
  function catalogFilterPanel(typeOptions, audienceOptions, organizationOptions) {
    const counts = facetCounts();
    const atlasLabels = atlasFacetLabels();
    const filter = (key, title, options) => facet(key, title, options, counts[key], atlasLabels[key]);
    const languages = [...new Set([...Object.keys(LANGUAGE_LABELS), ...counts.language.keys()])];
    const hiddenCount = ['access', 'source'].reduce((sum, key) => sum + values(key).length, 0);
    return `<aside class="filters" id="filters" aria-label="Zoekfilters"><header><h2>Filters</h2><button class="close" aria-label="Sluit filters">×</button></header>
      <p class="filter-help">Combineer uw zoekterm met een vakgebied of andere filters.</p>
      ${filter('sector', 'Voor welke sector?', SECTORS)}<form class="subject-filter">${subjectInput('subject-search')}<button class="btn secondary" type="submit">Toepassen</button></form>${filter('type', 'Wat zoekt u?', typeOptions)}${filter('scholingsvorm', 'Scholingsvorm', TRAINING_FORMATS)}${filter('language', 'Taal', languages)}${filter('cost', 'Kosten', ['Gratis', 'Betaald', 'Gratis en betaald', 'Kosten onbekend'])}${filter('theme', 'Onderwerp', themeOptions())}${filter('geography', 'Regio', ['Nederland', 'Europa', 'Internationaal'])}${filter('audience', 'Doelgroep', audienceOptions)}${filter('status', 'Beschikbaarheid', Object.values(STATUS_LABELS))}${filter('organization', 'Aanbieder', organizationOptions)}
      <details class="more-filters"><summary>Meer filters<span data-more-count>${hiddenCount ? ` (${hiddenCount})` : ''}</span> <span aria-hidden="true">▼</span></summary>
        ${filter('access', 'Toegang', Object.values(ACCESS_LABELS))}${filter('source', 'Bron', ['Met officiële bron', 'Bron nog niet vastgelegd'])}
      </details><button class="clear btn secondary">Wis alle filters</button><footer><button class="apply btn">Toon ${escapeHtml(resultCountLabel)}</button></footer>
    </aside>`;
  }
  function renderSearch(isHome = false) {
    const restoring = restoreReturnView();
    // Opening the catalogue is itself a request to browse all available offers.
    const typeOptions = [...new Set(records.map(offerType))].sort((a, b) => filterOptionLabel('type', a).localeCompare(filterOptionLabel('type', b), 'nl'));
    const organizationOptions = [...new Set(records.map(record => record.providerName).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'nl'));
    const audienceOptions = [...new Set(records.flatMap(record => record.audiences || []))].sort((a, b) => {
      const primaryDifference = Number(!PRIMARY_AUDIENCES.includes(a)) - Number(!PRIMARY_AUDIENCES.includes(b));
      return primaryDifference || a.localeCompare(b, 'nl');
    });
    const results = resultsMarkup();
    main.innerHTML = `<section class="catalog${isHome ? ' catalog-home' : ''}"><header class="catalog-intro"><h1>${isHome ? 'Wat zoekt u voor uw onderwijs?' : 'Zoek AI-aanbod voor uw onderwijs'}</h1><p>Doorzoek ${records.length} handreikingen, trainingen, boeken, lesmaterialen en meer. Combineer uw zoekterm met de filters.</p><a class="lesson-home" href="lesmateriaal/">Les kiezen</a> <a data-home-guide href="${ASSESSMENT_GUIDE.href}"${isHome ? '' : ' hidden'}>Keuzegids: AI &amp; Toetsing</a>${isHome ? ' <span class="home-dates"><a class="agenda-home" href="#agenda">Agenda</a> <a class="agenda-home" href="#promotieplaatsen">Promotieplaatsen</a></span>' : ''}</header><div class="catalog-grid"><div class="catalog-sidebar" aria-label="Zoeken en filteren"><h2 class="sidebar-title">Zoeken en filteren</h2>${searchForm(isHome ? 'home-search' : 'catalog-search')}<button class="mobile-filter btn secondary" type="button" aria-controls="filters" aria-expanded="false">${filterButtonText()}</button><a class="material-proposal-link home-submit" href="#bijdragen">Lesmateriaal voorstellen</a>${catalogFilterPanel(typeOptions, audienceOptions, organizationOptions)}</div><section class="results" id="results-panel">${results}</section></div></section>`;
    bindSearchPage();
    const view = resultView();
    if (restoring || view.focusId) {
      const targetY = view.y ?? Number(sessionGet('atlas.resultsScroll'));
      restoreCardFocus(resultFocusTarget(main, view.focusId, view.focusControl), targetY);
    } else if (fromPracticeGuide()) {
      const heading = main.querySelector('#funding-heading');
      if (heading) restoreCardFocus(heading, 0);
    } else if (!isHome) {
      // Start a new search at its heading, even when the previous page was long.
      if (hasIntent()) restoreCardFocus(main.querySelector('.result-head h2'), 0);
      else {
        scrollTo({top:0, behavior:'instant'});
        main.focus({preventScroll:true});
      }
    }
  }

  function comparisonRows(items) {
    const facts = items.map(record => new Map(offerFacts(record)));
    const rows = [];
    const unknown = new Set(['Niet vastgesteld', UNKNOWN_REUSE, 'Kosten onbekend', ACCESS_LABELS.unknown,
      LANGUAGE_LABELS.unknown, 'Te verifiëren', 'Datum niet vastgelegd']);
    function row(label, values, keys = values, sources = []) {
      const equal = values.every(value => !unknown.has(value)) && keys.every(key => key === keys[0]);
      rows.push({ label, values, equal, sources });
    }
    row('Wat biedt het?', items.map(record => factValue(record.description)));
    if (items.some(record => record.recordType === 'book')) {
      for (const [label, key] of [['Auteur(s)', 'authors'], ['Jaar', 'year'], ['ISBN', 'isbn']]) {
        row(label, items.map(record => record.recordType === 'book' ? factValue(bookIdentity(record)[key]) : 'Niet van toepassing'));
      }
    }
    if (items.some(trainingFormat)) row('Scholingsvorm', items.map(record => factValue(trainingFormat(record))));
    if (items.some(record => record.trainingDetails?.participation)) row('Deelname', items.map(record => factValue(record.trainingDetails?.participation)));
    row('Gebruik in de praktijk', items.map(record => factValue(record.availabilityText)));
    for (const label of ['Kosten', 'Toegang', 'Taal', 'Voor wie', 'Sector', 'Soort aanbod', 'Beschikbaarheid']) {
      const values = facts.map(record => record.get(label));
      // Een andere volgorde van dezelfde talen, doelgroepen of sectoren is geen inhoudelijk verschil.
      const keys = ['Taal', 'Voor wie', 'Sector'].includes(label)
        ? values.map(value => value.split(', ').sort().join(', ')) : values;
      row(label, values, keys);
    }
    const dates = items.map(record => practicalDates(record, false));
    if (dates.some(Boolean)) row('Datum of deadline', dates.map(factValue));
    row('Voorwaarden en benodigdheden', items.map(record => factValue(record.eligibility)));
    const reuse = items.map(record => materialTerms(record));
    if (reuse.some(Boolean)) {
      const values = reuse.map(terms => terms?.text || 'Niet van toepassing');
      row('Mag ik dit aanpassen of delen?', values, values, reuse);
    }
    row('Bron gecontroleerd op', facts.map(record => record.get('Broncontrole')));
    return rows;
  }

  const PILOT_FIELDS = [
    ['doel', 'Doel en afbakening', 'Wat probeert u, met wie en welk onderwijsprobleem wilt u oplossen?'],
    ['rollen', 'Wie voert uit en wie mag besluiten?', 'Noem de rollen en wat zij mogen beslissen. Laat het mandaat bij twijfel bevestigen.'],
    ['afweging', 'Risico en maatregel', 'Wiens belang kan onder druk komen? Welke maatregel en welk alternatief spreekt u af?'],
    ['bewijs', 'Bewijs voor het besluit', 'Wat moet de proef opleveren om door te gaan? Welke observaties ondersteunen dat en wat is nog onzeker?'],
    ['herzien', 'Herbeoordeling en stopafspraak', 'Wanneer beoordeelt u de uitkomst? Bij welk signaal stopt u en wie grijpt dan in?']
  ];
  const PILOT_CHOICES = [
    ['uitvoeren', 'Uitvoeren binnen de afgesproken grenzen', 'Leg vast wie akkoord gaf, wat de grenzen zijn en wie de inzet kan stoppen.'],
    ['proef', 'Eerst een kleine proef', 'Baken de groep, duur en gegevens af. Start bijvoorbeeld met fictieve voorbeelden en beoordeel de uitkomst vóór breder gebruik.'],
    ['uitstellen', 'Uitstellen of afzien', 'Noteer welke vraag openblijft, wie die uitzoekt en welke werkwijze intussen beschikbaar blijft.']
  ];

  function pilotSheetText(entries, choice) {
    const decision = PILOT_CHOICES.find(([key]) => key === choice);
    const fields = PILOT_FIELDS.map(([key, label]) => `${label}\n${entries[key]?.trim() || '[In te vullen]'}`);
    return ['Besluitblad AI-proef · bespreekversie', ...fields,
      `Voorgestelde keuze\n${decision ? decision[1] : '[Nog te kiezen]'}`,
      `Vervolg\n${decision ? decision[2] : 'Bespreek de keuze met degene die volgens de instellingsafspraken mag besluiten.'}`,
      'Werkblad van de AI & Onderwijs Atlas Nederland · https://aionderwijsatlas.nl/#pilotbesluit'].join('\n\n');
  }

  function renderPilotDecision() {
    const params = new URLSearchParams(location.hash.split('?')[1]);
    const origin = params.get('van');
    params.delete('van');
    const fromAgreements = origin === 'afspraken';
    const fromSearch = fromAgreements || origin === 'zoeken';
    const previous = sessionGet('atlas.lastSearch');
    const back = fromAgreements ? criteriaHref({...Object.fromEntries(params), ...AGREEMENT_CRITERIA}) :
      /^#zoeken(?:\?|$)/.test(previous) ? previous : '#zoeken';
    const fields = PILOT_FIELDS.map(([key, label, prompt]) => `<div class="pilot-field">
      <label for="pilot-${key}">${escapeHtml(label)}</label><p id="pilot-help-${key}">${escapeHtml(prompt)}</p>
      <textarea id="pilot-${key}" data-pilot-field="${key}" rows="2" aria-describedby="pilot-help-${key}" autocomplete="off"></textarea></div>`).join('');
    main.innerHTML = `<article class="assessment-page pilot-page"><nav class="detail-back" aria-label="Verder in de Atlas">
      ${fromSearch ? `<a data-pilot-back href="${escapeHtml(back)}">${fromAgreements ? 'Terug naar AI-afspraken' : 'Terug naar zoeken'}</a> · ` : ''}
      <a href="#praktijkgids">Naar Hulp bij AI-vragen</a> · <a href="#toolkeuze">Naar de toepassing voor mijn les</a></nav>
      <header><h1 tabindex="-1">Besluiten over een AI-proef</h1>
        <p>Spreek vooraf af wat moet verbeteren en wanneer u stopt. Vergelijk de uitkomst met die afspraken. Betrek de schoolleiding, docenten en een ICT- of privacyadviseur. Leg vast wie mag besluiten en wie het besluit kan herzien.</p></header>
      <div class="assessment-layout"><section class="assessment-form" aria-labelledby="pilot-sheet"><h2 id="pilot-sheet">Uw besluitblad</h2>
        <p>Gebruik functienamen en een algemene beschrijving. De Atlas verstuurt of bewaart uw invoer niet. Kopieer het blad als u het wilt meenemen.</p>
        ${fields}<fieldset><legend>Welke keuze legt u voor?</legend>
          ${PILOT_CHOICES.map(([key, label]) => `<label class="assessment-choice"><input type="radio" name="pilot-keuze" value="${key}">${escapeHtml(label)}</label>`).join('')}
        </fieldset><p data-pilot-advice role="status"></p>
        <div class="assessment-actions"><button type="button" class="btn" data-copy-pilot>Kopieer besluitblad</button>
          <span data-pilot-feedback role="status"></span></div>
        <textarea hidden readonly aria-label="Besluitblad om handmatig te kopiëren" data-pilot-copy></textarea>
      </section><aside class="assessment-preview" aria-labelledby="pilot-example"><h2 id="pilot-example">Voorbeeld voor het overleg</h2>
        <p>Een opleiding wil een chatbot feedback op conceptteksten laten geven. Twee docenten beginnen met verzonnen teksten. Ze vergelijken de feedback met het leerdoel en noteren onjuistheden. Een leerling kan dezelfde opdracht zonder chatbot maken.</p>
        <p>De projectleider legt na twee weken de bevindingen voor aan de bevoegde rol. Als de feedback een fout aanleert, stopt de proef tot een docent de werkwijze heeft beoordeeld. Dit is een voorbeeld van de Atlas.</p>
        <h3>Welke handreiking past bij uw instelling?</h3><ul>
          <li><a href="#item/schoolafspraken-over-het-gebruik-van-generatieve-ai" target="_blank" rel="noopener noreferrer">PO en VO · Schoolafspraken van Kennisnet</a>. Bespreek het onderwijsdoel, de grenzen aan gebruik en de afspraken voor leraren en leerlingen.</li>
          <li><a href="#item/npuls-raise-risicobeoordeling-ai" target="_blank" rel="noopener noreferrer">Mbo, hbo en wo · RAISE van Npuls</a>. Loop met de betrokken deskundigen de risico’s, maatregelen en opvolging langs. Npuls presenteert dit als een eerste versie.</li>
          <li><a href="#item/surf-kennisnet-waardenwijzer-2025" target="_blank" rel="noopener noreferrer">Alle sectoren · WaardenWijzer van SURF en Kennisnet</a>. Kies een waarde die geraakt wordt, zoals autonomie of rechtvaardigheid. Betrek iemand die de gevolgen ondervindt.</li>
        </ul><p class="assessment-note">De bronkaarten openen in een nieuw tabblad zodat uw besluitblad openblijft. Deze handreikingen ondersteunen het gesprek. Uw instelling bepaalt of de inzet kan doorgaan.</p>
      </aside></div></article>`;
    const form = main.querySelector('.assessment-form');
    if (fromSearch) focusAfterNavigation(main.querySelector('[data-pilot-back]'), fromAgreements ? '[data-agreement-decision]' : '.result-head h2');
    const advice = form.querySelector('[data-pilot-advice]');
    const feedback = form.querySelector('[data-pilot-feedback]');
    const fallback = form.querySelector('[data-pilot-copy]');
    form.oninput = () => {
      fallback.hidden = true;
      feedback.textContent = '';
      const choice = form.querySelector('input:checked')?.value;
      advice.textContent = PILOT_CHOICES.find(([key]) => key === choice)?.[2] || '';
    };
    form.querySelector('[data-copy-pilot]').onclick = event => {
      const entries = Object.fromEntries([...form.querySelectorAll('[data-pilot-field]')].map(field => [field.dataset.pilotField, field.value]));
      return copyTextWithFallback(event.currentTarget, pilotSheetText(entries, form.querySelector('input:checked')?.value), feedback, fallback,
        'Besluitblad gekopieerd.', 'De tekst is geselecteerd. Kopieer uw besluitblad handmatig.');
    };
  }

  function renderMinutesCheck() {
    const previous = sessionGet('atlas.lastSearch');
    const fromGuide = new URLSearchParams(location.hash.split('?')[1]).get('van') === 'praktijkgids';
    const back = fromGuide ? '#praktijkgids' : /^#zoeken(?:\?|$)/.test(previous) ? previous : '#zoeken';
    main.innerHTML = `<article class="assessment-page">
      <a href="${escapeHtml(back)}">${fromGuide ? 'Terug naar Hulp bij AI-vragen' : 'Terug naar zoeken'}</a>
      <header><h1 tabindex="-1">Controleer een AI-conceptverslag</h1>
        <p>Leg de notulen naast uw aantekeningen. Scheid voorstellen van besluiten en controleer per actie wie wat doet en wanneer.</p>
        <p>Oefen met het fictieve schooloverleg hieronder. Eén van de vier regels klopt. Verbeter de andere drie en vergelijk uw lijst met de uitgewerkte afspraken.</p></header>
      <div class="assessment-layout">
        <section class="assessment-preview"><h2>Gespreksfragment</h2>
          <p><strong>Voorzitter:</strong> ‘We hebben afgesproken dat de studiedag op school plaatsvindt. Vrijdag is een voorstel. De datum kiezen we volgende week.’</p>
          <p><strong>Teamleider:</strong> ‘Ik vraag uiterlijk woensdag welke lokalen beschikbaar zijn.’</p>
          <p><strong>Ondersteuner:</strong> ‘Zodra de datum vaststaat, maak ik de uitnodiging.’</p>
        </section>
        <section class="assessment-preview"><h2>AI-conceptnotulen</h2>
          <ol><li>Besluit: de studiedag is vrijdag.</li>
            <li>De ondersteuner vraagt uiterlijk woensdag welke lokalen beschikbaar zijn.</li>
            <li>De studiedag vindt op school plaats.</li>
            <li>De uitnodiging wordt uiterlijk woensdag verstuurd.</li></ol>
        </section>
      </div>
      <div class="assessment-form assessment-start">
        <label for="minutes-answer">Uw gecorrigeerde afsprakenlijst</label>
        <p id="minutes-instruction">Noteer het besluit, de acties en wie ze uitvoert. Geef ook aan wat nog openstaat. Kopieer uw lijst als u die wilt bewaren.</p>
        <textarea id="minutes-answer" rows="4" aria-describedby="minutes-instruction" autocomplete="off"></textarea>
        <div class="assessment-actions"><button type="button" class="btn secondary" data-minutes-copy disabled>Kopieer mijn afsprakenlijst</button></div>
        <p class="action-feedback" role="status"></p>
        <textarea class="lesson-copy" aria-label="Afsprakenlijst om handmatig te kopiëren" readonly hidden></textarea>
      </div>
      <details class="assessment-custom"><summary>Vergelijk met een uitgewerkte afsprakenlijst</summary>
        <ol><li>De datum is nog open. Vrijdag is voorgesteld. De keuze volgt volgende week.</li>
          <li>De teamleider vraagt uiterlijk woensdag welke lokalen beschikbaar zijn.</li>
          <li>De locatie klopt. Er is besloten de studiedag op school te houden.</li>
          <li>De ondersteuner maakt de uitnodiging zodra de datum vaststaat. Er is geen verzenddatum afgesproken.</li></ol>
      </details>
      <p>Controleer bij uw eigen overleg eerst of opnemen en verwerken van de inhoud past binnen de afspraken van uw instelling. Leg onduidelijke afspraken aan de deelnemers voor voordat u het verslag deelt.</p>
      <p><a href="https://taalwinkel.uva.nl/studievaardigheden/vergaderen#besluitenlijst" target="_blank" rel="noopener noreferrer">Een besluitenlijst maken · Taalwinkel ↗</a>
        · <a href="https://pec.surf.nl/spraakherkenning-en-transcriptie-met-ai/" target="_blank" rel="noopener noreferrer">Opnames en transcriptie · SURF ↗</a></p>
    </article>`;
    const answer = main.querySelector('#minutes-answer');
    const button = main.querySelector('[data-minutes-copy]');
    const feedback = main.querySelector('.action-feedback');
    const fallback = main.querySelector('.lesson-copy');
    answer.oninput = () => {
      button.disabled = !answer.value.trim();
      feedback.textContent = '';
      fallback.hidden = true;
    };
    button.onclick = () => copyTextWithFallback(button, answer.value, feedback, fallback,
      'Uw afsprakenlijst is gekopieerd.', 'Uw tekst is geselecteerd. Kopieer de afsprakenlijst met uw apparaat.');
    focusAfterNavigation(main.querySelector('a'), fromGuide ? '.guide-routes a[href^="#notulen-controleren"]' : '.result-head h2');
  }

  function renderMboExamReport() {
    const previous = sessionGet('atlas.lastSearch');
    const back = /^#zoeken(?:\?|$)/.test(previous) ? previous : '#zoeken';
    main.innerHTML = `<article class="assessment-page mbo-exam-report">
      <a href="${escapeHtml(back)}">Terug naar zoeken</a>
      <header><h1 tabindex="-1">Vermoeden van AI-gebruik bij een beroepsgericht mbo-examen</h1>
        <p>Een beoordelaar vermoedt dat een student AI heeft gebruikt. Pak de examenopdracht, de afnamecondities en het examenreglement van uw school erbij.</p></header>
      <section><h2>Welke afspraak gold bij dit examen?</h2>
        <p>Zoek op welke AI-hulp de student mocht gebruiken en hoe die het gebruik moest vermelden. De landelijke AI-richtlijn helpt scholen hun eigen afspraken vast te leggen.</p>
        <a href="https://ovis-kennisbank.nl/app/uploads/sites/2/2025/09/Landelijke-richtlijn-AI-en-examinering_2406.pdf#page=1" target="_blank" rel="noopener noreferrer">Lees de afnamecondities in punt 3 van de AI-richtlijn (pdf, p. 1) ↗</a></section>
      <section><h2>Wat is er waargenomen en wat vraagt onderzoek?</h2>
        <p>Noteer op welke passage of handeling de melding berust, welke afspraak daarbij hoort en welke verklaring de student geeft. Houd open wat nog uitgezocht moet worden. De bewijskracht van een detectorscore blijft in deze handreikingen onbesproken.</p>
        <p>Deel A van de handreiking beschrijft hoe de commissie bij een beroepsgericht examen onder meer oorzaak, gevolgen en betrokkenen in kaart kan brengen. Raadpleeg het eigen reglement voor de vervolgstappen.</p>
        <a href="https://ovis-kennisbank.nl/app/uploads/sites/2/2024/08/20201029_Handreiking-onregelmatigheden-en-fraude-bij-beroepsgerichte-examens-versie-2.0.pdf#page=3" target="_blank" rel="noopener noreferrer">Open de handelwijze en rol van de examencommissie (pdf, p. 3–4) ↗</a></section>
    </article>`;
    focusAfterNavigation(main.querySelector('a'), '.result-head h2');
  }

  function renderExamCases() {
    const previous = sessionGet('atlas.lastSearch');
    const back = /^#zoeken(?:\?|$)/.test(previous) ? previous : '#zoeken';
    main.innerHTML = `<article class="assessment-page">
      <a href="${escapeHtml(back)}">Terug naar zoeken</a>
      <header><h1 tabindex="-1">Een vermoeden van AI-gebruik onderzoeken</h1>
        <p>Wat woog mee bij een melding aan de examencommissie? Twee uitspraken laten zien hoe de onderbouwing en de reactie van de student uitpakten in een concreet dossier in het hoger onderwijs.</p>
        <p><a href="#mbo-examenmelding">Bekijk de handelwijze bij een beroepsgericht mbo-examen</a></p></header>
      <div class="assessment-layout">
        <section class="assessment-preview"><h2>Wat zegt een detectorscore?</h2>
          <p>Het College van beroep voor de examens van Universiteit Leiden bekeek meerdere detectorscores, de schrijfstijl en de uitleg van de student. Het vond de scores hooguit aanwijzingen en de alternatieve verklaring onvoldoende onderzocht. Het college vernietigde het besluit.</p>
          <a href="https://www.organisatiegids.universiteitleiden.nl/binaries/content/assets/ul2staff/organisatiegids/universitaire-commissies/cbe/uitspraken-cbe/fraude/uitspraak-cbe-25-223.pdf#page=3" target="_blank" rel="noopener noreferrer">Lees de afweging in zaak 25-223, p. 3–4 (pdf) ↗</a>
        </section>
        <section class="assessment-preview"><h2>Wat kon de commissie controleren?</h2>
          <p>Bij Hogeschool Utrecht onderzocht de examencommissie de opgegeven bronnen en feedbackformulieren. Het College van Beroep voor de Examens woog ook de uitleg van de student. Het achtte de onregelmatigheden in het ingeleverde werk voldoende onderbouwd en liet het oordeel ‘Niet Geldig’ in stand.</p>
          <a href="https://husite.nl/jurisprudentie/wp-content/uploads/sites/344/2025/11/B2025060135-XXX.pdf#page=6" target="_blank" rel="noopener noreferrer">Lees de afweging in de Utrechtse zaak, p. 6–7 (pdf) ↗</a>
        </section>
      </div>
      <h2>Bij een eigen melding</h2>
      <p>Leg de opdrachtinstructie en de regels van uw opleiding ernaast. Welke waarneming kunt u controleren? Wat verklaart de student daarover? Welke vraag blijft open? De uitkomsten hierboven horen bij de twee afzonderlijke dossiers.</p>
    </article>`;
    focusAfterNavigation(main.querySelector('a'), '.result-head h2');
  }

  function renderStudentAssignment() {
    const params = new URLSearchParams(location.hash.split('?')[1]);
    const fromGuide = params.get('van') === 'praktijkgids';
    const previous = sessionGet('atlas.lastSearch');
    const back = fromGuide ? '#praktijkgids' : /^#zoeken(?:\?|$)/.test(previous) ? previous : '#zoeken';
    main.innerHTML = `<article class="assessment-page student-assignment">
      <a href="${escapeHtml(back)}">${fromGuide ? 'Terug naar Hulp bij AI-vragen' : 'Terug naar zoeken'}</a>
      <header><h1 tabindex="-1">Mag ik AI gebruiken bij mijn opdracht?</h1>
        <p>Volg de instructie van je opdracht en de afspraken van je opleiding. Is onduidelijk of je AI voor een bepaalde stap mag gebruiken? Vraag het je docent vóór je die stap zet.</p></header>
      <details class="assessment-custom" name="student-situatie"><summary>Ik twijfel of ik AI hiervoor mag gebruiken</summary>
        <p>Kijk ook bij de afspraken van je vak of opleiding. Blijft jouw stap onduidelijk? Vraag het je docent voordat je AI voor die stap gebruikt. Pas de voorbeeldvraag aan jouw situatie aan.</p>
        <div class="assessment-form" data-student-template>
          <label for="student-question">Mijn vraag aan de docent</label>
          <textarea id="student-question" rows="4" autocomplete="off">Mag ik bij [opdracht] AI gebruiken om feedback te krijgen op een alinea die ik zelf heb geschreven? Wat moet ik zelf doen en hoe vermeld ik die hulp?</textarea>
          <button type="button" class="btn secondary">Kopieer mijn vraag</button>
          <p class="action-feedback" role="status"></p>
          <textarea class="lesson-copy" aria-label="Mijn vraag om handmatig te kopiëren" readonly hidden></textarea>
        </div>
      </details>
      <details class="assessment-custom" name="student-situatie"${params.get('stap') === 'vermelden' ? ' open' : ''}><summary>Hoe vermeld ik dat ik AI heb gebruikt?</summary>
        <p>Controleer eerst of deze hulp bij jouw opdracht mag. Zo ja, volg de vorm die je docent vraagt. Vul in welke hulp je hebt gebruikt. Vraagt de opdracht ook om je prompts of tussenversies? Voeg die dan toe.</p>
        <div class="assessment-form" data-student-template>
          <label for="student-disclosure">Mijn toelichting bij het inleveren</label>
          <textarea id="student-disclosure" rows="4" autocomplete="off">Bij [onderdeel] gebruikte ik [naam van de tool] voor [concrete handeling]. Ik heb zelf [wat je hebt uitgewerkt of gecontroleerd].</textarea>
          <button type="button" class="btn secondary">Kopieer mijn toelichting</button>
          <p class="action-feedback" role="status"></p>
          <textarea class="lesson-copy" aria-label="Mijn toelichting om handmatig te kopiëren" readonly hidden></textarea>
        </div>
      </details>
      <details class="assessment-custom" name="student-situatie"><summary>Ik mag AI hier niet voor gebruiken</summary>
        <p>Werk dit onderdeel zelf uit met de afgesproken hulpmiddelen. Heb je AI voor deze stap al gebruikt? Vertel je docent vóór het inleveren wat je hebt gedaan. Vraag welk deel je opnieuw moet uitwerken of toelichten.</p>
      </details>
      <details class="assessment-custom student-sources"><summary>Hoe leggen scholen en opleidingen dit uit?</summary>
        <p>Volg de instructie voor jouw eigen opdracht. Deze voorbeelden openen in een nieuw tabblad, zodat je eigen tekst hier blijft staan.</p>
        <ul><li><a href="https://lerenbij.curio.nl/generatieve-ai/generatieve-ai-tijdens-je-studie/" target="_blank" rel="noopener noreferrer">Curio (vmbo en mbo)</a> bespreekt afspraken bij een opdracht, examen of stage.</li>
          <li><a href="https://screensteps.saxion.nl/a/2123448-ai-gebruiken-in-brightspace#ai-bij-opdrachten-in-brightspace" target="_blank" rel="noopener noreferrer">Saxion (hbo)</a> legt uit hoe je in Brightspace nagaat welke AI-hulp je bij een opdracht mag gebruiken.</li>
          <li>De <a href="https://www.rug.nl/about-ug/organization/quality-assurance/education/artificial-intelligence-ai/?lang=nl" target="_blank" rel="noopener noreferrer">Rijksuniversiteit Groningen (wo)</a> legt in basisregels 2 en 3 uit waar je de afspraken vindt, aan wie je vragen kunt stellen en hoe je AI-gebruik meldt.</li></ul>
      </details>
    </article>`;
    main.querySelectorAll('[data-student-template]').forEach(panel => {
      const draft = panel.querySelector('textarea');
      const button = panel.querySelector('button');
      const feedback = panel.querySelector('.action-feedback');
      const fallback = panel.querySelector('.lesson-copy');
      draft.oninput = () => {
        button.disabled = !draft.value.trim();
        feedback.textContent = '';
        fallback.hidden = true;
      };
      button.onclick = () => copyTextWithFallback(button, draft.value, feedback, fallback,
        'Je tekst is gekopieerd.', 'Je tekst is geselecteerd. Kopieer hem met je apparaat.');
    });
    focusAfterNavigation(main.querySelector('a'), fromGuide ? '.guide-routes a[href^="#ai-bij-mijn-opdracht"]' : '.result-head h2');
  }

  function renderToolChoice() {
    const examples = [
      {id:'aigo-transcribe-tool', guide:'https://github.com/AIgovernanceofficer/Transcribe-tool#readme',
        goal:'Een bestaande opname uitschrijven', task:'Kies een eigen oefenopname via ‘click to browse’. Vergelijk de tekst in ‘Transcription View’ met wat u hebt gezegd.',
        privacy:'Volgens de maker verwerkt de browser het gekozen audio- of videobestand lokaal. De app heeft een transcriptiegeschiedenis. Controleer wat op een gedeeld apparaat achterblijft.',
        access:'Een oefenbestand is nodig. Geef ook de uitgeschreven passage, zodat luisteren geen voorwaarde is om mee te doen.'},
      {id:'aigo-dicteermachine', guide:'https://github.com/AIgovernanceofficer/Dicteermachine#readme',
        goal:'Tijdens het spreken een concept schrijven', task:'Kies de taal en klik op ‘Start dicteren’. Spreek een oefenzin in en verbeter verkeerd herkende woorden in het tekstveld.',
        privacy:'De browser vraagt toegang tot de microfoon. Volgens de maker wordt de spraak lokaal verwerkt. Een opgeslagen Word-bestand blijft op de gekozen opslaglocatie.',
        access:'Dicteren vereist een microfoon en kunnen spreken. Bied typen aan als gelijkwaardige manier om dezelfde tekst te maken.'}
    ].flatMap(example => {
      const record = publicRecordsById.get(example.id);
      return record && offerType(record) === 'software' && effectiveStatus(record) === 'available' && primarySource(record)
        ? [{...example, record}] : [];
    });
    const decisions = [
      ['Gebruiken', 'Kies dit als de tekstbewerking uw leerdoel dient, de toepassing past binnen de schoolafspraken en iedereen dezelfde opdracht kan uitvoeren. Laat de leerling de tekst zelf controleren.'],
      ['Eerst zelf proberen', 'Gebruik een eigen, fictieve oefenzin met één vakterm. Vergelijk de herkende tekst met uw origineel. Controleer ook of u de tekst met het toetsenbord kunt verbeteren en weer kunt verwijderen.'],
      ['Afzien', 'Geef de passage als tekst of laat de leerling zelf typen. Beoordeel dezelfde inhoud en onderbouwing.']
    ];
    const previous = sessionGet('atlas.lastSearch');
    const back = /^#zoeken(?:\?|$)/.test(previous) ? `<a href="${escapeHtml(previous)}">Terug naar uw zoekopdracht</a> · ` : '';
    main.innerHTML = `<section class="assessment-page tool-choice"><nav aria-label="Terug naar het aanbod">${fromPracticeGuide() ? guideBack + ' · ' : back}<a href="#zoeken?type=software">Naar alle AI-software in de Atlas</a></nav>
        <header><h1 tabindex="-1">Dicteren of een opname uitschrijven?</h1><p>Laat een bestaande opname uitschrijven of dicteer een nieuwe tekst via de microfoon. Lees de tekst terug en corrigeer verkeerd herkende woorden. De voorbeelden zijn voor hbo en wo.</p>
          <p>Vraag ICT of uw privacyadviseur welke opnames u mag verwerken en waar u het transcript mag bewaren. <a href="#pilotbesluit">Open het besluitblad en de handreikingen</a>.</p></header>
      ${examples.length ? `<div class="assessment-layout">${examples.map(({id, record, guide, goal, task, privacy, access}) => `<article class="assessment-preview">
        <h2>${goal}</h2><p><a href="#item/${escapeHtml(id)}">${escapeHtml(record.title)}</a></p><dl>
          <div><dt>Leshandeling</dt><dd>${task}</dd></div>
          <div><dt>Kosten en toegang</dt><dd>${escapeHtml(costLabel(record))} · ${escapeHtml(accessLabel(record))}. Bij het eerste gebruik wordt een taalmodel gedownload.</dd></div>
          <div><dt>Gegevens en privacy</dt><dd>${privacy}</dd></div>
          <div><dt>Toegankelijkheid</dt><dd>${access}</dd></div></dl>
          <a href="${guide}" target="_blank" rel="noopener noreferrer">Handleiding van ${escapeHtml(record.title)} ↗</a></article>`).join('')}</div>
        <p>De voorbeelden komen van dezelfde maker, AIGovernanceofficer.nl. De handleidingen zijn geraadpleegd op <time datetime="2026-12-14">14 december 2026</time>. Een minimumleeftijd en ondersteuning van schermlezers zijn daarin niet vastgesteld. De Atlas heeft de privacywerking en de effecten op leren niet onafhankelijk getoetst.</p>
        ${examples.length === 2 ? `<a href="${escapeHtml(selectedHref('vergelijken', examples.map(item => item.id)))}">Vergelijk beide Atlas-vermeldingen</a>` : ''}` :
        '<p>Deze praktijkvoorbeelden zijn momenteel niet beschikbaar. Via het overzicht hierboven kunt u andere software bekijken.</p>'}
      <div class="assessment-form"><fieldset><legend>Wat besluit u voor deze les?</legend>
        ${decisions.map(([label], index) => `<label class="assessment-choice"><input type="radio" name="tool-choice" value="${index}">${label}</label>`).join('')}
      </fieldset><p role="status" data-tool-decision></p></div></section>`;
    const fieldset = main.querySelector('fieldset');
    fieldset.onchange = event => {
      const choice = decisions[event.target.value];
      if (choice) main.querySelector('[data-tool-decision]').textContent = choice[1];
    };
  }

  function comparisonTitle(record, items) {
    if (items.length !== 2) return escapeHtml(record.title);
    const words = record.title.split(/\s+/);
    const other = items.find(item => item !== record).title.split(/\s+/);
    let common = 0;
    while (common < words.length && words[common].toLowerCase() === other[common]?.toLowerCase()) common++;
    if (!common || words.slice(0, common).join(' ').length < 12 || common === words.length) return escapeHtml(record.title);
    return `<span class="compare-full-title">${escapeHtml(record.title)}</span><span class="compare-short-title" aria-hidden="true">… ${escapeHtml(words.slice(common).join(' '))}</span>`;
  }
  function renderComparison() {
    const params = new URLSearchParams(location.hash.split('?')[1] || '');
    const requested = params.has('item') ? params.getAll('item') : [...sheetPicks];
    const ids = selectedPublicIds(requested);
    const items = ids.map(id => publicRecordsById.get(id));
    const missing = requested.some(id => !selectedPublicIds([id]).length);
    const previous = sessionGet('atlas.compareSearch');
    const backHref = isResultRoute(previous) ? previous : '#zoeken';
    const incomplete = items.length < 2;
    const differences = params.get('verschillen') === '1';
    const example = ['codeerschool-behind-the-chat-nl', 'mediawijs-edubox-artificiele-intelligentie'];
    const hasExample = example.every(id => publicRecordsById.has(id) && effectiveStatus(publicRecordsById.get(id)) === 'available');
    const sourceLink = record => {
      const link = primarySource(record);
      return link ? `<a href="${escapeHtml(link.url)}"${sourceUsage(record)} target="_blank" rel="noopener noreferrer" aria-label="${escapeHtml(sourceActionLabel(record) + ': ' + record.title)}">${escapeHtml(sourceActionLabel(record))}</a>` : 'Geen officiële link beschikbaar';
    };
    main.innerHTML = `<section class="compare-page">
      <a class="back-results" href="${escapeHtml(backHref)}">Terug naar zoekresultaten</a>
      <header><h1>Vergelijk aanbod</h1><p>${incomplete ? 'Vink in de zoekresultaten aan welke lessen, trainingen of andere vermeldingen u naast elkaar wilt bekijken.' : `U vergelijkt ${items.length} vermeldingen. Open de officiële bronnen voor de materialen en de actuele voorwaarden.`}</p></header>
      ${missing ? '<p class="compare-notice" role="status">Een of meer vermeldingen uit deze link staan niet meer in de publieke Atlas.</p>' : ''}
      ${incomplete ? `<div class="compare-empty">${items.length ? `<p>Al gekozen: <strong>${escapeHtml(items[0].title)}</strong></p>` : ''}
        <a class="btn" data-comparison-choose href="${escapeHtml(backHref)}">${items.length ? 'Kies een tweede vermelding' : 'Kies aanbod om te vergelijken'}</a>
        ${hasExample ? `<a href="${escapeHtml(selectedHref('vergelijken', example))}">Bekijk een voorbeeld met twee VO-lessen</a>` : ''}</div>` : `
      <div class="compare-tools"><label><input id="compare-differences" type="checkbox" ${differences ? 'checked' : ''}> Verberg gelijke kenmerken</label>
        <div><button type="button" class="btn" data-share-comparison>Deel vergelijking</button>
        <a class="btn secondary" data-comparison-sheet href="${escapeHtml(selectedHref('overlegblad', ids, differences))}">Open als overlegblad</a>
        <a class="btn secondary" data-comparison-choose href="${escapeHtml(backHref)}">${ids.every(id => sheetPicks.has(id)) ? 'Kies meer vermeldingen' : `Voeg deze ${items.length} toe aan mijn selectie en kies verder`}</a></div></div>
      <p id="action-feedback" role="status"></p>
      ${items.length > 2 ? '<p class="compare-scroll-hint">Bij een brede tabel kunt u binnen het overzicht opzij scrollen.</p>' : ''}
      <div class="compare-scroll" ${items.length > 2 ? 'role="region" aria-label="Vergelijkingstabel, horizontaal verschuifbaar" tabindex="0"' : ''}>
      <table class="compare-table ${items.length === 2 ? 'compare-pair' : 'compare-many'}" style="--compare-count:${items.length}">
        <caption>Kenmerken van de gekozen vermeldingen</caption>
        <thead><tr><th scope="col">Kenmerk</th>${items.map(record => `<th scope="col"><a data-comparison-item href="#item/${encodeURIComponent(record.id)}" aria-label="${escapeHtml(record.title)}">${comparisonTitle(record, items)}</a><small>${escapeHtml(factValue(record.providerName))}</small></th>`).join('')}</tr></thead>
        <tbody>${comparisonRows(items).map(row => `<tr${row.equal ? ' data-compare-equal' : ''}${differences && row.equal ? ' hidden' : ''}><th scope="row">${escapeHtml(row.label)}</th>${row.values.map((value, i) => `<td>${escapeHtml(value)}${row.sources[i]?.source ? '<br>' + materialTermsLink(row.sources[i]) : ''}</td>`).join('')}</tr>`).join('')}
        <tr><th scope="row">Officiële bron</th>${items.map(record => `<td>${sourceLink(record)}</td>`).join('')}</tr></tbody>
      </table></div>`}</section>`;
    main.querySelector('.back-results').onclick = () => sessionSet('atlas.restoreResults', backHref);
    main.querySelector('[data-comparison-choose]').onclick = () => {
      ids.forEach(id => sheetPicks.add(id));
      persistSheetPicks();
    };
    if (incomplete) return;
    const toggle = main.querySelector('#compare-differences');
    const currentHref = () => selectedHref('vergelijken', ids, toggle.checked);
    if (!params.has('item')) history.replaceState(null, '', currentHref());
    toggle.onchange = () => {
      main.querySelectorAll('[data-compare-equal]').forEach(row => { row.hidden = toggle.checked; });
      history.replaceState(null, '', currentHref());
      main.querySelector('[data-comparison-sheet]').href = selectedHref('overlegblad', ids, toggle.checked);
    };
    main.querySelector('[data-share-comparison]').onclick = () =>
      shareCurrentSelection('Bekijk deze vermeldingen naast elkaar in de Atlas.', PUBLIC_ATLAS + currentHref(), 'de vergelijking');
    main.querySelector('[data-comparison-sheet]').onclick = () => sessionSet('atlas.lastSearch', backHref);
    main.querySelectorAll('[data-comparison-item]').forEach(link => link.onclick = () => sessionSet('atlas.lastSearch', currentHref()));
  }

  function meetingSheetMarkup() {
    const params = new URLSearchParams(location.hash.split('?')[1] || '');
    const picked = params.has('item');
    const ids = params.getAll('item');
    const items = picked ? selectedPublicIds(ids).map(id => publicRecordsById.get(id)) : sortRecords(recordsForCriteria(state));
    const previousSearch = sessionGet('atlas.lastSearch');
    const backHref = picked && isResultRoute(previousSearch) ? previousSearch : stateHref();
    const labels = { theme: 'Onderwerp', audience: 'Doelgroep', sector: 'Sector', vak: 'Vakgebied', status: 'Beschikbaarheid',
      type: 'Soort aanbod', scholingsvorm: 'Scholingsvorm', geography: 'Regio', organization: 'Aanbieder', cost: 'Kosten', language: 'Taal', access: 'Toegang', source: 'Bron' };
    const criteria = [
      ...(state.q ? [['Zoekterm', state.q]] : []),
      ...FILTER_KEYS.filter(key => values(key).length).map(key => [labels[key], values(key).map(value => filterOptionLabel(key, value)).join(' of ')]),
      ['Sortering', SORT_OPTIONS[state.sort] || SORT_OPTIONS.relevant]
    ];
    return `<section class="meeting-sheet"><nav class="sheet-controls" aria-label="Overlegblad"><a class="back-results" href="${escapeHtml(backHref)}">← Terug naar resultaten</a>${picked && items.length >= 2 ? `<a class="btn secondary" data-sheet-compare href="${escapeHtml(selectedHref('vergelijken', items.map(record => record.id), params.get('verschillen') === '1'))}">Vergelijk deze vermeldingen</a>` : ''}${items.length ? '<button class="btn" type="button" data-print-sheet>Afdrukken / opslaan als PDF</button>' : ''}${picked && items.length ? '<button class="btn secondary" type="button" data-share-sheet>Deel overlegblad</button>' : ''}</nav><p id="action-feedback" aria-live="polite"></p>
      <header><span class="eyebrow">AI & Onderwijs Atlas Nederland</span><h1>${picked ? 'Gekozen voor het overleg' : 'Overlegblad'}</h1><p>${items.length} ${items.length === 1 ? 'resultaat' : 'resultaten'} · Samengesteld op ${escapeHtml(dateLabel(todayInNetherlands()))}</p>
      <p class="sheet-help">${picked ? 'Dit blad bevat de gekozen vermeldingen. Deel de link met een collega of sla het blad op als PDF.' : 'Dit overzicht bevat alle resultaten van uw zoekselectie. Verfijn uw zoekopdracht als u een korter overzicht wilt.'}</p>
      ${picked ? '' : `<dl class="meeting-criteria">${criteria.map(([key, value]) => `<div><dt>${escapeHtml(key)}</dt><dd>${escapeHtml(value)}</dd></div>`).join('')}</dl>`}
      <p class="listing-notice">${LISTING_NOTICE}</p></header>
      ${items.length ? `<ol class="sheet-list">${items.map(record => `<li class="sheet-entry"><article><h2>${escapeHtml(record.title)}</h2>
        <p class="sheet-meta">Aanbieder: ${escapeHtml(factValue(record.providerName))} · ${escapeHtml(offerLabel(record))}</p>
        ${record.recordType === 'book' ? `<p class="sheet-meta">${escapeHtml(bookIdentityLine(record))}</p>` : ''}
        <p>${escapeHtml(factValue(record.description))}</p>
        <p class="sheet-meta">${[escapeHtml(statusLabel(record)), practicalDates(record)].filter(Boolean).join(' · ')} · ${escapeHtml(costLabel(record))} · ${escapeHtml(accessLabel(record))}${publicationDate(record) ? ` · Verschenen op ${escapeHtml(dateLabel(publicationDate(record)))}` : ''}</p>
        ${record.trainingDetails?.participation ? `<p>${escapeHtml(record.trainingDetails.participation)}</p>` : ''}${sheetMaterialTerms(record)}
        <dl class="sheet-links">${officialSources(record).map(item => `<div><dt>${escapeHtml(item.label || 'Officiële bron')}</dt><dd><a href="${escapeHtml(item.url)}"${sourceUsage(record)} target="_blank" rel="noopener noreferrer">${escapeHtml(item.url)}</a></dd></div>`).join('')}<div><dt>In de Atlas</dt><dd><a href="${escapeHtml(publicItemUrl(record))}">${escapeHtml(publicItemUrl(record))}</a></dd></div></dl>
        </article></li>`).join('')}</ol>` : '<p class="empty">Deze zoekselectie heeft geen resultaten. Pas uw zoekopdracht aan.</p>'}
      <p class="sheet-credit">AI & Onderwijs Atlas Nederland · Gemaakt door E.C.M. Willems</p></section>`;
  }
  function renderMeetingSheet() {
    main.innerHTML = meetingSheetMarkup();
    const back = document.querySelector('.back-results');
    back.onclick = () => sessionSet('atlas.restoreResults', back.getAttribute('href'));
    const print = document.querySelector('[data-print-sheet]');
    const share = document.querySelector('[data-share-sheet]');
    const compare = document.querySelector('[data-sheet-compare]');
    if (compare) compare.onclick = () => sessionSet('atlas.compareSearch', back.getAttribute('href'));
    if (share) share.onclick = () => shareCurrentSelection('Bekijk de gekozen materialen en bronnen voor ons overleg.');
    if (print) print.onclick = () => window.print();
  }

  function renderLearnerSheet() {
    const id = new URLSearchParams(location.hash.split('?')[1]).get('item');
    const record = publicRecordsById.get(selectedPublicIds([id])[0]);
    if (!hasAvailableLesson(record)) {
      main.innerHTML = '<section class="detail-missing"><h1>Dit leerlingblad is niet beschikbaar</h1><a class="btn" href="#zoeken?q=les&amp;type=materials">Kies een andere lesstart</a></section>';
      return;
    }
    const lesson = record.lessonStart;
    main.innerHTML = `<article class="learner-sheet" aria-labelledby="learner-question">
      <div class="sheet-controls"><a href="#item/${encodeURIComponent(record.id)}">← Naar de lesstart</a>
        <div class="learner-actions"><button type="button" class="btn secondary" data-share-sheet>Deel leerlingblad</button>
          <button type="button" class="btn" data-print-sheet>Afdrukken of opslaan als pdf</button></div></div>
      <p id="action-feedback" role="status"></p>
      <header><p class="lesson-level">Leerlingblad · ${escapeHtml(lesson.level)}</p><h1 id="learner-question">${escapeHtml(lesson.question)}</h1>
        ${lesson.learningGoal ? `<p class="learner-goal"><strong>Leerdoel</strong> · ${escapeHtml(lesson.learningGoal)}</p>` : ''}</header>
      <section><h2>Opdracht</h2><p>${escapeHtml(lesson.task)}</p></section>
      <section><h2>Bespreek samen</h2><p>${escapeHtml(lesson.reflection)}</p></section>
      <div class="learner-answer">Ruimte voor je antwoord of tekening</div>
      <p class="learner-credit">Werkvorm van de AI &amp; Onderwijs Atlas Nederland. Lesmateriaal van
        <a href="${escapeHtml(lesson.sourceUrl)}"${sourceUsage(record)} target="_blank" rel="noopener noreferrer">${escapeHtml(record.providerName)}</a>.</p>
    </article>`;
    document.querySelector('[data-print-sheet]').onclick = () => window.print();
    document.querySelector('[data-share-sheet]').onclick = () => shareCurrentSelection(
      lesson.question, PUBLIC_ATLAS + learnerSheetHref(record), 'het leerlingblad'
    );
  }

  const WORKSHEET_TEACHER_NOTES = {
    'werkblad-picklijst': {
      teacherTitle: 'Picklijst en nabespreking voor de docent',
      notes: [
        '09.00 uur. Start met 12 bruikbare flessen (15 min 3) en 9 broodtrommels. Na order 101 blijven 4 flessen en 6 broodtrommels over. Order 102 vraagt 5 flessen en moet wachten. De voorraad blijft 4 en 6. Order 103 kan volledig worden verzameld. Er blijven 0 flessen en 1 broodtrommel over.',
        'Voorbeeldmelding: “Order 102 wacht. Na order 101 heb ik 4 bruikbare flessen en zijn er 5 nodig. Het tekort is 1 fles. Het AI-voorstel telt de 3 geblokkeerde flessen mee.” Vraag een student die ook order 103 laat wachten hoeveel artikelen er volgens de magazijnafspraak voor order 102 gereserveerd zijn.',
        '09.05 uur. Start opnieuw met 13 bruikbare flessen en 9 broodtrommels. Na order 101 resteren 5 en 6. Na het verzamelen van order 102 resteren 0 flessen en 2 broodtrommels. Order 103 wacht nu en komt op dat moment 4 flessen en 3 broodtrommels tekort.',
        'Let bij het nakijken op drie zichtbare stappen: de student bepaalt de bruikbare beginvoorraad, trekt een complete order één keer af en kan met de tussenstand een besluit verdedigen. In werkproces B1-K2-W1 controleert een logistiek medewerker de hoeveelheid en kwaliteit van verzamelde goederen en meldt afwijkingen aan de leidinggevende. De ordervolgorde en reserveringsafspraak zijn voor deze klasopdracht bedacht.'
      ],
      promptTitle: 'Pas de picklijst aan voor mijn klas',
      adapt: 'Kies twee producten uit uw richting en verzin alle aantallen. Reken met de magazijnafspraak eerst zelf beide rondes door.',
      prompt: 'Maak een fictieve picklijst met twee productsoorten en drie orders voor mijn mbo-klas [richting]. Laat een voorstel voor de picklijst beschadigde voorraad ten onrechte als beschikbaar tellen. Geef de volgorde van de orders en leg uit dat een onvolledige order moet wachten en niets reserveert. Voeg één latere vrijgave toe waardoor een ander besluit nodig is. Toon in een apart docentmodel per order de beginvoorraad, de beslissing en de eindvoorraad.',
      source: {linkText: 'SBB · Logistiek medewerker, orders verzamelen en controleren (pdf, p. 10)', href: 'https://kwalificatie-mijn.s-bb.nl/Details/DownloadDocument/1249133#page=10'}
    },
    'werkblad-klantmail': {
      teacherTitle: 'Antwoorden en feedback voor de docent',
      notes: [
        'De bestelling bevestigt de eerste zin. De tweede zin is onjuist: woensdag staan de acht nog in het magazijn. Voor de derde zin ontbreekt bewijs: de leverancier heeft voor de vier nabestelde ordners geen datum bevestigd.',
        'Mogelijke klantmail: “Goedemiddag, dank voor uw bericht. Ik kan nog niet bevestigen dat u donderdag alle twaalf ordners in huis hebt. Acht staan ingepakt in ons magazijn. Voor de vier nabestelde ordners is de leverdatum nog onbekend. Ik vraag de planning na en laat u weten wat ik hoor.”',
        'Lees de mail als klant. Krijgt u antwoord op uw donderdagvraag? Is duidelijk wat er met de acht en met de vier gebeurt? Kan de medewerker de beloofde vervolgstap zelf uitvoeren?',
        'Na de scan kan de student melden dat de vervoerder acht ordners heeft opgehaald. Wanneer die bij de klant aankomen en wanneer de overige vier beschikbaar zijn, blijft onbekend.',
        'Beroepscontext: bij het interne ordertraject controleert een commercieel medewerker afspraken en overlegt bij afwijkingen. Vraag met welke collega de student de planning zou afstemmen. Het SBB-profiel staat onderaan dit blad.'
      ],
      promptTitle: 'Maak een variant voor mijn klas',
      adapt: 'Vervang het product en de ordergegevens door fictieve gegevens uit uw vak. Controleer zelf of elke uitspraak in de conceptmail met het dossier te beoordelen is.',
      prompt: 'Maak voor mijn mbo-klas [richting] een oefening met een fictieve bestelling, een klantvraag en een kort magazijnbericht. Schrijf een conceptmail van drie zinnen met één juist feit, één fout en één onbevestigde toezegging. Geef een volgende orderstatus waarmee de student één zin kan herzien. Houd het antwoordmodel apart van de leerlingopdracht.',
      source: {linkText: 'SBB · Werkproces intern ordertraject (pdf, p. 21–22)', href: 'https://kwalificatie-mijn.s-bb.nl/Details/DownloadDocument/1967278#page=21'}
    },
    'werkblad-oefenvragen': {
      promptTitle: 'Oefenvragen voor mijn eigen vak maken',
      teacherTitle: 'Antwoorden en controle voor de docent',
      notes: [
        'Fietsen: 12 ÷ 48 × 100 = 25% stijging. Reken terug: 48 × 1,25 = 60.',
        'Boeken: 12 ÷ 60 × 100 = 20% daling. Reken terug: 60 × 0,80 = 48.',
        'Schrijft een leerling tweemaal 20%? Vraag welk aantal aan het begin van elk verhaal staat. Laat de leerling beide nieuwe aantallen narekenen.'
      ],
      adapt: 'Vervang de woorden tussen haken. Gebruik de tekst als schrijfhulp of in een AI-tool die uw school toestaat. Los beide opgaven zelf op voordat u ze uitdeelt.',
      prompt: 'Maak voor [groep en vak] twee korte oefenvragen bij [leerdoel]. Gebruik verschillende situaties waarin leerlingen zelf [denkstap] moeten uitvoeren en uitleggen. Geef eerst alleen de leerlingvragen. Zet daarna per vraag het modelantwoord, een waarschijnlijke denkfout en een controle waarmee ik het antwoord kan toetsen.'
    },
    'werkblad-biologiepracticum': {
      promptTitle: 'Een controlevraag voor mijn klas',
      teacherTitle: 'Voorbereiding en bespreking voor de docent',
      notes: [
        'Leg tuinkerszaad, schaaltjes, watten, water en etiketten klaar. Kies twee plekken met vergelijkbare temperatuur en maak één opstelling donker. Volg de docentinstructie van NIBI voor het volledige practicum.',
        'De NIBI-docentinstructie rekent één lesuur voor de opzet, twee weken voor waarnemingen en één lesuur voor de conclusie en de start van het verslag.',
        'Controleer of leerlingen onder meer aantal en soort zaden, vocht, temperatuur en telmoment gelijk houden. Spreek bijvoorbeeld af dat een zichtbaar worteltje telt. Laat een leerling voor de conclusie eigen getallen aanwijzen, ook als die niet bij de verwachting passen.'
      ],
      adapt: 'Laat leerlingen eerst zelf hun proefopzet maken. U kunt onderstaande vraag aan een collega of een toegestane AI-tool stellen en één bruikbare controlevraag kiezen.',
      prompt: 'Ik bereid een vmbo-practicum voor over de invloed van licht op de kieming van tuinkers. Geef twee korte vragen waarmee leerlingen hun eigen proefopzet kunnen controleren. Geef geen proefopzet, meetwaarden of conclusie. Ik kies welke vraag past bij mijn leerdoel.',
      source: {label: 'NIBI · Tuinkers ontkiemen (PlantKracht vmbo)', href: 'https://www.nibi.nl/nl/plantkracht-vmbo#art_10431'}
    }
  };

  function renderWorksheet(id) {
    const directoryReturn = lessonDirectoryReturn();
    const lastSearch = sessionGet('atlas.lastSearch') || '';
    const back = directoryReturn || (/^#zoeken(?:\?|$)/.test(lastSearch) ? lastSearch : '#zoeken?q=les&type=materials');
    const backLabel = directoryReturn ? '← Terug naar uw lesselectie' : '← Naar het lesaanbod';
    const classPath = 'lesmateriaal/leerling/' + encodeURIComponent(id.slice('werkblad-'.length)) + '/';
    const sheet = source.worksheets?.[id];
    if (!sheet || !Array.isArray(sheet.tasks) || !sheet.tasks.length) {
      main.innerHTML = `<section class="detail-missing"><h1 tabindex="-1">Het werkblad kon niet worden geladen</h1><p><a class="btn" href="${escapeHtml(classPath)}">Open leerlingblad</a></p><a href="${escapeHtml(back)}">${backLabel}</a></section>`;
      return;
    }
    const teacher = WORKSHEET_TEACHER_NOTES[id];
    const sourceCredit = sheet.credit ? ' ' + sheet.credit : '';
    const sourceLink = teacher.source ? ` <a class="work-screen" href="${escapeHtml(teacher.source.href)}" target="_blank" rel="noopener noreferrer">${escapeHtml(teacher.source.linkText || 'Open docentmateriaal')} ↗</a>` : '';
    const caseFile = sheet.caseFile || [];
    const caseMarkup = caseFile.length ? `<section class="work-case"><h2>Fictief dossier</h2><dl>${caseFile.map(entry => `<dt>${escapeHtml(entry.label)}</dt><dd>${escapeHtml(entry.text)}</dd>`).join('')}</dl></section>` : '';
    main.innerHTML = `<article class="work-sheet" data-worksheet-id="${escapeHtml(id)}" aria-labelledby="work-title">
      <nav class="practice-back work-screen"><a href="${escapeHtml(back)}">${backLabel}</a></nav>
      <header><p class="lesson-level">${escapeHtml(sheet.level)}</p><h1 id="work-title" tabindex="-1">${escapeHtml(sheet.title)}</h1>
        <p><strong>Leerdoel</strong> · ${escapeHtml(sheet.goal)}</p></header>
      ${caseMarkup}<section class="work-pupil"><h2>Opdracht voor de klas</h2><ol>${sheet.tasks.map(task => `<li>${escapeHtml(task)}</li>`).join('')}</ol>
        <div class="lesson-actions work-screen"><a class="btn" href="${escapeHtml(classPath)}">Open leerlingblad</a>
          <button class="btn secondary" data-work-link type="button">Kopieer klaslink</button>
          <button class="btn secondary" data-work-copy type="button">Kopieer leerlingopdracht</button>
          <button class="btn secondary" data-work-print type="button">Druk leerlingblad af</button></div></section>
      <div class="work-screen"><details class="work-notes"><summary>${escapeHtml(teacher.teacherTitle)}</summary>
        <ul>${teacher.notes.map(note => `<li>${escapeHtml(note)}</li>`).join('')}</ul></details>
        <details class="work-notes"><summary>${escapeHtml(teacher.promptTitle)}</summary>
          <p>${escapeHtml(teacher.adapt)}</p><label for="work-prompt">Bewerk de instructie voor uw les</label>
          <textarea id="work-prompt" rows="5">${escapeHtml(teacher.prompt)}</textarea><button class="btn secondary" data-work-prompt type="button">Kopieer mijn instructie</button>
        </details><p class="lesson-feedback" role="status"></p>
        <textarea class="lesson-copy" aria-label="Tekst om handmatig te kopiëren" readonly hidden></textarea></div>
      <p class="learner-credit">Werkblad van de AI &amp; Onderwijs Atlas Nederland.${escapeHtml(sourceCredit)}${sourceLink}</p></article>`;
    const feedback = main.querySelector('.lesson-feedback');
    const fallback = main.querySelector('.lesson-copy');
    const copy = (button, text) => copyTextWithFallback(button, text, feedback, fallback, 'Gekopieerd.', 'De tekst is geselecteerd. Kopieer deze met uw apparaat.');
    const pupil = main.querySelector('[data-work-copy]');
    const caseText = caseFile.length ? ['Fictief dossier', ...caseFile.map(entry => entry.label + '\n' + entry.text)] : [];
    pupil.onclick = () => copy(pupil, [sheet.title, sheet.goal, ...caseText, ...sheet.tasks.map((task, index) => `${index + 1}. ${task}`),
      'Werkblad van de AI & Onderwijs Atlas Nederland.' + sourceCredit].join('\n\n'));
    const classLink = main.querySelector('[data-work-link]');
    classLink.onclick = () => copyTextWithFallback(classLink, PUBLIC_ATLAS + classPath, feedback, fallback,
      'Klaslink gekopieerd.', 'De klaslink is geselecteerd. Kopieer deze met uw apparaat.');
    main.querySelector('[data-work-print]').onclick = () => window.print();
    const promptButton = main.querySelector('[data-work-prompt]');
    promptButton.onclick = () => copy(promptButton, main.querySelector('#work-prompt').value);
  }

  function lessonDirectoryReturn() {
    const params = new URLSearchParams(location.hash.split('?')[1]);
    if (params.get('van') !== 'lesgids' || params.getAll('van').length !== 1) return '';
    params.delete('van');
    const group = params.get('groep');
    if (group !== null) {
      if (params.getAll('groep').length !== 1 || !['po', 'vo', 'mbo', 'ho', 'overig', 'werkbladen', 'materialen'].includes(group)) return '';
      params.delete('groep');
    }
    for (const [key, value] of params) {
      if (!['sector', 'vak', 'q', 'language', 'cost', 'gebruik', 'doel', 'activiteit', 'minuten'].includes(key) || params.getAll(key).length !== 1 ||
          !value.trim() || value.length > window.AtlasSearch.lessonFieldLimit(key) || /[\u0000-\u001f\u007f]/.test(value)) return '';
      if (key === 'minuten' && (!/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(Number(value)))) return '';
      if (key === 'sector' && value.split(',').some(sector => !SECTORS.includes(sector) && !records.some(item => item.offerCategory === 'materials' && item.sectors?.includes(sector)))) return '';
    }
    if (group) {
      const slug = location.hash.split('?')[0].match(/^#(?:item\/([a-z0-9-]+)|(werkblad-[a-z0-9-]+))$/);
      if (slug && (group === 'werkbladen') === Boolean(slug[2])) {
        params.set('groep', group);
        params.set('kaart', slug[1] || slug[2]);
      }
    }
    return 'lesmateriaal/' + (params.size ? '#selectie?' + params : '');
  }
  const UNKNOWN_REUSE = 'De Atlas heeft hiervoor geen gebruiksvoorwaarden vastgelegd.';
  function materialTerms(record, sources = officialSources(record)) {
    if (record.offerCategory !== 'materials') return null;
    const terms = source => /gebruiksvoorwaarden|licentie/i.test(source.label || '');
    // Item-specific terms take precedence over a general supplier statement.
    const supplier = (record.organizationIds || []).map(id => publicRecordsById.get(id))
      .filter(Boolean).flatMap(officialSources).find(source => source.label === 'Gebruiksvoorwaarden bij de maker');
    const source = sources.find(item => /licentie bij de maker/i.test(item.label || '')) ||
      sources.find(terms) || supplier || sources[0];
    return {text:record.license || UNKNOWN_REUSE, source,
      label:record.license ? 'Bekijk de bron bij de maker' : 'Controleer de voorwaarden bij de maker'};
  }
  function materialTermsLink(terms, printUrl = false) {
    if (!terms.source) return '';
    const url = escapeHtml(terms.source.url);
    return `<a href="${url}" target="_blank" rel="noopener noreferrer">${printUrl ? url : terms.label + ' ↗'}</a>`;
  }
  function sheetMaterialTerms(record) {
    const terms = materialTerms(record);
    if (!terms) return '';
    return `<p><strong>Mag ik dit aanpassen of delen?</strong> ${escapeHtml(terms.text)}${terms.source ? '<br>' + materialTermsLink(terms, true) : ''}</p>`;
  }
  function materialReuse(record, sources) {
    const terms = materialTerms(record, sources);
    if (!terms) return '';
    return `<details class="material-reuse"><summary>Mag ik dit aanpassen of delen?</summary><p>${escapeHtml(terms.text)}</p>${materialTermsLink(terms)}</details>`;
  }
  function availabilityNotice(record) {
    const status = effectiveStatus(record);
    if (record.recordType !== 'training' && record.legacyType !== 'Training') {
      if (!['archived', 'closed_call'].includes(status)) return '';
      const current = isFunding(record) ? ` · <a href="${escapeHtml(criteriaHref({...FUNDING_CRITERIA, status:STATUS_LABELS.open_call}))}">Bekijk open subsidies en calls</a>` : '';
      return `<p><strong>${status === 'closed_call' ? 'Aanvraag gesloten' : 'Gearchiveerd'}</strong>${isFunding(record) ? ' · ' + practicalDates(record) : ''}${current}</p>`;
    }
    const end = validDate(record.endDate);
    const archived = status === 'archived';
    if (!archived && record.trainingDetails?.startDates?.length) return `<p class="training-notice">${practicalDates(record)}</p>`;
    if (!end && !archived) return '';
    let label = 'Deze scholing is gearchiveerd.';
    const today = todayInNetherlands();
    if (end && (end <= today || !archived)) {
      const prefix = archived ? 'Afgelopen op' : record.startDate === end ? 'Bijeenkomst op' : 'Laatste bijeenkomst op';
      const day = new Intl.DateTimeFormat('nl-NL', {day:'numeric', month:'long', year:'numeric', timeZone:'UTC'}).format(new Date(end));
      label = `${prefix} <time datetime="${end}">${escapeHtml(day)}</time>`;
      if (end === today && !archived) {
        const phase = window.AtlasTime.meeting(window.AtlasTime.lastSession(record), Date.now());
        if (phase === 'ongoing') label += ' · nu bezig';
        if (phase === 'unknown') label += ' · eindtijd niet bevestigd';
      }
    }
    const href = criteriaHref({type:'Training', status:STATUS_LABELS.available, sector:(record.sectors || []).join(',')});
    const sector = record.sectors?.length === 1 ? record.sectors[0] : '';
    return `<p class="training-notice"><strong>${label}</strong> · <a href="${agendaHref(sector)}">Bekijk komende bijeenkomsten</a> · <a href="${escapeHtml(href)}">Direct beschikbare scholing</a></p>`;
  }
  function renderDetail(id) {
    const target = source.metadata?.recordRedirects?.[id];
    if (typeof target === 'string' && records.some(item => item.id === target)) {
      location.replace(`#item/${encodeURIComponent(target)}`);
      return;
    }
    const record = records.find(item => item.id === id);
    if (!record) {
      document.title = atlasTitle;
      main.innerHTML = `<section class="detail-missing"><h1>Niet gevonden</h1><p>Dit item staat niet in de huidige dataset.</p><a class="btn" href="#zoeken">Terug naar zoeken</a></section>`;
      return;
    }
    document.title = record.title + ' | ' + atlasTitle;
    const directoryReturn = lessonDirectoryReturn();
    const lastSearch = directoryReturn || sessionGet('atlas.lastSearch') || '#zoeken';
    const fromDirectory = lastSearch.startsWith('lesmateriaal/');
    const fromNewOffers = lastSearch.split('?')[0] === '#nieuw';
    const fromAgenda = lastSearch.split('?')[0] === '#agenda';
    const fromDoctorates = lastSearch.split('?')[0] === '#promotieplaatsen';
    const backLabel = fromDoctorates ? '← Terug naar promotieplaatsen' : fromAgenda ? '← Terug naar de agenda' : fromDirectory ? '← Terug naar uw lesselectie' : lastSearch.startsWith('#onderzoek') ? '← Terug naar Onderzoek doen of promoveren'
      : lastSearch.split('?')[0] === '#boeken' ? '← Terug naar uw boekenlijst' : fromNewOffers ? '← Terug naar Nieuw aanbod'
      : lastSearch === '#praktijkgids' ? '← Terug naar Hulp bij AI-vragen'
      : lastSearch.startsWith('#vergelijken?') ? 'Terug naar vergelijking' : '← Terug naar resultaten';
    const alternatives = (source.materialAlternatives?.[record.id] || []).filter(entry => publicRecordsById.has(entry.id));
    const alternativeIds = new Set(alternatives.map(entry => entry.id));
    const related = records.filter(item => item.id !== record.id && !alternativeIds.has(item.id))
      .map(item => ({ item, score: relationScore(record, item) }))
      .filter(candidate => candidate.score > 0)
      .sort((a, b) => b.score - a.score || relevance(b.item) - relevance(a.item))
      .slice(0, 4).map(candidate => candidate.item);
    const sources = officialSources(record);
    const funding = isFunding(record);
    const fundingAvailability = funding && record.availabilityText !== practicalDates(record, false)
      ? record.availabilityText : '';
    const materialDetail = record.offerCategory === 'materials' && effectiveStatus(record) === 'available' && sources.length;
    const summary = materialDetail && record.description ? cardSummary(record) : '';
    const keyFacts = materialDetail ? [record.subtype, (record.sectors || []).join(', '),
      record.sourceMinutes && `${record.sourceMinutes} minuten`].filter(Boolean).join(' · ') : record.trainingDetails?.participation || bookIdentityLine(record);
    const practical = materialDetail && record.availabilityText !== record.description ? record.availabilityText : '';
    const lessonOptions = alternatives.length ? `<details class="lesson-options"><summary>Vergelijkbaar lesmateriaal (${alternatives.length})</summary><ul>${alternatives.map(entry => `<li><a href="#item/${encodeURIComponent(entry.id)}">${escapeHtml(publicRecordsById.get(entry.id).title)}</a><p>${escapeHtml(entry.match)}</p></li>`).join('')}</ul></details>` : '';
    const description = summary ? record.description.trim().slice(summary.length).trim() : factValue(record.description);
    const factRows = offerFacts(record).filter(([label]) => !funding || label !== 'Beschikbaarheid');
    if (record.sourceMinutes) factRows.push(['Duur van het materiaal bij de maker', record.sourceMinutes + ' minuten']);
    const applicants = funding && fundingApplicants(record);
    const amount = funding && fundingAmount(record);
    const sourceLinks = `<h3>Officiële bronnen</h3>${sources.length ? `<div class="source-actions">${sources.map((sourceItem, index) => `<a class="btn ${index ? 'secondary' : ''}" href="${escapeHtml(sourceItem.url)}"${sourceUsage(record)} target="_blank" rel="noopener noreferrer">${escapeHtml(sourceItem.label || 'Officiële bron')} ↗</a>`).join('')}</div>` : '<p class="source-warning">Voor dit record is nog geen officiële bron vastgelegd.</p>'}`;
    const lesson = hasAvailableLesson(record) && lessonStartBody(record);
    let materialAction = '';
    if (record.recordType === 'training' && effectiveStatus(record) === 'available' && sources.length) {
      materialAction = `<div class="detail-maker-links">${cardSourceLink(record)}</div>`;
    } else if (materialDetail || lesson) {
      const first = sources[0];
      const download = sources.slice(1).find(item => /\b(?:pdf|lesbrief|knipblad|werkblad|leerlingblad)\b/i.test(item.label || '') || /\.pdf(?:[?#]|$)/i.test(item.url))
        || (lesson && sources.slice(1).find(item => item.url === record.lessonStart.sourceUrl));
      const actions = [first, download].filter(Boolean).map((item, index) =>
        `<a class="btn${index ? ' secondary' : ''}" href="${escapeHtml(item.url)}"${sourceUsage(record)} target="_blank" rel="noopener noreferrer">${escapeHtml(item.label || sourceActionLabel(record))} ↗</a>`).join(' ');
      materialAction = `<div class="detail-maker-links">${actions}</div>`;
      if (lesson) materialAction += `<a class="atlas-sheet-link" href="${escapeHtml(learnerSheetHref(record))}">Leerlingblad van de Atlas</a>`;
    }
    main.innerHTML = `<div${materialDetail ? ` data-atlas-material-detail="${escapeHtml(record.id)}"` : ''}>
      <header class="detail-hero"><div class="detail-hero-top"><span class="eyebrow">${escapeHtml(offerLabel(record))}</span>${commercialBadge(record)}</div><h1>${escapeHtml(record.title)}</h1>${availabilityNotice(record)}
        ${keyFacts ? `<p class="material-key-facts">${escapeHtml(keyFacts)}</p>` : ''}${summary ? `<p class="material-summary">${escapeHtml(summary)}</p>` : ''}${materialAction}
        ${practical ? `<p class="material-summary">${escapeHtml(practical)}</p>` : ''}${materialReuse(record, sources)}${lessonOptions}<p class="listing-notice">${LISTING_NOTICE}</p></header>
      <section class="detail-shell"><nav class="detail-nav" aria-label="Terugnavigatie"><a class="back-results" href="${escapeHtml(lastSearch)}">${backLabel}</a><span>Home / ${fromDoctorates ? 'Promotieplaatsen' : fromAgenda ? 'Agenda' : fromDirectory ? 'Lesgids' : fromNewOffers ? 'Nieuw aanbod' : lastSearch.startsWith('#onderzoek') ? 'Onderzoek' : 'Resultaten'} / ${escapeHtml(record.title)}</span></nav>
      <div class="detail-pick">${sheetPickMarkup(record)}<div class="picked-actions" data-detail-actions ${sheetPicks.size ? '' : 'hidden'}>${pickedActionLinks('detail')}</div></div>
      <div class="detail-layout"><article>
        ${funding ? `<section class="funding-conditions"><h2>Aanvraag en voorwaarden</h2><dl>
          <div><dt>Aanvragers</dt><dd>${escapeHtml(applicants)}</dd></div>
          ${record.eligibility && record.eligibility !== applicants ? `<div><dt>Wie komt in aanmerking?</dt><dd>${escapeHtml(record.eligibility)}</dd></div>` : ''}
          <div><dt>Indiening</dt><dd>${escapeHtml(displayStatus(record))} · ${practicalDates(record)}</dd></div>
          ${amount ? `<div><dt>Bedrag</dt><dd>${escapeHtml(amount)}</dd></div>` : ''}
          </dl>${fundingAvailability ? `<h3>Praktisch en beschikbaarheid</h3><p>${escapeHtml(fundingAvailability)}</p>` : ''}
          ${sourceLinks}</section>` : ''}
        ${lesson ? `<section class="lesson-starts lesson-detail"><h2>Lesstart voor de klas</h2>
          <p class="lesson-level">${escapeHtml(record.lessonStart.level)}</p><h3>${escapeHtml(record.lessonStart.question)}</h3>${lesson}</section>` : ''}
        ${description ? `<h2>Feitelijke beschrijving</h2><p>${escapeHtml(description)}</p>` : ''}
        <h2>Doel en gebruik</h2><p>${escapeHtml(factValue(record.purpose))}</p>
        ${recordContextMarkup(record, funding || materialDetail ? '' : record.availabilityText)}
        <h2>Onderwerpen</h2>${recordThemes(record).length ? `<div class="detail-themes">${recordThemes(record).map(theme => `<a href="#zoeken?theme=${encodeURIComponent(theme)}">${escapeHtml(theme)}</a>`).join('')}</div>` : '<p>Niet vastgesteld</p>'}
        ${!funding ? `<h2>Voorwaarden</h2><p>${escapeHtml(factValue(record.eligibility))}</p>` : ''}
        ${commercialDetails(record)}
        ${related.length ? `<h2>Gerelateerd aanbod</h2><p class="section-intro">Inhoudelijk verbonden via onderwerp, sector, doelgroep, aanbieder of soort aanbod.</p><div class="related-cards">${related.map(item => simpleCard(item)).join('')}</div>` : ''}
      </article><aside class="detail-facts"><h2>In één oogopslag</h2><dl>${factRows.map(([label, value]) => `<div><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(value)}</dd></div>`).join('')}</dl>
        ${funding ? '' : sourceLinks}
        ${sources.length ? '<button class="btn secondary copy-citation" type="button" data-copy-citation>Kopieer bronvermelding</button><div id="citation-fallback" hidden><label for="source-citation">Bronvermelding om te kopiëren</label><textarea id="source-citation" rows="8" readonly></textarea></div>' : ''}
        <button class="btn secondary share-item" type="button" data-share-item>Deel dit item</button>
        <input type="url" aria-label="Vaste link naar deze kaart" data-item-url readonly hidden>
        ${record.offerCategory === 'materials' ? `<a href="aanbod/${encodeURIComponent(record.id)}/#delen">Deellinks voor LinkedIn en WhatsApp</a>` : ''}
        <p id="detail-feedback" class="action-feedback" aria-live="polite"></p>
        <aside class="item-contribution"><h3>Klopt deze informatie nog?</h3><p>Help mee met een correctie of aanvulling.</p><a class="btn secondary" href="#bijdragen?item=${encodeURIComponent(record.id)}">Fout of aanvulling doorgeven</a></aside>
      </aside></div></section></div>`;
    const pick = document.querySelector('.detail-pick input');
    if (pick) {
      const actions = document.querySelector('[data-detail-actions]');
      pick.onchange = () => {
        updateSheetPick(pick);
        actions.hidden = !sheetPicks.size;
        actions.innerHTML = pickedActionLinks('detail');
      };
      actions.onclick = event => {
        if (event.target.closest('a') && isResultRoute(lastSearch)) sessionSet('atlas.compareSearch', lastSearch);
      };
    }
    if (lesson) bindLessonCopy(main);
    if (materialDetail) window.dispatchEvent?.(new Event('atlas-material-detail'));
    const back = document.querySelector('.back-results');
    back.onclick = () => { if (!fromDirectory) sessionSet('atlas.restoreResults', lastSearch); };
    if (directoryReturn) main.querySelectorAll('a[href^="#leerlingblad?"]').forEach(link =>
      link.addEventListener('click', () => sessionSet('atlas.lastSearch', directoryReturn)));
    document.querySelectorAll('.related-cards a[href^="#item/"], .lesson-options a[href^="#item/"]').forEach(link => link.onclick = () => sessionSet('atlas.lastSearch', lastSearch));
    const copy = document.querySelector('[data-copy-citation]');
    if (copy) copy.onclick = () => copySourceCitation(record);
    const shareButton = document.querySelector('[data-share-item]');
    shareButton.onclick = async () => {
      const feedback = document.querySelector('#detail-feedback');
      const field = document.querySelector('[data-item-url]');
      const url = publicItemUrl(record);
      if (navigator.share) {
        try {
          await navigator.share({ title: record.title, text: record.description || record.title, url });
          return;
        } catch (error) {
          if (error?.name === 'AbortError' || !shareButton.isConnected) return;
        }
      }
      await copyTextWithFallback(shareButton, url, feedback, field,
        'Link gekopieerd.', 'Kopieer de geselecteerde link naar deze kaart.');
    };
  }

  function relationScore(sourceRecord, candidate) {
    let score = 0;
    const relationships = Array.isArray(sourceRecord.relationships) ? sourceRecord.relationships : [];
    const explicit = new Set([...(sourceRecord.relatedIds || []), ...relationships.map(item => item.targetId).filter(Boolean)]);
    if (explicit.has(candidate.id)) score += 20;
    if (sourceRecord.providerName && sourceRecord.providerName === candidate.providerName) score += 6;
    score += recordThemes(sourceRecord).filter(theme => recordThemes(candidate).includes(theme)).length * 5;
    score += (sourceRecord.keywords || []).filter(keyword => (candidate.keywords || []).some(other => normalize(other) === normalize(keyword))).length * 3;
    score += (sourceRecord.sectors || []).filter(sector => (candidate.sectors || []).includes(sector)).length;
    score += (sourceRecord.audiences || []).filter(audience => (candidate.audiences || []).includes(audience)).length;
    if (typeLabel(sourceRecord) === typeLabel(candidate)) score += 1;
    return score;
  }

  function suggestionData(query) {
    const normalized = normalize(query);
    if (normalized.length < 2) return [];
    const lesson = lessonDestination(query, explicitQueryBase(state));
    if (lesson) return [{label:'Lesgids', items:[{label:'Zoek passende lessen', meta:'Controleer tijd en voorwaarden', href:lesson.href + '&toon=resultaten'}]}];
    const criteria = criteriaForQuery(query);
    const matching = sortByRelevance(recordsForCriteria(criteria), criteria);
    const collection = (label, next, selectedKey) => {
      keepOrigins(next, inferredChoices(next).filter(([key]) => key !== selectedKey));
      const count = recordsForCriteria(next).length;
      return { label, count, meta: `${count} ${count === 1 ? 'resultaat' : 'resultaten'}`, href: criteriaHref(next) };
    };
    const themes = themeOptions()
      .filter(theme => normalize(theme).includes(normalized) || (THEME_RULES[theme] || []).some(term => normalize(term).includes(normalized) || phrasePresent(normalized, term)))
      .map(theme => collection(theme, { ...criteria, theme }, 'theme'))
      .filter(item => item.count > 0).sort((a, b) => b.count - a.count).slice(0, 3);
    const organizations = [...new Set(matching.map(record => record.providerName).filter(Boolean))]
      .filter(name => normalize(name).includes(normalized) || matching.filter(record => record.providerName === name).length > 1)
      .map(name => collection(name, { ...criteria, organization: name }, 'organization'))
      .filter(item => item.count > 0).slice(0, 4);
    const sections = [];
    const bookGroups = {boek:'', boeken:'', boekenlijst:'', studieboeken:'study', leesboeken:'reading', handboeken:'practice', praktijkboeken:'practice'};
    if (Object.hasOwn(bookGroups, normalized) && activeFilters(explicitQueryBase(criteria)).every(([key, choices]) => key === 'sector' && choices.length === 1)) {
      sections.push({label:'Boeken', items:[{label:'Boeken en materialen', meta:'Zoek op titel, auteur of ISBN', href:booksHref('', criteria.sector, bookGroups[normalized])}]});
    }
    if (!activeFilters(explicitQueryBase(criteria)).length) {
      const papers = matchingPapers(query).slice(0, 4);
      if (papers.length) sections.push({label:'Papers', items:papers.map(paper => ({
        label:paper.title, meta:paper.source, href:paperUrl(paper.url), external:true
      }))});
    }
    const guidance = teacherRoutes(query, criteria);
    if (guidance.length) sections.push({label:'Verder met uw vraag', items:guidance});
    if (papersQuery(query)) sections.push({label:'Onderzoek', items:[{label:'Papers over AI en onderwijs', meta:'Nieuwste publicaties uit de gevolgde bronnen', href:'#papers'}]});
    if (researchQuery(query)) {
      sections.push({ label: 'Praktijkvraag', items: [
        {label:'Open promotieplaatsen', meta:'Kies land en onderwerp', href:'#promotieplaatsen'},
        {label:'Onderzoek doen of promoveren', meta:'Promotieplaatsen en praktijkonderzoek', href:stateHref().replace('#zoeken', '#onderzoek')}] });
    }
    if (teamTrialQuery(query)) sections.push({ label: 'Zelf aan de slag', items: [
      { label: 'Teamproef met AI', meta: 'Proefkaart voor het teamoverleg', href: '#teamproef' }
    ] });
    const assessmentTool = assessmentToolLink(query);
    if (assessmentTool) sections.push({ label: 'Zelf aan de slag', items: [assessmentTool] });
    if (themes.length) sections.push({ label: 'Onderwerpen', items: themes });
    if (organizations.length) sections.push({ label: 'Aanbieders', items: organizations });
    const definitions = [
      ['Praktisch aanbod', ['Handreiking', 'Hulpmiddel', 'Voorziening', 'Training']],
      ['Wetgeving', ['Wetgeving']], ['Subsidies', ['Subsidie', 'Subsidie of call']],
      ['Praktijkvoorbeelden', ['Praktijkvoorbeeld']], ['Pilots', ['Pilot']]
    ];
    definitions.forEach(([label, types]) => {
      const items = matching.filter(record => types.includes(typeLabel(record))).slice(0, label === 'Praktisch aanbod' ? 4 : 3);
      if (items.length) sections.push({ label, items: items.map(record => ({ label: record.title, meta: record.providerName, href: `#item/${encodeURIComponent(record.id)}` })) });
    });
    return sections.slice(0, 6);
  }
  // Only edits and deliberate selections count here. Never infer them from the
  // profile, a shared URL, a restored page or the filters a query generates.
  const editedSearchFields = new WeakSet();
  const searchOutcomes = new WeakMap();
  function tryMeasure(action) {
    try { return action(); } catch { /* Optional reporting must not disrupt search. */ }
  }
  function countFilterChoice(event, key, value) {
    const categories = {audience:'doelgroep', sector:'sector', theme:'thema', type:'type', scholingsvorm:'scholing'};
    if (event?.isTrusted && value && Object.hasOwn(categories, key)) {
      tryMeasure(() => window.AtlasInteresse?.keuze(categories[key], value));
    }
  }
  // Paper results can arrive later. Tie the callback to the rendered heading
  // so another search, filter change or navigation cannot inherit its outcome.
  function reportSearchOutcome(heading) {
    const report = searchOutcomes.get(heading);
    if (!report) return;
    const result = heading.hasAttribute('data-atlas-search-hits') ? 'treffers'
      : heading.hasAttribute('data-atlas-empty-search') ? 'leeg' : null;
    if (!result) return;
    searchOutcomes.delete(heading);
    tryMeasure(() => report(result));
  }
  function bindSearchForm() {
    const form = document.querySelector('.atlas-search');
    const input = form.querySelector('input');
    const suggestions = form.querySelector('.suggestions');
    const keepSearchVisible = () => {
      if (document.activeElement !== input) return;
      const top = form.getBoundingClientRect().top;
      const headerBottom = document.querySelector('.site-header')?.getBoundingClientRect().bottom || 0;
      if (top < headerBottom) scrollBy({ top: top - headerBottom, behavior: 'instant' });
    };
    input.onfocus = () => requestAnimationFrame(keepSearchVisible);
    form.onsubmit = event => {
      event.preventDefault();
      closeSuggestions();
      const report = editedSearchFields.delete(input) && event.isTrusted && input.value.trim()
        ? tryMeasure(() => window.AtlasInteresse?.zoek(input.value)) : null;
      const direct = () => tryMeasure(() => report?.('direct'));
      const lesson = lessonDestination(input.value, explicitQueryBase(state));
      if (lesson) { direct(); location.href = lesson.href + '&toon=resultaten'; return; }
      if (teamTrialQuery(input.value)) { direct(); location.hash = '#teamproef'; return; }
      const assessmentTool = assessmentToolLink(input.value);
      if (assessmentTool) { direct(); location.hash = assessmentTool.href; return; }
      if (input.value.trim() && ['#home', ''].includes(location.hash)) state.sort = 'relevant';
      const requested = window.AtlasSearch.queryRequirements(input.value);
      applyNaturalQuery(input.value);
      setUrl();
      input.value = state.q || '';
      const heading = document.querySelector('.result-head h2');
      const result = report && heading?.closest('.result-head');
      if (result) {
        searchOutcomes.set(result, report);
        reportSearchOutcome(result);
      }
      const conflicts = ['language', 'cost'].filter(key => requested[key] && !values(key).includes(requested[key]));
      if (heading && conflicts.length) {
        const notice = document.createElement('p');
        notice.id = 'filter-conflict';
        notice.textContent = 'Uw zoektekst wijkt af van uw filters. De gekozen filters blijven gelden voor ' +
          conflicts.map(key => key === 'language' ? 'taal' : 'kosten').join(' en ') + '.';
        heading.closest('header').after(notice);
        heading.setAttribute('aria-describedby', notice.id);
      }
      heading?.focus();
    };
    let suggestionRevision = 0;
    input.oninput = event => {
      if (event?.isTrusted) editedSearchFields.add(input);
      else editedSearchFields.delete(input);
      clearTimeout(debounceTimer);
      const revision = ++suggestionRevision;
      const query = input.value;
      debounceTimer = setTimeout(() => {
        function draw() {
          const sections = suggestionData(input.value);
          suggestions.hidden = !sections.length;
          input.setAttribute('aria-expanded', String(!suggestions.hidden));
          suggestions.innerHTML = sections.map(section => `<section><h2>${escapeHtml(section.label)}</h2>${section.items.map(item => `<a href="${escapeHtml(item.href)}"${item.external ? paperUsage(item.href) + ' target="_blank" rel="noopener noreferrer"' : ''}><span>${escapeHtml(item.label)}</span>${item.meta ? `<small>${escapeHtml(item.meta)}</small>` : ''}</a>`).join('')}</section>`).join('');
          keepSearchVisible();
        }
        draw();
        if (!lastPaperEdition && paperQuery(query) && !activeFilters(explicitQueryBase(state)).length) {
          requestPaperEdition().then(() => {
            if (document.activeElement === input && revision === suggestionRevision && matchingPapers(query).length) draw();
          }).catch(() => { /* Keep the catalogue suggestions. */ });
        }
      }, 150);
    };
    suggestions.onclick = event => {
      if (event.target.closest('a[href^="#"]:not([href^="#zoeken"])')) {
        sessionSet('atlas.lastSearch', criteriaHref(criteriaForQuery(input.value)));
      }
    };
    const closeSuggestions = () => { suggestionRevision++; clearTimeout(debounceTimer); suggestions.hidden = true; input.setAttribute('aria-expanded', 'false'); };
    input.onkeydown = event => {
      if (event.key === 'Escape') closeSuggestions();
      if (event.key === 'ArrowDown' && !suggestions.hidden) {
        const first = suggestions.querySelector('a');
        if (first) { event.preventDefault(); first.focus(); }
      }
    };
    suggestions.onkeydown = event => {
      const links = [...suggestions.querySelectorAll('a')];
      const index = links.indexOf(document.activeElement);
      if (event.key === 'Escape') { closeSuggestions(); input.focus(); }
      if (['ArrowDown', 'ArrowUp'].includes(event.key) && index >= 0) {
        event.preventDefault();
        links[(index + (event.key === 'ArrowDown' ? 1 : -1) + links.length) % links.length].focus();
      }
    };
    form.onfocusout = () => setTimeout(() => { if (!form.contains(document.activeElement)) closeSuggestions(); }, 0);
  }
  function profileNavigation(home) {
    const profile = readProfile();
    const selected = Object.entries(profile).filter(([, value]) => value);
    if (!selected.length) return temporaryProfile ? '<p role="status">Uw profiel is voor deze pagina gewist. De browser gaf geen toegang tot de opgeslagen voorkeuren.</p>' : '';
    const active = selected.every(([key, value]) => state[key] === value);
    const label = [...profile.audience.split(',').filter(Boolean).map(personaLabel), profile.sector, profile.vak].filter(Boolean).join(' · ');
    return `<aside class="persona-indicator" aria-label="Mijn profiel">
      ${active ? `<span>Uw profiel <strong>${escapeHtml(label)}</strong></span>` : '<a href="#home">Bekijk mijn aanbod</a>'}
      ${activeFilters(state).length ? `<a href="${escapeHtml(criteriaHref({q: state.q}))}">Doorzoek de hele Atlas</a>` : ''}
      <a href="#mijn-atlas">Profiel wijzigen</a>
      ${home ? '<button class="persona-clear" type="button">Wis mijn profiel</button>' : ''}
      ${temporaryProfile ? '<span role="status">Dit profiel geldt zolang deze pagina open is. De browser kon uw keuzes niet bewaren.</span>' : ''}</aside>`;
  }
  function clearProfile() {
    saveProfile(profileCriteria(null));
    if (location.hash === '#home' || !location.hash) {
      renderHome();
      main.querySelector('.result-head h2')?.focus({preventScroll:true});
    } else location.hash = 'home';
  }
  function renderProfile() {
    const profile = readProfile();
    const roles = profile.audience.split(',');
    main.innerHTML = `<article class="personal-page profile-page"><header class="page-intro"><h1 tabindex="-1">Mijn profiel</h1>
      <p>Kies welk aanbod u op de startpagina wilt zien. U hebt geen account nodig. Deze browser bewaart uw keuzes op dit apparaat.</p></header>
      <form id="profile-form"><fieldset><legend>Voor welke rol zoekt u aanbod?</legend>
      <p>Kies eventueel meerdere rollen. Aanbod voor één van uw rollen telt mee.</p>
      <div class="profile-roles">${PROFILE_ROLES.map(role => `<label><input type="checkbox" name="profile-role" value="${escapeHtml(role)}"${roles.includes(role) ? ' checked' : ''}> ${escapeHtml(personaLabel(role))}</label>`).join('')}</div></fieldset>
      <div class="profile-fields"><div><label for="profile-sector">Onderwijssector</label>
      <select id="profile-sector"><option value="">Alle sectoren</option>${SECTORS.map(sector => `<option value="${escapeHtml(sector)}"${profile.sector === sector ? ' selected' : ''}>${escapeHtml(SECTOR_NAMES[sector] ? sector + ' · ' + SECTOR_NAMES[sector] : sector)}</option>`).join('')}</select></div>
      <div>${subjectInput('profile-subject', profile.vak, true)}</div></div>
      <p class="profile-count" role="status"></p><div class="profile-actions"><button class="btn" type="submit">Bewaar mijn profiel</button>
      <a href="#zoeken">Doorzoek de hele Atlas</a>${Object.values(profile).some(Boolean) ? '<button class="btn secondary" type="button" data-profile-clear>Wis mijn profiel</button>' : ''}</div>
      </form></article>`;
    const form = main.querySelector('#profile-form');
    const choices = () => profileCriteria({
      audience: [...form.querySelectorAll('input[name="profile-role"]')].filter(input => input.checked).map(input => input.value).join(','),
      sector: form.querySelector('#profile-sector').value,
      vak: form.querySelector('#profile-subject').value
    });
    const preview = () => {
      const selected = choices();
      const count = recordsForCriteria(selected).length;
      const sheetCount = matchingWorksheetRoutes(selected).length;
      form.querySelector('.profile-count').textContent = count || sheetCount ? matchesLabel(count, sheetCount) + ' bij uw keuzes.' : 'Geen passend aanbod. Probeer een andere rol, sector of vak.';
      form.querySelector('button[type="submit"]').disabled = !Object.values(selected).some(Boolean);
    };
    form.oninput = preview;
    form.onsubmit = event => {
      event.preventDefault();
      const selected = choices();
      if (!Object.values(selected).some(Boolean)) return;
      saveProfile(selected);
      location.hash = 'home';
    };
    const clear = form.querySelector('[data-profile-clear]');
    if (clear) clear.onclick = clearProfile;
    preview();
  }

  function contributionPrompt() {
    return `<aside class="contribution-prompt" aria-label="Help de atlas verbeteren"><div><h2>Help de Atlas verder</h2><p>Kent u relevant aanbod? Ziet u een fout of kan de website prettiger werken? Geef het door via de vaste bijdrageroute.</p></div><a class="btn" href="#bijdragen">Bijdragen &amp; feedback <span aria-hidden="true">→</span></a></aside>`;
  }
  const CONTRIBUTION_EMAIL = 'evac.m.willems@proton.me';
  function contributionFormUrl(kind, record = null) {
    const params = new URLSearchParams({ soort: kind });
    if (kind === 'correction' && record) params.set('item', record.id);
    return `https://ai-onderwijs-atlas-inzenden.ecmw.chatgpt.site/?${params}`;
  }
  function renderContribute() {
    const params = new URLSearchParams(location.hash.split('?')[1] || '');
    const record = records.find(item => item.id === params.get('item'));
    main.innerHTML = `<section class="contribute-page"><header class="page-intro"><h1>Bijdragen &amp; feedback</h1><p>Stel lesmateriaal of ander aanbod voor, geef een correctie door of deel feedback over de website.</p><p class="contribution-notice">U kunt zonder account een formulier invullen. Lukt het invullen niet? Mail naar <a href="mailto:${CONTRIBUTION_EMAIL}">${CONTRIBUTION_EMAIL}</a>.</p>${record ? `<p class="contribution-context">Het correctieformulier bevat alvast de link naar <a href="#item/${escapeHtml(record.id)}">${escapeHtml(record.title)}</a>.</p>` : ''}</header>
      <div class="contribute-options">
        <article><h2>Lesmateriaal voorstellen</h2><p>Deel de link naar een les, werkblad of oefening en vermeld voor wie het bedoeld is en hoe een docent het kan inzetten.</p><a class="btn" data-contribution="material" href="${escapeHtml(contributionFormUrl('material'))}">Voorstel voor lesmateriaal indienen</a></article>
        <article><h2>Ander aanbod voorstellen</h2><p>Kent u een handreiking, training, organisatie, voorziening, subsidie of praktijkvoorbeeld dat ontbreekt? Voeg de officiële bron en een korte feitelijke beschrijving toe.</p><a class="btn" data-contribution="addition" href="${escapeHtml(contributionFormUrl('addition'))}">Voorstel voor ander aanbod indienen</a></article>
        <article><h2>Fout of aanvulling doorgeven</h2><p>Klopt een titel, beschrijving, status, deadline of bron niet meer? Vermeld wat er moet veranderen, met een onderbouwende bron.</p><a class="btn secondary" data-contribution="correction" href="${escapeHtml(contributionFormUrl('correction', record))}">Correctie indienen</a></article>
        <article><h2>Feedback op de website</h2><p>Lukt zoeken niet goed, werkt een knop niet of kan iets duidelijker? Beschrijf wat u probeerde en wat u verwachtte.</p><a class="btn secondary" data-contribution="feedback" href="${escapeHtml(contributionFormUrl('feedback'))}">Feedback indienen</a></article>
      </div>
      <aside class="source-policy"><h2>Wat gebeurt er met uw bijdrage?</h2><p>De redactie ontvangt uw inzending in een besloten wachtrij. Zij controleert de bron en beoordeelt lesmateriaal op inhoud en bruikbaarheid voor de doelgroep. Deel alleen informatie die nodig is om uw bijdrage te beoordelen.</p></aside></section>`;
  }
  function currentSearchLabel() {
    const parts = [state.q && `‘${state.q}’`, ...FILTER_KEYS.flatMap(key => values(key).map(value => filterOptionLabel(key, value)))].filter(Boolean);
    return parts.slice(0, 4).join(' · ') || 'Alle aanbod';
  }
  function setActionFeedback(message) {
    const feedback = document.querySelector('#action-feedback');
    if (feedback) feedback.textContent = message;
  }
  async function shareCurrentSelection(text = `Bekijk deze selectie: ${currentSearchLabel()}`, url = location.href, label = 'deze selectie') {
    const shareData = { title: 'AI & Onderwijs Atlas Nederland', text, url };
    try {
      if (navigator.share) await navigator.share(shareData);
      else if (navigator.clipboard) { await navigator.clipboard.writeText(url); setActionFeedback(`Link naar ${label} gekopieerd.`); }
      else setActionFeedback(`Kopieer de URL uit de adresbalk om ${label} te delen.`);
    } catch (error) {
      if (error?.name !== 'AbortError') setActionFeedback('Delen lukte niet. Kopieer de URL uit de adresbalk.');
    }
  }
  function completePaperSearch(panel, announceSearch) {
    const pending = panel.querySelector('[data-pending-papers]');
    if (!pending) return;
    const heading = panel.querySelector('.result-head');
    const hadHits = heading.hasAttribute('data-atlas-search-hits');
    const content = panel.querySelector('.results-content');
    const updateHeading = () => {
      heading.querySelector('h2').textContent = resultCountLabel + ` voor ‘${state.q}’`;
    };
    requestPaperEdition().then(() => {
      if (!pending.isConnected) return;
      const papers = matchingPapers(state.q);
      if (!papers.length) {
        pending.remove();
        if (!hadHits) {
          content.hidden = false;
          updateHeading();
          heading.setAttribute('data-atlas-empty-search', '');
          reportSearchOutcome(heading);
          if (announceSearch) window.dispatchEvent?.(new Event('atlas-empty-search'));
        }
        return;
      }
      resultCountLabel = withPaperCount(papers.length, hadHits ? resultCountLabel : '');
      updateHeading();
      heading.setAttribute('data-atlas-search-hits', '');
      reportSearchOutcome(heading);
      if (!hadHits && announceSearch) window.dispatchEvent?.(new Event('atlas-search-results'));
      const apply = document.querySelector('.apply');
      if (apply) apply.textContent = 'Toon ' + resultCountLabel;
      pending.outerHTML = paperResultsMarkup(papers);
    }).catch(() => {
      if (!pending.isConnected) return;
      if (!hadHits) {
        content.hidden = false;
        updateHeading();
      }
      pending.innerHTML = 'De papers konden niet worden doorzocht. <a href="#papers">Open de paperlijst om opnieuw te proberen.</a>';
    });
  }
  function bindResultsControls(announceSearch = true) {
    const panel = document.querySelector('#results-panel');
    if (!panel) return;
    completePaperSearch(panel, announceSearch);
    const clearProfileButton = panel.querySelector('.persona-clear');
    if (clearProfileButton) clearProfileButton.onclick = clearProfile;
    observeCardFacts();
    if (announceSearch && panel.querySelector('[data-atlas-empty-search]')) window.dispatchEvent?.(new Event('atlas-empty-search'));
    else if (announceSearch && panel.querySelector('[data-atlas-search-hits]')) window.dispatchEvent?.(new Event('atlas-search-results'));
    bindLessonCopy(panel);
    const list = panel.querySelector('[data-result-list]');
    panel.querySelectorAll('input[name="result-layout"]').forEach(input => input.onchange = () => {
      compactResults = input.value === 'list';
      sessionSet('atlas.resultLayout', input.value);
      list.classList.toggle('compact-results', compactResults);
      list.innerHTML = resultRecords.slice(0, list.children.length).map(catalogueResult).join('');
      bindResultsControls(false);
    });
    const more = panel.querySelector('[data-more-results]');
    if (more) more.onclick = () => {
      const first = list.children.length;
      const batch = resultRecords.slice(first, first + RESULT_BATCH);
      list.insertAdjacentHTML('beforeend', batch.map(catalogueResult).join(''));
      const shown = list.children.length;
      saveResultView({shown});
      panel.querySelector('[data-result-progress]').textContent = `${shown} van ${resultRecords.length} resultaten getoond`;
      more.hidden = shown === resultRecords.length;
      bindResultsControls(false);
      list.children[first]?.querySelector('h2 a')?.focus();
    };
    const pickedActions = panel.querySelector('[data-picked-actions]');
    const guide = panel.querySelector('[data-compare-guide]');
    function rememberResults(focusId = '', focusControl = '', route = location.hash || '#home') {
      const view = {shown: list?.children.length || RESULT_BATCH, y: scrollY, focusId, focusControl};
      saveReturnView(view, route);
      sessionSet('atlas.compareSearch', route);
      sessionSet('atlas.resultsScroll', scrollY);
    }
    if (pickedActions) pickedActions.onclick = event => {
      if (event.target.closest('a')) rememberResults();
    };
    if (guide) guide.onclick = () => rememberResults();
    function showPickedActions(input) {
      panel.querySelector('[data-inline-picks]')?.remove();
      if (!input || !sheetPicks.size) return;
      const links = input.closest('.offer-links');
      links.insertAdjacentHTML('beforeend', `<div class="picked-actions" data-inline-picks>${pickedActionLinks('inline')}</div>`);
      links.querySelector('[data-inline-picks]').onclick = event => {
        if (event.target.closest('a')) rememberResults(input.dataset.sheetPick, 'pick');
      };
    }
    const view = resultView();
    if (view.focusControl === 'pick' && !panel.querySelector('[data-inline-picks]')) {
      showPickedActions(resultFocusTarget(panel, view.focusId, 'pick'));
    }
    panel.querySelectorAll('[data-sheet-pick]').forEach(input => input.onchange = () => {
      updateSheetPick(input);
      pickedActions.hidden = !sheetPicks.size;
      pickedActions.innerHTML = pickedActionLinks('picked');
      showPickedActions(input);
      setActionFeedback(sheetPicks.size === 1 ? 'Eén vermelding gekozen. Kies nog een vermelding om te vergelijken.' : `${sheetPicks.size} vermeldingen gekozen.`);
    });
    const sector = panel.querySelector('#practice-sector');
    panel.querySelectorAll('a.practice-link,.practice-back a').forEach(link => {
      const target = link.classList.contains('practice-link') ? '[data-jump-results], #lesson-heading, #trial-entry-heading, #assessment-entry-heading, #funding-heading, #research-heading, .result-head h2' : '#practice-title';
      focusAfterNavigation(link, target);
    });
    const jump = panel.querySelector('[data-jump-results]');
    if (jump) jump.onclick = () => {
      const heading = panel.querySelector('.result-head h2');
      const headerBottom = document.querySelector('.site-header')?.getBoundingClientRect().bottom || 0;
      restoreCardFocus(heading, scrollY + heading.getBoundingClientRect().top - headerBottom - 12);
    };
    focusAfterNavigation(panel.querySelector('.lesson-shortcut a.btn'), '.result-head h2');
    panel.querySelectorAll('.empty a[href^="#zoeken"]').forEach(link => focusAfterNavigation(link, '.result-head h2'));
    if (sector) sector.onchange = event => {
      countFilterChoice(event, 'sector', sector.value);
      keepOrigins(state, inferredChoices(state).filter(([key]) => key !== 'sector'));
      state.sector = sector.value;
      if (['#home', ''].includes(location.hash)) state.sort = 'relevant';
      setUrl();
      document.querySelector('#practice-sector')?.focus({ preventScroll: true });
    };
    panel.querySelectorAll('[data-remove]').forEach(button => button.onclick = () => {
      const raw = button.dataset.remove;
      const separator = raw.indexOf('|');
      const key = raw.slice(0, separator), value = raw.slice(separator + 1);
      keepOrigins(state, inferredChoices(state).filter(([field, choice]) => field !== key || choice !== value));
      state[key] = serializeFilterValues(key, values(key).filter(item => item !== value));
      setUrl();
      panel.querySelector('.result-head h2')?.focus();
    });
    panel.querySelectorAll('[data-clear-query]').forEach(button => button.onclick = () => {
      state = {...explicitQueryBase(state), q:''};
      setUrl();
      panel.querySelector('.result-head h2')?.focus();
    });
    const queryInput = document.querySelector('.atlas-search input');
    const editQuery = panel.querySelector('[data-edit-query]');
    if (editQuery) editQuery.onclick = () => {
      queryInput.focus();
      queryInput.select();
    };
    panel.querySelectorAll('.clear-link').forEach(button => button.onclick = () => {
      state = { q: '', sort: 'relevant' };
      setUrl();
      queryInput.focus();
    });
    const sort = panel.querySelector('#sort');
    if (sort) sort.onchange = event => { state.sort = event.target.value; setUrl(); document.querySelector('#sort')?.focus(); };
    const share = panel.querySelector('[data-share-selection]');
    if (share) share.onclick = () => shareCurrentSelection();
    const sheet = panel.querySelector('[data-meeting-sheet]');
    if (sheet) sheet.onclick = () => rememberResults('', '', stateHref());
    panel.querySelectorAll('[data-question-route]').forEach(link => link.onclick = () => sessionSet('atlas.lastSearch', stateHref()));
    panel.querySelectorAll('[data-result-list] [data-record-id] a[href^="#item/"]').forEach(link => link.onclick = () => {
      rememberResults(link.closest('[data-record-id]').dataset.recordId, link.closest('h2') ? 'title' : 'details');
    });
  }
  function updateFacetOptions(block) {
    const options = block.querySelector('.facet-options');
    const query = normalize(block.querySelector('.facet-search')?.value || '');
    options.classList.toggle('searching', Boolean(query));
    let visible = 0;
    let matches = 0;
    let canExpand = false;
    for (const label of options.children) {
      const input = label.querySelector('input');
      const matchesName = !query || normalize(label.dataset.facetOption).includes(query);
      if (!input.disabled && matchesName) matches++;
      label.hidden = input.disabled || (!matchesName && !input.checked);
      if (!label.hidden) {
        visible++;
        if (visible > 8 && !input.checked) canExpand = true;
      }
    }
    const more = block.querySelector('.facet-more');
    if (more) more.hidden = Boolean(query) || !canExpand;
    const empty = block.querySelector('.facet-empty');
    empty.textContent = query ? 'Geen passende aanbieder gevonden.' : 'Geen opties bij deze selectie.';
    empty.hidden = matches > 0;
  }
  function bindFacetLists() {
    document.querySelectorAll('.facet-more').forEach(button => button.onclick = () => {
      const options = button.previousElementSibling;
      const nextOption = !options.classList.contains('expanded') &&
        [...options.querySelectorAll('input:enabled')].find(input => !input.getClientRects().length);
      const expanded = options.classList.toggle('expanded');
      button.textContent = expanded ? 'Toon minder' : 'Toon meer';
      button.setAttribute('aria-expanded', String(expanded));
      if (nextOption) nextOption.focus();
    });
    document.querySelectorAll('[data-facet-block="organization"] .facet-search').forEach(input => input.oninput = () => {
      updateFacetOptions(input.closest('[data-facet-block]'));
    });
  }
  function bindSearchPage() {
    bindSearchForm();
    const panel = document.querySelector('#filters');
    panel.onchange = event => {
      const input = event.target;
      const key = input.dataset.facet;
      if (!key) return;
      const selected = new Set(values(key));
      if (input.checked && !selected.has(input.value)) countFilterChoice(event, key, input.value);
      if (input.checked) selected.add(input.value);
      else selected.delete(input.value);
      keepOrigins(state, inferredChoices(state).filter(([field, value]) => field !== key || value !== input.value));
      state[key] = serializeFilterValues(key, [...selected]); setUrl();
    };
    const subjectForm = panel.querySelector('.subject-filter');
    const subjectInput = subjectForm.querySelector('input');
    subjectForm.onsubmit = event => { event.preventDefault(); applySubject(subjectInput); };
    bindFacetLists();
    panel.querySelector('.clear').onclick = () => { subjectInput.value = ''; state = { q: state.q, sort: state.sort }; setUrl(); };
    bindFilterDrawer(panel, document.querySelector('.mobile-filter'));
    bindResultsControls();
  }
  const narrowCatalogue = matchMedia('(width < 768px)');
  function bindFilterDrawer(panel, opener) {
    const closer = panel.querySelector('.close');
    const closePanel = () => {
      panel.classList.remove('open');
      panel.removeAttribute('role');
      panel.removeAttribute('aria-modal');
      document.body.classList.remove('locked');
      opener.setAttribute('aria-expanded', 'false');
    };
    opener.onclick = () => {
      panel.classList.add('open');
      panel.setAttribute('role', 'dialog');
      panel.setAttribute('aria-modal', 'true');
      document.body.classList.add('locked');
      opener.setAttribute('aria-expanded', 'true');
      closer.focus();
    };
    closer.onclick = () => { closePanel(); opener.focus(); };
    panel.querySelector('.apply').onclick = () => {
      const subject = panel.querySelector('#subject-search');
      if (subject) applySubject(subject);
      closePanel();
      document.querySelector('.result-head h2')?.focus();
    };
    narrowCatalogue.onchange = event => {
      if (!event.matches && panel.classList.contains('open')) {
        closePanel();
        panel.querySelector('summary')?.focus();
      }
    };
    document.onkeydown = event => {
      if (event.key === 'Escape' && panel.classList.contains('open')) closer.onclick();
      if (event.key === 'Tab' && panel.classList.contains('open')) {
        const focusable = [...panel.querySelectorAll('button:not([disabled]),input:not([disabled]),summary,select,a[href]')].filter(element => element.offsetParent !== null);
        if (!focusable.length) return;
        const first = focusable[0], last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
    };
  }
  let lastFormHash = null;
  function route() {
    // Back/forward can replace an open mobile panel without invoking its close
    // button. Release scrolling and detached keyboard handlers before rendering.
    if (factDialog?.open) factDialog.close();
    document.body?.classList.remove('locked');
    document.querySelector('#filters')?.classList.remove('open');
    document.querySelector('.mobile-filter')?.setAttribute('aria-expanded', 'false');
    document.onkeydown = null;
    narrowCatalogue.onchange = null;
    clearTimeout(debounceTimer);
    if (window.ATLAS_STARTUP?.status === 'failed') { window.ATLAS_STARTUP.fail(); return; }
    const path = (location.hash.slice(1) || 'home').split('?')[0];
    refreshListing = undefined;
    if (!path.startsWith('item/')) document.title = atlasTitle;
    // One navigation may emit popstate and then hashchange after the first keystroke.
    const formRoute = ['notulen-controleren', 'ai-bij-mijn-opdracht', 'toetsafspraak', 'toolkeuze'].includes(path);
    if (formRoute && lastFormHash === location.hash && main.querySelector('.assessment-page')) return;
    lastFormHash = formRoute ? location.hash : null;
    if (path === 'pilotbesluit' && main.querySelector('.pilot-page')) return;
    document.querySelector('.site-header')?.classList.remove('open');
    document.querySelector('.menu')?.setAttribute('aria-expanded', 'false');
    const guides = {
      'mijn-atlas': renderProfile, agenda: renderAgenda, promotieplaatsen: renderDoctorates,
      'praktijkgids': renderPracticeGuide, 'wat-werkt': renderLearningEvidence,
      'toolkeuze': renderToolChoice, 'pilotbesluit': renderPilotDecision, 'regels-in-de-praktijk': renderPracticeRules,
      'notulen-controleren': renderMinutesCheck, 'ai-bij-mijn-opdracht': renderStudentAssignment,
      'mbo-examenmelding': renderMboExamReport, 'vermoeden-ai-gebruik': renderExamCases
    };
    if (Object.hasOwn(WORKSHEET_TEACHER_NOTES, path)) guides[path] = () => renderWorksheet(path);
    if (path === 'home' || (!Object.hasOwn(guides, path) && !['wegwijzer', 'nieuw', 'boeken', 'papers', 'zoeken', 'onderzoek', 'vergelijken', 'overlegblad', 'leerlingblad', 'toetsafspraak', 'teamproef', 'organisaties', 'mijn-atlas', 'bijdragen', 'over', 'beheer', 'wijzigingen', 'ecosysteem', 'dashboard', 'ik-zoek'].includes(path) && !path.startsWith('item/'))) renderHome();
    const focusedGuide = Object.hasOwn(guides, path) && guides[path]() === true;
    if (path === 'wegwijzer') { location.replace('#zoeken'); return; }
    const focusedNewOffer = path === 'nieuw' && renderNewOffers();
    if (path === 'papers') renderPapers();
    if (path === 'onderzoek') researchPage();
    const focusedBookGroup = path === 'boeken' && renderBooks();
    if (path === 'zoeken' || path === 'organisaties') {
      parseState();
      if (path === 'organisaties') state.type = 'Organisatie';
      const lesson = lessonDestination(state.q, state);
      if (lesson) { location.replace(lesson.href + '&toon=resultaten'); return; }
      renderSearch();
    }
    if (path === 'overlegblad') { parseState(); renderMeetingSheet(); }
    if (path === 'vergelijken') renderComparison();
    if (path === 'leerlingblad') renderLearnerSheet();
    if (path === 'toetsafspraak') renderAssessment();
    if (path === 'teamproef') renderTeamTrial();
    if (path.startsWith('item/')) renderDetail(decodeURIComponent(path.slice(5)));
    if (path === 'bijdragen') renderContribute();
    if (!['home', 'zoeken', 'organisaties'].includes(path)) observeCardFacts();
    if (fromPracticeGuide()) {
      const target = path === 'zoeken' ? '#zoeken?' : '#' + path + '?';
      focusAfterNavigation(main.querySelector('[data-guide-back]'), `.guide-routes a[href^="${CSS.escape(target)}"]`);
    }
    markNavigation(path);
    const updated = document.querySelector('[data-updated]'); if (updated) updated.textContent = source.metadata.updated || '';
    if (!['zoeken', 'organisaties'].includes(path) && !focusedBookGroup && !focusedNewOffer && !focusedGuide) {
      if (path.startsWith('item/') && new URLSearchParams(location.hash.split('?')[1]).get('actie') === 'vergelijken') {
        const pick = main.querySelector('.detail-pick input');
        if (pick) { pick.focus(); return; }
      }
      if (path === 'toetsafspraak' && new URLSearchParams(location.hash.split('?')[1]).get('vergelijk') === '1') {
        const summary = main.querySelector('.assessment-compare > summary');
        summary.scrollIntoView({block: 'center', behavior: 'instant'});
        restoreCardFocus(summary, scrollY);
        return;
      }
      scrollTo({ top: 0, behavior: 'instant' });
      const target = Object.hasOwn(guides, path) ? main.querySelector('h1') : path === 'onderzoek' ? document.querySelector('#research-heading') : path === 'papers' ? document.querySelector('#papers-heading') : main;
      (target || main).focus({ preventScroll: true });
    }
  }
  let lastCheck = Date.now();
  window.addEventListener?.('pageshow', refreshHomeSpotlight);
  window.addEventListener?.('beforeprint', () => {
    const list = document.querySelector('[data-result-list]');
    if (!list || list.children.length >= resultRecords.length) return;
    list.dataset.beforePrint = list.children.length;
    list.insertAdjacentHTML('beforeend', resultRecords.slice(list.children.length).map(record => simpleCard(record, true)).join(''));
  });
  window.addEventListener?.('afterprint', () => {
    const list = document.querySelector('[data-result-list]');
    if (!list?.dataset.beforePrint) return;
    while (list.children.length > Number(list.dataset.beforePrint)) list.lastElementChild.remove();
    delete list.dataset.beforePrint;
  });
  document.addEventListener?.('visibilitychange', () => { if (!document.hidden) refreshHomeSpotlight(); });
  function refreshAvailability(now) {
    const since = lastCheck;
    lastCheck = now;
    const previousDay = dutchCalendar.format(since);
    const today = dutchCalendar.format(now);
    todayCache = {checkedAt: now, value: today};
    if (main.querySelector('.agenda-page')) { refreshListing?.(); return; }
    const changed = record => effectiveStatus(record, previousDay, since) !== effectiveStatus(record, today, now);
    if (location.hash.startsWith('#item/')) {
      const id = decodeURIComponent(location.hash.slice(6).split('?')[0]);
      const record = publicRecordsById.get(id);
      if (!record) return;
      const phase = (day, stamp) => record.endDate === day && window.AtlasTime.meeting(window.AtlasTime.lastSession(record), stamp);
      if (changed(record) || phase(previousDay, since) !== phase(today, now) || (isFunding(record) && previousDay !== today)) {
        const link = document.activeElement?.getAttribute('href');
        renderDetail(id);
        if (link) main.querySelector(`a[href="${CSS.escape(link)}"]`)?.focus({preventScroll:true});
      }
    } else if (document.querySelector('.catalog-grid') &&
        records.some(record => (isFunding(record) || record.endDate) && changed(record))) updateSearchResults();
  }
  if (window.document) window.AtlasTime.watch(refreshAvailability);
  addEventListener('hashchange', route); addEventListener('popstate', route); route();
  window.ATLAS_STARTUP?.ready();
})();
