/* ============================================================
 * checks.js (화면) - 데이터 점검: 점검 결과 목록 + 점검 규칙 설명
 * 계산은 js/checks.js 의 Checks.run() 이 하고, 여기서는 보여주기만 한다.
 * ============================================================ */
Pages.checks = (function () {
  'use strict';
  const st = { sev: 'all', cat: 'all' };

  function draw(root) {
    const all = Checks.run();
    const list = all.filter((i) => (st.sev === 'all' || i.sev === st.sev) && (st.cat === 'all' || i.cat === st.cat));
    const errors = all.filter((i) => i.sev === 'error').length;
    const cats = Array.from(new Set(all.map((i) => i.cat)));
    root.innerHTML = `
      <div class="grid g-kpi">
        <div class="card kpi ${errors ? 'alert' : ''}"><div class="label">오류</div><div class="value">${errors}<small>건</small></div><div class="note">바로 고쳐야 하는 항목</div></div>
        <div class="card kpi"><div class="label">경고</div><div class="value">${all.length - errors}<small>건</small></div><div class="note">확인이 필요한 항목</div></div>
        <div class="card kpi"><div class="label">점검 규칙</div><div class="value">${Checks.RULES.length}<small>개</small></div><div class="note">아래에서 규칙 내용을 볼 수 있습니다</div></div>
      </div>
      <section class="card">
        ${U.condBar(`
          <label class="field"><span>심각도</span><select name="sev">${U.options([{ value: 'all', label: '전체' }, { value: 'error', label: '오류' }, { value: 'warn', label: '경고' }], st.sev)}</select></label>
          <label class="field"><span>분류</span><select name="cat">${U.options([{ value: 'all', label: '전체' }].concat(cats.map((c) => ({ value: c, label: c }))), st.cat)}</select></label>`)}
        <div class="result-bar"><span class="hint" role="status">${list.length}건 표시 중</span></div>
        <ul class="issues">${list.map((i) => `<li class="issue ${i.sev}"><span class="t"><span class="chip ${i.sev}">${i.sev === 'error' ? '오류' : '경고'}</span> <span class="chip">${U.esc(i.cat)}</span> ${U.esc(i.title)}</span><span class="d">${U.esc(i.detail)}</span><a href="${i.link}">바로가기</a></li>`).join('') || '<li class="empty">조건에 맞는 항목이 없습니다.</li>'}</ul>
      </section>
      <section class="card" style="margin-top:16px"><h2>점검 규칙</h2><p class="hint">데이터가 바뀔 때마다 아래 규칙으로 다시 검사합니다. 규칙은 js/checks.js 한 곳에서 관리합니다.</p>
        <div class="table-wrap"><table><thead><tr><th>분류</th><th>심각도</th><th>내용</th></tr></thead><tbody>${Checks.RULES.map((r) => `<tr><td>${r.cat}</td><td><span class="chip ${r.sev}">${r.sev === 'error' ? '오류' : '경고'}</span></td><td>${U.esc(r.desc)}</td></tr>`).join('')}</tbody></table></div>
        <p class="hint" style="margin:10px 0 0">※ 이 화면의 오류 일부는 점검 기능을 보여주기 위해 더미 데이터에 일부러 넣어 둔 것입니다.</p></section>`;
    U.bindCond(U.$('.cond-bar', root),
      (v) => { Object.assign(st, { sev: v.sev, cat: v.cat }); draw(root); },
      () => { Object.assign(st, { sev: 'all', cat: 'all' }); draw(root); U.toast('조회 조건을 초기화했습니다.'); });
  }

  return { mount: draw };
})();
