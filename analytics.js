// Optional first-party integration with the owner's GoatCounter account.
(() => {
  'use strict';
  const site = document.querySelector('meta[name="atlas-goatcounter-site"]')?.content || '';
  const atlasPath = '/ai-onderwijs-atlas-nederland/';
  if (!/^[a-z0-9](?:[a-z0-9-]{0,60}[a-z0-9])?$/.test(site)) return;
  const root = location.origin === 'https://aionderwijsatlas.nl' ? '/' :
    location.origin === 'https://ecmw.github.io' ? atlasPath : null;
  const directory = root && location.pathname.startsWith(root) &&
    /^lesmateriaal\/(?:(?:po|vo|mbo|hbo|wo)\/)?(?:index\.html)?$/.test(location.pathname.slice(root.length));
  const material = document.querySelector('main[data-atlas-public-material]');
  const materialId = material?.dataset.atlasPublicMaterial;
  const materialPath = root + 'aanbod/' + materialId + '/';
  const materialPage = root && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(materialId || '') &&
    [materialPath, materialPath + 'index.html'].includes(location.pathname);
  const guidePath = root + 'thema/ai-en-toetsing/';
  const assessmentGuide = root && [guidePath, guidePath + 'index.html'].includes(location.pathname) &&
    document.querySelector('main [data-assessment-guide]');
  if (!root || (!assessmentGuide && !materialPage && !directory && ![root, root + 'index.html'].includes(location.pathname))) return;

  const via = new URLSearchParams(location.search).getAll('via');
  const updateLink = location.origin === 'https://aionderwijsatlas.nl' && location.pathname === '/' &&
    !location.hash && via.length === 1 && via[0] === 'linkedin-update';
  // Fixed categories; the material ranking separately uses verified public catalogue entries.
  const events = {
    'entry-search': ['herkomst-zoekmachine', 'Herkomst · zoekmachine'],
    'entry-social': ['herkomst-sociaal', 'Herkomst · sociaal netwerk'],
    'entry-other': ['herkomst-overig', 'Herkomst · overige externe website'],
    'entry-unknown': ['herkomst-onbekend', 'Herkomst · onbekend'],
    'load-0-2s': ['laadtijd-tot-2s', 'Laadtijd · tot en met 2 seconden'],
    'load-2-5s': ['laadtijd-2-tot-5s', 'Laadtijd · meer dan 2 tot en met 5 seconden'],
    'load-over-5s': ['laadtijd-boven-5s', 'Laadtijd · meer dan 5 seconden'],
    'search-selection': ['route-zoekselectie', 'Route · zoekselectie uitgevoerd'],
    'search-hits': ['route-zoekselectie-met-resultaat', 'Route · zoekselectie met resultaten'],
    'guide-view': ['route-lesgids-bekeken', 'Route · lesgids bekeken'],
    'guide-source': ['route-lesgids-bron-gekozen', 'Route · bron uit de lesgids gekozen'],
    'detail-view': ['route-materiaaldetail-bekeken', 'Route · beschikbaar materiaaldetail bekeken'],
    'detail-source': ['route-materiaaldetail-bron-gekozen', 'Route · eigen bron van materiaaldetail gekozen'],
    'detail-back': ['route-materiaaldetail-terug-zonder-bron', 'Route · terug vanuit materiaaldetail zonder bronkeuze'],
    'lesson-open': ['gebruik-lesmateriaal-open', 'Gebruik · lesmateriaalbron geopend'],
    'funding-open': ['gebruik-subsidie-open', 'Gebruik · subsidie- of callbron geopend'],
    'paper-doi-open': ['gebruik-paper-open', 'Gebruik · DOI van een paper geopend'],
    'ris-download': ['gebruik-literatuurlijst', 'Gebruik · download literatuurlijst gestart'],
    'search-empty': ['gebruik-zoeken-zonder-resultaat', 'Gebruik · zoeken zonder resultaat']
  };
  const ready = () => assessmentGuide || materialPage || (directory ? Boolean(document.querySelector('main[data-atlas-lesson-directory]')) :
    window.ATLAS_STARTUP?.status === 'ready');
  const allowed = () => ready() && document.visibilityState === 'visible' && !document.prerendering &&
    window.self === window.top && typeof window.fetch === 'function' && !navigator.webdriver &&
    navigator.doNotTrack !== '1' && window.doNotTrack !== '1' && navigator.globalPrivacyControl !== true &&
    !new URLSearchParams(location.search).has('atlas-no-count');

  function send(fixedParams) {
    // URL, search/filter input, referrer and visitor identifiers never enter the payload.
    const endpoint = new URL(`https://${site}.goatcounter.com/count`);
    endpoint.search = new URLSearchParams({...fixedParams, r:'', rnd:String(Math.random())});
    try {
      window.fetch(endpoint.href, {method:'GET', mode:'no-cors', credentials:'omit',
        referrerPolicy:'no-referrer', cache:'no-store', keepalive:true}).catch(() => {});
    } catch (_) { /* Statistics must not interrupt an Atlas action. */ }
  }
  function entryChannel() {
    if (!document.referrer) return 'entry-unknown';
    try {
      const ref = new URL(document.referrer);
      if (!['http:', 'https:'].includes(ref.protocol)) return 'entry-unknown';
      if (['aionderwijsatlas.nl', 'www.aionderwijsatlas.nl', 'ecmw.github.io'].includes(ref.hostname)) return null;
      if (/(^|\.)(google\.(nl|be|de|fr|com|co\.uk)|bing\.com|duckduckgo\.com|search\.yahoo\.com|ecosia\.org|startpage\.com)$/.test(ref.hostname)) return 'entry-search';
      if (/(^|\.)(linkedin\.com|lnkd\.in|facebook\.com|instagram\.com|x\.com|t\.co|twitter\.com|bsky\.app|threads\.net|reddit\.com)$/.test(ref.hostname)) return 'entry-social';
      return 'entry-other';
    } catch { return 'entry-unknown'; }
  }
  function materialChannel() {
    if (via.length) return via.length === 1 && ['linkedin', 'whatsapp'].includes(via[0]) ? via[0] : null;
    try {
      const ref = new URL(document.referrer);
      if (!['https:', 'http:'].includes(ref.protocol)) return null;
      if (/(^|\.)(linkedin\.com|lnkd\.in)$/.test(ref.hostname)) return 'linkedin';
      if (/(^|\.)(whatsapp\.com|wa\.me)$/.test(ref.hostname)) return 'whatsapp';
    } catch { /* A shared link may arrive without a referrer. */ }
    return null;
  }
  function countMaterial(freshNavigation) {
    const channel = freshNavigation ? materialChannel() : null;
    const title = material.dataset.atlasMaterialTitle;
    const event = (prefix, label) => send({p:prefix + materialId, t:label, e:'1'});
    if (freshNavigation) {
      event('materiaalbezoek-', 'Materiaalpagina geopend');
      if (channel) event('deel-' + channel + '-open-', 'Gedeeld materiaal geopend');
    }
    let activeChannel = channel;
    window.addEventListener('pagehide', () => { activeChannel = null; }, {once:true});
    onFirstSource(material.querySelectorAll('a[data-material-source]'), () => {
      if (activeChannel) event('deel-' + activeChannel + '-bron-', 'Bron bij de maker geopend');
      send({p:'gebruik-lesmateriaal-open', t:'Gebruik · lesmateriaalbron geopend', e:'1'});
      if (validMaterialTitle(title)) event('materiaal-', title);
    });
  }
  function onFirstSource(links, onChoose) {
    const sources = new Map(Array.from(links, link => [link, link.href]));
    let sourceCounted = false;
    function chooseSource(action) {
      if (sourceCounted || !action.isTrusted || action.defaultPrevented || !allowed() ||
          (action.type === 'auxclick' ? action.button !== 1 : action.button !== 0)) return;
      const link = action.target.closest?.('a');
      if (!link || !sources.has(link) || sources.get(link) !== link.href) return;
      sourceCounted = true;
      onChoose(link);
    }
    window.addEventListener('click', chooseSource);
    window.addEventListener('auxclick', chooseSource);
  }
  function validMaterialTitle(title) {
    return typeof title === 'string' && title.trim().length >= 2 && title.length <= 160 &&
      !/[\x00-\x1f\x7f-\x9f\u2028\u2029]|https?:\/\/|www\./i.test(title);
  }

  // Only public, preselected terms can become event names. No matched text,
  // query fragments, profile values or combined audiences leave the browser.
  function searchCounters(sendOnce) {
    // Order is intentional: a specific task takes precedence over a format.
    // Report one topic and at most one recognised term, even in a long question.
    const topics = [
      ['toetsing', 'Toetsing en examinering', [
        ['nakijken', 'nakijken|nakijkt|nagekeken'], ['beoordelen', 'beoordelen|beoordeling|beoordelingscriteria|rubric|rubrics'],
        ['toetsontwerp', 'toetsontwerp|toetsherontwerp|toets ontwerpen|toets herontwerpen'],
        ['fraude', 'fraude|toetsfraude|examenfraude'], ['plagiaat', 'plagiaat|plagiaatcontrole'], ['examen', 'examen|examens|examinering|examencommissie|examencommissies|tentamen|tentamens'],
        ['toetsen', 'toets|toetsen|toetsing|toetsvorm|toetsvormen|toetsbeleid|toetsafspraken|ai waaier']]],
      ['bronnen', 'Bronnen en informatievaardigheden', [
        ['deepfake', 'deepfake|deepfakes'], ['nepbeelden', 'nepbeeld|nepbeelden|nepfoto|nepfotos|nepvideo'], ['desinformatie', 'nepnieuws|desinformatie|misinformatie'],
        ['broncontrole', 'bronnen controleren|broncontrole|factcheck|factchecken'], ['bronnen', 'bronnen|bronvermelding'],
        ['hallucinaties', 'hallucinaties|hallucineren'], ['ai-detectie', 'ai detectie|ai detector|ai detectoren'],
        ['mediawijsheid', 'mediawijsheid|informatievaardigheden']]],
      ['wetgeving', 'AI Act en wetgeving', [['ai-act', 'ai act|ai verordening|ai wet'], ['auteursrecht', 'auteursrecht|copyright'], ['wetgeving', 'wetgeving|data act|regelgeving']]],
      ['privacy', 'Privacy en gegevensbescherming', [['dpia', 'dpia|gegevensbeschermingseffectbeoordeling'], ['avg', 'avg|gdpr'], ['privacy', 'privacy|gegevensbescherming|persoonsgegevens']]],
      ['beleid', 'Beleid en governance', [
        ['teamafspraken', 'schoolafspraken|teamafspraken|afspraken|spelregels|gedragscode'],
        ['governance', 'governance|regie|regievermogen|bestuurbaarheid|toezicht'],
        ['beleid', 'beleid|voorbeeldbeleid|beleidskader|beleidsplan|schoolplan|richtlijn|richtlijnen']]],
      ['geletterdheid', 'AI-geletterdheid', [['digitale-geletterdheid', 'digitale geletterdheid'], ['ai-geletterdheid', 'ai geletterdheid|aigeletterdheid|ai literacy|ai vaardigheden|ai competenties']]],
      ['financiering', 'Subsidies en financiering', [['beurs', 'beurs|beurzen|promotiebeurs|lerarenbeurs|fellowship'], ['subsidie', 'subsidie|subsidies|financiering|call|calls|bekostiging|subsidieaanvraag']]],
      ['professionalisering', 'Professionalisering', [
        ['teamtraining', 'teamscholing|teamtraining|teamtrainingen|studiedag|studiedagen|teamsessie|teamworkshop|workshopkit|trainerskit|team scholen'],
        ['workshop', 'workshop|workshops|masterclass|webinar'], ['training', 'training|trainingen|trainer|trainers|cursus|cursussen|scholing|professionalisering|zelfstudie']]],
      ['onderzoek', 'Onderzoek en schrijven', [['schrijven', 'wetenschappelijk schrijven|schrijfvaardigheid|schrijven|scriptie|scripties'], ['promoveren', 'promoveren|promotieonderzoek'], ['onderzoek', 'onderzoek|onderzoeksopzet|onderzoeken|onderzoeksmethoden|paper|papers|literatuuronderzoek']]],
      ['waarden', 'Publieke waarden en ethiek', [['ethiek', 'ethiek|ethisch|ethische|bias|discriminatie|publieke waarden|autonomie|verantwoorde ai']]],
      ['infrastructuur', 'Data en infrastructuur', [['veiligheid', 'veilige ai|veiligheid|beveiliging|veilige omgeving|ai werkplek'], ['infrastructuur', 'infrastructuur|soevereiniteit|interoperabiliteit|standaarden|open source']]],
      ['onderwijs', 'Lesgeven en leren met AI', [
        ['lesontwerp', 'lesontwerp|lesvoorbereiding|les voorbereiden|les ontwerpen|lesplan|lesplanning'],
        ['feedback', 'feedback|peerfeedback|feedback geven'], ['zonder-computer', 'unplugged|zonder computer|zonder computers'], ['zonder-account', 'zonder account|accountvrij'],
        ['werkblad', 'werkblad|werkbladen|leerlingblad|knipblad'], ['lesmateriaal', 'lesmateriaal|lesmaterialen|lespakket|lespakketten|lesidee|werkvorm|werkvormen|les|lessen|lesgeven|oefening|opdracht|didactiek'],
        ['curriculum', 'curriculum|leerplan|leerdoelen|leerdoel|leerlijn|kerndoelen']]],
      ['hulpmiddelen', 'AI-hulpmiddelen', [['prompten', 'prompt|prompts|prompting|prompten'], ['chatgpt', 'chatgpt|chat gpt'], ['copilot', 'copilot'], ['gemini', 'gemini'], ['tools', 'software|hulpmiddel|hulpmiddelen|tool|tools|chatbot|chatbots']]],
      ['praktijk', 'Praktijkvoorbeelden en invoering', [['voorbeeld', 'praktijkvoorbeeld|praktijkvoorbeelden|casus|voorbeelden|pilot'], ['implementatie', 'implementatie|adoptie|opschaling|invoering']]],
      ['boeken', 'Boeken', [['boek', 'boek|boeken|handboek|leesboek']]],
      ['basis', 'AI algemeen', [['generatieve-ai', 'generatieve ai|genai|taalmodel|taalmodellen|llm'], ['machine-learning', 'machine learning'], ['ai', 'ai|kunstmatige intelligentie|artificial intelligence']]]
    ];
    // Independent of the live catalogue. Keep these reviewed public terms literal:
    // no names of people, free input, automatic imports or hashes of unknown words.
    const otherWords = new Map(`
      toetsmatrijs toetsmatrijzen toetsprogramma toetsvaliditeit toetsplan toetsscan toetsvragen
      toetsvraag toetskwaliteit toetsontwikkeling toetsopdracht toetsconstructie
      toetsvisie toetskader toetsanalyse toetstaken praktijkexamen examenreglement examenvragen
      beoordelingsrubric beoordelingsformulier procesbeoordeling formatief summatief portfolio
      portfolioassessment assessment assessments proctoring integriteit bewijsvoering
      mondeling herkansing leeruitkomst leeruitkomsten eindtermen beoordelingsmodel
      burgerschap burgerschapsles inhoudslijnen leerlijnen geletterdheid basisvaardigheden
      algoritme algoritmen algoritmes programmeren coderen beeldherkenning beeldverificatie
      beeldgenerator broncheck bronbeoordeling bronverificatie brononderzoek bronnenonderzoek
      mediageletterdheid datageletterdheid nieuwsbegrip
      nepstem nepstemmen nepfilmpje nepfilmpjes nepnieuwsrapport beeldmanipulatie
      vooroordeel vooroordelen vooringenomenheid cyberveiligheid
      informatievaardigheid datavaardigheden robotica tintara
      onderzoeksfinanciering onderzoekssubsidie onderzoekssubsidies subsidieronde subsidierondes
      financieringsprogramma cofinanciering fellowships indieningsronde onderzoeksgeld
      consortium consortia lectoraat lectoraten onderwijsonderzoek praktijkonderzoek
      onderzoeksplan onderzoeksproject onderzoekspartner onderzoeksvoorstel onderzoeksaanvraag
      onderwijsinnovatie innovatieprogramma onderzoeksbeurs promotiebeurzen beursaanvraag
      subsidieaanvragen subsidieoproep subsidievoorwaarden regeling regelingen
      beslisboom beslisbomen handreiking handreikingen stappenplan checklist docentenhandleiding
      gesprekskaart gesprekskaarten gespreksstarter dialoogkaart lesstart lessenreeks lessenserie
      lesbrief lesbrieven lesplannen lesopzet lesdoelen lesactiviteiten lesvoorbeelden
      werkvormenboek werkboek studieboek handleiding kaartspel rollenspel bordspel
      spelvorm spelletjes quiz quizvragen escaperoom simulatie instructie differentiatie
      taalvaardigheid taalonderwijs taalontwikkeling schrijfles
      leesvaardigheid leesbegrip leesonderwijs schrijfopdracht schrijfproces schrijfonderwijs
      rekenen rekenles wiskunde rekenvaardigheid geschiedenis geschiedenisles aardrijkskunde
      natuurkunde scheikunde biologie economie filosofie maatschappijleer informatica
      techniekonderwijs kunstonderwijs vreemdetalenonderwijs vakdidactiek pedagogiek
      zelfregulatie metacognitie motivatie kansengelijkheid inclusie toegankelijkheid
      duurzaamheid energieverbruik stroomverbruik elektriciteitsverbruik
      waterverbruik transcriberen transcriptie transcripties ondertiteling
      samenvatten samenvatting vertalen voorlezen spraakherkenning tekstgenerator
      bronverwijzing literatuurlijst referentie referenties citeren literatuurstudie
      dataanalyse datavisualisatie dataveiligheid dataminimalisatie risicoanalyse
      gedragscodes schoolbeleid beleidsadvies inkoop
      inkoopvoorwaarden contracten verwerkersovereenkomst algoritmeregister
      professionaliseringstraject nascholing scholingsaanbod intervisie
      basistraining leerplatform leeromgeving leermiddelen leermateriaal
      onderwijsontwerp kennisbank toolbox toolkit promptbibliotheek promptkaarten
      notebooklm perplexity edugenai taaltechnologie
    `.trim().split(/\s+/).map(word => [word, word]));
    function otherWord(text) {
      // Only a short plain-language question. Skip numbers, links, addresses,
      // punctuation inside words and long input instead of splitting it into clues.
      if (text.length > 512 || !/^[\p{L} ]+[?!]?$/u.test(text)) return;
      for (const token of text.toLowerCase().replace(/[?!]$/, '').split(' ')) {
        const fixed = otherWords.get(token);
        if (fixed) return fixed;
      }
    }
    const choices = new Map([
      ['sector', ['PO', 'VO', 'MBO', 'HBO', 'WO', 'Onderzoek', 'Overheid']],
      ['doelgroep', ['Docenten', 'Bestuurders', 'Onderzoekers', 'Beleidsmakers', 'Onderwijsontwikkelaars', 'Studenten',
        'Schoolleiders', 'IT-professionals', 'Leerlingen', 'Onderwijsadviseurs', 'Onderwijsinstellingen', 'Onderwijsprofessionals',
        'Examencommissies', 'Privacyprofessionals', 'Informatiemanagers', 'Lerarenopleiders', 'Leraren', 'Promovendi',
        'Juristen', 'Consortia', 'Toetsmakers', 'Ondersteunend personeel', 'Hogescholen', 'Bedrijven', 'Medewerkers',
        'Beleidsadviseurs', 'Toetsdeskundigen', 'ICT-professionals', 'Curriculumontwikkelaars', 'Universiteiten', 'klas', 'team']],
      ['thema', ['AI-geletterdheid', 'Lesgeven en leren met AI', 'Toetsing en examinering', 'Privacy en AVG',
        'AI Act en wetgeving', 'Beleid en governance', 'Veilige AI-omgeving', 'Implementatie en adoptie',
        'Professionalisering', 'Curriculumontwikkeling', 'Onderzoek', 'Data en infrastructuur',
        'Standaarden en interoperabiliteit', 'Subsidies en financiering', 'Praktijkvoorbeelden', 'Publieke waarden en ethiek']],
      ['type', ['software', 'materials', 'knowledge', 'unclassified', 'Training', 'Boek', 'Organisatie', 'Praktijkvoorbeeld',
        'Subsidie', 'Subsidie of call', 'Subsidie of call,Subsidie', 'Pilot', 'Wetgeving', 'Programma', 'Community', 'Standaard', 'Raamwerk', 'Beleidsdocument']],
      ['scholing', ['Met begeleider', 'Zelf een teamsessie geven', 'Zelfstudie', 'Met begeleider,Zelf een teamsessie geven']]
    ]);
    // A term in a question ("voor mbo") is different from selecting a filter.
    // Skip ambiguous matches; never concatenate the dimensions into one code.
    const levels = [
      ['po', 'po|basisschool|basisonderwijs|primair onderwijs'],
      ['vo', 'vo|voortgezet onderwijs|havo|vwo|vmbo|brugklas'],
      ['mbo', 'mbo|middelbaar beroepsonderwijs'], ['hbo', 'hbo|hoger beroepsonderwijs'],
      ['wo', 'wo|wetenschappelijk onderwijs']
    ];
    const audiences = [
      ['docenten', 'docent|docenten|leraar|leraren|leerkracht|leerkrachten'],
      ['leerlingen', 'leerling|leerlingen'], ['studenten', 'student|studenten'],
      ['examencommissies', 'examencommissie|examencommissies'], ['toetsmakers', 'toetsmaker|toetsmakers'],
      ['onderzoekers', 'onderzoeker|onderzoekers|promovendi'], ['schoolleiders', 'schoolleider|schoolleiders|schoolleiding'],
      ['bestuurders', 'bestuurder|bestuurders|schoolbestuur'], ['beleidsmakers', 'beleidsmaker|beleidsmakers|beleidsadviseur'],
      ['onderwijsontwikkelaars', 'onderwijsontwikkelaar|onderwijsontwikkelaars']
    ];
    function mentions(words, aliases) {
      return aliases.split('|').some(term => words.includes(' ' + term + ' '));
    }
    function countMention(words, list, prefix, title) {
      const matches = list.filter(([, aliases]) => mentions(words, aliases));
      if (matches.length === 1) sendOnce(prefix + matches[0][0], title + matches[0][0]);
    }
    function keuze(group, value) {
      if (!allowed()) return;
      const label = choices.get(group)?.find(item => item === value);
      if (!label) return;
      // Separate manually chosen themes from themes inferred from a search.
      const prefix = group === 'thema' ? 'filterthema' : group;
      sendOnce('zoek' + prefix + '-' + label.toLowerCase().replace(/[^a-z0-9]+/g, '-'), 'Keuze · ' + group + ' · ' + label);
    }
    // The callback can outlive a render while the paper catalogue loads.
    // Keep only the predefined category in its closure.
    function resultFor(code, label, word) {
      let done = false;
      return result => {
        if (done || !allowed()) return;
        if (result === 'treffers') sendOnce('zoektreffer-' + code, 'Met resultaat · ' + label);
        else if (result === 'leeg') sendOnce('zoekleeg-' + code, 'Zonder resultaat · ' + label);
        else if (result === 'direct') sendOnce('zoekroute-' + code, 'Rechtstreekse route · ' + label);
        else return;
        done = true;
        if (word) sendOnce('zoekwoord-' + result + '-' + word, 'Overig · ' + result + ' · ' + word);
      };
    }
    function zoek(text) {
      if (!allowed() || typeof text !== 'string' || !text.trim()) return;
      const words = ' ' + text.slice(0, 512).toLowerCase().split(/\s+/)
        .filter(token => !/@|:\/\/|www\./.test(token)).join(' ').normalize('NFD')
        .replace(/\p{M}/gu, '').replace(/[^\p{L}\p{N}]+/gu, ' ') + ' ';
      countMention(words, levels, 'zoektekstsector-', 'Genoemd onderwijsniveau · ');
      countMention(words, audiences, 'zoektekstdoelgroep-', 'Genoemde doelgroep · ');
      for (const [code, label, terms] of topics) {
        const match = terms.find(([, aliases]) => mentions(words, aliases));
        if (!match) continue;
        sendOnce('zoekthema-' + code, 'Zoekthema · ' + label);
        sendOnce('zoekvraag-' + match[0], 'Zoekbegrip · ' + match[0]);
        return resultFor(code, label);
      }
      sendOnce('zoekthema-overig', 'Zoekthema · niet herkend');
      return resultFor('overig', 'niet herkend', otherWord(text));
    }
    return Object.freeze({keuze, zoek});
  }
  function count() {
    if (!ready()) return;
    const notice = document.createElement('p');
    notice.textContent = 'Deze Atlas telt bezoeken met GoatCounter, zonder cookies. ' +
      (materialPage ? 'Bij materiaalpagina’s tellen de openbare materiaalcode en, als die herkenbaar is, LinkedIn of WhatsApp mee. Ook tellen we of vanuit zo’n deellink een bron bij de maker wordt geopend. ' : '') +
      (assessmentGuide ? 'Bij de keuzegids AI en toetsing tellen we openingen, de eerste gekozen Atlas-kaart en de eerste klik naar een maker. Bij de herkenbare LinkedIn-link tellen we ook openingen en of een kaart of maker wordt gekozen. ' : '') +
      (updateLink ? 'Bij de gedeelde LinkedIn-updatelink tellen we ook een opening en hoogstens één bronkeuze, bezoek aan de lesgids of gestarte bibliografiedownload binnen dit document. ' : '') +
      (materialPage ? 'Ook de globale herkomst en de titel van het gekozen materiaal tellen mee. ' : '') +
      (!materialPage && !assessmentGuide ? 'We tellen de globale herkomst, laadtijd, het gebruik van de lesgids en keuzes van kaarten en bronnen. Bij lesmateriaal kan de openbare materiaalcode en titel meetellen. ' +
        'Bij een bevestigde zoekvraag herkent uw browser vaste begrippen, zoals toetsing. We tellen per thema of er resultaten waren. ' +
        'Bij een onbekend thema kan één woord uit een vaste onderwijswoordenlijst meetellen met de uitkomst, bijvoorbeeld ‘toetsmatrijs’ zonder treffers. ' +
        'We tellen genoemde en gekozen doelgroepen en onderwijssectoren apart. ' +
        (directory ? '' : 'Ook het soort aanbod, de scholingsvorm, terugklikken en gestarte bibliografiedownloads tellen mee. ') : '') +
      'We versturen geen vrije tekst, opgeslagen profiel, volledige filterkeuze, bronadressen of verwijzende websites. ' +
      'GoatCounter gebruikt het IP-adres en browserkenmerken tijdelijk om herhaalde bezoeken te herkennen. We zien ook totalen per browser en besturingssysteem.';
    const link = document.createElement('a');
    link.href = 'https://www.goatcounter.com/help/privacy';
    link.textContent = ' Privacy bij GoatCounter';
    link.rel = 'noopener noreferrer';
    notice.append(link);
    const notes = document.querySelector('[data-footer-notes]') || document.querySelector('body > footer');
    notes?.append(notice);
    if (!allowed()) return;
    send({p:atlasPath, t:'AI & Onderwijs Atlas Nederland'});
    const navigation = window.performance?.getEntriesByType?.('navigation')?.[0];
    const freshNavigation = navigation?.type === 'navigate' && !navigation.activationStart;
    if (assessmentGuide) {
      if (freshNavigation) {
        send({p:'gids-toetsing-open', t:'Keuzegids AI en toetsing geopend', e:'1'});
        const linkedin = via.length === 1 && via[0] === 'linkedin';
        let linkedinChoice = false;
        if (linkedin) send({p:'gids-toetsing-linkedin-open', t:'Keuzegids via LinkedIn-link geopend', e:'1'});
        function countChoice(path, title) {
          send({p:path, t:title, e:'1'});
          if (linkedin && !linkedinChoice) {
            linkedinChoice = true;
            send({p:'gids-toetsing-linkedin-keuze', t:'Kaart of maker gekozen via LinkedIn-link', e:'1'});
          }
        }
        onFirstSource(assessmentGuide.querySelectorAll('a[data-assessment-source]'), () =>
          countChoice('gids-toetsing-bron', 'Bron uit keuzegids AI en toetsing gekozen'));
        const cards = new Map(Array.from(assessmentGuide.querySelectorAll('a[data-assessment-card]'),
          link => [link, link.dataset.assessmentCard]).filter(([, key]) => ['waaier', 'toolkit', 'visie'].includes(key)));
        onFirstSource(cards.keys(), link =>
          countChoice('gids-toetsing-kaart-' + cards.get(link), 'Eerste Atlas-kaart gekozen uit keuzegids'));
      }
      return;
    }
    if (materialPage) {
      countMaterial(freshNavigation);
      if (freshNavigation) {
        const category = events[entryChannel()];
        if (category) send({p:category[0], t:category[1], e:'1'});
      }
      return;
    }
    let campaign = updateLink && freshNavigation;
    if (campaign) {
      send({p:'linkedin-update-bezoek', t:'LinkedIn-update · link geopend', e:'1'});
      window.addEventListener('pagehide', () => { campaign = false; }, {once:true});
    }

    const sent = new Set();
    function campaignStep() {
      if (!campaign || sent.has('linkedin-update-vervolgstap') || !allowed()) return;
      sent.add('linkedin-update-vervolgstap');
      send({p:'linkedin-update-vervolgstap', t:'LinkedIn-update · vervolgstap gekozen', e:'1'});
    }
    function sendOnce(path, title) {
      if (sent.has(path) || !allowed()) return;
      sent.add(path);
      send({p:path, t:title, e:'1'});
    }
    function once(label) {
      if (Object.hasOwn(events, label)) sendOnce(...events[label]);
    }
    window.AtlasInteresse = searchCounters(sendOnce);
    if (freshNavigation) {
      once(entryChannel());
      const ms = navigation.loadEventStart;
      if (Number.isFinite(ms) && ms > 0) once(ms <= 2000 ? 'load-0-2s' : ms <= 5000 ? 'load-2-5s' : 'load-over-5s');
    }
    function externalAddress(value) {
      try {
        const url = new URL(value);
        if (['http:', 'https:'].includes(url.protocol) && !url.username && !url.password &&
          !['aionderwijsatlas.nl', 'www.aionderwijsatlas.nl', 'ecmw.github.io'].includes(url.hostname)) return url.href;
      } catch { /* Unusable source. */ }
      return '';
    }
    // This page is generated from the verified projection, without loading the full catalogue.
    // Pin its existing links when it opens; later DOM text and click attributes are not a title source.
    const directoryLinks = new WeakMap();
    if (directory) {
      document.querySelectorAll('main[data-atlas-lesson-directory] article a[data-atlas-item-id]').forEach(link => {
        const {atlasItemId:id, atlasItemTitle:title} = link.dataset;
        const detail = link.closest('article').querySelector('.directory-card-link')?.getAttribute('href');
        const canonical = '../aanbod/' + id + '/';
        if (detail?.split('#selectie?', 1)[0] === canonical && title === link.textContent.trim()) {
          directoryLinks.set(link, {id,title,href:link.href});
        }
      });
    }
    function selectedMaterial(link) {
      const href = externalAddress(link.href);
      if (!href) return;
      if (directory) {
        const entry = directoryLinks.get(link);
        return entry?.href === href ? entry : undefined;
      }
      const record = window.ATLAS_RECORDS?.records?.find(item => item.id === link.dataset.atlasItemId);
      if (record?.offerCategory === 'materials' && !Object.hasOwn(record, 'publicationExclusion') &&
          window.ATLAS_STARTUP?.published?.(record) &&
          record.sourceUrls.some(item => item.sourceType === 'official' && externalAddress(item.url) === href)) return record;
    }
    function sourceClick(event) {
      if (!event.isTrusted || event.defaultPrevented || (event.type === 'auxclick' ? event.button !== 1 : event.button !== 0)) return;
      const link = event.target.closest?.('a');
      const kind = link?.dataset.atlasUsage;
      if (['lesson-open', 'funding-open', 'paper-doi-open'].includes(kind)) {
        once(kind);
        if (campaign && externalAddress(link.href)) campaignStep();
      } else if (campaign && link?.href === 'https://aionderwijsatlas.nl/lesmateriaal/') campaignStep();
      if (kind === 'lesson-open' && allowed()) {
        const item = selectedMaterial(link);
        if (item && typeof item.id === 'string' && /^[a-z0-9][a-z0-9-]{1,99}$/.test(item.id) && validMaterialTitle(item.title)) {
          sendOnce('materiaal-' + item.id, item.title);
        }
      }
    }
    window.addEventListener('click', sourceClick);
    window.addEventListener('auxclick', sourceClick);
    window.addEventListener('atlas-ris-downloaded', () => { once('ris-download'); campaignStep(); });
    let activeDetail = null, choseSource = false;
    function observeRoute() {
      if (!allowed()) return;
      if (directory) { once('guide-view'); return; }
      if (document.querySelector('[data-atlas-search-hits]')) {
        once('search-selection');
        once('search-hits');
      } else if (document.querySelector('[data-atlas-empty-search]')) once('search-selection');
      const detail = document.querySelector('[data-atlas-material-detail]');
      if (detail === activeDetail) return;
      activeDetail = null;
      choseSource = false;
      if (detail && [...detail.querySelectorAll('.detail-facts .source-actions a[data-atlas-item-id]')]
        .some(link => selectedMaterial(link)?.id === detail.dataset.atlasMaterialDetail)) {
        activeDetail = detail;
        once('detail-view');
      }
    }
    function routeClick(event) {
      if (!allowed() || !event.isTrusted || event.defaultPrevented ||
          (event.type === 'auxclick' ? event.button !== 1 : event.button !== 0)) return;
      const link = event.target.closest?.('a');
      if (!link) return;
      if (directory) {
        if (selectedMaterial(link)) once('guide-source');
      } else if (activeDetail?.contains(link)) {
        if (link.matches('.detail-nav .back-results')) {
          if (!choseSource && event.type === 'click' && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) once('detail-back');
        } else if (!link.closest('.related-cards') && selectedMaterial(link)?.id === activeDetail.dataset.atlasMaterialDetail) {
          choseSource = true;
          once('detail-source');
        }
      }
    }
    window.addEventListener('atlas-search-results', observeRoute);
    window.addEventListener('atlas-empty-search', observeRoute);
    window.addEventListener('atlas-material-detail', observeRoute);
    window.addEventListener('click', routeClick);
    window.addEventListener('auxclick', routeClick);
    observeRoute();
    const emptySearch = () => {
      if (document.querySelector('[data-atlas-empty-search]')) once('search-empty');
    };
    window.addEventListener('atlas-empty-search', emptySearch);
    emptySearch();
  }
  function start() {
    if ((materialPage || assessmentGuide) && document.visibilityState === 'hidden') {
      // A shared page can finish loading in a background tab.
      const onVisible = () => {
        if (document.visibilityState !== 'visible') return;
        document.removeEventListener('visibilitychange', onVisible);
        count();
      };
      document.addEventListener('visibilitychange', onVisible);
    } else count();
  }
  if (document.readyState === 'complete') start();
  else window.addEventListener('load', start, {once:true});
})();
