'use strict';
// Preload in parallel, then execute in dependency order. A missing script must
// never leave a usable Deploy button in a partially loaded game.
(async () => {
  const version = new URL(document.currentScript.src).search;
  const files = ['sprites', 'data', 'missions', 'combat', 'world', 'terrain-art', 'depot',
    'defense', 'autopilot', 'command', 'squads', 'ui'].map(name => name + '.js' + version);
  const loading = document.getElementById('loading');
  const message = loading.querySelector('p');
  for (const file of files) {
    const link = document.createElement('link');
    link.rel = 'preload';
    link.as = 'script';
    link.href = file;
    document.head.append(link);
  }
  function load(src) {
    return new Promise(resolve => {
      const script = document.createElement('script');
      script.src = src;
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.body.append(script);
    });
  }
  for (const file of files) {
    if (await load(file)) continue;
    message.textContent = 'Retrying download…';
    if (!await load(file + '&retry=1')) {
      message.textContent = 'Some game files could not load. Your save is unchanged.';
      loading.classList.add('failed');
      return;
    }
  }
})();
