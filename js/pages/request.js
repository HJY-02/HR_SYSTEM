/* ============================================================
 * request.js - 신청서: 휴가 / 연장근무
 * 입력은 최소한으로(종류·일자·사유), 결재선은 직원 소속에 따라 자동으로 정해 미리 보여 준다.
 * 신청하면 결재함의 "내가 올린 문서"로 이동한다.
 * ============================================================ */
Pages.request = (function () {
  'use strict';
  const LEAVE_KINDS = ['연차', '반차(오전)', '반차(오후)', '병가', '경조휴가'];
  const st = { type: 'leave', values: {}, errors: {} };

  const addDays = (s, n) => HR.fromDays(HR.toDays(s) + n);
  const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && HR.fromDays(HR.toDays(s)) === s;
  const dow = (s) => (HR.toDays(s) + 3) % 7; // 월=0 … 일=6
  const weekdaysBetween = (a, b) => { let n = 0; for (let d = HR.toDays(a); d <= HR.toDays(b); d++) if ((d + 3) % 7 < 5) n++; return n; };
  const mine = () => HR.docs.filter((d) => d.empId === U.actor().id);

  /* ----- 검증 ----- */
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
      const clash = mine().find((d) => d.type === '휴가' && d.status !== '반려' && d.data.from <= v.to && d.data.to >= v.from);
      if (clash) err.from = `이미 신청한 휴가(${clash.id}, ${clash.data.from}~${clash.data.to})와 기간이 겹칩니다.`;
    }
    if (!err.from && !err.to && (v.kind === '연차' || half)) {
      const lv = HR.leaveBalance(e), avail = lv.left - lv.pending;
      if (days > avail) err.to = `잔여 연차가 부족합니다. (신청 ${days}일 > 사용 가능 ${avail}일${lv.pending ? ', 결재 중 ' + lv.pending + '일 제외' : ''})`;
    }
    if ((v.kind === '병가' || v.kind === '경조휴가') && !v.reason) err.reason = '이 휴가는 사유를 적어야 합니다.';
    if (v.reason && v.reason.length > 100) err.reason = '사유는 100자 이내로 적어 주세요.';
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
    if (!err.date && mine().some((d) => d.type === '연장근무' && d.data.date === v.date && d.status !== '반려')) err.date = '같은 날짜에 이미 신청한 내역이 있습니다.';
    if (!err.date && !err.start && !err.end) {
      const w = HR.weekIdx(v.date), base = w === 0 ? HR.weekStats(e.id).hours : e.weeklyHours;
      const others = mine().filter((d) => d.type === '연장근무' && d.status !== '반려' && HR.weekIdx(d.data.date) === w).reduce((s, d) => s + d.data.hours, 0);
      if (base + others + h > 52) err.end = `신청하면 그 주 근로시간이 ${base + others + h}시간이 되어 주 52시간을 넘습니다.`;
    }
    if (v.reason && v.reason.length > 100) err.reason = '사유는 100자 이내로 적어 주세요.';
    return { err, data: { date: v.date, start: v.start, end: v.end, hours: h, reason: v.reason || '' } };
  }

  /* ----- 화면 ----- */
  function field(name, label, input, help) {
    const er = st.errors[name];
    return `<div class="field"><label for="rq-${name}">${label}</label>${input}${er ? `<span class="err" id="rqe-${name}">${U.esc(er)}</span>` : help ? `<span class="help">${help}</span>` : ''}</div>`;
  }
  const attr = (name) => (st.errors[name] ? ` aria-invalid="true" aria-describedby="rqe-${name}"` : '');

  function draw(root, focusName) {
    const e = U.actor(), lv = HR.leaveBalance(e), line = HR.approvalLine(e), isLeave = st.type === 'leave';
    const v = isLeave
      ? Object.assign({ kind: '연차', from: addDays(HR.BASE_DATE, 1), to: addDays(HR.BASE_DATE, 1), reason: '' }, st.values)
      : Object.assign({ date: HR.BASE_DATE, start: '19:00', end: '21:00', reason: '' }, st.values);
    const half = isLeave && v.kind.startsWith('반차');
    const errN = Object.keys(st.errors).length;
    const preview = isLeave && !st.errors.from && !st.errors.to && v.from && v.to && isDate(v.from) && isDate(v.to) && v.to >= v.from ? (half ? (dow(v.from) < 5 ? 0.5 : 0) : weekdaysBetween(v.from, v.to)) : null;
    const reasonField = field('reason', '사유' + (isLeave && (v.kind === '병가' || v.kind === '경조휴가') ? ' <small>(필수)</small>' : ' <small>(선택)</small>'),
      `<textarea id="rq-reason" name="reason" rows="2" maxlength="100"${attr('reason')}>${U.esc(v.reason)}</textarea>`);
    const form = isLeave
      ? `<div class="form-grid">
          ${field('kind', '휴가 종류', `<select id="rq-kind" name="kind"${attr('kind')}>${U.options(LEAVE_KINDS.map((k) => ({ value: k, label: k })), v.kind)}</select>`)}<span></span>
          ${field('from', half ? '일자' : '시작일', `<input id="rq-from" name="from" type="date" value="${U.esc(v.from)}"${attr('from')} />`)}
          ${half ? '<span></span>' : field('to', '종료일', `<input id="rq-to" name="to" type="date" value="${U.esc(v.to)}"${attr('to')} />`, preview ? `평일 ${preview}일로 계산됩니다.` : '')}
        </div>${reasonField}`
      : `<div class="form-grid">
          ${field('date', '일자', `<input id="rq-date" name="date" type="date" value="${U.esc(v.date)}"${attr('date')} />`)}<span></span>
          ${field('start', '시작', `<input id="rq-start" name="start" type="time" value="${U.esc(v.start)}"${attr('start')} />`)}
          ${field('end', '종료', `<input id="rq-end" name="end" type="time" value="${U.esc(v.end)}"${attr('end')} />`, '하루 4시간, 주 52시간까지')}
        </div>${reasonField}`;
    const recent = mine().slice().sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : b.id.localeCompare(a.id))).slice(0, 4);

    root.innerHTML = `
      <div class="grid g-req">
        <section class="card">
          <div class="type-pick" role="radiogroup" aria-label="신청서 종류">
            <button type="button" role="radio" aria-checked="${isLeave}" data-type="leave"><b>🏖 휴가 신청</b><span>연차·반차·병가·경조</span></button>
            <button type="button" role="radio" aria-checked="${!isLeave}" data-type="ot"><b>⏱ 연장근무 신청</b><span>사전 신청 후 결재</span></button>
          </div>
          <form id="rqForm" novalidate>
            ${errN ? `<p class="banner error" role="alert">입력 내용 ${errN}건을 확인하세요.</p>` : ''}
            ${form}
            <div class="dlg-actions"><button class="btn primary" type="submit">결재 올리기</button></div>
          </form>
        </section>
        <aside class="grid" style="align-content:start;margin:0">
          <section class="card"><h2>결재선</h2><p class="hint">신청하면 아래 순서로 결재가 진행됩니다.</p>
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
    // 휴가 종류를 바꾸면(반차 ↔ 기간) 입력칸 구성이 달라지므로 값을 유지한 채 다시 그린다
    const kind = U.$('#rq-kind', root);
    if (kind) kind.addEventListener('change', () => { st.values = read(); st.errors = {}; draw(root, 'kind'); });
    form2.addEventListener('submit', (ev) => {
      ev.preventDefault();
      const vals = read();
      const r = isLeave ? validateLeave(e, vals) : validateOt(e, vals);
      st.values = vals; st.errors = r.err;
      if (Object.keys(r.err).length) { draw(root); const first = U.$('[aria-invalid="true"]', root); if (first) first.focus(); return; }
      const doc = HR.addDoc(isLeave ? '휴가' : '연장근무', e, r.data);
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
      if (t === 'leave' || t === 'ot') { st.type = t; st.values = {}; st.errors = {}; }
      draw(root);
    },
  };
})();
