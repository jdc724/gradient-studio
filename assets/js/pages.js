'use strict';
// Copy buttons on the gallery pages. They stay hidden unless this script runs.
for (const button of document.querySelectorAll('[data-copy]')) {
  button.hidden = false;
  button.addEventListener('click', async () => {
    const status = document.getElementById('copied');
    status.textContent = '';
    try {
      await navigator.clipboard.writeText(document.getElementById(button.dataset.copy).textContent);
      status.textContent = 'Copied the CSS';
    } catch {
      status.textContent = 'The browser blocked copying. Select the CSS and copy it by hand.';
    }
    setTimeout(() => (status.textContent = ''), 6000);
  });
}
