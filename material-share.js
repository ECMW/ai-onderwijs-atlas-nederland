// The two canonical links also remain selectable when clipboard access is unavailable.
(() => {
  const panel = document.querySelector('.material-share');
  if (!panel) return;
  const guide = document.querySelector('[data-lesson-directory-link]');
  // Keep the return route on this history entry when reloading or copying the material address.
  if (location.hash.startsWith('#selectie?')) {
    history.replaceState({...history.state, lessonSelection:location.hash}, '', location.pathname + location.search);
  }
  const selectionHash = history.state?.lessonSelection;
  if (guide && selectionHash?.startsWith('#selectie?')) {
    const selection = new URLSearchParams(selectionHash.slice('#selectie?'.length));
    const materialId = guide.closest('main').dataset.atlasPublicMaterial;
    selection.set('kaart', materialId);
    guide.hash = 'selectie?' + selection;
    guide.textContent = 'Terug naar uw lesselectie';
    // The interactive lesson and pupil sheet already use this tab-local return address.
    for (const link of document.querySelectorAll('a[href^="../../#leerlingblad?"], a[href="../../#item/' + materialId + '"]')) {
      link.addEventListener('click', () => {
        try { sessionStorage.setItem('atlas.lastSearch', 'lesmateriaal/' + guide.hash); }
        catch { /* The guide link also works with browser storage disabled. */ }
      });
    }
  }
  if (location.hash === '#delen') panel.open = true;
  for (const button of panel.querySelectorAll('button')) {
    const field = button.parentElement.querySelector('input');
    const status = panel.querySelector('[role="status"]');
    button.hidden = false;
    button.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(field.value);
        status.textContent = field.labels[0].textContent + ' gekopieerd.';
      } catch {
        field.focus();
        field.select();
        status.textContent = 'De link is geselecteerd. Kies Kopiëren.';
      }
    });
  }
})();
