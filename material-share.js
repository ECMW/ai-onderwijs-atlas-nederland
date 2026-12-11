// The two canonical links also remain selectable when clipboard access is unavailable.
(() => {
  const panel = document.querySelector('.material-share');
  if (!panel) return;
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
