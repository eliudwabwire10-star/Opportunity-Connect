/* Opnect dashboard workspace navigation.
   The dashboard shell remains fixed while linked HTML modules render in the
   main panel. Existing module scripts execute normally inside the same-origin
   frame, preserving each page's API calls and form/action behaviour. */
(function () {
  const params = new URLSearchParams(location.search);
  const embedded = params.get('opnect_workspace') === '1';

  if (embedded) {
    const style = document.createElement('style');
    style.textContent = [
      'html,body{min-height:100%;margin:0!important;background:#e8f2e6!important}',
      'body{display:block!important;grid-template-columns:none!important}',
      'body header,body aside,body nav,body footer,body>.layout>aside,body>.layout>header,.opnect-workspace-sidebar,.dashboard-sidebar,.sidebar{display:none!important}',
      'body>.layout{display:block!important;min-height:100vh!important}',
      'body>.layout>main,body>main,body>.wrap,body main{display:block!important;grid-column:auto!important;width:100%!important;max-width:none!important;margin:0!important;padding:24px!important;min-height:100vh}',
      'body>.hero{display:block!important;grid-column:auto!important}',
      'body>footer,body footer{display:none!important}',
      'body>main,body main{box-sizing:border-box!important}',
      'html{overflow-x:hidden!important}',
      'body{overflow-x:hidden!important}'
    ].join('');
    document.head.appendChild(style);
    return;
  }

  if (!document.body.classList.contains('dashboard-sidebar-page')) return;
  const nav = document.querySelector('body>header nav, body>.layout>aside, body>nav, body>aside');
  const main = document.querySelector('body>.layout>main, body>main, body>.wrap');
  if (!nav || !main) return;

  const links = Array.from(nav.querySelectorAll('a[href]'));
  let currentFrame = null;
  const shellTitle = document.title;

  function setActive(url) {
    const target = new URL(url, location.href);
    links.forEach(link => {
      const linkUrl = new URL(link.href, location.href);
      const active = linkUrl.origin === target.origin &&
        linkUrl.pathname.replace(/\/$/, '') === target.pathname.replace(/\/$/, '');
      link.classList.toggle('active', active);
      if (active) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
  }

  function loadModule(url, pushState) {
    const target = new URL(url, location.href);
    if (target.origin !== location.origin) return;
    if (!/\.html$/i.test(target.pathname)) return;
    target.searchParams.set('opnect_workspace', '1');

    if (pushState) history.pushState({ opnectModule: url }, '', location.pathname + '?module=' + encodeURIComponent(url));
    const loading = document.createElement('div');
    loading.setAttribute('role', 'status');
    loading.textContent = 'Loading workspace…';
    loading.style.cssText = 'padding:24px;color:#68788b;font-weight:600';
    main.replaceChildren(loading);

    const frame = document.createElement('iframe');
    frame.title = target.pathname.split('/').pop().replace(/\.html$/i, '').replace(/[-_]/g, ' ').replace(/\b\w/g, letter => letter.toUpperCase()) + ' | Opnect';
    frame.loading = 'eager';
    frame.style.cssText = 'display:block;width:100%;height:calc(100vh - 24px);min-height:620px;border:0;background:#e8f2e6;overflow:hidden';
    frame.src = target.href;
    frame.addEventListener('load', function () {
      try {
        const doc = frame.contentDocument;
        if (!doc) return;
        const resize = () => {
          const height = Math.max(doc.documentElement.scrollHeight, doc.body ? doc.body.scrollHeight : 0);
          frame.style.height = Math.max(window.innerHeight - 42, height) + 'px';
        };
        resize();
        if (doc.body) new MutationObserver(resize).observe(doc.body, { childList: true, subtree: true, attributes: true });
        doc.addEventListener('click', function (event) {
          const anchor = event.target.closest && event.target.closest('a[href]');
          if (!anchor || anchor.target === '_blank' || anchor.hasAttribute('download')) return;
          if (event.defaultPrevented || anchor.getAttribute('href') === '#' || anchor.getAttribute('href').startsWith('#')) return;
          const next = new URL(anchor.href, doc.baseURI);
          if (next.origin !== location.origin || !/\.html$/i.test(next.pathname)) return;
          event.preventDefault();
          loadModule(next.href, true);
        });
      } catch (error) {
        /* Cross-origin pages are intentionally left to normal browser navigation. */
      }
    });
    currentFrame = frame;
    main.replaceChildren(frame);
    setActive(url);
    document.title = shellTitle;
  }

  nav.addEventListener('click', function (event) {
    const anchor = event.target.closest && event.target.closest('a[href]');
    if (!anchor || anchor.target === '_blank' || anchor.hasAttribute('download')) return;
    if (anchor.getAttribute('href') === '#' || anchor.getAttribute('href').startsWith('#')) return;
    const target = new URL(anchor.href, location.href);
    if (target.origin !== location.origin || !/\.html$/i.test(target.pathname)) return;
    event.preventDefault();
    loadModule(target.href, true);
  });

  window.addEventListener('popstate', function () {
    const moduleUrl = new URLSearchParams(location.search).get('module');
    loadModule(moduleUrl || location.pathname.split('/').pop(), false);
  });

  const initial = new URLSearchParams(location.search).get('module');
  loadModule(initial || location.pathname.split('/').pop(), false);
})();
