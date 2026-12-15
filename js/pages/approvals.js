/* ============================================================
 * approvals.js - 승인함 (점장): 팀원의 연장근무 신청을 근로시간과 함께 보고 처리
 * 건수 · 목록 · 상태를 한 화면에 모은다. 주 52시간을 넘기게 되는 신청은 승인할 수 없다.
 * ============================================================ */
Pages.approvals = (function () {
  'use strict';
  const weekIdx = (date) => Math.floor((HR.toDays(date) - HR.toDays(HR.WEEK_START)) / 7);

  // 이 신청까지 포함했을 때 그 주의 예상 근로시간
  function projected(q) {
    const e = HR.emp(q.empId), w = weekIdx(q.date);
    const base = w === 0 ? HR.weekStats(e.id).hours : e.weeklyHours;
    const others = HR.otRequests.filter((x) => x.empId === q.empId && x.id !== q.id && x.status !== '반려' && weekIdx(x.date) === w).reduce((s, x) => s + x.hours, 0);
    return base + others + q.hours;
  }

  function draw(root) {
    const me = U.me();
    const rows = HR.otRequests.filter((q) => HR.emp(q.empId).orgId === me.orgId)
      .sort((a, b) => (a.status === '대기' ? 0 : 1) - (b.status === '대기' ? 0 : 1) || b.id - a.id);
    const count = (s) => rows.filter((q) => q.status === s).length;
    root.innerHTML = `
      <div class="grid g-kpi">
        <div class="card kpi ${count('대기') ? 'alert' : ''}"><div class="label">처리할 결재</div><div class="value">${count('대기')}<small>건</small></div></div>
        <div class="card kpi"><div class="label">승인</div><div class="value">${count('승인')}<small>건</small></div></div>
        <div class="card kpi"><div class="label">반려</div><div class="value">${count('반려')}<small>건</small></div></div>
      </div>
      <section class="card"><h2 tabindex="-1" id="apprHead">연장근무 신청</h2>
        <p class="hint">'예상 주간 근로시간'은 그 주 근무계획에 신청 시간을 더한 값입니다. 52시간을 넘기는 신청은 승인할 수 없습니다.</p>
        <div class="table-wrap"><table><caption class="sr-only">연장근무 신청 목록</caption>
          <thead><tr><th>신청일</th><th>신청자</th><th>연장 일자</th><th>시간</th><th class="num">시간수</th><th class="num">예상 주간 근로시간</th><th>상태</th><th>처리</th></tr></thead>
          <tbody>${rows.map((q) => {
            const e = HR.emp(q.empId), p = projected(q), over = p > 52;
            return `<tr><td>${q.createdAt}</td><td>${U.esc(U.label(e))}</td><td>${q.date}</td><td>${q.start}–${q.end}</td><td class="num">${q.hours}h</td>
              <td class="num ${over ? 'up' : ''}">${p}h ${over ? '<span class="chip error">52h 초과</span>' : ''}</td>
              <td><span class="chip ${q.status === '승인' ? 'ok' : q.status === '반려' ? 'error' : 'warn'}">${q.status}</span></td>
              <td>${q.status === '대기' ? `<button class="btn small primary" data-act="approve" data-id="${q.id}" ${over ? 'disabled title="주 52시간을 넘어 승인할 수 없습니다"' : ''}>승인</button> <button class="btn small" data-act="reject" data-id="${q.id}">반려</button>` : '–'}</td></tr>`;
          }).join('') || '<tr><td colspan="8" class="empty">신청 내역이 없습니다.</td></tr>'}</tbody></table></div></section>`;
    U.$('tbody', root).addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-act]');
      if (!b || b.disabled) return;
      const q = HR.otRequests.find((x) => x.id === Number(b.dataset.id));
      q.status = b.dataset.act === 'approve' ? '승인' : '반려';
      draw(root);
      U.$('#apprHead', root).focus();
      App.refreshNav();
      U.toast(`${U.nm(HR.emp(q.empId))} 님의 연장근무 신청을 ${q.status}했습니다.`, q.status === '승인' ? 'ok' : '');
    });
  }

  return { mount: draw };
})();
