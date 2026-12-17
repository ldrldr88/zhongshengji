// Queue contact events immediately. Fetch GA4 after paint or on first interaction.
(() => {
  const id = 'G-JHQMK2RV1D';
  window.dataLayer = window.dataLayer || [];
  window.gtag = function () { window.dataLayer.push(arguments); };
  window.gtag('js', new Date());
  window.gtag('config', id);
  let loaded = false;
  function load() {
    if (loaded) return;
    loaded = true;
    const script = document.createElement('script');
    script.async = true;
    script.src = 'https://www.googletagmanager.com/gtag/js?id=' + id;
    document.head.appendChild(script);
  }
  for (const name of ['pointerdown', 'keydown', 'scroll']) {
    window.addEventListener(name, load, { once: true, passive: true });
  }
  requestAnimationFrame(() => requestAnimationFrame(() => {
    if ('requestIdleCallback' in window) window.requestIdleCallback(load, { timeout: 2000 });
    else setTimeout(load, 800);
  }));
})();
