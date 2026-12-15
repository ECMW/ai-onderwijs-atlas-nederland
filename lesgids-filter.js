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
  const feedback = form.querySelector('[data-copy-feedback]');
  const fallback = form.querySelector('[data-copy-fallback]');
  const resultContext = directory.querySelector('[data-result-context]');
  const otherLesson = directory.querySelector('.directory-other-lesson');
  const titles = directory.querySelector('.lesson-titles');
  const titleButtons = directory.querySelectorAll('[data-show-titles]');
  const position = resultContext.querySelector('#lesson-position');
  const summary = form.querySelector('[data-directory-choices]');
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
    return {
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
  const terms = value => normalize(value).split(' ').filter(Boolean);
  const matches = (words, text) => words.every(word => text.includes(word));
  const matchesKeywords = (item, keywords) =>
    groupsMatch(keywords, item.text, token => wordMatches(item.words, token, true)) ||
    (item.worksheet && matchesWithContext(keywords, item.text, item.words, item.tasks));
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
  function update(save = false) {
    if (titles?.open) titles.close();
    resultContext.hidden = true;
    markedHeading?.removeAttribute('aria-describedby');
    markedHeading = null;
    const subject = subjects.value.split(',').map(terms).filter(words => words.length);
    const goal = terms(goals.value), activity = terms(activities.value);
    const goalGroups = lessonQueryGroups(normalize(goals.value), {goal:true});
    const chosen = field => field.value.split(',').filter(Boolean);
    const sectorChoices = chosen(sector), languages = chosen(language), costs = chosen(cost), users = chosen(use);
    summary.hidden = !languages.length && !costs.length && !users.length;
    summary.textContent = [sectorChoices.join(' of '), users.map(code => choiceLabels.get(use).get(code)).join(' of '), languages.map(code => choiceLabels.get(language).get(code)).join(' of '), costs.join(' of ')].filter(Boolean).join(' · ');
    const invalid = !duration.validity.valid;
    const max = invalid || !duration.value ? null : duration.valueAsNumber;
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
    const keywords = lessonQueryGroups(normalize(query?.value));
    let worksheetCount = 0;
    for (const item of cards) {
      const group = '&groep=' + encodeURIComponent(item.group);
      let href = item.id;
      if (item.worksheet) href += '?' + context + group;
      else if (params.size) href += selectionHash(params) + group;
      item.link.setAttribute('href', href);
      const matchesOtherFilters = !invalid && !invalidChoices.size && (!languages.length || languages.some(code => item.languages.includes(code))) &&
        (!costs.length || costs.includes(item.cost)) && (!sectorChoices.length || sectorChoices.some(choice => item.sectors.includes(choice))) &&
        (!users.length || users.some(user => item.users.includes(user))) &&
        matchesKeywords(item, keywords) &&
        (!subject.length || subject.some(words => matches(words, item.subject))) &&
        (matches(goal, item.goal) || matchesWithContext(goalGroups, item.goal, item.goalWords, item.goalContext)) &&
        matches(activity, item.activity);
      if (max !== null && matchesOtherFilters) {
        const previous = withoutDuration.get(item.id);
        if (!previous || (item.minutes && item.minutes < previous)) withoutDuration.set(item.id, item.minutes);
      }
      item.card.hidden = !matchesOtherFilters || (max !== null && (item.minutes === null || item.minutes > max));
      if (!item.card.hidden) {
        shown.push(item);
        if (item.worksheet && !visible.has(item.id)) worksheetCount++;
        if (!item.worksheet) (item.material ? materials : lessons).add(item.id);
        visible.add(item.id);
        sections.add(item.section);
      }
    }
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
      : counts.join(' en ') || (canExtend
        ? 'De kortste bekende duur bij deze keuzes is ' + nextTime + '.'
        : unknown ? 'Bij deze keuzes is in de Atlas geen vaste duur bekend.'
        : 'Geen lesmateriaal in de lesgids bij deze keuzes. Pas uw zoekwoorden aan of wis de filters.');
    if (unknown && unknown !== times.length) status.textContent += (visible.size ? '. ' : ' ') + unknown +
      (unknown === 1 ? ' resultaat heeft' : ' resultaten hebben') + ' geen vaste duur in de Atlas.';
    extendDuration.hidden = !canExtend;
    if (canExtend) {
      extendDuration.textContent = 'Verruim tot ' + nextTime;
      extendDuration.value = String(shortest);
    }
    clearDuration.hidden = withoutDuration.size <= visible.size;
    if (!clearDuration.hidden) clearDuration.textContent = 'Bekijk ' + withoutDuration.size +
      (withoutDuration.size === 1 ? ' resultaat' : ' resultaten') + ' zonder tijdslimiet';
    const catalogFilters = ['sector', 'vak', 'q', 'language', 'cost'].filter(key => params.has(key));
    catalogSearch.hidden = visible.size > 0 || withoutDuration.size > 0 || invalidChoices.size > 0 || invalid || !catalogFilters.length;
    if (!catalogSearch.hidden) {
      const catalog = new URLSearchParams({type:'materials'});
      for (const key of catalogFilters) catalog.set(key, params.get(key));
      catalogSearch.setAttribute('href', '../#zoeken?' + catalog);
      catalogSearch.textContent = 'Doorzoek alle lesmaterialen op ' + catalogFilters.map(key => ({q:'trefwoord', language:'taal', cost:'kosten'})[key] || key).join(' en ');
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
    const item = card && cards.find(entry => entry.card === card);
    if (!item) return;
    const lessonReturn = {id:item.id, group:item.group, hash:location.hash};
    history.replaceState({...history.state, lessonReturn}, '');
  };
  function readLocation(event) {
    const raw = location.hash.startsWith('#selectie?') ? location.hash.slice('#selectie?'.length) : '';
    const params = new URLSearchParams(raw);
    for (const [key, field] of Object.entries(fields)) {
      if (choices.includes(field)) readChoice(field, params.get(key) || '');
      else field.value = (params.get(key) || '').slice(0, field === subjects ? window.AtlasSearch.SUBJECT_LIMIT : 160);
    }
    if (advancedFields.some(field => field.value.trim())) advanced.open = true;
    update();
    const saved = history.state?.lessonReturn;
    if (saved?.hash === location.hash) {
      const item = cards.find(entry => !entry.card.hidden && entry.group === saved.group && entry.id === saved.id);
      if (item) {
        // pageshow also fires for cached pages. Wait out native scroll restoration.
        if (event) requestAnimationFrame(() => {
          if (location.hash === saved.hash && !item.card.hidden) focusResult(item);
        });
        return;
      }
    }
    if (params.getAll('groep').length === 1 && params.getAll('kaart').length === 1) {
      const slug = params.get('kaart');
      const target = cards.find(item => !item.card.hidden && item.group === params.get('groep') &&
        item.id === (item.worksheet ? '../#' + slug : '../aanbod/' + slug + '/'));
      if (target) focusResult(target);
    } else if (params.get('toon') === 'resultaten' && selection().size) {
      if (quick) quick.open = false;
      goToResults();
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
  jump.onclick = goToResults;
  extendDuration.onclick = () => {
    duration.value = extendDuration.value;
    update(true);
    goToResults();
  };
  clearDuration.onclick = () => {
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
  form.addEventListener('input', event => { invalidChoices.delete(event.target); update(true); });
  form.addEventListener('submit', event => event.preventDefault());
  form.addEventListener('reset', () => requestAnimationFrame(() => { invalidChoices.clear(); update(true); }));
  window.addEventListener('hashchange', readLocation);
  window.addEventListener('pageshow', readLocation);
  form.hidden = false;
  readLocation();
})();
