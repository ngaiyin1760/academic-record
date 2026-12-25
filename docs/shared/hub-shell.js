/* Global Search, Unified Multi-Degree Recall Lab, Copy-Path & PWA SW Registration
 * Shares mastery localStorage key 'academic-record-mastery-v1' with degree-app.js.
 */
(function () {
  'use strict';

  /* ===== PWA Service Worker Registration (HTTPS or localhost only; never file://) ===== */
  if ('serviceWorker' in navigator && (
    location.protocol === 'https:' ||
    location.hostname === 'localhost' ||
    location.hostname === '127.0.0.1'
  )) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => null);
    });
  }

  /* ===== Global Copy-Path Helper & Toast (used across all web-mode pages) ===== */
  function showHubToast(msg) {
    let el = document.getElementById('toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'toast';
      el.className = 'toast';
      el.setAttribute('role', 'status');
      el.setAttribute('aria-live', 'polite');
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(window.__hubToastTimer);
    window.__hubToastTimer = setTimeout(() => el.classList.remove('show'), 2400);
  }
  function copyPathValue(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(
        () => showHubToast('Path copied'),
        () => fallbackCopy(text)
      );
      return;
    }
    fallbackCopy(text);
  }
  function fallbackCopy(text) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-999px';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (e) {}
    ta.remove();
    showHubToast(ok ? 'Path copied' : 'Copy unavailable');
  }
  document.addEventListener('click', e => {
    const cp = e.target.closest('[data-copy-path]');
    if (!cp) return;
    e.preventDefault();
    e.stopPropagation();
    const val = cp.getAttribute('data-copy-path') || '';
    if (val) copyPathValue(val);
  });

  const WEB_MODE = Boolean(window.HUB_WEB_MODE);
  const ITEMS = window.PORTFOLIO_SEARCH_INDEX || [];
  const CARDS = window.PORTFOLIO_FLASHCARDS || [];
  const DEGREES = window.PORTFOLIO_DEGREES || [];
  const MASTERY_KEY = 'academic-record-mastery-v1';
  const MASE_MASTERY_KEY = 'mas-record-mastery-v1';

  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function loadMastery() {
    const out = {};
    try {
      const raw = localStorage.getItem(MASTERY_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.mastered) Object.assign(out, parsed.mastered);
      }
    } catch (e) {}
    try {
      const rawM = localStorage.getItem(MASE_MASTERY_KEY);
      if (rawM) {
        const parsedM = JSON.parse(rawM);
        if (parsedM && parsedM.mastered) {
          Object.keys(parsedM.mastered).forEach(k => {
            if (parsedM.mastered[k]) out['mase::' + k] = true;
          });
        }
      }
    } catch (e) {}
    return out;
  }
  function saveMastery(map) {
    try {
      const mainMap = {};
      const maseMap = {};
      Object.keys(map).forEach(k => {
        if (!map[k]) return;
        mainMap[k] = true;
        if (k.startsWith('mase::')) maseMap[k.slice(6)] = true;
      });
      const ts = new Date().toISOString();
      localStorage.setItem(MASTERY_KEY, JSON.stringify({ mastered: mainMap, updated: ts }));
      localStorage.setItem(MASE_MASTERY_KEY, JSON.stringify({ mastered: maseMap, updated: ts }));
    } catch (e) {}
  }

  const root = document.getElementById('search-app');
  if (!root) return;

  const params = new URLSearchParams(location.search);
  const state = {
    mode: params.get('mode') === 'recall' ? 'recall' : 'search',
    q: params.get('q') || '',
    degree: params.get('degree') || 'all',
    kind: params.get('kind') || 'all',
    deckScope: 'all',
    deckIds: [],
    deckIndex: 0,
    revealed: false,
    mastery: loadMastery()
  };

  function filteredItems() {
    const q = state.q.trim().toLowerCase();
    const tokens = q ? q.split(/\s+/).filter(Boolean) : [];
    return ITEMS.filter(it => {
      if (state.degree !== 'all' && it.degreeId !== state.degree) return false;
      if (state.kind !== 'all' && it.kind !== state.kind) return false;
      if (!tokens.length) return true;
      const hay = `${it.title} ${it.code || ''} ${it.snippet || ''} ${it.degreeLabel} ${it.term || ''} ${it.tags || ''}`.toLowerCase();
      return tokens.every(tok => hay.includes(tok));
    });
  }

  function filteredCards() {
    const q = state.q.trim().toLowerCase();
    return CARDS.filter(c => {
      if (state.degree !== 'all' && c.degreeId !== state.degree) return false;
      if (state.deckScope === 'unmastered' && state.mastery[c.id]) return false;
      if (!q) return true;
      return `${c.q} ${c.a} ${c.code} ${c.courseTitle} ${c.degreeLabel} ${c.type}`.toLowerCase().includes(q);
    });
  }

  function rebuildDeck() {
    state.deckIds = filteredCards().map(c => c.id);
    if (state.deckIndex >= state.deckIds.length) state.deckIndex = 0;
    state.revealed = false;
  }

  function currentCard() {
    if (!state.deckIds.length) return null;
    const id = state.deckIds[state.deckIndex] || state.deckIds[0];
    return CARDS.find(c => c.id === id) || null;
  }

  function syncUrl() {
    const p = new URLSearchParams();
    if (state.q.trim()) p.set('q', state.q.trim());
    if (state.degree !== 'all') p.set('degree', state.degree);
    if (state.kind !== 'all' && state.mode === 'search') p.set('kind', state.kind);
    if (state.mode === 'recall') p.set('mode', 'recall');
    const qs = p.toString();
    history.replaceState(null, '', qs ? `?${qs}` : location.pathname);
  }

  function renderDegreeChips() {
    return `<button class="chip ${state.degree === 'all' ? 'active' : ''}" data-deg="all">All degrees</button>` +
      DEGREES.map(d => `<button class="chip ${state.degree === d.id ? 'active' : ''}" data-deg="${esc(d.id)}"><i class="chip-dot" style="background:${d.accent}"></i>${esc(d.shortName)}</button>`).join('');
  }

  function renderSearchResults() {
    const list = filteredItems();
    const shown = list.slice(0, 120);
    if (!shown.length) return `<div class="panel empty-deck">No records match <strong>${esc(state.q || 'those filters')}</strong>. Try clearing a filter or searching a broader term like <code>options</code>, <code>regression</code>, <code>BERT</code>, or <code>CMOS</code>.</div>`;
    return `<div class="result-grid">${shown.map(it => {
      const isWebArchive = WEB_MODE && it.external;
      const footRight = isWebArchive
        ? `<button type="button" class="copy-path-btn" data-copy-path="${esc(it.localPath || it.tags || it.title)}">Copy path</button>`
        : `<a href="${esc(it.href)}" ${it.external ? 'target="_blank" rel="noopener"' : ''}>${it.external ? 'Open file ↗' : 'Open dossier →'}</a>`;
      const kindBadge = isWebArchive
        ? '<span class="archive-chip">Local archive</span>'
        : `<span class="rc-kind">${esc(it.kind)}</span>`;
      return `<article class="result-card" style="--c:${it.color || '#bf4d31'}">
      <div class="rc-top"><span class="rc-deg">${esc(it.degreeLabel)}${it.code ? ' · ' + esc(it.code) : ''}</span>${kindBadge}</div>
      <div class="rc-title">${esc(it.title)}</div>
      <div class="rc-snippet">${esc((it.snippet || '').slice(0, 240))}${(it.snippet || '').length > 240 ? '…' : ''}</div>
      ${isWebArchive && it.localPath ? `<div class="archive-path-text">${esc(it.localPath)}</div>` : ''}
      <div class="rc-foot"><span>${esc(it.term || '')}</span>${footRight}</div>
    </article>`;
    }).join('')}</div>${list.length > 120 ? `<p class="note-line" style="margin-top:12px">Showing first 120 of ${list.length} matching records. Narrow your query or degree filter to inspect the rest.</p>` : ''}`;
  }

  function renderRecallDeck() {
    if (!state.deckIds.length && state.deckScope === 'all' && !state.q) rebuildDeck();
    const card = currentCard();
    const totalMastered = CARDS.filter(c => state.mastery[c.id]).length;
    const filtered = filteredCards();
    const sideRows = DEGREES.map(d => {
      const dc = CARDS.filter(c => c.degreeId === d.id);
      const dm = dc.filter(c => state.mastery[c.id]).length;
      return `<div class="mastery-row"><span class="mr-code">${esc(d.shortName)}</span><div class="mr-bar"><i style="width:${dc.length ? dm / dc.length * 100 : 0}%;background:${d.accent}"></i></div><b>${dm}/${dc.length}</b></div>`;
    }).join('');
    if (!card) {
      return `<div class="panel empty-deck">No flashcards match these filters.${state.deckScope === 'unmastered' ? ' Everything in this slice is mastered!' : ''} <div style="margin-top:12px"><button class="btn btn-small" data-act="reset-filters">Reset filters</button></div></div>`;
    }
    const mastered = Boolean(state.mastery[card.id]);
    return `<div class="deck-layout">
      <section class="flashcard-shell ${state.revealed ? 'revealed' : ''}" style="--c:${card.color || '#bf4d31'}">
        <div class="flashcard-top">
          <span class="flashcard-course"><i></i>${esc(card.degreeLabel)} · ${esc(card.code)} · ${esc(card.courseTitle)}</span>
          <div class="fc-top-right">
            <span class="flashcard-counter">CARD ${String(state.deckIndex + 1).padStart(2, '0')} / ${String(state.deckIds.length).padStart(2, '0')}${mastered ? ' · MASTERED' : ''}</span>
            <div class="fc-nav"><button class="icon-btn" data-act="prev-card" aria-label="Previous">←</button><button class="icon-btn" data-act="next-card" aria-label="Next">→</button></div>
          </div>
        </div>
        <div class="flashcard-main ${state.revealed ? '' : 'clickable'}" ${state.revealed ? '' : 'data-act="reveal" role="button" tabindex="0"'}>
          <div class="flashcard-type">${esc(card.type)} · ${esc(card.degreeLabel)}</div>
          <div class="flashcard-q">${esc(card.q)}</div>
          <div class="flashcard-answer"><span class="flashcard-answer-label">Answer</span>${esc(card.a)}</div>
        </div>
        <div>
          <div class="flashcard-controls">
            <span class="flashcard-hint">Space = reveal · 1 again · 2 got it · ${filtered.length} cards in deck</span>
            ${state.revealed
              ? '<div class="rating-row"><button class="btn btn-small" data-act="rate" data-known="0">Again <span>1</span></button><button class="btn btn-small btn-dark" data-act="rate" data-known="1">Got it <span>2</span></button></div>'
              : '<button class="btn btn-dark" data-act="reveal">Reveal answer →</button>'}
          </div>
          <div class="flashcard-progress"><i style="--w:${state.deckIds.length ? (state.deckIndex + 1) / state.deckIds.length * 100 : 0}%"></i></div>
        </div>
      </section>
      <aside class="deck-side">
        <div>
          <div class="side-kicker">UNIFIED MASTERY</div>
          <div class="deck-signal"><strong>${totalMastered}</strong><span>/ ${CARDS.length} mastered</span></div>
          <div class="deck-progress"><i style="width:${CARDS.length ? totalMastered / CARDS.length * 100 : 0}%"></i></div>
        </div>
        <div><h3>By degree</h3><div class="mastery-list">${sideRows}</div></div>
        <div class="side-note">
          <p>Progress syncs automatically with every individual degree page via localStorage.</p>
          <button class="recall-reset" data-act="shuffle">Shuffle deck</button>
          <br>
          <button class="recall-reset" style="margin-top:6px" data-act="reset-all-mastery">Reset all mastery</button>
        </div>
      </aside>
    </div>`;
  }

  function render() {
    const countLabel = state.mode === 'search'
      ? `${filteredItems().length} matches across ${ITEMS.length} indexed records`
      : `${filteredCards().length} cards in active deck (${CARDS.length} total)`;
    root.innerHTML = `
      <header class="page-head">
        <div class="page-head-main">
          <div class="eyebrow">CROSS-DEGREE INDEX · 4 PROGRAMS · ${ITEMS.length} ITEMS</div>
          <h1>Search &amp; <em>recall lab.</em></h1>
          <p>Query every course, field-note chapter, formula, deliverable, and flashcard across HKU BEcon&amp;Fin, Cambridge MFin, HKU MDASC, and UC Berkeley MAS-E.</p>
        </div>
        <div class="lab-switch">
          <div class="segmented" role="tablist">
            <button class="seg-btn ${state.mode === 'search' ? 'active' : ''}" data-mode="search">Global Search</button>
            <button class="seg-btn ${state.mode === 'recall' ? 'active' : ''}" data-mode="recall">Unified Recall (${CARDS.length})</button>
          </div>
        </div>
      </header>
      <section class="search-bar-panel">
        <div class="search-input-row">
          <div class="search-input-lg">
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="7" cy="7" r="4.5"/><path d="m10.5 10.5 3 3"/></svg>
            <input id="global-q" type="search" placeholder="Search courses, formulas, notes, deliverables, flashcards…" value="${esc(state.q)}">
          </div>
          <span class="note-line" id="search-count">${esc(countLabel)}</span>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
          <div class="filter-set">${renderDegreeChips()}</div>
          ${state.mode === 'search' ? `<div class="filter-set">
            ${['all', 'course', 'note', 'formula', 'deliverable'].map(k => `<button class="chip ${state.kind === k ? 'active' : ''}" data-kind="${k}">${k === 'all' ? 'All types' : k + 's'}</button>`).join('')}
          </div>` : `<div class="filter-set">
            <button class="chip ${state.deckScope === 'all' ? 'active' : ''}" data-scope="all">All cards</button>
            <button class="chip ${state.deckScope === 'unmastered' ? 'active' : ''}" data-scope="unmastered">Unmastered only</button>
          </div>`}
        </div>
      </section>
      <div id="search-body">${state.mode === 'search' ? renderSearchResults() : renderRecallDeck()}</div>
    `;
  }

  function rate(known) {
    const c = currentCard();
    if (!c) return;
    if (known) state.mastery[c.id] = true; else delete state.mastery[c.id];
    saveMastery(state.mastery);
    if (state.deckScope === 'unmastered' && known) rebuildDeck();
    else if (state.deckIds.length) { state.deckIndex = (state.deckIndex + 1) % state.deckIds.length; state.revealed = false; }
    render();
  }

  root.addEventListener('click', e => {
    const modeBtn = e.target.closest('[data-mode]');
    if (modeBtn) { state.mode = modeBtn.dataset.mode; if (state.mode === 'recall') rebuildDeck(); syncUrl(); render(); return; }
    const degBtn = e.target.closest('[data-deg]');
    if (degBtn) { state.degree = degBtn.dataset.deg; if (state.mode === 'recall') rebuildDeck(); syncUrl(); render(); return; }
    const kindBtn = e.target.closest('[data-kind]');
    if (kindBtn) { state.kind = kindBtn.dataset.kind; syncUrl(); render(); return; }
    const scopeBtn = e.target.closest('[data-scope]');
    if (scopeBtn) { state.deckScope = scopeBtn.dataset.scope; rebuildDeck(); render(); return; }
    const actBtn = e.target.closest('[data-act]');
    if (actBtn) {
      const a = actBtn.dataset.act;
      if (a === 'reveal') { state.revealed = true; render(); }
      else if (a === 'rate') rate(actBtn.dataset.known === '1');
      else if (a === 'prev-card' || a === 'next-card') {
        if (state.deckIds.length) { state.deckIndex = (state.deckIndex + (a === 'next-card' ? 1 : -1) + state.deckIds.length) % state.deckIds.length; state.revealed = false; render(); }
      } else if (a === 'shuffle') {
        for (let i = state.deckIds.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [state.deckIds[i], state.deckIds[j]] = [state.deckIds[j], state.deckIds[i]]; }
        state.deckIndex = 0; state.revealed = false; render();
      } else if (a === 'reset-filters') { state.q = ''; state.degree = 'all'; state.deckScope = 'all'; rebuildDeck(); syncUrl(); render(); }
      else if (a === 'reset-all-mastery' && confirm('Reset mastery marks across ALL degrees on this device?')) {
        state.mastery = {}; saveMastery(state.mastery); rebuildDeck(); render();
      }
    }
  });

  root.addEventListener('input', e => {
    if (e.target.id === 'global-q') {
      state.q = e.target.value;
      if (state.mode === 'recall') rebuildDeck();
      syncUrl();
      const body = document.getElementById('search-body');
      const cnt = document.getElementById('search-count');
      if (body) body.innerHTML = state.mode === 'search' ? renderSearchResults() : renderRecallDeck();
      if (cnt) cnt.textContent = state.mode === 'search'
        ? `${filteredItems().length} matches across ${ITEMS.length} indexed records`
        : `${filteredCards().length} cards in active deck (${CARDS.length} total)`;
    }
  });

  document.addEventListener('keydown', e => {
    if (state.mode !== 'recall') return;
    const tag = (e.target.tagName || '').toLowerCase();
    if (['input', 'select', 'textarea', 'button', 'a'].includes(tag)) return;
    if (e.code === 'Space') { e.preventDefault(); state.revealed = true; render(); }
    else if (state.revealed && (e.key === '1' || e.key === '2')) rate(e.key === '2');
    else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      if (!state.deckIds.length) return;
      e.preventDefault();
      state.deckIndex = (state.deckIndex + (e.key === 'ArrowRight' ? 1 : -1) + state.deckIds.length) % state.deckIds.length;
      state.revealed = false; render();
    }
  });

  if (state.mode === 'recall') rebuildDeck();
  render();
})();
