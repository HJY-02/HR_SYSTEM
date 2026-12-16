/* ============================================================
 * request.js - 신청서: 휴가 · 연장근무 · 근태 정정 · 재택근무 · 증명서 발급 · 인사정보 변경
 * 입력은 최소한으로, 결재선은 종류와 소속에 따라 자동으로 정해 미리 보여 준다.
 *   - 휴가·연장근무·근태 정정·재택근무: 팀장 → 인사팀
 *   - 증명서 발급·인사정보 변경: 인사팀 단독
 * 신청하면 결재함의 "내가 올린 문서"로 이동하고, 최종 승인되면 데이터에 반영된다 (approvals.js).
 * ============================================================ */
Pages.request = (function () {
  'use strict';
  const LEAVE_KINDS = ['연차', '반차(오전)', '반차(오후)', '병가', '경조휴가'];
  const FIX_KINDS = ['출근 누락', '퇴근 누락', '출근 시간 수정', '퇴근 시간 수정'];
  const CERT_KINDS = ['재직증명서', '경력증명서'];
  const CERT_PURPOSES = ['금융기관 제출', '관공서 제출', '개인 보관', '기타'];
  const INFO_ITEMS = ['연락처', '주소', '비상연락처'];
  const MAX_REMOTE = 3; // 주 재택 가능 횟수
  // key → 신청서 종류(문서 type) / 화면 표시
  const TYPES = [
    { key: 'leave', doc: '휴가', icon: '🏖', label: '휴가 신청', sub: '연차·반차·병가·경조' },
    { key: 'ot', doc: '연장근무', icon: '⏱', label: '연장근무 신청', sub: '사전 신청 후 결재' },
    { key: 'fix', doc: '근태정정', icon: '🛠', label: '근태 정정', sub: '출퇴근 누락·오기록' },
    { key: 'remote', doc: '재택근무', icon: '🏡', label: '재택근무 신청', sub: `주 ${MAX_REMOTE}회까지` },
    { key: 'cert', doc: '증명서', icon: '📄', label: '증명서 발급', sub: '재직·경력증명서' },
    { key: 'info', doc: '정보변경', icon: '🪪', label: '인사정보 변경', sub: '연락처·주소 수정' },
  ];
  const st = { type: 'leave', values: {}, errors: {} };

  const addDays = (s, n) => HR.fromDays(HR.toDays(s) + n);
  const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && HR.fromDays(HR.toDays(s)) === s;
  const dow = (s) => (HR.toDays(s) + 3) % 7; // 월=0 … 일=6
  const weekdaysBetween = (a, b) => { let n = 0; for (let d = HR.toDays(a); d <= HR.toDays(b); d++) if ((d + 3) % 7 < 5) n++; return n; };
  const mine = () => HR.docs.filter((d) => d.empId === U.actor().id);
  const open = (type) => mine().filter((d) => d.type === type && d.status !== '반려');
  const tooLong = (v, err) => { if (v.reason && v.reason.length > 100) err.reason = '사유는 100자 이내로 적어 주세요.'; };

  /* ----- 검증 (각 함수는 { err, data } 를 돌려준다) ----- */
  function validateLeave(e, v) {
    const err = {}, half = v.kind.startsWith('반차');
    if (!LEAVE_KINDS.includes(v.kind)) err.kind = '휴가 종류를 선택하세요.';
    if (half) v.to = v.from;
    if (!v.from) err.from = '시작일을 입력하세요.';
    else if (!isDate(v.from)) err.from = '올바른 날짜가 아닙니다.';
    else if (v.from < addDays(HR.BASE_DATE, v.kind === '병가' ? -7 : 0)) err.from = v.kind === '병가' ? '병가는 7일 전까지만 소급해서 신청할 수 있습니다.' : '오늘 이후 날짜만 신청할 수 있습니다.';
    else if (v.from > addDays(HR.BASE_DATE, 180)) err.from = '180일 이내 날짜만 신청할 수 있습니다.';
    if (!v.to) err.to = '종료일을 입력하세요.';
    else if (!isDate(v.to)) err.to = '올바른 날짜가 아닙니다.';
    else if (!err.from && v.to < v.from) err.to = '종료일은 시작일보다 빠를 수 없습니다.';
    let days = 0;
    if (!err.from && !err.to) {
      days = half ? (dow(v.from) < 5 ? 0.5 : 0) : weekdaysBetween(v.from, v.to);
      if (days === 0) err.from = '평일이 포함되어 있지 않습니다.';
    }
    if (!err.from && !err.to) {
      const clash = open('휴가').find((d) => d.data.from <= v.to && d.data.to >= v.from);
      if (clash) err.from = `이미 신청한 휴가(${clash.id}, ${clash.data.from}~${clash.data.to})와 기간이 겹칩니다.`;
    }
    if (!err.from && !err.to && (v.kind === '연차' || half)) {
      const lv = HR.leaveBalance(e), avail = lv.left - lv.pending;
      if (days > avail) err.to = `잔여 연차가 부족합니다. (신청 ${days}일 > 사용 가능 ${avail}일${lv.pending ? ', 결재 중 ' + lv.pending + '일 제외' : ''})`;
    }
    if ((v.kind === '병가' || v.kind === '경조휴가') && !v.reason) err.reason = '이 휴가는 사유를 적어야 합니다.';
    tooLong(v, err);
    return { err, data: { kind: v.kind, from: v.from, to: v.to, days, reason: v.reason || '' } };
  }

  function validateOt(e, v) {
    const err = {};
    if (!v.date) err.date = '일자를 입력하세요.';
    else if (!isDate(v.date)) err.date = '올바른 날짜가 아닙니다.';
    else if (v.date < addDays(HR.BASE_DATE, -7) || v.date > addDays(HR.BASE_DATE, 14)) err.date = '7일 전부터 14일 이내 날짜만 신청할 수 있습니다.';
    if (!v.start) err.start = '시작 시간을 입력하세요.';
    if (!v.end) err.end = '종료 시간을 입력하세요.';
    let h = 0;
    if (!err.start && !err.end) {
      h = HR.hoursBetween(v.start, v.end);
      if (h <= 0) err.end = '종료 시간은 시작 시간보다 늦어야 합니다.';
      else if (h > 4) err.end = '하루 연장근무는 4시간까지 신청할 수 있습니다.';
    }
    if (!err.date && open('연장근무').some((d) => d.data.date === v.date)) err.date = '같은 날짜에 이미 신청한 내역이 있습니다.';
    if (!err.date && !err.start && !err.end) {
      const w = HR.weekIdx(v.date), base = w === 0 ? HR.weekStats(e.id).hours : e.weeklyHours;
      const others = open('연장근무').filter((d) => HR.weekIdx(d.data.date) === w).reduce((s, d) => s + d.data.hours, 0);
      if (base + others + h > 52) err.end = `신청하면 그 주 근로시간이 ${base + others + h}시간이 되어 주 52시간을 넘습니다.`;
    }
    tooLong(v, err);
    return { err, data: { date: v.date, start: v.start, end: v.end, hours: h, reason: v.reason || '' } };
  }

  function validateFix(e, v) {
    const err = {};
    if (!FIX_KINDS.includes(v.kind)) err.kind = '정정 내용을 선택하세요.';
    if (!v.date) err.date = '정정할 일자를 입력하세요.';
    else if (!isDate(v.date)) err.date = '올바른 날짜가 아닙니다.';
    else if (v.date > HR.BASE_DATE || v.date < addDays(HR.BASE_DATE, -14)) err.date = '오늘부터 14일 전까지의 날짜만 정정할 수 있습니다.';
    else if (dow(v.date) >= 5) err.date = '근무일(평일)만 정정할 수 있습니다.';
    if (!v.time) err.time = '정정할 시각을 입력하세요.';
    if (!err.date && !err.kind && open('근태정정').some((d) => d.data.date === v.date && d.data.kind === v.kind)) err.date = '같은 날짜·내용으로 이미 신청한 정정이 있습니다.';
    if (!v.reason) err.reason = '정정 사유를 적어야 합니다. (예: 외근 후 퇴근 기록 누락)';
    tooLong(v, err);
    return { err, data: { kind: v.kind, date: v.date, time: v.time, reason: v.reason || '' } };
  }

  function validateRemote(e, v) {
    const err = {};
    if (!v.date) err.date = '재택근무 일자를 입력하세요.';
    else if (!isDate(v.date)) err.date = '올바른 날짜가 아닙니다.';
    else if (v.date < HR.BASE_DATE || v.date > addDays(HR.BASE_DATE, 14)) err.date = '오늘부터 14일 이내 날짜만 신청할 수 있습니다.';
    else if (dow(v.date) >= 5) err.date = '근무일(평일)만 신청할 수 있습니다.';
    if (!err.date) {
      if (open('재택근무').some((d) => d.data.date === v.date)) err.date = '같은 날짜에 이미 신청한 내역이 있습니다.';
      else if (open('휴가').some((d) => d.data.from <= v.date && d.data.to >= v.date)) err.date = '그 날은 휴가가 신청되어 있습니다.';
      else {
        const w = HR.weekIdx(v.date), plan = HR.schedule[e.id] || [];
        const already = w === 0 ? plan.filter((c) => c === 'R9').length + open('재택근무').filter((d) => d.status === '진행' && HR.weekIdx(d.data.date) === 0).length : open('재택근무').filter((d) => HR.weekIdx(d.data.date) === w).length;
        if (already >= MAX_REMOTE) err.date = `그 주는 이미 재택 ${already}회로 주 ${MAX_REMOTE}회 한도입니다.`;
      }
    }
    tooLong(v, err);
    return { err, data: { date: v.date, reason: v.reason || '' } };
  }

  function validateCert(e, v) {
    const err = {};
    if (!CERT_KINDS.includes(v.kind)) err.kind = '증명서 종류를 선택하세요.';
    const n = Number(v.copies);
    if (!Number.isInteger(n) || n < 1 || n > 5) err.copies = '부수는 1~5 사이의 정수로 입력하세요.';
    if (!CERT_PURPOSES.includes(v.purpose)) err.purpose = '제출처를 선택하세요.';
    if (!err.kind && open('증명서').some((d) => d.status === '진행' && d.data.kind === v.kind)) err.kind = '같은 증명서가 이미 결재 중입니다.';
    tooLong(v, err);
    return { err, data: { kind: v.kind, copies: n, purpose: v.purpose, reason: v.reason || '' } };
  }

  function validateInfo(e, v) {
    const err = {};
    if (!INFO_ITEMS.includes(v.item)) err.item = '변경할 항목을 선택하세요.';
    if (!v.value) err.value = '변경할 내용을 입력하세요.';
    else if (v.item !== '주소' && !/^010-\d{4}-\d{4}$/.test(v.value)) err.value = '010-0000-0000 형식으로 입력하세요.';
    else if (v.item === '주소' && (v.value.length < 5 || v.value.length > 80)) err.value = '주소는 5~80자로 입력하세요.';
    else if (v.item === '연락처' && v.value === e.phone) err.value = '현재 등록된 연락처와 같습니다.';
    if (!err.item && open('정보변경').some((d) => d.status === '진행' && d.data.item === v.item)) err.item = `${v.item} 변경이 이미 결재 중입니다.`;
    tooLong(v, err);
    return { err, data: { item: v.item, value: v.value, reason: v.reason || '' } };
  }
  const VALIDATE = { leave: validateLeave, ot: validateOt, fix: validateFix, remote: validateRemote, cert: validateCert, info: validateInfo };

  /* ----- 화면 ----- */
  function field(name, label, input, help) {
    const er = st.errors[name];
    return `<div class="field"><label for="rq-${name}">${label}</label>${input}${er ? `<span class="err" id="rqe-${name}">${U.esc(er)}</span>` : help ? `<span class="help">${help}</span>` : ''}</div>`;
  }
  const attr = (name) => (st.errors[name] ? ` aria-invalid="true" aria-describedby="rqe-${name}"` : '');
  const sel = (name, list, val) => `<select id="rq-${name}" name="${name}"${attr(name)}>${U.options(list.map((k) => ({ value: k, label: k })), val)}</select>`;
  const inp = (name, type, val, extra) => `<input id="rq-${name}" name="${name}" type="${type}" value="${U.esc(val)}"${attr(name)} ${extra || ''} />`;

  function formHtml(e, v) {
    const reason = (required) => field('reason', '사유 ' + (required ? '<small>(필수)</small>' : '<small>(선택)</small>'), `<textarea id="rq-reason" name="reason" rows="2" maxlength="100"${attr('reason')}>${U.esc(v.reason)}</textarea>`);
    switch (st.type) {
      case 'leave': {
        const half = v.kind.startsWith('반차');
        const preview = !st.errors.from && !st.errors.to && isDate(v.from) && isDate(v.to) && v.to >= v.from ? (half ? (dow(v.from) < 5 ? 0.5 : 0) : weekdaysBetween(v.from, v.to)) : null;
        return `<div class="form-grid">${field('kind', '휴가 종류', sel('kind', LEAVE_KINDS, v.kind))}<span></span>
          ${field('from', half ? '일자' : '시작일', inp('from', 'date', v.from))}
          ${half ? '<span></span>' : field('to', '종료일', inp('to', 'date', v.to), preview ? `평일 ${preview}일로 계산됩니다.` : '')}</div>${reason(v.kind === '병가' || v.kind === '경조휴가')}`;
      }
      case 'ot':
        return `<div class="form-grid">${field('date', '일자', inp('date', 'date', v.date))}<span></span>${field('start', '시작', inp('start', 'time', v.start))}${field('end', '종료', inp('end', 'time', v.end), '하루 4시간, 주 52시간까지')}</div>${reason(false)}`;
      case 'fix':
        return `<div class="form-grid">${field('date', '정정할 일자', inp('date', 'date', v.date), '오늘부터 14일 전까지')}${field('kind', '정정 내용', sel('kind', FIX_KINDS, v.kind))}${field('time', '정정할 시각', inp('time', 'time', v.time))}</div>${reason(true)}`;
      case 'remote':
        return `<div class="form-grid">${field('date', '재택근무 일자', inp('date', 'date', v.date), `오늘부터 14일 이내, 주 ${MAX_REMOTE}회까지`)}</div>${reason(false)}`;
      case 'cert':
        return `<div class="form-grid">${field('kind', '증명서 종류', sel('kind', CERT_KINDS, v.kind))}${field('copies', '부수', inp('copies', 'number', v.copies, 'min="1" max="5" step="1" inputmode="numeric"'), '1~5부')}${field('purpose', '제출처', sel('purpose', CERT_PURPOSES, v.purpose))}</div>${reason(false)}`;
      default: // info
        return `<div class="form-grid">${field('item', '변경 항목', sel('item', INFO_ITEMS, v.item))}${field('value', '변경 후 내용', inp('value', v.item === '주소' ? 'text' : 'tel', v.value, v.item === '주소' ? 'maxlength="80"' : 'placeholder="010-0000-0000"'))}</div>${reason(false)}
          <p class="hint" style="margin:0 0 6px">최종 승인되면 내 인사정보에 반영됩니다. (연락처는 데모에서 즉시 반영)</p>`;
    }
  }

  function defaults() {
    return {
      leave: { kind: '연차', from: addDays(HR.BASE_DATE, 1), to: addDays(HR.BASE_DATE, 1), reason: '' },
      ot: { date: HR.BASE_DATE, start: '19:00', end: '21:00', reason: '' },
      fix: { date: addDays(HR.BASE_DATE, -1), kind: FIX_KINDS[0], time: '09:00', reason: '' },
      remote: { date: addDays(HR.BASE_DATE, 3), reason: '' },
      cert: { kind: CERT_KINDS[0], copies: '1', purpose: CERT_PURPOSES[0], reason: '' },
      info: { item: INFO_ITEMS[0], value: '', reason: '' },
    }[st.type];
  }

  function draw(root, focusName) {
    const e = U.actor(), lv = HR.leaveBalance(e), meta = TYPES.find((t) => t.key === st.type), line = HR.approvalLine(e, meta.doc);
    const v = Object.assign(defaults(), st.values), errN = Object.keys(st.errors).length;
    const recent = mine().slice().sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : b.id.localeCompare(a.id))).slice(0, 4);
    root.innerHTML = `
      <div class="grid g-req">
        <section class="card">
          <div class="type-pick" role="radiogroup" aria-label="신청서 종류">${TYPES.map((t) => `<button type="button" role="radio" aria-checked="${t.key === st.type}" data-type="${t.key}"><b>${t.icon} ${t.label}</b><span>${t.sub}</span></button>`).join('')}</div>
          <form id="rqForm" novalidate>
            ${errN ? `<p class="banner error" role="alert">입력 내용 ${errN}건을 확인하세요.</p>` : ''}
            ${formHtml(e, v)}
            <div class="dlg-actions"><button class="btn primary" type="submit">결재 올리기</button></div>
          </form>
        </section>
        <aside class="grid" style="align-content:start;margin:0">
          <section class="card"><h2>결재선</h2><p class="hint">${meta.label}은(는) ${line.length === 1 ? line[0].role + ' 단독 결재입니다.' : '아래 순서로 결재가 진행됩니다.'}</p>
            <ol class="flow vert"><li class="fs done"><span class="ic" aria-hidden="true">✓</span><span><b>기안</b><small>${U.esc(U.nm(e))} (나)</small></span></li>
              ${line.map((s) => `<li class="fs"><span class="ic" aria-hidden="true">○</span><span><b>${s.role}</b><small>${U.esc(U.nm(HR.emp(s.empId)))}</small></span></li>`).join('')}</ol></section>
          <section class="card"><h2>내 연차</h2>
            <div class="stats4 three"><div><b>${lv.granted}</b><span>발생</span></div><div><b>${lv.used}</b><span>사용</span></div><div><b>${lv.left - lv.pending}</b><span>사용 가능</span></div></div>
            ${lv.pending ? `<p class="hint" style="margin:8px 0 0">결재 중인 휴가 ${lv.pending}일은 사용 가능 일수에서 뺐습니다.</p>` : ''}</section>
          <section class="card"><h2>최근 신청</h2>
            <ul class="mini-list">${recent.map((d) => `<li><span><a href="#/approvals?doc=${d.id}">${d.type}</a> ${U.esc(U.docBrief(d))}</span><span class="chip ${d.status === '승인' ? 'ok' : d.status === '반려' ? 'error' : 'warn'}">${d.status === '진행' ? '결재 중' : d.status}</span></li>`).join('') || '<li class="hint" style="margin:0">신청 내역이 없습니다.</li>'}</ul></section>
        </aside>
      </div>`;

    const form2 = U.$('#rqForm', root);
    const read = () => { const o = {}; new FormData(form2).forEach((val, k) => (o[k] = String(val).trim())); return o; };
    U.$$('[data-type]', root).forEach((b) => b.addEventListener('click', () => { st.type = b.dataset.type; st.values = {}; st.errors = {}; draw(root); U.$(`[data-type="${st.type}"]`, root).focus(); }));
    // 종류를 바꾸면 입력칸 구성이 달라지는 항목(휴가 종류, 정보 변경 항목)은 값을 유지한 채 다시 그린다
    ['kind', 'item'].forEach((n) => { const s = U.$(`#rq-${n}`, root); if (s && (st.type === 'leave' || st.type === 'info')) s.addEventListener('change', () => { st.values = read(); st.errors = {}; draw(root, n); }); });
    form2.addEventListener('submit', (ev) => {
      ev.preventDefault();
      const vals = read(), r = VALIDATE[st.type](e, vals);
      st.values = vals; st.errors = r.err;
      if (Object.keys(r.err).length) { draw(root); const first = U.$('[aria-invalid="true"]', root); if (first) first.focus(); return; }
      const doc = HR.addDoc(meta.doc, e, r.data);
      st.values = {}; st.errors = {};
      App.refreshChrome();
      U.toast(`${doc.type} 신청서(${doc.id})를 올렸습니다. ${doc.line[0].role} 결재를 기다립니다.`, 'ok');
      location.hash = '#/approvals?doc=' + doc.id;
    });
    if (focusName) { const el = U.$(`#rq-${focusName}`, root); if (el) el.focus(); }
  }

  return {
    mount(root, params) {
      const t = params && params.get('type');
      if (TYPES.some((x) => x.key === t)) { st.type = t; st.values = {}; st.errors = {}; }
      draw(root);
    },
  };
})();
