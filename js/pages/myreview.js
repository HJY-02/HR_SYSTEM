/* ============================================================
 * myreview.js - 내 평가 (직원): 자기평가 점수 입력과 진행 상태 확인
 * 팀장평가가 시작되면 자기평가는 잠겨서 수정할 수 없다.
 * ============================================================ */
Pages.myreview = (function () {
  'use strict';
  let error = '';

  function draw(root) {
    const e = U.actor();
    const v = HR.evals.find((x) => x.empId === e.id);
    if (!v) {
      root.innerHTML = `<section class="card"><h2>평가 대상이 아닙니다</h2><p class="hint">입사 3개월 이상 재직자가 평가 대상입니다. (입사일 ${e.hireDate})</p></section>`;
      return;
    }
    const locked = v.mgr !== null;
    const step = (n, title, state, body) => `<li class="step ${state}"><span class="dot" aria-hidden="true">${state === 'done' ? '✓' : n}</span><div><b>${title}</b>${body}</div></li>`;
    const g = HR.grade(v.mgr);
    root.innerHTML = `
      <section class="card"><h2>2026 하반기 평가</h2><p class="hint">${U.esc(e.name)} (${e.id}) · ${U.esc(HR.orgName(e.orgId))} ${e.position}</p>
        <ol class="steps">
          ${step(1, '자기평가', v.self !== null ? 'done' : 'now', `<div class="hint" style="margin:2px 0 0">${v.self !== null ? `제출한 점수: <b>${v.self}점</b>` : '아직 제출하지 않았습니다.'}</div>`)}
          ${step(2, '팀장평가', locked ? 'done' : v.self !== null ? 'now' : '', `<div class="hint" style="margin:2px 0 0">${locked ? '평가가 완료되었습니다.' : v.self !== null ? '팀장이 평가 중입니다.' : '자기평가 제출 후 진행됩니다.'}</div>`)}
          ${step(3, '결과', locked ? 'done' : '', `<div class="hint" style="margin:2px 0 0">${locked ? `팀장평가 ${v.mgr}점 · 등급 <span class="grade ${g}">${g}</span>` : '팀장평가가 끝나면 확인할 수 있습니다.'}</div>`)}
        </ol>
        ${locked ? '<p class="banner" style="margin-top:16px">팀장평가가 시작되어 자기평가는 수정할 수 없습니다.</p>' : `
        <form id="selfForm" novalidate style="margin-top:18px;max-width:320px">
          <div class="field"><label for="selfScore">자기평가 점수 (0~100)</label>
            <input id="selfScore" name="score" type="number" inputmode="numeric" step="1" value="${v.self === null ? '' : v.self}"${error ? ' aria-invalid="true" aria-describedby="selfErr"' : ''} />
            ${error ? `<span class="err" id="selfErr">${error}</span>` : '<span class="help">점수는 정수로 입력하세요.</span>'}</div>
          <button class="btn primary" type="submit" style="margin-top:12px">${v.self === null ? '제출' : '수정'}</button></form>`}</section>`;
    const form = U.$('#selfForm', root);
    if (form) form.addEventListener('submit', (ev) => {
      ev.preventDefault();
      const raw = String(new FormData(form).get('score')).trim(), n = Number(raw);
      if (raw === '') error = '점수를 입력하세요.';
      else if (!Number.isInteger(n) || n < 0 || n > 100) error = '0~100 사이의 정수로 입력하세요.';
      else { error = ''; v.self = n; U.toast('자기평가를 저장했습니다.', 'ok'); App.refreshChrome(); }
      draw(root);
      if (error) U.$('#selfScore', root).focus();
    });
  }

  return { mount: draw };
})();
