// Public agenda labels use Dutch local time. A date alone never confirms a closing hour.
(() => {
  'use strict';
  const date = new Intl.DateTimeFormat('sv-SE', {timeZone:'Europe/Amsterdam'});
  const clock = new Intl.DateTimeFormat('nl-NL', {timeZone:'Europe/Amsterdam', hourCycle:'h23', hour:'2-digit', minute:'2-digit'});

  function meeting(info, now) {
    // Match a single explicit range. Ignore approximate times, other time zones,
    // a separate closing time for registration, and intervals across midnight.
    const ranges = String(info).matchAll(/\b([01]?\d|2[0-3])[.:]([0-5]\d)\s*(?:[–—-]|tot)\s*([01]?\d|2[0-3])[.:]([0-5]\d)\s*uur\b/gi);
    const [range, extra] = ranges;
    if (!range || extra || /\bca\.|\b(?:circa|ongeveer|UTC|GMT|EST|EDT|PDT|PST|Britse tijd|UK time|lokale tijd|aanmelddeadline|inschrijfperiode)\b/i.test(info)) return 'unknown';
    if (/(?:inschrijv\w*|aanmeld\w*|registratie)\s*(?:is open |kan )?(?:van(?:af)?\s*)?$/i.test(info.slice(0,range.index))) return 'unknown';
    const start = Number(range[1]) * 60 + Number(range[2]);
    const end = Number(range[3]) * 60 + Number(range[4]);
    if (end <= start) return 'unknown';
    const [h,m] = clock.format(now).split(':').map(Number);
    const minute = h * 60 + m;
    return minute >= end ? 'ended' : minute >= start ? 'ongoing' : 'later';
  }

  function lastSession(record) {
    const details = record.trainingDetails;
    if (details?.sessions?.length) {
      const matches = details.sessions.filter(session => session.date === record.endDate);
      return matches.length === 1 ? matches[0].label : '';
    }
    return record.startDate === record.endDate ? details?.participation || record.availabilityText || '' : '';
  }

  function watch(update) {
    let timer;
    function tick() {
      window.clearTimeout(timer);
      if (document.hidden) return;
      const now = Date.now();
      update(now);
      timer = window.setTimeout(tick, 60000 - now % 60000);
    }
    document.addEventListener('visibilitychange', tick);
    window.addEventListener('pageshow', tick);
    tick();
  }
  window.AtlasTime = {meeting, lastSession, watch};
  if (window.ATLAS_RECORDS) return;

  // Enhance the dated entries on permanent pages without loading the catalogue.
  const entries = [...document.querySelectorAll('[data-atlas-end]')].map(node => ({node, initial:node.textContent}));
  if (entries.length) watch(now => {
    const today = date.format(now);
    for (const {node, initial} of entries) {
      const {atlasEnd:end, session} = node.dataset;
      const timed = end.includes('T');
      const past = timed ? now >= Date.parse(end) : end < today;
      let text = initial;
      if (session !== undefined) {
        const state = end === today ? meeting(session, now) : '';
        if (past || state === 'ended') text = 'Afgelopen';
        else if (state === 'ongoing') text = 'Nu bezig';
        else if (state === 'unknown') text = 'Vandaag · eindtijd niet bevestigd';
      } else if (past) text = 'Aanvraag gesloten';
      else if (end === today) text = 'Vandaag · sluitingstijd niet bevestigd';
      if (node.textContent !== text) node.textContent = text;
    }
  });
})();
