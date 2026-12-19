// Browser-like smoke tests: execute the actual scripts in index.html order.
// The small DOM below supplies only the selectors used by the tested routes.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const root = path.resolve(process.env.ATLAS_SITE_ROOT || path.join(__dirname, '..'));
const page = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const scripts = [...page.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)]
  .filter(match => !match[1].includes('application/ld+json'))
  .map(match => ({ src: /\bsrc="([^"]+)"/.exec(match[1])?.[1], code: match[2] }));

class Element {
  constructor(tagName = 'div', attributes = {}, parent = null) {
    this.tagName = tagName.toUpperCase(); this.attributes = attributes;
    this.parent = parent; this.children = []; this.dataset = {};
    this.textContent = ''; this.value = attributes.value || ''; this.checked = 'checked' in attributes;
    this.name = attributes.name || '';
    Object.entries(attributes).filter(([key]) => key.startsWith('data-')).forEach(([key, value]) => {
      this.dataset[key.slice(5).replace(/-([a-z])/g, (_, letter) => letter.toUpperCase())] = value;
    });
    const classes = new Set((attributes.class || '').split(/\s+/).filter(Boolean));
    this.classList = { contains: key => classes.has(key), add: key => classes.add(key),
      remove: key => classes.delete(key), toggle: (key, force) => {
        const add = force === undefined ? !classes.has(key) : force;
        add ? classes.add(key) : classes.delete(key); return add;
      } };
  }
  set innerHTML(html) {
    this.html = html; this.children = []; if (this.onRender) this.onRender(html);
    let current = this;
    for (const token of html.matchAll(/<(\/?)([a-z][\w-]*)([^>]*?)>/gi)) {
      const [, close, name, raw] = token;
      if (close) { if (current !== this) current = current.parent; continue; }
      const attributes = {};
      for (const attr of raw.matchAll(/([^\s=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s]+)))?/g)) {
        attributes[attr[1]] = attr[2] ?? attr[3] ?? attr[4] ?? '';
      }
      const node = new Element(name, attributes, current); current.children.push(node);
      if (!['input', 'br', 'hr', 'img', 'meta', 'link'].includes(name.toLowerCase())) current = node;
    }
  }
  get innerHTML() { return this.html || ''; }
  append(...nodes) {
    for (const node of nodes) {
      if (typeof node === 'string') { this.textContent += node; continue; }
      node.parent = this; this.children.push(node);
    }
  }
  after(node) { node.parent = this.parent; this.parent.children.splice(this.parent.children.indexOf(this) + 1, 0, node); }
  remove() { this.parent.children = this.parent.children.filter(node => node !== this); }
  replaceChildren(...nodes) { this.children = []; this.append(...nodes); }
  matches(selector) {
    if (selector.includes(':checked') && !this.checked) return false;
    selector = selector.replace(/:checked/g, '');
    const tag = /^[a-z][\w-]*/i.exec(selector)?.[0];
    if (tag && this.tagName !== tag.toUpperCase()) return false;
    const outsideAttributes = selector.replace(/\[[^\]]*\]/g, '');
    for (const [, kind, value] of outsideAttributes.matchAll(/([.#])([\w-]+)/g)) {
      if (kind === '.' ? !this.classList.contains(value) : this.attributes.id !== value) return false;
    }
    for (const [, key, operation, value] of selector.matchAll(/\[([\w-]+)(?:(\^?=)"([^"]*)")?\]/g)) {
      if (!(key in this.attributes)) return false;
      if (operation === '=' && this.attributes[key] !== value) return false;
      if (operation === '^=' && !this.attributes[key].startsWith(value)) return false;
    }
    return true;
  }
  querySelectorAll(selector) {
    const alternatives = selector.split(','); const found = [];
    const walk = node => {
      for (const child of node.children) {
        const matched = alternatives.some(alternative => {
          // Whitespace inside a quoted attribute is not a descendant selector.
          const parts = alternative.trim().match(/(?:[^\s"']|"[^"]*"|'[^']*')+/g);
          if (!child.matches(parts.at(-1))) return false;
          let ancestor = child.parent;
          for (let index = parts.length - 2; index >= 0; index--) {
            while (ancestor && !ancestor.matches(parts[index])) ancestor = ancestor.parent;
            if (!ancestor) return false; ancestor = ancestor.parent;
          }
          return true;
        });
        if (matched) found.push(child); walk(child);
      }
    };
    walk(this); return found;
  }
  querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
  closest(selector) { return this.matches(selector) ? this : this.parent?.closest(selector) || null; }
  contains(other) { return Boolean(other && (other === this || this.contains(other.parent))); }
  getAttribute(name) { return this.attributes[name] ?? null; }
  hasAttribute(name) { return name in this.attributes; }
  setAttribute(name, value) { this.attributes[name] = String(value); }
  removeAttribute(name) { delete this.attributes[name]; }
  addEventListener() {}
  focus() { this.closest('document').activeElement = this; }
  getBoundingClientRect() { return { top: 0, bottom: 0 }; }
}

function checkSkipLink(document, location, window) {
  const href = location.href;
  const main = document.querySelector('main');
  let focused, scrolledTo;
  main.focus = () => { focused = main; };
  window.scrollTo = options => { scrolledTo = options.top; };
  const skip = document.querySelector('a.skip');
  const activation = new Event('click', {cancelable:true});
  skip.onclick?.(activation);
  if (!activation.defaultPrevented) location.hash = skip.getAttribute('href');
  assert.equal(location.href, href);
  assert.equal(focused, main);
  assert.equal(scrolledTo, 0);
}

test('a material keeps the guide selection on reload and leaves a clean address for sharing', () => {
  const script = fs.readFileSync(path.join(root, 'material-share.js'), 'utf8');
  const href = 'https://aionderwijsatlas.nl/aanbod/les-een/?via=linkedin';
  const location = new URL(href + '#selectie?sector=VO&q=voorbeeld&groep=vo');
  const history = {state:{}, replaceState(state, _, url) { this.state = state; location.href = new URL(url, location).href; }};
  function open() {
    const guide = {closest:() => ({dataset:{atlasPublicMaterial:'les-een'}})};
    const panel = {querySelectorAll:() => []};
    const document = {querySelector:s => s === '.material-share' ? panel : guide, querySelectorAll:() => []};
    vm.runInNewContext(script, {document, location, history, URLSearchParams});
    return guide;
  }
  assert.equal(open().hash, 'selectie?sector=VO&q=voorbeeld&groep=vo&kaart=les-een');
  assert.equal(location.href, href);
  assert.equal(open().textContent, 'Terug naar uw lesselectie');
  history.state = null;
  assert.equal(open().hash, undefined);
});

async function checkLessonTitles(open, base) {
  const url = base + '#selectie?sector=VO&vak=Biologie';
  const page = open(url, true);
  const dialog = page.document.querySelector('.lesson-titles');
  const search = dialog.querySelector('input');
  const rows = () => dialog.querySelectorAll('[data-title-list] button').filter(button => !button.hidden);
  const trigger = page.form.querySelector('[data-show-titles]');
  assert.equal(trigger.hidden, false);
  for (const id of page.visible()) {
    const card = page.document.querySelector('[data-id="' + id + '"]');
    card.querySelector('h3').textContent = id;
    card.querySelector('.lesson-time').textContent = id === 'doelles' ? '45 minuten volgens de maker · Gratis' : 'Gratis';
  }
  trigger.onclick();
  assert.equal(dialog.open, true);
  assert.equal(dialog.querySelector('[data-title-search]').hidden, true);
  assert.deepEqual(rows().map(button => button.querySelector('strong').textContent), page.visible());
  assert.equal(rows()[0].querySelector('span').textContent, '45 minuten volgens de maker · Gratis');
  assert.equal(rows()[2].querySelector('span').textContent, 'Duur onbekend · Gratis');
  rows()[2].onclick();
  assert.equal(dialog.open, false);
  assert.equal(page.document.activeElement, page.document.querySelector('[data-id="kiemproef"] h3'));
  assert.match(page.document.querySelector('#lesson-position').textContent, /3 van 3/);
  assert.equal(page.location.href, url);
  assert.equal(await page.share(), url);
  page.document.querySelector('[data-result-context] [data-show-titles]').onclick();
  assert.equal(rows()[2].getAttribute('aria-current'), 'true');
  dialog.querySelector('[data-close-titles]').onclick();
  assert.equal(dialog.open, false);
  page.form.querySelector('[data-filter-minutes]').value = '45';
  page.events.dispatchEvent(new Event('input'));
  assert.equal(trigger.hidden, true);
  page.reset();
  trigger.onclick();
  assert.equal(dialog.querySelector('[data-title-search]').hidden, false);
  assert.equal(rows().length, page.visible().length);
  search.value = 'KIEM';
  search.oninput();
  assert.equal(rows().length, 1);
  assert.equal(page.visible().length, 6);
  rows()[0].onclick();
  assert.equal(page.location.href, base);
  assert.equal(page.document.querySelector('[data-result-context]').hidden, false);
}

test('a shared lesson directory selection reopens with the same sector, subject and goal, and reset restores all lessons', async () => {
  const script = ['atlas-search.js', 'lesgids-filter.js'].map(name => fs.readFileSync(path.join(root, name), 'utf8')).join('\n');
  const template = fs.readFileSync(path.join(__dirname, '../scripts/lesson_directory.html'), 'utf8');
  const cases = [
    ['doelles', 'VO', 'Biologie', 'Voedselweb tekenen'], ['ander-niveau', 'HBO', 'Biologie', 'Voedselweb tekenen'],
    ['ander-vak', 'VO', 'Aardrijkskunde', 'Voedselweb tekenen'], ['ander-doel', 'VO', 'Biologie', 'Planten herkennen'],
    ['kiemproef', 'VO', 'Biologie', 'Een eerlijke vergelijking bij kieming'], ['oefenvragen', '', 'Wiskunde', 'Procenten berekenen']
  ];
  function open(href, timed = false, shortcut = '', savedState = null, account = 'ai-free') {
    const location = new URL(href), document = new Element('document'), events = new EventTarget();
    const cards = cases.map(([id, sector]) => {
      const worksheet = id === 'kiemproef' || id === 'oefenvragen';
      const pupil = worksheet ? '<a class="pupil" href="./leerling/' + id + '/"></a>' : '';
      const time = timed && id === 'doelles' ? '<data data-directory-minutes value="45"></data>' : '';
      return '<article data-id="' + id + '"' + (worksheet ? ' data-worksheet' : '') + '><span data-directory-sectors="' + sector +
        '" data-directory-language="' + (id === 'ander-doel' ? 'en' : 'nl') + '" data-directory-cost="' + (id === 'ander-vak' ? 'Betaald' : 'Gratis') + '"></span><h3></h3><dl><dt>Vakgebied</dt><dd data-directory-subject></dd><dt>Leerdoel</dt><dd data-directory-goal></dd></dl>' + pupil +
        '<strong class="lesson-time">' + time + '</strong><a class="directory-card-link" href="' + (worksheet ? '../#werkblad-' + id : '../aanbod/' + id + '/') + '"></a></article>';
    });
    document.innerHTML = template.replace('$sector_options', ['VO', 'MBO', 'HBO'].map(id => '<option value="' + id + '"></option>').join(''))
      .replace('$language_options', '<option value="nl">Nederlands</option><option value="en">Engels</option>')
      .replace('$cost_options', '<option value="Gratis">Gratis</option><option value="Betaald">Betaald</option>')
      .replace('$sections', '<section aria-labelledby="vo">' + cards.slice(0, 4).join('') +
      '</section><section aria-labelledby="werkbladen">' + cards.slice(4).join('') + '</section>');
    if (shortcut) document.querySelector('[data-quick-lessons] a').setAttribute('href', shortcut);
    const dialog = document.querySelector('.lesson-titles');
    dialog.showModal = () => { dialog.open = true; };
    dialog.close = () => { dialog.open = false; };
    const form = document.querySelector('[data-directory-filter]');
    document.createElement = name => new Element(name);
    const select = form.querySelector('[data-filter-sector]');
    select.append = option => {
      select.children.push(option);
      option.remove = () => { select.children = select.children.filter(other => other !== option); };
    };
    document.querySelectorAll('article').forEach((card, i) => {
      card.prepend = child => {
        child.parent.children = child.parent.children.filter(item => item !== child);
        child.parent = card;
        card.children.unshift(child);
        child.scrollIntoView = () => { document.scrolledCard = card.dataset.id; };
      };
      const facts = card.querySelector('dl');
      facts.after = child => {
        child.parent.children = child.parent.children.filter(item => item !== child);
        child.parent = card;
        card.children.splice(card.children.indexOf(facts) + 1, 0, child);
      };
      card.querySelector('[data-directory-subject]').textContent = cases[i][2];
      card.querySelector('[data-directory-goal]').textContent = cases[i][3];
      card.querySelector('h3').scrollIntoView = () => { document.scrolledCard = card.dataset.id; };
    });
    for (const card of document.querySelectorAll('article')) {
      const metadata = card.querySelector('[data-directory-language]');
      metadata.dataset.gebruik = card.dataset.id === 'ander-doel' ? 'team' : 'klas';
      if (card.dataset.id === 'doelles') {
        metadata.dataset.searchContext = 'unplugged energieverbruik waterverbruik leerlingen';
        metadata.dataset.device = 'free';
        metadata.dataset.account = account;
      }
      if (card.dataset.id === 'ander-doel') metadata.dataset.account = 'required';
      if (card.dataset.id === 'doelles') metadata.dataset.goalContext = 'relaties controleren';
      if (card.dataset.id === 'oefenvragen') metadata.dataset.exercises = 'Hoeveel procent is het aantal fietsen gestegen?';
    }
    const fields = form.querySelectorAll('input,select');
    for (const field of fields) field.validity = {valid:true};
    Object.defineProperty(form.querySelector('[data-filter-minutes]'), 'valueAsNumber', {
      get() { return this.value ? Number(this.value) : NaN; }
    });
    const formListeners = {};
    form.addEventListener = (name, handler) => {
      formListeners[name] = handler;
      events.addEventListener(name, handler);
    };
    form.reportValidity = () => true;
    let copied;
    const window = new EventTarget();
    const history = {state:savedState, replaceState(state, _, url) {
      this.state = state;
      if (url !== undefined) location.href = new URL(url, location).href;
    }};
    vm.runInNewContext(script, {document, location, URLSearchParams, window, history,
      navigator:{clipboard:{writeText:async url => { copied = url; }}}, requestAnimationFrame:callback => callback()});
    return {form, location, events, document, history, window, formListeners, show:() => window.dispatchEvent(new Event('pageshow')),
      skip:() => checkSkipLink(document, location, window),
      visible:() => document.querySelectorAll('article').filter(card => !card.hidden).map(card => card.dataset.id),
      share:async () => { await form.querySelector('[data-share-lessons]').onclick(); return copied; },
      reset:() => { fields.forEach(field => { field.value = ''; }); events.dispatchEvent(new Event('reset')); }};
  }
  const base = 'https://example.org/lesmateriaal/';
  {
    const activity = 'Ik zoek voor het vo een les waarin leerlingen binnen drie kwartier zonder computer een voedselweb tekenen.';
    const results = question => open(base + '#selectie?q=' + encodeURIComponent(question), true).visible();
    assert.deepEqual(results(activity), ['doelles']);
    // A condition near the end must also survive sharing and reopening.
    const long = 'Ik zoek voor mijn leerlingen in het voortgezet onderwijs een les waarin leerlingen bij biologie zonder computer een voedselweb tekenen, binnen drie kwartier';
    assert.ok((long + ' zonder account').length > 160);
    const selection = open(base + '#selectie?q=' + encodeURIComponent(long), true);
    assert.deepEqual(selection.visible(), ['doelles']);
    const restored = open(await selection.share(), true);
    assert.equal(restored.form.querySelector('[data-filter-query]').value, long);
    assert.deepEqual(restored.visible(), ['doelles']);
    assert.deepEqual(results(long + ' zonder account'), []);
    for (const moreSpecific of [activity.replace('drie kwartier', '40 minuten'), activity.replace('computer', 'account'),
      activity.replace('voedselweb', 'voedselweb met walvissen'), activity.replace('het vo', 'groep 8')]) {
      assert.deepEqual(results(moreSpecific), [], moreSpecific);
    }
  }
  // Replay actual guide handlers. The optional module receives a confirmed
  // edit, never a link, a restored value or each individual keystroke.
  const guide = open(base + '#selectie?sector=VO&q=voedselweb');
  guide.form.querySelector('[role="status"]').scrollIntoView = () => {};
  const measurements = [];
  guide.window.AtlasInteresse = {
    keuze: (key, value) => measurements.push([key, value]),
    zoek: () => outcome => measurements.push(outcome)
  };
  const edit = (name, value, isTrusted = true) => {
    const target = guide.form.querySelector('[data-filter-' + name + ']');
    target.value = value;
    guide.formListeners.input({target, isTrusted});
  };
  const confirm = () => guide.formListeners.submit({preventDefault() {}, isTrusted:true});
  const jump = () => guide.form.querySelector('[data-go-lessons]').onclick({isTrusted:true});
  guide.show();
  jump();
  edit('query', 'voedselweb', false);
  confirm();
  edit('query', 'voedsel');
  edit('query', 'voedselweb');
  assert.deepEqual(measurements, []);
  jump(); confirm();
  edit('sector', 'VO');
  edit('use', 'klas');
  edit('query', 'xyzabc');
  confirm();
  assert.deepEqual(measurements, ['treffers', ['sector','VO'], ['doelgroep','klas'], 'leeg']);
  edit('query','voedselweb');
  guide.show(); confirm();
  assert.equal(measurements.length, 4);
  guide.window.AtlasInteresse.zoek = () => { throw Error('blocked'); };
  edit('query','voedselweb');
  jump();
  assert.ok(guide.visible().includes('doelles'));
  const normal = open(base + '#selectie?q=Waar+vind+ik+een+les+voor+vo+over+waterverbruik', true);
  assert.deepEqual(normal.visible(), ['doelles']);
  const missingStage = open(base + '#selectie?sector=VO&q=voedselweb+tekenen+onderbouw+havo+vwo', true);
  assert.deepEqual(missingStage.visible(), []);
  assert.match(missingStage.form.querySelector('[role="status"]').textContent, /Geen exacte treffer.*onderbouw havo vwo/);
  assert.equal(missingStage.form.querySelector('[data-explore] details').open, true);
  assert.match(missingStage.form.querySelector('[data-explore] a').getAttribute('href'), /doelles/);
  for (const suffix of ['&minuten=30', '&language=en', '&cost=Betaald&minuten=45', '&gebruik=team', '&doel=walvis']) {
    const constrained = open(base + '#selectie?sector=VO&q=voedselweb+tekenen+onderbouw+havo+vwo' + suffix, true);
    assert.deepEqual(constrained.visible(), []);
    assert.equal(constrained.form.querySelector('[data-explore]').hidden, true, suffix);
  }
  const fromQuestion = open(base + '#selectie?q=vo+voedselweb+30+min+zonder+computer', true);
  assert.deepEqual(fromQuestion.visible(), []);
  const longer = fromQuestion.form.querySelector('[data-extend-duration]');
  assert.equal(longer.value, '45');
  longer.onclick();
  assert.deepEqual(fromQuestion.visible(), ['doelles']);
  assert.deepEqual(open(await fromQuestion.share(), true).visible(), ['doelles']);
  const noAccount = open(base + '#selectie?sector=VO&q=zonder+account&minuten=45', true);
  assert.deepEqual(noAccount.visible(), []);
  const unknownList = noAccount.document.querySelector('[data-uncertain] ul');
  assert.equal(unknownList.children.length, 1);
  assert.ok(unknownList.querySelector('a').getAttribute('href').includes('doelles'));
  for (const phrase of ['zonder leerlingaccount', 'geen studentenaccount nodig', 'volledig zonder account']) {
    const result = open(base + '#selectie?sector=VO&q=' + encodeURIComponent(phrase) + '&minuten=45', true);
    assert.deepEqual(result.visible(), [], phrase);
    assert.ok(result.document.querySelector('[data-uncertain] a').getAttribute('href').includes('doelles'));
  }
  assert.deepEqual(open(base + '#selectie?sector=VO&q=zonder+AI-account&minuten=45', true).visible(), ['doelles']);
  const teacherDemo = q => open(base + '#selectie?sector=VO&q=' + encodeURIComponent(q) +
    '&minuten=45', true, '', null, 'learner-free').visible();
  for (const q of ['zonder leerlingaccount', 'zonder leerling- of studentenaccount', 'geen studentenaccount nodig',
    'docentaccount toegestaan maar geen leerlingaccount', 'zonder computer en leerlingaccount']) {
    assert.deepEqual(teacherDemo(q), ['doelles'], q);
  }
  for (const q of ['zonder account', 'zonder inloggen', 'zonder AI-account', 'zonder AI-account en leerlingaccount']) {
    assert.deepEqual(teacherDemo(q), [], q);
  }
  assert.deepEqual(open(base + '#selectie?sector=VO&q=zonder+AI-account+zonder+computer&minuten=45', true).visible(), ['doelles']);
  const unspecified = open(base + '#selectie?q=vo+voedselweb+1+lesuur', true);
  assert.deepEqual(unspecified.visible(), []);
  assert.match(unspecified.form.querySelector('[role="status"]').textContent, /Hoe lang is uw lesuur/);
  const hour = unspecified.form.querySelector('[data-hour-choices]');
  assert.equal(hour.hidden, false);
  hour.querySelector('[value="45"]').onclick();
  assert.equal(hour.hidden, true);
  assert.deepEqual(unspecified.visible(), ['doelles']);
  assert.deepEqual(open(await unspecified.share(), true).visible(), ['doelles']);
  assert.deepEqual(open(base + '#selectie?q=vo+voedselweb+1+lesuur&minuten=45', true).visible(), ['doelles']);
  // An alternative never becomes a result. Its link carries the original selection.
  const across = open(base + '#selectie?sector=MBO&vak=Biologie&q=voedselweb+zonder+computer&minuten=45', true);
  const otherSector = across.form.querySelector('[data-explore]');
  assert.deepEqual(across.visible(), []);
  assert.equal(otherSector.querySelectorAll('a').length, 1);
  assert.match(otherSector.querySelector('span').textContent, /VO in plaats van MBO.*45 min.*Zonder computer/);
  const otherLink = otherSector.querySelector('a');
  assert.match(otherLink.getAttribute('href'), /doelles.*voedselweb.*sector=MBO.*minuten=45/);
  across.document.querySelector('main').onclick({target:otherLink});
  const returned = open(across.location.href, true, '', across.history.state);
  returned.show();
  assert.equal(returned.document.activeElement, returned.form.querySelector('[data-explore] a'));
  assert.equal(returned.form.querySelector('[data-explore] details').open, true);
  const explore = query => open(base + '#selectie?' + query, true).form.querySelector('[data-explore]');
  const inSubject = explore('sector=VO&vak=Biologie&q=walvis+zonder+computer&minuten=45');
  assert.match(inSubject.querySelector('summary').textContent, /Ander onderwerp binnen Biologie/);
  assert.match(inSubject.querySelector('a').getAttribute('href'), /doelles/);
  const otherUnknown = explore('sector=VO&vak=Biologie&q=walvis+zonder+account&minuten=45');
  assert.match(otherUnknown.querySelector('span').textContent, /Accountvereiste onbekend/);
  assert.equal(otherUnknown.querySelectorAll('a').length, 1);
  const partial = explore('sector=VO&q=voedselweb+tekenen+walvis+zonder+computer&minuten=45');
  assert.match(partial.querySelector('span').textContent, /‘walvis’ niet gevonden/);
  for (const suffix of ['&minuten=44', '&minuten=45&cost=Betaald', '&minuten=45&language=en', '&gebruik=team', '&doel=walvis']) {
    assert.equal(explore('sector=MBO&vak=Biologie&q=voedselweb+zonder+computer' + suffix).hidden, true, suffix);
  }
  for (const word of ['voedselweb', 'groep+7+walvis', 'zonder+internet', 'havo+walvis']) {
    assert.equal(explore('sector=VO&vak=Biologie&q=' + word + '+zonder+computer&minuten=45').hidden, true, word);
  }
  assert.equal(explore('sector=WO&vak=Biologie&q=voedselweb+zonder+computer&minuten=45').hidden, true);
  assert.equal(explore('sector=MBO&vak=Biologie&q=voedselweb+zonder+account&minuten=45').hidden, true);
  across.reset();
  assert.equal(otherSector.hidden, true);
  assert.equal(otherSector.querySelectorAll('a').length, 0);
  await checkLessonTitles(open, base);
  const subjectSearch = open(base + '#selectie?sector=VO&q=Biologie+voedselweb');
  assert.deepEqual(subjectSearch.visible(), ['doelles']);
  assert.deepEqual(open(await subjectSearch.share()).visible(), ['doelles']);
  assert.deepEqual(open(base + '#selectie?q=VakgebiedBiologie').visible(), []);
  assert.deepEqual(open(base + '#selectie?q=percentages+stijging').visible(), ['oefenvragen']);
  assert.deepEqual(open(base + '#selectie?q=fietsen').visible(), []);
  assert.deepEqual(open(base + '#selectie?q=percentages+daling').visible(), []);
  const energy = open(base + '#selectie?sector=VO&q=Les+over+stroom-+en+waterverbruik');
  assert.deepEqual(energy.visible(), ['doelles']);
  assert.deepEqual(open(await energy.share()).visible(), ['doelles']);
  assert.deepEqual(open(base + '#selectie?sector=MBO&q=Les+over+stroomverbruik').visible(), []);
  const limited = open(base + '#selectie?sector=VO&gebruik=klas&q=zonder+computer');
  const minutes = limited.form.querySelector('[data-filter-minutes]');
  minutes.value = '15';
  limited.events.dispatchEvent(new Event('input'));
  assert.match(limited.form.querySelector('[role="status"]').textContent, /geen vaste duur/);
  assert.equal(limited.form.querySelector('[data-extend-duration]').hidden, true);
  const clearDuration = limited.form.querySelector('[data-clear-duration]');
  assert.equal(clearDuration.hidden, false);
  assert.equal(clearDuration.textContent, 'Bekijk 1 resultaat zonder tijdslimiet');
  clearDuration.onclick();
  assert.equal(clearDuration.hidden, true);
  assert.deepEqual(limited.visible(), ['doelles']);
  assert.equal(limited.document.scrolledCard, 'doelles');
  const restored = new URLSearchParams(limited.location.hash.split('?')[1]);
  assert.deepEqual([restored.get('sector'), restored.get('gebruik'), restored.get('q'), restored.has('minuten')],
    ['VO','klas','zonder computer',false]);
  const classroom = open(base + '#selectie?sector=VO&gebruik=klas&q=zonder+computer');
  assert.deepEqual(classroom.visible(), ['doelles']);
  assert.deepEqual(open(await classroom.share()).visible(), ['doelles']);
  assert.deepEqual(open(base + '#selectie?gebruik=team').visible(), ['ander-doel']);
  assert.deepEqual(open(base + '#selectie?gebruik=onbekend').visible(), []);
  const examQuestion = 'AI gebruiken bij nakijken van toetsen in het mbo';
  const examLink = base + '#selectie?q=' + encodeURIComponent(examQuestion);
  const guidance = open(examLink + '&language=nl&cost=Gratis');
  const wider = guidance.form.querySelector('[data-catalog-search]');
  assert.equal(wider.hidden, false);
  assert.match(wider.textContent, /de hele Atlas/);
  const missingLesson = page => page.form.querySelector('[data-missing-lesson]');
  assert.equal(missingLesson(guidance).hidden, false);
  assert.equal(missingLesson(guidance).getAttribute('href'), 'https://ai-onderwijs-atlas-inzenden.ecmw.chatgpt.site/?soort=feedback');
  assert.equal(missingLesson(guidance).getAttribute('rel'), 'noreferrer');
  for (const page of [normal, missingStage, open(examLink + '&minuten=30'), open(examLink + '&language=onbekend')]) {
    assert.equal(missingLesson(page).hidden, true);
  }
  const destination = new URL(wider.getAttribute('href'), base);
  assert.equal(destination.pathname, '/');
  assert.match(destination.hash, /^#zoeken\?/);
  const search = new URLSearchParams(destination.hash.split('?')[1]);
  assert.deepEqual(Object.fromEntries(search), {q:examQuestion, language:'nl', cost:'Gratis', sector:'MBO'});
  const typed = open(examLink + '+gratis+in+het+Nederlands');
  const more = typed.form.querySelector('[data-catalog-search]');
  assert.equal(more.hidden, false);
  assert.deepEqual(Object.fromEntries(new URLSearchParams(more.getAttribute('href').split('?')[1])),
    {q:examQuestion, sector:'MBO', language:'nl', cost:'Gratis'});
  for (const suffix of ['+in+het+Engels&language=nl', '+gratis&cost=Betaald', '+gratis+in+het+Engels&minuten=30']) {
    assert.equal(open(examLink + suffix).form.querySelector('[data-catalog-search]').hidden, true, suffix);
  }
  for (const suffix of ['&sector=VO', '&gebruik=klas', '&doel=schrijven', '&activiteit=schrijven',
    '&minuten=30', '+zonder+computer', '+in+1+lesuur', '&language=onbekend']) {
    assert.equal(open(examLink + suffix).form.querySelector('[data-catalog-search]').hidden, true, suffix);
  }
  // An existing suggestion with an unconfirmed level keeps the materials-only link.
  assert.match(missingStage.form.querySelector('[data-catalog-search]').getAttribute('href'), /type=materials/);
  assert.equal(normal.form.querySelector('[data-catalog-search]').hidden, true);
  guidance.reset();
  assert.equal(wider.hidden, true);
  assert.equal(missingLesson(guidance).hidden, true);
  const empty = open(base + '#selectie?sector=MBO&vak=Kunst+%26+cultuur&doel=tekenen');
  const catalog = empty.form.querySelector('[data-catalog-search]');
  assert.equal(catalog.hidden, false);
  assert.equal(catalog.getAttribute('href'), '../#zoeken?type=materials&sector=MBO&vak=Kunst+%26+cultuur');
  assert.equal(catalog.textContent, 'Doorzoek alle lesmaterialen op sector en vak');
  empty.reset();
  assert.equal(catalog.hidden, true);
  assert.equal(open(base + '#selectie?sector=onbekend&vak=Kunst').form.querySelector('[data-catalog-search]').hidden, true);
  const original = open(base + '?atlas-no-count=1');
  assert.ok(!original.form.querySelector('[data-more-filters]').open);
  assert.equal(original.form.querySelector('[data-selection-actions]').hidden, true);
  for (const [field, value] of [['sector','VO'], ['subject','Biologie'], ['goal','voedselweb']]) {
    original.form.querySelector('[data-filter-' + field + ']').value = value;
    original.events.dispatchEvent(new Event('input'));
  }
  assert.deepEqual(original.visible(), ['doelles']);
  const hash = '#selectie?sector=VO&vak=Biologie&doel=voedselweb';
  assert.equal(original.location.hash, hash);
  const shared = await original.share();
  assert.equal(shared, base + hash);
  const reopened = open(shared);
  assert.ok(!reopened.form.querySelector('[data-more-filters]').open);
  assert.equal(reopened.form.querySelector('[data-more-count]').textContent, '');
  const withUse = open(base + '#selectie?gebruik=klas&doel=voedselweb&minuten=45', true);
  assert.equal(withUse.form.querySelector('[data-more-filters]').open, true);
  assert.equal(withUse.form.querySelector('[data-more-count]').textContent, ' (1 actief)');
  assert.equal(reopened.form.querySelector('[data-selection-actions]').hidden, false);
  reopened.skip();
  assert.deepEqual(reopened.visible(), ['doelles']);
  reopened.reset();
  assert.deepEqual(reopened.visible(), cases.map(row => row[0]));
  assert.equal(reopened.location.href, base);
  assert.equal(reopened.document.querySelector('[data-id="doelles"] .directory-card-link').getAttribute('href'), '../aanbod/doelles/');
  assert.equal(reopened.form.querySelector('[role="status"]').textContent, '2 werkbladen en 4 lesstarts');
  for (const detail of [0, 1]) {
    const page = open(examLink);
    const clear = page.form.querySelector('[type="reset"]');
    const query = page.form.querySelector('[data-filter-query]');
    let scrolled = false;
    page.form.scrollIntoView = () => { scrolled = true; };
    clear.focus();
    clear.onclick({detail});
    page.reset();
    assert.equal(query.value, '');
    assert.equal(clear.hidden, true);
    assert.equal(page.document.activeElement === query, detail === 0);
    assert.equal(scrolled, detail === 0);
    page.form.querySelector('[data-filter-sector]').focus();
    page.reset();
    assert.notEqual(page.document.activeElement, query);
  }
  const selected = open(base + '#selectie?sector=VO&vak=biologie');
  const route = selected.location.href + '&toon=resultaten';
  const list = open(route, false, '', {other:'preserved'});
  assert.equal(list.document.querySelector('.directory-other-lesson').hidden, true);
  const directory = list.document.querySelector('main');
  const target = directory.querySelector('[data-id="ander-doel"] .directory-card-link');
  directory.onclick({target, ctrlKey:true});
  assert.equal(list.history.state.lessonReturn, undefined);
  directory.onclick({target, button:0});
  assert.equal(list.location.href, route);
  assert.equal(list.history.state.other, 'preserved');
  for (const back of [list, open(route, false, '', list.history.state)]) {
    back.show();
    assert.equal(back.document.scrolledCard, 'ander-doel');
    assert.equal(back.document.activeElement, back.document.querySelector('[data-id="ander-doel"] h3'));
    assert.equal(back.document.activeElement.getAttribute('aria-describedby'), 'lesson-position');
    assert.match(back.document.querySelector('#lesson-position').textContent, /2 van 3.*VO.*biologie/);
    assert.equal(await back.share(), selected.location.href);
  }
  assert.equal(open(route).document.scrolledCard, 'doelles');
  list.reset();
  assert.equal(list.history.state.lessonReturn, undefined);
  assert.equal(list.history.state.other, 'preserved');
  assert.equal(list.document.querySelector('[data-result-context]').hidden, true);
  assert.equal(selected.form.querySelector('[role="status"]').textContent, '1 werkblad en 2 lesstarts');
  const sheet = selected.document.querySelector('[data-id="kiemproef"]');
  assert.equal(sheet.querySelector('.pupil').getAttribute('href'), './leerling/kiemproef/');
  assert.equal(sheet.querySelector('.directory-card-link').getAttribute('href'), '../#werkblad-kiemproef?van=lesgids&sector=VO&vak=biologie&groep=werkbladen');
  const filters = '#selectie?sector=VO&vak=biologie';
  for (const [group, slug, target] of [['werkbladen','werkblad-kiemproef','kiemproef'], ['vo','ander-doel','ander-doel']]) {
    const returned = open(base + filters + '&groep=' + group + '&kaart=' + slug);
    assert.equal(returned.document.activeElement, returned.document.querySelector('[data-id="' + target + '"] h3'));
    assert.equal(returned.document.scrolledCard, target);
    assert.equal(await returned.share(), base + filters);
  }
  for (const extra of ['', '&groep=vo&kaart=onbekend', '&groep=vo&kaart=ander-vak',
    '&groep=vo&kaart=werkblad-kiemproef', '&groep=vo&groep=werkbladen&kaart=doelles']) {
    const direct = open(base + filters + extra);
    assert.equal(direct.document.activeElement, undefined);
    assert.equal(direct.document.scrolledCard, undefined);
    assert.deepEqual(direct.visible(), selected.visible());
  }
  const pair = open(base + '#selectie?sector=VO&language=nl&cost=Gratis', true);
  const pairUrl = pair.location.href;
  for (const [id, title, facts] of [['doelles', 'Voedselweb', '45 minuten volgens de maker · Gratis'], ['kiemproef', 'Kiemproef', 'Gratis']]) {
    const card = pair.document.querySelector('[data-id="' + id + '"]');
    card.querySelector('h3').textContent = title;
    card.querySelector('.lesson-time').textContent = facts;
  }
  const other = pair.document.querySelector('.directory-other-lesson');
  assert.equal(other.hidden, false);
  pair.form.querySelector('[data-go-lessons]').onclick();
  assert.equal(other.querySelector('[data-other-title]').textContent, 'Kiemproef');
  assert.equal(other.querySelector('[data-other-facts]').textContent, 'Gratis');
  other.onclick();
  assert.equal(pair.document.activeElement, pair.document.querySelector('[data-id="kiemproef"] h3'));
  assert.match(pair.document.querySelector('#lesson-position').textContent, /2 van 2/);
  assert.equal(other.querySelector('[data-other-title]').textContent, 'Voedselweb');
  assert.equal(other.querySelector('[data-other-facts]').textContent, '45 minuten volgens de maker · Gratis');
  assert.equal(pair.location.href, pairUrl);
  assert.equal(await pair.share(), pairUrl);
  other.onclick();
  assert.equal(pair.document.scrolledCard, 'doelles');
  pair.form.querySelector('[data-filter-minutes]').value = '45';
  pair.events.dispatchEvent(new Event('input'));
  assert.deepEqual(pair.visible(), ['doelles']);
  pair.form.querySelector('[data-go-lessons]').onclick();
  assert.equal(other.hidden, true);
  assert.equal(other.onclick, null);
  const affordable = open(base + '#selectie?sector=VO&language=nl&cost=Gratis');
  assert.deepEqual(affordable.visible(), ['doelles','kiemproef']);
  assert.equal(await affordable.share(), affordable.location.href);
  assert.equal(affordable.document.querySelector('[data-id="doelles"] .directory-card-link').getAttribute('href'),
    '../aanbod/doelles/#selectie?sector=VO&language=nl&cost=Gratis&groep=vo');
  const duration = selected.form.querySelector('[data-filter-minutes]');
  duration.value = '90';
  selected.events.dispatchEvent(new Event('input'));
  assert.equal(selected.visible().length, 0);
  const conditions = base + '#selectie?sector=VO&vak=Biologie&doel=voedselweb+checken';
  const shortcut = open(conditions + '&minuten=45&toon=resultaten', true);
  assert.equal(shortcut.document.scrolledCard, 'doelles');
  assert.equal(await shortcut.share(), conditions + '&minuten=45');
  assert.equal(shortcut.document.querySelector('[data-quick-lessons]').hidden, true);
  const biology = '#selectie?sector=VO&vak=Biologie&q=voedselweb&minuten=45&toon=resultaten';
  const offered = href => !open(base, true, href).document.querySelector('[data-quick-lessons]').hidden;
  assert.equal(offered(biology), true);
  assert.equal(offered(biology.replace('45', '44')), false);
  assert.equal(offered(biology.replace('VO', 'VO%2CHBO')), false);
  const short = open(conditions + '&minuten=44', true);
  assert.deepEqual(short.visible(), []);
  assert.match(short.form.querySelector('[role="status"]').textContent, /45 minuten/);
  assert.equal(short.form.querySelector('[data-catalog-search]').hidden, true);
  const extend = short.form.querySelector('[data-extend-duration]');
  assert.equal(extend.hidden, false);
  assert.match(extend.textContent, /45 minuten/);
  assert.equal(await short.share(), conditions + '&minuten=44');
  extend.onclick();
  assert.equal(extend.hidden, true);
  assert.deepEqual(short.visible(), ['doelles']);
  assert.equal(short.document.scrolledCard, 'doelles');
  assert.equal(await short.share(), conditions + '&minuten=45');
  assert.deepEqual(open(await short.share(), true).visible(), ['doelles']);
  short.form.querySelector('[data-filter-minutes]').validity.valid = false;
  short.events.dispatchEvent(new Event('input'));
  assert.deepEqual(short.visible(), []);
  assert.equal(short.form.querySelector('[data-share-lessons]').disabled, true);
  assert.deepEqual(open(base + '#selectie?doel=relaties+checken', true).visible(), []);
  assert.deepEqual(open(conditions + '+kikkers&minuten=45', true).visible(), []);
  const mixed = open(base + '#selectie?sector=VO&vak=Biologie&minuten=45', true);
  assert.deepEqual(mixed.visible(), ['doelles']);
  assert.match(mixed.form.querySelector('[role="status"]').textContent, /2 resultaten hebben geen vaste duur/);
  mixed.form.querySelector('[data-clear-duration]').onclick();
  assert.deepEqual(mixed.visible(), ['doelles','ander-doel','kiemproef']);
  const differentSector = open(base + '#selectie?sector=HBO&vak=wiskunde');
  assert.equal(differentSector.visible().length, 0);
  const combined = open(base + '#selectie?sector=HBO%2CVO&vak=Biologie%2CAardrijkskunde');
  assert.deepEqual(combined.visible(), ['doelles','ander-niveau','ander-vak','ander-doel','kiemproef']);
  assert.equal(combined.form.querySelector('[data-filter-sector]').value, 'HBO,VO');
  assert.equal(combined.form.querySelector('[data-filter-sector]').children.at(-1).textContent, 'HBO of VO');
  assert.equal(await combined.share(), combined.location.href);
  const canonical = JSON.parse(fs.readFileSync(path.join(root, 'data/data-v2.js'), 'utf8').trim().replace(/^window\.ATLAS_RECORDS=/, '').replace(/;$/, ''));
  const allSubjects = [...new Set(canonical.records.flatMap(record => record.subjects || []))].sort().join(',');
  const everySubject = open(base + '#selectie?' + new URLSearchParams({vak:allSubjects}));
  assert.equal(everySubject.form.querySelector('[data-filter-subject]').value, allSubjects);
  assert.equal(await everySubject.share(), everySubject.location.href);
  const manySubjects = Array.from({length:80}, (_, i) => 'Vakgebied' + i).join(',');
  const longSelection = open(base + '#selectie?' + new URLSearchParams({vak:manySubjects}));
  assert.equal(longSelection.form.querySelector('[data-filter-subject]').value, manySubjects);
  assert.equal(await longSelection.share(), longSelection.location.href);
  assert.match(template, /maxlength="1024" data-filter-subject/);
  combined.reset();
  assert.deepEqual(combined.visible(), cases.map(row => row[0]));
  assert.ok(combined.form.querySelector('[data-filter-sector]').children.every(option => !option.value.includes(',')));
  for (const query of ['Onderzoek', 'Overheid', 'Onderzoek%2COverheid']) {
    const noLessons = open(base + '#selectie?sector=' + query);
    assert.equal(noLessons.visible().length, 0);
    assert.equal(noLessons.form.querySelector('[data-filter-sector]').value, decodeURIComponent(query));
    assert.match(noLessons.form.querySelector('[role="status"]').textContent, /Geen lesmateriaal/);
  }
  const unknown = open(base + '#selectie?sector=VO%2COnbekend');
  assert.deepEqual(unknown.visible(), []);
  assert.match(unknown.form.querySelector('[role="status"]').textContent, /Onbekende onderwijssector/);
  assert.ok(unknown.form.querySelector('[data-share-lessons]').disabled);
  unknown.reset();
  assert.deepEqual(unknown.visible(), cases.map(row => row[0]));
});

function boot({ replacements = {}, omitted = [], omitGuard = false, fetch, now, href = 'https://example.org/atlas/?view=public#home', withCounter = false } = {}) {
  const document = new Element('document');
  document.innerHTML = page.replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, '');
  document.body = document.querySelector('body');
  const main = document.querySelector('main'); const renders = [];
  main.onRender = html => renders.push(html);
  const listeners = new Map(); const errors = [];
  const dispatch = (kind, event = {}) => {
    for (const handler of listeners.get(kind) || []) handler(event);
  };
  const location = new URL(href); location.replace = value => { location.href = new URL(value, location).href; };
  const storage = { getItem: () => null, setItem() {}, removeItem() {} };
  const Clock = now ? class extends Date {
    constructor(...args) { super(...(args.length ? args : [Date.parse(now)])); }
    static now() { return Date.parse(now); }
  } : Date;
  const timers = new Set();
  const context = vm.createContext({ document, location, URL, URLSearchParams, Intl, Event, fetch, Date: Clock,
    dispatchEvent: event => dispatch(event.type, event),
    localStorage: storage, sessionStorage: storage, CSS: { escape: value => value },
    matchMedia: () => ({ matches: false }), scrollTo() {}, scrollBy() {}, scrollY: 0,
    requestAnimationFrame: callback => callback(),
    setTimeout(callback, delay, ...args) {
      // Background refreshes must not keep the Node test process alive.
      if (!now) return setTimeout(callback, delay, ...args).unref();
      const timer = { callback, at: Clock.now() + delay, args };
      timers.add(timer);
      return timer;
    },
    clearTimeout: now ? timer => timers.delete(timer) : clearTimeout,
    addEventListener: (kind, handler) => {
      if (!listeners.has(kind)) listeners.set(kind, []); listeners.get(kind).push(handler);
    }
  });
  context.window = context;
  if (withCounter) {
    document.visibilityState = 'visible';
    document.createElement = name => new Element(name);
    const meta = document.querySelector('meta[name="atlas-goatcounter-site"]');
    meta.content = meta.getAttribute('content');
    context.self = context.top = context;
    context.navigator = {};
    context.history = {pushState(_state, _title, url) { location.hash = url; }};
  }
  for (const script of scripts) {
    const filename = script.src?.split('?')[0];
    if (omitGuard && !filename && script.code.includes('window.ATLAS_STARTUP')) continue;
    if (omitted.includes(filename)) continue;
    const code = filename ? replacements[filename] ?? fs.readFileSync(path.join(root, filename), 'utf8') : script.code;
    try { vm.runInContext(code, context, { filename: filename || 'index-inline.js' }); }
    catch (error) {
      errors.push(error);
      dispatch('error', { filename: new URL(filename || 'index-inline.js', location).href, target: context, error });
    }
  }
  dispatch('load');
  return { context, document, main, renders, errors, dispatch,
    runTimersAt(instant) {
      assert.ok(now, 'use a fixed start time when advancing the clock');
      const next = Date.parse(instant);
      assert.equal(Math.min(...Array.from(timers, timer => timer.at)), next);
      Clock.now = () => next;
      for (const timer of [...timers]) {
        if (timer.at === next && timers.delete(timer)) timer.callback(...timer.args);
      }
    },
    navigate: hash => { location.hash = hash; dispatch('hashchange'); } };
}

test('confirmed catalogue input reaches the real counter as separate fixed categories only', () => {
  const requests = [];
  const app = boot({href:'https://aionderwijsatlas.nl/#zoeken?sector=HBO&audience=Docenten&q=PRIVATE',
    withCounter:true, fetch:async (url,options) => {
      if (String(url).startsWith('https://ecmw.goatcounter.com/')) requests.push({url,options});
      return {ok:true,json:async () => ({papers:[]})};
    }});
  assert.deepEqual(app.errors, []);
  const paths = () => requests.map(({url}) => new URL(url).searchParams.get('p')).filter(s=>s.startsWith('zoek'));
  const form = app.document.querySelector('.atlas-search');
  const input = form.querySelector('input');
  input.value = 'nakijken met AI voor mbo studenten PRIVATE@example.org';
  input.oninput({isTrusted:true});
  assert.deepEqual(paths(),[]);
  form.onsubmit({isTrusted:true, preventDefault() {}});
  assert.deepEqual(paths().sort(), ['zoekleeg-toetsing','zoektekstdoelgroep-studenten','zoektekstsector-mbo',
    'zoekthema-toetsing','zoekvraag-nakijken'].sort());
  assert.doesNotMatch(decodeURIComponent(JSON.stringify(requests)), /PRIVATE|example\.org|docenten|HBO/i);
  assert.equal(app.context.ATLAS_STARTUP.status, 'ready');
});

test('only a submitted other query can add a fixed word with its actual catalogue outcome', async () => {
  const requests = [];
  const app = boot({href:'https://aionderwijsatlas.nl/#zoeken?q=burgerschap',
    withCounter:true, fetch:async url => {
      if (String(url).startsWith('https://ecmw.goatcounter.com/')) requests.push(url);
      return {ok:true,json:async () => ({papers:[]})};
    }});
  const words = () => requests.map(url => new URL(url).searchParams.get('p')).filter(s=>s.startsWith('zoekwoord-'));
  const form = app.document.querySelector('.atlas-search');
  const input = form.querySelector('input');
  input.value = 'bronverificatie zqxvw';
  input.oninput({isTrusted:true});
  assert.deepEqual(words(), []);
  form.onsubmit({isTrusted:true, preventDefault() {}});
  assert.deepEqual(words(), []); // The paper results are still pending.
  app.document.querySelector('[data-pending-papers]').isConnected = true;
  await new Promise(setImmediate);
  assert.deepEqual(words(), ['zoekwoord-leeg-bronverificatie']);
  assert.doesNotMatch(decodeURIComponent(JSON.stringify(requests)), /zqxvw|burgerschap/i);
  assert.deepEqual(app.errors, []);
});

function assertFailure(app) {
  assert.equal(app.context.ATLAS_STARTUP.status, 'failed');
  assert.match(app.main.innerHTML, /De atlas kon niet worden geladen/);
  assert.match(app.main.innerHTML, /role="alert"/);
  assert.ok(!app.renders.some(html => /<h2>0 bronrecords<\/h2>/.test(html)), 'A failure must never render the empty legacy atlas');
  for (const hash of ['#over', '#beheer', '#dashboard', '#zoeken', '#home']) {
    app.navigate(hash);
    assert.match(app.main.innerHTML, /De atlas kon niet worden geladen/, 'Later routes must preserve the failure');
  }
}

test('Nieuw aanbod keeps the originating card control on the same page and sort', () => {
  const app = boot();
  const saved = new Map();
  app.context.sessionStorage = {getItem: key => saved.get(key), setItem: (key, value) => saved.set(key, value)};
  app.context.history = {state: null, replaceState(value) { this.state = value; }};
  const route = '#nieuw?volgorde=published&pagina=2';
  app.navigate(route);
  const link = app.main.querySelectorAll('.offer-secondary-actions a[href^="#item/"]')[6];
  app.context.scrollY = 2400;
  link.onclick();
  const cardId = link.closest('[data-record-id]').dataset.recordId;
  const outgoing = app.context.history.state.atlasResults;
  assert.equal(outgoing.focusId, cardId);
  assert.equal(outgoing.focusControl, 'details');
  assert.equal(outgoing.y, 2400);
  app.context.history.state = null;
  app.navigate(link.getAttribute('href'));
  const back = app.main.querySelector('.back-results');
  assert.match(app.main.innerHTML, /Terug naar Nieuw aanbod/);
  assert.equal(back.getAttribute('href').replaceAll('&amp;', '&'), route);
  back.onclick();
  let scrollTop;
  app.context.scrollTo = options => { scrollTop = options.top; };
  app.navigate(route);
  assert.equal(app.context.history.state.atlasResults.focusId, cardId);
  assert.equal(app.document.activeElement, app.main.querySelector(`[data-record-id="${cardId}"] .offer-secondary-actions a`));
  assert.equal(scrollTop, 2400);
  app.navigate('#nieuw?volgorde=added');
  assert.equal(scrollTop, 0, 'a new sort starts at the page heading');
});

test('skipping navigation keeps the filtered results and the current learner sheet', () => {
  const app = boot({href:'https://example.org/atlas/#zoeken?vak=Biologie&sector=VO&type=materials'});
  for (const content of ['#results-panel', '.learner-sheet']) {
    if (content === '.learner-sheet') app.navigate('#leerlingblad?item=hhmi-introduction-to-systems');
    const displayed = app.main.querySelector(content);
    assert.ok(displayed);
    checkSkipLink(app.document, app.context.location, app.context);
    assert.equal(app.main.querySelector(content), displayed);
  }
  assert.deepEqual(app.errors, []);
});

test('a blocked or broken optional analytics script leaves the real Atlas usable', () => {
  const app = boot({ omitted: ['analytics.js'] });
  app.dispatch('error', { target: { tagName: 'SCRIPT', src: 'https://ecmw.github.io/ai-onderwijs-atlas-nederland/analytics.js?v=test' } });
  app.dispatch('error', { filename: 'https://ecmw.github.io/ai-onderwijs-atlas-nederland/analytics.js', target: app.context });
  assert.equal(app.context.ATLAS_STARTUP.status, 'ready');
  app.navigate('#over'); assert.match(app.main.innerHTML, /Over de atlas/);
  app.navigate('#zoeken'); assert.match(app.main.innerHTML, /class="atlas-search"/);
});

test('papers open directly and from home or research; an optional feed failure can be retried without affecting the catalogue', async () => {
  const requests = [];
  const fetch = (url, options) => new Promise(resolve => requests.push({url, options, resolve}));
  const app = boot({fetch});
  assert.equal(requests.length, 0);
  assert.ok(app.document.querySelector('#nav').querySelectorAll('a').some(link => link.attributes.href === '#papers'));
  assert.ok(app.document.querySelector('.practice-start').querySelectorAll('a').some(link => link.attributes.href === '#papers'));
  app.navigate('#onderzoek');
  assert.ok(app.document.querySelector('.research-page').querySelectorAll('a').some(link => link.attributes.href === '#papers'));
  app.navigate('#papers');
  const panel = app.document.querySelector('[data-papers]');
  const status = app.document.querySelector('[data-paper-status]');
  assert.match(status.textContent, /Papers worden geladen/);
  assert.equal(panel.getAttribute('aria-busy'), 'true');
  assert.equal(requests[0].url, 'data/papers.json');
  const research = app.main.querySelector('a[href="#onderzoek"]');
  research.focus();
  requests[0].resolve({ok:false});
  await new Promise(setImmediate);
  assert.match(status.textContent, /paperlijst kon niet worden geladen/);
  assert.equal(panel.hasAttribute('aria-busy'), false);
  assert.equal(app.document.activeElement, research);
  assert.equal(app.main.querySelector('a[href="#onderzoek"]'), research);
  panel.querySelector('button').onclick();
  assert.match(status.textContent, /Papers worden geladen/);
  requests[1].resolve({ok:true,json:async () => ({checkedAt:'2026-11-22', sources:[], papers:[]})});
  await new Promise(setImmediate);
  assert.equal(status.textContent, '');
  assert.match(panel.innerHTML, /geen papers voor deze selectie/);
  app.navigate('#zoeken');
  assert.ok(app.document.querySelector('#catalog-search'));
  app.navigate('#papers');
  requests[2].resolve({ok:false});
  await new Promise(setImmediate);
  assert.match(app.main.querySelector('[data-paper-status]').textContent, /eerder geladen editie/);
  assert.match(app.main.querySelector('[data-papers]').innerHTML, /2026-11-22/);
  assert.equal(app.context.ATLAS_STARTUP.status, 'ready');
  assert.deepEqual(app.errors, []);

  const direct = boot({href:'https://example.org/atlas/#papers', fetch});
  assert.ok(direct.document.querySelector('#papers-heading'));
  const old = direct.document.querySelector('[data-paper-status]');
  direct.navigate('#onderzoek');
  requests[3].resolve({ok:true, json:async () => ({papers:[]})});
  await new Promise(setImmediate);
  assert.match(old.textContent, /Papers worden geladen/);
  assert.ok(direct.document.querySelector('#research-heading'));
  assert.deepEqual(direct.errors, []);
});

test('papers offer immediate independent routes while loading and retain link focus on a late response', async () => {
  let finish;
  const app = boot({href:'https://example.org/atlas/#papers', fetch:() => new Promise(resolve => { finish = resolve; })});
  const status = app.main.querySelector('[data-paper-status][role="status"][aria-live="polite"]');
  const evidence = app.main.querySelector('a[href="#wat-werkt"]');
  assert.ok(app.main.querySelector('a[href="#onderzoek"]'));
  assert.match(status.textContent, /Papers worden geladen/);
  evidence.focus();
  finish({ok:true, json:async () => ({papers: [{title:'Study', published:'2026-06-08', url:'https://doi.org/10.1000/test'}]})});
  await new Promise(setImmediate);
  assert.equal(app.document.activeElement, evidence);
  assert.equal(app.main.querySelector('a[href="#wat-werkt"]'), evidence);
  assert.equal(status.textContent, '');
  assert.equal(app.main.querySelector('[data-papers]').hasAttribute('aria-busy'), false);
  assert.equal(app.main.querySelectorAll('.papers-list li').length, 1);
  app.navigate(evidence.getAttribute('href'));
  assert.equal(app.main.querySelectorAll('.papers-list article').length, 3);
  assert.deepEqual(app.errors, []);
});

test('open access changes the visible papers and RIS together, including an older edition and an empty selection', async () => {
  const base = {title:'One', published:'2026-05-22', url:'https://doi.org/10.1000/open', access:'open'};
  const other = {...base, title:'Two', url:'https://doi.org/10.1000/other', access:'unknown'};
  let data = {papers:[other, base, {...base, title:'Invalid', published:'unknown'}]};
  const app = boot({href:'https://example.org/atlas/#papers', fetch:async () => ({ok:Boolean(data), json:async () => data})});
  await new Promise(setImmediate);
  app.context.history = {replaceState: (_, __, url) => { app.context.location.hash = url; }};
  const blobs = [], clicked = [], revoked = [], scheduled = [];
  app.context.URL = class extends URL {
    static createObjectURL(blob) { blobs.push(blob); return 'blob:test/' + blobs.length; }
    static revokeObjectURL(url) { revoked.push(url); }
  };
  app.context.Blob = Blob;
  app.context.setTimeout = fn => { scheduled.push(fn); };
  app.document.body.appendChild = () => {};
  app.document.createElement = () => ({click() { clicked.push([this.href,this.download]); }, remove() {}});
  const panel = () => app.document.querySelector('[data-papers]');
  const toggle = checked => {
    const field = panel().querySelector('[data-open-papers]');
    field.checked = checked;
    field.onchange();
  };
  const download = () => panel().querySelector('[data-download-ris]');
  const count = () => panel().querySelector('[data-paper-count]').textContent;
  const visibleCards = () => panel().querySelectorAll('.papers-list li').filter(card => !card.hidden);
  download().onclick();
  assert.equal(visibleCards().length, 2);
  toggle(true);
  assert.equal(app.context.location.hash, '#papers?toegang=open');
  assert.equal(count(), '1 van 2 papers');
  assert.equal(visibleCards().length, 1);
  download().onclick();
  assert.equal((await blobs[0].text()).split('TY  -').length - 1, 2);
  assert.match(await blobs[1].text(), /10\.1000\/open/);
  assert.doesNotMatch(await blobs[1].text(), /10\.1000\/other|Invalid/);
  assert.deepEqual(clicked, [['blob:test/1','ai-onderwijs-atlas-papers.ris'],['blob:test/2','ai-onderwijs-atlas-papers.ris']]);
  scheduled.splice(0).forEach(fn => fn());
  assert.deepEqual(revoked, ['blob:test/1','blob:test/2']);
  toggle(false);
  assert.equal(app.context.location.hash, '#papers');
  assert.equal(visibleCards().length, 2);

  const reload = async (hash = '#papers') => { app.navigate('#onderzoek'); app.navigate(hash); await new Promise(setImmediate); };
  data = null;
  await reload('#papers?toegang=open');
  assert.match(app.main.querySelector('[data-paper-status]').textContent, /eerder geladen editie/);
  assert.equal(panel().querySelector('[data-open-papers]').checked, true);
  assert.equal(visibleCards().length, 1);
  download().onclick();
  assert.equal(await blobs[2].text(), await blobs[1].text());

  data = {papers:[other]};
  await reload();
  toggle(true);
  assert.equal(visibleCards().length, 0);
  assert.equal(panel().querySelector('[data-no-open-papers]').hidden, false);
  assert.equal(download().disabled, true);
  download().onclick();
  assert.equal(blobs.length, 3);
  panel().querySelector('[data-show-all-papers]').onclick();
  assert.equal(count(), '1 paper');
  assert.equal(visibleCards().length, 1);
  assert.equal(download().disabled, false);
  assert.equal(panel().querySelector('[data-open-papers]').checked, false);
});

test('each paper copies its own citation and selects only its own field when clipboard access is denied', async () => {
  const papers = [
    {authors:['Clara Smit','Jo Li'], title:'Learning with AI', source:'Journal A', url:'https://doi.org/10.1234/first', published:'2026-01-01'},
    {authors:['Yun Kim'], title:'Teaching about AI', source:'Journal B', url:'https://doi.org/10.1234/second', published:'2025-09-20'}
  ].map(paper => ({...paper, summary:'Summary omitted from citation.', publicationType:'journal-article'}));
  const app = boot({href:'https://example.org/atlas/#papers', fetch:async () => ({ok:true, json:async () => ({papers})})});
  await new Promise(setImmediate);
  const panel = app.document.querySelector('[data-papers]');
  const buttons = panel.querySelectorAll('[data-copy-paper]');
  assert.equal(buttons.length, 2);
  const writes = [];
  const expected = [
    'Clara Smit, Jo Li (2026).\nLearning with AI\nJournal A\nhttps://doi.org/10.1234/first',
    'Yun Kim (2025).\nTeaching about AI\nJournal B\nhttps://doi.org/10.1234/second'
  ];
  app.context.navigator = {clipboard:{writeText:async text => { writes.push(text); }}};
  const controls = buttons.map(button => button.closest('.paper-citation'));
  const fields = controls.map(group => group.querySelector('textarea'));
  const focusAndSelection = [];
  for (const [index, button] of buttons.entries()) {
    button.isConnected = true;
    assert.equal(button.attributes['aria-label'], 'Kopieer bronvermelding: ' + papers[index].title);
    assert.ok('readonly' in fields[index].attributes && 'hidden' in fields[index].attributes);
    fields[index].focus = () => focusAndSelection.push(['focus', index]);
    fields[index].select = () => focusAndSelection.push(['select', index]);
    await panel.onclick({target:button});
    assert.equal(controls[index].querySelector('[role="status"]').textContent, 'Bronvermelding gekopieerd.');
  }
  assert.deepEqual(writes, expected);
  app.context.navigator.clipboard.writeText = async () => { throw new Error('Clipboard denied'); };
  await panel.onclick({target:buttons[1]});
  assert.equal(fields[1].value, expected[1]);
  assert.equal(fields[1].hidden, false);
  assert.equal(fields[0].hidden, true);
  assert.equal(controls[1].querySelector('[role="status"]').textContent, 'Kopieer de geselecteerde bronvermelding.');
  assert.deepEqual(focusAndSelection, [['focus',1],['select',1]]);
});

test('home uses the full catalogue and the same query, sector, cost and offer filters as search', () => {
  const app=boot();
  assert.deepEqual(app.errors,[]);
  assert.ok(app.document.querySelector('#home-search'));
  for(const key of ['sector','type','cost','audience','organization']) {
    assert.ok(app.document.querySelector(`[data-facet="${key}"]`),key);
  }
  assert.match(app.main.innerHTML,/388|resultaten/);
  assert.ok(!app.main.innerHTML.includes('guide-start'));
  assert.ok(!app.main.innerHTML.includes('geselecteerde vermeldingen'));
  app.navigate('#zoeken');
  assert.ok(app.document.querySelector('#catalog-search'));
  assert.ok(app.document.querySelector('[data-facet="cost"]'));
});

test('the free subject form applies only the current input and preserves the other filters', () => {
  const app = boot({href: 'https://example.org/atlas/#zoeken?q=les&sector=VO&type=materials'});
  const history = [];
  app.context.history = {pushState(_state, _title, href) { app.context.location.hash = href; history.push(href); }};
  const form = app.document.querySelector('.subject-filter');
  const field = form.querySelector('input');
  const submit = () => form.onsubmit({preventDefault() {}});
  field.value = '  biologie ';
  assert.equal(history.length,0);
  submit(); submit();
  assert.equal(history.length,1);
  assert.equal(field.value,'Biologie');
  assert.deepEqual(Object.fromEntries(new URLSearchParams(history[0].split('?')[1])), {q:'les', sector:'VO', vak:'Biologie', type:'materials'});
  field.value='onbekend keuzevak';
  submit();
  assert.match(app.document.querySelector('#results-panel').innerHTML,/Geen exacte match/);
  assert.equal(new URLSearchParams(history[1].split('?')[1]).get('vak'),'onbekend keuzevak');
  field.value='  '; submit();
  assert.deepEqual(Object.fromEntries(new URLSearchParams(history[2].split('?')[1])), {q:'les', sector:'VO', type:'materials'});
});

test('empty search can edit the query or remove just the term, preserving filters, sort and keyboard focus', t => {
  const app = boot({href:'https://example.org/atlas/#zoeken?q=zonsverduistering&sector=VO&type=materials&sort=az'});
  app.context.history = {pushState(_state, _title, href) { app.context.location.hash = href; }};
  let focused;
  t.mock.method(Element.prototype, 'focus', function () { focused = this; });
  const doc = app.document;
  const query = doc.querySelector('.atlas-search input');
  let selected = false;
  query.select = () => { selected = true; };
  const initial = app.context.location.hash;
  doc.querySelector('.empty [data-edit-query]').onclick();
  assert.equal(focused,query);
  assert.ok(selected);
  assert.equal(app.context.location.hash, initial);
  const panel = doc.querySelector('#results-panel');
  const count = app.main.innerHTML.match(/Toon (\d+ resultaten? en 1 werkblad) zonder zoekterm/)[1];
  assert.ok(parseInt(count) > 0);
  doc.querySelector('.empty [data-clear-query]').onclick();
  assert.deepEqual(Object.fromEntries(new URLSearchParams(app.context.location.hash.split('?')[1])),
    {sort:'az',sector:'VO',type:'materials'});
  assert.ok(panel.innerHTML.includes('>' + count + '</h2>'));
  assert.equal(focused,doc.querySelector('.result-head h2'));
  doc.querySelector('[data-remove]').onclick();
  assert.equal(focused,doc.querySelector('.result-head h2'));
  doc.querySelector('.clear-link').onclick();
  assert.equal(focused,query);
  assert.equal(query.value,'');
  assert.equal(app.context.location.hash,'#zoeken');
});

test('empty results offer a query edit without promising matches when filters alone also have none', () => {
  for (const selection of ['vak=onbekend-keuzevak', 'type=Subsidie&vak=onbekend-keuzevak']) {
    const app = boot({href:'https://example.org/atlas/#zoeken?q=zonsverduistering&' + selection});
    assert.ok(app.document.querySelector('.empty [data-edit-query]'));
    assert.equal(app.document.querySelector('.empty [data-clear-query]'), null);
  }
  const filtersOnly = boot({href:'https://example.org/atlas/#zoeken?vak=onbekend-keuzevak'});
  assert.equal(filtersOnly.document.querySelector('.empty [data-edit-query]'), null);
  assert.match(filtersOnly.main.innerHTML,/geen aanbod met deze combinatie van filters/);
});

function showAllResultBatches(app) {
  const list = app.main.querySelector('[data-result-list]');
  assert.ok(list);
  list.insertAdjacentHTML = (position, html) => {
    assert.equal(position, 'beforeend');
    const fragment = new Element();
    fragment.innerHTML = html;
    for (const card of fragment.children) { card.parent = list; list.children.push(card); }
  };
  const more = app.main.querySelector('[data-more-results]');
  while (more && !more.hidden) more.onclick();
  return list;
}

test('the actual homepage opens both funding statuses and keeps the full funding catalogue reachable', () => {
  const app = boot({href:'https://example.org/atlas/'});
  const home = app.main.innerHTML.match(/<a class="practice-link" href="([^"]+)"><strong>Subsidies en calls<\/strong>/);
  assert.ok(home);
  assert.equal(new URLSearchParams(home[1].replaceAll('&amp;', '&').split('?')[1]).get('status'), 'Open voor aanvragen,Gepland,In ontwikkeling');
  app.navigate(home[1].replaceAll('&amp;', '&'));
  assert.ok(app.document.querySelector('#funding-heading'));
  assert.ok(app.document.querySelector('[aria-label="Aanvraagstatus"]'));
  const all = app.main.innerHTML.match(/<a href="([^"]+)">Alle \(\d+\)<\/a>/);
  assert.ok(all);
  app.navigate(all[1].replaceAll('&amp;', '&'));
  showAllResultBatches(app);
  assert.ok(app.document.querySelector('[data-record-id="nwo-calls-rond-ai-en-onderwijs"]'));
  assert.deepEqual(app.errors, []);
});

function bootSpotlight(now) {
  const catalog = fs.readFileSync(path.join(root, 'catalog.js'), 'utf8');
  const start = "  addEventListener('hashchange', route); addEventListener('popstate', route); route();";
  assert.equal(catalog.split(start).length, 2);
  const app = boot({now, href:'https://example.org/atlas/', replacements:{
    'catalog.js': catalog.replace(start, 'window.testSpotlight = {spotlightEdition, SPOTLIGHT_TOPICS, SPOTLIGHT_SELECTIONS};\n' + start)
  }});
  assert.deepEqual(app.errors, []);
  return app;
}

test('spotlight editions keep the same topic for fourteen calendar days, including the turn of the year and daylight saving', () => {
  const {spotlightEdition} = bootSpotlight('2026-11-23T10:00:00Z').context.testSpotlight;
  const topics = ['toets', 'lesgids', 'toolkeuze'].map(id => ({id, href:'#' + id}));
  assert.equal(spotlightEdition('2026-11-23', [], {}), null);
  for (const [day, start, end, id, previous] of [
    ['2026-11-23', '2026-11-23', '2026-12-06', 'toets', null],
    ['2026-12-06', '2026-11-23', '2026-12-06', 'toets', null],
    ['2026-12-07', '2026-12-07', '2026-12-20', 'lesgids', 'toets'],
    ['2027-01-01', '2026-12-21', '2027-01-03', 'toolkeuze', 'lesgids'],
    ['2027-01-04', '2027-01-04', '2027-01-17', 'toets', 'toolkeuze'],
    ['2027-03-28', '2027-03-15', '2027-03-28', 'toolkeuze', 'lesgids'],
    ['2027-03-29', '2027-03-29', '2027-04-11', 'toets', 'toolkeuze']
  ]) {
    const section = spotlightEdition(day, topics, {});
    assert.deepEqual([section.start, section.end, section.current.id, section.previous?.id ?? null], [start, end, id, previous], day);
  }
  const selected = {'2026-12-07':'toolkeuze', '2026-12-21':'lesgids'};
  assert.equal(spotlightEdition('2026-12-18', topics, selected).current.id, 'toolkeuze');
  assert.equal(spotlightEdition('2026-12-21', topics, selected).previous.id, 'toolkeuze');
  assert.equal(spotlightEdition('2026-12-21', topics, selected).current.id, 'lesgids');
  assert.equal(spotlightEdition('2026-12-20', topics, {'2026-12-07':'unknown'}).current.id, 'lesgids');
});

test('the production spotlight defines internal actions and aligned, nonrepeating selections', () => {
  const {spotlightEdition, SPOTLIGHT_TOPICS: topics, SPOTLIGHT_SELECTIONS: selections} = bootSpotlight('2026-11-23T10:00:00Z').context.testSpotlight;
  const ids = new Set();
  for (const {id, title, action, href} of topics) {
    assert.ok(id && !ids.has(id), id);
    assert.ok(title.trim() && action.trim(), id);
    assert.match(href, /^(?:#[\w-]+(?:\?.*)?|[\w-]+\/(?:#[^\s]*)?)$/, id);
    ids.add(id);
  }
  assert.ok(ids.size >= 2);
  const anchor = Date.parse('2026-11-23'), fortnight = 14 * 86400000;
  let lastSelected = anchor;
  for (const [day, id] of Object.entries(selections)) {
    assert.match(day, /^\d{4}-\d{2}-\d{2}$/);
    const timestamp = Date.parse(day);
    assert.ok(Number.isFinite(timestamp) && timestamp >= anchor, day);
    assert.equal(new Date(timestamp).toISOString().slice(0,10), day);
    assert.equal((timestamp - anchor) % fortnight, 0, day);
    assert.ok(ids.has(id), id);
    assert.equal(spotlightEdition(day).current.id, id, day);
    lastSelected = Math.max(lastSelected, timestamp);
  }
  let previous = null;
  for (let time = anchor; time <= lastSelected + fortnight * (topics.length + 1); time += fortnight) {
    const day = new Date(time).toISOString().slice(0, 10);
    const section = spotlightEdition(day);
    assert.notEqual(section.current.id, previous, day);
    assert.equal(section.previous?.id ?? null, previous, day);
    previous = section.current.id;
  }
});

test('the homepage switches at Amsterdam midnight, links to the previous edition and leaves searches unobstructed', () => {
  for (const [now, day] of [
    ['2026-12-06T22:59:59Z', '2026-12-06'], ['2026-12-06T23:00:00Z', '2026-12-07'],
    ['2027-03-28T21:59:59Z', '2027-03-28'], ['2027-03-28T22:00:00Z', '2027-03-29']
  ]) {
    const app = bootSpotlight(now);
    const {current, previous} = app.context.testSpotlight.spotlightEdition(day);
    const spotlight = app.main.querySelector('.home-spotlight');
    const href = link => link?.getAttribute('href')?.replaceAll('&amp;', '&') ?? null;
    assert.equal(href(spotlight.querySelector('a.btn')), current.href, now);
    assert.equal(href(spotlight.querySelector('a.spotlight-previous')), previous?.href ?? null, now);
    app.navigate('#zoeken?q=les');
    assert.equal(app.main.querySelector('.home-spotlight'), null);
    app.navigate('#home');
    assert.equal(app.main.querySelectorAll('.home-spotlight').length, 1);
  }
});

test('an open homepage updates the spotlight in place at the edition boundary', () => {
  const app = bootSpotlight('2026-12-06T22:59:59Z');
  const {spotlightEdition} = app.context.testSpotlight;
  app.dispatch('pageshow');
  const list = app.main.querySelector('[data-result-list]');
  const block = app.main.querySelector('.home-spotlight');
  block.querySelector('a.btn').focus();
  app.runTimersAt('2026-12-06T23:00:00Z');
  const edition = spotlightEdition('2026-12-07');
  assert.equal(block.querySelector('a.btn').getAttribute('href'), edition.current.href);
  assert.equal(block.querySelector('a.spotlight-previous').getAttribute('href'), edition.previous.href);
  assert.ok(app.document.activeElement === block.querySelector('a.btn'), 'the active spotlight link keeps focus');
  assert.ok(app.main.querySelector('[data-result-list]') === list, 'unaffected results stay in place');
});

test('the open agenda moves a finished meeting out of the count and keeps keyboard focus reachable', () => {
  const training = { id:'les', title:'Online les', recordType:'training', legacyType:'Training', status:'planned',
    verificationStatus:'verified', sourceUrls:[{url:'https://example.org/les', sourceType:'official'}],
    startDate:'2026-12-16', endDate:'2026-12-16', availabilityText:'09.00 tot 10.00 uur Nederlandse tijd' };
  const app = boot({now:'2026-12-16T08:59:59Z', href:'https://example.org/atlas/#agenda', replacements:{
    'data/data-v2.js': `window.ATLAS_RECORDS=${JSON.stringify({metadata:{}, records:[training]})};`
  }});
  assert.deepEqual(app.errors, []);
  const list = app.main.querySelector('[data-agenda-list]');
  const count = app.main.querySelector('.agenda-summary strong');
  assert.equal(count.textContent, '1 bijeenkomst');
  assert.match(list.innerHTML, /Nu bezig/);
  list.querySelector('[data-agenda-id]').focus();
  app.runTimersAt('2026-12-16T09:00:00Z');
  assert.equal(count.textContent, '0 bijeenkomsten');
  assert.match(list.innerHTML, /Eerder vandaag \(1\)[\s\S]+Afgelopen/);
  assert.equal(app.document.activeElement, list.querySelector('details summary'));
});

test('PhD listings expire in place and the keyboard returns to the country filter', () => {
  const vacancy = { id:'phd', title:'AI in lerarenopleidingen', recordType:'funding_call', subtype:'Promotieplaats',
    geographicScope:'Nederland', status:'open_call', verificationStatus:'verified', themes:['Professionalisering'],
    sourceUrls:[{url:'https://example.org/phd', sourceType:'official'}], applicationDeadline:'2027-01-04',
    applicationDeadlineAt:'2027-01-04T10:00:00+01:00' };
  const app = boot({now:'2027-01-04T08:59:59Z', href:'https://example.org/atlas/#promotieplaatsen', replacements:{
    'data/data-v2.js': `window.ATLAS_RECORDS=${JSON.stringify({metadata:{}, records:[vacancy]})};`
  }});
  assert.deepEqual(app.errors, []);
  const list = app.main.querySelector('[data-doctorate-list]');
  const count = app.main.querySelector('.agenda-summary strong');
  assert.equal(count.textContent, '1 open promotieplaats');
  list.querySelector('[data-doctorate-id]').focus();
  app.runTimersAt('2027-01-04T09:00:00Z');
  assert.equal(count.textContent, '0 open promotieplaatsen');
  assert.match(list.innerHTML, /vacaturebanken/);
  assert.equal(app.document.activeElement, app.main.querySelector('#doctorate-country'));
});

test('the sixth homepage task and direct research links open all three goals and preserve the return context', () => {
  const app = boot({href:'https://example.org/atlas/'});
  assert.ok(app.main.querySelector('a[href="#promotieplaatsen"]'));
  assert.equal(app.document.querySelectorAll('.practice-links .practice-link').length, 6);
  assert.match(app.main.innerHTML, /<a class="practice-link" href="#onderzoek"><strong>Onderzoek doen of promoveren/);
  app.navigate('#onderzoek');
  assert.ok(app.document.querySelector('#research-heading'));
  assert.ok(app.main.querySelector('a[href="#promotieplaatsen"]'));
  assert.match(app.main.innerHTML, /Ik zoek een promotieplaats[\s\S]*Ik doe al onderzoek[\s\S]*Met mijn onderwijsinstelling praktijkonderzoek doen/);
  assert.match(app.main.innerHTML, /www\.kennisrotonde\.nl\/vraag-en-antwoord/);
  app.navigate('#zoeken?sector=HBO&vak=Wiskunde&type=Subsidie&status=Gepland');
  const target = app.main.innerHTML.match(/href="([^"]+)">Ik zoek een promotieplaats/)[1].replaceAll('&amp;', '&');
  assert.ok(target.startsWith('#onderzoek?'));
  app.navigate(target);
  const back = app.main.innerHTML.match(/href="([^"]+)">← Terug naar subsidies en calls/)[1].replaceAll('&amp;', '&');
  assert.deepEqual(Object.fromEntries(new URLSearchParams(back.split('?')[1])), {sector:'HBO', vak:'Wiskunde', type:'Subsidie', status:'Gepland'});
  assert.deepEqual(app.errors, []);
});

test('home and filtered results keep the count and selected filters together above the cards', () => {
  const app = boot();
  for (const route of ['#home', '#zoeken?sector=VO&vak=Biologie&type=materials']) {
    app.navigate(route);
    const head = app.document.querySelector('.result-head');
    assert.ok(head.querySelector('h2'));
    const options = head.querySelector('details.result-options');
    assert.ok(options.querySelector('summary'));
    assert.ok(!('open' in options.attributes));
    assert.ok(options.querySelector('#sort'));
    assert.ok(options.querySelector('[data-share-selection]'));
    assert.ok(options.querySelector('[data-compare-guide]'));
    assert.ok(options.querySelector('[data-meeting-sheet]'));
    assert.ok(options.querySelectorAll('a').some(link => link.attributes.href === '#nieuw'));
    if (route.includes('Biologie')) {
      assert.equal(head.querySelectorAll('[data-remove]').length, 3);
      assert.equal(options.querySelectorAll('[data-remove]').length, 0);
    }
    assert.ok(app.document.querySelector('.results-content .result-card'));
  }
  assert.deepEqual(app.errors, []);
});

test('home and search expose one filter opener beside the search form, before the practice routes', () => {
  const app = boot({href: 'https://example.org/atlas/'});
  for (const route of ['', '#home', '#zoeken']) {
    if (route) app.navigate(route);
    const sidebar = app.document.querySelector('.catalog-sidebar');
    const opener = sidebar.querySelector('.mobile-filter');
    const panel = sidebar.querySelector('#filters');
    assert.ok(sidebar.querySelector('.atlas-search input'));
    assert.equal(app.document.querySelectorAll('.mobile-filter').length, 1);
    assert.equal(app.document.querySelectorAll('#filters').length, 1);
    assert.equal(opener.attributes['aria-controls'], panel.attributes.id);
    assert.ok(!('open' in panel.querySelector('[data-facet-block="sector"]').attributes));
    assert.ok(panel.querySelector('.subject-filter input'));
    assert.ok(app.main.innerHTML.indexOf('class="mobile-filter') < app.main.innerHTML.indexOf('class="practice-start'));
    opener.onclick();
    assert.equal(opener.attributes['aria-expanded'], 'true');
    assert.equal(panel.attributes['aria-modal'], 'true');
    assert.ok(app.document.body.classList.contains('locked'));
    panel.querySelector('.close').onclick();
    assert.equal(opener.attributes['aria-expanded'], 'false');
    assert.ok(!app.document.body.classList.contains('locked'));
  }
  app.navigate('#zoeken?sector=VO');
  assert.ok('open' in app.document.querySelector('[data-facet-block="sector"]').attributes);
});

test('root and every return home start with 24 cards from the complete catalogue, newest first', () => {
  const app = boot({href:'https://example.org/atlas/'});
  const expected = app.context.ATLAS_RECORDS.records.slice().sort((a,b) => {
    const first = r => (r.changeHistory || []).filter(c => c.type === 'added' && /^\d{4}-\d{2}-\d{2}$/.test(c.date)).map(c => c.date).sort()[0] || '';
    const ad = first(a), bd = first(b);
    return bd.localeCompare(ad) || a.title.localeCompare(b.title, 'nl') || a.id.localeCompare(b.id);
  }).map(r => r.id);
  const check = () => {
    assert.match(app.main.innerHTML, /value="added" selected/);
    const actual = [...app.main.innerHTML.matchAll(/data-record-id="([^"]+)"/g)].map(m => m[1]);
    assert.deepEqual(actual, Array.from(expected.slice(0, 24)));
    assert.ok(app.main.innerHTML.includes(`24 van ${expected.length} resultaten getoond`));
  };
  check();
  app.navigate('#zoeken?sort=az');
  assert.match(app.main.innerHTML, /value="az" selected/);
  app.navigate('#home'); check();
  app.navigate('#zoeken?sort=published-oldest');
  app.navigate(''); check();
});

test('personal offers combine roles, sector and subject while shared selections bypass the local profile', () => {
  const app = boot();
  const saved = new Map();
  app.context.localStorage = {getItem: key => saved.get(key), setItem: (key, value) => saved.set(key, value), removeItem: key => saved.delete(key)};
  app.navigate('#mijn-atlas');
  const form = app.main.querySelector('#profile-form');
  form.querySelector('input[value="Docenten"]').checked = true;
  form.querySelector('#profile-sector').value = 'VO';
  form.querySelector('#profile-subject').value = 'biologie';
  form.oninput();
  const records = Array.from(app.context.ATLAS_RECORDS.records).filter(app.context.ATLAS_STARTUP.published);
  const expected = records.filter(row => row.audiences.includes('Docenten') && row.sectors.includes('VO') && row.subjects?.includes('Biologie'));
  assert.ok(expected.length > 0);
  assert.equal(form.querySelector('.profile-count').textContent, expected.length + (expected.length === 1 ? ' resultaat' : ' resultaten') + ' en 1 werkblad bij uw keuzes.');
  form.onsubmit(new Event('submit'));
  assert.deepEqual(JSON.parse(saved.get('atlas.persona')), {audience: 'Docenten', sector: 'VO', vak: 'Biologie'});
  app.dispatch('hashchange');
  const actual = () => app.main.querySelectorAll('[data-record-id]').map(card => card.dataset.recordId).sort();
  const homeResults = actual();
  assert.equal(homeResults.length, Math.min(24, expected.length));
  assert.ok(homeResults.every(id => expected.some(row => row.id === id)));
  assert.equal(app.main.querySelector('.persona-indicator a').getAttribute('href'), '#zoeken');
  app.navigate('#zoeken');
  assert.ok(actual().some(id => !expected.some(row => row.id === id)));
  app.navigate('#zoeken?sector=HBO');
  assert.ok(actual().length > 0);
  for (const id of actual()) assert.ok(records.find(row => row.id === id).sectors.includes('HBO'));
  assert.equal(app.main.querySelector('[data-remove="audience|Docenten"]'), null);
  app.navigate('#home');
  assert.deepEqual(actual(), homeResults);
});

test('an examination board member can save a profile and return to the matching offers for their sector', () => {
  const app = boot();
  const saved = new Map();
  app.context.localStorage = {getItem: key => saved.get(key), setItem: (key, value) => saved.set(key, value)};
  app.navigate('#mijn-atlas');
  const form = app.main.querySelector('#profile-form');
  const role = form.querySelector('input[value="Examencommissies"]');
  assert.match(app.main.innerHTML, /value="Examencommissies"> Examencommissielid<\/label>/);
  role.checked = true;
  form.querySelector('#profile-sector').value = 'HBO';
  form.oninput();
  const expected = Array.from(app.context.ATLAS_RECORDS.records)
    .filter(app.context.ATLAS_STARTUP.published)
    .filter(record => record.audiences.includes('Examencommissies') && record.sectors.includes('HBO'));
  assert.ok(expected.length > 0);
  form.onsubmit(new Event('submit'));
  assert.deepEqual(JSON.parse(saved.get('atlas.persona')), {audience: 'Examencommissies', sector: 'HBO', vak: ''});
  app.dispatch('hashchange');
  const cards = () => app.main.querySelectorAll('[data-record-id]').map(card => card.dataset.recordId);
  const personal = cards();
  assert.equal(personal.length, Math.min(24, expected.length));
  assert.ok(personal.every(id => expected.some(record => record.id === id)));
  app.navigate('#zoeken?audience=Examencommissies&sector=HBO&sort=added');
  assert.deepEqual(cards(), personal);
  app.navigate('#mijn-atlas');
  assert.equal(app.main.querySelector('input[value="Examencommissies"]').checked, true);
});

test('a profile survives blocked storage for this page and a zero-result profile keeps an all-catalogue link', () => {
  const app = boot();
  const blocked = () => { throw Error('Storage blocked'); };
  app.context.localStorage = {getItem: blocked, setItem: blocked, removeItem: blocked};
  app.navigate('#mijn-atlas');
  const form = app.main.querySelector('#profile-form');
  form.querySelector('#profile-subject').value = 'onbekendvoorbeeldvak';
  form.oninput();
  assert.match(form.querySelector('.profile-count').textContent, /Geen passend aanbod/);
  form.onsubmit(new Event('submit'));
  app.dispatch('hashchange');
  assert.equal(app.main.querySelectorAll('[data-record-id]').length, 0);
  assert.match(app.main.innerHTML, /De browser kon uw keuzes niet bewaren/);
  assert.equal(app.main.querySelector('.persona-indicator a').getAttribute('href'), '#zoeken');
  app.main.querySelector('.persona-clear').onclick();
  assert.ok(app.main.querySelectorAll('[data-record-id]').length > 0);
});

test('editing a legacy role preserves it, adds a second role, and clears just the profile', () => {
  const app = boot();
  const saved = new Map([['atlas.persona', 'Bestuurders'], ['atlas.unrelated', 'blijft']]);
  app.context.localStorage = {getItem: key => saved.get(key), setItem: (key, value) => saved.set(key, value), removeItem: key => saved.delete(key)};
  app.navigate('#mijn-atlas');
  const form = app.main.querySelector('#profile-form');
  assert.equal(form.querySelector('input[value="Bestuurders"]').checked, true);
  form.querySelector('input[value="Docenten"]').checked = true;
  form.onsubmit(new Event('submit'));
  app.dispatch('hashchange');
  const records = Array.from(app.context.ATLAS_RECORDS.records).filter(app.context.ATLAS_STARTUP.published);
  const expected = records.filter(row => row.audiences.some(role => role === 'Docenten' || role === 'Bestuurders'));
  const sheetCount = Object.keys(app.context.ATLAS_RECORDS.worksheets).length;
  assert.ok(app.main.innerHTML.includes(expected.length + ' resultaten en ' + sheetCount + ' werkbladen</h2>'));
  app.navigate('#mijn-atlas');
  app.main.querySelector('[data-profile-clear]').onclick();
  app.dispatch('hashchange');
  assert.equal(saved.has('atlas.persona'), false);
  assert.equal(saved.get('atlas.unrelated'), 'blijft');
  assert.equal(app.main.querySelector('.persona-indicator'), null);
  assert.ok(app.main.innerHTML.includes(records.length + ' resultaten</h2>'));
});

test('home rerenders notify optional widgets when a saved role is cleared', () => {
  const app = boot();
  let stored = JSON.stringify(['Docenten']);
  app.context.localStorage.getItem = () => stored;
  app.context.localStorage.setItem = (key, value) => { stored = value; };
  app.context.localStorage.removeItem = () => { stored = null; };
  app.navigate('#home');
  assert.match(app.main.innerHTML, /value="added" selected/);
  const clear = app.document.querySelector('.persona-clear');
  assert.ok(clear, 'Saved roles expose the clear control');
  let rendered = 0;
  app.context.addEventListener('atlas:home-rendered', () => { rendered++; });
  clear.onclick();
  assert.equal(rendered, 1);
  assert.equal(app.document.querySelector('[data-atlas-visit-count]'), null);
  assert.equal(app.context.ATLAS_STARTUP.status, 'ready');
});

test('every dashboard type opens exactly the records counted under its label', () => {
  const app = boot({href: 'https://example.org/atlas/#dashboard'});
  const records = Array.from(app.context.ATLAS_RECORDS.records).filter(app.context.ATLAS_STARTUP.published);
  const entries = [...app.main.innerHTML.matchAll(/<a class="stat" href="([^"]+)"><strong>(\d+)<\/strong><span>([^<]+)<\/span>/g)];
  assert.deepEqual(entries.map(entry => entry[3]).sort(), [...new Set(records.map(record => record.legacyType))].sort());

  for (const [, href, count, label] of entries) {
    const expected = records.filter(record => record.legacyType === label).map(record => record.id).sort();
    assert.equal(Number(count), expected.length, label);
    const oldHref = '#zoeken?type=' + encodeURIComponent(label);
    for (const route of new Set([href, oldHref])) {
      app.navigate(route);
      const list = showAllResultBatches(app);
      assert.deepEqual(list.children.map(card => card.dataset.recordId).sort(), expected, route);
    }
  }
});

test('the real script order starts the catalogue and retains the mobile menu and informational routes', () => {
  const app = boot();
  assert.deepEqual(app.errors, []);
  assert.equal(app.context.ATLAS_STARTUP.status, 'ready');
  assert.match(app.main.innerHTML, /class="atlas-search"/);
  assert.ok(app.renders.every(html => !html.includes('0 bronrecords')));
  const menu = app.document.querySelector('.menu');
  menu.onclick(); assert.equal(menu.attributes['aria-expanded'], 'true');
  assert.equal(app.document.querySelector('.site-header').classList.contains('open'), true);
  for (const [hash, title] of [['#boeken', 'Boeken'], ['#dashboard', 'Inzichten en actualiteit'], ['#ecosysteem', 'Het AI-onderwijsecosysteem'], ['#over', 'Over de atlas']]) {
    app.navigate(hash); assert.match(app.main.innerHTML, new RegExp(title));
    assert.equal(menu.attributes['aria-expanded'], 'false');
    assert.equal(app.context.ATLAS_STARTUP.status, 'ready');
  }
  assert.match(app.main.innerHTML, new RegExp(`<dd>${app.context.ATLAS_RECORDS.records.length}</dd>`));
  app.navigate('#oude-link');
  assert.match(app.main.innerHTML, /class="atlas-search"/);
});

test('missing data is reported as a load failure instead of a zero-record atlas', () => {
  for (const hash of ['home', 'over', 'dashboard', 'zoeken']) {
    assertFailure(boot({ omitted: ['data/data-v2.js'], href: `https://example.org/atlas/#${hash}` }));
  }
});

test('a cached older index without the startup guard still renders healthy catalogue and informational routes', () => {
  const app = boot({ omitGuard: true });
  assert.deepEqual(app.errors, []);
  assert.equal(app.context.ATLAS_STARTUP, undefined);
  assert.match(app.main.innerHTML, /class="atlas-search"/);
  app.document.querySelector('.menu').onclick();
  assert.equal(app.document.querySelector('.menu').attributes['aria-expanded'], 'true');
  for (const [hash, title] of [['#dashboard', 'Inzichten en actualiteit'], ['#ecosysteem', 'Het AI-onderwijsecosysteem'], ['#over', 'Over de atlas'], ['#beheer', 'Datakwaliteit en beheer']]) {
    app.navigate(hash); assert.match(app.main.innerHTML, new RegExp(title));
  }
  assert.ok(app.renders.every(html => !html.includes('0 bronrecords')));
});

test('empty and malformed data are rejected before any catalogue renders', () => {
  for (const records of [[], {}, [null], [{ id: 'broken', title: 'Broken', sourceUrls: 'invalid' }],
    [{ id: 'broken-subjects', title: 'Broken subjects', sourceUrls: [], subjects: 'Biologie' }]]) {
    assertFailure(boot({ replacements: { 'data/data-v2.js': `window.ATLAS_RECORDS=${JSON.stringify({ metadata: {}, records })};` } }));
  }
});

test('data and catalogue syntax errors and catalogue runtime errors show a retryable failure', () => {
  for (const [filename, code] of [['data/data-v2.js', 'window.ATLAS_RECORDS = {'], ['catalog.js', '(() => {'], ['catalog.js', 'throw new Error("startup failure")']]) {
    const app = boot({ replacements: { [filename]: code } });
    assert.equal(app.errors.length, 1); assertFailure(app);
  }
});

test('a silently missing catalogue cannot leave the page loading or fall back to legacy zeros', () => {
  assertFailure(boot({ omitted: ['catalog.js'] }));
});

test('retry preserves the requested page and search filters while refreshing the entry document', () => {
  const app = boot({ omitted: ['data/data-v2.js'], href: 'https://example.org/atlas/?view=public#zoeken?sector=HBO&q=privacy' });
  const retry = new URL(app.document.querySelector('[data-atlas-retry]').href);
  assert.equal(retry.hash, '#zoeken?sector=HBO&q=privacy');
  assert.equal(retry.searchParams.get('view'), 'public');
  assert.match(retry.searchParams.get('atlas-reload'), /^\d+$/);
});

test('a resource load error after startup keeps the Dutch failure visible during navigation', () => {
  const app = boot();
  app.dispatch('error', { target: { tagName: 'SCRIPT' } });
  assertFailure(app);
});

test('the mobile menu returns focus on Escape and closes when focus leaves the header', t => {
  const handlers = {};
  t.mock.method(Element.prototype, 'addEventListener', function (type, handler) {
    if (this.classList.contains('site-header')) handlers[type] = handler;
  });
  const { document, main, errors } = boot();
  assert.deepEqual(errors, []);
  const header = document.querySelector('.site-header');
  const menu = document.querySelector('.menu');
  const firstLink = header.querySelector('nav a');
  header.contains = target => target?.closest('.site-header') === header;
  let focused = firstLink;
  menu.focus = () => { focused = menu; };
  menu.onclick();
  handlers.focusout({ relatedTarget: firstLink });
  assert.equal(menu.getAttribute('aria-expanded'), 'true');
  let prevented = false;
  handlers.keydown({ key: 'Escape', preventDefault() { prevented = true; } });
  assert.ok(prevented);
  assert.equal(focused, menu);
  assert.equal(menu.getAttribute('aria-expanded'), 'false');
  assert.equal(header.classList.contains('open'), false);

  menu.onclick();
  focused = main;
  handlers.focusout({ relatedTarget: main });
  assert.equal(focused, main);
  assert.equal(menu.getAttribute('aria-expanded'), 'false');
  assert.equal(header.classList.contains('open'), false);
});
