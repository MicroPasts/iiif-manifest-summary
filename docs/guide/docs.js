/* IIIF Manifest Summary Documentation Client Enhancements (Theme sync, Copy buttons, Instant Search, Mobile Nav) */
(function () {
  var THEME_KEY = 'iiif-demo-theme';
  var liveRegion = document.getElementById('docs-live-status');

  function announce(msg) {
    if (!liveRegion) return;
    liveRegion.textContent = '';
    window.setTimeout(function () {
      liveRegion.textContent = msg;
    }, 20);
  }

  // Theme sync shared with the demo & configuration playground
  var themeBtn = document.getElementById('docs-theme-toggle');
  function applyTheme(theme) {
    var isDark = theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    if (themeBtn) {
      themeBtn.setAttribute('aria-pressed', String(isDark));
      themeBtn.textContent = isDark ? 'Light' : 'Dark';
      themeBtn.setAttribute('aria-label', isDark ? 'Switch to light theme' : 'Switch to dark theme');
    }
    try {
      window.localStorage.setItem(THEME_KEY, theme);
    } catch (_) {}
  }

  var savedTheme = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  try {
    var stored = window.localStorage.getItem(THEME_KEY);
    if (stored === 'light' || stored === 'dark') savedTheme = stored;
  } catch (_) {}
  applyTheme(savedTheme);

  if (themeBtn) {
    themeBtn.addEventListener('click', function () {
      var next = document.documentElement.classList.contains('dark') ? 'light' : 'dark';
      applyTheme(next);
      announce('Switched documentation to ' + next + ' theme.');
    });
  }

  // Mobile sidebar drawer
  var menuBtn = document.getElementById('docs-menu-toggle');
  var sidebar = document.getElementById('docs-sidebar');
  var topbar = document.querySelector('.topbar');
  if (menuBtn && sidebar) {
    menuBtn.addEventListener('click', function () {
      if (topbar) {
        sidebar.style.top = topbar.offsetHeight + 'px';
      }
      var open = sidebar.classList.toggle('open');
      menuBtn.setAttribute('aria-expanded', String(open));
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && sidebar.classList.contains('open')) {
        sidebar.classList.remove('open');
        menuBtn.setAttribute('aria-expanded', 'false');
        menuBtn.focus();
      }
    });
  }

  // Copy buttons for fenced code snippets
  document.querySelectorAll('[data-copy-code]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var block = btn.closest('.code-block');
      var codeEl = block && block.querySelector('pre code');
      if (!codeEl || !navigator.clipboard) return;
      navigator.clipboard.writeText(codeEl.textContent || '').then(function () {
        btn.textContent = 'Copied';
        announce('Code snippet copied to clipboard.');
        window.setTimeout(function () {
          btn.textContent = 'Copy';
        }, 1600);
      });
    });
  });

  // Client-side search powered by ./search-index.json
  var searchInput = document.getElementById('docs-search-input');
  var searchResults = document.getElementById('docs-search-results');
  var searchIndex = null;

  function loadIndex() {
    if (searchIndex) return Promise.resolve(searchIndex);
    return fetch('./search-index.json')
      .then(function (r) { return r.json(); })
      .then(function (data) {
        searchIndex = Array.isArray(data) ? data : [];
        return searchIndex;
      })
      .catch(function () { return []; });
  }

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function renderResults(query, items) {
    if (!searchResults) return;
    var q = query.trim().toLowerCase();
    if (!q) {
      searchResults.classList.remove('open');
      searchResults.innerHTML = '';
      return;
    }
    var matches = items.filter(function (entry) {
      return (
        entry.title.toLowerCase().indexOf(q) !== -1 ||
        entry.pageTitle.toLowerCase().indexOf(q) !== -1 ||
        entry.excerpt.toLowerCase().indexOf(q) !== -1
      );
    }).slice(0, 8);

    if (matches.length === 0) {
      searchResults.innerHTML = '<div class="search-item"><div class="search-item-title">No matching sections</div><div class="search-item-meta">Try another keyword such as shadow, tailwind, fields, rights, or playground.</div></div>';
    } else {
      searchResults.innerHTML = matches.map(function (m) {
        var excerpt = m.excerpt || '';
        if (excerpt.length > 110) excerpt = excerpt.slice(0, 110) + '…';
        return '<a class="search-item" href="' + esc(m.href) + '">' +
          '<div class="search-item-title">' + esc(m.title) + '</div>' +
          '<div class="search-item-meta">' + esc(m.pageTitle) + (excerpt ? ' · ' + esc(excerpt) : '') + '</div>' +
          '</a>';
      }).join('');
    }
    searchResults.classList.add('open');
  }

  if (searchInput && searchResults) {
    searchInput.addEventListener('input', function () {
      var val = searchInput.value;
      loadIndex().then(function (items) {
        renderResults(val, items);
      });
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === '/' && document.activeElement !== searchInput && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) {
        e.preventDefault();
        searchInput.focus();
      } else if (e.key === 'Escape' && searchResults.classList.contains('open')) {
        searchResults.classList.remove('open');
      }
    });

    document.addEventListener('click', function (e) {
      if (!searchResults.contains(e.target) && e.target !== searchInput) {
        searchResults.classList.remove('open');
      }
    });
  }
})();
