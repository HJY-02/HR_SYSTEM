/* ============================================================
 * home.js - 직원 홈 / 매장 홈 (역할에 따라 다른 화면을 그린다)
 *
 * 직원 홈: 출퇴근 · 주간 근무계획 · 월별 근무현황 · 근태/연차 · 게시판 · 연장근무 신청을 "한 화면"에 모은다.
 *          (정보를 여러 화면에 나눠 두면 이동이 늘어 오히려 불편하다는 관점)
 * 매장 홈(점장): 오늘 근무자 · 이번 주 점검 결과 · 승인 대기 · 평가 대기
 * ============================================================ */
Pages.home = (function () {
  'use strict';
  const SHIFT_T = { O: [10, 19], M: [12, 21], C: [14, 22.5], H: [17, 22] }; // 근무 시작·종료(시)
  const AX0 = 9, AX1 = 23; // 타임라인 가로축 범위
  const todayIdx = () => HR.toDays(HR.BASE_DATE) - HR.toDays(HR.WEEK_START);
  const dateOf = (d) => HR.fromDays(HR.toDays(HR.WEEK_START) + d);
  const addDays = (s, n) => HR.fromDays(HR.toDays(s) + n);
  const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && HR.fromDays(HR.toDays(s)) === s;
  const mins = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
  const plusMin = (t, d) => { const m = mins(t) + d; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
  const weekIdx = (date) => Math.floor((HR.toDays(date) - HR.toDays(HR.WEEK_START)) / 7);
  const startOf = (code) => (HR.SHIFTS[code].time ? HR.SHIFTS[code].time.slice(0, 5) : '');
  const endOf = (code) => (HR.SHIFTS[code].time ? HR.SHIFTS[code].time.slice(6) : '');
  // 데모에서는 실제 시계 대신 근무 계획 기준 시각으로 기록한다 (출근: 시작 18분 전, 퇴근: 종료 5분 후)
  const demoIn = (code) => plusMin(startOf(code) || '09:00', -18);
  const demoOut = (code) => plusMin(endOf(code) || '18:00', 5);

  /* ====================== 직원 홈 ====================== */
  const ot = { values: {}, errors: {} };

  // 연장근무 신청 검증 (승인함에서도 같은 계산을 쓴다: Pages.approvals 참고)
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
    if (!err.date && HR.otRequests.some((q) => q.empId === e.id && q.date === v.date && q.status !== '반려')) err.date = '같은 날짜에 이미 신청한 내역이 있습니다.';
    if (!err.date && !err.end && !err.start) {
      const w = weekIdx(v.date);
      const base = w === 0 ? HR.weekStats(e.id).hours : e.weeklyHours;
      const others = HR.otRequests.filter((q) => q.empId === e.id && q.status !== '반려' && weekIdx(q.date) === w).reduce((s, q) => s + q.hours, 0);
      if (base + others + h > 52) err.end = `신청하면 그 주 근로시간이 ${base + others + h}시간이 되어 주 52시간을 넘습니다.`;
    }
    return { err, hours: h };
  }

  function drawStamp(root) {
    const e = U.me(), plan = HR.schedule[e.id] || [], code = plan[todayIdx()] || 'OFF';
    const a = HR.attendance[e.id] && HR.attendance[e.id].date === HR.BASE_DATE ? HR.attendance[e.id] : null;
    const start = startOf(code), end = endOf(code);
    const late = a && start && mins(a.in) > mins(start) ? mins(a.in) - mins(start) : 0;
    let bar = '';
    if (a && a.out) {
      const worked = Math.max(0, mins(a.out) - mins(a.in));
      const plannedMin = HR.SHIFTS[code].hours * 60;
      const pct = plannedMin ? Math.min(100, Math.round((worked / plannedMin) * 100)) : 0;
      bar = `<div class="progress" role="progressbar" aria-label="오늘 근무 진행" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><span style="width:${pct}%"></span></div><p class="hint" style="margin:6px 0 0">${Math.floor(worked / 60)}시간 ${worked % 60}분 근무 (계획 ${HR.SHIFTS[code].hours}시간 대비 ${pct}%)</p>`;
    }
    U.$('#stampCard', root).innerHTML = `
      <p class="hint" style="margin:0">${U.md(HR.BASE_DATE)}(${U.DOW[todayIdx()]}) · 오늘</p>
      <div class="me"><span class="avatar" aria-hidden="true">${U.esc(e.name[0])}</span>
        <div><span class="chip ${code === 'OFF' ? '' : 'info'}">${code === 'OFF' ? '휴무일' : '근무일 · ' + HR.SHIFTS[code].label}</span>
          <div><b>${U.esc(e.name)}</b> <small>(${e.id})</small></div><div class="hint" style="margin:0">${U.esc(HR.orgName(e.orgId))} · ${e.position}${start ? ` · ${start}-${end}` : ''}</div></div></div>
      <dl class="times"><div><dt>출근시간</dt><dd>${a ? a.in : '--:--'} <small>/ ${start || '--:--'}</small>${late ? ` <span class="chip warn">지각 ${late}분</span>` : ''}</dd></div>
        <div><dt>퇴근시간</dt><dd>${a && a.out ? a.out : '--:--'} <small>/ ${end || '--:--'}</small></dd></div></dl>
      ${bar}
      <div class="stamp-btns">
        <button class="stamp in" data-stamp="in" ${code === 'OFF' || a ? 'disabled' : ''}>출근<b>${a ? a.in : demoIn(code)}</b></button>
        <button class="stamp out" data-stamp="out" ${!a || a.out ? 'disabled' : ''}>퇴근<b>${a && a.out ? a.out : demoOut(code)}</b></button>
      </div>
      <p class="hint" style="margin:10px 0 0">${code === 'OFF' ? '오늘은 휴무일이라 출근을 기록할 수 없습니다.' : '데모에서는 근무 계획에 맞춘 시각이 기록됩니다.'}</p>`;
  }

  function planHtml(e) {
    const plan = HR.schedule[e.id] || [];
    const span = AX1 - AX0;
    const ticks = [9, 11, 13, 15, 17, 19, 21].map((h) => `<span style="left:${((h - AX0) / span) * 100}%">${h}시</span>`).join('');
    const rows = [0, 1, 2, 3, 4, 5, 6].map((d) => {
      const c = plan[d] || 'OFF', t = SHIFT_T[c];
      const bar = t ? `<span class="wp-bar ${c}" style="left:${((t[0] - AX0) / span) * 100}%;width:${((t[1] - t[0]) / span) * 100}%">${HR.SHIFTS[c].label} ${HR.SHIFTS[c].time}</span>` : '<span class="wp-off">휴무</span>';
      return `<div class="wp-row${d === todayIdx() ? ' today' : ''}" role="listitem" aria-label="${U.md(dateOf(d))} ${U.DOW[d]}요일 ${HR.SHIFTS[c].label} ${HR.SHIFTS[c].time}"><span class="wp-day${d >= 5 ? ' weekend' : ''}">${U.md(dateOf(d))}(${U.DOW[d]})</span><div class="wp-track">${bar}</div></div>`;
    }).join('');
    return `<div class="wp"><div class="wp-axis" aria-hidden="true"><span class="wp-day"></span><div class="wp-track">${ticks}</div></div><div role="list">${rows}</div></div>`;
  }

  function monthHtml(e) {
    const m = HR.monthWork(e), pos = (v) => Math.min(100, (v / m.limit) * 100);
    const row = (label, v, color) => `<div class="mrow"><div class="mlabel"><span>${label}</span><b>${v}h <small>/ 법정 상한 ${m.limit}h</small></b></div>
      <div class="mbar" role="img" aria-label="${label} ${v}시간, 소정근로 ${m.standard}시간, 법정 상한 ${m.limit}시간"><span style="width:${pos(v)}%;background:${color}"></span><i style="left:${pos(m.standard)}%" title="소정근로 ${m.standard}h"></i></div></div>`;
    return row('근무계획(월 전체)', m.planned, 'var(--s-ot)') + row('근무이력(오늘까지)', m.worked, 'var(--s-base)') + `<p class="hint" style="margin:6px 0 0">검은 선: 소정근로 ${m.standard}시간 · 데모용 추정값입니다.</p>`;
  }

  function drawOt(root) {
    const e = U.me();
    const v = Object.assign({ date: HR.BASE_DATE, start: '19:00', end: '21:00' }, ot.values);
    const field = (name, label, type) => `<div class="field"><label for="ot-${name}">${label}</label>
      <input id="ot-${name}" name="${name}" type="${type}" value="${U.esc(v[name])}"${ot.errors[name] ? ` aria-invalid="true" aria-describedby="ote-${name}"` : ''} />
      ${ot.errors[name] ? `<span class="err" id="ote-${name}">${U.esc(ot.errors[name])}</span>` : ''}</div>`;
    const mine = HR.otRequests.filter((q) => q.empId === e.id).sort((a, b) => b.id - a.id).slice(0, 4);
    U.$('#otCard', root).innerHTML = `
      <h2>연장근무 신청</h2><p class="hint">일자와 시간만 입력하면 됩니다. 신청하면 점장에게 전달됩니다.</p>
      <form id="otForm" novalidate>
        ${Object.keys(ot.errors).length ? `<p class="chip error" role="alert" style="margin-bottom:8px;padding:5px 10px">입력 내용 ${Object.keys(ot.errors).length}건을 확인하세요.</p>` : ''}
        <div class="form-grid">${field('date', '일자', 'date')}<span></span>${field('start', '시작', 'time')}${field('end', '종료', 'time')}</div>
        <button class="btn primary" type="submit" style="margin-top:12px">신청</button></form>
      <h3 class="sub-h">내 신청 내역</h3>
      <ul class="mini-list">${mine.map((q) => `<li><span>${U.md(q.date)} ${q.start}–${q.end} (${q.hours}h)</span><span class="chip ${q.status === '승인' ? 'ok' : q.status === '반려' ? 'error' : 'warn'}">${q.status}</span></li>`).join('') || '<li class="hint" style="margin:0">신청 내역이 없습니다.</li>'}</ul>`;
  }

  function staffHome(root) {
    const e = U.me(), st = HR.weekStats(e.id), lv = HR.leaveBalance(e), at = HR.attendanceSummary(e);
    const alerts = [];
    if (st.hours > 52) alerts.push(`이번 주 근무계획이 ${st.hours}시간으로 주 52시간을 초과합니다. 점장에게 조정을 요청하세요.`);
    if (st.maxStreak >= 7) alerts.push('이번 주 7일 연속 근무로 계획되어 있습니다. 주 1회 휴일이 보장되어야 합니다.');
    root.innerHTML = `
      ${alerts.map((a) => `<p class="banner error" role="alert">⚠ ${a}</p>`).join('')}
      <div class="grid g-home">
        <section class="card" id="stampCard" aria-label="오늘 출퇴근"></section>
        <section class="card"><h2>주간 근무계획</h2><p class="hint">${HR.WEEK_START} ~ ${dateOf(6)} · 이번 주 합계 <b class="${st.hours > 52 ? 'up' : ''}">${st.hours}시간</b></p>${planHtml(e)}</section>
      </div>
      <div class="grid g-3">
        <section class="card"><h2>게시판</h2><p class="hint">공지와 사내 규정</p>
          <ul class="board">${HR.notices.map((n) => `<li><span class="chip">${n.tag}</span><span class="t">${U.esc(n.title)}</span><span class="p">${n.period}</span></li>`).join('')}</ul></section>
        <section class="card"><h2>월별 근무현황</h2><p class="hint">${HR.BASE_DATE.slice(0, 4)}년 ${U.monthLabel(HR.BASE_DATE.slice(0, 7))}</p>${monthHtml(e)}
          <h3 class="sub-h">근태 요약</h3>
          <div class="stats4"><div><b>${at.late}</b><span>지각(일)</span></div><div><b>${at.early}</b><span>조퇴(일)</span></div><div><b>${at.out}</b><span>외출(일)</span></div><div><b>${at.absent}</b><span>결근(일)</span></div></div>
          <h3 class="sub-h">연차</h3>
          <div class="stats4 three"><div><b>${lv.granted}</b><span>발생</span></div><div><b>${lv.used}</b><span>사용</span></div><div><b>${lv.left}</b><span>잔여(일)</span></div></div></section>
        <section class="card" id="otCard"></section>
      </div>`;
    drawStamp(root);
    drawOt(root);
    U.$('#stampCard', root).addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-stamp]');
      if (!b || b.disabled) return;
      const code = (HR.schedule[e.id] || [])[todayIdx()] || 'OFF';
      if (b.dataset.stamp === 'in') HR.attendance[e.id] = { date: HR.BASE_DATE, in: demoIn(code), out: null };
      else HR.attendance[e.id].out = demoOut(code);
      drawStamp(root);
      const card = U.$('#stampCard', root); // 누른 버튼은 비활성이 되므로 카드로 포커스를 옮겨 키보드 사용자가 길을 잃지 않게 한다
      card.setAttribute('tabindex', '-1');
      card.focus();
      U.toast(b.dataset.stamp === 'in' ? '출근을 기록했습니다.' : '퇴근을 기록했습니다.', 'ok');
    });
    U.$('#otCard', root).addEventListener('submit', (ev) => {
      ev.preventDefault();
      const v = {};
      new FormData(ev.target).forEach((val, k) => (v[k] = String(val).trim()));
      const { err, hours } = validateOt(e, v);
      ot.values = v; ot.errors = err;
      if (Object.keys(err).length) { drawOt(root); const first = U.$('[aria-invalid="true"]', root); if (first) first.focus(); return; }
      HR.otRequests.push({ id: HR.otRequests.reduce((m, q) => Math.max(m, q.id), 0) + 1, empId: e.id, date: v.date, start: v.start, end: v.end, hours, status: '대기', createdAt: HR.BASE_DATE });
      ot.values = {}; ot.errors = {};
      drawOt(root);
      U.toast('연장근무를 신청했습니다. 점장 승인을 기다립니다.', 'ok');
    });
  }

  /* ====================== 매장 홈 (점장) ====================== */
  function leadHome(root) {
    const me = U.me(), org = me.orgId, ti = todayIdx();
    const crew = HR.employees.filter((e) => e.orgId === org && HR.schedule[e.id]);
    const issues = Checks.run().filter((c) => c.link.endsWith('store=' + org));
    const errors = issues.filter((i) => i.sev === 'error').length;
    const pend = HR.otRequests.filter((q) => q.status === '대기' && HR.emp(q.empId).orgId === org);
    const evs = HR.evals.filter((v) => { const e = HR.emp(v.empId); return e.orgId === org && e.id !== me.id; });
    const waitMgr = evs.filter((v) => v.self !== null && v.mgr === null).length, waitSelf = evs.filter((v) => v.self === null).length;
    const todayWork = crew.filter((e) => HR.schedule[e.id][ti] !== 'OFF');
    root.innerHTML = `
      <div class="grid g-kpi">
        <div class="card kpi"><div class="label">오늘 근무 인원</div><div class="value">${todayWork.length}<small>/ ${crew.length}명</small></div><div class="note">${U.md(HR.BASE_DATE)}(${U.DOW[ti]}) 기준</div></div>
        <a class="card kpi ${errors ? 'alert' : ''}" href="#/schedule?store=${org}" style="text-decoration:none;color:inherit"><div class="label">이번 주 근무표 점검</div><div class="value">${errors}<small>오류 · 경고 ${issues.length - errors}</small></div><div class="note">눌러서 근무표 열기</div></a>
        <a class="card kpi ${pend.length ? 'alert' : ''}" href="#/approvals" style="text-decoration:none;color:inherit"><div class="label">승인 대기</div><div class="value">${pend.length}<small>건</small></div><div class="note">연장근무 신청</div></a>
        <a class="card kpi" href="#/review" style="text-decoration:none;color:inherit"><div class="label">팀장평가 대기</div><div class="value">${waitMgr}<small>명</small></div><div class="note">자기평가 미제출 ${waitSelf}명</div></a>
      </div>
      <div class="grid g-2e">
        <section class="card"><h2>오늘 근무자</h2><p class="hint">${U.esc(HR.orgName(org))} · 근무 시간대별</p>
          <ul class="mini-list">${['O', 'M', 'C', 'H'].map((c) => { const names = todayWork.filter((e) => HR.schedule[e.id][ti] === c).map((e) => U.esc(U.nm(e))); return `<li><span><span class="shift ${c}" style="display:inline-block;text-align:center;padding:2px 0">${HR.SHIFTS[c].label}</span> <small class="hint">${HR.SHIFTS[c].time}</small></span><span>${names.join(', ') || '<span class="hint" style="margin:0">없음</span>'}</span></li>`; }).join('')}</ul></section>
        <section class="card"><h2>이번 주 점검 결과</h2><p class="hint">근로시간·인원 기준 위반을 모았습니다.</p>
          <ul class="issues">${issues.slice(0, 4).map((i) => `<li class="issue ${i.sev}"><span class="t"><span class="chip ${i.sev}">${i.sev === 'error' ? '오류' : '경고'}</span> ${U.esc(i.title)}</span><span class="d">${U.esc(i.detail)}</span><a href="${i.link}">근무표 열기</a></li>`).join('') || '<li class="empty">점검 항목이 없습니다.</li>'}</ul></section>
      </div>
      <section class="card"><h2>승인 대기 중인 신청</h2><p class="hint">상세 처리는 승인함에서 합니다.</p>
        <ul class="mini-list">${pend.map((q) => `<li><span>${U.esc(U.nm(HR.emp(q.empId)))} · 연장근무 ${U.md(q.date)} ${q.start}–${q.end} (${q.hours}h)</span><a href="#/approvals">승인함 →</a></li>`).join('') || '<li class="hint" style="margin:0">대기 중인 신청이 없습니다.</li>'}</ul></section>`;
  }

  return { mount(root) { return U.state.role === 'staff' ? staffHome(root) : leadHome(root); } };
})();
