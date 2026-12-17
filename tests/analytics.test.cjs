const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const code = fs.readFileSync(path.join(__dirname, '../analytics.js'), 'utf8');

const pilot = '2026-11-22T00:00:00+01:00';
const formerCutoff = '2026-12-20T00:00:00+01:00';
function run({ site = 'atlas-test', href = 'https://aionderwijsatlas.nl/', now = formerCutoff,
  navigator = {}, status = 'ready', blocked = false, embedded = false, prerendering = false,
  directory = false, directoryLinks = [], records = [], empty = false, visibilityState = 'visible', referrer = 'https://private.example/?secret=PRIVATE',
  navigation = {type:'navigate',loadEventStart:500}, fetchSupported = true, detail = null, hits = false,
  footerDisclosure = true, material = null, assessmentGuide = null } = {}) {
  const requests = [], notices = [], listeners = [];
  const dom = {directory,empty,detail,hits};
  let time = Date.parse(now);
  class Clock extends Date { static now() { return time; } }
  const context = vm.createContext({ URL, URLSearchParams, navigator, location: new URL(href),
    Date:Clock, performance:{getEntriesByType:() => navigation ? [navigation] : []},
    ATLAS_STARTUP: { status, published:record => ['verified','recently_checked'].includes(record.verificationStatus) },
    ATLAS_RECORDS: {records},
    document: {
      readyState: 'loading', prerendering, visibilityState, referrer,
      addEventListener: (name, fn) => listeners.push({name, fn}),
      removeEventListener: (name, fn) => {
        const index = listeners.findIndex(item => item.name === name && item.fn === fn);
        if (index >= 0) listeners.splice(index, 1);
      },
      createElement: () => ({ append() {} }),
      querySelectorAll: selector => selector.includes('article a[data-atlas-item-id]') ? directoryLinks : [],
      querySelector: selector => {
        if (selector.startsWith('meta')) return {content:site};
        if (selector === '[data-footer-notes]' && footerDisclosure) return {append:item => notices.push(item)};
        if (selector === 'body > footer') return {append:item => {
          assert.ok(!footerDisclosure, 'Keep the notice inside the disclosure when it is present');
          notices.push(item);
        }};
        if (selector === 'main[data-atlas-lesson-directory]') return dom.directory && {};
        if (selector === 'main [data-assessment-guide]') return assessmentGuide;
        if (selector === 'main[data-atlas-public-material]') return material;
        if (selector === '[data-atlas-search-hits]') return dom.hits ? {} : null;
        if (selector === '[data-atlas-material-detail]') return dom.detail;
        return selector === '[data-atlas-empty-search]' && dom.empty ? {} : null;
      }
    },
    addEventListener: (name, fn, options) => listeners.push({ name, fn, options }),
    fetch: fetchSupported && ((url, options) => {
      requests.push({ url, options });
      return blocked ? Promise.reject(new Error('network blocked')) :
        Promise.resolve({ ok: true });
    })
  });
  context.window = context; context.self = context; context.top = embedded ? {} : context;
  vm.runInContext(code, context);
  assert.equal(requests.length, 0, 'Wait for Atlas startup');
  for (const listener of listeners.filter(item => item.name === 'load')) {
    assert.equal(listener.options.once, true); listener.fn();
  }
  return { requests, notices, context, dom, setTime: value => { time = Date.parse(value); },
    fire: (type, attrs = {}) => listeners.filter(item => item.name === type).forEach(item => item.fn({type,...attrs})),
    events: () => requests.map(item => new URL(item.url).searchParams).filter(p => p.get('e') === '1').map(p => p.get('p')),
    measurementRequests: () => requests.filter(item => new URL(item.url).pathname === '/count')
  };
}

test('disabled or invalid configuration never sends data', () => {
  for (const site of ['', 'https://wrong.example', 'a/b', 'evil.com', 'A B']) {
    assert.equal(run({ site }).requests.length, 0);
  }
});

test('daily counter sends only a fixed Atlas path and no visitor search state or credentials', () => {
  const app = run({ href: 'https://aionderwijsatlas.nl/?q=PRIVATE&utm_source=PRIVATE#zoeken?q=PRIVATE&sector=PO' });
  assert.deepEqual(app.events(), ['herkomst-overig','laadtijd-tot-2s']);
  assert.equal(app.measurementRequests().length, 3);
  assert.equal(app.requests.length, 3);
  const { url, options } = app.measurementRequests()[0];
  const request = new URL(url);
  assert.equal(request.origin, 'https://atlas-test.goatcounter.com');
  assert.equal(request.pathname, '/count');
  assert.deepEqual([...request.searchParams.keys()].sort(), ['p', 'r', 'rnd', 't']);
  assert.equal(request.searchParams.get('p'), '/ai-onderwijs-atlas-nederland/');
  assert.equal(request.searchParams.get('r'), '');
  assert.ok(app.requests.every(req => !req.url.includes('PRIVATE')));
  assert.equal(options.credentials, 'omit');
  assert.equal(options.referrerPolicy, 'no-referrer');
  assert.equal(options.mode, 'no-cors');
  assert.equal(app.notices.length, 1);
});

test('both public entry documents use the same historical counter path', () => {
  for (const root of ['https://aionderwijsatlas.nl/', 'https://ecmw.github.io/ai-onderwijs-atlas-nederland/']) {
    for (const entry of ['', 'index.html']) {
      const {requests, events} = run({href: root + entry + '#papers'});
      assert.deepEqual(events(), ['herkomst-overig','laadtijd-tot-2s']);
      assert.equal(requests.length, 3);
      assert.equal(new URL(requests[0].url).searchParams.get('p'), '/ai-onderwijs-atlas-nederland/');
    }
  }
});

