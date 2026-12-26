/* Cross-Subject Institutional Diagnostic & Improvement Plan (7 Interactive SVG Charts).
 * Reads window.CROSS_ANALYTICS_DATA injected by AcademicRecord/build.py.
 * Focused strictly on repeatable strengths, recurring friction, statistical confidence, and action.
 */
(() => {
  'use strict';

  const DATA = window.CROSS_ANALYTICS_DATA;
  const root = document.getElementById('analytics-app');
  if (!DATA || !root) return;

  const esc = v => String(v ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  const code = c => `<code class="cc-code">${esc(c)}</code>`;

  const SUBJECTS = DATA.subjects || [];
  const STYLES = DATA.styles || [];
  const COURSES = DATA.courses || [];
  const TERMS = DATA.terms || [];
  const PLANNED_2027 = DATA.planned2027 || [];
  const SUBJ_BY_ID = Object.fromEntries(SUBJECTS.map(s => [s.id, s]));
  const STYLE_BY_ID = Object.fromEntries(STYLES.map(s => [s.id, s]));

  const TIER_META = {
    peak:     { label: 'Peak',     cls: 'tp-peak',     rank: 4, color: '#14211e' },
    strong:   { label: 'Strong',   cls: 'tp-strong',   rank: 3, color: '#24736f' },
    solid:    { label: 'Solid',    cls: 'tp-solid',    rank: 2, color: '#a97025' },
    drag:     { label: 'Drag',     cls: 'tp-drag',     rank: 1, color: '#bf4d31' },
    ungraded: { label: 'Ungraded', cls: 'tp-ungraded', rank: 0, color: '#8f938d' },
  };

  const FRICTION_META = {
    'qualitative':        { label: 'Qualitative / Essay', cls: 'fc-qual',   color: '#bf4d31' },
    'exam-heavy':         { label: 'Closed-Book Exam',    cls: 'fc-exam',   color: '#7a4b2a' },
    'term-overload':      { label: 'Credit Overload',     cls: 'fc-load',   color: '#a97025' },
    'specialized-rubric': { label: 'Specialized Rubric',  cls: 'fc-rubric', color: '#5b5b9e' },
  };

  const ASSESSED = COURSES.filter(c => c.tier !== 'ungraded');
  const pct = (n, d) => (d > 0 ? Math.round((n / d) * 100) : 0);
  const psCount = list => list.filter(c => c.tier === 'peak' || c.tier === 'strong').length;
  const peakCount = list => list.filter(c => c.tier === 'peak').length;
  const dragCount = list => list.filter(c => c.tier === 'drag').length;

  // 95% Wilson Score Confidence Interval (returns [low%, high%])
  function wilsonCI(k, n, z = 1.959964) {
    if (n <= 0) return [0, 0];
    const p = k / n;
    const z2 = z * z;
    const denom = 1 + z2 / n;
    const center = (p + z2 / (2 * n)) / denom;
    const half = (z / denom) * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n));
    return [Math.max(0, (center - half) * 100), Math.min(100, (center + half) * 100)];
  }

  const BASELINE_PS = pct(psCount(ASSESSED), ASSESSED.length); // 68%
  const BASELINE_EXACT = ASSESSED.length ? (psCount(ASSESSED) / ASSESSED.length) * 100 : 0;

  // Subject stats sorted by Peak+Strong % descending (tie-break Peak %)
  const SUBJ_STATS = SUBJECTS.map(s => {
    const all = COURSES.filter(c => c.subjectId === s.id);
    const asd = all.filter(c => c.tier !== 'ungraded');
    const peak = peakCount(asd);
    const strong = asd.filter(c => c.tier === 'strong').length;
    const solid = asd.filter(c => c.tier === 'solid').length;
    const drag = dragCount(asd);
    const ungraded = all.length - asd.length;
    const ps = peak + strong;
    const psRate = pct(ps, asd.length);
    const peakRate = pct(peak, asd.length);
    const dragRate = pct(drag, asd.length);
    const floorRate = 100 - dragRate;
    const [ciLo, ciHi] = wilsonCI(ps, asd.length);
    const netDelta = psRate - BASELINE_PS;
    return { ...s, all, asd, peak, strong, solid, drag, ungraded, ps, psRate, peakRate, dragRate, floorRate, ciLo, ciHi, netDelta };
  }).sort((a, b) => (b.netDelta - a.netDelta) || (b.peakRate - a.peakRate));

  const strongestSubj = SUBJ_STATS[0];
  const highestDragSubj = [...SUBJ_STATS].sort((a, b) => (b.dragRate - a.dragRate) || (b.drag - a.drag))[0];
  const appliedList = ASSESSED.filter(c => c.assessmentStyle === 'applied-project');
  const quantList = ASSESSED.filter(c => c.assessmentStyle === 'quant-mixed');
  const examQualList = ASSESSED.filter(c => c.assessmentStyle === 'exam-heavy' || c.assessmentStyle === 'qualitative-essay');
  const appliedPs = pct(psCount(appliedList), appliedList.length);
  const quantPs = pct(psCount(quantList), quantList.length);
  const examQualPs = pct(psCount(examQualList), examQualList.length);
  const appliedEdge = appliedPs - examQualPs;

  const DRAG_COURSES = ASSESSED.filter(c => c.tier === 'drag');
  // Note: A course can have multiple friction tags; Pareto counts primary/all drag occurrences cleanly
  const PARETO_DRIVERS = Object.keys(FRICTION_META).map(id => {
    const hits = DRAG_COURSES.filter(c => (c.frictionTags || []).includes(id));
    return { id, ...FRICTION_META[id], count: hits.length, courses: hits };
  }).sort((a, b) => b.count - a.count);
  const paretoTotal = PARETO_DRIVERS.reduce((s, d) => s + d.count, 0) || 1;
  let cum = 0;
  PARETO_DRIVERS.forEach(d => { cum += d.count; d.cumPct = Math.round((cum / paretoTotal) * 100); });

  const state = {
    activeSubj: strongestSubj ? strongestSubj.id : 'energy-mech',
    radarShowPS: true,
    radarShowPeak: true,
    quadSubj: strongestSubj ? strongestSubj.id : 'energy-mech',
    activeCell: null,
    m4Tab: 'friction',
    frictionFilter: 'all',
    expSubj: 'all',
    expTier: 'all',
    expStyle: 'all',
    expQ: '',
    expSort: 'tier',
    expDir: -1,
  };

  function tierPill(tier) {
    const m = TIER_META[tier] || TIER_META.ungraded;
    return `<span class="tier-pill ${m.cls}">${esc(m.label)}</span>`;
  }

  function courseChips(list, limit = 8) {
    const shown = list.slice(0, limit);
    return shown.map(c =>
      `<a class="course-chip" href="${esc(c.href)}" style="--c:${esc(c.accent)}" title="${esc(c.title)} · ${esc(c.resultLabel)}">` +
      `<b>${esc(c.code)}</b> <span>${esc(c.resultLabel.split(' ')[0])}</span></a>`
    ).join('') + (list.length > limit ? `<span class="course-chip more">+${list.length - limit} more</span>` : '');
  }

  // ===== CHART 1: Diverging Net Advantage vs Personal Baseline SVG (95% Wilson CI) =====
  function renderChart1Diverging() {
    const W = 700, L = 142, R = 64, T = 26, B = 32, rowH = 38;
    const H = T + B + SUBJ_STATS.length * rowH;
    const minD = -80, maxD = 50;
    const x = v => L + ((v - minD) / (maxD - minD)) * (W - L - R);
    const x0 = x(0);
    const ticks = [-60, -40, -20, 0, 20, 40].map(v =>
      `<line x1="${x(v)}" x2="${x(v)}" y1="${T - 6}" y2="${H - B}" stroke="${v === 0 ? '#14211e' : 'rgba(20,33,30,.10)'}" stroke-width="${v === 0 ? 1.6 : 1}" stroke-dasharray="${v === 0 ? '0' : '3 3'}"/>` +
      `<text x="${x(v)}" y="${H - 12}" text-anchor="middle" fill="${v === 0 ? '#14211e' : '#65706a'}" font-family="JetBrains Mono, monospace" font-size="8.5" font-weight="${v === 0 ? 700 : 500}">${v === 0 ? 'Base ' + BASELINE_PS + '%' : (v > 0 ? '+' + v + 'pp' : v + 'pp')}</text>`
    ).join('');

    const rows = SUBJ_STATS.map((s, i) => {
      const cy = T + i * rowH + rowH / 2;
      const isAct = state.activeSubj === s.id;
      const col = s.netDelta >= 0 ? '#24736f' : '#bf4d31';
      const loD = Math.max(minD, s.ciLo - BASELINE_EXACT);
      const hiD = Math.min(maxD, s.ciHi - BASELINE_EXACT);
      const xBar = x(s.netDelta);
      const bx = Math.min(x0, xBar), bw = Math.max(Math.abs(xBar - x0), 2);
      const lblX = s.netDelta >= 0 ? Math.max(x(hiD), xBar) + 7 : Math.min(x(loD), xBar) - 7;
      const anchor = s.netDelta >= 0 ? 'start' : 'end';
      const dStr = `${s.netDelta > 0 ? '+' : ''}${s.netDelta}pp`;
      return `<g class="div-row ${isAct ? 'active' : ''}" data-subj="${esc(s.id)}" style="cursor:pointer">
        <title>${esc(s.label)}: ${s.psRate}% P+S (${dStr} vs ${BASELINE_PS}% base) · 95% Wilson CI [${Math.round(s.ciLo)}%, ${Math.round(s.ciHi)}%] · n=${s.asd.length}</title>
        <rect x="0" y="${cy - rowH / 2 + 2}" width="${W}" height="${rowH - 4}" fill="${isAct ? 'rgba(20,33,30,0.055)' : 'transparent'}" rx="2"/>
        <text x="${L - 10}" y="${cy - 2}" text-anchor="end" fill="#14211e" font-family="JetBrains Mono, monospace" font-size="9" font-weight="700">${esc(s.short)}</text>
        <text x="${L - 10}" y="${cy + 9}" text-anchor="end" fill="#65706a" font-family="JetBrains Mono, monospace" font-size="7.2">n=${s.asd.length} · ${s.psRate}%</text>
        <rect x="${bx}" y="${cy - 7}" width="${bw}" height="14" fill="${col}" opacity="${isAct ? 0.92 : 0.72}" rx="1.5"/>
        <line x1="${x(loD)}" x2="${x(hiD)}" y1="${cy}" y2="${cy}" stroke="#14211e" stroke-width="1.3" opacity="0.72"/>
        <line x1="${x(loD)}" x2="${x(loD)}" y1="${cy - 4}" y2="${cy + 4}" stroke="#14211e" stroke-width="1.3" opacity="0.72"/>
        <line x1="${x(hiD)}" x2="${x(hiD)}" y1="${cy - 4}" y2="${cy + 4}" stroke="#14211e" stroke-width="1.3" opacity="0.72"/>
        <circle cx="${xBar}" cy="${cy}" r="3.6" fill="#faf8f2" stroke="${col}" stroke-width="2"/>
        <text x="${lblX}" y="${cy + 3}" text-anchor="${anchor}" fill="${col}" font-family="JetBrains Mono, monospace" font-size="8.2" font-weight="700">${dStr}</text>
      </g>`;
    }).join('');

    return `<div class="chart-canvas"><svg class="diag-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Diverging net advantage chart vs 68 percent personal baseline with 95 percent Wilson confidence intervals">
      ${ticks}${rows}
    </svg></div>
    <div class="chart-cap"><span>Whiskers = 95% Wilson CI (wider whisker flags small-sample variance, e.g. Silicon/Bio n=4)</span><span>Click any row → inspect full dossier</span></div>`;
  }

  function renderSubjDetail(subjId) {
    const s = SUBJ_STATS.find(x => x.id === subjId);
    if (!s) return '';
    const sorted = [...s.all].sort((a, b) => (TIER_META[b.tier].rank - TIER_META[a.tier].rank) || (b.sortYm - a.sortYm));
    const rows = sorted.map(c =>
      `<a class="subj-detail-row" href="${esc(c.href)}" style="--c:${esc(c.accent)}">
        <div class="sdr-main"><b>${esc(c.code)}</b> <span>${esc(c.shortTitle)}</span><small>${esc(c.degreeShort)} · ${esc(c.termLabel)}</small></div>
        <div class="sdr-right"><span class="sdr-res">${esc(c.resultLabel)}</span>${tierPill(c.tier)}</div>
      </a>`
    ).join('');
    return `<div class="detail-head">
        <div><span class="eyebrow">SUBJECT DOSSIER · ${s.all.length} COURSES</span><h4>${esc(s.label)}</h4></div>
        <span class="ps-badge" style="--c:${s.netDelta >= 0 ? '#24736f' : '#bf4d31'}">${s.psRate}% P+S</span>
      </div>
      <p class="detail-blurb">${esc(s.blurb)} <strong>95% Wilson CI:</strong> ${Math.round(s.ciLo)}%–${Math.round(s.ciHi)}%.</p>
      <div class="detail-mini-stats">
        <div><span>Peak</span><b>${s.peak}</b></div>
        <div><span>Strong</span><b>${s.strong}</b></div>
        <div><span>Solid</span><b>${s.solid}</b></div>
        <div><span>Drag</span><b>${s.drag}</b></div>
      </div>
      <div class="subj-detail-list">${rows}</div>`;
  }

  // ===== CHART 2: 8-Axis Capability Radar SVG (2 Toggleable Polygons) =====
  function renderChart2Radar() {
    const W = 420, H = 370, cx = 210, cy = 188, R = 122;
    const order = ['energy-mech', 'quant-fin', 'stats-econ', 'ml-compute', 'corp-fin', 'silicon-bio', 'econ-strat', 'qual-design']
      .map(id => SUBJ_STATS.find(s => s.id === id)).filter(Boolean);
    const N = order.length;
    const pt = (idx, val) => {
      const ang = -Math.PI / 2 + (idx * 2 * Math.PI) / N;
      const r = (val / 100) * R;
      return [cx + r * Math.cos(ang), cy + r * Math.sin(ang)];
    };
    const rings = [25, 50, 75, 100].map(v => {
      const r = (v / 100) * R;
      return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="rgba(20,33,30,.10)"/>` +
        `<text x="${cx + 4}" y="${cy - r + 10}" fill="#7f8781" font-family="JetBrains Mono, monospace" font-size="7.5">${v}%</text>`;
    }).join('');
    const baseRing = `<circle cx="${cx}" cy="${cy}" r="${(BASELINE_PS / 100) * R}" fill="none" stroke="#14211e" stroke-opacity="0.45" stroke-dasharray="4 4"/>`;
    const spokes = order.map((s, i) => {
      const [ox, oy] = pt(i, 100);
      const [lx, ly] = pt(i, 121);
      const anchor = Math.abs(lx - cx) < 16 ? 'middle' : lx > cx ? 'start' : 'end';
      return `<line x1="${cx}" y1="${cy}" x2="${ox}" y2="${oy}" stroke="rgba(20,33,30,.11)"/>
        <g data-subj-jump="${esc(s.id)}" style="cursor:pointer">
          <title>${esc(s.label)}: ${s.psRate}% P+S · ${s.peakRate}% Peak</title>
          <text x="${lx}" y="${ly + 3}" text-anchor="${anchor}" fill="#14211e" font-family="JetBrains Mono, monospace" font-size="8.2" font-weight="700">${esc(s.short)}</text>
          <text x="${lx}" y="${ly + 13}" text-anchor="${anchor}" fill="#65706a" font-family="JetBrains Mono, monospace" font-size="7">${s.psRate}%</text>
        </g>`;
    }).join('');

    const polyPS = order.map((s, i) => pt(i, s.psRate).map(v => v.toFixed(1)).join(',')).join(' ');
    const polyPeak = order.map((s, i) => pt(i, s.peakRate).map(v => v.toFixed(1)).join(',')).join(' ');
    const dotsPS = state.radarShowPS ? order.map((s, i) => {
      const [dx, dy] = pt(i, s.psRate);
      return `<circle cx="${dx}" cy="${dy}" r="3.4" fill="#24736f" stroke="#faf8f2" stroke-width="1.2"/>`;
    }).join('') : '';
    const dotsPeak = state.radarShowPeak ? order.map((s, i) => {
      const [dx, dy] = pt(i, s.peakRate);
      return `<circle cx="${dx}" cy="${dy}" r="3.2" fill="#bf4d31" stroke="#faf8f2" stroke-width="1.2"/>`;
    }).join('') : '';

    return `<div class="legend-toggle-row">
      <button type="button" class="legend-btn ${state.radarShowPS ? 'active' : ''}" data-radar="ps"><i class="lg-dot" style="background:#24736f"></i>Peak+Strong %</button>
      <button type="button" class="legend-btn ${state.radarShowPeak ? 'active' : ''}" data-radar="peak"><i class="lg-dot" style="background:#bf4d31"></i>Peak Ceiling %</button>
      <span class="lg-ref">--- ${BASELINE_PS}% base</span>
    </div>
    <div class="chart-canvas"><svg class="diag-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="8-axis capability radar comparing Peak+Strong and Peak Ceiling percentages">
      ${rings}${baseRing}${spokes}
      ${state.radarShowPS ? `<polygon points="${polyPS}" fill="rgba(36,115,111,0.20)" stroke="#24736f" stroke-width="2.1"/>` : ''}
      ${state.radarShowPeak ? `<polygon points="${polyPeak}" fill="rgba(191,77,49,0.12)" stroke="#bf4d31" stroke-width="1.8" stroke-dasharray="5 3"/>` : ''}
      ${dotsPS}${dotsPeak}
    </svg></div>`;
  }

  // ===== CHART 3: Strength × Reliability Quadrant Scatter SVG =====
  function renderChart3Quadrant() {
    const W = 440, H = 370, L = 48, R = 22, T = 26, B = 44;
    const x = v => L + ((v - 40) / 65) * (W - L - R);   // Floor: 40–105%
    const y = v => T + ((108 - v) / 108) * (H - T - B); // P+S: 0–108%
    const xMid = x(75), yMid = y(BASELINE_PS);

    const grid = [50, 75, 100].map(v =>
      `<line x1="${x(v)}" x2="${x(v)}" y1="${T}" y2="${H - B}" stroke="rgba(20,33,30,.08)"/>` +
      `<text x="${x(v)}" y="${H - B + 14}" text-anchor="middle" fill="#65706a" font-family="JetBrains Mono, monospace" font-size="8">${v}%</text>`
    ).join('') + [0, 25, 50, 75, 100].map(v =>
      `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="rgba(20,33,30,.08)"/>` +
      `<text x="${L - 7}" y="${y(v) + 3}" text-anchor="end" fill="#65706a" font-family="JetBrains Mono, monospace" font-size="8">${v}%</text>`
    ).join('');

    // Explicit non-overlapping label nudges + tiny tie-break offsets for overlapping (89%, 89%) dots
    const NUDGE = {
      'energy-mech': [-4, 24],
      'quant-fin':   [-38, -2],
      'stats-econ':  [40, -1],
      'ml-compute':  [0, 22],
      'corp-fin':    [0, -17],
      'silicon-bio': [0, -14],
      'econ-strat':  [0, 19],
      'qual-design': [8, -14],
    };
    const TIE_OFFSET = {
      'quant-fin':  [-1.6, 1.4],
      'stats-econ': [1.6, -1.4],
    };

    const bubbles = SUBJ_STATS.map(s => {
      const [ox, oy] = TIE_OFFSET[s.id] || [0, 0];
      const cx = x(Math.max(42, Math.min(100, s.floorRate + ox)));
      const cy = y(Math.max(0, Math.min(100, s.psRate + oy)));
      const r = 6.5 + Math.sqrt(s.asd.length) * 2.5;
      const isAct = state.quadSubj === s.id;
      const col = s.psRate >= BASELINE_PS && s.floorRate >= 75 ? '#24736f' : s.psRate >= BASELINE_PS ? '#a97025' : s.floorRate >= 75 ? '#34647a' : '#bf4d31';
      const [nx, ny] = NUDGE[s.id] || [0, -14];
      return `<g class="quad-pt" data-quad="${esc(s.id)}" style="cursor:pointer">
        <title>${esc(s.label)}: Floor ${s.floorRate}% (100%−${s.dragRate}% drag) · P+S ${s.psRate}% · n=${s.asd.length}</title>
        <circle cx="${cx}" cy="${cy}" r="${r}" fill="${col}" fill-opacity="${isAct ? 0.90 : 0.62}" stroke="${isAct ? '#14211e' : '#faf8f2'}" stroke-width="${isAct ? 2.4 : 1.5}"/>
        <text x="${cx + nx}" y="${cy + ny}" text-anchor="middle" fill="#14211e" font-family="JetBrains Mono, monospace" font-size="7.2" font-weight="700">${esc(s.short)}</text>
      </g>`;
    }).join('');

    return `<div class="chart-canvas"><svg class="diag-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Strength versus Reliability quadrant scatter plot">
      <rect x="${xMid}" y="${T}" width="${W - R - xMid}" height="${yMid - T}" fill="rgba(36,115,111,0.06)"/>
      <rect x="${L}" y="${yMid}" width="${xMid - L}" height="${H - B - yMid}" fill="rgba(191,77,49,0.06)"/>
      ${grid}
      <line x1="${xMid}" x2="${xMid}" y1="${T}" y2="${H - B}" stroke="#14211e" stroke-opacity="0.45" stroke-dasharray="4 4"/>
      <line x1="${L}" x2="${W - R}" y1="${yMid}" y2="${yMid}" stroke="#14211e" stroke-opacity="0.45" stroke-dasharray="4 4"/>
      <text x="${xMid + 8}" y="${T + 12}" text-anchor="start" fill="#1b5954" font-family="JetBrains Mono, monospace" font-size="6.8" font-weight="700">CORE MOAT</text>
      <text x="${L + 6}" y="${T + 12}" text-anchor="start" fill="#7e5a1d" font-family="JetBrains Mono, monospace" font-size="6.8" font-weight="700">HIGH-VARIANCE UPSIDE</text>
      <text x="${W - R - 6}" y="${H - B - 6}" text-anchor="end" fill="#34647a" font-family="JetBrains Mono, monospace" font-size="6.8" font-weight="700">SAFE FLOOR</text>
      <text x="${L + 6}" y="${H - B - 6}" text-anchor="start" fill="#9c3420" font-family="JetBrains Mono, monospace" font-size="6.8" font-weight="700">CONSISTENT FRICTION</text>
      ${bubbles}
      <text x="${(L + W - R) / 2}" y="${H - 8}" text-anchor="middle" fill="#4f5a54" font-family="JetBrains Mono, monospace" font-size="7.8">Floor Protection (100% − Drag %)</text>
      <text x="12" y="${(T + H - B) / 2}" text-anchor="middle" transform="rotate(-90 12 ${(T + H - B) / 2})" fill="#4f5a54" font-family="JetBrains Mono, monospace" font-size="7.8">Excellence (Peak+Strong %)</text>
    </svg></div>
    <div id="quad-callout" class="quad-callout">${renderQuadCallout(state.quadSubj)}</div>`;
  }

  function renderQuadCallout(subjId) {
    const s = SUBJ_STATS.find(x => x.id === subjId);
    if (!s) return '';
    const quad = s.psRate >= BASELINE_PS && s.floorRate >= 75 ? 'Core Moat' : s.psRate >= BASELINE_PS ? 'High-Variance Upside' : s.floorRate >= 75 ? 'Safe Floor' : 'Consistent Friction';
    return `<div><b>${esc(s.label)}</b> · <span class="quad-tag">${quad}</span><small>Floor ${s.floorRate}% · P+S ${s.psRate}% (${s.ps}/${s.asd.length}) · Drag ${s.drag} · CI ${Math.round(s.ciLo)}–${Math.round(s.ciHi)}%</small></div>
      <button type="button" class="link-btn" data-jump-subj="${esc(s.id)}">Open dossier ↑</button>`;
  }

  // ===== CHART 4: Assessment-Style Lift Dumbbell SVG =====
  function renderChart4Dumbbell() {
    const rows = [
      { label: 'ALL ASSESSED', app: appliedPs, qm: quantPs, eq: examQualPs, n: ASSESSED.length },
    ];
    SUBJ_STATS.forEach(s => {
      const a = s.asd.filter(c => c.assessmentStyle === 'applied-project');
      const q = s.asd.filter(c => c.assessmentStyle === 'quant-mixed');
      const e = s.asd.filter(c => c.assessmentStyle === 'exam-heavy' || c.assessmentStyle === 'qualitative-essay');
      const present = (a.length > 0 ? 1 : 0) + (q.length > 0 ? 1 : 0) + (e.length > 0 ? 1 : 0);
      if (present >= 2) {
        rows.push({
          label: s.short,
          app: a.length ? pct(psCount(a), a.length) : null,
          qm: q.length ? pct(psCount(q), q.length) : null,
          eq: e.length ? pct(psCount(e), e.length) : null,
          n: s.asd.length,
        });
      }
    });

    const W = 740, L = 112, R = 76, T = 28, B = 28, rowH = 34;
    const H = T + B + rows.length * rowH;
    const x = v => L + (v / 100) * (W - L - R);
    const grid = [0, 25, 50, 75, 100].map(v =>
      `<line x1="${x(v)}" x2="${x(v)}" y1="${T - 6}" y2="${H - B}" stroke="rgba(20,33,30,.09)" stroke-dasharray="${v === 50 ? '3 3' : '0'}"/>` +
      `<text x="${x(v)}" y="${H - 10}" text-anchor="middle" fill="#65706a" font-family="JetBrains Mono, monospace" font-size="8">${v}%</text>`
    ).join('');

    const body = rows.map((r, i) => {
      const cy = T + i * rowH + rowH / 2;
      const vals = [r.app, r.qm, r.eq].filter(v => v !== null);
      const lo = Math.min(...vals), hi = Math.max(...vals);
      const lift = (r.app !== null && r.eq !== null) ? r.app - r.eq : hi - lo;
      const isAll = i === 0;
      return `<g>
        ${isAll ? `<rect x="0" y="${cy - rowH / 2 + 2}" width="${W}" height="${rowH - 4}" fill="rgba(20,33,30,0.045)" rx="2"/>` : ''}
        <text x="${L - 10}" y="${cy + 3}" text-anchor="end" fill="#14211e" font-family="JetBrains Mono, monospace" font-size="${isAll ? 8.6 : 8}" font-weight="700">${esc(r.label)}</text>
        <line x1="${x(lo)}" x2="${x(hi)}" y1="${cy}" y2="${cy}" stroke="#14211e" stroke-opacity="0.32" stroke-width="2.4"/>
        ${r.eq !== null ? `<circle cx="${x(r.eq)}" cy="${cy}" r="5" fill="#bf4d31" stroke="#faf8f2" stroke-width="1.3"><title>${esc(r.label)} Exam/Qual: ${r.eq}% P+S</title></circle>` : ''}
        ${r.qm !== null ? `<circle cx="${x(r.qm)}" cy="${cy}" r="5" fill="#a97025" stroke="#faf8f2" stroke-width="1.3"><title>${esc(r.label)} Quant/Mixed: ${r.qm}% P+S</title></circle>` : ''}
        ${r.app !== null ? `<circle cx="${x(r.app)}" cy="${cy}" r="5.5" fill="#24736f" stroke="#faf8f2" stroke-width="1.3"><title>${esc(r.label)} Applied/Project: ${r.app}% P+S</title></circle>` : ''}
        <text x="${W - R + 12}" y="${cy + 3}" fill="${lift >= 25 ? '#24736f' : '#4f5a54'}" font-family="JetBrains Mono, monospace" font-size="8" font-weight="700">${lift >= 0 ? '+' : ''}${lift}pp Δ</text>
      </g>`;
    }).join('');

    return `<div class="chart-canvas"><svg class="diag-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Assessment style lift dumbbell chart">
      ${grid}${body}
    </svg></div>
    <div class="chart-cap">
      <span class="leg-inline"><i style="background:#24736f"></i>Applied/Project &nbsp;<i style="background:#a97025"></i>Quant/Mixed &nbsp;<i style="background:#bf4d31"></i>Exam/Qual</span>
      <span>Overall Applied vs Exam/Qual lift: <b>+${appliedEdge} pp</b></span>
    </div>`;
  }

  // ===== CHART 5: Dual-Axis Friction Root-Cause Pareto Chart SVG =====
  function renderChart5Pareto() {
    const W = 720, H = 250, L = 46, R = 48, T = 26, B = 50;
    const maxC = Math.max(...PARETO_DRIVERS.map(d => d.count), 1) + 2;
    const slotW = (W - L - R) / PARETO_DRIVERS.length;
    const barW = Math.min(82, slotW * 0.56);
    const yL = v => T + ((maxC - v) / maxC) * (H - T - B);
    const yR = v => T + ((100 - v) / 100) * (H - T - B);

    const grid = [0, 25, 50, 75, 100].map(v =>
      `<line x1="${L}" x2="${W - R}" y1="${yR(v)}" y2="${yR(v)}" stroke="rgba(20,33,30,.08)" stroke-dasharray="${v === 50 ? '3 3' : '0'}"/>` +
      `<text x="${W - R + 7}" y="${yR(v) + 3}" fill="#bf4d31" font-family="JetBrains Mono, monospace" font-size="8">${v}%</text>`
    ).join('');

    const bars = PARETO_DRIVERS.map((d, i) => {
      const cx = L + slotW * i + slotW / 2;
      const isAct = state.frictionFilter === d.id;
      const bh = (H - B) - yL(d.count);
      return `<g class="pareto-bar" data-pareto="${esc(d.id)}" style="cursor:pointer">
        <title>${esc(d.label)}: ${d.count} drag-tagged occurrences (${d.cumPct}% cumulative). Click to filter ledger below.</title>
        <rect x="${cx - barW / 2}" y="${yL(d.count)}" width="${barW}" height="${bh}" fill="${d.color}" opacity="${isAct ? 1 : 0.78}" stroke="${isAct ? '#14211e' : 'none'}" stroke-width="2" rx="2"/>
        <text x="${cx}" y="${yL(d.count) - 6}" text-anchor="middle" fill="#14211e" font-family="JetBrains Mono, monospace" font-size="9" font-weight="700">${d.count}</text>
        <text x="${cx}" y="${H - B + 16}" text-anchor="middle" fill="#14211e" font-family="JetBrains Mono, monospace" font-size="7.6" font-weight="700">${esc(d.label)}</text>
      </g>`;
    }).join('');

    const cumPts = PARETO_DRIVERS.map((d, i) => [L + slotW * i + slotW / 2, yR(d.cumPct)]);
    const cumPath = cumPts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' ');
    const cumDots = cumPts.map((p, i) =>
      `<circle cx="${p[0]}" cy="${p[1]}" r="4.2" fill="#faf8f2" stroke="#bf4d31" stroke-width="2" pointer-events="none"/>` +
      `<text x="${p[0]}" y="${p[1] - 9}" text-anchor="middle" fill="#bf4d31" font-family="JetBrains Mono, monospace" font-size="7.6" font-weight="700" pointer-events="none">${PARETO_DRIVERS[i].cumPct}%</text>`
    ).join('');

    return `<div class="chart-canvas"><svg class="diag-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Dual-axis friction root-cause Pareto chart">
      ${grid}${bars}
      <path d="${cumPath}" fill="none" stroke="#bf4d31" stroke-width="2.1" pointer-events="none"/>
      ${cumDots}
      <text x="12" y="${(T + H - B) / 2}" text-anchor="middle" transform="rotate(-90 12 ${(T + H - B) / 2})" fill="#4f5a54" font-family="JetBrains Mono, monospace" font-size="7.5">Drag Occurrences</text>
      <text x="${W - 10}" y="${(T + H - B) / 2}" text-anchor="middle" transform="rotate(90 ${W - 10} ${(T + H - B) / 2})" fill="#bf4d31" font-family="JetBrains Mono, monospace" font-size="7.5">Cumulative %</text>
    </svg></div>
    <div class="chart-cap"><span>Click any bar to filter the Friction Audit Ledger below · courses may carry multiple drivers</span><span>${DRAG_COURSES.length} drag courses total (${paretoTotal} tagged driver hits)</span></div>`;
  }

  // ===== CHART 6: Workload Compression vs. Performance SVG =====
  function renderChart6Workload() {
    const bands = [
      { id: 'low',      label: 'Light (1–2)',    sub: 'Focused sprint' },
      { id: 'standard', label: 'Standard (3–4)', sub: 'Sustainable core' },
      { id: 'heavy',    label: 'Heavy (5)',      sub: 'Peak load' },
      { id: 'overload', label: 'Overload (6–7)', sub: 'Bandwidth cliff' },
    ].map(b => {
      const ts = TERMS.filter(t => t.loadBand === b.id && t.assessedCount > 0 && t.psRate !== null);
      const meanPs = ts.length ? Math.round(ts.reduce((s, t) => s + t.psRate, 0) / ts.length) : 0;
      const meanDrag = ts.length ? Math.round(ts.reduce((s, t) => s + (t.dragRate || 0), 0) / ts.length) : 0;
      const minPs = ts.length ? Math.min(...ts.map(t => t.psRate)) : 0;
      const maxPs = ts.length ? Math.max(...ts.map(t => t.psRate)) : 0;
      return { ...b, ts, meanPs, meanDrag, minPs, maxPs };
    });

    const W = 720, H = 250, L = 46, R = 26, T = 26, B = 48;
    const slotW = (W - L - R) / bands.length;
    const barW = Math.min(76, slotW * 0.48);
    const y = v => T + ((108 - v) / 108) * (H - T - B);
    const grid = [0, 25, 50, 75, 100].map(v =>
      `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="rgba(20,33,30,.08)" stroke-dasharray="${v === BASELINE_PS ? '4 4' : '0'}"/>` +
      `<text x="${L - 7}" y="${y(v) + 3}" text-anchor="end" fill="#65706a" font-family="JetBrains Mono, monospace" font-size="8">${v}%</text>`
    ).join('');

    const content = bands.map((b, i) => {
      const cx = L + slotW * i + slotW / 2;
      const bh = y(0) - y(b.meanPs);
      const col = b.id === 'low' || b.id === 'standard' ? '#24736f' : b.id === 'heavy' ? '#a97025' : '#bf4d31';
      const dots = b.ts.map((t, ti) => {
        const jx = cx + (ti - (b.ts.length - 1) / 2) * 10;
        return `<a href="${esc(t.href)}"><circle cx="${jx}" cy="${y(t.psRate)}" r="4" fill="${t.accent}" stroke="#faf8f2" stroke-width="1.2"><title>${esc(t.degreeShort)} · ${esc(t.label)}: ${t.psRate}% P+S (${t.coursesCount} courses)</title></circle></a>`;
      }).join('');
      return `<g>
        <rect x="${cx - barW / 2}" y="${y(b.meanPs)}" width="${barW}" height="${bh}" fill="${col}" opacity="0.26" stroke="${col}" stroke-width="1.5" rx="2"/>
        <line x1="${cx}" x2="${cx}" y1="${y(b.maxPs)}" y2="${y(b.minPs)}" stroke="#14211e" stroke-opacity="0.45" stroke-width="1.2"/>
        ${dots}
        <text x="${cx}" y="${Math.min(y(b.meanPs), y(b.maxPs)) - 8}" text-anchor="middle" fill="#14211e" font-family="JetBrains Mono, monospace" font-size="8.8" font-weight="700">${b.meanPs}% avg</text>
        <text x="${cx}" y="${H - B + 15}" text-anchor="middle" fill="#14211e" font-family="JetBrains Mono, monospace" font-size="7.8" font-weight="700">${esc(b.label)}</text>
        <text x="${cx}" y="${H - B + 26}" text-anchor="middle" fill="#65706a" font-family="JetBrains Mono, monospace" font-size="6.8">n=${b.ts.length} terms · ${b.meanDrag}% drag</text>
      </g>`;
    }).join('');

    return `<div class="chart-canvas"><svg class="diag-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Workload compression versus performance by term load band">
      ${grid}${content}
    </svg></div>
    <div class="chart-cap"><span>Dots = individual completed terms (hover for detail, click → term dossier)</span><span>Whiskers = min–max term P+S % inside each load band</span></div>`;
  }

  // ===== CHART 7: 15-Year Consistency Control Chart & 3-Term Rolling Trend SVG =====
  function renderChart7Control() {
    const pts = TERMS.filter(t => t.assessedCount > 0 && t.peakStrongPct !== null);
    const rolling = pts.map((_, i) => {
      const slice = pts.slice(Math.max(0, i - 2), i + 1);
      return slice.reduce((s, p) => s + p.peakStrongPct, 0) / slice.length;
    });
    const W = 820, H = 270, L = 46, R = 24, T = 30, B = 68;
    const x = i => L + (i / Math.max(pts.length - 1, 1)) * (W - L - R);
    const y = v => T + ((105 - v) / 105) * (H - T - B);
    const bandTop = y(Math.min(100, BASELINE_PS + 18)), bandBot = y(Math.max(0, BASELINE_PS - 18));

    const grid = [0, 25, 50, 75, 100].map(v =>
      `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="rgba(20,33,30,.08)"/>` +
      `<text x="${L - 7}" y="${y(v) + 3}" text-anchor="end" fill="#65706a" font-family="JetBrains Mono, monospace" font-size="8">${v}%</text>`
    ).join('');
    const lineRaw = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${x(i).toFixed(1)} ${y(p.peakStrongPct).toFixed(1)}`).join(' ');
    const lineRoll = rolling.map((v, i) => `${i === 0 ? 'M' : 'L'} ${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(' ');

    const dots = pts.map((p, i) => {
      const lbl = p.shortLabel.replace('MDASC ', 'MD ').replace('MFin ', 'MF ');
      const showLbl = i % 2 === 0 || i === pts.length - 1 || p.dragCount >= 2;
      const isDip = p.peakStrongPct <= 40;
      return `<g class="rebound-pt" data-href="${esc(p.href)}" style="cursor:pointer">
        <title>${esc(p.degreeShort)} · ${esc(p.label)}: ${p.peakStrongPct}% P+S (${p.peakStrongCount}/${p.assessedCount}, ${p.dragCount} drag) · 3-term avg ${Math.round(rolling[i])}%</title>
        <circle cx="${x(i)}" cy="${y(p.peakStrongPct)}" r="${isDip ? 6 : 4.5}" fill="${p.accent}" stroke="#faf8f2" stroke-width="1.6"/>
        ${isDip ? `<text x="${x(i)}" y="${y(p.peakStrongPct) + 15}" text-anchor="middle" fill="#bf4d31" font-family="JetBrains Mono, monospace" font-size="7.2" font-weight="700">${p.peakStrongPct}%</text>` : ''}
        ${showLbl ? `<text x="${x(i)}" y="${H - B + 14}" text-anchor="end" transform="rotate(-36 ${x(i)} ${H - B + 14})" fill="#4f5a54" font-family="JetBrains Mono, monospace" font-size="7.2">${esc(lbl)}</text>` : ''}
      </g>`;
    }).join('');

    return `<div class="cadence-wrap"><svg class="rebound-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="15-year consistency control chart with 3-term rolling trend">
      <rect x="${L}" y="${bandTop}" width="${W - L - R}" height="${bandBot - bandTop}" fill="rgba(36,115,111,0.08)"/>
      <line x1="${L}" x2="${W - R}" y1="${y(BASELINE_PS)}" y2="${y(BASELINE_PS)}" stroke="#24736f" stroke-opacity="0.55" stroke-dasharray="4 4"/>
      ${grid}
      <path d="${lineRaw}" fill="none" stroke="rgba(20,33,30,0.38)" stroke-width="1.5" stroke-linejoin="round"/>
      <path d="${lineRoll}" fill="none" stroke="#14211e" stroke-width="2.5" stroke-linejoin="round"/>
      ${dots}
    </svg></div>
    <div class="rebound-callouts">
      <div class="rc-pill"><b>Y2S1 → Y3S1</b><span>36 cr overload dip (33% P+S) → surged to <b>100% P+S</b> next term.</span></div>
      <div class="rc-pill"><b>MFin Mich → Capstone</b><span>Exam crunch (40% P+S) → ${code('MFIN26')} <b>80/100</b> (+8 vs avg).</span></div>
      <div class="rc-pill"><b>MDASC Y1 → Capstone</b><span>Early coding B+ → ${code('DASC7600')} <b>A+</b> (NLP QWK 0.798).</span></div>
      <div class="rc-pill"><b>Sp ’26 → Su ’26</b><span>Specialized rubric (${code('ENGIN 281')} 94.3%) → <b>100% P+S</b> rebound.</span></div>
    </div>`;
  }

  // ===== Clean Advantages & Disadvantages Cards (NO raw backticks!) =====
  const ADVANTAGES = [
    {
      title: 'Quant Modelling, Derivatives & Optimization',
      desc: 'Pricing formulas, fixed income math, credit models, and convex optimization consistently convert near the top across HKU, Cambridge, and Berkeley.',
      courses: COURSES.filter(c => ['fina0301', 'fina0104', 'fina0804', 'mfin29', 'mfin10', 'optimization', 'mfin34'].includes(c.id)),
      noteHtml: 'Zero drag entries in Derivatives, Fixed Income, or Optimization across 15 years.',
    },
    {
      title: 'Statistics, Econometrics & Applied ML / NLP',
      desc: 'Empirical estimation, probability, deep learning, and end-to-end NLP pipelines hit Peak/Strong whenever graded on measurable accuracy.',
      courses: COURSES.filter(c => ['stat1301', 'stat1323', 'econ0701', 'mfin3', 'comp7404', 'dasc7606', 'icom6044', 'dasc7600', 'dsml', 'python'].includes(c.id)),
      noteHtml: `Capstone ${code('DASC7600')} A+ and ML labs ${code('ENGIN 236B')} / ${code('235A')} all hit top tier.`,
    },
    {
      title: 'End-to-End Capstones & Systems Projects',
      desc: 'Multi-week deliverables with real datasets, codebases, and iterative feedback produce your highest Peak+Strong conversion rate.',
      courses: appliedList.filter(c => c.tier === 'peak' || c.tier === 'strong').slice(0, 10),
      noteHtml: `${psCount(appliedList)} / ${appliedList.length} (${appliedPs}%) applied/project courses finish Peak or Strong.`,
    },
    {
      title: 'First-Principles Physical Engineering',
      desc: 'Mechanics, thermodynamics, energy grids, and device fabrication translate cleanly from math/finance intuition — nearly spotless results.',
      courses: COURSES.filter(c => (c.subjectId === 'energy-mech' && c.id !== 'phys0003') || c.id === 'fabrication'),
      noteHtml: `All 9 Berkeley Energy/Mechanics courses + ${code('ENGIN 282')} finished A / A+ (98–100%).`,
    },
  ];

  const DISADVANTAGES = [
    {
      title: 'Qualitative, Historical & Essay-Weighted Rubrics',
      desc: 'Subjective writing, historical short-answers, and broad common-core rubrics drive a disproportionate share of your lowest marks.',
      courses: COURSES.filter(c => c.frictionTags.includes('qualitative') && (c.tier === 'drag' || c.tier === 'solid')),
      noteHtml: `Key hits: ${code('MFIN21')} (32% vs 69 avg), ${code('MFIN33')} (59%), ${code('CCGL9010')} (B+), ${code('CCST9015')} (B).`,
    },
    {
      title: 'Closed-Book Unseen Finance / Accounting Exams',
      desc: 'Timed memorization and high-variance 100% finals underperform coursework-backed and open-book quantitative formats.',
      courses: COURSES.filter(c => c.assessmentStyle === 'exam-heavy' && (c.tier === 'drag' || c.tier === 'solid')),
      noteHtml: `Includes MFin Michaelmas (${code('MFIN7')} 59%, ${code('MFIN9')} 58%) and ${code('FINA0501')} / ${code('FINA0106')} / ${code('FINA0102')} (B+).`,
    },
    {
      title: 'High-Concurrency / Credit-Overload Terms',
      desc: 'When simultaneous deadlines stack above sustainable bandwidth, even core quantitative courses dip below baseline before rebounding.',
      courses: COURSES.filter(c => c.frictionTags.includes('term-overload')),
      noteHtml: `Clearest clusters: HKU Y2S1 (36 cr), MFin Michaelmas crunch, and Fall 2026 3-concurrent peak.`,
    },
    {
      title: 'Unfamiliar Specialized Rubrics',
      desc: 'Domain-specific grading conventions outside core mechanics and ML account for your only sub-95% Berkeley scores.',
      courses: COURSES.filter(c => c.frictionTags.includes('specialized-rubric')),
      noteHtml: `Only 2 Berkeley courses below 95%: ${code('ENGIN 281')} (94.3%) and ${code('ENGIN 222')} (90.7%).`,
    },
  ];

  function renderCellDetail(cell) {
    if (!cell) {
      return `<div class="detail-head"><div><span class="eyebrow">CELL INSPECTOR</span><h4>Click any matrix cell</h4></div></div>
        <p class="detail-blurb">Inspect the exact courses sitting at any intersection of Subject Family and Assessment Style.</p>`;
    }
    const s = SUBJ_BY_ID[cell.subj];
    const st = STYLE_BY_ID[cell.style];
    const matches = COURSES.filter(c => c.subjectId === cell.subj && c.assessmentStyle === cell.style && c.tier !== 'ungraded')
      .sort((a, b) => TIER_META[b.tier].rank - TIER_META[a.tier].rank);
    const rate = pct(psCount(matches), matches.length);
    return `<div class="detail-head">
        <div><span class="eyebrow">${esc(s.short)} × ${esc(st.short)}</span><h4>${esc(st.label)} (${matches.length})</h4></div>
        <span class="ps-badge" style="--c:${rate >= 70 ? '#24736f' : rate >= 45 ? '#a97025' : '#bf4d31'}">${rate}% P+S</span>
      </div>
      <div class="subj-detail-list">${matches.map(c =>
        `<a class="subj-detail-row" href="${esc(c.href)}" style="--c:${esc(c.accent)}">
          <div class="sdr-main"><b>${esc(c.code)}</b> <span>${esc(c.shortTitle)}</span><small>${esc(c.degreeShort)} · ${esc(c.termLabel)}</small></div>
          <div class="sdr-right"><span class="sdr-res">${esc(c.resultLabel)}</span>${tierPill(c.tier)}</div>
        </a>`
      ).join('') || '<p class="detail-blurb">No assessed courses in this cell.</p>'}</div>`;
  }

  function renderM4Ledger() {
    const baseList = ASSESSED.filter(c => c.tier === 'drag' || (c.frictionTags && c.frictionTags.length > 0 && c.tier === 'solid'));
    const filtered = state.frictionFilter === 'all' ? baseList : baseList.filter(c => c.frictionTags.includes(state.frictionFilter));
    const chips = [
      ['all', `All (${baseList.length})`],
      ...Object.entries(FRICTION_META).map(([id, m]) => [id, `${m.label} (${baseList.filter(c => c.frictionTags.includes(id)).length})`]),
    ].map(([id, lbl]) => `<button class="chip ${state.frictionFilter === id ? 'active' : ''}" type="button" data-fric="${id}">${esc(lbl)}</button>`).join('');
    return `<div class="filter-set" style="margin:12px 0 10px">${chips}</div>
      <div class="table-scroll"><table class="audit-table">
        <thead><tr><th>Course</th><th>Subject</th><th>Term</th><th>Outcome</th><th>Tier</th><th>Verified Friction Drivers</th></tr></thead>
        <tbody>${filtered.sort((a, b) => TIER_META[a.tier].rank - TIER_META[b.tier].rank).map(c => `<tr class="clickable-row" data-href="${esc(c.href)}">
          <td><b style="color:${esc(c.accent)}">${esc(c.code)}</b> · ${esc(c.shortTitle)}</td>
          <td>${esc(SUBJ_BY_ID[c.subjectId].short)}</td>
          <td>${esc(c.termLabel)}</td>
          <td><b>${esc(c.resultLabel)}</b></td>
          <td>${tierPill(c.tier)}</td>
          <td><div class="fric-tags">${c.frictionTags.map(f => `<span class="fric-chip ${(FRICTION_META[f] || {}).cls || ''}">${esc((FRICTION_META[f] || { label: f }).label)}</span>`).join('')}</div></td>
        </tr>`).join('')}</tbody>
      </table></div>`;
  }

  function filteredExplorerCourses() {
    const q = state.expQ.trim().toLowerCase();
    const list = COURSES.filter(c => {
      if (state.expSubj !== 'all' && c.subjectId !== state.expSubj) return false;
      if (state.expTier !== 'all' && c.tier !== state.expTier) return false;
      if (state.expStyle !== 'all' && c.assessmentStyle !== state.expStyle) return false;
      if (q && !`${c.code} ${c.title} ${c.termLabel} ${c.degreeShort} ${c.resultLabel}`.toLowerCase().includes(q)) return false;
      return true;
    });
    const dir = state.expDir;
    list.sort((a, b) => {
      if (state.expSort === 'code') return dir * a.code.localeCompare(b.code);
      if (state.expSort === 'year') return dir * (a.sortYm - b.sortYm);
      if (state.expSort === 'subject') return dir * a.subjectId.localeCompare(b.subjectId);
      if (state.expSort === 'style') return dir * a.assessmentStyle.localeCompare(b.assessmentStyle);
      return dir * ((TIER_META[a.tier].rank - TIER_META[b.tier].rank) || (a.sortYm - b.sortYm));
    });
    return list;
  }

  function renderExplorerBody() {
    const list = filteredExplorerCourses();
    const asd = list.filter(c => c.tier !== 'ungraded');
    const summary = document.getElementById('exp-summary');
    if (summary) summary.textContent = `${list.length} of ${COURSES.length} courses · ${pct(psCount(asd), asd.length)}% Peak+Strong (n=${asd.length} assessed)`;
    return list.map(c => `<tr class="clickable-row" data-href="${esc(c.href)}">
      <td><b style="color:${esc(c.accent)}">${esc(c.code)}</b></td>
      <td>${esc(c.shortTitle)}</td>
      <td>${esc(SUBJ_BY_ID[c.subjectId].short)}</td>
      <td>${esc((STYLE_BY_ID[c.assessmentStyle] || { short: 'Ungraded' }).short)}</td>
      <td>${esc(c.termLabel)}</td>
      <td><b>${esc(c.resultLabel)}</b></td>
      <td>${tierPill(c.tier)}</td>
    </tr>`).join('') || `<tr><td colspan="7" style="text-align:center;color:var(--muted);padding:20px">No matching courses.</td></tr>`;
  }

  // Dynamic insight metrics for Economist-style action titles & 2-bullet takeaways
  const posSubjs = SUBJ_STATS.filter(s => s.netDelta > 0);
  const posMin = posSubjs.length ? Math.min(...posSubjs.map(s => s.netDelta)) : 0;
  const posMax = posSubjs.length ? Math.max(...posSubjs.map(s => s.netDelta)) : 0;
  const moatSubjs = SUBJ_STATS.filter(s => s.psRate >= BASELINE_PS && s.floorRate >= 75);
  const bandMean = id => {
    const ts = TERMS.filter(t => t.loadBand === id && t.assessedCount > 0 && t.psRate !== null);
    return ts.length ? Math.round(ts.reduce((s, t) => s + t.psRate, 0) / ts.length) : 0;
  };
  const lightMean = bandMean('low'), stdMean = bandMean('standard'), heavyMean = bandMean('heavy'), ovlMean = bandMean('overload');
  const top2Pareto = PARETO_DRIVERS.slice(0, 2);
  const top2Share = top2Pareto[1] ? top2Pareto[1].cumPct : 0;
  const ciWide = SUBJ_STATS.find(s => s.id === 'silicon-bio');
  const quantPeak = SUBJ_STATS.find(s => s.id === 'quant-fin');
  const mlPeak = SUBJ_STATS.find(s => s.id === 'ml-compute');
  const emPeak = SUBJ_STATS.find(s => s.id === 'energy-mech');
  const qdSubj = SUBJ_STATS.find(s => s.id === 'qual-design');
  const watchCount = PLANNED_2027.filter(p => p.rating === 'watch').length;
  const edgeCount = PLANNED_2027.length - watchCount;
  const takeaways = (b1, b2) => `<ul class="cs-takeaways"><li>${b1}</li><li>${b2}</li></ul>`;

  // ===== RENDER FULL 8-MODULE DIAGNOSTIC TEAR SHEET =====
  root.innerHTML = `
    <header class="cs-header">
      <div class="cs-head-top">
        <div>
          <div class="eyebrow">INSTITUTIONAL DIAGNOSTIC · 7 CHARTS · 81 COURSES (2012–2026)</div>
          <h1>Where you win,<br><em>and where friction repeats.</em></h1>
          <p class="cs-lede">Research-grade subject performance diagnostic pinpointing statistically reliable edges, format lifts, friction root causes, workload thresholds, and your Spring 2027 risk forecast.</p>
        </div>
        <button class="btn btn-small" type="button" id="btn-print-cs">Print / save PDF</button>
      </div>
      <div class="kpi-ribbon cs-kpis">
        <div class="kpi-cell"><span class="kpi-label">Core Moat</span><div class="kpi-val">${esc(strongestSubj.short)}</div><span class="kpi-sub">${strongestSubj.psRate}% P+S (${strongestSubj.ps}/${strongestSubj.asd.length})</span></div>
        <div class="kpi-cell"><span class="kpi-label">Overall Peak+Strong</span><div class="kpi-val">${BASELINE_PS}%</div><span class="kpi-sub">${psCount(ASSESSED)} of ${ASSESSED.length} assessed</span></div>
        <div class="kpi-cell"><span class="kpi-label">Format Lift</span><div class="kpi-val">+${appliedEdge}<small>pp</small></div><span class="kpi-sub">${appliedPs}% applied vs ${examQualPs}% exam/qual</span></div>
        <div class="kpi-cell"><span class="kpi-label">Primary Drag</span><div class="kpi-val">${esc(highestDragSubj.short)}</div><span class="kpi-sub">${highestDragSubj.dragRate}% drag (${highestDragSubj.drag}/${highestDragSubj.asd.length})</span></div>
      </div>
      <nav class="analysis-jump" aria-label="Diagnostic sections">
        <span class="aj-label">JUMP TO</span>
        <div class="jump-links">
          <button type="button" data-jump="mod-01">01 Net Edge</button>
          <button type="button" data-jump="mod-02">02 Radar &amp; Quadrant</button>
          <button type="button" data-jump="mod-03">03 Style Lift</button>
          <button type="button" data-jump="mod-04">04 Friction Pareto</button>
          <button type="button" data-jump="mod-05">05 Workload Cliff</button>
          <button type="button" data-jump="mod-06">06 Control Chart</button>
          <button type="button" data-jump="mod-07">07 Spring ’27 Plan</button>
          <button type="button" data-jump="mod-08">08 Explorer</button>
        </div>
      </nav>
    </header>

    <section class="fig cs-mod" id="mod-01">
      <div class="fig-head">
        <div class="fig-title"><span class="fig-no">01</span><h2>Four quant &amp; engineering subjects drive your repeatable edge (+${posMin} to +${posMax}pp)</h2></div>
        <div class="fig-note">Chart 1 · Net advantage vs. ${BASELINE_PS}% baseline (95% Wilson CI)</div>
      </div>
      <div class="subj-score-layout">
        <div id="chart1-wrap">${renderChart1Diverging()}</div>
        <aside class="detail-panel subj-detail-panel" id="subj-detail">${renderSubjDetail(state.activeSubj)}</aside>
      </div>
      ${takeaways(
        `<strong>Statistically clear core:</strong> ${posSubjs.map(s => esc(s.short)).join(', ')} all beat your ${BASELINE_PS}% personal baseline; ${esc(strongestSubj.short)} leads at ${strongestSubj.psRate}% (${strongestSubj.ps}/${strongestSubj.asd.length}) with zero drags.`,
        `<strong>Small-sample caution:</strong> ${esc(ciWide ? ciWide.short : 'Silicon/Bio')} carries the widest 95% Wilson CI (${ciWide ? Math.round(ciWide.ciLo) + '–' + Math.round(ciWide.ciHi) : '—'}%, n=${ciWide ? ciWide.asd.length : 0}) — treat as rubric sensitivity, not a permanent ceiling.`
      )}
    </section>

    <section class="fig cs-mod" id="mod-02">
      <div class="fig-head">
        <div class="fig-title"><span class="fig-no">02</span><h2>Sharp split: a ${moatSubjs.length}-subject Core Moat vs. a recurring qualitative/exam friction cluster</h2></div>
        <div class="fig-note">Charts 2 &amp; 3 · Capability radar &amp; reliability quadrant</div>
      </div>
      <div class="diag-two-col">
        <div class="diag-card">
          <div class="dc-head"><span class="eyebrow">CHART 2</span><h3>Capability Radar — ceiling spikes in Energy/Mech &amp; ML/Opt.</h3></div>
          <div id="chart2-wrap">${renderChart2Radar()}</div>
        </div>
        <div class="diag-card">
          <div class="dc-head"><span class="eyebrow">CHART 3</span><h3>Reliability Quadrant — ${moatSubjs.length} of ${SUBJ_STATS.length} subjects sit in the Core Moat</h3></div>
          <div id="chart3-wrap">${renderChart3Quadrant()}</div>
        </div>
      </div>
      ${takeaways(
        `<strong>Peak ceiling concentration:</strong> ${esc(emPeak ? emPeak.short : 'Energy/Mech')} (${emPeak ? emPeak.peakRate : 0}% Peak) and ${esc(mlPeak ? mlPeak.short : 'ML / Opt.')} (${mlPeak ? mlPeak.peakRate : 0}% Peak) generate most top-tier finishes, while ${esc(quantPeak ? quantPeak.short : 'Quant Fin')} holds a strong ${quantPeak ? quantPeak.psRate : 0}% P+S floor.`,
        `<strong>Consistent friction quadrant:</strong> ${esc(qdSubj ? qdSubj.short : 'Qual/Design')} sits furthest left-bottom (${qdSubj ? qdSubj.floorRate : 0}% floor, ${qdSubj ? qdSubj.psRate : 0}% P+S), confirming writing/history rubrics are the clearest repeating drag.`
      )}
    </section>

    <section class="fig cs-mod" id="mod-03">
      <div class="fig-head">
        <div class="fig-title"><span class="fig-no">03</span><h2>Applied projects outperform exam-heavy &amp; qualitative courses by +${appliedEdge}pp</h2></div>
        <div class="fig-note">Chart 4 · Assessment-style lift dumbbell &amp; 8×4 matrix</div>
      </div>
      <div class="diag-card" style="margin-bottom:14px">${renderChart4Dumbbell()}</div>
      <div class="cross-layout">
        <div class="matrix-scroll">
          <div class="style-matrix">
            <div class="sm-head">Subject Family</div>
            ${STYLES.map(st => `<div class="sm-head">${esc(st.short)}</div>`).join('')}
            ${SUBJ_STATS.map(s => `
              <div class="sm-rowlabel" style="--c:${esc(s.accent)}"><b>${esc(s.short)}</b><small>${s.asd.length} asd</small></div>
              ${STYLES.map(st => {
                const list = COURSES.filter(c => c.subjectId === s.id && c.assessmentStyle === st.id && c.tier !== 'ungraded');
                if (!list.length) return `<button type="button" class="sm-cell empty" disabled>—</button>`;
                const rate = pct(psCount(list), list.length);
                const lv = rate >= 80 ? 'sl-hi' : rate >= 60 ? 'sl-mid' : rate >= 40 ? 'sl-mix' : 'sl-lo';
                return `<button type="button" class="sm-cell ${lv}" data-cell-subj="${esc(s.id)}" data-cell-style="${esc(st.id)}">
                  <strong>${rate}%</strong><span>n=${list.length} P+S</span>
                </button>`;
              }).join('')}
            `).join('')}
          </div>
        </div>
        <aside class="detail-panel" id="cell-detail">${renderCellDetail(state.activeCell)}</aside>
      </div>
      ${takeaways(
        `<strong>Format beats topic:</strong> Overall, Applied/Project courses convert at ${appliedPs}% P+S and Quant/Mixed at ${quantPs}%, versus just ${examQualPs}% for exam-heavy and qualitative courses.`,
        `<strong>Biggest swing inside the same field:</strong> Switching from unseen exams to project/modelling weight turns average-variance topics like Corporate Finance and Econ/Strategy into top-quartile finishes.`
      )}
    </section>

    <section class="fig cs-mod" id="mod-04">
      <div class="fig-head">
        <div class="fig-title"><span class="fig-no">04</span><h2>Closed-book exams and qualitative rubrics drive most of your ${DRAG_COURSES.length} career drags</h2></div>
        <div class="fig-note">Chart 5 · Friction root-cause Pareto &amp; evidence ledger</div>
      </div>
      <div class="diag-card">${renderChart5Pareto()}</div>
      ${takeaways(
        `<strong>Two drivers explain ${top2Share}% of drag tags:</strong> ${esc(top2Pareto[0].label)} (${top2Pareto[0].count}) and ${esc(top2Pareto[1].label)} (${top2Pareto[1].count}) account for the bulk of your ${DRAG_COURSES.length} career drags — including ${code('MFIN21')} (32%) and ${code('MFIN7')}/${code('MFIN9')}.`,
        `<strong>Actionable takeaway:</strong> Specialized rubrics only trigger twice across Berkeley (${code('ENGIN 281')} 94.3%, ${code('ENGIN 222')} 90.7%) — click any Pareto bar above to isolate its exact courses.`
      )}
      <div id="m4-ledger">${renderM4Ledger()}</div>
      <div class="adv-dis-grid" style="margin-top:16px">
        <div class="ad-col">
          <div class="ad-col-head ad-pos"><span>CONSISTENT ADVANTAGES</span><b>4 Repeatable Edges</b></div>
          ${ADVANTAGES.map(a => `<article class="ad-card adv-card"><h4>${esc(a.title)}</h4><p>${esc(a.desc)}</p><div class="chip-wrap">${courseChips(a.courses, 8)}</div><small>${a.noteHtml}</small></article>`).join('')}
        </div>
        <div class="ad-col">
          <div class="ad-col-head ad-neg"><span>CONSISTENT DISADVANTAGES</span><b>4 Friction Patterns</b></div>
          ${DISADVANTAGES.map(d => `<article class="ad-card dis-card"><h4>${esc(d.title)}</h4><p>${esc(d.desc)}</p><div class="chip-wrap">${courseChips(d.courses, 8)}</div><small>${d.noteHtml}</small></article>`).join('')}
        </div>
      </div>
    </section>

    <section class="fig cs-mod" id="mod-05">
      <div class="fig-head">
        <div class="fig-title"><span class="fig-no">05</span><h2>Performance drops monotonically with load: ${lightMean}% (Light) → ${ovlMean}% (Overload)</h2></div>
        <div class="fig-note">Chart 6 · Workload compression across 22 completed terms</div>
      </div>
      <div class="diag-card">${renderChart6Workload()}</div>
      ${takeaways(
        `<strong>Clean bandwidth cliff:</strong> Average term P+S steps down every band — Light ${lightMean}% → Standard ${stdMean}% → Heavy ${heavyMean}% → Overload ${ovlMean}% — a ${lightMean - ovlMean}pp compression from stacking deadlines.`,
        `<strong>Guardrail rule:</strong> Keep simultaneous heavy lab/IFA tracks at ≤2 per window; Light/Standard terms consistently eliminate multi-drag clusters.`
      )}
    </section>

    <section class="fig cs-mod" id="mod-06">
      <div class="fig-head">
        <div class="fig-title"><span class="fig-no">06</span><h2>Long-term trend climbs upward — and every dip rebounds the very next term</h2></div>
        <div class="fig-note">Chart 7 · Shaded baseline (${Math.max(0, BASELINE_PS - 18)}–${Math.min(100, BASELINE_PS + 18)}%) · 3-term rolling average</div>
      </div>
      ${renderChart7Control()}
      ${takeaways(
        `<strong>Consistent upward trajectory:</strong> The 3-term rolling average climbed from ~40–50% during early HKU terms to 80–100% across MDASC Y2–Y3 and UC Berkeley MAS-E.`,
        `<strong>Proven self-correction:</strong> Every single sub-45% dip (HKU Y2S1 33%, MFin Michaelmas crunch, ${code('ENGIN 281')} spring dip) rebounded sharply the immediately following term.`
      )}
    </section>

    <section class="fig cs-mod" id="mod-07">
      <div class="fig-head">
        <div class="fig-title"><span class="fig-no">07</span><h2>Spring 2027 plan: lean on 218/253/Capstone edge; pre-audit 280A &amp; 281A rubrics</h2></div>
        <div class="fig-note">Planned concurrency: ${esc(DATA.springConcurrency || 'peak 3 concurrent')}</div>
      </div>
      <div class="playbook-grid" style="margin-bottom:14px">
        <article class="pb-card" style="--c:#bf4d31"><span class="eyebrow">PROTOCOL 01 · QUALITATIVE / ESSAY</span><h4>Decode rubric + outline checkpoint</h4><p>Submit a structural outline before mid-term and anchor qualitative arguments around explicit scoring criteria and cited frameworks.</p></article>
        <article class="pb-card" style="--c:#7a4b2a"><span class="eyebrow">PROTOCOL 02 · CLOSED-BOOK EXAM</span><h4>Active-recall drills 14 days out</h4><p>Convert lecture concepts into timed formula/short-answer drills two weeks pre-exam to eliminate variance on high-weight finals.</p></article>
        <article class="pb-card" style="--c:#a97025"><span class="eyebrow">PROTOCOL 03 · CREDIT OVERLOAD</span><h4>Cap simultaneous heavy tracks at ≤2</h4><p>Front-load project scaffolding during solo/2× weeks before the Spring 2027 3-concurrent peaks hit in late February and mid-March.</p></article>
        <article class="pb-card" style="--c:#5b5b9e"><span class="eyebrow">PROTOCOL 04 · SPECIALIZED RUBRIC</span><h4>Audit exemplar grading early</h4><p>On ${code('ENGIN 280A')} and ${code('ENGIN 281A')}, inspect early quiz feedback immediately — mirroring the recovery playbook after ${code('ENGIN 281')}.</p></article>
      </div>
      <div class="table-scroll"><table class="audit-table">
        <thead><tr><th>Planned Course</th><th>Start</th><th>Family</th><th>Format</th><th>Hist. Edge</th><th>Forecast</th><th>Prep Tactic</th></tr></thead>
        <tbody>${PLANNED_2027.map(p => {
          const s = SUBJ_STATS.find(x => x.id === p.subjectId) || { short: p.subjectId, psRate: 0, asd: [] };
          const rCls = p.rating === 'high-edge' ? 'tp-strong' : 'tp-solid';
          return `<tr class="clickable-row" data-href="${esc(p.href)}">
            <td><b style="color:#bf4d31">${esc(p.code)}</b><br><small style="color:var(--muted)">${esc(p.title)}</small></td>
            <td style="white-space:nowrap">${esc(p.start)}</td>
            <td>${esc(s.short)}</td>
            <td style="max-width:190px">${esc(p.format)}</td>
            <td style="white-space:nowrap"><b>${s.psRate}%</b> P+S<br><small style="color:var(--muted)">n=${s.asd.length}</small></td>
            <td><span class="tier-pill ${rCls}">${esc(p.ratingLabel)}</span></td>
            <td style="min-width:210px">${esc(p.prep)}</td>
          </tr>`;
        }).join('')}</tbody>
      </table></div>
      ${takeaways(
        `<strong>${edgeCount} High-Edge launches:</strong> ${code('ENGIN 218')}, ${code('ENGIN 253')}, and ${code('ENGIN 296MS')} sit inside your 80–100% P+S applied engineering/modelling lane — front-load ${code('218')} while it runs solo.`,
        `<strong>${watchCount} Watch-List courses:</strong> ${code('ENGIN 280A')} and ${code('ENGIN 281A')} (50% assessment weight) overlap the 3-concurrent peak — run rubric checks in week 1 and timed drills 14 days before assessments.`
      )}
    </section>

    <section class="fig cs-mod" id="mod-08">
      <div class="fig-head">
        <div class="fig-title"><span class="fig-no">08</span><h2>Explore all ${COURSES.length} verified courses by subject, tier, or assessment style</h2></div>
        <div class="fig-note" id="exp-summary"></div>
      </div>
      <div class="exp-toolbar">
        <select class="select" id="exp-subj" aria-label="Filter by subject family">
          <option value="all">All 8 subject families</option>
          ${SUBJECTS.map(s => `<option value="${esc(s.id)}">${esc(s.label)}</option>`).join('')}
        </select>
        <select class="select" id="exp-tier" aria-label="Filter by tier">
          <option value="all">All tiers</option>
          <option value="peak">Peak</option>
          <option value="strong">Strong</option>
          <option value="solid">Solid</option>
          <option value="drag">Drag</option>
          <option value="ungraded">Ungraded</option>
        </select>
        <select class="select" id="exp-style" aria-label="Filter by assessment style">
          <option value="all">All assessment styles</option>
          ${STYLES.map(st => `<option value="${esc(st.id)}">${esc(st.label)}</option>`).join('')}
          <option value="ungraded">Ungraded</option>
        </select>
        <input class="select exp-search" id="exp-q" type="search" placeholder="Search code, title, term…">
      </div>
      <div class="table-scroll">
        <table class="audit-table">
          <thead><tr>
            <th data-sort="code" class="sortable">Code ↕</th>
            <th>Course</th>
            <th data-sort="subject" class="sortable">Subject ↕</th>
            <th data-sort="style" class="sortable">Style ↕</th>
            <th data-sort="year" class="sortable">Term ↕</th>
            <th>Outcome</th>
            <th data-sort="tier" class="sortable">Tier ↕</th>
          </tr></thead>
          <tbody id="exp-body">${renderExplorerBody()}</tbody>
        </table>
      </div>
    </section>
  `;

  renderExplorerBody();
  document.getElementById('btn-print-cs')?.addEventListener('click', () => window.print());

  root.addEventListener('click', e => {
    const jump = e.target.closest('[data-jump]');
    if (jump) { document.getElementById(jump.dataset.jump)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    const subjEl = e.target.closest('[data-subj]');
    if (subjEl) {
      state.activeSubj = subjEl.dataset.subj;
      document.getElementById('chart1-wrap').innerHTML = renderChart1Diverging();
      document.getElementById('subj-detail').innerHTML = renderSubjDetail(state.activeSubj);
      return;
    }
    const jumpSubj = e.target.closest('[data-jump-subj],[data-subj-jump]');
    if (jumpSubj) {
      state.activeSubj = jumpSubj.dataset.jumpSubj || jumpSubj.dataset.subjJump;
      document.getElementById('chart1-wrap').innerHTML = renderChart1Diverging();
      document.getElementById('subj-detail').innerHTML = renderSubjDetail(state.activeSubj);
      document.getElementById('mod-01')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    const radarBtn = e.target.closest('[data-radar]');
    if (radarBtn) {
      if (radarBtn.dataset.radar === 'ps') state.radarShowPS = !state.radarShowPS;
      if (radarBtn.dataset.radar === 'peak') state.radarShowPeak = !state.radarShowPeak;
      document.getElementById('chart2-wrap').innerHTML = renderChart2Radar();
      return;
    }
    const quadEl = e.target.closest('[data-quad]');
    if (quadEl) {
      state.quadSubj = quadEl.dataset.quad;
      document.getElementById('chart3-wrap').innerHTML = renderChart3Quadrant();
      return;
    }
    const paretoEl = e.target.closest('[data-pareto]');
    if (paretoEl) {
      const id = paretoEl.dataset.pareto;
      state.frictionFilter = state.frictionFilter === id ? 'all' : id;
      document.getElementById('m4-ledger').innerHTML = renderM4Ledger();
      return;
    }
    const fricBtn = e.target.closest('[data-fric]');
    if (fricBtn) {
      state.frictionFilter = fricBtn.dataset.fric;
      document.getElementById('m4-ledger').innerHTML = renderM4Ledger();
      return;
    }
    const cellBtn = e.target.closest('[data-cell-subj]');
    if (cellBtn) {
      state.activeCell = { subj: cellBtn.dataset.cellSubj, style: cellBtn.dataset.cellStyle };
      root.querySelectorAll('[data-cell-subj]').forEach(el => el.classList.toggle('active', el === cellBtn));
      document.getElementById('cell-detail').innerHTML = renderCellDetail(state.activeCell);
      return;
    }
    const sortTh = e.target.closest('[data-sort]');
    if (sortTh) {
      const key = sortTh.dataset.sort;
      if (state.expSort === key) state.expDir *= -1;
      else { state.expSort = key; state.expDir = key === 'tier' || key === 'year' ? -1 : 1; }
      document.getElementById('exp-body').innerHTML = renderExplorerBody();
      return;
    }
    const rowHref = e.target.closest('[data-href]');
    if (rowHref && !e.target.closest('a')) { window.location.href = rowHref.dataset.href; }
  });

  ['exp-subj', 'exp-tier', 'exp-style'].forEach(id => {
    document.getElementById(id)?.addEventListener('change', e => {
      if (id === 'exp-subj') state.expSubj = e.target.value;
      if (id === 'exp-tier') state.expTier = e.target.value;
      if (id === 'exp-style') state.expStyle = e.target.value;
      document.getElementById('exp-body').innerHTML = renderExplorerBody();
    });
  });
  document.getElementById('exp-q')?.addEventListener('input', e => {
    state.expQ = e.target.value;
    document.getElementById('exp-body').innerHTML = renderExplorerBody();
  });
})();
