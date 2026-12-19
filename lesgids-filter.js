(() => {
  'use strict';
  const directory = document.querySelector('main[data-atlas-lesson-directory]');
  const form = directory?.querySelector('[data-directory-filter]');
  if (!form) return;
  const skipLink = document.querySelector('a.skip');
  if (skipLink) skipLink.onclick = event => {
    event.preventDefault();
    directory.focus({preventScroll:true});
    window.scrollTo({top:0, behavior:'instant'});
  };
  const {normalize, lessonQueryGroups, matchesWithContext, groupsMatch, wordMatches} = window.AtlasSearch;
  const query = form.querySelector('[data-filter-query]');
  if (query) query.maxLength = window.AtlasSearch.lessonFieldLimit('q');
  const subjects = form.querySelector('[data-filter-subject]');
  const goals = form.querySelector('[data-filter-goal]');
  const activities = form.querySelector('[data-filter-activity]');
  const duration = form.querySelector('[data-filter-minutes]');
  const clearDuration = form.querySelector('[data-clear-duration]');
  const extendDuration = form.querySelector('[data-extend-duration]');
  const sector = form.querySelector('[data-filter-sector]');
  const language = form.querySelector('[data-filter-language]');
  const cost = form.querySelector('[data-filter-cost]');
  const use = form.querySelector('[data-filter-use]');
  const choices = [sector, language, cost, use];
  const choiceLabels = new Map(choices.map(field => [field, new Map([...field.querySelectorAll('option')].map(opt => [opt.value, opt.textContent]))]));
  const imported = new Map(), invalidChoices = new Set();
  const fields = {...(query ? {q:query} : {}), sector, gebruik:use, vak:subjects, language, cost, doel:goals, activiteit:activities, minuten:duration};
  const advanced = form.querySelector('[data-more-filters]');
  const advancedFields = [use, language, cost, activities];
  const advancedCount = form.querySelector('[data-more-count]');
  const selectionActions = form.querySelector('[data-selection-actions]');
  const reset = selectionActions.querySelector('[type="reset"]');
  const share = form.querySelector('[data-share-lessons]');
  const jumps = directory.querySelector('.directory-jumps');
  const status = form.querySelector('[role="status"]');
  const jump = form.querySelector('[data-go-lessons]');
  const catalogSearch = form.querySelector('[data-catalog-search]');
  const missingLesson = form.querySelector('[data-missing-lesson]');
  const feedback = form.querySelector('[data-copy-feedback]');
  const fallback = form.querySelector('[data-copy-fallback]');
  const resultContext = directory.querySelector('[data-result-context]');
  const otherLesson = directory.querySelector('.directory-other-lesson');
  const titles = directory.querySelector('.lesson-titles');
  const titleButtons = directory.querySelectorAll('[data-show-titles]');
  const position = resultContext.querySelector('#lesson-position');
  const summary = form.querySelector('[data-directory-choices]');
  const chips = form.querySelector('[data-lesson-criteria]');
  const uncertain = directory.querySelector('[data-uncertain]');
  const goUncertain = form.querySelector('[data-go-uncertain]');
  const explore = form.querySelector('[data-explore]');
  const hourChoices = form.querySelector('[data-hour-choices]');
  const {lessonRequest, lessonTerms, NEEDS} = window.AtlasSearch;
  const subjectNames = new Map([...form.querySelectorAll('#lesson-subjects option')].map(option => [normalize(option.value), option.value]));
  let markedHeading;
  const cards = [...directory.querySelectorAll('section article')].map(card => {
    const content = selector => normalize([...card.querySelectorAll(selector)].map(el => el.textContent).join(' '));
    const link = card.querySelector('.directory-card-link');
    const section = card.closest('section');
    link.hidden = false;
    const metadata = card.querySelector('[data-directory-language]').dataset;
    // textContent joins adjacent dt/dd values into words such as 'VakgebiedLogistiek'.
    const text = content('h3, dd, p, summary, nav, .directory-card-link, [data-directory-minutes]') + ' ' + normalize(metadata.searchContext);
    const goal = content('[data-directory-goal], h3') + ' ' + normalize(card.dataset.sourceGoal);
    const detail = card.querySelector('[data-directory-goal], [data-directory-activity], [data-directory-task]');
    return {
      detail, original:detail?.textContent, account:metadata.account, device:metadata.device,
      task:content('h3, [data-directory-task], [data-directory-goal], [data-directory-activity]'),
      card, section, group:section.getAttribute('aria-labelledby'), link, id:link.getAttribute('href'), worksheet:card.dataset.worksheet !== undefined,
      material:card.dataset.material !== undefined, text, words:[...new Set(text.split(' '))], tasks:metadata.exercises, users:(metadata.gebruik || '').split(' '),
      languages:card.querySelector('[data-directory-language]').dataset.directoryLanguage.split(','),
      cost:card.querySelector('[data-directory-cost]').dataset.directoryCost,
      sectors:card.querySelector('[data-directory-sectors]').dataset.directorySectors.split(' '),
      subject:content('[data-directory-subject]'), goal, goalWords:goal.split(' '), goalContext:metadata.goalContext,
      activity:content('[data-directory-activity], [data-directory-task]') + ' ' + (card.dataset.material !== undefined ? content('h3') + ' ' + normalize(card.dataset.sourceGoal) : ''),
      minutes:Number(card.querySelector('[data-directory-minutes]')?.value) || null
    };
  });
  if (!cards.length) return;
  function requirementStatus(item, key) {
    if (key === 'device') return item.device;
    if (item.account === 'learner-free') return key === 'learnerAccount' ? 'free' : 'unknown';
    if (item.account === 'ai-free') return key === 'aiAccount' ? 'free' : 'unknown';
    return item.account;
  }
  // Highlight existing plain text only. Search input never becomes HTML.
  function explainMatch(item, words, labels) {
    const {detail, original} = item;
    if (item.note) { item.note.remove(); item.note = null; }
    if (item.marked) { detail.textContent = original; item.marked = false; }
    if (item.card.hidden || !detail) return;
    if (labels.length) {
      item.note = document.createElement('span');
      item.note.className = 'lesson-match';
      item.note.textContent = labels.join(' · ');
      item.card.querySelector('.lesson-time').after(item.note);
    }
    if (!words.length || !original || detail.children.length) return;
    const parts = original.split(/([\p{L}\p{N}]+)/u);
    const match = part => words.some(word => normalize(part).startsWith(word));
    if (parts.some(match)) {
      detail.replaceChildren(...parts.map(part => {
        if (!match(part)) return part;
        const mark = document.createElement('mark');
        mark.textContent = part;
        return mark;
      }));
      item.marked = true;
    }
  }
  const secondaryLinks = new Map();
  function lessonLink(item) {
    const link = document.createElement('a');
    link.textContent = item.card.querySelector('h3').textContent;
    link.setAttribute('href', item.link.getAttribute('href'));
    secondaryLinks.set(item, link);
    return link;
  }
  const missingLabel = key => key === 'device' ? 'Computergebruik onbekend' :
    key === 'aiAccount' ? 'AI-account onbekend' :
    key === 'learnerAccount' ? 'Inlog voor leerlingen of studenten onbekend' : 'Accountvereiste onbekend';
  function showUncertain(items) {
    if (!uncertain) return;
    const list = uncertain.querySelector('ul');
    list.replaceChildren();
    goUncertain.hidden = uncertain.hidden = !items.size;
    uncertain.open = false;
    if (!items.size) return;
    goUncertain.textContent = 'Bekijk ' + items.size + (items.size === 1 ? ' les' : ' lessen') + ' met ontbrekende informatie';
    for (const {item, missing} of items.values()) {
      const li = document.createElement('li');
      li.append(lessonLink(item), ' — ' + missing);
      list.append(li);
    }
  }
  if (goUncertain) goUncertain.onclick = () => {
    uncertain.open = true;
    focusHeading(uncertain.querySelector('summary'), uncertain);
  };
  let request, lastLimit;
  let questionEdited = false;
  function applyQuestion(remove) {
    if (!request) return;
    questionEdited = false;
    if (!sector.value && remove !== 'sector') sector.value = request.sector;
    if (!subjects.value && remove !== 'subject') subjects.value = request.subject;
    if (!cost.value && remove !== 'cost') cost.value = request.cost;
    if (!language.value && remove !== 'language') language.value = request.language;
    if (!duration.value && remove !== 'minutes' && request.minutes) duration.value = String(request.minutes);
    query.value = lessonTerms({...request, needs:request.needs.filter(key => key !== remove),
      lessonHour:request.lessonHour && remove !== 'minutes'});
  }
  function showCriteria(max) {
    if (!chips) return;
    chips.replaceChildren();
    function chip(key, label, field) {
      if (!label) return;
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = label + ' ×';
      button.setAttribute('aria-label', 'Verwijder ' + label);
      button.onclick = () => {
        applyQuestion(key);
        if (field) { field.value = ''; invalidChoices.delete(field); }
        update(true);
        query.focus();
      };
      chips.append(button);
    }
    chip('sector', sector.value || request?.sector, sector);
    chip('subject', subjects.value || request?.subject, subjects);
    if (request?.cost) chip('cost', request.cost, cost);
    if (request?.language) chip('language', 'In het ' + choiceLabels.get(language).get(request.language), language);
    if (max) chip('minutes', 'Max. ' + max + ' min', duration);
    for (const key of request?.needs || []) chip(key, NEEDS[key]);
    chips.hidden = !chips.children.length;
  }
  const terms = value => normalize(value).split(' ').filter(Boolean);
  const matches = (words, text) => words.every(word => text.includes(word));
  const matchesKeywords = (item, keywords) =>
    groupsMatch(keywords, item.text, token => wordMatches(item.words, token, true)) ||
    (item.worksheet && matchesWithContext(keywords, item.text, item.words, item.tasks));
  // Keep the original selection, even when opening a suggestion and going back.
  // A neighbouring sector is a prompt to check the level, never an equivalence.
  const schoolTypes = ['PO', 'VO', 'MBO', 'HBO', 'WO'];
  // An unconfirmed level stays separate from results. Keep every other word,
  // the sector, subject and practical requirements, including the time limit.
  function levelAlternative(topic, code, subject) {
    if (/\d|\b(?:geen|zonder|niet)\b/.test(topic)) return null;
    const level = code === 'VO' ? /\b(?:onderbouw|bovenbouw|havo|vwo|vmbo|brugklas)\b/g :
      ['HBO','WO'].includes(code) ? /\b(?:bachelor|master)(?:student(?:en)?|niveau)?\b/g : null;
    const terms = level && topic.match(level);
    if (!terms) return null;
    const rest = normalize(topic.replace(level, ' '));
    const keywords = lessonQueryGroups(rest, {goal:true});
    if (!keywords.some(group => group[0][0].length > 2) ||
        (!subject && keywords.length < 2)) return null;
    return {keywords, label:terms.join(' ').replace(/student(?:en)?\b/g, 'niveau')};
  }
  function coversTopic(item, keywords) {
    // A passing reference in tags or a list of tools is not a teaching task.
    const text = item.goal + ' ' + item.task;
    const words = text.split(' ');
    return groupsMatch(keywords, text, token => words.includes(token));
  }
  function showOtherLevels(items, level, code) {
    const details = document.createElement('details'), label = document.createElement('summary');
    label.textContent = 'Wel het onderwerp, niveau niet bevestigd';
    const list = document.createElement('ul');
    for (const item of items.values()) {
      const row = document.createElement('li'), note = document.createElement('span');
      const languages = item.languages.map(key => choiceLabels.get(language).get(key) || key);
      note.textContent = [code, ...languages, item.minutes && item.minutes + ' min', item.detail?.textContent].filter(Boolean).join(' · ');
      row.append(lessonLink(item), note);
      list.append(row);
    }
    details.append(label, list);
    details.open = true;
    explore.append(details);
    explore.hidden = false;
    status.textContent = 'Geen exacte treffer. Controleer of dit materiaal past bij ' + level.label + '.';
  }
  function showAlternatives(candidates, topic, keywords, code, subject, max, needs) {
    const index = schoolTypes.indexOf(code);
    if (index < 0 || !keywords.length || /\b(?:geen|zonder|niet)\b/.test(topic)) return;
    const level = topic.match(/\b(?:(?:groep|klas|niveau|leerjaar) \d+|havo|vmbo|vwo|onderbouw|bovenbouw|brugklas)\b/g) || [];
    if (/\d/.test(topic.replace(/\b(?:groep|klas|niveau|leerjaar) \d+\b/g, ''))) return;
    const topics = new Map(), sectors = new Map(), check = new Map();
    for (const {item, sameSector} of candidates) {
      if (item.users.includes('team') && !item.users.includes('klas')) continue;
      if (max && item.minutes > max) continue;
      const unknown = needs.filter(key => requirementStatus(item, key) !== 'free');
      if (unknown.some(key => requirementStatus(item, key) === 'required')) continue;
      const missing = unknown.map(missingLabel);
      if (max && !item.minutes) missing.push('Duur onbekend');
      const facts = [item.minutes && item.minutes + ' min', ...needs.filter(key => !unknown.includes(key)).map(key => NEEDS[key])].filter(Boolean);
      if (!sameSector) {
        const other = item.sectors.find(key => schoolTypes.includes(key) && Math.abs(schoolTypes.indexOf(key) - index) === 1);
        if (other && !missing.length && !level.length) {
          sectors.set(item.id, {item, facts:[other + ' in plaats van ' + code, 'Controleer het niveau', ...facts]});
        }
        continue;
      }
      if (missing.length > 1 || !level.every(term => window.AtlasSearch.phrasePresent(item.text, term))) continue;
      // Without a subject, require two specific terms and at most one mismatch.
      if (!subject) {
        const missed = keywords.filter(group => !matchesKeywords(item, [group]));
        if (missed.length !== 1 || keywords.filter(group => group !== missed[0] && group[0][0].length > 2).length < 2) continue;
        const word = missed[0].map(tokens => tokens.join(' ')).find(term => window.AtlasSearch.phrasePresent(topic, term));
        if (!word) continue;
        facts.unshift('‘' + word + '’ niet gevonden');
      }
      const bucket = missing.length ? check : topics;
      bucket.set(item.id, {item, facts:[code, ...facts, ...missing], missing:missing[0]});
    }
    for (const id of sectors.keys()) if (topics.has(id)) sectors.delete(id);
    function group(title, entries) {
      if (!entries.size) return;
      const details = document.createElement('details'), label = document.createElement('summary');
      label.textContent = title + ' (' + entries.size + ')';
      const list = document.createElement('ul');
      for (const {item, facts} of entries.values()) {
        const row = document.createElement('li'), note = document.createElement('span');
        note.textContent = facts.join(' · ');
        row.append(lessonLink(item), note);
        list.append(row);
      }
      details.append(label, list);
      explore.append(details);
    }
    const wider = subject ? 'Ander onderwerp binnen ' + subject : 'Deel van uw zoekvraag';
    group(wider, topics);
    group('Zelfde zoekwoorden in een andere sector', sectors);
    if (!topics.size && !sectors.size && check.size) {
      const gaps = new Set([...check.values()].map(entry => entry.missing));
      group(wider + ' · ' + (gaps.size === 1 ? [...gaps][0].toLowerCase() : 'nog te controleren'), check);
    }
    explore.hidden = !explore.children.length;
    if (!explore.hidden) status.textContent = 'Geen exacte treffer voor ‘' + topic + '’ bij ' +
      [code, subject, max && 'max. ' + max + ' min', ...needs.map(key => NEEDS[key].toLowerCase())].filter(Boolean).join(' · ') + '.';
  }
  const quick = directory.querySelector('[data-quick-lessons]');
  if (quick) {
    // Hide a shortcut if the published lessons no longer support it.
    const links = [...quick.querySelectorAll('a')];
    for (const link of links) {
      const preset = new URLSearchParams(link.getAttribute('href').slice('#selectie?'.length));
      const keywords = lessonQueryGroups(normalize(preset.get('q')));
      const subject = terms(preset.get('vak'));
      const sectors = preset.get('sector').split(',');
      const limit = Number(preset.get('minuten'));
      link.hidden = !sectors.every(code => cards.some(item => item.minutes && item.minutes <= limit &&
        item.sectors.includes(code) && matches(subject, item.subject) && matchesKeywords(item, keywords)));
    }
    quick.hidden = !links.some(link => !link.hidden);
  }
  const groups = [...directory.querySelectorAll('section[aria-labelledby]')].map(section => ({
    section, link: directory.querySelector('nav a[href="#' + section.getAttribute('aria-labelledby') + '"]')
  }));
  if (cards.some(item => item.minutes !== null)) {
    form.querySelector('[data-duration-field]').hidden = false;
    form.querySelector('#source-duration-hint').hidden = false;
  }
  function selection() {
    const params = new URLSearchParams();
    for (const [key, field] of Object.entries(fields)) {
      const value = field.value.trim();
      if (value && field.validity.valid) params.set(key, field === duration ? String(duration.valueAsNumber) : value);
    }
    return params;
  }
  const selectionHash = params => params.size ? '#selectie?' + params : '';
  function readChoice(field, value) {
    imported.get(field)?.remove();
    imported.delete(field);
    invalidChoices.delete(field);
    const labels = choiceLabels.get(field);
    if (!labels.has(value)) {
      const values = value.split(',');
      if (values.every(key => key && (labels.has(key) || (field === sector && ['Overheid', 'Onderzoek'].includes(key)))) &&
          new Set(values).size === values.length) {
        const option = document.createElement('option');
        option.value = value;
        option.textContent = values.map(key => field === sector ? key : labels.get(key) || key).join(' of ');
        field.append(option);
        imported.set(field, option);
      } else {
        invalidChoices.add(field);
        field.value = '';
        return;
      }
    }
    field.value = value;
  }
  function showActions() {
    selectionActions.hidden = reset.hidden && !advanced.open;
  }
  function update(save = false, previousLimit = null) {
    if (titles?.open) titles.close();
    resultContext.hidden = true;
    markedHeading?.removeAttribute('aria-describedby');
    markedHeading = null;
    request = lessonRequest(query?.value, subjectNames, {guide:true});
    const needs = request?.needs || [];
    const subject = subjects.value.split(',').map(terms).filter(words => words.length);
    const goal = terms(goals.value), activity = terms(activities.value);
    const goalGroups = lessonQueryGroups(normalize(goals.value), {goal:true});
    const chosen = field => field.value.split(',').filter(Boolean);
    const sectorChoices = chosen(sector), languages = chosen(language), costs = chosen(cost), users = chosen(use);
    summary.hidden = !languages.length && !costs.length && !users.length;
    summary.textContent = [sectorChoices.join(' of '), users.map(code => choiceLabels.get(use).get(code)).join(' of '), languages.map(code => choiceLabels.get(language).get(code)).join(' of '), costs.join(' of ')].filter(Boolean).join(' · ');
    const invalid = !duration.validity.valid;
    const limit = invalid || !duration.value ? null : duration.valueAsNumber;
    const max = request?.minutes ? Math.min(limit || Infinity, request.minutes) : limit;
    lastLimit = max;
    const askMinutes = request?.lessonHour && !limit;
    showCriteria(max);
    duration.setAttribute('aria-invalid', String(invalid));
    const params = selection();
    const count = advancedFields.filter(field => field.value.trim() || !field.validity.valid).length;
    advancedCount.textContent = count ? ' (' + count + ' actief)' : '';
    if (save) {
      for (const [field, option] of imported) {
        if (option.value !== field.value) { option.remove(); imported.delete(field); }
      }
    }
    reset.hidden = !params.size && !invalid && !invalidChoices.size;
    share.disabled = invalid || Boolean(invalidChoices.size);
    showActions();
    const context = new URLSearchParams([['van', 'lesgids'], ...params]);
    if (save) {
      const state = {...history.state};
      delete state.lessonReturn;
      history.replaceState(state, '', location.pathname + location.search + selectionHash(params));
    }
    feedback.textContent = '';
    fallback.hidden = true;
    const visible = new Set(), sections = new Set(), shown = [];
    // A material can have several cards. Only count the matching versions and
    // keep the shortest known duration for each destination.
    const withoutDuration = new Map();
    const materials = new Set(), lessons = new Set();
    const topic = request?.topic ?? normalize(query?.value);
    const keywords = lessonQueryGroups(topic, {goal:Boolean(request)});
    const grades = (topic.match(/\bgroep [1-8](?: en [1-8])?\b/g) || []).flatMap(pair =>
      pair.match(/\d/g).map(n => new RegExp('\\bgroep (?:[1-8] (?:en )?)?' + n + '\\b')));
    const stages = topic.match(/\b(?:onderbouw|bovenbouw|brugklas)\b/g) || [];
    const concepts = grades.length ? keywords.filter(group => !/^(?:groep|\d+|herkennen|leerlingen|ai)$/.test(group[0][0])) : [];
    const codes = new Set([...sectorChoices, request?.sector].filter(Boolean));
    const subjectsUsed = new Set([subjects.value.trim(), request?.subject].filter(Boolean));
    const level = explore && codes.size === 1 && levelAlternative(topic, [...codes][0], subjectsUsed.size);
    const otherLevels = new Map();
    const canExplore = explore && (max || needs.length) && keywords.length && codes.size === 1 &&
      subjectsUsed.size <= 1 && subject.length <= 1;
    const candidates = [];
    const highlights = [...keywords.flatMap(group => group[0]), ...goal].filter(word => word.length >= 4);
    const possible = new Map();
    const evidence = needs.map(key => '✓ ' + NEEDS[key]);
    let worksheetCount = 0;
    for (const item of cards) {
      const group = '&groep=' + encodeURIComponent(item.group);
      let href = item.id;
      if (item.worksheet) href += '?' + context + group;
      else if (params.size) href += selectionHash(params) + group;
      item.link.setAttribute('href', href);
      const base = !invalid && !invalidChoices.size && !askMinutes &&
        (!request?.cost || item.cost === request.cost) && (!request?.language || item.languages.includes(request.language)) &&
        (!request?.subject || matches(terms(request.subject), item.subject)) &&
        (!languages.length || languages.some(code => item.languages.includes(code))) &&
        (!costs.length || costs.includes(item.cost)) &&
        (!users.length || users.some(user => item.users.includes(user))) &&
        (!subject.length || subject.some(words => matches(words, item.subject))) &&
        (matches(goal, item.goal) || matchesWithContext(goalGroups, item.goal, item.goalWords, item.goalContext)) &&
        matches(activity, item.activity);
      const sameSector = (!request?.sector || item.sectors.includes(request.sector)) &&
        (!sectorChoices.length || sectorChoices.some(choice => item.sectors.includes(choice)));
      // Page numbers and duration are not school grades. A specific lesson in
      // a larger pack must itself cover the requested topic.
      const correctGrade = grades.every(pattern => pattern.test(item.text));
      const sameTopic = base && correctGrade && stages.every(stage => item.words.includes(stage)) &&
        (sameSector || canExplore) && matchesKeywords(item, keywords) &&
        (!concepts.length || item.material || item.worksheet || concepts.some(group => coversTopic(item, [group])));
      const relevant = sameTopic && sameSector;
      if (level && base && sameSector && !sameTopic && otherLevels.size < 3 &&
          item.users.includes('klas') && (!max || (item.minutes && item.minutes <= max)) &&
          needs.every(key => requirementStatus(item, key) === 'free') && coversTopic(item, level.keywords)) {
        otherLevels.set(item.id, item);
      }
      if (canExplore && base && correctGrade && sameSector !== sameTopic) candidates.push({item, sameSector});
      const missing = relevant ? needs.filter(key => requirementStatus(item, key) !== 'free') : [];
      const matchesOtherFilters = relevant && !missing.length;
      if (matchesOtherFilters && max && !item.minutes) possible.set(item.id, {item, missing:'Duur onbekend'});
      if (relevant && missing.length === 1 && requirementStatus(item, missing[0]) !== 'required' &&
          (!max || (item.minutes && item.minutes <= max))) {
        possible.set(item.id, {item, missing:missingLabel(missing[0])});
      }
      if (max !== null && matchesOtherFilters) {
        const previous = withoutDuration.get(item.id);
        if (!previous || (item.minutes && item.minutes < previous)) withoutDuration.set(item.id, item.minutes);
      }
      item.card.hidden = !matchesOtherFilters || (max !== null && (item.minutes === null || item.minutes > max));
      const labels = previousLimit && item.minutes > previousLimit
        ? [item.minutes + ' min in plaats van ' + previousLimit + ' min', ...evidence] : evidence;
      explainMatch(item, highlights, labels);
      if (!item.card.hidden) {
        shown.push(item);
        if (item.worksheet && !visible.has(item.id)) worksheetCount++;
        if (!item.worksheet) (item.material ? materials : lessons).add(item.id);
        visible.add(item.id);
        sections.add(item.section);
      }
    }
    for (const id of visible) possible.delete(id);
    secondaryLinks.clear();
    showUncertain(possible);
    showOtherLesson(shown);
    for (const button of titleButtons) button.hidden = visible.size < 3 || !titles?.showModal;
    for (const {section, link} of groups) {
      section.hidden = !sections.has(section);
      if (link) link.hidden = section.hidden;
    }
    const lessonCount = lessons.size;
    for (const id of lessons) materials.delete(id);
    const counts = [];
    if (worksheetCount) counts.push(worksheetCount + (worksheetCount === 1 ? ' werkblad' : ' werkbladen'));
    if (materials.size) counts.push(materials.size + (materials.size === 1 ? ' materiaal van een maker' : ' materialen van makers'));
    if (lessonCount) counts.push(lessonCount + (lessonCount === 1 ? ' lesstart' : ' lesstarts'));
    const times = [...withoutDuration.values()];
    const unknown = times.filter(minutes => minutes === null).length;
    const shortest = Math.min(...times.filter(minutes => minutes !== null));
    const canExtend = !visible.size && Number.isFinite(shortest);
    const nextTime = shortest + (shortest === 1 ? ' minuut' : ' minuten');
    status.textContent = invalidChoices.has(sector) ? 'Onbekende onderwijssector in deze link. Kies een sector of wis de filters.'
      : invalidChoices.has(use) ? 'Onbekende doelgroep in deze link. Kies een doelgroep of wis de filters.'
      : invalidChoices.size ? 'Onbekende taal of kostenkeuze in deze link. Kies een andere waarde of wis de filters.'
      : invalid ? 'Vul bij de duur een heel aantal minuten van minimaal 1 in.'
      : askMinutes ? 'Hoe lang is uw lesuur? Kies de duur in minuten.'
      : counts.join(' en ') || (canExtend
        ? 'De kortste bekende duur bij deze keuzes is ' + nextTime + '.'
        : unknown ? 'Bij deze keuzes is in de Atlas geen vaste duur bekend.'
        : needs.length ? 'Geen les gevonden die aantoonbaar aan alle voorwaarden voldoet.'
        : 'Geen lesmateriaal in de lesgids bij deze keuzes. Pas uw zoekwoorden aan of wis de filters.');
    if (unknown && unknown !== times.length) status.textContent += (visible.size ? '. ' : ' ') + unknown +
      (unknown === 1 ? ' resultaat heeft' : ' resultaten hebben') + ' geen vaste duur in de Atlas.';
    if (hourChoices) hourChoices.hidden = !askMinutes || invalid || Boolean(invalidChoices.size);
    if (explore) {
      explore.replaceChildren();
      explore.hidden = true;
      if (!visible.size && !possible.size && !canExtend) {
        if (otherLevels.size) showOtherLevels(otherLevels, level, [...codes][0]);
        else if (candidates.length) showAlternatives(candidates, topic, keywords, [...codes][0], [...subjectsUsed][0], max, needs);
      }
    }
    extendDuration.hidden = !canExtend;
    if (canExtend) {
      extendDuration.textContent = 'Verruim tot ' + nextTime;
      extendDuration.value = String(shortest);
    }
    clearDuration.hidden = withoutDuration.size <= visible.size;
    if (!clearDuration.hidden) clearDuration.textContent = 'Bekijk ' + withoutDuration.size +
      (withoutDuration.size === 1 ? ' resultaat' : ' resultaten') + ' zonder tijdslimiet';
    const catalogFilters = ['sector', 'vak', 'q', 'language', 'cost'].filter(key => params.has(key));
    // A teacher question may need guidance outside the lesson directory.
    // Never broaden a time limit, a classroom requirement or a conflicting filter.
    const conflict = (request?.cost && costs.length && !costs.includes(request.cost)) ||
      (request?.language && languages.length && !languages.includes(request.language));
    if (conflict && !invalid && !invalidChoices.size) {
      status.textContent = 'De taal of kosten in uw vraag botsen met uw filters. Pas uw vraag aan of wis het filter.';
    }
    const widerSearch = !conflict && params.has('q') && !goal.length && !activity.length && !users.length &&
      !needs.length && !askMinutes && !possible.size && (!explore || explore.hidden) &&
      (!request?.sector || !sectorChoices.length || sectorChoices.includes(request.sector)) &&
      (!request?.subject || !subjects.value || subjects.value === request.subject);
    catalogSearch.hidden = Boolean((request && !widerSearch) || max || visible.size ||
      withoutDuration.size || invalidChoices.size || invalid || !catalogFilters.length);
    if (missingLesson) missingLesson.hidden = !widerSearch || catalogSearch.hidden;
    if (!catalogSearch.hidden) {
      const catalog = new URLSearchParams();
      if (!widerSearch) catalog.set('type', 'materials');
      for (const key of catalogFilters) catalog.set(key, params.get(key));
      if (widerSearch && request?.sector) catalog.set('sector', request.sector);
      if (widerSearch && request?.subject) catalog.set('vak', request.subject);
      if (widerSearch && (request?.language || request?.cost)) {
        const {text} = window.AtlasSearch.queryRequirements(params.get('q'));
        if (text) catalog.set('q', text);
        else catalog.delete('q');
        if (request.language) catalog.set('language', request.language);
        if (request.cost) catalog.set('cost', request.cost);
      }
      catalogSearch.setAttribute('href', '../#zoeken?' + catalog);
      if (widerSearch) {
        status.textContent = 'Geen lesmateriaal gevonden. De Atlas bevat ook handreikingen en andere bronnen.';
        catalogSearch.textContent = 'Zoek met dezelfde vraag in de hele Atlas';
      } else {
        catalogSearch.textContent = 'Doorzoek alle lesmaterialen op ' + catalogFilters.map(key => ({q:'trefwoord', language:'taal', cost:'kosten'})[key] || key).join(' en ');
      }
    }
    jump.hidden = !visible.size;
    if (jumps) jumps.hidden = !visible.size;
  }
  // Keep the originating card on this history entry only, never on a shared URL.
  directory.onclick = event => {
    const link = event.target.closest('a[href]');
    if (!link || link.target || link.hasAttribute('download') || event.defaultPrevented ||
        event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const card = link.closest('article');
    const item = card ? cards.find(entry => entry.card === card) :
      [...secondaryLinks].find(([, anchor]) => anchor === link)?.[0];
    if (!item) return;
    const lessonReturn = {id:item.id, group:item.group, hash:location.hash};
    history.replaceState({...history.state, lessonReturn}, '');
  };
  function restoreResult(item) {
    if (!item.card.hidden) return focusResult(item);
    const link = secondaryLinks.get(item);
    if (link) {
      link.closest('details').open = true;
      link.focus();
    }
  }
  function readLocation(event) {
    questionEdited = false;
    const raw = location.hash.startsWith('#selectie?') ? location.hash.slice('#selectie?'.length) : '';
    const params = new URLSearchParams(raw);
    for (const [key, field] of Object.entries(fields)) {
      if (choices.includes(field)) readChoice(field, params.get(key) || '');
      else field.value = (params.get(key) || '').slice(0, window.AtlasSearch.lessonFieldLimit(key));
    }
    if (advancedFields.some(field => field.value.trim())) advanced.open = true;
    update();
    const saved = history.state?.lessonReturn;
    if (saved?.hash === location.hash) {
      const item = cards.find(entry => entry.group === saved.group && entry.id === saved.id);
      if (item) {
        // pageshow also fires for cached pages. Wait out native scroll restoration.
        if (event) requestAnimationFrame(() => {
          if (location.hash === saved.hash) restoreResult(item);
        });
        return;
      }
    }
    if (params.getAll('groep').length === 1 && params.getAll('kaart').length === 1) {
      const slug = params.get('kaart');
      const target = cards.find(item => item.group === params.get('groep') &&
        item.id === (item.worksheet ? '../#' + slug : '../aanbod/' + slug + '/'));
      if (target) restoreResult(target);
    } else if (params.get('toon') === 'resultaten' && selection().size) {
      if (quick) quick.open = false;
      if (jump.hidden) focusHeading(status);
      else goToResults();
    }
  }
  function focusHeading(element, start = element) {
    element.setAttribute('tabindex', '-1');
    element.focus({preventScroll:true});
    start.scrollIntoView({block:'start', behavior:'instant'});
  }
  function showOtherLesson(shown, item = shown[0]) {
    if (!otherLesson) return; // A cached directory may predate the shortcut.
    // One shortcut only when both cards have a distinct destination.
    otherLesson.hidden = shown.length !== 2 || shown[0].id === shown[1].id;
    if (otherLesson.hidden) {
      otherLesson.onclick = null;
      return;
    }
    const other = shown[0] === item ? shown[1] : shown[0];
    otherLesson.querySelector('[data-other-direction]').textContent = other === shown[1] ? '↓' : '↑';
    otherLesson.querySelector('[data-other-title]').textContent = other.card.querySelector('h3').textContent;
    otherLesson.querySelector('[data-other-facts]').textContent = other.card.querySelector('.lesson-time').textContent;
    otherLesson.onclick = () => focusResult(other);
    item.card.querySelector('dl').after(otherLesson);
  }
  function showTitles() {
    const list = titles.querySelector('[data-title-list]');
    const search = titles.querySelector('input');
    const status = titles.querySelector('[role="status"]');
    // Keep the order of the visible cards, preferring the current section for a repeated lesson.
    const unique = new Map();
    for (const item of cards) {
      if (!item.card.hidden && (!unique.has(item.id) || item.card.contains(markedHeading))) unique.set(item.id, item);
    }
    const choices = [...unique.values()].map(item => {
      const button = document.createElement('button');
      button.type = 'button';
      const title = document.createElement('strong');
      title.textContent = item.card.querySelector('h3').textContent;
      const facts = document.createElement('span');
      facts.textContent = (item.minutes ? '' : 'Duur onbekend · ') + item.card.querySelector('.lesson-time').textContent;
      button.append(title, facts);
      if (item.card.contains(markedHeading)) {
        button.setAttribute('aria-current', 'true');
        facts.textContent += ' · Huidige kaart';
      }
      button.onclick = () => {
        titles.close();
        focusResult(item);
      };
      return { button, text:normalize(title.textContent) };
    });
    list.replaceChildren(...choices.map(choice => choice.button));
    titles.querySelector('[data-title-search]').hidden = choices.length <= 5;
    search.value = '';
    search.oninput = () => {
      const words = terms(search.value);
      for (const choice of choices) choice.button.hidden = !matches(words, choice.text);
      const count = choices.filter(choice => !choice.button.hidden).length;
      status.textContent = count ? count + (count === 1 ? ' titel' : ' titels') : 'Geen titel gevonden. Probeer een ander woord.';
      list.scrollTop = 0;
    };
    search.oninput();
    titles.querySelector('[data-close-titles]').onclick = () => titles.close();
    titles.showModal();
  }
  for (const button of titleButtons) button.onclick = showTitles;
  function focusResult(item) {
    const heading = item.card.querySelector('h3');
    const shown = cards.filter(entry => !entry.card.hidden);
    const total = new Set(shown.map(entry => entry.id)).size;
    // Repeated destinations in different sections have no unique list position.
    const label = total === 1 ? '1 resultaat' : total !== shown.length ? total + ' resultaten'
      : 'Resultaat ' + (shown.indexOf(item) + 1) + ' van ' + total;
    const time = duration.value ? 'max. ' + duration.value + ' min' : '';
    position.textContent = [label, summary.textContent, subjects.value, query?.value, goals.value, activities.value, time]
      .filter(Boolean).join(' · ');
    item.card.prepend(resultContext);
    resultContext.hidden = false;
    showOtherLesson(shown, item);
    markedHeading?.removeAttribute('aria-describedby');
    markedHeading = heading;
    heading.setAttribute('aria-describedby', 'lesson-position');
    focusHeading(heading, resultContext);
    // At high zoom or with long filters, give the focused heading priority.
    const rect = heading.getBoundingClientRect();
    if (rect.bottom > window.innerHeight) {
      heading.scrollIntoView({block:rect.height >= window.innerHeight ? 'start' : 'nearest', behavior:'instant'});
    }
  }
  (resultContext.querySelector('[data-change-filters]') || resultContext.querySelector('button')).onclick = () => {
    sector.focus({preventScroll:true});
    form.scrollIntoView({block:'start', behavior:'instant'});
  };
  function goToResults() {
    const card = cards.find(item => !item.card.hidden);
    if (card) focusResult(card);
  }
  // The guide updates while typing. Only a deliberate confirmation of a new
  // question counts, never intermediate text, a shared link or history restore.
  function confirmQuestion(event) {
    if (!questionEdited || !event?.isTrusted || !query?.value.trim() || invalidChoices.size ||
        !duration.validity.valid || (request?.lessonHour && !duration.value)) return;
    questionEdited = false;
    try {
      window.AtlasInteresse?.zoek(query.value)?.(jump.hidden ? 'leeg' : 'treffers');
    } catch { /* A missing or blocked counter must not prevent navigation. */ }
  }
  jump.onclick = event => { confirmQuestion(event); goToResults(); };
  for (const button of hourChoices?.querySelectorAll('button') || []) button.onclick = () => {
    if (!button.value) return duration.focus();
    duration.value = button.value;
    update(true);
    if (jump.hidden) focusHeading(status);
    else goToResults();
  };
  extendDuration.onclick = () => {
    applyQuestion('minutes');
    duration.value = extendDuration.value;
    update(true, lastLimit);
    goToResults();
  };
  clearDuration.onclick = () => {
    applyQuestion('minutes');
    duration.value = '';
    update(true);
    goToResults();
  };
  for (const {section, link} of groups) link?.addEventListener('click', event => {
    if (!selection().size || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    focusHeading(section.querySelector('h2'));
  });
  advanced.ontoggle = showActions;
  share.onclick = async () => {
    if (!form.reportValidity()) return;
    const address = location.origin + location.pathname + selectionHash(selection());
    try {
      await navigator.clipboard.writeText(address);
      feedback.textContent = 'Link naar deze lesselectie gekopieerd.';
    } catch {
      fallback.hidden = false;
      const input = fallback.querySelector('input');
      input.value = address;
      input.focus();
      input.select();
    }
  };
  form.addEventListener('input', event => {
    const field = event.target;
    if (field === query) questionEdited = event.isTrusted;
    invalidChoices.delete(field);
    update(true);
    if (event.isTrusted && (field === sector || field === use) && field.value) {
      try {
        window.AtlasInteresse?.keuze(field === sector ? 'sector' : 'doelgroep', field.value);
      } catch { /* Keep filtering independent of the counter. */ }
    }
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    confirmQuestion(event);
    if (request?.lessonHour && !duration.value && !hourChoices) duration.focus();
    else if (!jump.hidden) goToResults();
    else focusHeading(status);
  });
  // The reset button disappears. Restore keyboard focus without opening a touch keyboard.
  let keyboardReset = false;
  reset.onclick = event => { keyboardReset = event.detail === 0; };
  form.addEventListener('reset', event => {
    const returnToSearch = keyboardReset;
    keyboardReset = false;
    questionEdited = false;
    requestAnimationFrame(() => {
      if (event.defaultPrevented) return;
      const stillOnReset = returnToSearch && document.activeElement === reset;
      invalidChoices.clear();
      update(true);
      if (stillOnReset) {
        (query || sector).focus({preventScroll:true});
        form.scrollIntoView({block:'start', behavior:'instant'});
      }
    });
  });
  window.addEventListener('hashchange', readLocation);
  window.addEventListener('pageshow', readLocation);
  form.hidden = false;
  readLocation();
})();
