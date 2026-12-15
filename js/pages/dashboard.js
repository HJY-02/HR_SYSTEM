/* ============================================================
 * dashboard.js - 대시보드: KPI + 월별 인건비 + 조직별 인건비 + 등급 분포 + 확인 필요 항목
 * ============================================================ */
Pages.dashboard = {
  mount(root) {
    const cur = HR.MONTHS[HR.MONTHS.length - 1];
    const prev = HR.MONTHS[HR.MONTHS.length - 2];
    const tc = HR.payrollTotals(cur), tp = HR.payrollTotals(prev);
    const delta = ((tc.total - tp.total) / tp.total) * 100;
    const monthKey = HR.BASE_DATE.slice(0, 7);
    const active = HR.employees.filter((e) => HR.isActive(e)).length;
    const hired = HR.employees.filter((e) => e.hireDate.startsWith(monthKey) && e.hireDate <= HR.BASE_DATE).length;
    const left = HR.employees.filter((e) => e.leaveDate && e.leaveDate.startsWith(monthKey)).length;
    const mgrDone = HR.evals.filter((v) => v.mgr !== null).length;
    const issues = Checks.run();
    const errors = issues.filter((i) => i.sev === 'error').length;

    // 조직별 인건비 (이번 달)
    const byOrg = HR.ORGS.map((o) => {
      const total = HR.payrollOf(cur).filter((p) => HR.emp(p.empId).orgId === o.id).reduce((s, p) => s + p.total, 0);
      return { label: o.name, value: total, display: U.manwon(total) + '만', alt: o.type === '매장' };
    }).sort((a, b) => b.value - a.value);

    // 등급 분포
    const counts = { S: 0, A: 0, B: 0, C: 0 };
    HR.evals.forEach((v) => { const g = HR.grade(v.mgr); if (g) counts[g]++; });

    const chart = Charts.stacked({
      labels: HR.MONTHS.map(U.monthLabel),
      series: [
        { name: '기본급', color: 'var(--s-base)', values: HR.MONTHS.map((m) => HR.payrollTotals(m).base) },
        { name: '수당(식대·직책)', color: 'var(--s-allow)', values: HR.MONTHS.map((m) => HR.payrollTotals(m).allowance) },
        { name: '연장수당', color: 'var(--s-ot)', values: HR.MONTHS.map((m) => HR.payrollTotals(m).ot) },
        { name: '회사부담 보험', color: 'var(--s-ins)', values: HR.MONTHS.map((m) => HR.payrollTotals(m).insurance) },
      ],
      fmtTick: (v) => (v / 1e8).toFixed(1) + '억',
      fmtTotal: (v) => (v >= 1e8 ? U.eok(v) : U.manwon(v) + '만'),
      ariaLabel: '월별 총 인건비',
    });

    root.innerHTML = `
      <div class="grid g-kpi">
        <div class="card kpi"><div class="label">재직 인원</div><div class="value">${active}<small>명</small></div>
          <div class="note">이번 달 입사 ${hired} · 퇴사 ${left}</div></div>
        <div class="card kpi"><div class="label">${U.monthLabel(cur)} 총 인건비</div><div class="value">${U.eok(tc.total)}</div>
          <div class="note">전월 대비 <b class="${delta > 0 ? 'up' : 'down'}">${U.signed(Number(delta.toFixed(1)), '%')}</b> (회사부담 보험 포함)</div></div>
        <div class="card kpi"><div class="label">1인 평균 연장근로</div><div class="value">${(tc.otHours / tc.headcount).toFixed(1)}<small>시간/월</small></div>
          <div class="note">전월 ${(tp.otHours / tp.headcount).toFixed(1)}시간 · 연말 시즌 증가</div></div>
        <div class="card kpi"><div class="label">팀장평가 진행률</div><div class="value">${U.pct(mgrDone, HR.evals.length, 0)}<small>%</small></div>
          <div class="progress" role="progressbar" aria-valuenow="${mgrDone}" aria-valuemin="0" aria-valuemax="${HR.evals.length}" aria-label="팀장평가 진행률"><span style="width:${U.pct(mgrDone, HR.evals.length, 0)}%"></span></div>
          <div class="note" style="margin-top:6px">${mgrDone} / ${HR.evals.length}명 완료</div></div>
        <a class="card kpi ${errors ? 'alert' : ''}" href="#/checks" style="text-decoration:none;color:inherit"><div class="label">확인이 필요한 오류</div><div class="value">${errors}<small>건</small></div>
          <div class="note">경고 ${issues.length - errors}건 포함 총 ${issues.length}건 · 눌러서 보기</div></a>
      </div>

      <div class="grid g-main">
        <section class="card" aria-labelledby="h-trend"><h2 id="h-trend">월별 총 인건비</h2>
          <p class="concl">${U.monthLabel(cur)} ${U.eok(tc.total)}로 전월보다 ${U.signed(Number(delta.toFixed(1)), '%')} — 10월 이후 연장수당이 늘고 있습니다.</p>${chart}</section>
        <section class="card" aria-labelledby="h-issues"><h2 id="h-issues">먼저 확인할 항목</h2>
          <p class="concl">${errors ? `오류 ${errors}건을 먼저 정리하세요.` : '확인이 필요한 오류가 없습니다.'}</p>
          <ul class="issues">${issues.slice(0, 5).map((i) => `<li class="issue ${i.sev}"><span class="t"><span class="chip ${i.sev}">${i.sev === 'error' ? '오류' : '경고'}</span> ${U.esc(i.title)}</span><span class="d">${U.esc(i.detail)}</span><a href="${i.link}">확인</a></li>`).join('') || '<li class="empty">확인할 항목이 없습니다.</li>'}</ul>
          <p style="margin-top:12px"><a href="#/checks">전체 ${issues.length}건 보기 →</a></p></section>
      </div>

      <div class="grid g-2e">
        <section class="card" aria-labelledby="h-org"><h2 id="h-org">${U.monthLabel(cur)} 조직별 인건비</h2>
          <p class="concl">${U.esc(byOrg[0].label)}이(가) ${U.manwon(byOrg[0].value)}만원으로 가장 큽니다. (검정: 본사 팀 · 파랑: 매장)</p>${Charts.hbars(byOrg)}</section>
        <section class="card" aria-labelledby="h-grade"><h2 id="h-grade">평가 등급 분포</h2>
          <p class="concl">팀장평가가 끝난 ${mgrDone}명 기준 — 파란 선은 상대평가 가이드이고, 5%p 넘게 초과하면 빨간색입니다.</p>${Charts.gradeDist(counts)}</section>
      </div>`;
  },
};
