import { t } from '../data/i18n.js';
import { esc } from './common.js';
import { icon } from './icons.js';

/**
 * Opens a modal with a title and a close button. Elements with `data-close` also close it.
 * @returns {HTMLDialogElement}
 */
export function openDialog({ id, title, uiLang, body }) {
  let dialog = document.getElementById(id);
  if (!dialog) {
    dialog = document.createElement('dialog');
    dialog.id = id;
    dialog.className = 'app-dialog';
    dialog.setAttribute('aria-labelledby', `${id}-title`);
    dialog.addEventListener('click', (e) => {
      if (e.target === dialog || e.target.closest('[data-close]')) dialog.close();
    });
    document.body.appendChild(dialog);
  }
  dialog.innerHTML = `
    <div class="app-dialog-body">
      <div class="app-dialog-head">
        <h2 class="app-dialog-title" id="${id}-title">${esc(title)}</h2>
        <button type="button" class="icon-btn" data-close aria-label="${esc(t(uiLang, 'phone.close'))}">${icon('x', 16)}</button>
      </div>
      ${body}
    </div>
  `;
  if (!dialog.open) dialog.showModal();
  return dialog;
}
