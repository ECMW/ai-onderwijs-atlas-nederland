(() => {
  'use strict';
  const normalize = value => String(value || '').normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  // These expressions describe one task. Matching "bron" in "broncode" and
  // "controleren" elsewhere on a card would give a different task.
  const SOURCE_CHECKS = [
    'broncontrole', 'bronnencontrole', 'bronverificatie', 'bronnenverificatie', 'broncheck', 'bronnencheck',
    'bron controleren', 'bronnen controleren', 'bron verifiëren', 'bronnen verifiëren',
    'bron checken', 'bronnen checken', 'bron natrekken', 'bronnen natrekken',
    'controle van bronnen', 'verificatie van bronnen', 'verifiëren van bronnen', 'controleren van bronnen',
    'bron verificatie', 'bron controle', 'bron check',
    'source check', 'source checking'
  ];
  const FACT_CHECKS = ['factchecken', 'feiten controleren', 'feiten checken', 'factchecking', 'factcheck', 'feitencheck'];
  const NEWS = ['nepnieuws', 'nepnieuwsbericht', 'nepnieuwsberichten', 'fake news', 'fakenews'];
  const MULTIPLE_CHOICE = ['meerkeuzevragen', 'meerkeuzevraag', 'multiplechoicevragen', 'multiplechoicevraag',
    'multiple choice vragen', 'multiple choice vraag'];
  // Compile the fixed phrases once. Never interpolate a visitor's input.
  // A lesson on fact-checking can use source checks, but the reverse would
  // include activities that only check facts, without any sources.
  const exactGroups = new Map([SOURCE_CHECKS, [...FACT_CHECKS, ...SOURCE_CHECKS], NEWS, MULTIPLE_CHOICE]
    .map(terms => [terms[0], new RegExp('(?:^| )(?:' + terms.map(normalize).join('|') + ')(?: |$)')]));
  const SYNONYMS = [
    SOURCE_CHECKS, NEWS, MULTIPLE_CHOICE,
    ['beeldcontrole', 'beeldverificatie', 'beeldcheck'],
    ['informatievaardigheden', 'informatievaardigheid'],
    ['examenreglement', 'examenreglementen', 'examenregels'],
    ['promotiebeurs', 'promotiebeurzen'],
    ['transcriberen', 'transcriptie', 'transcripties', 'transcribing'],
    ['dpia', 'gegevensbeschermingseffectbeoordeling', 'data protection impact assessment'],
    ['unplugged', 'zonder computer', 'zonder computers', 'zonder leerlinglaptop', 'zonder leerlinglaptops'],
    ['ecosysteem', 'ecosystemen'], ['beslisboom', 'beslisbomen'],
    ['deepfake', 'deepfakes', 'nepbeeld', 'nepbeelden'],
    ['bericht aan ouders', 'ouderbrief', 'oudermail'],
    ['werkblad', 'werkbladen', 'leerlingblad', 'knipblad'],
    ['ai literacy', 'ai geletterdheid', 'aigeletterdheid'], ['toetsen', 'toetsing', 'examinering'],
    ['lesontwerp', 'lesvoorbereiding', 'lesplanning', 'lesplan', 'lesplannen'],
    ['privacy', 'avg', 'persoonsgegevens'], ['ai wet', 'ai act', 'ai verordening'],
    ['veilige ai', 'ai werkplek', 'veilige omgeving'], ['subsidie', 'subsidies', 'financiering', 'call', 'calls', 'regeling'],
    ['beleid', 'beleidskader', 'richtlijn', 'voorbeeldbeleid'], ['training', 'trainingen', 'scholing', 'professionalisering', 'workshop', 'workshops', 'cursus', 'trainer', 'trainers'],
    ['tool', 'hulpmiddel', 'product', 'voorziening'], ['prompting', 'prompten', 'prompt'], ['boek', 'boeken', 'leesboek', 'studieboek', 'handboek']
  ];
  const QUERY_STOPWORDS = new Set(['ik', 'ben', 'wij', 'zijn', 'zoek', 'zoeken', 'iets', 'over', 'voor', 'de', 'het', 'een', 'en', 'of', 'naar', 'graag', 'wil', 'willen', 'nodig', 'informatie', 'in']);

  // Only lesson searches use classroom phrasing. Keep provider, book and other
  // catalogue searches literal, and keep every remaining concept mandatory.
  const LESSON_TERMS = [
    // Both the specialism and the learner must be present. Do not split
    // arbitrary compounds (e.g. "kunststudenten" vs "kunstmatige").
    ['horecastudenten', 'horeca studenten'],
    ['pabostudenten', 'pabo studenten', 'lerarenopleiding studenten'],
    ['basisschoolleerlingen', 'basisonderwijs leerlingen'],
    ['spelen', 'speelt'],
    ['nepfoto', 'nepfotos', 'nepfoto s'], ['nepstem', 'nepstemmen'],
    ['nepvideo', 'nepvideo s', 'nepvideos', 'nepfilmpje', 'nepfilmpjes'],
    ['voorspelt', 'voorspellen'], ['stroomverbruik', 'elektriciteitsverbruik', 'energieverbruik'],
    ['ai plaatjes', 'ai plaatje', 'ai afbeeldingen', 'ai afbeelding', 'ai beelden', 'ai beeld'],
    ['klantbriefing', 'briefing van de klant', 'briefing van een klant', 'ontwerpbriefing'],
    ['recensie', 'recensies', 'review', 'reviews'],
    ['slechte recensie', 'negatieve recensie', 'kritische recensie', 'slechte review', 'negatieve review', 'kritische review'],
    ['checken', 'controleren', 'verifiëren'], ['referentie', 'referenties'], ['bestaan', 'bestaat'],
    ['tekst makkelijker maken', 'tekst eenvoudiger maken', 'tekst vereenvoudigen', 'vaktekst vereenvoudigen'],
    ['opdracht opnieuw ontwerpen', 'opdracht herontwerpen'],
    ['schrijffeedback', 'feedback op schrijfwerk', 'feedback schrijfvaardigheid tekst'],
    ['bericht', 'berichten'], ['ontwerpkeuze', 'ontwerpkeuzes'],
    ['indelen', 'classificeren', 'classificatie'], ['afval sorteren', 'afvalsorteerder', 'afvalherkenner'],
    ['schrijfles', 'schrijfvaardigheid'], ['burgerschapsles', 'burgerschap'],
    ['geschiedenisles', 'geschiedenis'], ['rekenles', 'rekenen'],
    ['vooroordeel', 'vooroordelen', 'vooringenomenheid', 'bias'], ['bronnenonderzoek', 'brononderzoek'],
    ['algoritme', 'algoritmes', 'algoritmen', 'algoritmisch', 'algoritmische'],
    FACT_CHECKS,
    ['bachelorstudent', 'bachelorstudenten', 'bachelor studenten', 'bachelorniveau'],
    ['percentage', 'percentages', 'procenten', 'procentuele'],
    ['stijging', 'toename', 'gestegen'], ['daling', 'gedaald']
  ];
  const QUESTION_WORDS = new Set(['met', 'bij', 'van', 'op', 'hun', 'mijn', 'te']);

  const indexTerms = groups => groups.flatMap(group => group.map(term => ({tokens: normalize(term).split(' '), group})))
    .sort((a, b) => b.tokens.length - a.tokens.length);
  const synonyms = indexTerms(SYNONYMS);
  const lessonSynonyms = indexTerms([...SYNONYMS, ...LESSON_TERMS]);
  // Keep the words of a known phrase together when extracting sector filters.
  function lessonPhraseWords(tokens) {
    const keep = new Set();
    for (let i = 0; i < tokens.length; i++) {
      const phrase = lessonSynonyms.find(item => item.tokens.length > 1 &&
        item.tokens.every((word, offset) => tokens[i + offset] === word));
      if (phrase) phrase.tokens.forEach((_, offset) => keep.add(i + offset));
    }
    return keep;
  }
  function queryGroups(normalized, terms = synonyms, question = false) {
    // "Nakijken met AI" and "AI gebruiken bij nakijken" can describe the same
    // task. Keep AI, the action and all other conditions, including "zonder".
    if (/\b(?:nakijken|beoordelen)\b/.test(normalized) &&
        !/\b(?:boek|boeken|training(?:en)?|cursus|workshops?)\b/.test(normalized)) {
      normalized = normalized.replace(/\bmet ai\b/g, 'ai');
    }
    const tokens = normalized.split(' ').filter(Boolean), groups = [];
    for (let i = 0; i < tokens.length;) {
      const synonym = terms.find(item => item.tokens.every((token, offset) => tokens[i + offset] === token));
      if (synonym) { groups.push(synonym.group.map(term => normalize(term).split(' '))); i += synonym.tokens.length; }
      else {
        if (!QUERY_STOPWORDS.has(tokens[i]) && !(question && QUESTION_WORDS.has(tokens[i]))) groups.push([[tokens[i]]]);
        i++;
      }
    }
    if (!groups.length && normalized) groups.push([tokens]);
    if (tokens.includes('ai') && tokens.includes('vermelden')) {
      const group = groups.find(alternatives => alternatives.some(words => words.join(' ') === 'vermelden'));
      if (group) group.push(['transparantie']);
    }
    return groups;
  }

  const lessonOpening = /^(?:(?:ik zoek|waar vind ik|waar kan ik) )?(?:een )?(?:les(?:sen|materiaal|opdracht)?|werkvorm|oefening|klasopdracht|lesactiviteit)\b/;
  // Only interpret sentence framing around a class activity. Keep searches
  // for literal titles, providers and names outside the lesson vocabulary.
  const requestOpening = /^(?:ik (?:wil|zoek|zou graag)|(?:wij|we) (?:willen|zoeken)|waar vind ik|hoe zorg ik ervoor dat)\b/;
  function classroomQuestion(text) {
    return (requestOpening.test(text) || /^hoe (?:laat|kan|kunnen|leer|leren)\b/.test(text)) &&
      /\b(?:[a-z]*studenten|leerlingen|promovendi|groep [1-8]|(?:les|lesopdracht|opdracht|oefening|werkvorm) (?:waarin|waarbij|waarmee|om))\b/.test(text);
  }
  function lessonQuestionTopic(normalized) {
    let topic = normalized;
    const classroom = classroomQuestion(normalized);
    if (classroom) {
      topic = topic.replace(requestOpening, '').trim()
        .replace(/^(?:een )?opdracht voor /, '')
        .replace(/\b(?:les|opdracht|lesopdracht|oefening|werkvorm) (?:waarin|waarbij|waarmee|om)\b/g, ' ')
        .replace(/\bom (?=.+ te [a-z]+en\b)/, '')
        .replace(/\b(?:waarin|waarbij|waarmee) (?=(?:mijn |de )?(?:[a-z]*studenten|leerlingen|promovendi)\b)/g, '')
        .replace(/\b(?:tijdens|bij) (?=(?:hun |het )?onderzoek\b)/g, '')
        .replace(/\bwillen (?=[a-z]{2,}en\b)/g, '')
        .replace(/\s+/g, ' ').trim();
    }
    topic = topic.replace(/^hoe oefen (?:ik |we |wij )?/, 'oefenen ')
      .replace(/^hoe (?:controleer|check|verifieer|controleren|checken|verifieren) (?:ik|je|we|wij) (?:de |een |mijn )?(bronnen|bron)\b/, '$1 controleren')
      .replace(/^hoe (?:controleer|check) (?:ik |we |wij )?/, 'controleren ')
      .replace(/^hoe (?:beoordeel ik|beoordelen (?:we|wij)) /, 'beoordelen ')
      .replace(/^hoe (?:selecteer ik|selecteren (?:we|wij)) /, 'selecteren ')
      .replace(/^hoe (?:bereid ik|bereiden (?:we|wij)) (.+) voor\b/, 'voorbereiden $1')
      .replace(/^hoe geef ik (?=(?:schrijffeedback|feedback op schrijfwerk)\b)/, '')
      .replace(/^hoe maak ik (?:een |de )?tekst (makkelijker|eenvoudiger)\b/, 'tekst $1 maken')
      .replace(/^hoe (?:laat|bespreek|kan|kunnen|leren|leer|leg|maak) (?:ik |we |wij )?/, '')
      .replace(lessonOpening, '').replace(/ in de klas$/, '').trim();
    if (/^waar kan ik\b/.test(normalized)) topic = topic.replace(/ vinden$/, '');
    const question = topic !== normalized;
    // In a teacher question, keep the activity after the auxiliary "laten".
    if (classroom || /^hoe (?:kan ik|kunnen (?:we|wij)) /.test(normalized)) {
      topic = topic.replace(/\blaten (?=[a-z]{2,}en\b)/, '');
    }
    if (question) {
      topic = topic.replace(/\buit hoe\b/g, ' ').replace(/\b(studenten|leerlingen) leren\b/g, '$1')
        .replace(/\bleren herkennen\b/g, 'herkennen')
        .replace(/\b(?:met de klas|op basis van)\b/g, ' ').trim();
    }
    return topic;
  }
  function lessonQueryGroups(normalized, {goal = false} = {}) {
    // Parse phrases before skipping prepositions in a question.
    let topic = lessonQuestionTopic(normalized);
    const question = topic !== normalized;
    // In a short speaking task, "zelf" describes who speaks. Keep it in other contexts.
    if (/^zelf (?:laten )?inspreken$/.test(topic)) topic = 'inspreken';
    topic = topic.replace(/\bstroom en waterverbruik\b/g, 'stroomverbruik en waterverbruik');
    if (/\b(?:literatuurverwijzingen|referenties|bronnen)\b/.test(topic)) topic = topic.replace(/\becht bestaan\b/, 'bestaan');
    // Only equate an AI statement with a claim when checking it against a source.
    const sourceCheck = /\b(?:checken|controleren|verifieren)\b/.test(topic) && /\bbron\b/.test(topic);
    if (sourceCheck) {
      topic = topic.replace(/\baan (?:de )?(?=(?:oorspronkelijke |originele )?bron\b)/g, '');
    }
    const groups = queryGroups(topic || normalized, lessonSynonyms, question || goal);
    // Only a recognition task can also be described as checking a fake photo.
    const images = groups.find(group => group[0].join(' ') === 'ai plaatjes');
    const checkImages = images && /\bherkennen\b/.test(topic);
    if (checkImages) images.push(['ai', 'nepbeeld'], ['ai', 'nepfoto']);
    for (const group of groups) {
      const word = group[0][0];
      if (word === 'pabo' && (question || goal)) group.push(['lerarenopleiding']);
      if (word === 'gebruiken' && /\b(?:mag|mogen|toegestaan)\b/.test(topic)) group.push(['gebruik']);
      if (word === 'maken' && /\bscratch\b/.test(topic)) group.push(['programmeren']);
      if (sourceCheck && word === 'uitspraak' && /\bai uitspraak\b/.test(topic)) group.push(['bewering']);
      if (word === 'bronnen' && /\b(?:bestaan|bestaat)\b/.test(topic)) {
        group.push(['literatuurverwijzingen'], ['referenties']);
      }
      if (word === 'oefenen') {
        group.push(['oefening'], ['oefenvragen']);
        if (question && groups.length > 1) group.push(['werkvorm']);
      }
      if (word === 'herkennen' && (checkImages || /\b(?:deepfake|nep(?:foto|stem|video|film|beeld))/.test(topic))) {
        group.push(['controleren'], ['beoordelen'], ['controle']);
      }
      if (word === 'bijhouden' && /\bai gebruik\b/.test(topic)) group.push(['logboek']);
      if (word === 'oude' && /\boude foto\b/.test(topic)) group.push(['historische'], ['archief']);
      if (word === 'kiest' && /\beerlijk\b/.test(topic)) group.push(['beslissing'], ['besluit']);
      if (word === 'opsporen' && /\bfouten\b/.test(topic)) group.push(['aanwijzen'], ['herkennen'], ['controleren']);
    }
    return groups;
  }

  function levenshtein(left, right) {
    const a = normalize(left), b = normalize(right);
    const row = Array.from({ length: b.length + 1 }, (_, index) => index);
    for (let i = 1; i <= a.length; i += 1) {
      let previous = row[0]; row[0] = i;
      for (let j = 1; j <= b.length; j += 1) {
        const current = row[j];
        row[j] = Math.min(row[j] + 1, row[j - 1] + 1, previous + (a[i - 1] === b[j - 1] ? 0 : 1));
        previous = current;
      }
    }
    return row[b.length];
  }
  function phrasePresent(text, phrase) {
    return (` ${text} `).includes(` ${normalize(phrase)} `);
  }
  function wordMatches(words, token, fuzzy) {
    return words.some(word => {
      if (word === token || (token.length >= 3 && word.startsWith(token))) return true;
      if (!fuzzy || token.length < 4 || word.length < 4 || token[0] !== word[0] || /[0-9]/.test(token + word)) return false;
      const limit = Math.min(token.length, word.length) >= 10 ? 2 : 1;
      return Math.abs(token.length - word.length) <= limit && levenshtein(token, word) <= limit;
    });
  }
  function groupsMatch(groups, text, matchesToken) {
    return groups.every(group => {
      const exact = group.length > 1 && exactGroups.get(group[0][0]);
      if (exact) return exact.test(text);
      return group.some(alternative => alternative[0] === 'zonder' && alternative.length > 1
        ? phrasePresent(text, alternative.join(' '))
        : alternative.every(token => matchesToken(token)));
    });
  }
  // Extra context can refine a worksheet or learning goal match. A detail
  // from an exercise or the wider course cannot supply the entire match.
  function matchesWithContext(groups, text, words, context) {
    const main = token => wordMatches(words, token, false);
    if (groupsMatch(groups, text, main)) return true;
    if (!context || !groups.some(group => groupsMatch([group], text, main))) return false;
    const extra = normalize(context).split(' ');
    return groupsMatch(groups, text, token => main(token) || wordMatches(extra, token, false));
  }
  // Both entry points use the same reading. Keep the rest of the question
  // searchable and never turn a range, minimum or preparation time into a cap.
  const NEEDS = {
    aiAccount: 'Zonder AI-account', learnerAccount: 'Zonder leerling- of studentenaccount',
    account: 'Zonder account', device: 'Zonder computer voor leerlingen'
  };
  // An education sector is a filter, even when written out in a question.
  // Keep school levels (e.g. havo) as requirements within that sector.
  const schoolNames = {
    PO: ['primair onderwijs', 'basisonderwijs', 'basisschool', 'basisscholen'],
    VO: ['voortgezet onderwijs', 'middelbare school', 'middelbare scholen'],
    MBO: ['middelbaar beroepsonderwijs'],
    HBO: ['hoger beroepsonderwijs', 'hogeschool', 'hogescholen'],
    WO: ['wetenschappelijk onderwijs', 'universitair onderwijs', 'universiteit', 'universiteiten']
  };
  // A subject ("voor het vak Engels") is different from the language of a resource.
  // Leave negatives and alternatives intact instead of choosing one for the visitor.
  function queryRequirements(raw) {
    const plain = {text:raw, cost:'', language:''};
    if (/\b(?:niet|geen)\s+(?:gratis|betaald|in het |nederlandstalig|engelstalig)|\b(?:engels|nederlands)\s+(?:en|of)\s+(?:engels|nederlands)\b/i.test(raw)) return plain;
    const languages = new Set(), costs = new Set();
    const text = raw.replace(/\b(?:gratis|betaalde?|in\s+het\s+(?:Engels|Nederlands)|(?:Nederlands|Engels)talige?)\b/gi, phrase => {
      if (/^gratis$/i.test(phrase)) costs.add('Gratis');
      else if (/^betaald/i.test(phrase)) costs.add('Betaald');
      else languages.add(/engels/i.test(phrase) ? 'en' : 'nl');
      return ' ';
    }).replace(/\s+/g, ' ').trim();
    if (languages.size > 1 || costs.size > 1 || (!languages.size && !costs.size)) return plain;
    return {text, cost:[...costs][0] || '', language:[...languages][0] || ''};
  }
  // Keep the end of a full question (often the time or access condition)
  // through the handoff, the shared selection and the return from a card.
  function lessonFieldLimit(key) {
    return key === 'q' ? 320 : key === 'vak' ? 1024 : 160;
  }
  // Training data are a lesson topic, not a professional development event.
  const isTrainingRequest = raw => /\b(?:training(?!s(?:data|gegevens|sets?)\b)\w*|workshops?|webinars?)\b/i.test(raw);
  // Normalization maps hyphens to spaces. Both sides of "en/of" accept the
  // same wording. A missing AI login alone never proves account-free access.
  const requirement = String.raw`(?:een )?((?:eigen )?(?:(?:leerling(?:en)?|student(?:en)?) ?|ai )?accounts?|inlog(?:gen)?|login|computers?|(?:leerling)?laptops?)`;
  const condition = new RegExp(String.raw`\b(?:volledig )?(?:zonder|geen) ${requirement}(?: (?:en|of) ${requirement})?(?: (?:nodig|vereist))?\b|\bunplugged\b`, 'g');
  function lessonRequest(raw, subjects, {guide = false} = {}) {
    if (!raw || raw.length > lessonFieldLimit('q')) return null;
    const time = /\b(?:in\s+|binnen\s+|max(?:imaal|\.)?\s+|tot\s+)?(?:([1-9]\d{0,2})\s*min(?:uut|uten)?\b\.?|(?:een\s+)?half\s*uur\b|(?:een|drie)\s+kwartier\b|(?:1|een)\s+(?:les)?uur\b)/gi;
    const times = [...raw.matchAll(time)];
    if (times.length && (times.length > 1 || isTrainingRequest(raw) ||
        /\b(?:minimaal|minstens|precies|langer|meer|ten minste|per|voorbereiding\w*|nabespreking|pauze)\b/i.test(raw) ||
        /\d/.test(raw.replace(time, '').replace(/\bgroep\s+[1-8](?:\s+en\s+[1-8])?\b/gi, '')))) return null;
    const timed = times[0];
    const lessonHour = Boolean(timed && /lesuur/i.test(timed[0]));
    const minutes = !timed || lessonHour ? null : Number(timed[1]) ||
      (/drie\s+kwartier/i.test(timed[0]) ? 45 : /kwartier/i.test(timed[0]) ? 15 : /half/i.test(timed[0]) ? 30 : 60);
    const needs = new Set();
    const {text:words, cost, language} = queryRequirements(raw.replace(time, ' '));
    // The label also travels in shared links. Keep the scope on reload.
    const normalized = normalize(words)
      .replace(/\bzonder leerling of studentenaccount\b/g, 'zonder leerlingaccount')
      .replace(/\bzonder account voor (?:leerlingen|studenten)\b/g, 'zonder leerlingaccount');
    const mentionsMobile = /\b(?:smartphones?|telefoons?|mobieltjes?|tablets?)\b/.test(normalized);
    let text = normalized.replace(condition, (phrase, first, second) => {
      let laptopCondition = '';
      for (const word of second ? [first, second] : [first]) {
        // With a mobile device in the request, lack of a laptop is not an unplugged lesson.
        if (mentionsMobile && /laptop/.test(word || '')) {
          laptopCondition = second ? 'zonder ' + word : phrase;
          continue;
        }
        if (/\bai accounts?$/.test(word)) needs.add('aiAccount');
        else if (/(?:leerling|student)(?:en)? ?accounts?$/.test(word)) needs.add('learnerAccount');
        else if (/(?:accounts?|inlog(?:gen)?|login)$/.test(word)) needs.add('account');
        else needs.add('device');
      }
      return ' ' + laptopCondition + ' ';
    });
    if (needs.has('learnerAccount')) {
      text = text.replace(/\b(?:maar )?(?:een )?docent(?:en)? ?(?:account|login) (?:is )?(?:toegestaan|mag)(?: maar)?\b/g, ' ').trim();
    }
    if (requestOpening.test(text) || /^hoe /.test(text)) {
      text = text.replace(/\bbasisschoolleerlingen\b/g, 'basisonderwijs leerlingen');
    }
    const practical = Boolean(timed || needs.size);
    if (/^opdracht\b.*\bgroep [1-8]\b/.test(text)) text = text.replace(/^opdracht\b/, 'lesopdracht');
    // Keep an explicitly requested worksheet or case in the search terms.
    const classroom = lessonOpening.test(text) ||
      ((guide || practical || /\b(?:les|lesopdracht|werkvorm|oefening)\b/.test(text)) && classroomQuestion(text)) ||
      /^(?:(?:ik zoek|waar vind ik) )?(?:een )?(?:werkblad|casus (?:over|voor))\b/.test(text) ||
      /^hoe (?:laat|kan|kunnen|leer|leren)\b.*\b(?:laten|leerlingen|studenten)\b/.test(text);
    // A name like "Universiteit Utrecht" remains a maker search in the guide.
    const explicitCode = /\b(?:po|vo|mbo|hbo|wo)\b/.test(text);
    const guideFilters = guide && (cost || language);
    if (!practical && !classroom && !(guide && explicitCode) && !guideFilters) return null;
    if (needs.has('account')) {
      needs.delete('aiAccount');
      needs.delete('learnerAccount');
    }
    const codes = new Set();
    for (const [sector, names] of Object.entries(schoolNames)) {
      for (const name of [sector.toLowerCase(), ...(classroom || practical ? names : [])]) {
        if (!phrasePresent(text, name)) continue;
        codes.add(sector);
        text = (' ' + text + ' ').replaceAll(' ' + name + ' ', ' ').trim();
      }
    }
    if (/\bgroep [1-8]\b/.test(text)) codes.add('PO');
    if (/\b(?:havo|vwo|vmbo|praktijkonderwijs|brugklas)\b/.test(text)) codes.add('VO');
    if (codes.size > 1 || (!practical && !codes.size && !guideFilters)) return null;
    const sector = [...codes][0] || '';
    const name = [...subjects.keys()].filter(key => key && phrasePresent(text, key))
      .sort((a, b) => b.length - a.length)[0];
    const subject = name ? subjects.get(name) : '';
    if (name) {
      const phrase = phrasePresent(text, 'vak ' + name) ? 'vak ' + name : name;
      text = (' ' + text + ' ').replace(' ' + phrase + ' ', ' ').trim();
    }
    const framing = text.replace(/^(?:ik heb|(?:wij|we) hebben)(?: nog| maar)?\b/, '')
      .replace(/^(?:waar vind ik|ik zoek) (?:een )?casus /, 'casus ')
      .replace(/^welke les(?: kan ik| kunnen (?:wij|we))?\b/, '').replace(/\bles geven\b/, 'les').trim();
    const tokens = lessonQuestionTopic(framing).split(' ');
    const keep = lessonPhraseWords(tokens);
    const topic = tokens.filter((word, i) => keep.has(i) || (word && !QUERY_STOPWORDS.has(word) &&
      !QUESTION_WORDS.has(word) && !['les', 'lessen', 'lesmateriaal'].includes(word))).join(' ')
      .replace(/\bgroep ([1-8]) ([1-8])\b/g, 'groep $1 en $2');
    return {sector, subject, topic, minutes, lessonHour, needs:[...needs], cost, language};
  }
  function lessonTerms(request) {
    return [request.topic, ...request.needs.map(key => key === 'device' ? 'zonder computer' : NEEDS[key].toLowerCase()),
      request.lessonHour ? '1 lesuur' : ''].filter(Boolean).join(' ');
  }
  // A shared selection can contain several comma-separated subjects.
  window.AtlasSearch = {SUBJECT_LIMIT:lessonFieldLimit('vak'), lessonFieldLimit, normalize, SYNONYMS, QUERY_STOPWORDS, queryGroups, classroomQuestion, lessonPhraseWords, lessonQuestionTopic, lessonQueryGroups, matchesWithContext, levenshtein, phrasePresent, wordMatches, groupsMatch, queryRequirements, isTrainingRequest, lessonRequest, lessonTerms, schoolNames, NEEDS};
})();
