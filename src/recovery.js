// Screen for when the app cannot start or part of it breaks. The build puts this file inside
// index.html (scripts/recoveryPlugin.mjs), so it works even if the app's own script did not load.
// The plugin also fills in the texts and the storage keys below.
(() => {
  const { texts, prefsKey, resetKeys } = self.__RECOVERY_CONFIG__;

  function getTexts() {
    let chosen = '';
    try {
      chosen = JSON.parse(localStorage.getItem(prefsKey)).uiLang;
    } catch {
      // nothing stored, or storage is blocked
    }
    const langs = [chosen, ...(navigator.languages ?? [])].map((tag) => String(tag).slice(0, 2).toLowerCase());
    return texts[langs.find((lang) => Object.hasOwn(texts, lang))] ?? texts.en;
  }

  // The saved searches and the preferences are not in resetKeys, so they stay.
  function resetAndReload() {
    for (const key of resetKeys) {
      try {
        localStorage.removeItem(key);
        sessionStorage.removeItem(key);
      } catch {
        // storage is blocked, so there is nothing to remove
      }
    }
    location.reload();
  }

  function describe(error) {
    const stack = String(error?.stack ?? '');
    const message = String(error); // Safari and Firefox leave the message out of the stack
    return [new Date().toISOString(), navigator.userAgent, stack.includes(message) ? stack : `${message}\n${stack}`].join('\n');
  }

  function addText(parent, tag, text, className = '') {
    const el = document.createElement(tag);
    el.textContent = text;
    el.className = className;
    parent.append(el);
    return el;
  }

  function addButton(parent, label, className, onClick) {
    const button = addText(parent, 'button', label, className);
    button.type = 'button';
    button.addEventListener('click', () => onClick(button));
  }

  /**
   * Replaces the content of a container with the recovery screen.
   * @param {Element} container
   * @param {unknown} [error] leave it out when the app's files did not load
   */
  self.showRecovery = (container, error) => {
    const text = getTexts();
    const box = document.createElement('section');
    box.className = 'recovery panel-card';
    box.setAttribute('role', 'alert');
    addText(box, 'h2', error ? text.title : text.loadTitle, 'section-title');
    addText(box, 'p', error ? text.text : text.loadText);
    addButton(box, text.retry, 'btn btn-primary', () => location.reload());
    if (error) {
      addText(box, 'p', text.resetText);
      const actions = addText(box, 'div', '', 'row-inline');
      addButton(actions, text.reset, 'btn btn-sm', resetAndReload);
      addButton(actions, text.copy, 'btn btn-sm', (button) => {
        const details = describe(error);
        if (!box.querySelector('pre')) addText(box, 'pre', details, 'install-report'); // to copy by hand if the browser refuses
        navigator.clipboard?.writeText(details).then(
          () => (button.textContent = text.copied),
          () => {}
        );
      });
    }
    container.replaceChildren(box);
  };

  // Failures before the first screen: the app's script did not load, or it stopped while starting.
  // Once the app is on screen it handles its own errors.
  addEventListener(
    'error',
    (event) => {
      const app = document.getElementById('app');
      if (!app || app.childElementCount) return;
      if (event.target.tagName === 'SCRIPT') self.showRecovery(app);
      else if (event.error) self.showRecovery(app, event.error);
    },
    true // a file that does not load only fires the event on its own tag
  );
})();
