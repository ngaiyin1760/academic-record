/* Cross-Subject Performance Observatory — Strengths, Friction Patterns & Playbook.
 * Reads window.CROSS_ANALYTICS_DATA injected by AcademicRecord/build.py.
 * Focused strictly on subject-level performance, repeatable advantages, and recurring drag.
 */
(() => {
  'use strict';

  const DATA = window.CROSS_ANALYTICS_DATA;
  const root = document.getElementById('analytics-app');
  if (!DATA || !root) return;

  const esc = v => String(v ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));

  const SUBJECTS = DATA.subjects || [];
  const STYLES = DATA.styles || [];
  const COURSES = DATA.courses || [];
  const TERMS = DATA.terms || [];
  const SUBJ_BY_ID = Object.fromEntries(SUBJECTS.map(s => [s.id, s]));
  const STYLE_BY_ID = Object.fromEntries(STYLES.map(s => [s.id, s]));

  const TIER_META = {
    peak:     { label: 'Peak',     cls: 'tp-peak',     rank: 4, color: '#17211f' },
    strong:   { label: 'Strong',   cls: 'tp-strong',   rank: 3, color: '#24736f' },
    solid:    { label: 'Solid',    cls: 'tp-solid',    rank: 2, color: '#a97025' },
    drag:     { label: 'Drag',     cls: 'tp-drag',     rank: 1, color: '#bf4d31' },
    ungraded: { label: 'Ungraded', cls: 'tp-ungraded', rank: 0, color: '#8f938d' },
  };

  const FRICTION_META = {
    'qualitative':        { label: 'Qualitative / Essay', cls: 'fc-qual' },
    'exam-heavy':         { label: 'Closed-Book Exam',    cls: 'fc-exam' },
    'term-overload':      { label: 'Credit Overload',     cls: 'fc-load' },
    'specialized-rubric': { label: 'Specialized Rubric',  cls: 'fc-rubric' },
  };

  const ASSESSED = COURSES.filter(c => c.tier !== 'ungraded');
  const pct = (n, d) => (d > 0 ? Math.round((n / d) * 100) : 0);
  const psCount = list => list.filter(c => c.tier === 'peak' || c.tier === 'strong').length;
  const dragCount = list => list.filter(c => c.tier === 'drag').length;

  // Compute subject stats sorted by Peak+Strong % descending (tie-break by Peak %)
  const SUBJ_STATS = SUBJECTS.map(s => {
    const all = COURSES.filter(c => c.subjectId === s.id);
    const asd = all.filter(c => c.tier !== 'ungraded');
    const peak = asd.filter(c => c.tier === 'peak').length;
    const strong = asd.filter(c => c.tier === 'strong').length;
    const solid = asd.filter(c => c.tier === 'solid').length;
    const drag = asd.filter(c => c.tier === 'drag').length;
    const ungraded = all.length - asd.length;
    const psRate = pct(peak + strong, asd.length);
    const dragRate = pct(drag, asd.length);
    return { ...s, all, asd, peak, strong, solid, drag, ungraded, psRate, dragRate };
  }).sort((a, b) => (b.psRate - a.psRate) || (pct(b.peak, b.asd.length) - pct(a.peak, a.asd.length)));

  // Global KPI stats
  const overallPsRate = pct(psCount(ASSESSED), ASSESSED.length);
  const strongestSubj = SUBJ_STATS[0];
  const appliedList = ASSESSED.filter(c => c.assessmentStyle === 'applied-project');
  const examQualList = ASSESSED.filter(c => c.assessmentStyle === 'exam-heavy' || c.assessmentStyle === 'qualitative-essay');
  const appliedEdge = pct(psCount(appliedList), appliedList.length) - pct(psCount(examQualList), examQualList.length);
  const highestDragSubj = [...SUBJ_STATS].sort((a, b) => (b.dragRate - a.dragRate) || (b.drag - a.drag))[0];

  // Advantages & Disadvantages evidence cards (strictly derived from live course data)
  const ADVANTAGES = [
    {
      id: 'quant-fin',
      title: 'Quant Modelling, Derivatives & Optimization',
      desc: 'Pricing formulas, stochastic/bond math, credit models, and convex optimization consistently finish near the top across HKU, Cambridge, and Berkeley.',
      courses: COURSES.filter(c => ['fina0301', 'fina0104', 'fina0804', 'mfin29', 'mfin10', 'optimization', 'mfin34'].includes(c.id)),
      note: 'Zero drag entries in Derivatives/Fixed Income/Optimization across 15 years.',
    },
    {
      id: 'stats-ml',
      title: 'Statistics, Econometrics & Applied ML / NLP',
      desc: 'Empirical estimation, probability, deep learning, and end-to-end NLP pipelines reliably convert into Peak/Strong results whenever graded on measurable accuracy.',
      courses: COURSES.filter(c => ['stat1301', 'stat1323', 'econ0701', 'mfin3', 'comp7404', 'dasc7606', 'icom6044', 'dasc7600', 'dsml', 'python'].includes(c.id)),
      note: 'Both Capstone A+ (`DASC7600`) and ML lab courses (`ENGIN 236B/235A`) hit top tier.',
    },
    {
      id: 'capstones',
      title: 'End-to-End Capstones & Systems Projects',
      desc: 'Multi-week deliverables with real datasets, codebases, slide decks, and iterative feedback produce your single highest Peak+Strong conversion rate.',
      courses: COURSES.filter(c => c.assessmentStyle === 'applied-project' && (c.tier === 'peak' || c.tier === 'strong')).slice(0, 12),
      allSubset: appliedList,
      note: `${psCount(appliedList)} / ${appliedList.length} (${pct(psCount(appliedList), appliedList.length)}%) applied/project courses finish Peak or Strong.`,
    },
    {
      id: 'phys-eng',
      title: 'First-Principles Physical Engineering',
      desc: 'Mechanics, thermodynamics, energy grids, and semiconductor device physics translate cleanly from math/finance intuition — almost every course hits Peak/Strong.',
      courses: COURSES.filter(c => c.subjectId === 'energy-mech' && c.id !== 'phys0003').concat(COURSES.filter(c => c.id === 'fabrication')),
      note: 'All 9 Berkeley Energy/Mechanics courses + GAA Fabrication (`ENGIN 282`) finished A / A+ (98–100%).',
    },
  ];

  const DISADVANTAGES = [
    {
      id: 'qual-essay',
      title: 'Qualitative, Historical & Essay-Weighted Rubrics',
      desc: 'Subjective writing, historical short-answers, and broad common-core rubrics account for a disproportionate share of your lowest marks across every school.',
      courses: COURSES.filter(c => c.frictionTags.includes('qualitative') && (c.tier === 'drag' || c.tier === 'solid')),
      note: 'Includes `MFIN21` (32% vs 69 avg), `MFIN33` (59% vs 64), `CCGL9010` (B+), `CAES1904` (B+), `CCST9015` (B), `ECON0607` (B+).',
    },
    {
      id: 'closed-exam',
      title: 'Closed-Book Unseen Finance / Accounting Exams',
      desc: 'Pure timed memorization or high-variance 100% finals consistently underperform coursework-backed and open-book quantitative formats.',
      courses: COURSES.filter(c => c.assessmentStyle === 'exam-heavy' && (c.tier === 'drag' || c.tier === 'solid')),
      note: 'Notice Michaelmas MFin (`MFIN7` 59%, `MFIN9` 58%) and HKU timed finals (`FINA0501`, `FINA0106`, `FINA0102` B+).',
    },
    {
      id: 'overload',
      title: 'High-Concurrency / Credit-Overload Terms',
      desc: 'When simultaneous deadlines stack above sustainable bandwidth, even core quantitative subjects dip noticeably below baseline — then rebound sharply next term.',
      courses: COURSES.filter(c => c.frictionTags.includes('term-overload')),
      note: 'Clearest clusters: HKU Y2S1 (36 cr overload: 3.65 GPA), MFin Michaelmas exam crunch, and Fall 2026 3-concurrent peak.',
    },
    {
      id: 'spec-rubric',
      title: 'Unfamiliar Specialized Rubrics',
      desc: 'Even with high absolute grades (A), domain-specific grading conventions outside core mechanics/ML produce your only sub-95% Berkeley outliers.',
      courses: COURSES.filter(c => c.frictionTags.includes('specialized-rubric')),
      note: 'Only 2 Berkeley courses below 95%: `ENGIN 281` (94.3%) and `ENGIN 222` (90.7%) — both heavily specialized materials/imaging rubrics.',
    },
  ];

  // Interactive UI State
  const state = {
    activeSubj: strongestSubj ? strongestSubj.id : 'quant-fin',
    activeCell: null, // { subj, style }
    m4Tab: 'friction', // 'friction' | 'peaks' | 'overload'
    frictionFilter: 'all', // 'all' | 'qualitative' | 'exam-heavy' | 'term-overload' | 'specialized-rubric'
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

  function courseChips(list, limit = 10) {
    const shown = list.slice(0, limit);
    const chips = shown.map(c =>
      `<a class="course-chip" href="${esc(c.href)}" style="--c:${esc(c.accent)}" title="${esc(c.title)} · ${esc(c.resultLabel)}">` +
      `<b>${esc(c.code)}</b> <span>${esc(c.resultLabel.split(' ')[0])}</span></a>`
    ).join('');
    const more = list.length > limit ? `<span class="course-chip more">+${list.length - limit} more</span>` : '';
    return chips + more;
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
        <span class="ps-badge" style="--c:${esc(s.accent)}">${s.psRate}% P+S</span>
      </div>
      <p class="detail-blurb">${esc(s.blurb)}</p>
      <div class="detail-mini-stats">
        <div><span>Peak</span><b>${s.peak}</b></div>
        <div><span>Strong</span><b>${s.strong}</b></div>
        <div><span>Solid</span><b>${s.solid}</b></div>
        <div><span>Drag</span><b>${s.drag}</b></div>
      </div>
      <div class="subj-detail-list">${rows}</div>`;
  }

  function renderCellDetail(cell) {
    if (!cell) {
      return `<div class="detail-head"><div><span class="eyebrow">CELL INSPECTOR</span><h4>Click any matrix cell</h4></div></div>
        <p class="detail-blurb">Inspect the exact courses sitting at any intersection of Subject Family and Assessment Style — showing why applied/quant formats outperform exam-heavy and qualitative ones inside the same topic area.</p>`;
    }
    const s = SUBJ_BY_ID[cell.subj];
    const st = STYLE_BY_ID[cell.style];
    const matches = COURSES.filter(c => c.subjectId === cell.subj && c.assessmentStyle === cell.style && c.tier !== 'ungraded')
      .sort((a, b) => TIER_META[b.tier].rank - TIER_META[a.tier].rank);
    const rate = pct(psCount(matches), matches.length);
    const rows = matches.map(c =>
      `<a class="subj-detail-row" href="${esc(c.href)}" style="--c:${esc(c.accent)}">
        <div class="sdr-main"><b>${esc(c.code)}</b> <span>${esc(c.shortTitle)}</span><small>${esc(c.degreeShort)} · ${esc(c.termLabel)}</small></div>
        <div class="sdr-right"><span class="sdr-res">${esc(c.resultLabel)}</span>${tierPill(c.tier)}</div>
      </a>`
    ).join('');
    return `<div class="detail-head">
        <div><span class="eyebrow">${esc(s.short)} × ${esc(st.short)}</span><h4>${esc(st.label)} (${matches.length})</h4></div>
        <span class="ps-badge" style="--c:${rate >= 70 ? '#24736f' : rate >= 45 ? '#a97025' : '#bf4d31'}">${rate}% P+S</span>
      </div>
      <div class="subj-detail-list">${rows || '<p class="detail-blurb">No assessed courses in this cell.</p>'}</div>`;
  }

  function renderM4Body() {
    if (state.m4Tab === 'peaks') {
      const peaks = ASSESSED.filter(c => c.tier === 'peak')
        .sort((a, b) => (b.score || 0) - (a.score || 0) || (b.sortYm - a.sortYm));
      return `<div class="m4-lead">All <b>${peaks.length}</b> Peak-tier courses across 15 years — notice how heavily concentrated they are in Quant Finance, Econometrics, Applied ML/NLP, and Engineering.</div>
        <div class="table-scroll"><table class="audit-table">
          <thead><tr><th>Course</th><th>Subject</th><th>Style</th><th>Term</th><th>Outcome</th><th>Tier</th></tr></thead>
          <tbody>${peaks.map(c => `<tr class="clickable-row" data-href="${esc(c.href)}">
            <td><b style="color:${esc(c.accent)}">${esc(c.code)}</b> · ${esc(c.shortTitle)}</td>
            <td>${esc(SUBJ_BY_ID[c.subjectId].short)}</td>
            <td>${esc((STYLE_BY_ID[c.assessmentStyle] || { short: c.assessmentStyle }).short)}</td>
            <td>${esc(c.termLabel)}</td>
            <td><b>${esc(c.resultLabel)}</b></td>
            <td>${tierPill(c.tier)}</td>
          </tr>`).join('')}</tbody>
        </table></div>`;
    }
    if (state.m4Tab === 'overload') {
      const heavyTerms = [...TERMS].filter(t => t.assessedCount >= 3).sort((a, b) => (a.peakStrongPct ?? 100) - (b.peakStrongPct ?? 100));
      return `<div class="m4-lead">Terms with <b>≥3 assessed courses</b>, ranked lowest-to-highest Peak+Strong %. High concurrency reliably lowers peak conversion, then rebounds the next term.</div>
        <div class="table-scroll"><table class="audit-table">
          <thead><tr><th>Term</th><th>Courses</th><th>Units</th><th>Peak + Strong</th><th>Drag</th><th>Check</th></tr></thead>
          <tbody>${heavyTerms.map(t => `<tr class="clickable-row" data-href="${esc(t.href)}">
            <td><b style="color:${esc(t.accent)}">${esc(t.shortLabel)}</b> · ${esc(t.label)}</td>
            <td>${t.assessedCount} assessed</td>
            <td>${t.units != null ? esc(t.units) + ' ' + esc(t.unitLabel) : '—'}</td>
            <td><b>${t.peakStrongPct != null ? t.peakStrongPct + '%' : '—'}</b> (${t.peakStrongCount}/${t.assessedCount})</td>
            <td>${t.dragCount > 0 ? `<span class="tier-pill tp-drag">${t.dragCount} drag</span>` : `<span class="tier-pill tp-strong">0</span>`}</td>
            <td><span class="link-mini">Term →</span></td>
          </tr>`).join('')}</tbody>
        </table></div>`;
    }
    // Friction & Drag tab
    const baseList = ASSESSED.filter(c => c.tier === 'drag' || (c.frictionTags && c.frictionTags.length > 0 && c.tier === 'solid'));
    const filtered = state.frictionFilter === 'all'
      ? baseList
      : baseList.filter(c => c.frictionTags.includes(state.frictionFilter));
    const chips = [
      ['all', `All (${baseList.length})`],
      ['qualitative', `Qualitative / Essay (${baseList.filter(c => c.frictionTags.includes('qualitative')).length})`],
      ['exam-heavy', `Closed-Book Exam (${baseList.filter(c => c.frictionTags.includes('exam-heavy')).length})`],
      ['term-overload', `Credit Overload (${baseList.filter(c => c.frictionTags.includes('term-overload')).length})`],
      ['specialized-rubric', `Specialized Rubric (${baseList.filter(c => c.frictionTags.includes('specialized-rubric')).length})`],
    ].map(([id, lbl]) => `<button class="chip ${state.frictionFilter === id ? 'active' : ''}" type="button" data-fric="${id}">${esc(lbl)}</button>`).join('');

    return `<div class="filter-set" style="margin-bottom:10px">${chips}</div>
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

  function renderReboundSvg() {
    const pts = TERMS.filter(t => t.assessedCount > 0 && t.peakStrongPct !== null);
    const W = 820, H = 250, L = 46, R = 24, T = 28, B = 64;
    const x = i => L + (i / Math.max(pts.length - 1, 1)) * (W - L - R);
    const y = v => T + ((100 - v) / 100) * (H - T - B);
    const grid = [0, 25, 50, 75, 100].map(v =>
      `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="rgba(23,33,31,.09)" stroke-dasharray="${v === 50 ? '3 3' : '0'}"/>` +
      `<text x="${L - 7}" y="${y(v) + 3}" text-anchor="end" fill="#65706a" font-family="JetBrains Mono, monospace" font-size="8.5">${v}%</text>`
    ).join('');
    const linePath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${x(i).toFixed(1)} ${y(p.peakStrongPct).toFixed(1)}`).join(' ');
    const areaPath = `${linePath} L ${x(pts.length - 1).toFixed(1)} ${y(0)} L ${x(0).toFixed(1)} ${y(0)} Z`;
    const dots = pts.map((p, i) => {
      const lbl = p.shortLabel.replace('MDASC ', 'MD ').replace('MFin ', 'MF ');
      const showLbl = i % 2 === 0 || i === pts.length - 1 || p.dragCount >= 2 || p.peakStrongPct === 100;
      const isDip = p.peakStrongPct <= 40;
      return `<g class="rebound-pt" style="cursor:pointer" data-href="${esc(p.href)}">
        <title>${esc(p.degreeShort)} · ${esc(p.label)}: ${p.peakStrongPct}% Peak+Strong (${p.peakStrongCount}/${p.assessedCount}, ${p.dragCount} drag)</title>
        <circle cx="${x(i)}" cy="${y(p.peakStrongPct)}" r="${isDip ? 6.5 : 5}" fill="${p.accent}" stroke="#faf8f2" stroke-width="1.8"/>
        ${isDip ? `<text x="${x(i)}" y="${y(p.peakStrongPct) + 15}" text-anchor="middle" fill="#bf4d31" font-family="JetBrains Mono, monospace" font-size="7.5" font-weight="700">${p.peakStrongPct}%</text>` : ''}
        ${showLbl ? `<text x="${x(i)}" y="${H - B + 15}" text-anchor="end" transform="rotate(-36 ${x(i)} ${H - B + 15})" fill="#4f5a54" font-family="JetBrains Mono, monospace" font-size="7.5">${esc(lbl)}</text>` : ''}
      </g>`;
    }).join('');
    return `<div class="cadence-wrap"><svg class="rebound-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Chronological Peak plus Strong rate across 22 completed terms">
      ${grid}
      <path d="${areaPath}" fill="rgba(36,115,111,0.08)"/>
      <path d="${linePath}" fill="none" stroke="#17211f" stroke-width="2" stroke-linejoin="round"/>
      ${dots}
    </svg></div>
    <div class="rebound-callouts">
      <div class="rc-pill"><b>Y2S1 → Y3S1</b><span>36 cr overload dip (33% P+S) → surged to <b>100% P+S</b> in Y3S1.</span></div>
      <div class="rc-pill"><b>MFin Mich → Capstone</b><span>Exam crunch (40% P+S) → <b>MFIN26 80/100</b> (+8 vs avg).</span></div>
      <div class="rc-pill"><b>MDASC Y1 → Capstone</b><span>Early coding dip (B+) → <b>DASC7600 A+</b> (NLP QWK 0.798).</span></div>
      <div class="rc-pill"><b>Sp ’26 → Su ’26</b><span>Specialized rubric dip (` + 'ENGIN 281' + ` 94.3%) → <b>100% P+S</b> rebound.</span></div>
    </div>`;
  }

  function filteredExplorerCourses() {
    const q = state.expQ.trim().toLowerCase();
    let list = COURSES.filter(c => {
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

  // Render full shell
  root.innerHTML = `
    <header class="cs-header">
      <div class="cs-head-top">
        <div>
          <div class="eyebrow">CROSS-SUBJECT PERFORMANCE · STRENGTHS &amp; FRICTION AUDIT</div>
          <h1>Where you win,<br><em>and where friction repeats.</em></h1>
          <p class="cs-lede">Subject-level consistency across <strong>${COURSES.length} completed courses</strong> (15 years, 2012–2026) — pinpointing repeatable advantages, recurring drag factors, and high-leverage tactics.</p>
        </div>
        <button class="btn btn-small" type="button" id="btn-print-cs">Print / save PDF</button>
      </div>
      <div class="kpi-ribbon cs-kpis">
        <div class="kpi-cell"><span class="kpi-label">Strongest subject family</span><div class="kpi-val">${esc(strongestSubj.short)}</div><span class="kpi-sub">${strongestSubj.psRate}% Peak+Strong (${strongestSubj.peak + strongestSubj.strong}/${strongestSubj.asd.length})</span></div>
        <div class="kpi-cell"><span class="kpi-label">Overall Peak + Strong</span><div class="kpi-val">${overallPsRate}%</div><span class="kpi-sub">${psCount(ASSESSED)} of ${ASSESSED.length} assessed courses</span></div>
        <div class="kpi-cell"><span class="kpi-label">Applied / Project edge</span><div class="kpi-val">${appliedEdge >= 0 ? '+' : ''}${appliedEdge}<small>pp</small></div><span class="kpi-sub">${pct(psCount(appliedList), appliedList.length)}% vs ${pct(psCount(examQualList), examQualList.length)}% exam/qual</span></div>
        <div class="kpi-cell"><span class="kpi-label">Primary recurring drag</span><div class="kpi-val">${esc(highestDragSubj.short)}</div><span class="kpi-sub">${highestDragSubj.dragRate}% drag (${highestDragSubj.drag}/${highestDragSubj.asd.length})</span></div>
      </div>
      <nav class="analysis-jump" aria-label="Cross-subject sections">
        <span class="aj-label">JUMP TO</span>
        <div class="jump-links">
          <button type="button" data-jump="mod-01">01 Scorecard</button>
          <button type="button" data-jump="mod-02">02 Advantages &amp; Drag</button>
          <button type="button" data-jump="mod-03">03 Subject × Style</button>
          <button type="button" data-jump="mod-04">04 Peaks &amp; Friction</button>
          <button type="button" data-jump="mod-05">05 Rebound Curve</button>
          <button type="button" data-jump="mod-06">06 Explorer</button>
          <button type="button" data-jump="mod-07">07 Playbook</button>
        </div>
      </nav>
    </header>

    <section class="fig cs-mod" id="mod-01">
      <div class="fig-head">
        <div class="fig-title"><span class="fig-no">01</span><h2>Subject performance scorecard</h2></div>
        <div class="fig-note">Click any subject family to inspect every course across 15 years</div>
      </div>
      <div class="subj-score-layout">
        <div class="subj-score-list" id="subj-score-list">
          ${SUBJ_STATS.map(s => {
            const n = Math.max(s.asd.length, 1);
            return `<button type="button" class="subj-row ${state.activeSubj === s.id ? 'active' : ''}" data-subj="${esc(s.id)}">
              <div class="sr-top">
                <span class="sr-name"><i style="background:${esc(s.accent)}"></i>${esc(s.label)}</span>
                <span class="sr-meta"><b>${s.psRate}%</b> P+S · ${s.asd.length} asd${s.ungraded ? ` (+${s.ungraded})` : ''}</span>
              </div>
              <div class="seg-bar" role="img" aria-label="${esc(s.label)}: ${s.peak} peak, ${s.strong} strong, ${s.solid} solid, ${s.drag} drag">
                ${s.peak ? `<span class="sb-peak" style="width:${(s.peak / n * 100).toFixed(2)}%" title="Peak: ${s.peak}"></span>` : ''}
                ${s.strong ? `<span class="sb-strong" style="width:${(s.strong / n * 100).toFixed(2)}%" title="Strong: ${s.strong}"></span>` : ''}
                ${s.solid ? `<span class="sb-solid" style="width:${(s.solid / n * 100).toFixed(2)}%" title="Solid: ${s.solid}"></span>` : ''}
                ${s.drag ? `<span class="sb-drag" style="width:${(s.drag / n * 100).toFixed(2)}%" title="Drag: ${s.drag}"></span>` : ''}
              </div>
              <div class="sr-counts"><span>Peak ${s.peak}</span><span>Strong ${s.strong}</span><span>Solid ${s.solid}</span><span class="${s.drag ? 'c-drag' : ''}">Drag ${s.drag}</span></div>
            </button>`;
          }).join('')}
          <div class="seg-legend">
            <span><i class="sb-peak"></i>Peak</span><span><i class="sb-strong"></i>Strong</span><span><i class="sb-solid"></i>Solid</span><span><i class="sb-drag"></i>Drag</span>
          </div>
        </div>
        <aside class="detail-panel subj-detail-panel" id="subj-detail">${renderSubjDetail(state.activeSubj)}</aside>
      </div>
    </section>

    <section class="fig cs-mod" id="mod-02">
      <div class="fig-head">
        <div class="fig-title"><span class="fig-no">02</span><h2>Consistent advantages vs. consistent disadvantages</h2></div>
        <div class="fig-note">Repeated cross-subject patterns backed by clickable course evidence</div>
      </div>
      <div class="adv-dis-grid">
        <div class="ad-col">
          <div class="ad-col-head ad-pos"><span>CONSISTENT ADVANTAGES</span><b>4 Repeatable Edges</b></div>
          ${ADVANTAGES.map(a => `<article class="ad-card adv-card">
            <h4>${esc(a.title)}</h4>
            <p>${esc(a.desc)}</p>
            <div class="chip-wrap">${courseChips(a.courses, 8)}</div>
            <small>${esc(a.note)}</small>
          </article>`).join('')}
        </div>
        <div class="ad-col">
          <div class="ad-col-head ad-neg"><span>CONSISTENT DISADVANTAGES</span><b>4 Friction Patterns</b></div>
          ${DISADVANTAGES.map(d => `<article class="ad-card dis-card">
            <h4>${esc(d.title)}</h4>
            <p>${esc(d.desc)}</p>
            <div class="chip-wrap">${courseChips(d.courses, 8)}</div>
            <small>${esc(d.note)}</small>
          </article>`).join('')}
        </div>
      </div>
    </section>

    <section class="fig cs-mod" id="mod-03">
      <div class="fig-head">
        <div class="fig-title"><span class="fig-no">03</span><h2>Subject × assessment style matrix</h2></div>
        <div class="fig-note">Click any cell to see exact courses — Peak+Strong % shifts sharply by format</div>
      </div>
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
    </section>

    <section class="fig cs-mod" id="mod-04">
      <div class="fig-head">
        <div class="fig-title"><span class="fig-no">04</span><h2>Peaks &amp; friction audit</h2></div>
        <div class="segmented" role="tablist">
          <button type="button" class="seg-btn active" data-m4tab="friction">Recurring Friction</button>
          <button type="button" class="seg-btn" data-m4tab="peaks">Standout Peaks</button>
          <button type="button" class="seg-btn" data-m4tab="overload">Term Overload</button>
        </div>
      </div>
      <div id="m4-body">${renderM4Body()}</div>
    </section>

    <section class="fig cs-mod" id="mod-05">
      <div class="fig-head">
        <div class="fig-title"><span class="fig-no">05</span><h2>Performance consistency &amp; rebound curve</h2></div>
        <div class="fig-note">Within-term Peak+Strong % across 22 completed terms (2012–2026) · click any point → term dossier</div>
      </div>
      ${renderReboundSvg()}
    </section>

    <section class="fig cs-mod" id="mod-06">
      <div class="fig-head">
        <div class="fig-title"><span class="fig-no">06</span><h2>Cross-subject course explorer</h2></div>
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

    <section class="fig cs-mod" id="mod-07">
      <div class="fig-head">
        <div class="fig-title"><span class="fig-no">07</span><h2>Strategic playbook</h2></div>
        <div class="fig-note">Actionable rules derived from 15 years of repeatable performance evidence</div>
      </div>
      <div class="playbook-grid">
        <article class="pb-card" style="--c:#24736f">
          <span class="eyebrow">RULE 01 · FORMAT SELECTION</span>
          <h4>Bias toward applied &amp; quantitative builds</h4>
          <p>Whenever electives offer project/lab or empirical modelling weighting, your Peak+Strong hit rate jumps by <strong>+${appliedEdge} pp</strong> vs exam-heavy or qualitative formats.</p>
        </article>
        <article class="pb-card" style="--c:#bf4d31">
          <span class="eyebrow">RULE 02 · LOAD GUARDRAIL</span>
          <h4>Cap concurrent high-friction terms</h4>
          <p>Every major dip (` + 'Y2S1' + ` 36 cr, Michaelmas crunch, Fall ’26 peak) coincided with stacking deadlines. Cap simultaneous lab/IFA courses to <strong>≤2 heavy tracks</strong> per window.</p>
        </article>
        <article class="pb-card" style="--c:#5b5b9e">
          <span class="eyebrow">RULE 03 · RUBRIC DE-RISKING</span>
          <h4>Early-audit unfamiliar specialized rubrics</h4>
          <p>On writing-heavy or niche domain courses (like <strong>ENGIN 281 / 222</strong> or history/policy essays), decode the rubric and submit a structural checkpoint before mid-term.</p>
        </article>
        <article class="pb-card" style="--c:#2e668f">
          <span class="eyebrow">RULE 04 · SPRING 2027 &amp; CAPSTONE</span>
          <h4>Double down on systems + modelling integration</h4>
          <p>Your strongest historical lane blends quantitative modelling, ML/optimization, and physical engineering — anchor Spring 2027 &amp; Capstone directly in that intersection.</p>
        </article>
      </div>
    </section>
  `;

  // Wire summary after innerHTML
  renderExplorerBody();

  // Events
  document.getElementById('btn-print-cs')?.addEventListener('click', () => window.print());

  root.addEventListener('click', e => {
    const jump = e.target.closest('[data-jump]');
    if (jump) {
      document.getElementById(jump.dataset.jump)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    const subjBtn = e.target.closest('[data-subj]');
    if (subjBtn) {
      state.activeSubj = subjBtn.dataset.subj;
      root.querySelectorAll('[data-subj]').forEach(el => el.classList.toggle('active', el.dataset.subj === state.activeSubj));
      document.getElementById('subj-detail').innerHTML = renderSubjDetail(state.activeSubj);
      return;
    }
    const cellBtn = e.target.closest('[data-cell-subj]');
    if (cellBtn) {
      state.activeCell = { subj: cellBtn.dataset.cellSubj, style: cellBtn.dataset.cellStyle };
      root.querySelectorAll('[data-cell-subj]').forEach(el => el.classList.toggle('active', el === cellBtn));
      document.getElementById('cell-detail').innerHTML = renderCellDetail(state.activeCell);
      return;
    }
    const m4Btn = e.target.closest('[data-m4tab]');
    if (m4Btn) {
      state.m4Tab = m4Btn.dataset.m4tab;
      root.querySelectorAll('[data-m4tab]').forEach(el => el.classList.toggle('active', el.dataset.m4tab === state.m4Tab));
      document.getElementById('m4-body').innerHTML = renderM4Body();
      return;
    }
    const fricBtn = e.target.closest('[data-fric]');
    if (fricBtn) {
      state.frictionFilter = fricBtn.dataset.fric;
      document.getElementById('m4-body').innerHTML = renderM4Body();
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
    if (rowHref && !e.target.closest('a')) {
      window.location.href = rowHref.dataset.href;
    }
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
