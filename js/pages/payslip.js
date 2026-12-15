/* ============================================================
 * payslip.js - 급여명세서 (직원 본인 것만): 월별 지급·공제·실수령액
 * 급여 데이터(HR.payroll)는 회사 기준 값이라, 직원 화면에서는 공제 항목을
 * "데모용 근사 계산"으로 만들어 보여 준다. (실제 요율·한도와 다를 수 있음)
 * ============================================================ */
Pages.payslip = (function () {
  'use strict';
  const st = { month: null };
  const r10 = (n) => Math.round(n / 10) * 10;

  // 공제: 국민연금 4.5% · 건강보험 3.545% · 장기요양(건강보험의 12.95%) · 고용보험 0.9% · 소득세(간이 구간) · 지방소득세(소득세의 10%)
  function deductions(p) {
    const nonTax = Math.min(200000, p.allowance); // 식대 비과세
    const taxable = Math.max(0, p.gross - nonTax);
    const pension = r10(p.gross * 0.045), health = r10(p.gross * 0.03545), care = r10(health * 0.1295), employ = r10(p.gross * 0.009);
    const t = taxable;
    const income = r10(t <= 1500000 ? 0 : t <= 3000000 ? (t - 1500000) * 0.03 : t <= 5000000 ? 45000 + (t - 3000000) * 0.08 : 205000 + (t - 5000000) * 0.15);
    const local = r10(income * 0.1);
    const items = [['국민연금', pension], ['건강보험', health], ['장기요양보험', care], ['고용보험', employ], ['소득세', income], ['지방소득세', local]];
    return { items, total: items.reduce((s, x) => s + x[1], 0) };
  }

  function draw(root) {
    const e = U.actor();
    const rows = HR.payroll.filter((p) => p.empId === e.id);
    if (!rows.length) { root.innerHTML = '<section class="card"><h2>급여 내역이 없습니다</h2><p class="hint">입사 후 첫 급여일 이후부터 조회할 수 있습니다.</p></section>'; return; }
    if (!st.month || !rows.some((p) => p.month === st.month)) st.month = rows[rows.length - 1].month;
    const p = rows.find((x) => x.month === st.month), d = deductions(p), net = p.gross - d.total;
    const pay = [['기본급', p.base], [`연장근로수당${p.otHours ? ` (${p.otHours}시간)` : ''}`, p.ot], ['수당(식대·직책)', p.allowance]].filter((x) => x[1] > 0);
    const max = Math.max.apply(null, rows.map((x) => x.gross - deductions(x).total));
    const line = (label, v, cls) => `<li class="${cls || ''}"><span>${label}</span><b>${U.won(v)}원</b></li>`;
    root.innerHTML = `
      <div class="card" style="margin-bottom:16px">
        <div class="filters">
          <label class="field">귀속 월<select id="psMonth">${U.options(rows.slice().reverse().map((x) => ({ value: x.month, label: `${x.month.slice(0, 4)}년 ${U.monthLabel(x.month)}` })), st.month)}</select></label>
          <span class="hint" style="margin:0">${U.esc(HR.orgName(e.orgId))} · ${e.position} · ${e.empType}</span><span class="spacer"></span>
          <button type="button" class="btn" id="psPrint">인쇄</button>
        </div>
      </div>
      <div class="grid g-kpi">
        <div class="card kpi"><div class="label">지급 총액</div><div class="value">${U.won(p.gross)}<small>원</small></div></div>
        <div class="card kpi"><div class="label">공제 총액</div><div class="value">${U.won(d.total)}<small>원</small></div></div>
        <div class="card kpi" style="border-color:var(--ink)"><div class="label">실수령액</div><div class="value">${U.won(net)}<small>원</small></div><div class="note">지급 − 공제</div></div>
      </div>
      <div class="grid g-2">
        <section class="card"><h2>지급 내역</h2><ul class="slip">${pay.map((x) => line(x[0], x[1])).join('')}${line('지급 합계', p.gross, 'sum')}</ul></section>
        <section class="card"><h2>공제 내역</h2><ul class="slip">${d.items.map((x) => line(x[0], x[1])).join('')}${line('공제 합계', d.total, 'sum')}</ul></section>
      </div>
      <section class="card"><h2>월별 실수령액</h2><p class="hint">최근 ${rows.length}개월 추이입니다. 막대를 누르면 그 달 명세서를 봅니다.</p>
        <ul class="hbars">${rows.map((x) => { const n = x.gross - deductions(x).total; return `<li><span>${U.monthLabel(x.month)}</span><span class="bar" aria-hidden="true"><span class="${x.month === st.month ? '' : 'alt'}" style="width:${((n / max) * 100).toFixed(1)}%"></span></span><span class="v"><button type="button" class="btn link" data-m="${x.month}">${U.won(n)}원</button></span></li>`; }).join('')}</ul>
        <p class="hint" style="margin:10px 0 0">공제 항목은 데모용 근사 계산입니다. 연장근로수당은 통상시급 × 1.5 × 연장시간이며 팀장·점장은 포괄임금이라 별도 수당이 없습니다. 식대 20만원은 비과세로 계산했습니다.</p></section>`;
    U.$('#psMonth', root).addEventListener('change', (ev) => { st.month = ev.target.value; draw(root); U.$('#psMonth', root).focus(); });
    U.$('#psPrint', root).addEventListener('click', () => window.print());
    U.$('.hbars', root).addEventListener('click', (ev) => { const b = ev.target.closest('[data-m]'); if (b) { st.month = b.dataset.m; draw(root); window.scrollTo(0, 0); } });
  }

  return { mount(root) { st.month = null; draw(root); } };
})();
