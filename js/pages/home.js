/* ============================================================
 * home.js - 홈 (사원 / 팀장). 인사팀은 대시보드(dashboard.js)를 홈으로 쓴다.
 *
 * 구성(위 → 아래): 핵심 숫자 카드 4개 → 왼쪽 아래 그래프 + 오른쪽 최근 목록 → 게시판·월 현황
 * 카드마다 제목 아래 작은 글씨로 "결론 한 줄"을 먼저 적는다.
 *
 * 사원: 출퇴근 · 이번 주 근로시간 · 잔여 연차 · 결재 현황 / 주간 근무시간 그래프 / 최근 신청
 * 팀장: 팀원 근무 현황 · 결재 대기 · 평가 진행 · 근로시간 주의 / 팀원별 근로시간 / 결재 대기 문서
 * ============================================================ */
Pages.home = (function () {
  'use strict';
  const todayIdx = () => HR.toDays(HR.BASE_DATE) - HR.toDays(HR.WEEK_START);
  const dateOf = (d) => HR.fromDays(HR.toDays(HR.WEEK_START) + d);
  const mins = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
  const plusMin = (t, d) => { const m = mins(t) + d; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
  const startOf = (code) => (HR.SHIFTS[code].time ? HR.SHIFTS[code].time.slice(0, 5) : '');
  const endOf = (code) => (HR.SHIFTS[code].time ? HR.SHIFTS[code].time.slice(6) : '');
  // 데모에서는 실제 시계 대신 근무 계획 기준 시각으로 기록한다 (출근: 시작 18분 전, 퇴근: 종료 5분 후)
  const demoIn = (code) => plusMin(startOf(code) || '09:00', -18);
  const demoOut = (code) => plusMin(endOf(code) || '18:00', 5);
  const statusChip = (s) => `<span class="chip ${s === '승인' ? 'ok' : s === '반려' ? 'error' : 'warn'}">${s === '진행' ? '결재 중' : s}</span>`;
  const title = (h, conclusion) => `<h2>${h}</h2><p class="concl">${conclusion}</p>`;
  const kpiLink = (href, cls, label, value, unit, note) => `<a class="card kpi ${cls || ''}" href="${href}" style="text-decoration:none;color:inherit"><div class="label">${label}</div><div class="value">${value}<small>${unit}</small></div><div class="note">${note}</div></a>`;
  const byDateDesc = (a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : b.id.localeCompare(a.id));
  const docLine = (d, who) => `<li><span><a href="#/approvals?doc=${d.id}">${d.type}</a> ${who ? U.esc(U.nm(HR.emp(d.empId))) + ' · ' : ''}${U.esc(U.docBrief(d))}</span>${statusChip(d.status)}</li>`;

  function monthHtml(e) {
    const m = HR.monthWork(e), pos = (v) => Math.min(100, (v / m.limit) * 100);
    const row = (label, v, color) => `<div class="mrow"><div class="mlabel"><span>${label}</span><b>${v}h <small>/ 법정 상한 ${m.limit}h</small></b></div>
      <div class="mbar" role="img" aria-label="${label} ${v}시간, 소정근로 ${m.standard}시간, 법정 상한 ${m.limit}시간"><span style="width:${pos(v)}%;background:${color}"></span><i style="left:${pos(m.standard)}%" title="소정근로 ${m.standard}h"></i></div></div>`;
    return row('근무계획(월 전체)', m.planned, 'var(--s-ot)') + row('근무이력(오늘까지)', m.worked, 'var(--s-base)') + `<p class="hint" style="margin:6px 0 0">검은 선: 소정근로 ${m.standard}시간 · 데모용 추정값입니다.</p>`;
  }

  /* ====================== 사원 홈 ====================== */
  function stampHtml(e) {
    const code = (HR.schedule[e.id] || [])[todayIdx()] || 'OFF';
    const a = HR.attendance[e.id] && HR.attendance[e.id].date === HR.BASE_DATE ? HR.attendance[e.id] : null;
    const start = startOf(code), end = endOf(code);
    const late = a && start && mins(a.in) > mins(start) ? mins(a.in) - mins(start) : 0;
    return `<div class="label">오늘 근무 · ${U.md(HR.BASE_DATE)}(${U.DOW[todayIdx()]})</div>
      <div class="value" style="font-size:1.25rem">${code === 'OFF' ? '휴무일' : `${HR.SHIFTS[code].label} <small>${start}–${end}</small>`}</div>
      <div class="note">출근 <b>${a ? a.in : '--:--'}</b>${late ? ` <span class="chip warn">지각 ${late}분</span>` : ''} · 퇴근 <b>${a && a.out ? a.out : '--:--'}</b></div>
      <div class="stamp-mini"><button class="btn small primary" data-stamp="in" ${code === 'OFF' || a ? 'disabled' : ''}>출근</button><button class="btn small" data-stamp="out" ${!a || a.out ? 'disabled' : ''}>퇴근</button></div>`;
  }

  function staffHome(root) {
    const e = U.actor(), st = HR.weekStats(e.id), lv = HR.leaveBalance(e), ti = todayIdx();
    const plan = HR.schedule[e.id] || [], mine = HR.docs.filter((d) => d.empId === e.id).sort(byDateDesc);
    const open = mine.filter((d) => d.status === '진행'), remote = plan.filter((c) => c === 'R9').length;
    const hours = plan.map((c) => HR.SHIFTS[c].hours);
    const nxt = open[0] && open[0].line[open[0].step];
    root.innerHTML = `
      <div class="grid g-kpi4">
        <div class="card kpi" id="stampCard">${stampHtml(e)}</div>
        <div class="card kpi ${st.hours > 52 ? 'alert' : ''}"><div class="label">이번 주 근로시간</div><div class="value">${st.hours}<small>시간</small></div>
          <div class="progress" role="progressbar" aria-label="주 52시간 대비" aria-valuenow="${st.hours}" aria-valuemin="0" aria-valuemax="52"><span style="width:${Math.min(100, (st.hours / 52) * 100)}%"></span></div>
          <div class="note" style="margin-top:6px">주 52시간까지 ${Math.max(0, 52 - st.hours)}시간 남음 · 재택 ${remote}일</div></div>
        ${kpiLink('#/request?type=leave', '', '잔여 연차', lv.left - lv.pending, '일', `발생 ${lv.granted} · 사용 ${lv.used}${lv.pending ? ' · 결재 중 ' + lv.pending : ''}`)}
        ${kpiLink('#/approvals', '', '결재 진행 중', open.length, '건', nxt ? `${open[0].type} · ${nxt.role} 결재 대기` : '진행 중인 문서 없음')}
      </div>
      <div class="grid g-main">
        <section class="card">${title('이번 주 근무시간', `${U.md(dateOf(0))}~${U.md(dateOf(6))} 총 ${st.hours}시간 · 오늘은 ${HR.SHIFTS[plan[ti] || 'OFF'].label}${plan[ti] && HR.SHIFTS[plan[ti]].time ? ' ' + HR.SHIFTS[plan[ti]].time : ''}`)}
          ${Charts.bars({ labels: U.DOW.map((d, i) => `${d} ${U.md(dateOf(i))}`.replace(/ /, ' ')), values: hours, hi: ti, max: 10, fmt: (v) => v + 'h', ariaLabel: '요일별 근무시간' })}
          <p class="hint" style="margin:6px 0 0">검정: 오늘 · 기본·조기·늦은 출근 8시간, 재택 8시간(원격), 주말 휴무</p></section>
        <section class="card">${title('최근 신청', open.length ? `결재 중 ${open.length}건 — 문서를 눌러 진행 상태를 확인하세요.` : '진행 중인 결재가 없습니다.')}
          <ul class="mini-list">${mine.slice(0, 6).map((d) => docLine(d)).join('') || '<li class="hint" style="margin:0">신청 내역이 없습니다.</li>'}</ul>
          <p style="margin:12px 0 0"><a class="btn small primary" href="#/request">+ 새 신청서</a> <a class="btn small" href="#/approvals">결재함</a></p></section>
      </div>
      <div class="grid g-2e">
        <section class="card">${title('게시판', '이번 달 마감 공지 2건이 있습니다.')}
          <ul class="board">${HR.notices.map((n) => `<li><span class="chip">${n.tag}</span><span class="t">${U.esc(n.title)}</span><span class="p">${n.period}</span></li>`).join('')}</ul></section>
        <section class="card">${title('월별 근무현황', `${U.monthLabel(HR.BASE_DATE.slice(0, 7))} 계획은 법정 상한 안에 있습니다.`)}${monthHtml(e)}</section>
      </div>`;

    U.$('#stampCard', root).addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-stamp]');
      if (!b || b.disabled) return;
      const code = plan[ti] || 'OFF';
      if (b.dataset.stamp === 'in') HR.attendance[e.id] = { date: HR.BASE_DATE, in: demoIn(code), out: null };
      else HR.attendance[e.id].out = demoOut(code);
      const card = U.$('#stampCard', root);
      card.innerHTML = stampHtml(e);
      card.setAttribute('tabindex', '-1'); // 누른 버튼은 비활성이 되므로 카드로 포커스를 옮겨 키보드 사용자가 길을 잃지 않게 한다
      card.focus();
      U.toast(b.dataset.stamp === 'in' ? `출근을 기록했습니다. (${demoIn(code)})` : `퇴근을 기록했습니다. (${demoOut(code)})`, 'ok');
    });
  }

  /* ====================== 팀장 홈 ====================== */
  function leadHome(root) {
    const me = U.actor(), org = me.orgId, ti = todayIdx();
    const crew = HR.employees.filter((e) => e.orgId === org && HR.isActive(e) && HR.schedule[e.id]);
    const code = (e) => HR.schedule[e.id][ti];
    const at = (c) => crew.filter((e) => code(e) === c).length;
    const todo = HR.docs.filter((d) => d.status === '진행' && d.line[d.step] && d.line[d.step].empId === me.id).sort(byDateDesc);
    const evs = HR.evals.filter((v) => HR.emp(v.empId).orgId === org && v.empId !== me.id);
    const mgrDone = evs.filter((v) => v.mgr !== null).length, waitMgr = evs.filter((v) => v.self !== null && v.mgr === null), waitSelf = evs.filter((v) => v.self === null);
    const stats = crew.map((e) => ({ e, h: HR.weekStats(e.id).hours })).sort((a, b) => b.h - a.h);
    const near = stats.filter((s) => s.h > 45).length;
    const present = crew.filter((e) => code(e) !== 'OFF' && code(e) !== 'V');
    root.innerHTML = `
      <div class="grid g-kpi4">
        ${kpiLink('#/schedule', '', '오늘 출근', present.length, `/ ${crew.length}명`, `재택 ${at('R9')} · 연차 ${at('V')} · ${U.md(HR.BASE_DATE)}(${U.DOW[ti]})`)}
        ${kpiLink('#/approvals', todo.length ? 'alert' : '', '내가 처리할 결재', todo.length, '건', todo.length ? '눌러서 결재함 열기' : '처리할 결재가 없습니다')}
        ${kpiLink('#/review', '', '팀장평가 진행', evs.length ? U.pct(mgrDone, evs.length, 0) : '0', '%', `${mgrDone}/${evs.length}명 완료 · 자기평가 미제출 ${waitSelf.length}명`)}
        ${kpiLink('#/schedule', near ? 'alert' : '', '근로시간 주의', near, '명', near ? '이번 주 45시간 초과 인원' : '모두 주 45시간 이하')}
      </div>
      <div class="grid g-main">
        <section class="card">${title('팀원별 이번 주 근로시간', stats[0] ? `가장 많은 사람은 ${U.esc(U.nm(stats[0].e))}님 ${stats[0].h}시간 — 주 52시간까지 ${52 - stats[0].h}시간 남았습니다.` : '팀원이 없습니다.')}
          ${Charts.hbars(stats.map((s) => ({ label: U.nm(s.e), value: s.h, display: s.h + 'h', alt: s.h <= 40 })), 52)}
          <p class="hint" style="margin:8px 0 0">막대 길이는 주 52시간 대비 · 검정: 40시간 초과 · 파랑: 40시간 이하</p></section>
        <section class="card">${title('결재 대기', todo.length ? `${todo.length}건이 기다리고 있습니다. 오래된 문서부터 처리하세요.` : '처리할 결재가 모두 끝났습니다. 👍')}
          <ul class="mini-list">${todo.slice(0, 6).map((d) => docLine(d, true)).join('') || '<li class="hint" style="margin:0">대기 중인 결재가 없습니다.</li>'}</ul>
          <p style="margin:12px 0 0"><a class="btn small primary" href="#/approvals">결재함 열기</a></p></section>
      </div>
      <div class="grid g-2e">
        <section class="card">${title('오늘 팀 근무', `${U.esc(HR.orgName(org))} ${crew.length}명 중 ${present.length}명이 일하고 있습니다.`)}
          <ul class="mini-list">${[['F8', '조기 출근'], ['F9', '기본 출근'], ['F10', '늦은 출근'], ['R9', '재택'], ['V', '연차']].map(([c, l]) => { const names = crew.filter((e) => code(e) === c).map((e) => U.esc(U.nm(e))); return names.length ? `<li><span><b>${l}</b> <small class="hint">${HR.SHIFTS[c].time || ''}</small></span><span>${names.join(', ')}</span></li>` : ''; }).join('') || '<li class="hint" style="margin:0">오늘 근무 계획이 없습니다.</li>'}</ul></section>
        <section class="card">${title('평가를 기다리는 팀원', waitMgr.length ? `자기평가를 마친 ${waitMgr.length}명의 팀장평가가 남았습니다.` : '팀장평가 대기자가 없습니다.')}
          <ul class="mini-list">${waitMgr.map((v) => `<li><span>${U.esc(U.nm(HR.emp(v.empId)))}</span><span class="hint" style="margin:0">자기평가 ${v.self}점</span></li>`).join('') || '<li class="hint" style="margin:0">없음</li>'}</ul>
          <p style="margin:12px 0 0"><a class="btn small" href="#/review">평가 관리</a></p></section>
      </div>`;
  }

  return { mount(root) { return U.state.role === 'staff' ? staffHome(root) : leadHome(root); } };
})();
