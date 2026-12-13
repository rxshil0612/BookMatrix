// Load before the stylesheet so the first paint uses the saved theme.
window.bookMatrixPreferences = (() => {
  const key = 'bookmatrix.preferences.v1';
  const systemDark = matchMedia('(prefers-color-scheme: dark)');
  const systemMotion = matchMedia('(prefers-reduced-motion: reduce)');

  function normalize(value) {
    return {
      theme: ['light', 'dark', 'system'].includes(value?.theme) ? value.theme : 'light',
      reducedMotion: value?.reducedMotion === true,
      clock: value?.clock === '24' ? '24' : '12',
      city: typeof value?.city === 'string' && value.city.length <= 80 ? value.city : '',
      tickets: typeof value?.tickets === 'string' && /^(?:[1-9]|10)$/.test(value.tickets) ? value.tickets : ''
    };
  }

  function read() {
    try {
      return normalize(JSON.parse(localStorage.getItem(key)));
    } catch {
      return normalize();
    }
  }

  let current = read();
  function apply() {
    const dark = current.theme === 'dark' || (current.theme === 'system' && systemDark.matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    document.documentElement.toggleAttribute('data-reduce-motion', current.reducedMotion || systemMotion.matches);
  }

  function save(changes) {
    const next = changes ? normalize({ ...read(), ...changes }) : normalize();
    if (changes) localStorage.setItem(key, JSON.stringify(next));
    else localStorage.removeItem(key);
    current = next;
    apply();
  }

  function refresh() {
    current = read();
    apply();
    window.dispatchEvent(new Event('preferenceschange'));
  }

  systemDark.addEventListener('change', apply);
  systemMotion.addEventListener('change', apply);
  window.addEventListener('storage', event => {
    if (event.key === key || event.key === null) refresh();
  });
  window.addEventListener('pageshow', event => {
    if (event.persisted) refresh();
  });
  apply();

  return {
    get current() { return current; },
    get scrollBehavior() { return current.reducedMotion || systemMotion.matches ? 'instant' : 'smooth'; },
    save
  };
})();
