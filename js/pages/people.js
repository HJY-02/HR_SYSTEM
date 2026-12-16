/* ============================================================
 * people.js - 인사정보: 직원 목록 + 입사/퇴사/발령/조직 변경 입력 + 변경 이력
 * 핵심은 "입력 단계에서 오류를 막는 것": 필수값, 형식, 날짜 순서, 최저임금, 중복을 검증한다.
 * ============================================================ */
Pages.people = (function () {
  'use strict';
  const st = { q: '', org: 'all', status: 'active', type: 'hire', values: {}, errors: {} };

  const TYPES = [
    { value: 'hire', label: '입사' },
    { value: 'leave', label: '퇴사' },
    { value: 'transfer', label: '발령 (소속·직급 변경)' },
    { value: 'org', label: '조직 변경 (팀 단위 이동)' },
  ];
  const REASONS = ['자진퇴사', '계약만료', '권고사직', '정년퇴직', '기타'];

  // '로/으로' 조사 선택: 받침이 없거나 ㄹ 받침이면 '로', 그 외에는 '으로'
  const ro = (w) => {
    const c = w.charCodeAt(w.length - 1) - 0xac00;
    if (c < 0 || c > 11171) return w + '(으)로';
    return w + (c % 28 === 0 || c % 28 === 8 ? '로' : '으로');
  };
  const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && HR.fromDays(HR.toDays(s)) === s;
  const addDays = (s, n) => HR.fromDays(HR.toDays(s) + n);
  const activeEmps = () => HR.employees.filter((e) => !e.leaveDate);
  const empOptions = (list) => [{ value: '', label: '선택하세요' }].concat(list.map((e) => ({ value: e.id, label: `${U.label(e)} · ${HR.orgName(e.orgId)} ${e.position}` })));
  const orgOptions = (list) => [{ value: '', label: '선택하세요' }].concat((list || HR.ORGS).map((o) => ({ value: o.id, label: `${o.name} (${o.type})` })));
  const posOptions = () => [{ value: '', label: '선택하세요' }].concat(HR.POSITIONS.map((p) => ({ value: p, label: p })));

  /* ---------- 검증 + 반영: 유형마다 { fields, validate, apply } ---------- */
  const FORMS = {
    hire: {
      defaults: () => ({ hireDate: HR.BASE_DATE, empType: '정규직', weeklyHours: '40' }),
      fields: (v) => [
        ['name', '이름', 'text', { ph: '예: 김민준', help: '한글·영문 2~10자' }],
        ['phone', '연락처', 'text', { ph: '010-0000-0000' }],
        ['orgId', '소속', 'select', { opts: orgOptions() }],
        ['position', '직급', 'select', { opts: posOptions() }],
        ['empType', '고용형태', 'select', { opts: HR.EMP_TYPES.map((t) => ({ value: t, label: t })) }],
        ['weeklyHours', '주 소정근로시간', 'number', { help: v.empType === '파트타이머' ? '파트타이머는 40시간 미만' : '정규직·계약직은 40시간' }],
        ['hireDate', '입사일', 'date', {}],
        ['base', '월 기본급(원)', 'number', { ph: '3000000', help: '최저시급 ' + U.won(HR.MIN_WAGE) + '원 이상이어야 합니다' }],
      ],
      validate(v, e) {
        if (!v.name) e.name = '이름을 입력하세요.';
        else if (!/^[가-힣a-zA-Z]{2,10}$/.test(v.name)) e.name = '이름은 한글·영문 2~10자로 입력하세요.';
        if (!v.phone) e.phone = '연락처를 입력하세요.';
        else if (!/^010-\d{4}-\d{4}$/.test(v.phone)) e.phone = '010-0000-0000 형식으로 입력하세요.';
        if (!v.orgId) e.orgId = '소속을 선택하세요.';
        if (!v.position) e.position = '직급을 선택하세요.';
        const wh = Number(v.weeklyHours);
        if (!Number.isInteger(wh) || wh < 1 || wh > 40) e.weeklyHours = '1~40 사이의 정수로 입력하세요.';
        else if (v.empType === '파트타이머' && wh >= 40) e.weeklyHours = '파트타이머는 주 40시간 미만이어야 합니다.';
        else if (v.empType !== '파트타이머' && wh !== 40) e.weeklyHours = '정규직·계약직은 주 40시간입니다.';
        if (!v.hireDate) e.hireDate = '입사일을 입력하세요.';
        else if (!isDate(v.hireDate) || v.hireDate < '2000-01-01') e.hireDate = '올바른 날짜가 아닙니다.';
        else if (v.hireDate > addDays(HR.BASE_DATE, 30)) e.hireDate = '입사일이 기준일보다 30일 넘게 미래입니다.';
        const base = Number(v.base);
        if (!v.base) e.base = '기본급을 입력하세요.';
        else if (!Number.isInteger(base) || base <= 0) e.base = '0보다 큰 정수(원)로 입력하세요.';
        else if (!e.weeklyHours) {
          const hourly = base / HR.paidHoursPerMonth(wh);
          if (hourly < HR.MIN_WAGE) e.base = `환산 시급이 ${U.won(Math.round(hourly))}원으로 최저시급(${U.won(HR.MIN_WAGE)}원) 미달입니다.`;
        }
        if (!e.name && !e.phone) {
          const dup = HR.employees.find((x) => x.name === v.name && x.phone === v.phone);
          if (dup) e.phone = `이름·연락처가 같은 직원이 이미 있습니다 (${dup.id}). 중복 등록인지 확인하세요.`;
        }
      },
      apply(v) {
        const emp = { id: HR.nextEmpId(), name: v.name, orgId: v.orgId, position: v.position, empType: v.empType, weeklyHours: Number(v.weeklyHours), base: Number(v.base), hireDate: v.hireDate, leaveDate: null, phone: v.phone };
        HR.employees.push(emp);
        HR.history.unshift({ date: v.hireDate, type: '입사', empId: emp.id, detail: `${HR.orgName(emp.orgId)} · ${emp.position} · ${emp.empType}` });
        return `${U.label(emp)} 입사 처리를 완료했습니다.`;
      },
    },

    leave: {
      defaults: () => ({ leaveDate: HR.BASE_DATE, reason: REASONS[0] }),
      fields: () => [
        ['empId', '대상 직원', 'select', { opts: empOptions(activeEmps()), full: true }],
        ['leaveDate', '퇴사일', 'date', {}],
        ['reason', '사유', 'select', { opts: REASONS.map((r) => ({ value: r, label: r })) }],
      ],
      validate(v, e) {
        const emp = HR.emp(v.empId);
        if (!emp) e.empId = '대상 직원을 선택하세요.';
        if (!v.leaveDate) e.leaveDate = '퇴사일을 입력하세요.';
        else if (!isDate(v.leaveDate)) e.leaveDate = '올바른 날짜가 아닙니다.';
        else if (emp && v.leaveDate < emp.hireDate) e.leaveDate = `퇴사일은 입사일(${emp.hireDate})보다 빠를 수 없습니다.`;
        else if (v.leaveDate > addDays(HR.BASE_DATE, 90)) e.leaveDate = '퇴사 예정일은 기준일로부터 90일 이내만 입력할 수 있습니다.';
      },
      apply(v) {
        const emp = HR.emp(v.empId);
        emp.leaveDate = v.leaveDate;
        HR.history.unshift({ date: v.leaveDate, type: '퇴사', empId: emp.id, detail: '사유: ' + v.reason });
        return `${U.label(emp)} 퇴사 처리를 완료했습니다. (${v.leaveDate})`;
      },
    },

    transfer: {
      defaults: () => ({ date: HR.BASE_DATE }),
      fields: () => [
        ['empId', '대상 직원', 'select', { opts: empOptions(activeEmps()), full: true }],
        ['orgId', '변경 소속', 'select', { opts: orgOptions() }],
        ['position', '변경 직급', 'select', { opts: posOptions() }],
        ['date', '발령일', 'date', { help: '기준일까지만 입력할 수 있습니다' }],
      ],
      validate(v, e) {
        const emp = HR.emp(v.empId);
        if (!emp) e.empId = '대상 직원을 선택하세요.';
        if (!v.orgId) e.orgId = '소속을 선택하세요.';
        if (!v.position) e.position = '직급을 선택하세요.';
        if (emp && v.orgId && v.position && emp.orgId === v.orgId && emp.position === v.position) e.orgId = '현재와 같은 소속·직급입니다. 변경할 내용을 확인하세요.';
        if (!v.date) e.date = '발령일을 입력하세요.';
        else if (!isDate(v.date)) e.date = '올바른 날짜가 아닙니다.';
        else if (emp && v.date < emp.hireDate) e.date = `발령일은 입사일(${emp.hireDate})보다 빠를 수 없습니다.`;
        else if (v.date > HR.BASE_DATE) e.date = '예약 발령은 지원하지 않습니다. 기준일 이전 날짜로 입력하세요.';
      },
      apply(v) {
        const emp = HR.emp(v.empId);
        const detail = `${HR.orgName(emp.orgId)} → ${HR.orgName(v.orgId)} · ${emp.position} → ${v.position}`;
        emp.orgId = v.orgId; emp.position = v.position;
        HR.history.unshift({ date: v.date, type: '발령', empId: emp.id, detail });
        return `${U.label(emp)} 발령 처리를 완료했습니다.`;
      },
    },

    org: {
      defaults: () => ({ date: HR.BASE_DATE }),
      fields: () => [
        ['fromId', '이동할 조직', 'select', { opts: orgOptions(HR.ORGS.filter((o) => activeEmps().some((e) => e.orgId === o.id))) }],
        ['toId', '이동 후 조직', 'select', { opts: orgOptions() }],
        ['date', '적용일', 'date', { help: '재직자 전원이 함께 이동합니다', full: true }],
      ],
      validate(v, e) {
        if (!v.fromId) e.fromId = '이동할 조직을 선택하세요.';
        if (!v.toId) e.toId = '이동 후 조직을 선택하세요.';
        if (v.fromId && v.toId && v.fromId === v.toId) e.toId = '같은 조직으로는 이동할 수 없습니다.';
        else if (v.fromId && v.toId && HR.org(v.fromId).type !== HR.org(v.toId).type) e.toId = '본사 팀과 매장 사이의 이동은 개별 발령으로 처리하세요.';
        if (!v.date) e.date = '적용일을 입력하세요.';
        else if (!isDate(v.date)) e.date = '올바른 날짜가 아닙니다.';
        else if (v.date > HR.BASE_DATE) e.date = '예약 변경은 지원하지 않습니다. 기준일 이전 날짜로 입력하세요.';
      },
      apply(v) {
        const moved = activeEmps().filter((e) => e.orgId === v.fromId);
        moved.forEach((e) => (e.orgId = v.toId));
        HR.history.unshift({ date: v.date, type: '조직변경', empId: null, detail: `${HR.orgName(v.fromId)} → ${HR.orgName(v.toId)} (${moved.length}명 이동)` });
        return `${HR.orgName(v.fromId)} 재직자 ${moved.length}명을 ${ro(HR.orgName(v.toId))} 이동했습니다.`;
      },
    },
  };

  /* ---------- 폼 그리기 ---------- */
  function control(name, kind, v, o, err) {
    const common = `id="f-${name}" name="${name}"${err ? ` aria-invalid="true" aria-describedby="e-${name}"` : o.help ? ` aria-describedby="h-${name}"` : ''}`;
    const val = U.esc(v[name] === undefined ? '' : v[name]);
    if (kind === 'select') return `<select ${common}>${U.options(o.opts, v[name])}</select>`;
    return `<input ${common} type="${kind}" value="${val}"${o.ph ? ` placeholder="${U.esc(o.ph)}"` : ''}${kind === 'number' ? ' inputmode="numeric" step="1"' : ''} autocomplete="off" />`;
  }

  function drawForm(root) {
    const def = FORMS[st.type];
    const v = Object.assign({}, def.defaults(), st.values);
    const errCount = Object.keys(st.errors).length;
    U.$('#formBody', root).innerHTML = `
      <div class="field" style="margin-bottom:12px"><label for="f-type">처리 유형</label><select id="f-type" name="type">${U.options(TYPES, st.type)}</select></div>
      ${errCount ? `<p class="chip error" role="alert" style="margin-bottom:10px;padding:6px 10px">입력 내용 ${errCount}건을 확인하세요.</p>` : ''}
      <div class="form-grid">${def.fields(v).map(([name, label, kind, o]) => `
        <div class="field${o.full ? ' full' : ''}"><label for="f-${name}">${label}</label>${control(name, kind, v, o, st.errors[name])}
          ${st.errors[name] ? `<span class="err" id="e-${name}">${U.esc(st.errors[name])}</span>` : o.help ? `<span class="help" id="h-${name}">${U.esc(o.help)}</span>` : ''}</div>`).join('')}</div>
      <div style="display:flex;gap:8px;margin-top:16px"><button type="submit" class="btn primary">저장</button><button type="button" class="btn" id="btnReset">초기화</button></div>`;
  }

  function readForm(root) {
    const out = {};
    new FormData(U.$('#hrForm', root)).forEach((val, key) => { out[key] = String(val).trim(); });
    delete out.type;
    return out;
  }

  /* ---------- 목록 / 이력 ---------- */
  function drawList(root) {
    const q = st.q.trim().toLowerCase();
    const rows = HR.employees.filter((e) => (st.org === 'all' || e.orgId === st.org) && (st.status === 'all' || (st.status === 'active' ? !e.leaveDate : !!e.leaveDate)) && (!q || e.id.toLowerCase().includes(q) || U.nm(e).toLowerCase().includes(q)));
    U.$('#empTable', root).innerHTML = `<div class="table-wrap" style="max-height:480px"><table><caption class="sr-only">직원 목록</caption>
      <thead><tr><th>사번</th><th>이름</th><th>소속</th><th>직급</th><th>구분</th><th>입사일</th><th>퇴사일</th><th>연락처</th></tr></thead>
      <tbody>${rows.map((e) => `<tr><td>${e.id}</td><td>${U.esc(U.nm(e))}</td><td>${U.esc(HR.orgName(e.orgId))}</td><td>${e.position}</td><td>${e.empType}</td><td>${e.hireDate}</td><td>${e.leaveDate || '–'}</td><td>${e.phone ? U.esc(U.phone(e.phone)) : '<span class="chip error">누락</span>'}</td></tr>`).join('') || '<tr><td colspan="8" class="empty">조건에 맞는 직원이 없습니다.</td></tr>'}</tbody></table></div>`;
    U.$('#empCount', root).textContent = `${rows.length}명 표시 중`;
  }

  function drawHistory(root) {
    const rows = HR.history.slice().sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
    U.$('#histTable', root).innerHTML = `<div class="table-wrap" style="max-height:300px"><table><caption class="sr-only">인사 변경 이력</caption>
      <thead><tr><th>적용일</th><th>유형</th><th>대상</th><th>내용</th></tr></thead>
      <tbody>${rows.map((h) => { const e = h.empId && HR.emp(h.empId); return `<tr><td>${h.date}</td><td><span class="chip dark">${h.type}</span></td><td>${e ? U.esc(U.label(e)) : '조직 단위'}</td><td>${U.esc(h.detail)}</td></tr>`; }).join('')}</tbody></table></div>`;
  }

  return {
    FORMS, REASONS, // 일괄 입력(bulk.js)이 같은 검증·반영 규칙을 쓴다
    mount(root) {
      root.innerHTML = `
        <div class="grid g-form">
          <section class="card"><h2>직원 목록</h2><p class="hint">연락처가 비어 있는 직원은 '누락'으로 표시됩니다.</p>
            ${U.condBar(`
              <label class="field"><span>소속</span><select name="org">${U.options([{ value: 'all', label: '전체' }].concat(HR.ORGS.map((o) => ({ value: o.id, label: o.name }))), st.org)}</select></label>
              <label class="field"><span>재직상태</span><select name="status">${U.options([{ value: 'active', label: '재직' }, { value: 'left', label: '퇴사' }, { value: 'all', label: '전체' }], st.status)}</select></label>
              <label class="field"><span>사번/성명</span><input name="q" type="search" placeholder="사번 또는 이름" value="${U.esc(st.q)}" autocomplete="off" /></label>`)}
            <div class="result-bar"><span id="empCount" class="hint" role="status"></span></div>
            <div id="empTable"></div></section>
          <section class="card"><h2>인사정보 입력</h2><p style="margin:0 0 8px"><a class="btn small" href="#/bulk">여러 명 한 번에 입력</a></p><p class="hint">저장하면 목록·이력·데이터 점검에 바로 반영됩니다. (새로고침하면 처음 상태로 돌아갑니다)</p>
            <form id="hrForm" novalidate><div id="formBody"></div></form></section>
        </div>
        <section class="card"><h2>변경 이력</h2><p class="hint">입사·퇴사·발령·조직 변경 내역이 최근 적용일 순으로 쌓입니다.</p><div id="histTable"></div></section>`;
      drawList(root); drawForm(root); drawHistory(root);

      U.bindCond(U.$('.cond-bar', root),
        (v) => { Object.assign(st, { org: v.org, status: v.status, q: v.q.trim() }); drawList(root); },
        () => { Object.assign(st, { org: 'all', status: 'active', q: '' }); U.$('.cond-bar', root).reset(); drawList(root); U.toast('조회 조건을 초기화했습니다.'); });

      const form = U.$('#hrForm', root);
      form.addEventListener('change', (ev) => {
        const name = ev.target.name;
        if (name === 'type') { st.type = ev.target.value; st.values = {}; st.errors = {}; drawForm(root); U.$('#f-type', root).focus(); return; }
        st.values = readForm(root);
        // 입력값에 따라 다른 칸을 맞춰 주는 부분
        if (st.type === 'hire' && name === 'empType') { st.values.weeklyHours = ev.target.value === '파트타이머' ? '20' : '40'; drawForm(root); U.$('#f-empType', root).focus(); }
        if (st.type === 'transfer' && name === 'empId') { const emp = HR.emp(ev.target.value); if (emp) { st.values.orgId = emp.orgId; st.values.position = emp.position; } drawForm(root); U.$('#f-empId', root).focus(); }
      });
      form.addEventListener('click', (ev) => {
        if (ev.target.id === 'btnReset') { st.values = {}; st.errors = {}; drawForm(root); }
      });
      form.addEventListener('submit', (ev) => {
        ev.preventDefault();
        const def = FORMS[st.type];
        const v = Object.assign({}, def.defaults(), readForm(root));
        const errors = {};
        def.validate(v, errors);
        st.values = v; st.errors = errors;
        if (Object.keys(errors).length) {
          drawForm(root);
          const first = U.$('[aria-invalid="true"]', root);
          if (first) first.focus();
          return;
        }
        const msg = def.apply(v);
        st.values = {}; st.errors = {};
        drawList(root); drawForm(root); drawHistory(root);
        App.refreshNav();
        U.toast(msg, 'ok');
      });
    },
  };
})();
