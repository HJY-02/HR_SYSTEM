/* ============================================================
 * roster.js - 직원명부 (보고서형 화면)
 *   위: 검색조건 (기본 조건은 항상, 추가 조건은 접고 펼침)
 *   가운데: 아이콘 단추 줄 (조회 · 다운로드 · 링크 복사 · 더보기[조건 초기화·열 표시])
 *   아래: 결과 표 (헤더를 눌러 정렬) + 오른쪽 위 조회 시간 + 왼쪽 아래 [표시 건수/전체]
 * 조건은 "조회"를 눌러야 적용된다. 인사팀은 전체, 팀장은 우리 팀만 본다.
 * ============================================================ */
Pages.roster = (function () {
  'use strict';
  const DEFAULTS = () => ({ base: HR.BASE_DATE, status: '재직', org: '', q: '', pos: '', type: '', hf: '', ht: '', tmin: '', tmax: '' });
  const st = { form: DEFAULTS(), applied: null, sort: { key: 'id', dir: 1 }, extra: false, cols: null, ms: 0 };

  const statusOf = (e, base) => (e.hireDate > base ? '입사예정' : e.leaveDate && e.leaveDate < base ? '퇴직' : '재직');
  const tenureOf = (e, base) => { const end = e.leaveDate && e.leaveDate < base ? e.leaveDate : base; return Math.max(0, Math.round(((HR.toDays(end) - HR.toDays(e.hireDate)) / 365.25) * 10) / 10); };
  const COLS = [
    { key: 'id', label: '사번', get: (r) => r.id, sort: (r) => r.id },
    { key: 'name', label: '성명', get: (r) => U.nm(r), sort: (r) => r.name },
    { key: 'org', label: '소속', get: (r) => HR.orgName(r.orgId), sort: (r) => HR.orgName(r.orgId) },
    { key: 'position', label: '직위', get: (r) => r.position, sort: (r) => HR.POSITIONS.indexOf(r.position) },
    { key: 'empType', label: '고용형태', get: (r) => r.empType, sort: (r) => r.empType },
    { key: 'status', label: '재직상태', get: (r) => r._status, sort: (r) => r._status, chip: true },
    { key: 'hireDate', label: '입사일', get: (r) => r.hireDate, sort: (r) => r.hireDate },
    { key: 'leaveDate', label: '퇴사일', get: (r) => r.leaveDate || '', sort: (r) => r.leaveDate || '9999' },
    { key: 'tenure', label: '근속(년)', get: (r) => r._tenure.toFixed(1), sort: (r) => r._tenure, num: true },
    { key: 'weeklyHours', label: '주 소정(h)', get: (r) => r.weeklyHours, sort: (r) => r.weeklyHours, num: true },
    { key: 'phone', label: '연락처', get: (r) => U.phone(r.phone) || '—', sort: (r) => r.phone || '' },
  ];
  const colsOn = () => (st.cols || (st.cols = new Set(U.store.get('rosterCols', COLS.map((c) => c.key))))); // 열 표시 설정은 브라우저에 기억
  const orgOptions = () => HR.ORGS.filter((o) => U.state.role === 'hr' || o.id === U.me().orgId);

  const ICON = {
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
    down: '<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    dots: '<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>',
  };
  const ibtn = (id, icon, label) => `<button type="button" class="ibtn" id="${id}" aria-label="${label}" title="${label}"><svg viewBox="0 0 24 24" aria-hidden="true">${ICON[icon]}</svg></button>`;

  function validate(f) {
    const errs = [];
    if (!f.base || !/^\d{4}-\d{2}-\d{2}$/.test(f.base)) errs.push('기준일을 입력하세요.');
    if (f.hf && f.ht && f.hf > f.ht) errs.push('입사일 범위의 시작이 끝보다 늦습니다.');
    const a = f.tmin === '' ? null : Number(f.tmin), b = f.tmax === '' ? null : Number(f.tmax);
    if ((a !== null && (!isFinite(a) || a < 0)) || (b !== null && (!isFinite(b) || b < 0))) errs.push('근속년수는 0 이상의 숫자로 입력하세요.');
    else if (a !== null && b !== null && a > b) errs.push('근속년수 범위의 최소가 최대보다 큽니다.');
    return errs;
  }

  // 현재 범위(권한) 안에서 조건에 맞는 행
  function query(f) {
    const q = f.q.trim().toLowerCase();
    const scope = HR.employees.filter((e) => U.canSee(e));
    const rows = scope.map((e) => Object.assign({}, e, { _status: statusOf(e, f.base), _tenure: tenureOf(e, f.base) })).filter((r) => {
      if (r._status === '입사예정') return false;
      if (f.status && r._status !== f.status) return false;
      if (f.org && r.orgId !== f.org) return false;
      if (f.pos && r.position !== f.pos) return false;
      if (f.type && r.empType !== f.type) return false;
      if (q && !(r.name.toLowerCase().includes(q) || r.id.toLowerCase().includes(q))) return false;
      if (f.hf && r.hireDate < f.hf) return false;
      if (f.ht && r.hireDate > f.ht) return false;
      if (f.tmin !== '' && r._tenure < Number(f.tmin)) return false;
      if (f.tmax !== '' && r._tenure > Number(f.tmax)) return false;
      return true;
    });
    return { rows, scopeN: scope.length };
  }

  function drawTable(root) {
    const t0 = performance.now();
    const { rows, scopeN } = query(st.applied);
    const col = COLS.find((c) => c.key === st.sort.key) || COLS[0];
    rows.sort((a, b) => { const x = col.sort(a), y = col.sort(b); return (x < y ? -1 : x > y ? 1 : a.id.localeCompare(b.id)) * st.sort.dir; });
    const on = COLS.filter((c) => colsOn().has(c.key));
    U.$('#rsTable', root).innerHTML = `<table><caption class="sr-only">직원명부 조회 결과 ${rows.length}건</caption>
      <thead><tr><th scope="col" class="num">Seq</th>${on.map((c) => `<th scope="col" class="${c.num ? 'num' : ''}" aria-sort="${st.sort.key === c.key ? (st.sort.dir === 1 ? 'ascending' : 'descending') : 'none'}"><button type="button" class="sortbtn" data-sort="${c.key}">${c.label}<span aria-hidden="true">${st.sort.key === c.key ? (st.sort.dir === 1 ? ' ▲' : ' ▼') : ''}</span></button></th>`).join('')}</tr></thead>
      <tbody>${rows.map((r, i) => `<tr><td class="num">${i + 1}</td>${on.map((c) => { const v = U.esc(c.get(r)); return `<td class="${c.num ? 'num' : ''}">${c.chip ? `<span class="chip ${r._status === '재직' ? 'ok' : ''}">${v}</span>` : v}</td>`; }).join('')}</tr>`).join('') || `<tr><td colspan="${on.length + 1}" class="empty">조건에 맞는 직원이 없습니다. 조건을 바꿔 다시 조회하세요.</td></tr>`}</tbody></table>`;
    st.ms = performance.now() - t0;
    U.$('#rsTime', root).textContent = `⏱ 조회 ${(st.ms / 1000).toFixed(3)}초`;
    U.$('#rsCount', root).textContent = `[${rows.length}/${scopeN}]`;
    st.lastRows = rows;
    return rows;
  }

  function paramsFromForm(f) { const d = DEFAULTS(), p = new URLSearchParams(); Object.keys(f).forEach((k) => { if (f[k] !== d[k]) p.set(k, f[k]); }); return p; }

  function draw(root) {
    const f = st.form;
    const fld = (id, label, html) => `<label class="field" for="rs-${id}"><span>${label}</span>${html}</label>`;
    const sel = (id, items, val) => `<select id="rs-${id}" name="${id}">${U.options(items, val)}</select>`;
    const inp = (id, type, val, extra) => `<input id="rs-${id}" name="${id}" type="${type}" value="${U.esc(val)}" ${extra || ''} />`;
    const orgs = orgOptions();
    root.innerHTML = `
      <section class="card report">
        <form id="rsForm" novalidate>
          <div class="cond">
            <div class="cond-col">
              ${fld('base', '기준일 <span class="req" aria-hidden="true">*</span>', inp('base', 'date', f.base, 'required'))}
              ${fld('status', '재직상태', sel('status', [{ value: '', label: '전체' }, { value: '재직', label: '재직' }, { value: '퇴직', label: '퇴직' }], f.status))}
              ${fld('org', '소속', sel('org', (U.state.role === 'hr' ? [{ value: '', label: '전체' }] : []).concat(orgs.map((o) => ({ value: o.id, label: o.name }))), f.org))}
              ${fld('q', '사번/성명', inp('q', 'search', f.q, 'placeholder="예: E0003 또는 이름"'))}
              ${fld('pos', '직위', sel('pos', [{ value: '', label: '전체' }].concat(HR.POSITIONS.map((p) => ({ value: p, label: p }))), f.pos))}
            </div>
            <div class="cond-col cond-extra" id="rsExtra"${st.extra ? '' : ' hidden'}>
              ${fld('type', '고용형태', sel('type', [{ value: '', label: '전체' }].concat(HR.EMP_TYPES.map((p) => ({ value: p, label: p }))), f.type))}
              <div class="field"><span>입사일</span><span class="range"><input id="rs-hf" name="hf" type="date" value="${U.esc(f.hf)}" aria-label="입사일 시작" /> ~ <input id="rs-ht" name="ht" type="date" value="${U.esc(f.ht)}" aria-label="입사일 끝" /></span></div>
              <div class="field"><span>근속년수</span><span class="range"><input id="rs-tmin" name="tmin" type="number" min="0" step="0.5" value="${U.esc(f.tmin)}" aria-label="근속년수 최소" /> ~ <input id="rs-tmax" name="tmax" type="number" min="0" step="0.5" value="${U.esc(f.tmax)}" aria-label="근속년수 최대" /></span></div>
            </div>
          </div>
          <div class="cond-fold"><button type="button" class="btn link" id="rsFold" aria-expanded="${st.extra}" aria-controls="rsExtra">${st.extra ? '추가 조건 접기 ▲' : '추가 조건 펼치기 ▼'}</button></div>
          <p class="err" id="rsErr" role="alert" hidden></p>
          <div class="cond-actions"><button type="submit" class="btn primary" id="rsGo">조회</button><button type="button" class="btn" id="rsReset">초기화</button></div>
        </form>
        <div class="rtool">
          ${ibtn('rsCsv', 'down', '다운로드 (CSV)')}${ibtn('rsLink', 'link', '조회 조건 링크 복사')}
          <span class="menu-wrap">${ibtn('rsMore', 'dots', '더보기')}<div class="menu" id="rsMenu" hidden role="menu"></div></span>
          <span class="spacer"></span><span id="rsTime" class="hint" style="margin:0" aria-live="polite"></span>
        </div>
        <div class="table-wrap" id="rsTable"></div>
        <div class="rfoot"><span id="rsCount"></span><span class="hint" style="margin:0">헤더를 누르면 정렬됩니다 · 이름·연락처는 마스킹 스위치를 따릅니다</span></div>
      </section>`;

    const form = U.$('#rsForm', root);
    const read = () => { const o = {}; new FormData(form).forEach((v, k) => (o[k] = String(v).trim())); if (U.state.role !== 'hr' && !o.org) o.org = U.me().orgId; return Object.assign(DEFAULTS(), o); };
    const run = () => {
      const nf = read(), errs = validate(nf), er = U.$('#rsErr', root);
      er.hidden = !errs.length; er.textContent = errs.join(' ');
      if (errs.length) { const bad = U.$('#rs-base', root); if (bad && /기준일/.test(errs[0])) bad.focus(); return; }
      st.form = nf; st.applied = Object.assign({}, nf);
      drawTable(root);
    };
    form.addEventListener('submit', (ev) => { ev.preventDefault(); run(); });
    const reset = () => { st.form = DEFAULTS(); if (U.state.role !== 'hr') st.form.org = U.me().orgId; st.sort = { key: 'id', dir: 1 }; draw(root); st.applied = Object.assign({}, st.form); drawTable(root); U.toast('조회 조건을 초기화했습니다.'); };
    U.$('#rsReset', root).addEventListener('click', reset);
    U.$('#rsFold', root).addEventListener('click', () => { st.form = read(); st.extra = !st.extra; draw(root); U.$('#rsFold', root).focus(); drawTable(root); });
    U.$('#rsTable', root).addEventListener('click', (ev) => {
      menu.hidden = true;
      const b = ev.target.closest('[data-sort]');
      if (!b) return;
      st.sort = { key: b.dataset.sort, dir: st.sort.key === b.dataset.sort ? -st.sort.dir : 1 };
      drawTable(root);
      const again = U.$(`[data-sort="${st.sort.key}"]`, root); if (again) again.focus();
    });
    U.$('#rsCsv', root).addEventListener('click', () => {
      const on = COLS.filter((c) => colsOn().has(c.key)), rows = st.lastRows || [];
      U.downloadCsv(`직원명부_${st.applied.base}.csv`, [['Seq'].concat(on.map((c) => c.label))].concat(rows.map((r, i) => [i + 1].concat(on.map((c) => c.get(r))))));
      U.toast(`직원명부 ${rows.length}건을 내려받았습니다.`, 'ok');
    });
    U.$('#rsLink', root).addEventListener('click', () => {
      const url = location.href.split('#')[0] + '#/roster?' + paramsFromForm(read()).toString();
      const done = () => U.toast('조회 조건이 담긴 링크를 복사했습니다.', 'ok');
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(done, () => U.toast(url));
      else U.toast(url);
    });
    // 더보기: 조건 초기화 / 열 표시
    const menu = U.$('#rsMenu', root), more = U.$('#rsMore', root);
    const menuHtml = () => `<button type="button" role="menuitem" data-m="reset">조건 초기화</button><div class="menu-sep" role="separator"></div><div class="menu-title">열 표시</div>` +
      COLS.map((c) => `<label role="menuitemcheckbox" aria-checked="${colsOn().has(c.key)}"><input type="checkbox" data-col="${c.key}" ${colsOn().has(c.key) ? 'checked' : ''}${c.key === 'id' ? ' disabled' : ''} /> ${c.label}</label>`).join('');
    more.addEventListener('click', (ev) => { ev.stopPropagation(); menu.hidden = !menu.hidden; more.setAttribute('aria-expanded', String(!menu.hidden)); if (!menu.hidden) menu.innerHTML = menuHtml(); });
    menu.addEventListener('click', (ev) => {
      ev.stopPropagation();
      if (ev.target.closest('[data-m="reset"]')) { reset(); return; }
      const c = ev.target.closest('[data-col]');
      if (c) { const s = colsOn(); if (c.checked) s.add(c.dataset.col); else s.delete(c.dataset.col); U.store.set('rosterCols', Array.from(s)); c.parentElement.setAttribute('aria-checked', String(c.checked)); drawTable(root); }
    });
    form.addEventListener('click', () => { menu.hidden = true; });
    U.$('.rtool', root).addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && !menu.hidden) { menu.hidden = true; more.focus(); } });
    if (!st.applied) st.applied = Object.assign({}, st.form);
  }

  return {
    mount(root, params) {
      // 이전 화면에서 남은 값 정리 + 바로가기 링크(#/roster?org=..&q=..) 반영
      st.form = DEFAULTS(); st.applied = null; st.extra = false;
      if (U.state.role !== 'hr') st.form.org = U.me().orgId;
      if (params) Object.keys(st.form).forEach((k) => { const v = params.get(k); if (v !== null && !(k === 'org' && U.state.role !== 'hr')) st.form[k] = v; });
      if (params && (params.get('q') || params.get('org'))) st.form.status = params.get('status') || ''; // 검색에서 넘어오면 퇴직자도 함께 보여준다
      draw(root);
      st.applied = Object.assign({}, st.form);
      if (validate(st.applied).length) { st.form = Object.assign(DEFAULTS(), { org: st.form.org }); st.applied = Object.assign({}, st.form); }
      drawTable(root);
    },
  };
})();