test('local copies, other sites, opt-outs, automated visits and failed startups are excluded', () => {
  for (const overrides of [
    { href: 'http://localhost:8000/' },
    { href: 'https://preview.example/ai-onderwijs-atlas-nederland/' },
    { href: 'https://ecmw.github.io/kies-ai/' },
    { href: 'https://aionderwijsatlas.nl/data/papers.json' },
    { href: 'https://aionderwijsatlas.nl.example/' },
    { href: 'https://aionderwijsatlas.nl/?atlas-no-count=1#papers' },
    { href: 'https://ecmw.github.io/ai-onderwijs-atlas-nederland/?atlas-no-count=1' },
    { navigator: { doNotTrack: '1' } }, { navigator: { globalPrivacyControl: true } },
    { navigator: { webdriver: true } }, { status: 'failed' },
    { embedded: true }, { prerendering: true }
  ]) assert.equal(run(overrides).requests.length, 0, JSON.stringify(overrides));
});

test('an older cached page without the footer disclosure still shows its privacy notice', () => {
  const app = run({footerDisclosure:false, now:pilot});
  assert.equal(app.notices.length, 1);
  assert.match(app.notices[0].textContent, /GoatCounter/);
  assert.match(app.notices[0].textContent, /totalen per browser en besturingssysteem/);
  assert.match(app.notices[0].textContent, /één woord uit een vaste onderwijswoordenlijst/);
  assert.doesNotMatch(app.notices[0].textContent, /19 december/);
});

test('a blocked analytics service does not break Atlas startup or navigation', async () => {
  const app = run({ blocked: true });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(app.context.ATLAS_STARTUP.status, 'ready');
});

function click(app, marker, attrs = {}) {
  app.fire(attrs.type || 'click', {isTrusted:true, button:0, target:{closest: () => ({dataset:{atlasUsage:marker}})}, ...attrs});
}
test('ordinary visits, channels, load times and usage no longer depend on a pilot date', () => {
  for (const now of ['2026-11-21T23:59:59+01:00', pilot, formerCutoff, '2028-07-01T10:00:00+02:00']) {
    const app = run({now});
    click(app,'lesson-open');
    assert.equal(app.requests.length,4);
    assert.equal(new URL(app.requests[0].url).searchParams.get('p'), '/ai-onderwijs-atlas-nederland/');
    assert.deepEqual(app.events(),['herkomst-overig','laadtijd-tot-2s','gebruik-lesmateriaal-open']);
    assert.doesNotMatch(app.notices[0].textContent,/19 december/);
  }
});

test('an open tab continues tracking distinct actions across the former Dutch midnight cutoff', () => {
  const app = run({now:'2026-12-19T23:59:59.999+01:00'});
  click(app,'lesson-open');
  app.setTime(formerCutoff);
  click(app,'lesson-open');
  click(app,'funding-open'); app.fire('atlas-ris-downloaded'); app.dom.empty = true; app.fire('atlas-empty-search');
  assert.deepEqual(app.events(),['herkomst-overig','laadtijd-tot-2s','gebruik-lesmateriaal-open',
    'gebruik-subsidie-open','gebruik-literatuurlijst','route-zoekselectie','gebruik-zoeken-zonder-resultaat']);
});

test('external channels use a fixed category; internal navigation and reloads do not become referrals', () => {
  for (const [referrer, channel] of [
    ['https://www.google.nl/search?q=PRIVATE','herkomst-zoekmachine'],['https://l.linkedin.com/path/PRIVATE','herkomst-sociaal'],
    ['https://notgoogle.nl/PRIVATE','herkomst-overig'],['https://linkedin.com.other.example/PRIVATE','herkomst-overig'],
    ['','herkomst-onbekend'],['not a URL','herkomst-onbekend'],['https://aionderwijsatlas.nl/lesmateriaal/',null],
    ['https://www.aionderwijsatlas.nl/',null],['https://ecmw.github.io/ai-onderwijs-atlas-nederland/',null]]) {
    const app = run({now:pilot, referrer});
    assert.deepEqual(app.events().filter(e => e.startsWith('herkomst-')),channel ? [channel] : []);
  }
  for (const navigation of [null,{type:'reload',loadEventStart:33},{type:'back_forward',loadEventStart:55},
    {type:'navigate',activationStart:20,loadEventStart:100}]) {
    assert.deepEqual(run({now:pilot,navigation}).events(),[]);
  }
});

test('only a visible, supported initial load reports one coarse timing; exclusions cover every event', () => {
  for (const [ms,bucket] of [[1,'laadtijd-tot-2s'],[2000,'laadtijd-tot-2s'],[2001,'laadtijd-2-tot-5s'],[5000,'laadtijd-2-tot-5s'],
    [5001,'laadtijd-boven-5s'],[0,null],[NaN,null]]) {
    const app = run({now:pilot,navigation:{type:'navigate',loadEventStart:ms}});
    assert.deepEqual(app.events().filter(e=>e.startsWith('laadtijd-')), bucket ? [bucket] : []);
  }
  for (const options of [{navigator:{doNotTrack:'1'}},{navigator:{globalPrivacyControl:true}},
    {navigator:{webdriver:true}},{visibilityState:'hidden'},{fetchSupported:false},{embedded:true},{prerendering:true},
    {href:'https://aionderwijsatlas.nl/?atlas-no-count'},{status:'failed'}]) {
    const app = run({now:pilot, empty:true, ...options});
    click(app,'lesson-open'); app.fire('atlas-ris-downloaded');
    assert.equal(app.requests.length,0);
  }
});

