/* Interactive Cross-Degree Observatory for AcademicRecord/analytics.html
 * Scale-honest: NEVER averages HKU 4.3 GPA with Cambridge % or Berkeley 4.0 / 100.
 * Consumes window.CROSS_ANALYTICS_DATA injected by AcademicRecord/build.py.
 */
(function () {
  'use strict';
  const DATA = window.CROSS_ANALYTICS_DATA;
  const root = document.getElementById('analytics-app');
  if (!DATA || !root) return;

  const DEGREES = DATA.degrees || [];
  const TERMS = DATA.terms || [];
  const COURSES = DATA.courses || [];
  const SKILL_DOMAINS = DATA.skillDomains || [];
  const WORKS = DATA.flagshipWorks || [];
  const MASTERY_KEY = 'academic-record-mastery-v1';
  const MASE_MASTERY_KEY = 'mas-record-mastery-v1';

  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function loadMastery() {
    const out = {};
    try {
      const raw = localStorage.getItem(MASTERY_KEY);
      if (raw) {
        const p = JSON.parse(raw);
        if (p && p.mastered) Object.assign(out, p.mastered);
      }
    } catch (e) {}
    try {
      const rawM = localStorage.getItem(MASE_MASTERY_KEY);
      if (rawM) {
        const p = JSON.parse(rawM);
        if (p && p.mastered) {
          Object.keys(p.mastered).forEach(k => { if (p.mastered[k]) out['mase::' + k] = true; });
        }
      }
    } catch (e) {}
    return out;
  }

  const state = {
    skillCell: `${DEGREES[0]?.id || 'beconfin'}::${SKILL_DOMAINS[0]?.id || 'econ'}`,
    expDegree: 'all',
    expCat: 'all',
    expDomain: 'all',
    expQuery: '',
    expSort: { key: 'year', dir: 'asc' },
  };

  /* ===== 01 · Native Grading Scales Matrix ===== */
  function renderScalesMatrix() {
    const rows = DEGREES.map(d => `<tr>
      <td><a href="${esc(d.page)}" style="color:${d.accent};font-weight:700">${esc(d.shortName)} →</a><br><small style="color:var(--muted)">${esc(d.period)} · ${esc(d.school)}</small></td>
      <td>${esc(d.scaleLabel)}</td>
      <td><strong>${esc(d.primaryValue)}</strong> <small style="color:var(--muted)">${esc(d.primarySuffix || '')}</small><br><small style="color:var(--muted)">${esc(d.primaryLabel)}</small></td>
      <td>${esc(d.honoursLabel || '—')}</td>
      <td>${esc(d.courseBreakdown)}</td>
      <td>${esc(d.loadLabel)}</td>
      <td>${d.booksCount} books · ${d.recallCount} cards · ${d.deliverablesCount} files</td>
      <td style="font-size:7.6px;color:var(--muted);max-width:260px">${esc(d.provenanceShort)}</td>
    </tr>`).join('');
    return `<section class="finding span-12" id="ca-01">
      <div class="finding-head"><span class="finding-id">MODULE 01</span><span class="pill">Native scales · Provenance</span></div>
      <h3>Four grading systems, preserved without distortion.</h3>
      <p>Each institution reports performance on its own scale. Incompatible metrics are never averaged or forcibly mapped to a synthetic GPA.</p>
      <div class="table-scroll">
        <table class="scale-matrix">
          <thead><tr><th>Degree</th><th>Native Scale</th><th>Official / Primary Metric</th><th>Honours / Class</th><th>Courses</th><th>Total Load</th><th>Archive Depth</th><th>Provenance</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </section>`;
  }

  /* ===== 02 · Interactive 15-Year Term-by-Term Cadence SVG Chart ===== */
  function renderCadenceChart() {
    const W = 980, H = 250, L = 42, R = 20, T = 30, B = 52;
    const plotW = W - L - R, plotH = H - T - B;
    const n = TERMS.length || 1;
    const maxC = Math.max(...TERMS.map(t => t.coursesCount), 6);
    const barW = Math.max(10, Math.min(28, (plotW / n) - 5));
    const xAt = i => L + (i + 0.5) * (plotW / n);
    const yAt = v => T + plotH - (v / maxC) * plotH;

    let grid = '';
    for (let v = 0; v <= maxC; v += 2) {
      grid += `<line x1="${L}" x2="${W - R}" y1="${yAt(v)}" y2="${yAt(v)}" stroke="rgba(23,33,31,${v === 0 ? '.25' : '.09'})"/><text class="chart-axis-label" x="${L - 7}" y="${yAt(v) + 3}" text-anchor="end">${v}</text>`;
    }

    // Era bands behind bars
    const eraGroups = [];
    TERMS.forEach((t, i) => {
      const last = eraGroups[eraGroups.length - 1];
      if (!last || last.degreeId !== t.degreeId) eraGroups.push({ degreeId: t.degreeId, label: t.degreeShort, accent: t.accent, i0: i, i1: i });
      else last.i1 = i;
    });
    const bands = eraGroups.map(g => {
      const x0 = L + g.i0 * (plotW / n) + 2;
      const x1 = L + (g.i1 + 1) * (plotW / n) - 2;
      return `<rect x="${x0}" y="${T - 18}" width="${Math.max(8, x1 - x0)}" height="${plotH + 18}" fill="${g.accent}" opacity="0.06"/>` +
             `<text x="${(x0 + x1) / 2}" y="${T - 6}" text-anchor="middle" fill="${g.accent}" font-family="JetBrains Mono, monospace" font-size="8" font-weight="700">${esc(g.label)}</text>`;
    }).join('');

    const bars = TERMS.map((t, i) => {
      const cx = xAt(i), y = yAt(t.coursesCount), h = T + plotH - y;
      const planned = t.status === 'Planned';
      const tip = `${t.degreeShort} · ${t.label} (${t.date}) — ${t.coursesCount} courses${t.metricStr ? ' · ' + t.metricStr : ''}`;
      return `<g class="cadence-bar-node" style="cursor:pointer" data-nav="${esc(t.page + '#' + t.id)}">
        <title>${esc(tip)}</title>
        <rect x="${(cx - barW / 2).toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(3, h).toFixed(1)}" rx="1.5"
              fill="${planned ? 'transparent' : t.accent}" stroke="${t.accent}" stroke-width="${planned ? 1.5 : 0}" ${planned ? 'stroke-dasharray="3 2"' : ''} opacity="${planned ? 0.9 : 0.88}"/>
        <text x="${cx.toFixed(1)}" y="${(y - 4).toFixed(1)}" text-anchor="middle" fill="var(--ink-soft)" font-family="JetBrains Mono, monospace" font-size="7.5" font-weight="700">${t.coursesCount}</text>
        <text x="${cx.toFixed(1)}" y="${T + plotH + 13}" text-anchor="end" transform="rotate(-42 ${cx.toFixed(1)} ${T + plotH + 13})" fill="var(--muted)" font-family="JetBrains Mono, monospace" font-size="6.8">${esc(t.nav || t.label)}</text>
      </g>`;
    }).join('');

    const peakTerm = TERMS.reduce((a, b) => (b.coursesCount > a.coursesCount ? b : a), TERMS[0]);
    const doneTerms = TERMS.filter(t => t.status !== 'Planned').length;
    return `<section class="finding span-12" id="ca-02">
      <div class="finding-head"><span class="finding-id">MODULE 02</span><span class="pill">15-year cadence · ${doneTerms} completed + ${TERMS.length - doneTerms} planned</span></div>
      <h3>Term-by-term course intensity (2012—2027).</h3>
      <p>Every term across all four programs plotted chronologically by number of courses/entries. Dashed bar marks planned Spring 2027. Peak density: <strong>${esc(peakTerm.degreeShort)} ${esc(peakTerm.label)}</strong> (${peakTerm.coursesCount} entries). Click any bar to jump directly to that term.</p>
      <div class="cadence-wrap"><svg class="cadence-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="15-year term cadence bar chart">${bands}${grid}${bars}</svg></div>
      <div class="chart-scale"><span>22 completed terms (2012—2026) + 1 planned term (Spring 2027)</span><span>Hover any bar for term metric · click to open term dossier</span></div>
    </section>`;
  }

  /* ===== 03 · Interactive Cross-Degree Skill & Domain Matrix (4 × 6) ===== */
  function skillCourses(degId, domId) {
    return COURSES.filter(c => c.degreeId === degId && (c.skillDomains || []).includes(domId));
  }
  function skillDetailHtml(key) {
    const [degId, domId] = key.split('::');
    const deg = DEGREES.find(d => d.id === degId);
    const dom = SKILL_DOMAINS.find(s => s.id === domId);
    const list = skillCourses(degId, domId);
    if (!deg || !dom || !list.length) {
      return `<div class="detail-kicker">No mapped courses</div><p class="detail-note">Select any shaded cell to inspect the matching courses across degrees.</p>`;
    }
    return `<div class="detail-kicker" style="--c:${deg.accent}"><i></i>${esc(deg.shortName)} × ${esc(dom.label)} · ${list.length}</div>
      <p class="detail-blurb">${esc(dom.blurb)}</p>
      <div class="course-mini-list">${list.map(c => `<div class="course-mini-row" style="--c:${deg.accent};grid-template-columns:68px minmax(0,1fr) 56px 18px">
        <span class="cm-code">${esc(c.code)}</span>
        <span class="cm-title">${esc(c.shortTitle || c.title)}</span>
        <b style="font-size:7.5px">${esc(c.resultLabel)}</b>
        <a class="reg-open" href="${esc(c.href)}" aria-label="Open ${esc(c.code)}">→</a>
      </div>`).join('')}</div>`;
  }
  function renderSkillMatrix() {
    const head = `<div class="sm-head">Degree \\ Skill Domain</div>` + SKILL_DOMAINS.map(s => `<div class="sm-head">${esc(s.short || s.label)}</div>`).join('');
    const rows = DEGREES.map(d => {
      const rl = `<div class="sm-rowlabel" style="--c:${d.accent}"><b>${esc(d.shortName)}</b><small>${esc(d.period)}</small></div>`;
      const cells = SKILL_DOMAINS.map(s => {
        const list = skillCourses(d.id, s.id);
        if (!list.length) return `<button class="sm-cell empty" disabled>—</button>`;
        const lv = list.length >= 10 ? 'lv4' : list.length >= 6 ? 'lv3' : list.length >= 3 ? 'lv2' : 'lv1';
        const key = `${d.id}::${s.id}`;
        return `<button class="sm-cell ${lv} ${state.skillCell === key ? 'active' : ''}" data-skill-cell="${esc(key)}"><strong>${list.length}</strong><span>${list.length === 1 ? 'course' : 'courses'}</span></button>`;
      }).join('');
      return rl + cells;
    }).join('');
    return `<section class="finding span-12" id="ca-03">
      <div class="finding-head"><span class="finding-id">MODULE 03</span><span class="pill">4 degrees × 6 domains</span></div>
      <h3>Skill &amp; domain evolution from markets to silicon.</h3>
      <p>Click any cell to inspect the courses bridging Economics &amp; Markets, Corporate Finance &amp; Valuation, Statistics &amp; Econometrics, Computing/Data/Cloud, ML/DL/NLP, and Physical Engineering &amp; Hardware.</p>
      <div class="cross-layout">
        <div class="table-scroll"><div class="skill-matrix">${head}${rows}</div></div>
        <aside class="detail-panel" id="skill-detail">${skillDetailHtml(state.skillCell)}</aside>
      </div>
    </section>`;
  }

  /* ===== 04 · Assessment & Format Evolution ===== */
  function renderFormatEvolution() {
    const cards = [
      { accent: '#24736f', era: 'HKU BEcon&Fin · 2012—2015', big: 'Exam-led', text: 'General syllabus rule lists 30–60% final exams and 40–70% coursework (course-specific weights mostly unlisted locally). Foundation built through problem sets, term papers, and empirical Excel projects.', foot: '32 courses · 183 credits · syllabus range noted transparently' },
      { accent: '#2e668f', era: 'Cambridge MFin · 2017—2018', big: 'Case + Capstones', text: 'Blends unseen exams with team consulting and valuation: Equity Research Project (12 cr, Reckitt Benckiser £75 TP) and Group Consulting Project (12 cr, 80/100 capstone, +8 vs class avg).', foot: '16 assessed (+5 non-assessed) · 131 credits' },
      { accent: '#5b5b9e', era: 'HKU MDASC · 2019—2021', big: 'Code + NLP', text: 'Verified syllabus splits range 40–50% coursework/projects and 50–60% exams, culminating in the 12-credit DASC7600 Capstone (GEC/BERT/GECToR + ASAP neural essay scoring, QWK 0.798).', foot: '11 credited courses · 72 cr (54 graded + 18 P/F)' },
      { accent: '#bf4d31', era: 'Berkeley MAS-E · 2025—2027', big: '80%+ Applied', text: 'Projects, quantitative assignments, and Python/engineering labs dominate course weights across 17 completed courses (206 graded components, 192 at 100%). Zero traditional sit-down exams.', foot: '17 completed (+4 planned) · 17/24 units' },
    ];
    return `<section class="finding span-12" id="ca-04">
      <div class="finding-head"><span class="finding-id">MODULE 04</span><span class="pill">Pedagogical shift · 2012—2027</span></div>
      <h3>From closed-book exams to open-ended engineering systems.</h3>
      <p>Across 15 years, assessment steadily shifted from timed theory exams toward applied valuation models, reproducible ML/NLP pipelines, and physical engineering design proposals.</p>
      <div class="fmt-evo-grid">${cards.map(c => `<article class="fmt-evo-card" style="--c:${c.accent}">
        <span class="eyebrow" style="color:${c.accent}">${esc(c.era)}</span>
        <div class="fe-big">${esc(c.big)}</div>
        <p>${esc(c.text)}</p>
        <small>${esc(c.foot)}</small>
      </article>`).join('')}</div>
    </section>`;
  }

  /* ===== 05 · Interactive Cross-Degree Filterable Course Explorer ===== */
  function explorerFiltered() {
    const q = state.expQuery.trim().toLowerCase();
    const list = COURSES.filter(c => {
      if (state.expDegree !== 'all' && c.degreeId !== state.expDegree) return false;
      if (state.expCat !== 'all' && c.categoryNorm !== state.expCat) return false;
      if (state.expDomain !== 'all' && !(c.skillDomains || []).includes(state.expDomain)) return false;
      if (!q) return true;
      return `${c.code} ${c.title} ${c.degreeShort} ${c.termLabel} ${c.resultLabel} ${c.tags || ''}`.toLowerCase().includes(q);
    });
    const { key, dir } = state.expSort;
    const m = dir === 'desc' ? -1 : 1;
    list.sort((a, b) => {
      if (key === 'title') return m * a.title.localeCompare(b.title);
      if (key === 'degree') return m * a.degreeShort.localeCompare(b.degreeShort);
      if (key === 'code') return m * a.code.localeCompare(b.code);
      if (key === 'units') return m * ((a.units || 0) - (b.units || 0));
      return m * ((a.year || 0) - (b.year || 0)) || a.code.localeCompare(b.code);
    });
    return list;
  }
  function explorerRowsHtml() {
    const list = explorerFiltered();
    if (!list.length) return `<tr><td colspan="7" class="empty-row">No courses match those filters.</td></tr>`;
    return list.map(c => `<tr class="clickable-row" data-nav="${esc(c.href)}">
      <td><span class="ledger-code" style="--c:${c.accent}">${esc(c.degreeShort)}</span></td>
      <td><b>${esc(c.code)}</b></td>
      <td>${esc(c.title)}</td>
      <td class="ledger-muted">${esc(c.termLabel)}</td>
      <td><span class="pill">${esc(c.categoryNorm)}</span></td>
      <td class="ledger-muted">${c.units != null ? esc(c.units) + ' ' + esc(c.unitLabel) : '—'}</td>
      <td><strong>${esc(c.resultLabel)}</strong></td>
    </tr>`).join('');
  }
  function updateExplorerDom() {
    const body = document.getElementById('exp-body');
    const foot = document.getElementById('exp-count');
    const list = explorerFiltered();
    if (body) body.innerHTML = explorerRowsHtml();
    if (foot) foot.textContent = `${list.length} of ${COURSES.length} completed entries shown (native grades preserved; never converted)`;
    document.querySelectorAll('[data-exp-deg]').forEach(b => b.classList.toggle('active', b.dataset.expDeg === state.expDegree));
    document.querySelectorAll('[data-exp-cat]').forEach(b => b.classList.toggle('active', b.dataset.expCat === state.expCat));
  }
  function renderExplorer() {
    const cats = ['all', 'core', 'elective', 'project', 'workshop', 'foundation'];
    return `<section class="finding span-12" id="ca-05">
      <div class="finding-head"><span class="finding-id">MODULE 05</span><span class="pill">Unified ledger · ${COURSES.length} entries</span></div>
      <h3>Cross-degree course explorer.</h3>
      <p>Filter all archived entries across HKU BEcon&amp;Fin, Cambridge MFin, HKU MDASC, and UC Berkeley MAS-E. Click any row to jump straight to that course’s modal dossier.</p>
      <div class="impact-tools" style="gap:8px">
        <div class="search-box" style="width:240px">
          <svg class="icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="7" cy="7" r="4.5"/><path d="m10.5 10.5 3 3"/></svg>
          <input id="exp-search" type="search" placeholder="Search code, title, tag…" value="${esc(state.expQuery)}">
        </div>
        <div class="filter-set">
          <button class="chip ${state.expDegree === 'all' ? 'active' : ''}" data-exp-deg="all">All 4</button>
          ${DEGREES.map(d => `<button class="chip ${state.expDegree === d.id ? 'active' : ''}" data-exp-deg="${esc(d.id)}"><i class="chip-dot" style="background:${d.accent}"></i>${esc(d.shortName)}</button>`).join('')}
        </div>
        <select class="select" id="exp-domain-sel" aria-label="Filter by skill domain">
          <option value="all">All 6 skill domains</option>
          ${SKILL_DOMAINS.map(s => `<option value="${esc(s.id)}" ${state.expDomain === s.id ? 'selected' : ''}>${esc(s.label)}</option>`).join('')}
        </select>
      </div>
      <div class="filter-set" style="margin-bottom:10px">
        ${cats.map(cat => `<button class="chip ${state.expCat === cat ? 'active' : ''}" data-exp-cat="${cat}">${cat === 'all' ? 'All categories' : cat}</button>`).join('')}
      </div>
      <div class="table-scroll">
        <table class="audit-table">
          <thead><tr>
            <th><button class="sort-btn" data-exp-sort="degree">Degree ↕</button></th>
            <th><button class="sort-btn" data-exp-sort="code">Code ↕</button></th>
            <th><button class="sort-btn" data-exp-sort="title">Course Title ↕</button></th>
            <th><button class="sort-btn" data-exp-sort="year">Term ↕</button></th>
            <th>Category</th>
            <th><button class="sort-btn" data-exp-sort="units">Load ↕</button></th>
            <th>Native Result</th>
          </tr></thead>
          <tbody id="exp-body">${explorerRowsHtml()}</tbody>
          <tfoot><tr><td colspan="7" id="exp-count">${explorerFiltered().length} of ${COURSES.length} completed entries shown (native grades preserved; never converted)</td></tr></tfoot>
        </table>
      </div>
    </section>`;
  }

  /* ===== 06 · Flagship Output Evidence (8-card works-grid) ===== */
  function renderWorks() {
    return `<section class="finding span-12 evidence-finding" id="ca-06">
      <div class="finding-head"><span class="finding-id">MODULE 06</span><span class="pill">Flagship outputs · Verified locally</span></div>
      <h3>Eight anchor deliverables across 15 years.</h3>
      <p>Every headline metric below comes directly from verified transcripts, reports, or evaluated project outputs in the local archive.</p>
      <div class="works-grid" style="grid-template-columns:repeat(auto-fill,minmax(260px,1fr))">${WORKS.map(w => `<article class="work-card" style="--c:${w.accent}">
        <div class="wc-top"><span>${esc(w.degreeShort)} · ${esc(w.code)}</span><span>${esc(w.tag)}</span></div>
        <div class="wc-metric">${esc(w.metric)}</div>
        <h4>${esc(w.title)}</h4>
        <p>${esc(w.desc)}</p>
        <a class="link-btn" href="${esc(w.href)}">Open course dossier →</a>
      </article>`).join('')}</div>
    </section>`;
  }

  /* ===== 07 · Archive Depth & Live Recall Mastery ===== */
  function renderMasteryAudit() {
    const m = loadMastery();
    const totalCards = DEGREES.reduce((s, d) => s + d.recallCount, 0);
    const totalMastered = Object.keys(m).filter(k => m[k]).length;
    return `<section class="finding span-12" id="ca-07">
      <div class="finding-head"><span class="finding-id">MODULE 07</span><span class="pill">Archive depth · Live localStorage</span></div>
      <h3>Knowledge base &amp; recall mastery audit.</h3>
      <p>Commensurable archive counts across all four degrees paired with your live browser recall mastery (<strong>${totalMastered} / ${totalCards}</strong> prompts mastered).</p>
      <div class="mastery-grid">${DEGREES.map(d => {
        const prefix = d.id + '::';
        const dm = Object.keys(m).filter(k => k.startsWith(prefix) && m[k]).length;
        const pct = d.recallCount ? (dm / d.recallCount * 100) : 0;
        return `<div class="mastery-card" style="--c:${d.accent}">
          <div class="mastery-card-head"><b>${esc(d.shortName)}</b><span>${dm} / ${d.recallCount} mastered (${pct.toFixed(0)}%)</span></div>
          <div class="bar-track"><i style="width:${pct.toFixed(1)}%;background:${d.accent}"></i></div>
          <div class="mastery-card-stats">
            <span>${d.booksCount} books</span>
            <span>${d.chaptersCount} chapters</span>
            <span>${d.deliverablesCount} archived files</span>
            <a class="link-btn" href="search.html?degree=${esc(d.id)}&mode=recall">Study deck →</a>
          </div>
        </div>`;
      }).join('')}</div>
    </section>`;
  }

  /* ===== 08 · Synthesis & Methodological Safeguards ===== */
  function renderSynthesis() {
    const assessedTotal = DEGREES.reduce((s, d) => s + d.assessedCount, 0);
    const nonAssessedTotal = DEGREES.reduce((s, d) => s + d.nonAssessedCount, 0);
    return `<section class="finding span-12 method-finding" id="ca-08">
      <details class="method-panel" open>
        <summary>Module 08 · Cross-degree synthesis &amp; methodological safeguards</summary>
        <ul class="method-list">
          <li><strong>No cross-scale averaging:</strong> HKU 4.3 GPA (BEcon&amp;Fin ` + '3.83' + `, MDASC ` + '4.02' + ` self-tracked), Cambridge MFin percentage (` + '67/100' + ` Pass), and UC Berkeley 4.0 / 100 (` + '98.8' + ` mean) stay strictly inside their native scales.</li>
          <li><strong>Explicit entry reconciliation:</strong> Total completed entries = <strong>${assessedTotal + nonAssessedTotal}</strong> (${assessedTotal} assessed/credited courses + ${nonAssessedTotal} non-assessed Cambridge workshops, seminars, MFIN44 &amp; CCAF research).</li>
          <li><strong>Honest provenance:</strong> BEcon&amp;Fin &amp; Cambridge MFin tie verbatim to official/spreadsheet records; MDASC reflects self-tracked ` + 'MDASC_Timetable.xlsx' + ` (no local official transcript PDF; encrypted Prize PDF yields ` + 'honors: []' + `); MAS-E ties to official tracker + 17 course folders.</li>
          <li><strong>Zero fabricated numbers:</strong> Missing instructors, BEcon&amp;Fin course-specific exam/CW weights, and unrecorded scores are labeled honestly rather than imputed.</li>
          <li><strong>Privacy redaction:</strong> Zero passport, bank, visa, loan, phone, address, or student UID strings appear in published ` + 'docs/' + ` artifacts.</li>
          <li><strong>Independent study span:</strong> 2012—2027 spans 15 calendar years across three university systems and two continents (completed through Dec 2026 + planned Spring 2027).</li>
        </ul>
      </details>
    </section>`;
  }

  function render() {
    const totalAssessed = DEGREES.reduce((s, d) => s + d.assessedCount, 0);
    const totalBooks = DEGREES.reduce((s, d) => s + d.booksCount, 0);
    const totalRecall = DEGREES.reduce((s, d) => s + d.recallCount, 0);
    const totalDelivs = DEGREES.reduce((s, d) => s + d.deliverablesCount, 0);
    const doneTerms = TERMS.filter(t => t.status !== 'Planned').length;

    root.innerHTML = `
      <header class="page-head">
        <div class="page-head-main">
          <div class="eyebrow">CROSS-DEGREE OBSERVATORY · 2012—2027</div>
          <h1>Four systems, <em>never flattened.</em></h1>
          <p>Interactive 15-year quantitative and thematic analysis uniting HKU BEcon&amp;Fin, Cambridge MFin, HKU MDASC, and UC Berkeley MAS-E — built strictly inside each institution’s native grading scale.</p>
        </div>
        <div class="page-head-actions"><button class="btn btn-small" id="btn-print-ca">Print / save PDF</button></div>
      </header>

      <section class="kpi-band">
        <div class="kpi-cell"><span class="kpi-label">Assessed courses &amp; capstones</span><div class="kpi-val">${totalAssessed}</div><span class="kpi-sub">+5 non-assessed MFin entries (81 total)</span></div>
        <div class="kpi-cell"><span class="kpi-label">Academic terms</span><div class="kpi-val">${doneTerms}</div><span class="kpi-sub">completed + 1 planned Spring 2027</span></div>
        <div class="kpi-cell"><span class="kpi-label">Field-note books</span><div class="kpi-val">${totalBooks}</div><span class="kpi-sub">${DEGREES.reduce((s, d) => s + d.chaptersCount, 0)} chapters &amp; diagrams</span></div>
        <div class="kpi-cell"><span class="kpi-label">Recall &amp; evidence</span><div class="kpi-val">${totalRecall}</div><span class="kpi-sub">flashcards · ${totalDelivs} local files indexed</span></div>
      </section>

      <nav class="analysis-jump" aria-label="Jump within cross-degree analysis">
        <span class="eyebrow">JUMP TO</span>
        <div class="jump-links">
          <button data-ca-scroll="ca-01">01 Scales</button>
          <button data-ca-scroll="ca-02">02 Cadence</button>
          <button data-ca-scroll="ca-03">03 Skills × Degree</button>
          <button data-ca-scroll="ca-04">04 Formats</button>
          <button data-ca-scroll="ca-05">05 Course Explorer</button>
          <button data-ca-scroll="ca-06">06 Outputs</button>
          <button data-ca-scroll="ca-07">07 Mastery</button>
          <button data-ca-scroll="ca-08">08 Method</button>
        </div>
      </nav>

      <div class="findings-grid">
        ${renderScalesMatrix()}
        ${renderCadenceChart()}
        ${renderSkillMatrix()}
        ${renderFormatEvolution()}
        ${renderExplorer()}
        ${renderWorks()}
        ${renderMasteryAudit()}
        ${renderSynthesis()}
      </div>
    `;
  }

  root.addEventListener('click', e => {
    const printBtn = e.target.closest('#btn-print-ca');
    if (printBtn) { window.print(); return; }
    const sc = e.target.closest('[data-ca-scroll]');
    if (sc) {
      const el = document.getElementById(sc.dataset.caScroll);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    const nav = e.target.closest('[data-nav]');
    if (nav && !e.target.closest('a[href]')) {
      location.href = nav.dataset.nav;
      return;
    }
    const cell = e.target.closest('[data-skill-cell]');
    if (cell && !cell.disabled) {
      state.skillCell = cell.dataset.skillCell;
      document.querySelectorAll('[data-skill-cell]').forEach(b => b.classList.toggle('active', b.dataset.skillCell === state.skillCell));
      const panel = document.getElementById('skill-detail');
      if (panel) panel.innerHTML = skillDetailHtml(state.skillCell);
      return;
    }
    const degBtn = e.target.closest('[data-exp-deg]');
    if (degBtn) { state.expDegree = degBtn.dataset.expDeg; updateExplorerDom(); return; }
    const catBtn = e.target.closest('[data-exp-cat]');
    if (catBtn) { state.expCat = catBtn.dataset.expCat; updateExplorerDom(); return; }
    const srtBtn = e.target.closest('[data-exp-sort]');
    if (srtBtn) {
      const k = srtBtn.dataset.expSort;
      if (state.expSort.key === k) state.expSort.dir = state.expSort.dir === 'asc' ? 'desc' : 'asc';
      else state.expSort = { key: k, dir: k === 'units' ? 'desc' : 'asc' };
      updateExplorerDom();
    }
  });

  root.addEventListener('input', e => {
    if (e.target.id === 'exp-search') {
      state.expQuery = e.target.value;
      updateExplorerDom();
    }
  });
  root.addEventListener('change', e => {
    if (e.target.id === 'exp-domain-sel') {
      state.expDomain = e.target.value;
      updateExplorerDom();
    }
  });

  render();
})();
