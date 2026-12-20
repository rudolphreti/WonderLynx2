// Apply the saved choice before the catalogue paints and follow system changes in auto mode.
(() => {
  const key = 'wonderlynx:theme';
  const system = matchMedia('(prefers-color-scheme: dark)');
  const modes = {system:'System', light:'Hell', dark:'Dunkel'};
  let choice = 'system';
  let picker;
  function apply(mode) {
    choice = Object.hasOwn(modes, mode) ? mode : 'system';
    const dark = choice === 'system' ? system.matches : choice === 'dark';
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#101d29' : '#fcfaf5');
    if (picker) {
      picker.value = choice;
      picker.title = 'Darstellung · ' + modes[choice];
    }
  }
  try { choice = localStorage.getItem(key); } catch {}
  apply(choice);
  system.addEventListener('change', () => apply(choice));
  window.addEventListener('storage', event => {
    if (event.key === key || event.key === null) apply(event.newValue);
  });
  function mount() {
    const host = document.querySelector('.theme-picker');
    if (!host) return;
    picker = document.createElement('select');
    picker.setAttribute('aria-label', 'Darstellung');
    for (const [value, label] of Object.entries(modes)) picker.add(new Option(label, value));
    picker.onchange = () => {
      apply(picker.value);
      try { localStorage.setItem(key, choice); } catch {}
    };
    host.append(picker);
    apply(choice);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