test('only fixed content categories are counted once per document without titles, search, referrer or item identifiers', () => {
  const app = run({now:pilot, href:'https://aionderwijsatlas.nl/?PRIVATE=secret#zoeken?q=PRIVATE'});
  click(app,'PRIVATE'); click(app,'lesson-open',{isTrusted:false}); click(app,'lesson-open',{defaultPrevented:true});
  click(app,'lesson-open',{type:'auxclick',button:2});
  assert.equal(app.events().length,2);
  for (let n = 0; n < 2; n++) {
    click(app,'lesson-open'); click(app,'paper-doi-open',{type:'auxclick',button:1}); click(app,'funding-open');
    app.fire('atlas-ris-downloaded');
    app.fire('atlas-empty-search');
  }
  app.context.location.hash = '#zoeken?vak=PRIVATE';
  app.dom.empty = true; app.fire('atlas-empty-search'); app.fire('atlas-empty-search');
  assert.deepEqual(app.events(),['herkomst-overig','laadtijd-tot-2s','gebruik-lesmateriaal-open','gebruik-paper-open','gebruik-subsidie-open','gebruik-literatuurlijst','route-zoekselectie','gebruik-zoeken-zonder-resultaat']);
  assert.ok(run({now:pilot, empty:true}).events().includes('gebruik-zoeken-zonder-resultaat'));
  for (const {url,options} of app.requests.slice(1)) {
    const params = new URL(url).searchParams;
    assert.deepEqual([...params.keys()].sort(), ['e','p','r','rnd','t']);
    assert.equal(params.get('r'),''); assert.equal(params.get('e'),'1');
    assert.equal(options.credentials,'omit'); assert.equal(options.referrerPolicy,'no-referrer');
    assert.match(params.get('t'), /^(Gebruik|Herkomst|Laadtijd|Route) · /);
    assert.doesNotMatch(url,/PRIVATE|private\.example|#zoeken|sector=|https%3A|secret/i);
  }
  const hidden = run({now:pilot}); hidden.context.document.visibilityState = 'hidden'; click(hidden,'lesson-open');
  assert.ok(!hidden.events().includes('gebruik-lesmateriaal-open'));
});

test('the lesson directory shares the historical visit path and gates only with the static directory marker', () => {
  for (const root of ['https://aionderwijsatlas.nl/', 'https://ecmw.github.io/ai-onderwijs-atlas-nederland/']) {
    for (const entry of ['lesmateriaal/','lesmateriaal/index.html','lesmateriaal/po/','lesmateriaal/vo/',
      'lesmateriaal/mbo/','lesmateriaal/hbo/','lesmateriaal/wo/index.html']) {
      const href = root + entry;
      assert.equal(run({href,directory:false}).requests.length,0);
      const app = run({href,directory:true,status:null,now:pilot,referrer:root});
      assert.equal(new URL(app.requests[0].url).searchParams.get('p'),'/ai-onderwijs-atlas-nederland/');
      assert.deepEqual(app.events().filter(name => /^(herkomst|laadtijd)-/.test(name)), ['laadtijd-tot-2s']);
      click(app,'lesson-open');
      assert.ok(app.events().includes('gebruik-lesmateriaal-open'));
      assert.equal(run({href:href+'?atlas-no-count',directory:true,now:pilot}).requests.length,0);
    }
  }
  assert.equal(run({href:'https://aionderwijsatlas.nl/boeken/',directory:true,now:pilot}).requests.length,0);
  assert.equal(run({href:'https://aionderwijsatlas.nl/lesmateriaal/leerling/klantmail/',directory:true,now:pilot}).requests.length,0);
});

function materialLink(id, title, href) {
  return {href,textContent:title,dataset:{atlasUsage:'lesson-open',atlasItemId:id,atlasItemTitle:title},
    closest:() => ({querySelector:() => ({getAttribute:() => '../aanbod/' + id + '/'})})};
}
const selectLink = (app, link) => app.fire('click',{isTrusted:true,button:0,target:{closest:() => link}});
const materialRequests = app => app.requests.map(req => new URL(req.url).searchParams).filter(params => params.get('p').startsWith('materiaal-'));

test('lesson directory selections keep official material counts without transmitting filter text or return links', () => {
  const canonical = '../aanbod/les-een/';
  for (const [href, accepted] of [
    [canonical, true], [canonical + '#selectie?sector=VO&doel=PRIVATE+lesdoel&groep=vo', true],
    [canonical + '?doel=PRIVATE', false], [canonical + 'ander#selectie?groep=vo', false],
    ['https://example.org/' + canonical + '#selectie?groep=vo', false], ['../aanbod/andere-les/#selectie?groep=vo', false]
  ]) {
    const link = materialLink('les-een', 'Publieke brontitel', 'https://example.org/materiaal');
    link.closest = () => ({querySelector:() => ({getAttribute:() => href})});
    const app = run({now:pilot, href:'https://aionderwijsatlas.nl/lesmateriaal/#selectie?doel=PRIVATE', directory:true, directoryLinks:[link]});
    selectLink(app, link);
    assert.equal(materialRequests(app).length, Number(accepted), href);
    assert.ok(app.requests.every(request => !request.url.includes('PRIVATE') && !request.url.includes('lesgids%26')));
  }
});

test('material choices use only the public canonical code and title and deduplicate by material and document', () => {
  const href = 'https://example.org/official?PRIVATE=at-source';
  const study = {id:'les-een',title:'Één les voor de klas',offerCategory:'materials',verificationStatus:'verified',
    sourceUrls:[{url:href,sourceType:'official'}]};
  const other = {...study,id:'les-twee',title:'Tweede les'};
  const records = [study,other,{...study,id:'concept',verificationStatus:'draft'},
    {...study,id:'uitgesloten',publicationExclusion:true},{...study,id:'software',offerCategory:'software'},
    {...study,id:'onbetrouwbaar',sourceUrls:[{url:href,sourceType:'secondary'}]},
    {...study,id:'titel-met-url',title:'Een les op https://private.example/'},
    {...study,id:'geen-slug?PRIVATE=ja'}];
  const app = run({now:pilot,records});
  selectLink(app, materialLink(study.id,'PRIVATE form data',href));
  selectLink(app, materialLink(study.id,'changed DOM title',href));
  selectLink(app, materialLink(other.id,'ignored',href));
  for (const item of records.slice(2)) selectLink(app,materialLink(item.id,item.title,href));
  selectLink(app,materialLink('unknown','PRIVATE',href));
  const wrong = run({now:pilot,records});
  selectLink(wrong,materialLink(study.id,study.title,'https://other.example/?PRIVATE'));
  assert.equal(materialRequests(wrong).length,0);
  assert.deepEqual(materialRequests(app).map(p => [p.get('p'),p.get('t')]),[
    ['materiaal-les-een','Één les voor de klas'],['materiaal-les-twee','Tweede les']]);
  assert.equal(app.events().filter(name=>name==='gebruik-lesmateriaal-open').length,1);
  assert.ok(app.requests.every(req=>!req.url.includes('PRIVATE')));
  const optOut = run({now:pilot,records,navigator:{globalPrivacyControl:true}});
  selectLink(optOut,materialLink(other.id,other.title,href));
  assert.equal(optOut.requests.length,0);
  wrong.setTime(formerCutoff);
  selectLink(wrong,materialLink(study.id,study.title,href));
  assert.deepEqual(materialRequests(wrong).map(p=>p.get('p')),['materiaal-les-een']);

  const link = materialLink(study.id,study.title,href);
  const staticApp = run({now:pilot,href:'https://aionderwijsatlas.nl/lesmateriaal/',directory:true,directoryLinks:[link]});
  link.dataset.atlasItemTitle = 'PRIVATE changed after load';
  link.textContent = 'PRIVATE changed after load';
  selectLink(staticApp,link); selectLink(staticApp,link);
  selectLink(staticApp,materialLink('new-node','PRIVATE',href));
  assert.deepEqual(materialRequests(staticApp).map(p=>[p.get('p'),p.get('t')]),[['materiaal-les-een','Één les voor de klas']]);
});

const updateHref = 'https://aionderwijsatlas.nl/?via=linkedin-update';

test('public material visits count on the historic path and attribute real maker choices', () => {
  const id = 'amai-voorbeeld';
  const href = 'https://aionderwijsatlas.nl/aanbod/' + id + '/';
  const maker = {href:'https://example.org/kaart'};
  const material = {dataset:{atlasPublicMaterial:id, atlasMaterialTitle:'Kaart voor teams'},
    querySelectorAll:() => [maker]};
  const click = (app,link=maker) => app.fire('click',{button:0,isTrusted:true,target:{closest:()=>link}});
  for (const [suffix,referrer,channel,origin] of [
    ['?via=whatsapp&tekst=PRIVATE','', 'whatsapp','onbekend'],
    ['index.html?via=linkedin#delen','', 'linkedin','onbekend'],
    ['', 'https://www.linkedin.com/feed/PRIVATE', 'linkedin','sociaal'],
    ['', 'https://web.whatsapp.com/PRIVATE', 'whatsapp','overig'],
    ['?via=linkedin', 'https://web.whatsapp.com/', 'linkedin','overig'],
    ['', '', null,'onbekend'], ['', 'https://fakelinkedin.com/PRIVATE', null,'overig'],
    ['?via=PRIVATE','', null,'onbekend'], ['?via=linkedin&via=whatsapp','', null,'onbekend']
  ]) {
    const app = run({href:href+suffix,referrer,material,status:null});
    assert.equal(new URL(app.requests[0].url).searchParams.get('p'), '/ai-onderwijs-atlas-nederland/');
    const opening = ['materiaalbezoek-'+id];
    if (channel) opening.push('deel-'+channel+'-open-'+id);
    opening.push('herkomst-'+origin);
    assert.deepEqual(app.events(),opening);
    click(app,{href:maker.href});
    app.fire('click',{button:0,isTrusted:false,target:{closest:()=>maker}});
    assert.deepEqual(app.events(),opening);
    click(app); click(app);
    const expected = [...opening];
    if (channel) expected.push('deel-'+channel+'-bron-'+id);
    assert.deepEqual(app.events(),[...expected,'gebruik-lesmateriaal-open','materiaal-'+id]);
    for (const request of app.requests) {
      assert.doesNotMatch(request.url,/PRIVATE|example\.org|https%3A/i);
      assert.equal(request.options.credentials,'omit');
      assert.equal(request.options.referrerPolicy,'no-referrer');
    }
  }
  const untagged = run({href, material, now:pilot});
  click(untagged);
  assert.ok(untagged.events().includes('materiaal-'+id));
  for (const options of [{material:null},{href:href.replace(id,'ander')},{href:href+'?atlas-no-count=1'},
    {href:'https://andere.example/aanbod/'+id+'/'},{navigator:{globalPrivacyControl:true}},
    {navigator:{doNotTrack:'1'}},{navigator:{webdriver:true}},{embedded:true}]) {
    assert.equal(run({href,material,status:null,...options}).requests.length,0);
  }
  for (const type of ['reload','back_forward']) {
    const app = run({href:href+'?via=linkedin',material,navigation:{type}});
    assert.deepEqual(app.events(),[]);
    click(app);
    assert.deepEqual(app.events(),['gebruik-lesmateriaal-open','materiaal-'+id]);
  }
  const old = run({href:href+'?via=whatsapp',material});
  old.fire('pagehide'); click(old);
  assert.equal(old.events().some(event=>event.includes('-bron-')),false);
  const background = run({href:href+'?via=whatsapp',material,visibilityState:'hidden'});
  assert.equal(background.requests.length,0);
  background.context.document.visibilityState = 'visible';
  background.fire('visibilitychange'); background.fire('visibilitychange');
  assert.deepEqual(background.events(),['materiaalbezoek-'+id,'deel-whatsapp-open-'+id,'herkomst-overig']);
});
const updateEvents = app => app.events().filter(name => name.startsWith('linkedin-update-'));
test('only a new visible canonical update-link visit starts the durable campaign', () => {
  for (const options of [
    {href:'https://aionderwijsatlas.nl/'}, {href:updateHref.toUpperCase()}, {href:updateHref+'-extra'},
    {href:updateHref+'&via=linkedin-update'}, {href:updateHref+'&via=PRIVATE'}, {href:updateHref+'&atlas-no-count'},
    {href:updateHref+'#item/PRIVATE'}, {href:updateHref.replace('/?','/index.html?')},
    {href:updateHref.replace('/?','/lesmateriaal/?'),directory:true},
    {href:'https://ecmw.github.io/ai-onderwijs-atlas-nederland/?via=linkedin-update'},
    {navigation:{type:'reload'}},{navigation:{type:'back_forward'}},{navigation:{type:'navigate',activationStart:89}},
    {navigation:null},{visibilityState:'hidden'},{prerendering:true},{embedded:true},
    {navigator:{webdriver:true}},{navigator:{doNotTrack:'1'}},{navigator:{globalPrivacyControl:true}},{status:'failed'}]) {
    const app = run({href:updateHref,now:'2027-05-01T12:00:00Z', ...options});
    app.fire('atlas-ris-downloaded');
    assert.deepEqual(updateEvents(app),[],JSON.stringify(options));
  }
  const app = run({href:updateHref+'&trk=PRIVATE&ref=PRIVATE',referrer:'https://private.example/?PRIVATE',now:formerCutoff});
  const opening = ['linkedin-update-bezoek','herkomst-overig','laadtijd-tot-2s'];
  assert.deepEqual(app.events(),opening);
  assert.equal(app.requests.length,4);
  assert.match(app.notices[0].textContent,/LinkedIn-updatelink/);
  app.context.location.hash='#zoeken?q=PRIVATE';
  const wrong = {href:'https://example.org/PRIVATE',dataset:{}};
  selectLink(app,wrong);
  selectLink(app,{href:'https://other.example/lesmateriaal/',dataset:{}});
  selectLink(app,{href:'https://aionderwijsatlas.nl/lesmateriaal/?PRIVATE',dataset:{}});
  click(app,'lesson-open',{isTrusted:false});
  assert.deepEqual(updateEvents(app),['linkedin-update-bezoek']);
  selectLink(app,{href:'https://aionderwijsatlas.nl/lesmateriaal/',dataset:{}});
  app.fire('atlas-ris-downloaded');
  assert.deepEqual(app.events(),[...opening,'linkedin-update-vervolgstap','gebruik-literatuurlijst']);
  for (const req of app.requests.slice(1)) {
    const params = new URL(req.url).searchParams;
    assert.deepEqual([...params.keys()].sort(), ['e','p','r','rnd','t']);
    assert.equal(params.get('e'),'1'); assert.equal(params.get('r'),'');
    assert.ok(['LinkedIn-update · link geopend','LinkedIn-update · vervolgstap gekozen','Herkomst · overige externe website',
      'Laadtijd · tot en met 2 seconden','Gebruik · download literatuurlijst gestart'].includes(params.get('t')));
    assert.equal(req.options.credentials,'omit'); assert.equal(req.options.referrerPolicy,'no-referrer');
    assert.doesNotMatch(req.url,/PRIVATE|via=|trk=|private\.example/);
  }
});

test('each real qualifying update-link action counts one generic next step alongside regular usage', () => {
  const opening = ['linkedin-update-bezoek','herkomst-overig','laadtijd-tot-2s'];
  for (const [kind, usage] of [['lesson-open','gebruik-lesmateriaal-open'],['funding-open','gebruik-subsidie-open'],
    ['paper-doi-open','gebruik-paper-open'],['ris-download','gebruik-literatuurlijst']]) {
    const app = run({now:'2027-03-01T10:00:00Z',href:updateHref});
    if (kind === 'ris-download') app.fire('atlas-ris-downloaded');
    else {
      const link = {dataset:{atlasUsage:kind},href:'https://provider.example/PRIVATE'};
      for (const attrs of [{isTrusted:false},{defaultPrevented:true},{type:'auxclick',button:2}]) {
        click(app,kind,{target:{closest:()=>link},...attrs});
      }
      assert.deepEqual(app.events(),opening);
      selectLink(app,link); selectLink(app,link);
    }
    assert.deepEqual(app.events(),[...opening,usage,'linkedin-update-vervolgstap']);
  }
  const app = run({now:'2026-12-19T23:59:59+01:00',href:updateHref});
  app.setTime(formerCutoff); app.fire('atlas-ris-downloaded');
  assert.deepEqual(updateEvents(app),['linkedin-update-bezoek','linkedin-update-vervolgstap']);
  assert.ok(app.events().includes('gebruik-literatuurlijst'));
  const optedOut = run({now:formerCutoff, href:updateHref});
  optedOut.context.navigator.globalPrivacyControl = true; optedOut.fire('atlas-ris-downloaded');
  assert.deepEqual(optedOut.events(),opening);
  const returned = run({now:formerCutoff, href:updateHref});
  returned.fire('pagehide'); returned.fire('pageshow',{persisted:true}); returned.fire('atlas-ris-downloaded');
  assert.deepEqual(returned.events(),[...opening,'gebruik-literatuurlijst']);
});

test('every verified public material with an official external source can be ranked, independently of sector and record type', () => {
  const projected = fs.readFileSync(path.join(__dirname,'../data/data-v2.js'),'utf8');
  const records = JSON.parse(projected.trim().replace(/^window\.ATLAS_RECORDS=/,'').replace(/;$/, '')).records;
  const app = run({now:pilot,records});
  const expected = [];
  for (const record of records) {
    if (record.offerCategory !== 'materials' || Object.hasOwn(record,'publicationExclusion') ||
        !['verified','recently_checked'].includes(record.verificationStatus)) continue;
    const source = record.sourceUrls.find(item => item.sourceType === 'official' && /^https?:\/\//i.test(item.url) &&
      !['aionderwijsatlas.nl','www.aionderwijsatlas.nl','ecmw.github.io'].includes(new URL(item.url).hostname));
    if (!source) continue;
    selectLink(app,materialLink(record.id,'ignored',source.url));
    expected.push([record.id,record.title]);
  }
  assert.ok(expected.length);
  assert.deepEqual(materialRequests(app).map(params=>[params.get('p').slice('materiaal-'.length),params.get('t')]), expected);
});

test('shared and revised searches count each fixed outcome once against the same denominator', () => {
  for (const initiallyEmpty of [false,true]) {
    const app = run({now:pilot, href:'https://aionderwijsatlas.nl/#zoeken?q=PRIVATE', empty:initiallyEmpty, hits:!initiallyEmpty});
    for (const hit of [true,false,true]) {
      app.dom.hits = hit; app.dom.empty = !hit;
      app.fire(hit ? 'atlas-search-results' : 'atlas-empty-search');
    }
    assert.deepEqual(app.events().filter(name => name.includes('zoek')).sort(),
      ['route-zoekselectie','route-zoekselectie-met-resultaat','gebruik-zoeken-zonder-resultaat'].sort());
    assert.ok(!app.requests.some(request => request.url.includes('PRIVATE')));
  }
});

test('direct detail opens count own sources and explicit back, excluding related cards and closing a tab', () => {
  const record = {id:'materiaal-een', title:'Publieke titel', offerCategory:'materials', verificationStatus:'verified',
    sourceUrls:[{sourceType:'official',url:'https://example.org/les'}]};
  const own = materialLink(record.id, record.title, record.sourceUrls[0].url);
  own.matches = () => false; own.closest = () => null;
  const related = {...own, closest:selector => selector === '.related-cards' ? {} : null};
  const back = {href:'https://aionderwijsatlas.nl/#zoeken', dataset:{}, matches:selector => selector === '.detail-nav .back-results'};
  const shell = {dataset:{atlasMaterialDetail:record.id}, querySelectorAll:() => [own], contains:l => [own,related,back].includes(l)};
  const start = () => run({now:pilot,href:'https://aionderwijsatlas.nl/#item/materiaal-een',records:[record],detail:shell});
  const fire = (app,link,type='click',attrs={}) => app.fire(type,{isTrusted:true,button:type==='auxclick'?1:0,
    target:{closest:selector => (selector === 'a' || link.dataset?.atlasUsage) ? link : null},...attrs});
  const routes = app => app.events().filter(path => path.startsWith('route-'));
  const returned = start();
  returned.fire('pagehide'); returned.fire('atlas-material-detail');
  fire(returned,related); fire(returned,back,'auxclick'); fire(returned,back,'click',{ctrlKey:true});
  assert.deepEqual(routes(returned),['route-materiaaldetail-bekeken']);
  fire(returned,back); fire(returned,back);
  assert.deepEqual(routes(returned),['route-materiaaldetail-bekeken','route-materiaaldetail-terug-zonder-bron']);
  const opened = start();
  fire(opened,own,'auxclick'); fire(opened,own); fire(opened,back);
  assert.deepEqual(routes(opened),['route-materiaaldetail-bekeken','route-materiaaldetail-bron-gekozen']);
  assert.ok(!opened.requests.filter(r => new URL(r.url).searchParams.get('p').startsWith('route-'))
    .some(r => /materiaal-een|Publieke|example\.org/.test(r.url)));
  assert.deepEqual(routes(run({now:pilot,records:[],detail:shell})),[]);
});

test('the lesson guide compares document loads with its verified source activations', () => {
  const link = materialLink('les-een','Titel van de les','https://example.org/les');
  const app = run({now:pilot,href:'https://aionderwijsatlas.nl/lesmateriaal/',directory:true,directoryLinks:[link]});
  selectLink(app,{...link}); selectLink(app,link); selectLink(app,link);
  assert.deepEqual(app.events().filter(name=>name.startsWith('route-')),['route-lesgids-bekeken','route-lesgids-bron-gekozen']);
});


test('the assessment guide counts fresh openings and a single direct maker choice after the earlier pilot', () => {
  const href = 'https://aionderwijsatlas.nl/thema/ai-en-toetsing/';
  const maker = {href:'https://example.org/toets'};
  const cards = ['waaier','toolkit','visie'].map(key =>
    ({href:'https://aionderwijsatlas.nl/aanbod/'+key+'/', dataset:{assessmentCard:key}}));
  const detailCards = cards.map(card => ({...card}));
  const assessmentGuide = {querySelectorAll:selector => selector === 'a[data-assessment-card]' ? [...cards, ...detailCards] : [maker]};
  const app = run({href:href+'?secret=PRIVATE', assessmentGuide, status:null});
  const click = link => app.fire('click',{button:0,isTrusted:true,target:{closest:()=>link}});
  click({href:'https://aionderwijsatlas.nl/aanbod/test/'});
  assert.deepEqual(app.events(), ['gids-toetsing-open']);
  click(maker);
  click(maker);
  assert.deepEqual(app.events(), ['gids-toetsing-open','gids-toetsing-bron']);
  for (const card of [...cards, ...detailCards]) {
    const tagged = run({href:href+'?via=linkedin',assessmentGuide});
    const clickCard = (link, attrs={}) => tagged.fire('click',{button:0,isTrusted:true,target:{closest:()=>link},...attrs});
    clickCard(card, {isTrusted:false});
    clickCard(card, {defaultPrevented:true});
    assert.deepEqual(tagged.events(), ['gids-toetsing-open','gids-toetsing-linkedin-open']);
    clickCard(card);
    clickCard(detailCards[1]);
    clickCard(cards[0]);
    clickCard(maker);
    assert.deepEqual(tagged.events(), ['gids-toetsing-open','gids-toetsing-linkedin-open',
      'gids-toetsing-kaart-'+card.dataset.assessmentCard,'gids-toetsing-linkedin-keuze','gids-toetsing-bron']);
  }
  click(cards[2]);
  assert.deepEqual(app.events(), ['gids-toetsing-open','gids-toetsing-bron','gids-toetsing-kaart-visie']);
  assert.deepEqual(run({href:href+'?via=linkedin&via=PRIVATE',assessmentGuide}).events(), ['gids-toetsing-open']);
  assert.ok(app.requests.every(request => !/PRIVATE|example\.org/.test(request.url)));
  assert.deepEqual(run({href,assessmentGuide,navigation:{type:'reload'}}).events(), []);
  assert.equal(run({href:href+'?atlas-no-count=1',assessmentGuide}).requests.length, 0);
});

const interestEvents = app => app.events().filter(name => name.startsWith('zoek'));

test('only recognised terms are counted and mentions never become chosen filters', () => {
  for (const [question, theme, term] of [
    ['Detectie van deepfakes', 'bronnen','deepfake'],
    ['les zonder account', 'onderwijs','zonder-account'],
    ['desinformatie in de klas','bronnen','desinformatie'],
    ['Teamtraining AI','professionalisering','teamtraining'],
    ['AI-geletterdheid','geletterdheid','ai-geletterdheid']
  ]) {
    const app = run();
    app.context.AtlasInteresse.zoek(question + ' docent@hbo.nl https://example.org/stage/mbo/student');
    assert.deepEqual(interestEvents(app), ['zoekthema-' + theme, 'zoekvraag-' + term]);
  }
  const app = run();
  const api = app.context.AtlasInteresse;
  api.zoek('les voor mbo en hbo voor docenten en studenten');
  assert.deepEqual(interestEvents(app), ['zoekthema-onderwijs','zoekvraag-lesmateriaal']);
  api.zoek('les voor hbo-docenten');
  api.keuze('thema', 'AI-geletterdheid');
  api.keuze('scholing', 'Zelfstudie');
  api.keuze('type', 'Training');
  assert.deepEqual(interestEvents(app).slice(2), ['zoektekstsector-hbo','zoektekstdoelgroep-docenten',
    'zoekfilterthema-ai-geletterdheid','zoekscholing-zelfstudie','zoektype-training']);
});

test('only explicit sector and audience values produce individual, deduplicated categories', () => {
  for (const options of [{}, {directory:true, status:null, href:'https://aionderwijsatlas.nl/lesmateriaal/'}]) {
    const app = run(options);
    const api = app.context.AtlasInteresse;
    const before = app.requests.length;
    for (const [key,value] of [
      ['sector','MBO,HBO'], ['doelgroep','Docenten,Leerlingen'], ['sector','MBO&secret=PRIVATE'],
      ['doelgroep','Docenten\nPRIVATE'], ['sector','Docenten'], ['doelgroep','MBO'],
      ['__proto__','MBO'], ['sector','constructor'], ['toString','Docenten'], ['doelgroep','__proto__'],
      ['sector',['MBO']], ['sector',null], ['vak','PRIVATE'], ['PRIVATE','MBO']
    ]) api.keuze(key,value);
    assert.equal(app.requests.length, before);
    for (let n = 0; n < 2; n++) {
      api.keuze('sector','MBO');
      api.keuze('doelgroep','Docenten');
    }
    assert.deepEqual(interestEvents(app), ['zoeksector-mbo','zoekdoelgroep-docenten']);
    assert.equal(app.requests.length, before + 2);
  }
});

test('search outcomes are final per submitted query and deduplicated per category per document', () => {
  const app = run({href:'https://aionderwijsatlas.nl/#zoeken?q=nakijken&sector=MBO',hits:true});
  const api = app.context.AtlasInteresse;
  assert.deepEqual(interestEvents(app),[]);
  const done = api.zoek('nakijken met AI');
  assert.deepEqual(interestEvents(app).sort(),['zoekthema-toetsing','zoekvraag-nakijken']);
  const before = app.requests.length;
  for (const value of ['constructor','__proto__','treffers&PRIVATE','onbekend']) done(value);
  assert.equal(app.requests.length, before);
  done('treffers'); done('leeg'); done('direct');
  assert.deepEqual(interestEvents(app).filter(name=>/^zoek(treffer|leeg|route)-/.test(name)),['zoektreffer-toetsing']);
  api.zoek('nakijken met AI')('leeg');
  api.zoek('nakijken met AI')('direct');
  api.zoek('nakijken met AI')('treffers');
  assert.deepEqual(interestEvents(app).sort(),['zoekleeg-toetsing','zoekroute-toetsing','zoekthema-toetsing',
    'zoektreffer-toetsing','zoekvraag-nakijken']);
});

test('catalogue and lesson guide count only the first listed whole word for a completed other search', () => {
  for (const options of [{}, {directory:true, status:null, href:'https://aionderwijsatlas.nl/lesmateriaal/'}]) {
    const app = run(options);
    const api = app.context.AtlasInteresse;
    const finish = api.zoek('Ik zoek BRONVERIFICATIE en burgerschap');
    assert.deepEqual(interestEvents(app), ['zoekthema-overig']);
    for (const invalid of ['constructor', '__proto__', 'leeg&PRIVATE', null]) finish(invalid);
    assert.deepEqual(interestEvents(app), ['zoekthema-overig']);
    finish('leeg');
    finish('treffers');
    api.zoek('bronverificatie')('leeg');
    assert.deepEqual(interestEvents(app).sort(), ['zoekleeg-overig', 'zoekthema-overig', 'zoekwoord-leeg-bronverificatie']);
    api.zoek('burgerschap en bronverificatie')('leeg');
    api.zoek('bronverificatie')('treffers');
    api.zoek('toetsmatrijs')('direct');
    assert.deepEqual(interestEvents(app).sort(), [
      'zoekleeg-overig', 'zoekroute-overig', 'zoekthema-overig', 'zoektreffer-overig',
      'zoekwoord-direct-toetsmatrijs', 'zoekwoord-leeg-bronverificatie', 'zoekwoord-leeg-burgerschap',
      'zoekwoord-treffers-bronverificatie'
    ]);
  }
});

test('an existing search theme takes precedence over any extra word, also when the theme comes last', () => {
  const app = run({href:'https://aionderwijsatlas.nl/#zoeken?q=bronverificatie',hits:true});
  assert.deepEqual(interestEvents(app), []);
  app.context.AtlasInteresse.zoek('toetsmatrijs voor een examen')('leeg');
  assert.deepEqual(interestEvents(app).sort(), ['zoekleeg-toetsing','zoekthema-toetsing','zoekvraag-examen']);
});

test('unknown words, substrings, contact details, numbers, links and long input stay out of the extra counter', () => {
  for (const text of [
    'zqxvw', 'constructor', '__proto__', 'xbronverificatie', 'bronverificatiexyz',
    'bronverificatie PRIVATE@example.org', 'tintara@example.org', '0612345678 burgerschap',
    'toetsmatrijs 2027', 'bronverificatie https://example.org', 'www.example.org burgerschap',
    'https://example.org/tintara', 'bronverificatie ' + 'x'.repeat(497),
    'burgerschap.nl', 'bronverificatie@example.net', 'bijlage/toetsmatrijs', 'bronverificatie+tag',
    'bronverificatie\u200btest', 'bronverificatie\nPRIVATE', 'toetsmatrijs&secret=PRIVATE'
  ]) {
    const app = run();
    app.context.AtlasInteresse.zoek(text)('leeg');
    assert.deepEqual(interestEvents(app), ['zoekthema-overig','zoekleeg-overig'], text);
  }
});

test('free text cannot enter a search event through the label, path, additional parameters or request body', () => {
  const measure = (raw) => {
    const app = run({href:'https://aionderwijsatlas.nl/?secret=PRIVATE#zoeken?q=PRIVATE'});
    const before = app.requests.length;
    app.context.AtlasInteresse.zoek(raw)('treffers');
    return app.requests.slice(before).map(({url,options}) => {
      const request = new URL(url);
      assert.equal(request.origin + request.pathname,'https://atlas-test.goatcounter.com/count');
      assert.equal(request.hash,'');
      const params = request.searchParams;
      assert.deepEqual([...params.keys()].sort(),['e','p','r','rnd','t']);
      assert.equal(params.get('e'),'1');
      assert.equal(params.get('r'),'');
      assert.ok(Number.isFinite(Number(params.get('rnd'))));
      assert.equal(options.credentials,'omit');
      assert.equal(options.referrerPolicy,'no-referrer');
      assert.equal(options.method,'GET');
      assert.equal(options.body,undefined);
      assert.doesNotMatch(decodeURIComponent(url)+JSON.stringify(options), /PRIVATE|example\.org|0612345678/i);
      return [params.get('p'),params.get('t')];
    });
  };
  const unknown = measure('zqxvw');
  assert.deepEqual(unknown.map(row=>row[0]),['zoekthema-overig','zoektreffer-overig']);
  const secret = 'PRIVATE@example.org 0612345678 <img> ?p=PRIVATE&r=PRIVATE#PRIVATE';
  assert.deepEqual(measure(secret),unknown);
  assert.deepEqual(measure('nakijken met AI '+secret),measure('nakijken met AI'));
  const extra = measure('onderzoeksfinanciering');
  assert.ok(extra.some(([path]) => path === 'zoekwoord-treffers-onderzoeksfinanciering'));
  assert.deepEqual(measure('PRIVATE onderzoeksfinanciering zqxvw'),extra);
  assert.deepEqual(measure('onderzoeksfinanciering '+secret),unknown);
});

test('search analytics respect both initial exclusions and changes while an outcome is pending', () => {
  for (const options of [
    {href:'https://aionderwijsatlas.nl/?atlas-no-count=1'}, {navigator:{doNotTrack:'1'}},
    {navigator:{globalPrivacyControl:true}}, {navigator:{webdriver:true}}, {visibilityState:'hidden'},
    {embedded:true}, {prerendering:true}, {status:'failed'}, {fetchSupported:false},
    {href:'https://aionderwijsatlas.nl/lesmateriaal/?atlas-no-count=1',directory:true},
    {href:'https://aionderwijsatlas.nl/thema/ai-en-toetsing/',assessmentGuide:{querySelectorAll:()=>[]}},
    {href:'https://aionderwijsatlas.nl/aanbod/test/',material:{dataset:{atlasPublicMaterial:'test'},querySelectorAll:()=>[]}}
  ]) assert.equal(run(options).context.AtlasInteresse, undefined);
  for (const optOut of [
    ctx => { ctx.navigator.globalPrivacyControl = true; }, ctx => { ctx.navigator.doNotTrack = '1'; },
    ctx => { ctx.location.search = '?atlas-no-count=1'; }, ctx => { ctx.document.visibilityState = 'hidden'; }
  ]) {
    const app = run();
    const api = app.context.AtlasInteresse;
    const done = api.zoek('nakijken met AI');
    const other = api.zoek('bronverificatie');
    const before = app.requests.length;
    optOut(app.context);
    done('treffers');
    other('leeg');
    api.keuze('sector','MBO');
    api.zoek('zqxvw')?.('leeg');
    api.zoek('burgerschap')?.('direct');
    assert.equal(app.requests.length, before);
  }
});
