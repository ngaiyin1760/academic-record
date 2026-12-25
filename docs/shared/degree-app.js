/* Generalized StudyJourney Renderer — preserves MAS-E archival dossier design across all grading scales.
 * Consumes:
 *   window.DEGREE_DATA  (required)
 *   window.DEGREE_BOOKS (optional)
 *   window.STUDY_ASSET_BASE (optional; defaults to '../')
 */
(function () {
  'use strict';

  const D = window.DEGREE_DATA;
  if (!D || !D.meta) {
    const appEl = document.getElementById('app');
    if (appEl) appEl.innerHTML = '<div class="panel" style="padding:24px">No degree data loaded.</div>';
    return;
  }

  const BOOKS = Object.assign({}, window.DEGREE_BOOKS || {});
  const META = D.meta;
  const DEG_ID = META.id || 'degree';
  const WEB_MODE = Boolean(window.HUB_WEB_MODE);
  const ASSET_BASE = typeof window.STUDY_ASSET_BASE === 'string' ? window.STUDY_ASSET_BASE : '../';
  const COURSES = D.courses || {};
  const TERMS = D.terms || [];
  const TERM_BY_ID = Object.fromEntries(TERMS.map(t => [t.id, t]));
  const THEMES = D.themes || [];
  const THEME_BY_ID = Object.fromEntries(THEMES.map(t => [t.id, t]));
  const MIX = D.mixCategories || {};
  const UNIT_LABEL = META.unitLabel || 'units';
  const SCALE_TYPE = META.scaleType || 'mixed';
  const SCALE_MAX = typeof META.scaleMax === 'number' ? META.scaleMax : (SCALE_TYPE === 'percent' ? 100 : null);
  const DEFAULT_ACCENT = META.accent || '#bf4d31';

  const PALETTE = ['#24736f', '#2d6285', '#5b5b9e', '#a97025', '#b45c32', '#ae4e60', '#4f7553', '#72559a', '#9c7c1c', '#366ba1', '#237e85', '#3b7b5a'];
  TERMS.forEach((t, i) => { if (!t.accent) t.accent = PALETTE[i % PALETTE.length]; });
  THEMES.forEach((th, i) => { if (!th.color) th.color = PALETTE[i % PALETTE.length]; });
  Object.values(COURSES).forEach((c, i) => {
    if (!c.color) {
      const th = THEMES.find(t => (t.courses || []).includes(c.id));
      c.color = th ? th.color : PALETTE[i % PALETTE.length];
    }
    if (c.units == null && c.credits != null) c.units = c.credits;
  });

  const ALL_COURSES = Object.values(COURSES);
  const COMPLETED_COURSES = ALL_COURSES.filter(c => !c.planned);
  const HAS_NUMERIC_SCORES = COMPLETED_COURSES.some(c => typeof c.score === 'number' && Number.isFinite(c.score));
  const HAS_GPA_POINTS = COMPLETED_COURSES.some(c => typeof c.gradePoints === 'number' && Number.isFinite(c.gradePoints));
  const HAS_TERM_GPA = TERMS.some(t => t.gpa != null && t.gpa !== '');
  const HAS_TERM_MEAN = TERMS.some(t => typeof t.mean === 'number' && Number.isFinite(t.mean));
  const HAS_MIX = COMPLETED_COURSES.some(c => Array.isArray(c.mix) && c.mix.length > 0);
  const HAS_NONPERFECT = TERMS.some(t => Array.isArray(t.nonPerfectList) && t.nonPerfectList.length > 0);

  const ALL_RECALL_CARDS = [];
  COMPLETED_COURSES.forEach(c => {
    (c.recall || []).forEach((r, i) => {
      const t = TERM_BY_ID[c.term];
      ALL_RECALL_CARDS.push({
        id: `${DEG_ID}::${c.id}::${i}`,
        courseId: c.id,
        code: c.code || c.id.toUpperCase(),
        courseTitle: c.title,
        color: c.color,
        term: c.term,
        termLabel: t ? t.label : (c.term || 'Record'),
        q: r.q,
        a: r.a,
        type: r.type || 'concept'
      });
    });
  });
  const TOTAL_RECALL_CARDS = ALL_RECALL_CARDS.length;

  const VIEW_TITLES = { major: 'Major overview', insights: 'Performance analysis', recall: 'Recall laboratory' };
  const MASTERY_KEY = 'academic-record-mastery-v1';
  const REFLECT_KEY = `academic-record-reflection-${DEG_ID}-v1`;

  const app = document.getElementById('app');
  const tabbar = document.getElementById('tabbar');
  const overlay = document.getElementById('modal-overlay');
  const modalEl = document.getElementById('modal');
  const modalHead = document.getElementById('modal-head');
  const modalTabs = document.getElementById('modal-tabs');
  const modalScroll = document.getElementById('modal-scroll');
  const toastEl = document.getElementById('toast');

  let activeView = 'major';
  let lastModalFocus = null;
  let modalCourseId = null;
  let modalTab = 'overview';
  let toastTimer = null;
  let reflectTimer = null;

  const state = {
    atlasTheme: 'all',
    atlasQuery: '',
    registerSort: { key: 'order', dir: 'asc' },
    mxTheme: 'all',
    recallView: 'cards',
    deckTerm: 'all',
    deckCourse: 'all',
    deckScope: 'all',
    deckIds: [],
    deckIndex: 0,
    revealed: false,
    vaultTerm: 'all',
    vaultQuery: '',
    mastery: loadMastery(),
    // Upgraded 12-module interactive analytics state
    anLedgerFilter: 'all',
    anLedgerSort: { key: 'outcome', dir: 'desc' },
    anGradeFilter: { all: true, hidden: {} },
    anDomain: (THEMES[0] && THEMES[0].id) || '',
    anCatCell: '',
    anGranOrder: 'outcome',
    anScenario: 'all'
  };

  /* ===== Utilities ===== */
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const localHref = path => {
    const clean = String(path || '').replace(/^(\.\.\/)+/, '').replace(/^\/+/, '');
    const enc = clean.split('/').map(encodeURIComponent).join('/');
    return ASSET_BASE + enc;
  };
  const localDisplayPath = path => {
    const clean = String(path || '').replace(/^(\.\.\/)+/, '').replace(/^\/+/, '');
    return META.degreeFolder ? `${META.degreeFolder}/${clean}` : clean;
  };
  const renderDeliverableHtml = (d, modalVariant) => {
    if (WEB_MODE) {
      const displayPath = localDisplayPath(d.path);
      if (modalVariant) {
        return `<div class="modal-deliverable web-archive-item"><span class="md-arrow" aria-hidden="true">◇</span><span style="min-width:0;flex:1"><b>${esc(d.title)}</b><span>${esc(d.desc || '')}</span><div class="archive-path-text">${esc(displayPath)}</div><div class="archive-row"><span class="archive-chip">Local archive</span><button type="button" class="copy-path-btn" data-copy-path="${esc(displayPath)}">Copy path</button></div></span></div>`;
      }
      return `<div class="evidence-link web-archive-item"><span class="ev-title">${esc(d.title)} <span class="archive-chip">Local archive</span></span><span class="ev-desc">${esc(d.desc || '')}</span><div class="archive-path-text">${esc(displayPath)}</div><div class="archive-row"><button type="button" class="copy-path-btn" data-copy-path="${esc(displayPath)}">Copy path</button></div></div>`;
    }
    if (modalVariant) {
      return `<a class="modal-deliverable" href="${esc(localHref(d.path))}" target="_blank" rel="noopener"><span class="md-arrow">↗</span><span><b>${esc(d.title)}</b><span>${esc(d.desc || '')}</span></span></a>`;
    }
    return `<a class="evidence-link" href="${esc(localHref(d.path))}" target="_blank" rel="noopener"><span class="ev-title">${esc(d.title)} <i aria-hidden="true">↗</i></span><span class="ev-desc">${esc(d.desc || '')}</span></a>`;
  };
  const renderFolderBtn = (folder, label) => {
    if (!folder) return '';
    if (WEB_MODE) {
      const displayPath = localDisplayPath(folder);
      return `<button type="button" class="btn btn-small" data-copy-path="${esc(displayPath)}">Copy folder path</button>`;
    }
    return `<a class="btn btn-small" href="${esc(localHref(folder))}" target="_blank" rel="noopener">${esc(label)}</a>`;
  };
  const fmtNum = (n, dp = 1) => {
    if (n == null || n === '' || !Number.isFinite(Number(n))) return '—';
    const num = Number(n);
    const rounded = Number(num.toFixed(dp));
    return String(rounded);
  };
  const fmtGpa = n => {
    if (n == null || n === '' || !Number.isFinite(Number(n))) return '—';
    return Number(n).toFixed(2);
  };
  const fmtUnits = u => (u == null || u === '') ? '—' : fmtNum(u, 1);
  const appliedShare = c => (c.mix || []).filter(m => ['project', 'assignment', 'lab', 'coursework', 'essay', 'case'].includes(m.cat)).reduce((s, m) => s + (Number(m.value) || 0), 0);
  const termOf = c => TERM_BY_ID[c.term] || { label: c.term || 'Record', theme: '', status: 'Complete', accent: DEFAULT_ACCENT, index: '—' };
  const themeIdFor = c => {
    const th = THEMES.find(t => (t.courses || []).includes(c.id));
    return th ? th.id : (THEMES[0] ? THEMES[0].id : 'other');
  };
  const getBook = c => (c && c.bookId && BOOKS[c.bookId]) ? BOOKS[c.bookId] : null;
  const labelForView = v => TERM_BY_ID[v] ? TERM_BY_ID[v].label : (VIEW_TITLES[v] || 'Major overview');
  const isView = v => Boolean(VIEW_TITLES[v] || TERM_BY_ID[v]);

  function gradeClass(g, c) {
    if (c && c.planned) return 'grade-planned';
    if (!g) return 'grade-ungraded';
    const s = String(g).toLowerCase().trim();
    if (s === 'a+' || s === 'first' || s === 'first class') return 'grade-Aplus';
    if (s.includes('distinction')) return 'grade-distinction';
    if (s.includes('merit') || s === 'high pass' || s === 'upper second' || s === '2:1') return 'grade-merit';
    if (s === 'a' || s === 'a-') return 'grade-A';
    if (s.startsWith('b')) return 'grade-B';
    if (s.startsWith('c') || s.startsWith('d')) return 'grade-C';
    if (s.includes('capstone') || s.includes('project')) return 'grade-capstone';
    if (s.includes('audit')) return 'grade-audit';
    if (s.includes('pass') || s === 'p' || s === 'cr' || s === 'completed') return 'grade-pass';
    if (s.includes('plan')) return 'grade-planned';
    if (s.includes('unrecord') || s.includes('n/a') || s === '—') return 'grade-ungraded';
    return 'grade-A';
  }

  function formatCourseScore(c) {
    if (c.planned) return { main: 'PLAN', sub: '' };
    if (typeof c.score === 'number' && Number.isFinite(c.score)) return { main: fmtNum(c.score, 1), sub: '/100' };
    if (typeof c.gradePoints === 'number' && Number.isFinite(c.gradePoints)) return { main: c.gradePoints.toFixed(1), sub: SCALE_MAX ? `/${SCALE_MAX}` : ' GP' };
    if (c.grade && !['Unrecorded', 'N/A'].includes(c.grade)) return { main: c.grade, sub: '' };
    if (c.ungraded) return { main: '—', sub: 'ungraded' };
    return { main: '—', sub: '' };
  }

  function termBadgeMeta(t) {
    if (t.status === 'Planned') return { text: 'Plan', cls: 'plan' };
    if (t.status === 'Project') return { text: 'Project', cls: '' };
    if (typeof t.mean === 'number' && Number.isFinite(t.mean)) return { text: fmtNum(t.mean, 1), cls: '' };
    if (t.gpa != null && t.gpa !== '' && Number.isFinite(Number(t.gpa))) return { text: fmtGpa(t.gpa), cls: '' };
    return { text: `${(t.courses || []).length} c.`, cls: '' };
  }

  function loadMastery() {
    try {
      const raw = localStorage.getItem(MASTERY_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && parsed.mastered ? parsed.mastered : {};
    } catch (e) { return {}; }
  }
  function saveMastery() {
    try {
      const existing = loadMastery();
      Object.assign(existing, state.mastery);
      // Respect deletions for this degree
      Object.keys(existing).forEach(k => {
        if (k.startsWith(DEG_ID + '::') && !state.mastery[k]) delete existing[k];
      });
      localStorage.setItem(MASTERY_KEY, JSON.stringify({ mastered: existing, updated: new Date().toISOString() }));
    } catch (e) {}
  }
  function loadReflection() {
    try { return localStorage.getItem(REFLECT_KEY) || ''; } catch (e) { return ''; }
  }
  function saveReflection(v) {
    try { localStorage.setItem(REFLECT_KEY, v); return true; } catch (e) { return false; }
  }
  function showToast(msg, ms) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), ms || 2400);
  }
  function copyText(text) {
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
    return ok;
  }
  function isMobileLayout() {
    return Boolean(window.matchMedia && window.matchMedia('(max-width: 860px)').matches);
  }
  function setLiveDate() {
    const el = document.getElementById('live-date');
    if (el) el.textContent = 'Today · ' + new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).toUpperCase();
  }

  /* ===== Populate Rail & Mobile Nav dynamically ===== */
  function buildNav() {
    const termCountStr = TERMS.length ? `01—${String(TERMS.length).padStart(2, '0')}` : '—';
    const navHtml = `
      <div class="rail-label"><span>Record</span><span>00</span></div>
      <button class="tab" role="tab" id="tab-major" data-tab="major" aria-controls="app" aria-selected="true" tabindex="0">
        <span class="tab-idx">00</span><span class="tab-name">Major overview</span><span class="tab-meta">${COMPLETED_COURSES.length} courses</span>
      </button>
      <div class="rail-label"><span>Terms</span><span>${termCountStr}</span></div>
      ${TERMS.map(t => {
        const bm = termBadgeMeta(t);
        return `<button class="tab" role="tab" id="tab-${esc(t.id)}" data-tab="${esc(t.id)}" aria-controls="app" aria-selected="false" tabindex="-1">
          <span class="tab-idx">${esc(t.index)}</span><span class="tab-name">${esc(t.label)}</span><span class="tab-meta ${bm.cls}">${esc(bm.text)}</span>
        </button>`;
      }).join('')}
      <div class="rail-label"><span>Analysis</span><span>A—R</span></div>
      <button class="tab" role="tab" id="tab-insights" data-tab="insights" aria-controls="app" aria-selected="false" tabindex="-1">
        <span class="tab-idx">A</span><span class="tab-name">Performance analysis</span><span class="tab-meta">Audit</span>
      </button>
      <button class="tab" role="tab" id="tab-recall" data-tab="recall" aria-controls="app" aria-selected="false" tabindex="-1">
        <span class="tab-idx">R</span><span class="tab-name">Recall laboratory</span><span class="tab-meta">${TOTAL_RECALL_CARDS}</span>
      </button>`;
    if (tabbar) tabbar.innerHTML = navHtml;

    const mSel = document.getElementById('mobile-nav-select');
    if (mSel) {
      mSel.innerHTML = [
        '<option value="major">00 · Major overview</option>',
        ...TERMS.map(t => `<option value="${esc(t.id)}">${esc(t.index)} · ${esc(t.label)}${t.status === 'Planned' ? ' (Plan)' : ''}</option>`),
        '<option value="insights">A · Analysis</option>',
        '<option value="recall">R · Recall lab</option>'
      ].join('');
    }

    const railFoot = document.getElementById('rail-foot');
    if (railFoot) {
      const pm = META.primaryMetric || { label: 'Completed', value: String(COMPLETED_COURSES.length), suffix: 'courses' };
      const totalUnits = META.completedUnits != null ? META.completedUnits : COMPLETED_COURSES.reduce((s, c) => s + (Number(c.units) || 0), 0);
      railFoot.innerHTML = `
        <div class="rail-gpa"><span>${esc(pm.label)}</span><strong>${esc(pm.value)}</strong></div>
        <div class="rail-rule"></div>
        <div class="rail-facts">
          <span>${fmtUnits(totalUnits)} ${esc(UNIT_LABEL)}</span>
          <span>${COMPLETED_COURSES.length} courses</span>
          <span>${TERMS.length} terms</span>
        </div>
        <div class="rail-status"><i></i> ${esc(META.scaleLabel || 'Local record')} · ${esc(META.asOf || '')}</div>`;
    }
  }

  /* ===== Charts ===== */
  function assessmentMixBar(course) {
    const mix = course.mix || [];
    if (!mix.length) return '';
    const segments = mix.map(m => `<span style="width:${m.value}%;background:${(MIX[m.cat] || {}).color || course.color}" title="${esc(m.label)} · ${m.value}%"></span>`).join('');
    const legend = mix.map(m => `<span><i style="background:${(MIX[m.cat] || {}).color || course.color}"></i>${esc(m.label)} <b>${fmtNum(m.value, 1)}%</b></span>`).join('');
    return `<div class="mix-bar" role="img" aria-label="Assessment mix for ${esc(course.code)}">${segments}</div><div class="mix-legend">${legend}</div>`;
  }

  function trajectorySvg(terms, metricMode) {
    // metricMode: 'mean' (0-100) or 'gpa' (0-scaleMax)
    const valid = terms.filter(t => metricMode === 'mean'
      ? (typeof t.mean === 'number' && Number.isFinite(t.mean))
      : (t.gpa != null && t.gpa !== '' && Number.isFinite(Number(t.gpa))));
    if (valid.length < 2) return '';

    const vals = valid.map(t => Number(metricMode === 'mean' ? t.mean : t.gpa));
    const maxScale = metricMode === 'mean' ? 100 : (SCALE_MAX || Math.max(...vals, 4.0));
    const minVal = Math.min(...vals);
    const padLow = metricMode === 'mean'
      ? Math.max(0, Math.floor((minVal - 4) / 5) * 5)
      : Math.max(0, Math.floor((minVal - 0.35) * 10) / 10);
    const yMin = padLow;
    const yMax = maxScale;
    const span = Math.max(0.1, yMax - yMin);

    const W = 760, H = 264, L = 58, R = 24, T = 30, B = 48;
    const plotW = W - L - R, plotH = H - T - B;
    const x = i => L + (valid.length === 1 ? plotW / 2 : i * plotW / (valid.length - 1));
    const y = val => T + ((yMax - val) / span) * plotH;

    const steps = 4;
    let grid = '';
    for (let s = 0; s <= steps; s++) {
      const v = yMin + (span * s) / steps;
      const lbl = metricMode === 'mean' ? fmtNum(v, 0) : v.toFixed(2);
      grid += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="rgba(23,33,31,${s === steps ? '.22' : '.10'})" stroke-width="1"/><text class="chart-axis-label" x="${L - 9}" y="${y(v) + 3}" text-anchor="end">${lbl}</text>`;
    }

    const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
    const pts = valid.map((t, i) => ({ x: x(i), y: y(vals[i]), v: vals[i], t }));
    const linePath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
    const areaPath = `${linePath} L ${pts[pts.length - 1].x.toFixed(1)} ${T + plotH} L ${pts[0].x.toFixed(1)} ${T + plotH} Z`;
    const avgY = y(avg);

    const points = pts.map((p, i) => {
      const valStr = metricMode === 'mean' ? p.v.toFixed(1) : p.v.toFixed(2);
      const tipVal = metricMode === 'mean' ? `${p.v.toFixed(1)} / 100` : `${p.v.toFixed(2)} / ${maxScale}`;
      const anchor = i === 0 ? 'start' : i === pts.length - 1 ? 'end' : 'middle';
      return `<g class="traj-node" data-goto="${esc(p.t.id)}" tabindex="0" role="button" aria-label="${esc(p.t.label)} — ${tipVal}" data-tip-title="${esc(p.t.label)} · ${esc(p.t.theme || '')}" data-tip-value="${tipVal}" data-tip-lines="${(p.t.courses || []).length} courses · ${fmtUnits(p.t.units)} ${esc(UNIT_LABEL)}">
        <circle cx="${p.x}" cy="${p.y}" r="17" fill="transparent"/>
        <circle class="traj-focus" cx="${p.x}" cy="${p.y}" r="11" fill="none" stroke="${p.t.accent}" stroke-width="1"/>
        <circle cx="${p.x}" cy="${p.y}" r="6.5" fill="${p.t.accent}" opacity="0.14"/>
        <circle cx="${p.x}" cy="${p.y}" r="4" fill="#faf8f2" stroke="${p.t.accent}" stroke-width="2.2"/>
        <text class="chart-point-label" x="${p.x}" y="${p.y - 12}" text-anchor="${anchor}">${valStr}</text>
      </g>`;
    }).join('');

    const labels = pts.map(p => `<text class="chart-term-label" x="${p.x}" y="${H - 22}" text-anchor="middle">${esc(p.t.nav || p.t.label)}</text><text class="chart-axis-label" x="${p.x}" y="${H - 7}" text-anchor="middle">${esc(p.t.theme || '')}</text>`).join('');
    const avgLbl = metricMode === 'mean' ? `term mean avg ${avg.toFixed(1)}` : `term GPA avg ${avg.toFixed(2)}`;

    return `<svg class="trajectory-chart traj-responsive" viewBox="0 0 ${W} ${H}" role="img" aria-label="Term trajectory chart">
      <defs><linearGradient id="trajFill-${DEG_ID}" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${DEFAULT_ACCENT}" stop-opacity="0.15"/><stop offset="100%" stop-color="${DEFAULT_ACCENT}" stop-opacity="0"/></linearGradient></defs>
      ${grid}
      <path d="${areaPath}" fill="url(#trajFill-${DEG_ID})"/>
      <line x1="${L}" x2="${W - R}" y1="${avgY}" y2="${avgY}" stroke="${DEFAULT_ACCENT}" stroke-width="1" stroke-dasharray="4 4" opacity="0.7"/>
      <text class="chart-mean-label" x="${W - R}" y="${avgY - 6}" text-anchor="end">${avgLbl}</text>
      <path d="${linePath}" fill="none" stroke="#17211f" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
      ${points}
      ${labels}
    </svg>`;
  }

  function gradeDistributionData() {
    const counts = {};
    COMPLETED_COURSES.forEach(c => {
      const g = c.grade || (c.ungraded ? 'Unrecorded' : '—');
      counts[g] = (counts[g] || 0) + 1;
    });
    const order = ['First Class', 'Distinction', 'A+', 'A', 'A-', 'Merit', 'B+', 'B', 'B-', 'C+', 'C', 'C-', 'D+', 'D', 'Pass', 'Capstone', 'Audit', 'Unrecorded', '—'];
    const rank = g => {
      const idx = order.findIndex(x => x.toLowerCase() === String(g).toLowerCase());
      return idx >= 0 ? idx : 99;
    };
    return Object.entries(counts).sort((a, b) => rank(a[0]) - rank(b[0]) || b[1] - a[1]);
  }

  function renderGradeDistribution() {
    const dist = gradeDistributionData();
    const max = Math.max(...dist.map(([, n]) => n), 1);
    return `<div class="bands">${dist.map(([g, n]) => {
      const pct = (n / COMPLETED_COURSES.length * 100) || 0;
      const sample = COMPLETED_COURSES.filter(c => (c.grade || (c.ungraded ? 'Unrecorded' : '—')) === g);
      return `<div class="band-row">
        <div class="band-top"><span><span class="grade-badge ${gradeClass(g, sample[0])}">${esc(g)}</span></span><b>${n}</b><em>${pct.toFixed(1)}% of courses</em></div>
        <div class="band-track"><i style="width:${(n / max * 100).toFixed(1)}%"></i></div>
        <div class="band-chips">${sample.slice(0, 14).map(c => `<button class="mini-course" style="--course:${c.color}" data-course-open="${esc(c.id)}">${esc(c.code || c.shortTitle)}</button>`).join('')}${sample.length > 14 ? `<span class="note-line">+${sample.length - 14} more</span>` : ''}</div>
      </div>`;
    }).join('')}</div>`;
  }

  /* ===== Major Overview ===== */
  function renderMajor() {
    const pm = META.primaryMetric || { label: 'Completed', value: String(COMPLETED_COURSES.length), suffix: 'courses', sub: '' };
    const sm = META.secondaryMetric;
    const totalUnits = META.completedUnits != null ? META.completedUnits : COMPLETED_COURSES.reduce((s, c) => s + (Number(c.units) || 0), 0);
    const totalDeliverables = ALL_COURSES.reduce((s, c) => s + ((c.deliverables || []).length), 0);
    const bookCount = Object.keys(BOOKS).length;

    const termRows = TERMS.map(t => {
      const planned = t.status === 'Planned';
      const bm = termBadgeMeta(t);
      let bar = 60;
      if (typeof t.mean === 'number' && Number.isFinite(t.mean)) bar = Math.max(8, Math.min(100, t.mean));
      else if (t.gpa != null && t.gpa !== '' && Number.isFinite(Number(t.gpa)) && SCALE_MAX) bar = Math.max(8, Math.min(100, Number(t.gpa) / SCALE_MAX * 100));
      else bar = planned ? 0 : 100;
      return `<button class="term-row ${planned ? 'planned' : ''}" data-goto="${esc(t.id)}" style="--c:${t.accent}" aria-label="Open ${esc(t.label)}">
        <span class="tr-idx">${esc(t.index)}</span>
        <span class="tr-main"><b>${esc(t.label)}</b><small>${esc(t.theme || '')} · ${(t.courses || []).length} courses${t.units != null ? ` · ${fmtUnits(t.units)} ${esc(UNIT_LABEL)}` : ''}</small></span>
        <span class="tr-score ${bm.cls}">${esc(bm.text)}</span>
        <span class="tr-bar"><i style="--w:${bar}%"></i></span>
        <span class="tr-arrow" aria-hidden="true">→</span>
      </button>`;
    }).join('');

    const showTrajMode = HAS_TERM_MEAN ? 'mean' : (HAS_TERM_GPA ? 'gpa' : null);
    const trajChart = showTrajMode ? trajectorySvg(TERMS, showTrajMode) : '';
    const honorsHtml = (D.honors && D.honors.length)
      ? `<section class="fig" id="honors">
          <div class="fig-head"><div class="fig-title"><span class="fig-no">HONORS</span><h2>Awards, scholarships &amp; recognition</h2></div><div class="fig-note">Verified from official letters &amp; booklets</div></div>
          <div class="cred-grid">${D.honors.map(h => `<div class="cred-card" style="--c:${DEFAULT_ACCENT}"><div class="cred-kind">${esc(h.year || 'Recognition')}</div><h4>${esc(h.title)}</h4><p>${esc(h.note || '')}</p><div class="cred-meta"><span>${esc(h.issuer || '')}</span></div></div>`).join('')}</div>
        </section>`
      : '';

    const threadsHtml = (D.threads && D.threads.length)
      ? `<section class="fig" id="threads">
          <div class="fig-head"><div class="fig-title"><span class="fig-no">THREADS</span><h2>Intellectual threads</h2></div><div class="fig-note">Cross-term thematic progression</div></div>
          <div class="evolution-grid">${D.threads.map(th => `<div class="evo-card" style="--c:${th.color || DEFAULT_ACCENT}">
            <h4>${esc(th.title)}</h4>
            <p>${esc(th.note || '')}</p>
            <div class="evo-steps">${(th.steps || []).map(st => `<span class="tag">${esc(st)}</span>`).join('')}</div>
          </div>`).join('')}</div>
        </section>`
      : '';

    const progressHtml = (META.degreeUnits && totalUnits)
      ? `<div class="cp-progress">
          <div class="cp-progress-label"><span>${esc(UNIT_LABEL)} recorded</span><b>${fmtUnits(totalUnits)} / ${fmtUnits(META.degreeUnits)}</b></div>
          <div class="cp-bar"><i class="done" style="width:${Math.min(100, totalUnits / META.degreeUnits * 100)}%"></i></div>
        </div>`
      : '';

    return `<div class="view program-view">
      <section class="cover">
        <div class="cover-main">
          <div class="eyebrow">${esc(META.coverEyebrow || `PROGRAM DOSSIER · ${META.school}`)}</div>
          <h1>${esc(META.coverHeadline || META.program)}<br><em>${esc(META.coverHeadlineAccent || META.period)}</em></h1>
          <p class="cover-lede">${esc(META.coverLede || `${META.student}'s ${META.program} at ${META.school} (${META.period}).`)}</p>
          <div class="cover-actions">
            <button class="btn btn-dark" data-goto="insights">Open performance analysis <span aria-hidden="true">→</span></button>
            <button class="btn" data-goto="recall">Recall laboratory <span aria-hidden="true">✦</span></button>
          </div>
          <dl class="cover-meta">
            <div><dt>Student</dt><dd>${esc(META.student || 'Zedric Cheung')}</dd></div>
            <div><dt>Institution</dt><dd>${esc(META.school || '')}</dd></div>
            <div><dt>Period</dt><dd>${esc(META.period || '')} · ${TERMS.length} terms</dd></div>
            <div><dt>Scale</dt><dd>${esc(META.scaleLabel || 'Archive record')}</dd></div>
          </dl>
        </div>
        <aside class="cover-panel">
          <div class="cp-head"><span>RECORD SUMMARY</span><span>AUDIT · ${esc(META.asOf || '2026')}</span></div>
          <div class="cp-gpa">
            <div class="cp-number" style="font-size:${String(pm.value).length > 5 ? 'clamp(2.2rem,3.4vw,2.8rem)' : 'clamp(3rem,4.6vw,4rem)'}">${esc(pm.value)}</div>
            <div class="cp-label"><b>${esc(pm.label)}</b><span>${esc(pm.suffix || '')}${pm.sub ? ' · ' + esc(pm.sub) : ''}</span></div>
          </div>
          <div class="cp-grid">
            <div class="cp-cell"><span>Courses</span><strong>${COMPLETED_COURSES.length}</strong><em>${TERMS.length} terms archived</em></div>
            <div class="cp-cell"><span>${esc(UNIT_LABEL)}</span><strong>${fmtUnits(totalUnits)}</strong><em>${sm ? esc(sm.sub || '') : 'recorded locally'}</em></div>
            <div class="cp-cell"><span>Field notes</span><strong>${bookCount}</strong><em>courses with chapters</em></div>
            <div class="cp-cell"><span>Recall cards</span><strong>${TOTAL_RECALL_CARDS}</strong><em>${totalDeliverables} files linked</em></div>
          </div>
          ${progressHtml}
          <div class="cp-foot">${esc(META.provenance || 'Compiled strictly from verified local academic records. Unrecorded values are never fabricated.')}</div>
        </aside>
      </section>

      <nav class="dossier-toc" aria-label="Sections in this dossier">
        <span class="eyebrow">IN THIS DOSSIER</span>
        <div class="toc-links">
          <button data-scroll="trajectory"><i>01</i>Terms</button>
          <button data-scroll="matrix"><i>02</i>Matrix</button>
          <button data-scroll="register"><i>03</i>Register</button>
          ${threadsHtml ? '<button data-scroll="threads"><i>04</i>Threads</button>' : ''}
          ${honorsHtml ? '<button data-scroll="honors"><i>05</i>Honors</button>' : ''}
          <button data-scroll="marginalia"><i>06</i>Marginalia</button>
        </div>
      </nav>

      <section class="fig" id="trajectory" style="margin-top:18px">
        <div class="fig-head">
          <div class="fig-title"><span class="fig-no">FIG. 01</span><h2>${trajChart ? (showTrajMode === 'mean' ? 'Term mean trajectory' : 'Term GPA trajectory') : 'Term sequence &amp; load'}</h2></div>
          <div class="fig-note">${esc(META.scaleLabel || '')} · select a term to inspect its courses</div>
        </div>
        <div class="${trajChart ? 'outcomes-layout' : ''}">
          ${trajChart ? `<div class="traj-wrap"><div class="chart-tip" id="traj-tip" role="status" aria-hidden="true"></div>${trajChart}</div>` : ''}
          <div class="term-index" style="${trajChart ? '' : 'border-left:0;padding-left:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:0 18px'}">${termRows}</div>
        </div>
      </section>

      ${THEMES.length ? `<section class="fig" id="matrix">
        <div class="fig-head">
          <div class="fig-title"><span class="fig-no">FIG. 02</span><h2>Curriculum matrix</h2></div>
          <div class="fig-note">${ALL_COURSES.length} courses across ${THEMES.length} themes · click a domain to focus</div>
        </div>
        ${renderCurriculumMatrix()}
      </section>` : ''}

      <section class="fig register-fig" id="register">
        <div class="fig-head">
          <div class="fig-title"><span class="fig-no">FIG. 03</span><h2>Course register</h2></div>
          <div class="fig-note">${COMPLETED_COURSES.length} courses · search, filter, sort</div>
        </div>
        <div class="register-tools">
          <div class="search-box">
            <svg class="icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><circle cx="7" cy="7" r="4.5"/><path d="m10.5 10.5 3 3"/></svg>
            <input id="atlas-search" type="search" placeholder="Search code, title, instructor, tag…" value="${esc(state.atlasQuery)}" aria-label="Search courses">
          </div>
          <div class="filter-set" role="group" aria-label="Filter by domain">
            <button class="chip ${state.atlasTheme === 'all' ? 'active' : ''}" data-atlas-theme="all">All ${COMPLETED_COURSES.length}</button>
            ${THEMES.map(t => `<button class="chip ${state.atlasTheme === t.id ? 'active' : ''}" data-atlas-theme="${esc(t.id)}"><i class="chip-dot" style="background:${t.color}"></i>${esc(t.label)}</button>`).join('')}
          </div>
        </div>
        <div class="table-scroll">
          <table class="register">
            <thead><tr>
              <th>#</th>
              <th>${sortButton('Course', 'title')}</th>
              <th>${sortButton('Term', 'term')}</th>
              <th>${sortButton(UNIT_LABEL, 'units')}</th>
              <th>Assessment / source</th>
              <th>${sortButton(HAS_NUMERIC_SCORES ? 'Score' : (HAS_GPA_POINTS ? 'GP' : 'Status'), 'score')}</th>
              <th>${sortButton('Grade', 'grade')}</th>
              <th></th>
            </tr></thead>
            <tbody id="atlas-body">${renderAtlasRows()}</tbody>
          </table>
        </div>
        <div class="register-foot"><span id="atlas-count">${atlasFilteredCourses().length} / ${COMPLETED_COURSES.length} courses</span><span>Click any row to open its full dossier &amp; field notes.</span></div>
      </section>

      ${threadsHtml}
      ${honorsHtml}

      <section class="reflection" id="marginalia">
        <div class="reflection-copy">
          <div class="eyebrow">MARGINALIA · NOTE TO FUTURE SELF</div>
          <h2>What stayed with you from ${esc(META.shortName || META.program)}?</h2>
          <p>Stored locally in this browser’s localStorage under this degree archive.</p>
        </div>
        <div class="reflection-field">
          <textarea id="reflection" placeholder="Key takeaways, turning points, or concepts to revisit…" aria-label="Personal reflection note">${esc(loadReflection())}</textarea>
          <div class="reflection-meta"><span class="save-state ${loadReflection() ? '' : 'idle'}" id="reflect-status">${loadReflection() ? 'Saved locally on this device' : 'Saved locally as you type'}</span><span id="reflect-count">${loadReflection().length} characters</span></div>
        </div>
      </section>
    </div>`;
  }

  function renderCurriculumMatrix() {
    const cells = {};
    ALL_COURSES.forEach(c => {
      const key = `${themeIdFor(c)}::${c.term}`;
      (cells[key] = cells[key] || []).push(c);
    });
    const toolbar = `<div class="mx-toolbar">
      <span class="mx-toolbar-label">FOCUS DOMAIN</span>
      <div class="mx-filters">
        <button class="chip ${state.mxTheme === 'all' ? 'active' : ''}" data-mx-theme="all">All ${THEMES.length} domains</button>
        ${THEMES.map(th => `<button class="chip ${state.mxTheme === th.id ? 'active' : ''}" data-mx-theme="${esc(th.id)}"><i class="chip-dot" style="background:${th.color}"></i>${esc(th.label)}</button>`).join('')}
      </div>
    </div>`;
    const colsStyle = `grid-template-columns: 152px repeat(${TERMS.length}, minmax(122px, 1fr)); min-width: ${Math.max(760, 152 + TERMS.length * 124)}px;`;
    const head = `<div class="mx-head mx-corner">Domain \\ Term</div>` + TERMS.map(t => {
      const bm = termBadgeMeta(t);
      return `<button class="mx-head mx-term" style="--c:${t.accent}" data-goto="${esc(t.id)}"><b>${esc(t.nav || t.label)}</b><span>${esc(t.index)} / ${esc(bm.text)} →</span></button>`;
    }).join('');
    const rows = THEMES.map(th => {
      const all = ALL_COURSES.filter(c => themeIdFor(c) === th.id);
      const active = state.mxTheme === 'all' || state.mxTheme === th.id;
      const label = `<div class="mx-rowlabel ${active ? 'active' : ''}" data-mx-row="${esc(th.id)}" style="--c:${th.color}"><span><i></i>${esc(th.label)}</span><small>${all.length} courses</small></div>`;
      const tds = TERMS.map(t => {
        const list = cells[`${th.id}::${t.id}`] || [];
        if (!list.length) return `<div data-mx-row="${esc(th.id)}" class="mx-cell empty ${active ? 'active' : ''}">—</div>`;
        return `<div data-mx-row="${esc(th.id)}" class="mx-cell ${active ? 'active' : ''}">${list.map(c => {
          const badge = c.planned ? 'PLAN' : (typeof c.score === 'number' ? fmtNum(c.score, 0) : (c.grade || ''));
          return `<button class="mx-course ${c.planned ? 'planned' : ''}" style="--course:${c.color}" data-course-open="${esc(c.id)}"><span class="mx-code">${esc(c.code || c.shortTitle)}<b>${esc(badge)}</b></span><span class="mx-name">${esc(c.shortTitle || c.title)}</span></button>`;
        }).join('')}</div>`;
      }).join('');
      return label + tds;
    }).join('');
    return `${toolbar}<div class="matrix-scroll"><div class="matrix ${state.mxTheme !== 'all' ? 'has-focus' : ''}" style="${colsStyle}">${head}${rows}</div></div>`;
  }

  function sortButton(label, key) {
    const active = state.registerSort.key === key;
    const arrow = active ? (state.registerSort.dir === 'asc' ? '↑' : '↓') : '↕';
    return `<button class="sort-btn ${active ? 'active' : ''}" data-sort="${key}" aria-pressed="${active}">${esc(label)} <span>${arrow}</span></button>`;
  }

  function atlasFilteredCourses() {
    const q = state.atlasQuery.trim().toLowerCase();
    const list = COMPLETED_COURSES.filter(c => {
      if (state.atlasTheme !== 'all' && themeIdFor(c) !== state.atlasTheme) return false;
      if (!q) return true;
      return [c.code, c.title, c.shortTitle, c.instructor, c.summary, c.grade, (c.tags || []).join(' '), termOf(c).label].join(' ').toLowerCase().includes(q);
    });
    const { key, dir } = state.registerSort;
    const m = dir === 'desc' ? -1 : 1;
    const termOrder = Object.fromEntries(TERMS.map((t, i) => [t.id, i]));
    const scoreVal = c => {
      if (typeof c.score === 'number') return c.score;
      if (typeof c.gradePoints === 'number') return c.gradePoints;
      return -1;
    };
    list.sort((a, b) => {
      if (key === 'title') return m * String(a.title).localeCompare(String(b.title));
      if (key === 'term') return m * ((termOrder[a.term] || 0) - (termOrder[b.term] || 0));
      if (key === 'units') return m * ((Number(a.units) || 0) - (Number(b.units) || 0));
      if (key === 'score') return m * (scoreVal(a) - scoreVal(b));
      if (key === 'grade') return m * String(a.grade || '').localeCompare(String(b.grade || ''));
      return 0;
    });
    return list;
  }

  function renderAtlasRows() {
    const list = atlasFilteredCourses();
    if (!list.length) return '<tr><td colspan="8" class="empty-row">No courses match that filter.</td></tr>';
    return list.map((c, i) => {
      const t = termOf(c);
      const sc = formatCourseScore(c);
      return `<tr data-course-open="${esc(c.id)}" style="--course:${c.color}">
        <td class="reg-idx">${String(i + 1).padStart(2, '0')}</td>
        <td><div class="reg-course"><i></i><div><span class="reg-code">${esc(c.code || '')}</span><span class="reg-title">${esc(c.title)}</span></div></div></td>
        <td><span class="reg-term">${esc(t.label)}<small>${esc(t.theme || '')}</small></span></td>
        <td>${fmtUnits(c.units)}</td>
        <td><span class="reg-assess">${esc(c.assessment || 'Materials archived')}</span></td>
        <td class="reg-score">${esc(sc.main)}<small style="color:var(--muted);font-weight:400">${esc(sc.sub)}</small></td>
        <td><span class="grade-badge ${gradeClass(c.grade, c)}">${esc(c.grade || (c.ungraded ? 'Unrecorded' : '—'))}</span></td>
        <td class="reg-actions"><button class="reg-open" data-course-open="${esc(c.id)}" aria-label="Open ${esc(c.code)}">→</button></td>
      </tr>`;
    }).join('');
  }

  function updateAtlasDom() {
    const body = document.getElementById('atlas-body');
    if (body) body.innerHTML = renderAtlasRows();
    const count = document.getElementById('atlas-count');
    if (count) count.textContent = `${atlasFilteredCourses().length} / ${COMPLETED_COURSES.length} courses`;
    document.querySelectorAll('[data-atlas-theme]').forEach(b => b.classList.toggle('active', b.dataset.atlasTheme === state.atlasTheme));
  }

  /* ===== Term View ===== */
  function renderTerm(term) {
    const planned = term.status === 'Planned';
    const courses = (term.courses || []).map(id => COURSES[id]).filter(Boolean);
    const hasMean = typeof term.mean === 'number' && Number.isFinite(term.mean);
    const hasGpa = term.gpa != null && term.gpa !== '' && Number.isFinite(Number(term.gpa));
    const kicker = hasMean ? 'TERM MEAN / 100' : (hasGpa ? `TERM GPA / ${SCALE_MAX || ''}` : 'TERM STATUS');
    const bigVal = planned ? 'PLAN' : (hasMean ? fmtNum(term.mean, 1) : (hasGpa ? fmtGpa(term.gpa) : `${courses.length} c.`));
    const subVal = `${courses.length} course${courses.length === 1 ? '' : 's'}${term.units != null ? ` · ${fmtUnits(term.units)} ${UNIT_LABEL}` : ''}`;

    const courseBars = courses.map(c => {
      const sc = formatCourseScore(c);
      let w = 100;
      if (typeof c.score === 'number') w = Math.max(4, Math.min(100, c.score));
      else if (typeof c.gradePoints === 'number' && SCALE_MAX) w = Math.max(4, Math.min(100, c.gradePoints / SCALE_MAX * 100));
      return `<div class="trc-row" style="--c:${c.color}"><span class="trc-code">${esc(c.code || c.shortTitle)}</span><span class="trc-bar"><i style="width:${w}%"></i></span><b>${esc(c.grade || sc.main)}</b></div>`;
    }).join('');

    return `<div class="view term-view">
      <header class="term-cover">
        <div class="term-cover-main">
          <div class="term-kicker"><span class="eyebrow">TERM ${esc(term.index)} / ${String(TERMS.length).padStart(2, '0')} · ${esc((term.date || '').toUpperCase())}</span><span class="pill ${planned ? '' : 'good'}">${esc(term.status || 'Complete')}</span></div>
          <h1>${esc(term.label)}</h1>
          <div class="term-theme">${esc(term.theme || '')}</div>
          <p class="term-tagline">${esc(term.tagline || '')}</p>
          <div class="term-meta-row">
            ${term.units != null ? `<span class="pill">${fmtUnits(term.units)} ${esc(UNIT_LABEL)}</span>` : ''}
            <span class="pill">${courses.length} courses</span>
            <span class="pill accent">${esc(META.scaleLabel || 'Archive')}</span>
          </div>
        </div>
        <aside class="term-result ${planned ? 'plan-result' : ''}" style="--c:${term.accent}">
          <div class="tr-kicker">${esc(kicker)}</div>
          <div class="tr-value ${planned ? 'plan' : ''}">${esc(bigVal)}</div>
          <div class="tr-sub">${esc(subVal)}</div>
          <div class="tr-course-list">${courseBars}</div>
        </aside>
      </header>

      <div class="term-brief-grid">
        <section class="panel brief-panel" style="grid-column:1 / -1">
          <div class="subhead">Term synthesis</div>
          <p class="brief-text">${esc(term.read || '')}</p>
          ${term.insight ? `<div class="insight-box"><span>SIGNAL</span><p>${esc(term.insight)}</p></div>` : ''}
        </section>
      </div>

      <div class="records-head">
        <div><div class="eyebrow">COURSE DOSSIERS</div><h2>${courses.length} course record${courses.length === 1 ? '' : 's'}.</h2></div>
        <p>Switch tabs inside each dossier to inspect overview, assessment provenance, recall anchors, and verified deliverable links.</p>
      </div>
      <div class="course-records">${courses.map((c, i) => renderCourseRecord(c, term, i)).join('')}</div>
      ${renderTermLedger(term)}
    </div>`;
  }

  function renderCourseRecord(c, term, index) {
    const planned = Boolean(c.planned);
    const book = getBook(c);
    const sc = formatCourseScore(c);
    const hasRecall = !planned && c.recall && c.recall.length > 0;
    const scoreBlock = planned
      ? `<div class="cr-result plan"><strong>PLAN</strong><span>${esc(term.label)}</span></div>`
      : `<div class="cr-result"><strong>${esc(sc.main)}</strong>${sc.sub ? `<span>${esc(sc.sub)}</span>` : ''}<span class="grade-badge ${gradeClass(c.grade, c)}">${esc(c.grade || (c.ungraded ? 'Unrecorded' : '—'))}</span></div>`;

    const tags = `<div class="tag-row">${(c.tags || []).map(t => `<span class="tag">${esc(t)}</span>`).join('')}</div>`;
    const chars = `<ul class="char-list">${(c.characteristics || []).map(x => `<li>${esc(x)}</li>`).join('')}</ul>`;
    const moduleList = c.moduleNames && c.moduleNames.length
      ? `<ol class="module-list">${c.moduleNames.map(m => `<li>${esc(m)}</li>`).join('')}</ol>`
      : `<div class="empty-note">Module outline not separately enumerated locally.</div>`;
    const evidence = c.deliverables && c.deliverables.length
      ? `<div class="evidence-list">${c.deliverables.map(d => renderDeliverableHtml(d, false)).join('')}</div>`
      : `<div class="empty-note">No direct deliverable links listed.</div>`;
    const recallPreview = hasRecall
      ? `<div class="recall-mini-list">${c.recall.slice(0, 2).map(r => `<details class="recall-mini"><summary><span>${esc(r.q)}</span><span class="qa-tag">${esc(r.type || 'concept')}</span></summary><p>${esc(r.a)}</p></details>`).join('')}</div><div class="cr-panel-action"><button class="link-btn" data-action="recall-course" data-course="${esc(c.id)}">Study all ${c.recall.length} recall anchors in Recall Lab →</button></div>`
      : `<div class="empty-note">No recall cards attached.</div>`;

    const tabs = [
      { id: 'overview', label: 'Overview' },
      { id: 'assessment', label: 'Assessment' },
      ...(hasRecall ? [{ id: 'recall', label: `Recall ${c.recall.length}` }] : []),
      { id: 'evidence', label: `Evidence ${(c.deliverables || []).length}` }
    ];
    const tabBtns = tabs.map((t, i) => `<button class="cr-tab ${i === 0 ? 'active' : ''}" data-record-tab="${t.id}" role="tab" aria-selected="${i === 0}">${esc(t.label)}</button>`).join('');
    const panel = (id, active, content) => `<div class="cr-panel ${active ? 'active' : ''}" data-record-panel="${id}" ${active ? '' : 'hidden'}>${content}</div>`;

    const assessStats = `<div class="cr-stat-row">
      <div><span>Result</span><b>${esc(c.grade || sc.main)}</b><small>${esc(c.gradeNote || (typeof c.gradePoints === 'number' ? `${c.gradePoints.toFixed(1)} grade points` : META.scaleLabel || ''))}</small></div>
      <div><span>${esc(UNIT_LABEL)}</span><b>${fmtUnits(c.units)}</b><small>${c.modules ? `${c.modules} modules / lectures` : (c.category || 'course')}</small></div>
      <div><span>Applied share</span><b>${(c.mix && c.mix.length) ? `${appliedShare(c)}%` : '—'}</b><small>${(c.mix && c.mix.length) ? 'from verified weights' : 'weights unlisted'}</small></div>
    </div>`;

    return `<article class="course-record ${planned ? 'planned' : ''}" style="--course:${c.color}">
      <aside class="cr-side">
        <div class="cr-side-top"><span class="cr-num">${esc(term.index)}.${index + 1}</span><span class="cr-code">${esc(c.code || '')}</span></div>
        ${scoreBlock}
        <dl class="cr-facts">
          <div><dt>Instructor</dt><dd>${esc(c.instructor || 'Not listed locally')}</dd></div>
          <div><dt>${esc(UNIT_LABEL)} / type</dt><dd>${fmtUnits(c.units)} · ${esc(c.category || 'course')}</dd></div>
        </dl>
        ${tags}
        <div class="cr-actions">
          <button class="btn btn-small btn-dark" data-course-open="${esc(c.id)}">${book ? 'Field notes' : 'Open dossier'} →</button>
          ${renderFolderBtn(c.folder, 'Folder ↗')}
        </div>
      </aside>
      <div class="cr-content">
        <h3 class="cr-title">${esc(c.title)}</h3>
        ${c.gradeNote ? `<div class="code-note">${esc(c.gradeNote)}</div>` : ''}
        <p class="cr-summary">${esc(c.summary || '')}</p>
        <div class="cr-tabs" role="tablist">${tabBtns}</div>
        ${panel('overview', true, `${c.signature ? `<div class="cr-signature"><span>SIGNATURE IDEA</span>${esc(c.signature)}</div>` : ''}<div class="subhead">Key characteristics</div>${chars}`)}
        ${panel('assessment', false, `${assessStats}${assessmentMixBar(c)}<div class="assessment-line">${esc(c.assessment || 'Assessment details not recorded locally.')}</div>${c.assessmentNote ? `<div class="assessment-note">${esc(c.assessmentNote)}</div>` : ''}`)}
        ${hasRecall ? panel('recall', false, recallPreview) : ''}
        ${panel('evidence', false, `<div class="cr-grid"><div class="cr-col"><div class="subhead">Topics / modules</div>${moduleList}</div><div class="cr-col cr-col-side"><div class="subhead">Deliverables · ${(c.deliverables || []).length}</div>${evidence}</div></div>`)}
        <div class="cr-footer"><span class="note-line">${book ? `${(book.chapters || []).length} field-note chapters on file` : 'Course materials indexed locally'}</span></div>
      </div>
    </article>`;
  }

  function renderTermLedger(term) {
    const list = term.nonPerfectList || [];
    if (!list.length) return '';
    return `<section class="panel ledger-section">
      <div class="ledger-head"><div><div class="subhead">Component breakdown</div><h3>${list.length} recorded component${list.length === 1 ? '' : 's'} below 100</h3></div></div>
      <div class="table-scroll"><table class="ledger">
        <thead><tr><th>Course</th><th>Component</th><th>Date</th><th>Weight</th><th>Score</th><th>Points lost</th></tr></thead>
        <tbody>${list.map(x => {
          const c = COURSES[x.course];
          const lost = (100 - x.score) * x.weight / 100;
          return `<tr><td><span class="ledger-code" style="--c:${c ? c.color : DEFAULT_ACCENT}">${esc(c ? c.code : x.course)}</span></td><td>${esc(x.label)}</td><td class="ledger-muted">${esc(x.date || '')}</td><td class="ledger-muted">${fmtNum(x.weight, 1)}%</td><td class="ledger-score">${fmtNum(x.score, 1)}</td><td class="ledger-lost">−${lost.toFixed(1)}</td></tr>`;
        }).join('')}</tbody>
      </table></div>
    </section>`;
  }

  /* ===== Upgraded 12-Module Performance Analysis View (MAS-E Depth) ===== */
  function parseClassAvg(c) {
    const m = String(c.gradeNote || '').match(/Class avg:\s*(\d+(?:\.\d+)?)/i);
    return m ? Number(m[1]) : null;
  }
  function isTopTierCourse(c) {
    if (typeof c.score === 'number') return c.score >= 70;
    if (typeof c.gradePoints === 'number') return c.gradePoints >= 4.0;
    return false;
  }
  function outcomeNum(c) {
    if (typeof c.score === 'number' && Number.isFinite(c.score)) return c.score;
    if (typeof c.gradePoints === 'number' && Number.isFinite(c.gradePoints)) return c.gradePoints;
    return null;
  }
  function normCatGroup(c) {
    const cat = String(c.category || '').toLowerCase();
    if (cat === 'core') return 'Core';
    if (cat === 'project' || cat === 'capstone') return 'Project / Capstone';
    if (cat === 'elective') return 'Elective';
    return 'Other / Lang / CC';
  }
  const CAT_GROUPS = ['Core', 'Elective', 'Project / Capstone', 'Other / Lang / CC'];
  const ASSESSED_COURSES = COMPLETED_COURSES.filter(c => outcomeNum(c) !== null);
  const UNIT_WEIGHTED_METRIC = list => {
    const graded = list.filter(c => outcomeNum(c) !== null);
    if (!graded.length) return { val: null, units: 0, n: 0, label: '—' };
    const useUnits = graded.every(c => typeof c.units === 'number' && c.units > 0);
    const wSum = useUnits ? graded.reduce((s, c) => s + outcomeNum(c) * c.units, 0) : graded.reduce((s, c) => s + outcomeNum(c), 0);
    const wTot = useUnits ? graded.reduce((s, c) => s + c.units, 0) : graded.length;
    const val = wSum / (wTot || 1);
    const label = HAS_NUMERIC_SCORES ? `${val.toFixed(2)}%` : `${val.toFixed(2)} GP`;
    return { val, units: graded.reduce((s, c) => s + (Number(c.units) || 0), 0), n: graded.length, label };
  };
  const BASE_METRIC = UNIT_WEIGHTED_METRIC(ASSESSED_COURSES);
  const TOP_TIER_COURSES = ASSESSED_COURSES.filter(isTopTierCourse);
  const BELOW_MEAN_COURSES = ASSESSED_COURSES.filter(c => BASE_METRIC.val !== null && outcomeNum(c) < BASE_METRIC.val);

  function anParetoHtml() {
    const ranked = [...ASSESSED_COURSES].sort((a, b) => (outcomeNum(b) || 0) - (outcomeNum(a) || 0));
    const maxV = HAS_NUMERIC_SCORES ? 100 : (SCALE_MAX || 4.3);
    const top12 = ranked.length > 16 ? ranked.slice(0, 12).concat(ranked.slice(-4)) : ranked;
    return top12.map(c => {
      const v = outcomeNum(c);
      const pct = Math.max(4, Math.min(100, (v / maxV) * 100));
      const isLow = (DEG_ID === 'mfin' && c.id === 'mfin21') || (BASE_METRIC.val !== null && v < BASE_METRIC.val - (HAS_NUMERIC_SCORES ? 7 : 0.6));
      return `<button class="pareto-row" type="button" data-course-open="${esc(c.id)}" title="Open ${esc(c.code)} dossier">
        <span class="pareto-code" style="width:auto;min-width:58px">${esc(c.code || c.shortTitle)}</span>
        <div class="pareto-track"><i style="width:${pct.toFixed(1)}%;background:${isLow ? '#bf4d31' : (isTopTierCourse(c) ? '#17211f' : c.color)}"></i></div>
        <b class="pareto-val">${HAS_NUMERIC_SCORES ? `${fmtNum(v, 0)}%` : `${v.toFixed(1)}`}</b>
      </button>`;
    }).join('');
  }

  function anOutlierHtml() {
    if (DEG_ID === 'mfin') {
      const withAvg = ASSESSED_COURSES.map(c => ({ c, avg: parseClassAvg(c), delta: parseClassAvg(c) !== null ? c.score - parseClassAvg(c) : 0 })).sort((a, b) => b.delta - a.delta);
      const top = withAvg.slice(0, 4);
      const bot = withAvg.slice(-3);
      return `<h3>Alpha vs. class average — and one outlier.</h3>
        <p><strong>MFIN26 Group Consulting Project</strong> leads at <strong>80/100 (+8 vs class avg 72)</strong>; <strong>MFIN6</strong> (+7) and <strong>MFIN29</strong> (+7) follow. At the tail, <strong>MFIN21</strong> (32/100, −37 vs avg 69) accounts for most of the gap between actual (66.7%) and ex-outlier weighted mean (<strong>68.24%</strong>).</p>
        <div class="item-list">${top.concat(bot).map(x => `<button class="item-row" type="button" data-course-open="${esc(x.c.id)}" style="grid-template-columns:minmax(0,1fr) 56px 56px">
          <span class="item-label"><b>${esc(x.c.code)}</b> · ${esc(x.c.shortTitle)}</span>
          <span class="item-weight">${x.c.score}% vs ${x.avg ?? '—'}</span>
          <b style="text-align:right"><span class="delta-pill ${x.delta > 0 ? 'pos' : x.delta < 0 ? 'neg' : 'zero'}">${x.delta > 0 ? '+' : ''}${x.delta.toFixed(0)}</span></b>
        </button>`).join('')}</div>`;
    }
    if (DEG_ID === 'beconfin') {
      const y3s1 = TERM_BY_ID['y3-s1'], y2s1 = TERM_BY_ID['y2-s1'];
      const termsSorted = [...TERMS].filter(t => t.gpa != null).sort((a, b) => Number(b.gpa) - Number(a.gpa));
      return `<h3>Peak in Year 3 vs. the 36-credit overload.</h3>
        <p><strong>Year 3 · Sem 1</strong> peaked at <strong>${Number(y3s1?.gpa || 4.18).toFixed(2)} GPA</strong> (30 cr, 4 A+ &amp; 1 A). The lowest term was <strong>Year 2 · Sem 1</strong> at <strong>${Number(y2s1?.gpa || 3.65).toFixed(2)} GPA</strong> under the heaviest load of the degree (<strong>36 credits / 6 courses</strong>). Zero grades below B across all 32 courses.</p>
        <div class="item-list">${termsSorted.map(t => `<button class="item-row" type="button" data-goto="${esc(t.id)}" style="grid-template-columns:minmax(0,1fr) 62px 58px">
          <span class="item-label"><b>${esc(t.label)}</b> · ${esc(t.theme || '')}</span>
          <span class="item-weight">${t.units} cr</span>
          <b style="text-align:right">${Number(t.gpa).toFixed(2)}</b>
        </button>`).join('')}</div>`;
    }
    if (DEG_ID === 'mdasc') {
      const pf = COMPLETED_COURSES.filter(c => c.ungraded || c.grade === 'Pass');
      const graded = COMPLETED_COURSES.filter(c => typeof c.gradePoints === 'number');
      return `<h3>75% letter-graded, strategic Pass/Fail, and Capstone peak.</h3>
        <p><strong>54 credits</strong> are letter-graded at a self-tracked CGPA of <strong>4.02 / 4.30</strong> (led by <strong>12-cr DASC7600 Capstone A+</strong> &amp; <strong>ICOM6044 A+</strong>). <strong>18 credits</strong> (<code>DASC7011</code>, <code>DASC7104</code>, <code>STAT7102</code>) use Pass/Fail — leaving the GPA shielded on core theory/systems load.</p>
        <div class="item-list">${[...graded].sort((a, b) => b.gradePoints - a.gradePoints).slice(0, 4).concat(pf).map(c => `<button class="item-row" type="button" data-course-open="${esc(c.id)}" style="grid-template-columns:minmax(0,1fr) 54px 58px">
          <span class="item-label"><b>${esc(c.code)}</b> · ${esc(c.shortTitle)}</span>
          <span class="item-weight">${c.units} cr</span>
          <b style="text-align:right"><span class="grade-badge ${gradeClass(c.grade, c)}">${esc(c.grade)}</span></b>
        </button>`).join('')}</div>`;
    }
    return `<h3>Outlier &amp; dispersion highlights.</h3><p>Showing the highest and lowest recorded entries on the native scale.</p>`;
  }

  function anVisualPlotHtml() {
    if (DEG_ID === 'mfin') {
      // Dumbbell SVG: Your Mark vs Class Average across all 16 assessed courses
      const rows = ASSESSED_COURSES.map(c => ({ c, avg: parseClassAvg(c) })).filter(x => x.avg !== null).sort((a, b) => (b.c.score - b.avg) - (a.c.score - a.avg));
      const W = 740, rowH = 21, T = 26, B = 28, L = 76, R = 30;
      const H = T + B + rows.length * rowH;
      const x = v => L + ((v - 25) / 65) * (W - L - R);
      const ticks = [30, 40, 50, 60, 70, 80, 90].map(v => `<line x1="${x(v)}" x2="${x(v)}" y1="${T - 6}" y2="${H - B}" stroke="rgba(23,33,31,.09)"/><text class="chart-axis-label" x="${x(v)}" y="${H - 10}" text-anchor="middle">${v}</text>`).join('');
      const body = rows.map((r, i) => {
        const y = T + i * rowH + rowH / 2;
        const win = r.c.score >= r.avg;
        const col = win ? '#2f6f59' : '#bf4d31';
        return `<g style="cursor:pointer" data-course-open="${esc(r.c.id)}">
          <title>${esc(r.c.code)}: You ${r.c.score}% vs Class Avg ${r.avg}% (${r.c.score - r.avg >= 0 ? '+' : ''}${(r.c.score - r.avg).toFixed(0)})</title>
          <text x="${L - 8}" y="${y + 3}" text-anchor="end" fill="#17211f" font-family="JetBrains Mono, monospace" font-size="8" font-weight="600">${esc(r.c.code)}</text>
          <line x1="${x(r.avg)}" x2="${x(r.c.score)}" y1="${y}" y2="${y}" stroke="${col}" stroke-width="2.2" opacity="0.78"/>
          <circle cx="${x(r.avg)}" cy="${y}" r="3.6" fill="#faf8f2" stroke="#65706a" stroke-width="1.5"/>
          <circle cx="${x(r.c.score)}" cy="${y}" r="4.4" fill="${col}"/>
          <text x="${Math.max(x(r.c.score), x(r.avg)) + 7}" y="${y + 3}" fill="${col}" font-family="JetBrains Mono, monospace" font-size="7.2" font-weight="700">${r.c.score - r.avg >= 0 ? '+' : ''}${(r.c.score - r.avg).toFixed(0)}</text>
        </g>`;
      }).join('');
      return `<div class="dumbbell-wrap"><svg class="dumbbell-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Cambridge MFin Your Mark vs Class Average dumbbell plot">${ticks}${body}</svg></div>
        <div class="chart-scale"><span>Hollow dot = class avg · Filled dot = your mark (green ≥ avg, rust &lt; avg)</span><span>Click any row to open its course dossier</span></div>`;
    }
    // HKU Grade Strip / Dot Plot (toggleable series)
    const seriesKeys = DEG_ID === 'mdasc' ? ['A+', 'A', 'B+', 'Pass'] : ['A+', 'A', 'A-', 'B+', 'B'];
    const yStep = 34, T = 24, B = 28, L = 58, R = 24, W = 700;
    const H = T + B + seriesKeys.length * yStep;
    const legend = seriesKeys.map(g => {
      const n = COMPLETED_COURSES.filter(c => c.grade === g).length;
      const off = Boolean(state.anGradeFilter.hidden[g]);
      return `<button class="legend-btn ${off ? '' : 'active'}" type="button" data-an-grade="${esc(g)}">${esc(g)} <b>${n}</b></button>`;
    }).join('');
    const rows = seriesKeys.map((g, gi) => {
      if (state.anGradeFilter.hidden[g]) return '';
      const y = T + gi * yStep + yStep / 2;
      const list = COMPLETED_COURSES.filter(c => c.grade === g);
      const col = g === 'A+' ? '#17211f' : g === 'A' ? '#24736f' : g === 'A-' ? '#2e668f' : g === 'Pass' ? '#5b5b9e' : '#bf4d31';
      const dots = list.map((c, ci) => {
        const x = L + 22 + ci * Math.min(62, (W - L - R - 40) / Math.max(list.length, 1));
        return `<g style="cursor:pointer" data-course-open="${esc(c.id)}">
          <title>${esc(c.code)} — ${esc(c.title)} (${esc(c.grade)}, ${c.units} cr)</title>
          <circle cx="${x}" cy="${y}" r="8" fill="${col}" stroke="#faf8f2" stroke-width="1.6"/>
          <text x="${x}" y="${y + 16}" text-anchor="middle" fill="#4f5a54" font-family="JetBrains Mono, monospace" font-size="6.4">${esc((c.code || '').replace(/^[A-Z]+/, m => m.slice(0, 1)))}</text>
        </g>`;
      }).join('');
      return `<line x1="${L}" x2="${W - R}" y1="${y}" y2="${y}" stroke="rgba(23,33,31,.12)" stroke-dasharray="2 4"/>
        <text x="10" y="${y + 4}" fill="#17211f" font-family="JetBrains Mono, monospace" font-size="10.5" font-weight="700">${esc(g)}</text>
        <text x="10" y="${y + 14}" fill="#65706a" font-family="JetBrains Mono, monospace" font-size="6.5">n=${list.length}</text>${dots}`;
    }).join('');
    return `<div class="grade-legend">${legend}</div>
      <div class="dumbbell-wrap"><svg class="dumbbell-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Grade distribution interactive plot">${rows}</svg></div>
      <div class="chart-scale"><span>Toggle any grade band above · click any dot to open its course dossier</span><span>${DEG_ID === 'mdasc' ? '54 letter-graded cr + 18 Pass/Fail cr' : 'All 32 courses · HKU 4.3 GPA scale'}</span></div>`;
  }

  function anTermDiagHtml() {
    const maxUnits = Math.max(...TERMS.map(t => Number(t.units) || 0), 1);
    return TERMS.map(t => {
      const list = (t.courses || []).map(id => COURSES[id]).filter(Boolean);
      const assessed = list.filter(c => outcomeNum(c) !== null);
      const topShare = assessed.length ? (assessed.filter(isTopTierCourse).length / assessed.length * 100) : 0;
      const metric = typeof t.mean === 'number' ? `${t.mean.toFixed(1)}%` : (t.gpa != null ? `${Number(t.gpa).toFixed(2)}` : 'P/F');
      const loadBlocks = Math.min(6, Math.max(1, Math.round((Number(t.units) || 0) / (maxUnits / 5))));
      return `<div class="diag-row">
        <button class="diag-term diag-link" data-goto="${esc(t.id)}" type="button"><span><b>${esc(t.label)}</b><small>${list.length} entries · ${esc(t.theme || '')}</small></span><i aria-hidden="true">→</i></button>
        <span class="diag-load"><span class="load-blocks">${[1,2,3,4,5].map(i => `<i class="${i <= loadBlocks ? 'on' : ''}"></i>`).join('')}</span><small>${fmtUnits(t.units)} ${esc(UNIT_LABEL)}</small></span>
        <span class="diag-num"><b>${metric}</b><small>${typeof t.mean === 'number' ? 'mean' : (t.gpa != null ? 'GPA' : 'status')}</small></span>
        <span class="diag-perfect"><div class="diag-mini-track"><i style="width:${topShare.toFixed(0)}%"></i></div><small>${topShare.toFixed(0)}% top-tier</small></span>
        <span class="diag-lost"><b>${list.reduce((s, c) => s + (c.deliverables || []).length, 0)}</b><small>files archived</small></span>
      </div>`;
    }).join('');
  }

  function anLedgerFiltered() {
    const f = state.anLedgerFilter;
    const list = COMPLETED_COURSES.filter(c => {
      if (f === 'all') return true;
      if (f === 'core') return normCatGroup(c) === 'Core';
      if (f === 'elective') return normCatGroup(c) === 'Elective' || normCatGroup(c) === 'Project / Capstone';
      if (f === 'top') return isTopTierCourse(c);
      if (f === 'below') return outcomeNum(c) !== null && BASE_METRIC.val !== null && outcomeNum(c) < BASE_METRIC.val;
      if (f.startsWith('term:')) return c.term === f.slice(5);
      return true;
    });
    const { key, dir } = state.anLedgerSort;
    const m = dir === 'desc' ? -1 : 1;
    list.sort((a, b) => {
      if (key === 'code') return m * String(a.code || '').localeCompare(String(b.code || ''));
      if (key === 'units') return m * ((Number(a.units) || 0) - (Number(b.units) || 0));
      if (key === 'deliv') return m * (((a.deliverables || []).length) - ((b.deliverables || []).length));
      return m * ((outcomeNum(a) ?? -1) - (outcomeNum(b) ?? -1));
    });
    return list;
  }
  function anLedgerRowsHtml() {
    const list = anLedgerFiltered();
    return list.map(c => {
      const avg = DEG_ID === 'mfin' ? parseClassAvg(c) : null;
      const sc = formatCourseScore(c);
      return `<tr class="clickable-row" data-course-open="${esc(c.id)}">
        <td><span class="ledger-code" style="--c:${c.color}">${esc(c.code)}</span></td>
        <td>${esc(c.title)}</td>
        <td class="ledger-muted">${esc(termOf(c).nav || termOf(c).label)}</td>
        <td><span class="pill">${esc(normCatGroup(c))}</span></td>
        <td class="ledger-muted">${fmtUnits(c.units)} ${esc(UNIT_LABEL)}</td>
        <td><strong>${esc(sc.main)}</strong>${avg !== null ? ` <small style="color:var(--muted)">(avg ${avg})</small>` : ''}</td>
        <td><span class="grade-badge ${gradeClass(c.grade, c)}">${esc(c.grade || '—')}</span></td>
        <td class="ledger-muted">${(c.deliverables || []).length}</td>
      </tr>`;
    }).join('') || `<tr><td colspan="8" class="empty-row">No courses match this filter.</td></tr>`;
  }
  function updateAnLedgerDom() {
    const b = document.getElementById('an-ledger-body');
    const f = document.getElementById('an-ledger-foot');
    const list = anLedgerFiltered();
    const m = UNIT_WEIGHTED_METRIC(list);
    if (b) b.innerHTML = anLedgerRowsHtml();
    if (f) f.textContent = `${list.length} of ${COMPLETED_COURSES.length} entries · ${list.reduce((s, c) => s + (Number(c.units) || 0), 0)} ${UNIT_LABEL} · subset weighted metric: ${m.label}`;
    document.querySelectorAll('[data-an-filter]').forEach(btn => btn.classList.toggle('active', btn.dataset.anFilter === state.anLedgerFilter));
  }

  function anDomainDetailHtml(domId) {
    const th = THEME_BY_ID[domId] || THEMES[0];
    if (!th) return '';
    const list = (th.courses || []).map(id => COURSES[id]).filter(Boolean);
    const m = UNIT_WEIGHTED_METRIC(list);
    const delivs = list.reduce((s, c) => s + (c.deliverables || []).length, 0);
    const cards = list.reduce((s, c) => s + (c.recall || []).length, 0);
    return `<div class="detail-kicker" style="--c:${th.color}"><i></i>${esc(th.label)} · ${list.length} courses</div>
      <p class="detail-blurb">${esc(th.blurb || '')}</p>
      <div class="detail-kpis">
        <div><span>Weighted outcome</span><b>${esc(m.label)}</b><small>${m.n} graded entries</small></div>
        <div><span>${esc(UNIT_LABEL)}</span><b>${list.reduce((s, c) => s + (Number(c.units) || 0), 0)}</b><small>archived load</small></div>
        <div><span>Deliverables</span><b>${delivs}</b><small>verified files</small></div>
        <div><span>Recall cards</span><b>${cards}</b><small>study prompts</small></div>
      </div>
      <div class="course-mini-list">${list.map(c => `<div class="course-mini-row" style="--c:${c.color};grid-template-columns:68px minmax(0,1fr) 48px 18px">
        <span class="cm-code">${esc(c.code)}</span><span class="cm-title">${esc(c.shortTitle)}</span><b>${esc(c.grade || '—')}</b>
        <button class="reg-open" data-course-open="${esc(c.id)}">→</button></div>`).join('')}</div>`;
  }

  function anCatDetailHtml(key) {
    const [tid, cg] = key.split('::');
    const th = THEME_BY_ID[tid];
    const list = th ? (th.courses || []).map(id => COURSES[id]).filter(c => c && normCatGroup(c) === cg) : [];
    const m = UNIT_WEIGHTED_METRIC(list);
    if (!list.length) return `<div class="detail-kicker">No courses in cell</div><p class="detail-note">Pick another shaded cell in the matrix.</p>`;
    return `<div class="detail-kicker">${esc(th.label)} × ${esc(cg)}</div>
      <div class="detail-kpis"><div><span>Courses</span><b>${list.length}</b><small>sample size</small></div><div><span>Outcome</span><b>${esc(m.label)}</b><small>weighted</small></div></div>
      <div class="course-mini-list">${list.map(c => `<div class="course-mini-row" style="--c:${c.color};grid-template-columns:68px minmax(0,1fr) 48px 18px">
        <span class="cm-code">${esc(c.code)}</span><span class="cm-title">${esc(c.shortTitle)}</span><b>${esc(c.grade || '—')}</b>
        <button class="reg-open" data-course-open="${esc(c.id)}">→</button></div>`).join('')}</div>`;
  }

  function anGranRowsHtml() {
    const order = state.anGranOrder;
    const maxU = Math.max(...COMPLETED_COURSES.map(c => Number(c.units) || 0), 1);
    const maxD = Math.max(...COMPLETED_COURSES.map(c => (c.deliverables || []).length), 1);
    const maxO = HAS_NUMERIC_SCORES ? 100 : (SCALE_MAX || 4.3);
    const items = [...COMPLETED_COURSES].sort((a, b) => {
      if (order === 'units') return (Number(b.units) || 0) - (Number(a.units) || 0);
      if (order === 'deliv') return (b.deliverables || []).length - (a.deliverables || []).length;
      return (outcomeNum(b) ?? -1) - (outcomeNum(a) ?? -1);
    }).slice(0, 12);
    return items.map((c, i) => {
      const ov = outcomeNum(c);
      return `<div class="gran-row">
        <button class="gran-course" data-course-open="${esc(c.id)}"><span class="rank-tag">${i + 1}</span><span><b>${esc(c.code)}</b><small>${esc(c.shortTitle)}</small></span><i>→</i></button>
        <div class="gran-metric ${order === 'outcome' ? 'hl' : ''}"><div class="gran-track"><i class="bar-score" style="width:${ov !== null ? (ov / maxO * 100).toFixed(0) : 0}%"></i></div><b>${ov !== null ? (HAS_NUMERIC_SCORES ? ov + '%' : ov.toFixed(1)) : 'P/F'}</b></div>
        <div class="gran-metric ${order === 'units' ? 'hl' : ''}"><div class="gran-track"><i class="bar-weight" style="width:${((Number(c.units) || 0) / maxU * 100).toFixed(0)}%"></i></div><b>${fmtUnits(c.units)}</b></div>
        <div class="gran-metric ${order === 'deliv' ? 'hl' : ''}"><div class="gran-track"><i class="bar-rows" style="width:${((c.deliverables || []).length / maxD * 100).toFixed(0)}%"></i></div><b>${(c.deliverables || []).length}</b></div>
      </div>`;
    }).join('');
  }

  function anScenarioPresets() {
    if (DEG_ID === 'mfin') {
      return [
        { id: 'all', label: 'Baseline (16 assessed)', filter: () => ASSESSED_COURSES },
        { id: 'ex-mfin21', label: 'Excl. MFIN21 outlier', filter: () => ASSESSED_COURSES.filter(c => c.id !== 'mfin21') },
        { id: 'core', label: 'Core only (7)', filter: () => ASSESSED_COURSES.filter(c => c.category === 'core') },
        { id: 'elective', label: 'Electives only (7)', filter: () => ASSESSED_COURSES.filter(c => c.category === 'elective') },
        { id: 'project', label: 'Capstones (ERP + GCP)', filter: () => ASSESSED_COURSES.filter(c => c.category === 'project') },
      ];
    }
    if (DEG_ID === 'beconfin') {
      return [
        { id: 'all', label: 'Baseline (32 courses)', filter: () => ASSESSED_COURSES },
        { id: 'major', label: 'Core + Econ/Fin (27)', filter: () => ASSESSED_COURSES.filter(c => !['language', 'common-core'].includes(c.category)) },
        { id: 'core', label: 'Core only (11)', filter: () => ASSESSED_COURSES.filter(c => c.category === 'core') },
        { id: 'elective', label: 'Electives only (16)', filter: () => ASSESSED_COURSES.filter(c => c.category === 'elective') },
        { id: 'y3', label: 'Year 3 only (10)', filter: () => ASSESSED_COURSES.filter(c => c.term.startsWith('y3')) },
      ];
    }
    return [
      { id: 'all', label: '54 graded cr (baseline)', filter: () => ASSESSED_COURSES },
      { id: 'core', label: 'Graded Core (3)', filter: () => ASSESSED_COURSES.filter(c => c.category === 'core') },
      { id: 'elective', label: 'Electives + Capstone', filter: () => ASSESSED_COURSES.filter(c => c.category !== 'core') },
      { id: 'no-cap', label: 'Excl. Capstone', filter: () => ASSESSED_COURSES.filter(c => c.id !== 'dasc7600') },
    ];
  }
  function anScenarioDetailHtml(scKey) {
    let label = '', list = ASSESSED_COURSES;
    const preset = anScenarioPresets().find(p => p.id === scKey);
    if (preset) { label = preset.label; list = preset.filter(); }
    else if (scKey.startsWith('remove:')) {
      const rem = COURSES[scKey.slice(7)];
      label = `Leave out ${rem ? rem.code : ''}`;
      list = ASSESSED_COURSES.filter(c => c.id !== scKey.slice(7));
    }
    const m = UNIT_WEIGHTED_METRIC(list);
    const delta = (m.val !== null && BASE_METRIC.val !== null) ? m.val - BASE_METRIC.val : 0;
    const dStr = `${delta > 0.005 ? '+' : delta < -0.005 ? '−' : '±'}${Math.abs(delta).toFixed(2)}`;
    return `<div class="scenario-head"><div><span class="eyebrow">SELECTED SCENARIO</span><h4>${esc(label)}</h4></div><span class="delta-badge ${delta > 0.005 ? 'up' : delta < -0.005 ? 'down' : ''}">${dStr}</span></div>
      <div class="detail-kpis">
        <div><span>Kept entries</span><b>${list.length}</b><small>of ${ASSESSED_COURSES.length} graded</small></div>
        <div><span>Weighted metric</span><b>${esc(m.label)}</b><small>vs ${esc(BASE_METRIC.label)} base</small></div>
        <div><span>${esc(UNIT_LABEL)}</span><b>${m.units}</b><small>in subset</small></div>
        <div><span>Top-tier share</span><b>${list.length ? (list.filter(isTopTierCourse).length / list.length * 100).toFixed(0) : 0}%</b><small>${HAS_NUMERIC_SCORES ? '≥70%' : '≥4.0 GP'}</small></div>
      </div>
      <p class="detail-note">Analytical simulation only — official recorded grades are never modified.</p>`;
  }

  function anCuratedWorks() {
    if (DEG_ID === 'mfin') return [
      { id: 'mfin26', code: 'MFIN26', tag: 'Group Consulting Project', metric: '80/100', title: 'Capstone consulting deck', desc: '81-slide London deck (+8 vs 72 class avg) — highest assessed mark of the MFin degree.' },
      { id: 'mfin24', code: 'MFIN24', tag: 'Equity Research Project', metric: '£75 TP', title: 'Reckitt Benckiser BUY thesis', desc: '8-page Group 12 investment report backed by 15-version DCF/multiples Excel model.' },
      { id: 'mfin34', code: 'MFIN34', tag: 'Adv. Corporate Finance', metric: '75/100', title: 'Highest taught course mark', desc: '6-case sequence spanning DCF, LBO, real options, payout, and IPO pricing (+6 vs avg).' },
      { id: 'mfin6', code: 'MFIN6', tag: 'Fixed Income Markets', metric: '74/100', title: 'Rates & credit core', desc: 'Term structure, duration/convexity, and bond pricing (+7 vs 67 class avg).' },
      { id: 'mfin29', code: 'MFIN29', tag: 'Derivatives', metric: '72/100', title: 'Options, swaps & futures', desc: 'No-arbitrage pricing and hedging (+7 vs 65 class avg).' },
      { id: 'ccaf', code: 'CCAF', tag: 'Industry Research', metric: '4 rpts', title: 'Alternative finance archive', desc: 'Cambridge Centre for Alternative Finance 2017 benchmark industry reports (69 pp. UK report).' },
    ];
    if (DEG_ID === 'beconfin') return [
      { id: 'fina2802', code: 'FINA2802', tag: 'Portfolio Management', metric: '9-stock', title: 'Markowitz efficient frontier', desc: 'Tangency portfolio and HK$10M CAL allocation built on empirical HK equity returns.' },
      { id: 'fina0804', code: 'FINA0804', tag: 'Fixed Income', metric: 'KRD', title: 'Binomial floors & immunization', desc: '3-year binomial interest-rate floor pricing and 2y/5y key-rate duration hedging.' },
      { id: 'fina0603', code: 'FINA0603', tag: 'Behavioral / Corp Fin', metric: 'CKH', title: 'CKH & Hutchison restructuring', desc: 'Holding-company discount, limits to arbitrage, and shareholder restructuring case.' },
      { id: 'econ0504', code: 'ECON0504', tag: 'Transport Economics', metric: 'BOT', title: 'Cross-Harbour Tunnel tolling', desc: 'Empirical diversion analysis comparing LegCo Options A/B/C across HK harbour crossings.' },
      { id: 'econ0402', code: 'ECON0402', tag: 'Industrial Org.', metric: '11 pp.', title: 'Market power & efficiency essay', desc: 'Contrasts Demsetz (1973), entry barriers, and too-big-to-fail arguments.' },
      { id: 'stat2306', code: 'STAT2306', tag: 'Management Science', metric: 'Simplex', title: 'LP sensitivity & duality', desc: 'Isoprofit, full simplex tableaus, RHS shadow prices, and ranging analysis.' },
    ];
    return [
      { id: 'dasc7600', code: 'DASC7600', tag: 'Capstone · 81 pp.', metric: '0.798', title: 'ASAP Set 7 QWK (vs 0.721 human)', desc: 'Neural automated essay scoring (97 indicators) surpassing human rater agreement; NN Test R² = 66.59%.' },
      { id: 'dasc7600', code: 'DASC7600', tag: 'GEC Latency Audit', metric: '13.65s', title: 'GECToR XLNet vs Gramformer', desc: 'Verified benchmark from GEC Test Results.xlsx (n=20) vs Gramformer 33.98s (n=18).' },
      { id: 'dasc7600', code: 'DASC7600', tag: 'BCA End-to-End LSTM', metric: '78.6%', title: 'Accuracy within ±0.10 band', desc: 'End-to-end sequential neural scoring evaluated on held-out essay benchmarks.' },
      { id: 'stat7102', code: 'STAT7102', tag: 'Adv. Stat Modelling', metric: '89/100', title: 'Group 8 Assignment 2 score', desc: 'Verified via Ass2Grade_Groupwise.xlsx; course switched to Pass/Fail in Y2S1.' },
      { id: 'icom6044', code: 'ICOM6044', tag: 'Data Science for Business', metric: 'A+', title: 'Top summer seminar grade', desc: '4.3 grade points (60/35/5 syllabus weighting) applying analytics to business strategy.' },
      { id: 'dasc7606', code: 'DASC7606', tag: 'Deep Learning', metric: 'A', title: 'CNNs, RNNs & Transformers', desc: '6-credit deep learning foundations (60/40 split) directly feeding the NLP capstone.' },
    ];
  }

  function renderAnalysis() {
    const pm = META.primaryMetric || { label: 'Completed', value: String(COMPLETED_COURSES.length), suffix: '' };
    const totalUnits = META.completedUnits != null ? META.completedUnits : COMPLETED_COURSES.reduce((s, c) => s + (Number(c.units) || 0), 0);
    const totalDeliverables = ALL_COURSES.reduce((s, c) => s + ((c.deliverables || []).length), 0);
    const sourcesList = D.sources || [];
    if (!state.anCatCell && THEMES[0]) state.anCatCell = `${THEMES[0].id}::${CAT_GROUPS[0]}`;

    const domainRows = THEMES.map(th => {
      const list = (th.courses || []).map(id => COURSES[id]).filter(Boolean);
      const m = UNIT_WEIGHTED_METRIC(list);
      const delivs = list.reduce((s, c) => s + (c.deliverables || []).length, 0);
      return `<div class="dx-row ${state.anDomain === th.id ? 'active' : ''}" data-an-domain="${esc(th.id)}" style="--c:${th.color}">
        <button class="dx-name" type="button"><i></i><span>${esc(th.label)}<small>${list.length} courses</small></span></button>
        <b class="dx-mean">${esc(m.label)}</b>
        <span class="dx-perf">${m.units}</span>
        <span class="dx-app">${delivs} files</span>
        <b class="dx-loss">${list.filter(isTopTierCourse).length}/${list.length}</b>
        <div class="dx-share"><div class="mini-track"><i style="width:${(list.length / Math.max(1, COMPLETED_COURSES.length) * 100 * 2.2).toFixed(0)}%"></i></div><b>${(list.length / Math.max(1, COMPLETED_COURSES.length) * 100).toFixed(0)}%</b></div>
      </div>`;
    }).join('');

    const catMatrixHead = `<div class="fm-head fm-cell-head">Domain \\ Category</div>` + CAT_GROUPS.map(g => `<div class="fm-head">${esc(g)}</div>`).join('');
    const catMatrixRows = THEMES.map(th => {
      const rl = `<div class="fm-rowlabel" style="--c:${th.color}"><i></i>${esc(th.label)}</div>`;
      const cells = CAT_GROUPS.map(cg => {
        const list = (th.courses || []).map(id => COURSES[id]).filter(c => c && normCatGroup(c) === cg);
        if (!list.length) return `<button class="fm-cell fm-empty" disabled><span>—</span><small>none</small></button>`;
        const m = UNIT_WEIGHTED_METRIC(list);
        const key = `${th.id}::${cg}`;
        return `<button class="fm-cell fm-good ${state.anCatCell === key ? 'active' : ''}" data-an-catcell="${esc(key)}"><strong>${list.length}</strong><span>${esc(m.label)}</span></button>`;
      }).join('');
      return rl + cells;
    }).join('');

    const works = anCuratedWorks();
    const ledgerFilters = [
      ['all', `All ${COMPLETED_COURSES.length}`],
      ['core', 'Core'],
      ['elective', 'Elective / Proj'],
      ['top', HAS_NUMERIC_SCORES ? '≥70%' : 'Top tier (≥4.0)'],
      ['below', 'Below mean'],
      ...TERMS.map(t => [`term:${t.id}`, t.nav || t.label]),
    ];

    return `<div class="view analysis-view">
      <header class="page-head analysis-head">
        <div class="page-head-main">
          <div class="eyebrow">PERFORMANCE ANALYSIS · ${esc(META.scaleLabel || 'AUDIT')}</div>
          <h1>Scale-honest <em>audit.</em></h1>
          <p>${esc((D.analysis && D.analysis.subtitle) || META.provenance || 'Every chart, matrix, and simulation below stays strictly inside this institution’s native grading scale.')}</p>
        </div>
        <div class="page-head-actions"><button class="btn btn-small" data-action="print-view">Print / save PDF</button></div>
      </header>

      <section class="kpi-band">
        <div class="kpi-cell"><span class="kpi-label">${esc(pm.label)}</span><div class="kpi-val">${esc(pm.value)}</div><span class="kpi-sub">${esc(pm.suffix || '')} ${pm.sub ? '· ' + esc(pm.sub) : ''}</span></div>
        <div class="kpi-cell"><span class="kpi-label">Top-tier share</span><div class="kpi-val">${ASSESSED_COURSES.length ? (TOP_TIER_COURSES.length / ASSESSED_COURSES.length * 100).toFixed(0) : 0}%</div><span class="kpi-sub">${TOP_TIER_COURSES.length} of ${ASSESSED_COURSES.length} graded (${HAS_NUMERIC_SCORES ? '≥70%' : '≥4.0 GP'})</span></div>
        <div class="kpi-cell"><span class="kpi-label">Total ${esc(UNIT_LABEL)}</span><div class="kpi-val">${fmtUnits(totalUnits)}</div><span class="kpi-sub">${ASSESSED_COURSES.length} assessed · ${COMPLETED_COURSES.length} total entries</span></div>
        <div class="kpi-cell"><span class="kpi-label">Evidence &amp; recall</span><div class="kpi-val">${totalDeliverables}</div><span class="kpi-sub">${TOTAL_RECALL_CARDS} recall cards · ${Object.keys(BOOKS).length} books</span></div>
      </section>

      <nav class="analysis-jump" aria-label="Jump within performance analysis">
        <span class="eyebrow">JUMP TO</span>
        <div class="jump-links">
          <button data-scroll="an-01">01–02 Ranking</button>
          <button data-scroll="an-03">03 Visual Plot</button>
          <button data-scroll="an-04">04 Cadence</button>
          <button data-scroll="an-05">05 Audit Ledger</button>
          <button data-scroll="an-06">06 Domain × Outcome</button>
          <button data-scroll="an-07">07 Category Matrix</button>
          <button data-scroll="an-08">08 Credits × Files</button>
          <button data-scroll="an-09">09 Sensitivity</button>
          <button data-scroll="an-10">10 Outputs</button>
          <button data-scroll="an-12">12 Sources</button>
        </div>
      </nav>

      <div class="findings-grid">
        <section class="finding span-7" id="an-01">
          <div class="finding-head"><span class="finding-id">FINDING 01</span><span class="pill">Course ranking</span></div>
          <h3>Outcome ranking across graded courses.</h3>
          <p>Bars compare every graded course on the native ${esc(META.scaleLabel)} (highlighting top tier vs. below-mean outliers). Click any bar to inspect the course dossier.</p>
          <div class="pareto">${anParetoHtml()}</div>
          <div class="chart-scale"><span>0</span><span>${esc(META.scaleLabel)}</span><span>${HAS_NUMERIC_SCORES ? '100%' : `${SCALE_MAX || 4.3}`}</span></div>
        </section>

        <section class="finding span-5" id="an-02">
          <div class="finding-head"><span class="finding-id">FINDING 02</span><span class="pill">Key driver drill-down</span></div>
          ${anOutlierHtml()}
        </section>

        <section class="finding span-12" id="an-03">
          <div class="finding-head"><span class="finding-id">FINDING 03</span><span class="pill">${DEG_ID === 'mfin' ? 'Mark vs Class Average' : 'Interactive Grade Plot'}</span></div>
          <h3>${DEG_ID === 'mfin' ? 'Dumbbell comparison against cohort averages.' : 'Distribution of recorded grades.'}</h3>
          ${anVisualPlotHtml()}
        </section>

        <section class="finding span-12" id="an-04">
          <div class="finding-head"><span class="finding-id">FINDING 04</span><span class="pill">Term cadence</span></div>
          <h3>Workload &amp; term-by-term diagnostics.</h3>
          <p>Click any term row to jump to that term’s full dossier tab.</p>
          <div class="diag-wrap">
            <div class="diag-row diag-head"><span>Term</span><span>Credit load</span><span>Outcome</span><span>Top-tier share</span><span>Deliverables</span></div>
            ${anTermDiagHtml()}
          </div>
        </section>

        <section class="finding span-12" id="an-05">
          <div class="finding-head"><span class="finding-id">FINDING 05</span><span class="pill">Filterable audit ledger</span></div>
          <h3>Full course audit ledger.</h3>
          <div class="impact-tools">
            <span class="filter-label">FILTER</span>
            <div class="filter-set">${ledgerFilters.map(([k, l]) => `<button class="chip ${state.anLedgerFilter === k ? 'active' : ''}" data-an-filter="${esc(k)}">${esc(l)}</button>`).join('')}</div>
          </div>
          <div class="table-scroll">
            <table class="audit-table">
              <thead><tr>
                <th><button class="sort-btn" data-an-sort="code">Code ↕</button></th>
                <th>Title</th><th>Term</th><th>Category</th>
                <th><button class="sort-btn" data-an-sort="units">${esc(UNIT_LABEL)} ↕</button></th>
                <th><button class="sort-btn" data-an-sort="outcome">Result ↕</button></th>
                <th>Grade</th>
                <th><button class="sort-btn" data-an-sort="deliv">Files ↕</button></th>
              </tr></thead>
              <tbody id="an-ledger-body">${anLedgerRowsHtml()}</tbody>
              <tfoot><tr><td colspan="8" id="an-ledger-foot">${anLedgerFiltered().length} of ${COMPLETED_COURSES.length} entries · subset weighted metric: ${UNIT_WEIGHTED_METRIC(anLedgerFiltered()).label}</td></tr></tfoot>
            </table>
          </div>
        </section>

        <section class="finding span-12 cross-finding" id="an-06">
          <div class="finding-head"><span class="finding-id">FINDING 06</span><span class="pill">Domain × outcome</span></div>
          <h3>Thematic track performance explorer.</h3>
          <div class="cross-layout">
            <div class="dx-table">
              <div class="dx-head dx-row"><span>Domain</span><span>Outcome</span><span>${esc(UNIT_LABEL)}</span><span>Files</span><span>Top tier</span><span>Share</span></div>
              ${domainRows}
            </div>
            <aside class="detail-panel" id="an-domain-detail">${anDomainDetailHtml(state.anDomain)}</aside>
          </div>
        </section>

        <section class="finding span-12 cross-finding" id="an-07">
          <div class="finding-head"><span class="finding-id">FINDING 07</span><span class="pill">Category × domain</span></div>
          <h3>2D category &amp; format matrix.</h3>
          <div class="cross-layout">
            <div class="fm-wrap"><div class="fm-grid" style="grid-template-columns:minmax(130px,1.2fr) repeat(4,minmax(84px,1fr))">${catMatrixHead}${catMatrixRows}</div></div>
            <aside class="detail-panel" id="an-cat-detail">${anCatDetailHtml(state.anCatCell)}</aside>
          </div>
        </section>

        <section class="finding span-12 cross-finding" id="an-08">
          <div class="finding-head"><span class="finding-id">FINDING 08</span><span class="pill">Granularity · Credits × deliverables</span></div>
          <h3>Outcome vs. credit weight vs. archive depth.</h3>
          <div class="gran-toolbar">
            <span class="filter-label">ORDER BY</span>
            <div class="segmented">
              <button class="seg-btn ${state.anGranOrder === 'outcome' ? 'active' : ''}" data-an-gran="outcome">Outcome</button>
              <button class="seg-btn ${state.anGranOrder === 'units' ? 'active' : ''}" data-an-gran="units">${esc(UNIT_LABEL)}</button>
              <button class="seg-btn ${state.anGranOrder === 'deliv' ? 'active' : ''}" data-an-gran="deliv">Deliverables</button>
            </div>
          </div>
          <div class="gran-table">
            <div class="gran-head gran-row"><span>Course (top 12)</span><span>Outcome</span><span>${esc(UNIT_LABEL)}</span><span>Files</span></div>
            <div id="an-gran-body">${anGranRowsHtml()}</div>
          </div>
        </section>

        <section class="finding span-12 cross-finding" id="an-09">
          <div class="finding-head"><span class="finding-id">FINDING 09</span><span class="pill">Sensitivity · What-if model</span></div>
          <h3>Live scenario &amp; leave-one-out simulator.</h3>
          <p>Test how sensitive the <strong>${esc(BASE_METRIC.label)}</strong> baseline is to categories, outliers, or dropping any single course. Recorded grades are never altered.</p>
          <div class="sens-controls">
            <div class="filter-set">${anScenarioPresets().map(p => `<button class="chip ${state.anScenario === p.id ? 'active' : ''}" data-an-scen="${esc(p.id)}">${esc(p.label)}</button>`).join('')}</div>
            <div class="sens-select"><label class="filter-label" for="an-scen-sel">Leave one out</label>
              <select class="select" id="an-scen-sel"><option value="all">Pick a course…</option>${ASSESSED_COURSES.map(c => `<option value="remove:${esc(c.id)}" ${state.anScenario === 'remove:' + c.id ? 'selected' : ''}>${esc(c.code)} — ${esc(c.grade || '')}</option>`).join('')}</select>
            </div>
          </div>
          <div id="an-scen-detail" class="detail-panel">${anScenarioDetailHtml(state.anScenario)}</div>
        </section>

        <section class="finding span-12 evidence-finding" id="an-10">
          <div class="finding-head"><span class="finding-id">FINDING 10</span><span class="pill">Output evidence</span></div>
          <h3>Curated verified deliverables (${works.length}).</h3>
          <div class="works-grid">${works.map(w => `<article class="work-card" style="--c:${(COURSES[w.id] && COURSES[w.id].color) || DEFAULT_ACCENT}">
            <div class="wc-top"><span>${esc(w.code)}</span><span>${esc(w.tag)}</span></div>
            <div class="wc-metric">${esc(w.metric)}</div>
            <h4>${esc(w.title)}</h4>
            <p>${esc(w.desc)}</p>
            <button class="link-btn" data-course-open="${esc(w.id)}">Open course dossier →</button>
          </article>`).join('')}</div>
        </section>

        <section class="finding span-12" id="an-11">
          <div class="finding-head"><span class="finding-id">FINDING 11</span><span class="pill">Synthesis</span></div>
          <h3>Integrated takeaway.</h3>
          <div class="synthesis-box"><b>${esc(META.shortName || META.program)} (${esc(META.period || '')}):</b> ${esc(META.provenance || '')} Across ${COMPLETED_COURSES.length} archived entries, ${Object.keys(BOOKS).length} field-note books, and ${TOTAL_RECALL_CARDS} recall prompts, the record preserves native outcomes without synthetic conversion.</div>
        </section>

        ${sourcesList.length ? `<section class="finding span-12 method-finding" id="an-12">
          <details class="method-panel" open>
            <summary>Finding 12 · Sources, provenance &amp; verification notes (${sourcesList.length})</summary>
            <ul class="method-list">${sourcesList.map(s => `<li><strong>${esc(typeof s === 'string' ? s : s.label)}</strong>${typeof s === 'string' ? '' : ` — ${esc(s.note || '')}`}</li>`).join('')}</ul>
          </details>
        </section>` : ''}
      </div>
    </div>`;
  }

  /* ===== Recall Laboratory ===== */
  function recallFilteredCards() {
    return ALL_RECALL_CARDS.filter(card => {
      if (state.deckTerm !== 'all' && card.term !== state.deckTerm) return false;
      if (state.deckCourse !== 'all' && card.courseId !== state.deckCourse) return false;
      if (state.deckScope === 'unmastered' && state.mastery[card.id]) return false;
      return true;
    });
  }
  function rebuildDeck(keepCardId) {
    const prevId = keepCardId || state.deckIds[state.deckIndex];
    const ids = recallFilteredCards().map(c => c.id);
    state.deckIds = ids;
    if (!ids.length) { state.deckIndex = 0; state.revealed = false; return; }
    const idx = prevId ? ids.indexOf(prevId) : -1;
    state.deckIndex = idx >= 0 ? idx : 0;
    state.revealed = false;
  }
  function currentCard() {
    if (!state.deckIds.length) return null;
    if (state.deckIndex >= state.deckIds.length) state.deckIndex = 0;
    return ALL_RECALL_CARDS.find(c => c.id === state.deckIds[state.deckIndex]) || null;
  }
  function renderRecall() {
    if (!state.deckIds.length && state.deckScope === 'all' && state.deckTerm === 'all' && state.deckCourse === 'all' && ALL_RECALL_CARDS.length) rebuildDeck();
    const totalMastered = ALL_RECALL_CARDS.filter(c => state.mastery[c.id]).length;
    const view = state.recallView;
    return `<div class="view recall-view">
      <header class="page-head lab-head">
        <div class="page-head-main">
          <div class="eyebrow">RECALL LABORATORY · ${TOTAL_RECALL_CARDS} PROMPTS</div>
          <h1>Retain the <em>working knowledge.</em></h1>
          <p>Answer aloud before revealing. Mastery marks persist locally and sync with the global multi-degree Recall Lab.</p>
        </div>
        <div class="lab-switch">
          <div class="segmented" role="tablist">
            <button class="seg-btn ${view === 'cards' ? 'active' : ''}" data-recall-view="cards" role="tab">Flashcards</button>
            <button class="seg-btn ${view === 'vault' ? 'active' : ''}" data-recall-view="vault" role="tab">Formula index</button>
            <button class="seg-btn ${view === 'notes' ? 'active' : ''}" data-recall-view="notes" role="tab">Field notes</button>
          </div>
        </div>
      </header>
      ${view === 'cards' ? renderRecallCards(totalMastered) : view === 'vault' ? renderVault() : renderNotesLibrary()}
    </div>`;
  }
  function renderRecallCards(totalMastered) {
    const card = currentCard();
    const filtered = recallFilteredCards();
    const termOpts = ['<option value="all">All terms</option>', ...TERMS.map(t => `<option value="${esc(t.id)}" ${state.deckTerm === t.id ? 'selected' : ''}>${esc(t.label)}</option>`)].join('');
    const courseOpts = ['<option value="all">All courses</option>', ...COMPLETED_COURSES.filter(c => (c.recall || []).length).map(c => `<option value="${esc(c.id)}" ${state.deckCourse === c.id ? 'selected' : ''}>${esc(c.code)} — ${esc(c.shortTitle || c.title)}</option>`)].join('');
    const toolbar = `<div class="lab-toolbar">
      <div class="recall-filters">
        <label class="filter-label" for="deck-term">Term</label>
        <select class="select" id="deck-term">${termOpts}</select>
        <label class="filter-label" for="deck-course">Course</label>
        <select class="select select-wide" id="deck-course">${courseOpts}</select>
        <label class="filter-label" for="deck-scope">Scope</label>
        <select class="select" id="deck-scope">
          <option value="all" ${state.deckScope === 'all' ? 'selected' : ''}>All cards</option>
          <option value="unmastered" ${state.deckScope === 'unmastered' ? 'selected' : ''}>Unmastered only</option>
        </select>
      </div>
      <div class="toolbar-right"><span class="note-line">Showing ${filtered.length} · ${totalMastered}/${TOTAL_RECALL_CARDS} mastered</span><button class="btn btn-small" data-action="shuffle-deck">Shuffle ⇄</button></div>
    </div>`;
    if (!card) return `${toolbar}<div class="panel empty-deck"><div class="empty-mark">∅</div>No cards match these filters.<div style="margin-top:14px"><button class="btn btn-small" data-action="reset-deck-filters">Reset filters</button></div></div>`;
    const mastered = Boolean(state.mastery[card.id]);
    const sideMastery = COMPLETED_COURSES.filter(c => (c.recall || []).length).map(c => {
      const cards = ALL_RECALL_CARDS.filter(x => x.courseId === c.id);
      const m = cards.filter(x => state.mastery[x.id]).length;
      return `<div class="mastery-row"><span class="mr-code">${esc(c.code || c.id)}</span><div class="mr-bar"><i style="width:${cards.length ? m / cards.length * 100 : 0}%;background:${c.color}"></i></div><b>${m}/${cards.length}</b></div>`;
    }).join('');
    return `${toolbar}<div class="deck-layout">
      <section class="flashcard-shell ${state.revealed ? 'revealed' : ''}" style="--c:${card.color}">
        <div class="flashcard-top">
          <span class="flashcard-course"><i></i>${esc(card.code)} · ${esc(card.courseTitle)}</span>
          <div class="fc-top-right">
            <span class="flashcard-counter">CARD ${String(state.deckIndex + 1).padStart(2, '0')} / ${String(state.deckIds.length).padStart(2, '0')} ${mastered ? '· MASTERED' : ''}</span>
            <div class="fc-nav"><button class="icon-btn" data-action="prev-card" aria-label="Previous card">←</button><button class="icon-btn" data-action="next-card" aria-label="Next card">→</button></div>
          </div>
        </div>
        <div class="flashcard-main ${state.revealed ? '' : 'clickable'}" ${state.revealed ? '' : 'data-action="reveal-card" role="button" tabindex="0"'}>
          <div class="flashcard-type">${esc(card.type)} · ${esc(card.termLabel)}</div>
          <div class="flashcard-q">${esc(card.q)}</div>
          <div class="flashcard-answer"><span class="flashcard-answer-label">Answer</span>${esc(card.a)}</div>
        </div>
        <div>
          <div class="flashcard-controls">
            <span class="flashcard-hint">Space = reveal · 1 again · 2 got it</span>
            ${state.revealed
              ? `<div class="rating-row"><button class="btn btn-small" data-action="rate-card" data-known="0">Again <span>1</span></button><button class="btn btn-small btn-dark" data-action="rate-card" data-known="1">Got it <span>2</span></button></div>`
              : `<button class="btn btn-dark" data-action="reveal-card">Reveal answer →</button>`}
          </div>
          <div class="flashcard-progress"><i style="--w:${state.deckIds.length ? (state.deckIndex + 1) / state.deckIds.length * 100 : 0}%"></i></div>
        </div>
      </section>
      <aside class="deck-side">
        <div>
          <div class="side-kicker">DECK TELEMETRY</div>
          <div class="deck-signal"><strong>${totalMastered}</strong><span>/ ${TOTAL_RECALL_CARDS} mastered</span></div>
          <div class="deck-progress"><i style="width:${TOTAL_RECALL_CARDS ? totalMastered / TOTAL_RECALL_CARDS * 100 : 0}%"></i></div>
        </div>
        <div><h3>Mastery by course</h3><div class="mastery-list">${sideMastery}</div></div>
        <div class="side-note"><p>Shared localStorage mastery across standalone and hub views.</p><button class="recall-reset" data-action="reset-mastery">Reset ${esc(META.shortName || 'degree')} mastery</button></div>
      </aside>
    </div>`;
  }
  function vaultFilteredCards() {
    const q = state.vaultQuery.trim().toLowerCase();
    return ALL_RECALL_CARDS.filter(c => {
      if (state.vaultTerm !== 'all' && c.term !== state.vaultTerm) return false;
      if (!q) return true;
      return [c.code, c.courseTitle, c.q, c.a, c.type, c.termLabel].join(' ').toLowerCase().includes(q);
    });
  }
  function vaultCardsHtml() {
    const list = vaultFilteredCards();
    if (!list.length) return '<div class="panel empty-deck">No recall anchors match that search.</div>';
    return list.map(c => `<article class="vault-card" style="--c:${c.color}"><span class="vc-code">${esc(c.code)} · ${esc(c.termLabel)}</span><div class="vc-q">${esc(c.q)}<span class="vc-type">${esc(c.type)}</span></div><div class="vc-a">${esc(c.a)}</div></article>`).join('');
  }
  function renderVault() {
    const opts = ['<option value="all">All terms</option>', ...TERMS.map(t => `<option value="${esc(t.id)}" ${state.vaultTerm === t.id ? 'selected' : ''}>${esc(t.label)}</option>`)].join('');
    return `<div class="panel vault-panel">
      <div class="vault-search-row">
        <div class="search-box"><svg class="icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="7" cy="7" r="4.5"/><path d="m10.5 10.5 3 3"/></svg><input id="vault-search" type="search" placeholder="Search equations, concepts, courses…" value="${esc(state.vaultQuery)}"></div>
        <div class="vault-controls"><label class="filter-label" for="vault-term">Term</label><select class="select" id="vault-term">${opts}</select><span class="note-line" id="vault-count">${vaultFilteredCards().length} / ${TOTAL_RECALL_CARDS}</span></div>
      </div>
      <div class="vault-grid" id="vault-results">${vaultCardsHtml()}</div>
    </div>`;
  }
  function renderNotesLibrary() {
    return `<div class="panel notes-panel">
      <div class="notes-panel-head"><span class="subhead">Field-note library</span><span class="note-line">${Object.keys(BOOKS).length} books indexed</span></div>
      <div class="notes-grid">${COMPLETED_COURSES.map(c => {
        const b = getBook(c);
        return `<button class="notes-card" style="--c:${c.color}" data-course-open="${esc(c.id)}">
          <div class="nc-code"><span>${esc(c.code || '')}</span><span>${esc(termOf(c).label)}</span></div>
          <h4>${esc(c.title)}</h4>
          <p>${b ? `${(b.chapters || []).length} chapters` : 'Overview & deliverables'} <span aria-hidden="true">→</span></p>
        </button>`;
      }).join('')}</div>
    </div>`;
  }

  /* ===== Course Modal ===== */
  function openModal(courseId, tab) {
    const c = COURSES[courseId];
    if (!c) return;
    modalCourseId = courseId;
    const book = getBook(c);
    modalTab = tab === 'notes' && book ? 'notes' : 'overview';
    lastModalFocus = document.activeElement;
    modalEl.style.setProperty('--course', c.color);
    overlay.classList.add('active');
    overlay.setAttribute('aria-hidden', 'false');
    document.body.classList.add('modal-open');
    renderModal();
  }
  function renderModal() {
    const c = COURSES[modalCourseId];
    if (!c) return;
    const book = getBook(c);
    const term = termOf(c);
    const sc = formatCourseScore(c);
    modalHead.innerHTML = `
      <div class="modal-head-right">
        ${!c.planned ? `<div class="modal-score"><strong>${esc(sc.main)}</strong><span>${esc(sc.sub)}</span></div>` : ''}
        <button class="modal-close" data-action="modal-close" aria-label="Close">×</button>
      </div>
      <div class="modal-topline"><span class="modal-code">${esc(c.code || '')}</span><span class="modal-term">${esc(term.label)}</span><span class="grade-badge ${gradeClass(c.grade, c)}">${esc(c.grade || (c.ungraded ? 'Unrecorded' : '—'))}</span></div>
      <h2 id="modal-title">${esc(c.title)}</h2>
      <div class="modal-subline"><span>Instructor: <b>${esc(c.instructor || 'Not listed locally')}</b></span><span>·</span><span>${fmtUnits(c.units)} ${esc(UNIT_LABEL)}</span>${book ? `<span>·</span><span>${(book.chapters || []).length} chapters</span>` : ''}</div>`;
    modalTabs.innerHTML = `<button class="modal-tab ${modalTab === 'overview' ? 'active' : ''}" data-modal-tab="overview">Overview &amp; recall</button><button class="modal-tab ${modalTab === 'notes' ? 'active' : ''}" data-modal-tab="notes" ${book ? '' : 'disabled'}>Field notes${book ? ` · ${(book.chapters || []).length}` : ''}</button>`;
    modalScroll.innerHTML = modalTab === 'notes' && book ? renderModalNotes(c, book) : renderModalOverview(c, book);
    modalScroll.scrollTop = 0;
  }
  function renderModalOverview(c, book) {
    const recallHtml = (c.recall && c.recall.length)
      ? `<div class="modal-section"><h3>Recall anchors · ${c.recall.length}</h3><div class="modal-recall-list">${c.recall.map(r => `<div class="modal-recall"><div class="mr-q"><span>${esc(r.q)}</span><em>${esc(r.type || 'concept')}</em></div><div class="mr-a">${esc(r.a)}</div></div>`).join('')}</div></div>`
      : '';
    const delHtml = (c.deliverables && c.deliverables.length)
      ? `<div class="modal-section"><h3>Evidence on disk · ${c.deliverables.length}</h3><div class="modal-deliverables">${c.deliverables.map(d => renderDeliverableHtml(d, true)).join('')}</div></div>`
      : '';
    return `<div class="modal-pane active"><div class="modal-grid">
      <div>
        <div class="modal-section"><h3>Course character</h3><p class="modal-summary">${esc(c.summary || '')}</p><div class="tag-row" style="margin-top:10px">${(c.tags || []).map(t => `<span class="tag">${esc(t)}</span>`).join('')}</div></div>
        ${c.signature ? `<div class="modal-section"><h3>Signature idea</h3><div class="modal-signature">${esc(c.signature)}</div></div>` : ''}
        <div class="modal-section"><h3>Key characteristics</h3><ul class="char-list">${(c.characteristics || []).map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>
        <div class="modal-section"><h3>Assessment</h3><div class="modal-box">${assessmentMixBar(c)}<div class="assessment-line">${esc(c.assessment || 'Details not listed locally.')}</div>${c.assessmentNote ? `<div class="assessment-note">${esc(c.assessmentNote)}</div>` : ''}</div></div>
      </div>
      <div>
        ${recallHtml}
        ${delHtml}
        <div class="modal-section"><h3>Actions</h3><div class="modal-links">
          ${renderFolderBtn(c.folder, 'Open folder ↗')}
          ${book ? '<button class="btn btn-small btn-dark" data-modal-tab="notes">Read field notes →</button>' : ''}
          <button class="btn btn-small" data-action="copy-course" data-course="${esc(c.id)}">Copy summary</button>
        </div></div>
      </div>
    </div></div>`;
  }
  function renderModalNotes(c, book) {
    const chapters = (book.chapters || []).map((ch, i) => `<details class="chapter" ${i === 0 ? 'open' : ''}>
      <summary>${esc(ch.title)}</summary>
      <div class="chapter-body">${ch.content || ''}${ch.diagram ? `<div class="diagram-box"><pre>${esc(ch.diagram)}</pre></div>` : ''}</div>
    </details>`).join('');
    const assignments = (book.assignments && book.assignments.length)
      ? `<div class="modal-section"><h3>Assignments &amp; projects</h3><div class="notes-assignments">${book.assignments.map(a => `<div class="notes-assignment"><b>${esc(a.name)}</b><span>${esc(a.desc || '')}</span></div>`).join('')}</div></div>`
      : '';
    return `<div class="modal-pane active">
      <div class="notes-toolbar">
        <p>${esc(book.subtitle || c.code)} · ${(book.chapters || []).length} chapters</p>
        <div class="toolbar-actions"><button class="btn btn-small" data-action="expand-chapters">Expand all</button><button class="btn btn-small" data-action="collapse-chapters">Collapse all</button></div>
      </div>
      <div class="book-intro"><div class="tag-row" style="margin-bottom:8px">${(book.badges || []).map(b => `<span class="tag">${esc(b)}</span>`).join('')}</div><p>${esc(c.summary || '')}</p></div>
      ${assignments}
      <div class="modal-section" style="margin-top:16px"><h3>Field-note chapters</h3>${chapters}</div>
      <div class="modal-links"><button class="btn btn-small" data-modal-tab="overview">← Back to overview</button></div>
    </div>`;
  }
  function closeModal() {
    overlay.classList.remove('active');
    overlay.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('modal-open');
    modalCourseId = null;
    if (lastModalFocus && document.contains(lastModalFocus)) lastModalFocus.focus();
  }

  /* ===== Routing & Events ===== */
  function setAccent(v) {
    const accent = TERM_BY_ID[v] ? TERM_BY_ID[v].accent : DEFAULT_ACCENT;
    document.documentElement.style.setProperty('--accent', accent);
  }
  function updateTabbar() {
    document.querySelectorAll('#tabbar .tab').forEach(btn => {
      const sel = btn.dataset.tab === activeView;
      btn.setAttribute('aria-selected', sel ? 'true' : 'false');
      btn.tabIndex = sel ? 0 : -1;
    });
    const crumb = document.getElementById('crumb-current');
    if (crumb) crumb.textContent = labelForView(activeView);
    const mSel = document.getElementById('mobile-nav-select');
    if (mSel && mSel.value !== activeView) mSel.value = activeView;
    document.title = `${labelForView(activeView)} · ${META.shortName || META.program} | Zedric Cheung`;
  }
  function renderActive() {
    if (activeView === 'major') app.innerHTML = renderMajor();
    else if (activeView === 'insights') app.innerHTML = renderAnalysis();
    else if (activeView === 'recall') app.innerHTML = renderRecall();
    else if (TERM_BY_ID[activeView]) app.innerHTML = renderTerm(TERM_BY_ID[activeView]);
    else app.innerHTML = renderMajor();
    if (activeView === 'major') bindTrajectoryTips();
  }
  function bindTrajectoryTips() {
    const wrap = document.querySelector('.traj-wrap');
    if (!wrap) return;
    const tip = wrap.querySelector('#traj-tip');
    if (!tip) return;
    const show = n => {
      const wr = wrap.getBoundingClientRect(), nr = n.getBoundingClientRect();
      tip.innerHTML = `<span>${esc(n.dataset.tipTitle)}</span><strong>${esc(n.dataset.tipValue)}</strong><em>${esc(n.dataset.tipLines)}</em>`;
      tip.classList.add('show');
      tip.style.left = Math.min(Math.max(6, nr.left + nr.width / 2 - wr.left - 80), Math.max(6, wrap.scrollWidth - 210)) + 'px';
      tip.style.top = Math.max(4, nr.top - wr.top - 72) + 'px';
    };
    const hide = () => tip.classList.remove('show');
    wrap.querySelectorAll('.traj-node').forEach(n => {
      n.addEventListener('mouseenter', () => show(n));
      n.addEventListener('mouseleave', hide);
    });
  }
  function navigate(view) {
    const t = isView(view) ? view : 'major';
    if (location.hash.slice(1) !== t) location.hash = t;
    else { activeView = t; setAccent(t); renderActive(); updateTabbar(); window.scrollTo(0, 0); }
  }
  function handleHash() {
    const h = decodeURIComponent(location.hash.replace(/^#/, ''));
    if (h.startsWith('course:')) {
      const cid = h.slice(7);
      const tab = h.includes(':notes') ? 'notes' : 'overview';
      const cleanId = cid.replace(/:notes$/, '');
      if (COURSES[cleanId]) {
        activeView = COURSES[cleanId].term && TERM_BY_ID[COURSES[cleanId].term] ? COURSES[cleanId].term : 'major';
        setAccent(activeView); renderActive(); updateTabbar();
        openModal(cleanId, tab);
        return;
      }
    }
    activeView = isView(h) ? h : 'major';
    setAccent(activeView); renderActive(); updateTabbar(); window.scrollTo(0, 0);
  }
  function rateCurrentCard(known) {
    const card = currentCard();
    if (!card) return;
    if (known) state.mastery[card.id] = true; else delete state.mastery[card.id];
    saveMastery();
    if (state.deckScope === 'unmastered' && known) { rebuildDeck(); }
    else if (state.deckIds.length) { state.deckIndex = (state.deckIndex + 1) % state.deckIds.length; state.revealed = false; }
    renderActive();
    showToast(known ? 'Marked mastered · saved locally' : 'Kept in rotation');
  }

  document.addEventListener('click', e => {
    const tab = e.target.closest('#tabbar .tab');
    if (tab) { navigate(tab.dataset.tab); return; }
    const mt = e.target.closest('[data-modal-tab]');
    if (mt) { e.preventDefault(); modalTab = mt.dataset.modalTab; renderModal(); return; }
    const goto = e.target.closest('[data-goto]');
    if (goto) { e.preventDefault(); navigate(goto.dataset.goto); return; }
    const rt = e.target.closest('[data-record-tab]');
    if (rt) {
      e.preventDefault();
      const rec = rt.closest('.course-record');
      const k = rt.dataset.recordTab;
      rec.querySelectorAll('[data-record-tab]').forEach(b => { b.classList.toggle('active', b.dataset.recordTab === k); b.setAttribute('aria-selected', b.dataset.recordTab === k ? 'true' : 'false'); });
      rec.querySelectorAll('[data-record-panel]').forEach(p => { const a = p.dataset.recordPanel === k; p.classList.toggle('active', a); p.hidden = !a; });
      return;
    }
    const co = e.target.closest('[data-course-open]');
    if (co && !e.target.closest('a[href]')) { e.preventDefault(); openModal(co.dataset.courseOpen); return; }
    const ab = e.target.closest('[data-action]');
    if (ab) {
      const a = ab.dataset.action;
      if (a === 'modal-close') closeModal();
      else if (a === 'reveal-card') { state.revealed = true; renderActive(); }
      else if (a === 'rate-card') rateCurrentCard(ab.dataset.known === '1');
      else if (a === 'prev-card' || a === 'next-card') {
        if (state.deckIds.length) { state.deckIndex = (state.deckIndex + (a === 'next-card' ? 1 : -1) + state.deckIds.length) % state.deckIds.length; state.revealed = false; renderActive(); }
      } else if (a === 'shuffle-deck') {
        for (let i = state.deckIds.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [state.deckIds[i], state.deckIds[j]] = [state.deckIds[j], state.deckIds[i]]; }
        state.deckIndex = 0; state.revealed = false; renderActive(); showToast('Deck shuffled');
      } else if (a === 'reset-deck-filters') { state.deckTerm = 'all'; state.deckCourse = 'all'; state.deckScope = 'all'; rebuildDeck(); renderActive(); }
      else if (a === 'reset-mastery') {
        Object.keys(state.mastery).forEach(k => { if (k.startsWith(DEG_ID + '::')) delete state.mastery[k]; });
        saveMastery(); rebuildDeck(); renderActive(); showToast('Mastery reset');
      } else if (a === 'recall-course') {
        const c = COURSES[ab.dataset.course];
        if (c) { state.deckTerm = 'all'; state.deckCourse = c.id; state.deckScope = 'all'; state.recallView = 'cards'; rebuildDeck(); navigate('recall'); }
      } else if (a === 'expand-chapters') modalScroll.querySelectorAll('details.chapter').forEach(d => { d.open = true; });
      else if (a === 'collapse-chapters') modalScroll.querySelectorAll('details.chapter').forEach(d => { d.open = false; });
      else if (a === 'copy-course') {
        const c = COURSES[ab.dataset.course];
        if (c) { copyText(`${c.code} — ${c.title}\n${termOf(c).label} · ${c.grade || ''}\n${c.summary || ''}`); showToast('Summary copied'); }
      } else if (a === 'print-view') {
        window.print();
      } else if (a === 'prev-view' || a === 'next-view') {
        const order = Array.from(tabbar.querySelectorAll('.tab')).map(b => b.dataset.tab);
        const idx = order.indexOf(activeView);
        navigate(order[(idx + (a === 'next-view' ? 1 : -1) + order.length) % order.length]);
      }
      return;
    }
    const at = e.target.closest('[data-atlas-theme]');
    if (at) { state.atlasTheme = at.dataset.atlasTheme; updateAtlasDom(); return; }
    const mt2 = e.target.closest('[data-mx-theme]');
    if (mt2) {
      state.mxTheme = mt2.dataset.mxTheme;
      const mx = document.querySelector('.matrix');
      if (mx) {
        mx.classList.toggle('has-focus', state.mxTheme !== 'all');
        mx.querySelectorAll('[data-mx-row]').forEach(el => el.classList.toggle('active', state.mxTheme === 'all' || el.dataset.mxRow === state.mxTheme));
      }
      document.querySelectorAll('[data-mx-theme]').forEach(b => b.classList.toggle('active', b.dataset.mxTheme === state.mxTheme));
      return;
    }
    const rv = e.target.closest('[data-recall-view]');
    if (rv) { state.recallView = rv.dataset.recallView; if (state.recallView === 'cards') rebuildDeck(); renderActive(); return; }
    const sb = e.target.closest('[data-scroll]');
    if (sb) { const el = document.getElementById(sb.dataset.scroll); if (el) el.scrollIntoView({ behavior: 'smooth' }); return; }
    const anGrade = e.target.closest('[data-an-grade]');
    if (anGrade) {
      const g = anGrade.dataset.anGrade;
      state.anGradeFilter.hidden[g] = !state.anGradeFilter.hidden[g];
      renderActive();
      return;
    }
    const anFilt = e.target.closest('[data-an-filter]');
    if (anFilt) { state.anLedgerFilter = anFilt.dataset.anFilter; updateAnLedgerDom(); return; }
    const anSort = e.target.closest('[data-an-sort]');
    if (anSort) {
      const k = anSort.dataset.anSort;
      if (state.anLedgerSort.key === k) state.anLedgerSort.dir = state.anLedgerSort.dir === 'asc' ? 'desc' : 'asc';
      else state.anLedgerSort = { key: k, dir: k === 'code' ? 'asc' : 'desc' };
      updateAnLedgerDom();
      return;
    }
    const anDom = e.target.closest('[data-an-domain]');
    if (anDom) {
      state.anDomain = anDom.dataset.anDomain;
      document.querySelectorAll('[data-an-domain]').forEach(el => el.classList.toggle('active', el.dataset.anDomain === state.anDomain));
      const p = document.getElementById('an-domain-detail');
      if (p) p.innerHTML = anDomainDetailHtml(state.anDomain);
      return;
    }
    const anCat = e.target.closest('[data-an-catcell]');
    if (anCat && !anCat.disabled) {
      state.anCatCell = anCat.dataset.anCatcell;
      document.querySelectorAll('[data-an-catcell]').forEach(el => el.classList.toggle('active', el.dataset.anCatcell === state.anCatCell));
      const p = document.getElementById('an-cat-detail');
      if (p) p.innerHTML = anCatDetailHtml(state.anCatCell);
      return;
    }
    const anGran = e.target.closest('[data-an-gran]');
    if (anGran) {
      state.anGranOrder = anGran.dataset.anGran;
      document.querySelectorAll('[data-an-gran]').forEach(el => el.classList.toggle('active', el.dataset.anGran === state.anGranOrder));
      const p = document.getElementById('an-gran-body');
      if (p) p.innerHTML = anGranRowsHtml();
      return;
    }
    const anScen = e.target.closest('[data-an-scen]');
    if (anScen) {
      state.anScenario = anScen.dataset.anScen;
      document.querySelectorAll('[data-an-scen]').forEach(el => el.classList.toggle('active', el.dataset.anScen === state.anScenario));
      const p = document.getElementById('an-scen-detail');
      if (p) p.innerHTML = anScenarioDetailHtml(state.anScenario);
      const sel = document.getElementById('an-scen-sel');
      if (sel) sel.value = 'all';
      return;
    }
    const srt = e.target.closest('[data-sort]');
    if (srt) {
      const k = srt.dataset.sort;
      if (state.registerSort.key === k) state.registerSort.dir = state.registerSort.dir === 'asc' ? 'desc' : 'asc';
      else state.registerSort = { key: k, dir: ['score', 'units'].includes(k) ? 'desc' : 'asc' };
      updateAtlasDom();
    }
  });

  document.addEventListener('change', e => {
    const t = e.target;
    if (t.id === 'mobile-nav-select') navigate(t.value);
    else if (t.id === 'deck-term') { state.deckTerm = t.value; state.deckCourse = 'all'; rebuildDeck(); renderActive(); }
    else if (t.id === 'deck-course') { state.deckCourse = t.value; rebuildDeck(); renderActive(); }
    else if (t.id === 'deck-scope') { state.deckScope = t.value; rebuildDeck(); renderActive(); }
    else if (t.id === 'vault-term') { state.vaultTerm = t.value; const c = document.getElementById('vault-results'); if (c) c.innerHTML = vaultCardsHtml(); const cnt = document.getElementById('vault-count'); if (cnt) cnt.textContent = `${vaultFilteredCards().length} / ${TOTAL_RECALL_CARDS}`; }
    else if (t.id === 'an-scen-sel') {
      state.anScenario = t.value;
      document.querySelectorAll('[data-an-scen]').forEach(el => el.classList.toggle('active', el.dataset.anScen === state.anScenario));
      const p = document.getElementById('an-scen-detail');
      if (p) p.innerHTML = anScenarioDetailHtml(state.anScenario);
    }
  });
  document.addEventListener('input', e => {
    const t = e.target;
    if (t.id === 'atlas-search') { state.atlasQuery = t.value; updateAtlasDom(); }
    else if (t.id === 'vault-search') { state.vaultQuery = t.value; const c = document.getElementById('vault-results'); if (c) c.innerHTML = vaultCardsHtml(); const cnt = document.getElementById('vault-count'); if (cnt) cnt.textContent = `${vaultFilteredCards().length} / ${TOTAL_RECALL_CARDS}`; }
    else if (t.id === 'reflection') {
      const cnt = document.getElementById('reflect-count'); if (cnt) cnt.textContent = `${t.value.length} characters`;
      clearTimeout(reflectTimer);
      reflectTimer = setTimeout(() => {
        const ok = saveReflection(t.value);
        const st = document.getElementById('reflect-status');
        if (st) { st.classList.toggle('idle', !ok); st.textContent = ok ? 'Saved locally on this device' : 'Local storage unavailable'; }
      }, 320);
    }
  });
  overlay.addEventListener('click', e => { if (e.target === overlay) closeModal(); });
  document.addEventListener('keydown', e => {
    if (overlay.classList.contains('active') && e.key === 'Escape') { closeModal(); return; }
    if (activeView === 'recall' && state.recallView === 'cards' && !overlay.classList.contains('active')) {
      const tag = (e.target.tagName || '').toLowerCase();
      if (['input', 'select', 'textarea', 'button', 'a'].includes(tag)) return;
      if (e.code === 'Space') { e.preventDefault(); state.revealed = true; renderActive(); }
      else if (state.revealed && (e.key === '1' || e.key === '2')) rateCurrentCard(e.key === '2');
      else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        if (!state.deckIds.length) return;
        state.deckIndex = (state.deckIndex + (e.key === 'ArrowRight' ? 1 : -1) + state.deckIds.length) % state.deckIds.length;
        state.revealed = false; renderActive();
      }
    }
  });
  window.addEventListener('hashchange', handleHash);

  /* ===== Boot ===== */
  buildNav();
  setLiveDate();
  handleHash();
})();
