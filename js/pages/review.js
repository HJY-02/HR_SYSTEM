/* ============================================================
 * review.js - 평가: 진행 현황 / 등급 분포 vs 가이드 / 팀장평가 점수 입력
 * 점수를 입력하면 등급·진행률·분포가 바로 갱신된다.
 * ============================================================ */
Pages.review = (function () {
  'use strict';
  const st = { org: 'all', status: 'all', q: '' };
  const STATUS = { self: ['자기평가 대기', 'warn'], mgr: ['팀장평가 대기', 'info'], done: ['평가 완료', 'ok'] };
  const statusOf = (v) => (v.self === null ? 'self' : v.mgr === null ? 'mgr' : 'done');
  // 점장은 우리 매장 팀원(본인 제외)만 평가한다. 인사팀은 전체.
  const scoped = () => HR.evals.filter((v) => { const e = HR.emp(v.empId); return U.canSee(e) && !(U.state.role === 'lead' && e.id === U.me().id); });
  const scopeOrgs = () => HR.ORGS.filter((o) => U.state.role === 'hr' || o.id === U.me().orgId);

  function drawSummary(root) {
    const list = scoped();
    const n = list.length;
    const selfDone = list.filter((v) => v.self !== null).length;
    const mgrDone = list.filter((v) => v.mgr !== null).length;
    const counts = { S: 0, A: 0, B: 0, C: 0 };
    list.forEach((v) => { const g = HR.grade(v.mgr); if (g) counts[g]++; });
    const bar = (label, v) => `<div style="margin-bottom:12px"><div style="display:flex;justify-content:space-between;font-size:.85rem"><span>${label}</span><b>${v}/${n}명 (${U.pct(v, n, 0)}%)</b></div>
      <div class="progress" role="progressbar" aria-label="${label}" aria-valuenow="${v}" aria-valuemin="0" aria-valuemax="${n}"><span style="width:${U.pct(v, n, 0)}%"></span></div></div>`;
    U.$('#revSummary', root).innerHTML = `
      <section class="card"><h2>2026 하반기 평가 진행</h2><p class="hint">입사 3개월 이상 재직자 ${n}명이 대상입니다.</p>${bar('자기평가', selfDone)}${bar('팀장평가', mgrDone)}</section>
      <section class="card"><h2>등급 분포</h2><p class="hint">팀장평가 점수 기준: S 90↑ · A 80↑ · B 70↑ · C 70 미만</p>${Charts.gradeDist(counts)}</section>`;
  }

  function rows() {
    const q = st.q.trim().toLowerCase();
    return scoped().map((v) => ({ v, e: HR.emp(v.empId) }))
      .filter(({ v, e }) => (st.org === 'all' || e.orgId === st.org) && (st.status === 'all' || statusOf(v) === st.status) && (!q || e.id.toLowerCase().includes(q) || U.nm(e).toLowerCase().includes(q)));
  }

  function rowHtml({ v, e }) {
    const g = HR.grade(v.mgr), s = STATUS[statusOf(v)];
    return `<tr data-row="${e.id}"><td>${e.id}</td><td>${U.esc(U.nm(e))}</td><td>${U.esc(HR.orgName(e.orgId))}</td><td>${e.position}</td>
      <td class="num">${v.self === null ? '–' : v.self}</td>
      <td class="num"><input class="score-in" type="number" min="0" max="100" step="1" inputmode="numeric" data-emp="${e.id}" value="${v.mgr === null ? '' : v.mgr}" ${v.self === null ? 'disabled title="자기평가가 먼저 필요합니다"' : ''} aria-label="${U.esc(U.nm(e))} 팀장평가 점수" /></td>
      <td data-cell="grade">${g ? `<span class="grade ${g}">${g}</span>` : '–'}</td><td data-cell="status"><span class="chip ${s[1]}">${s[0]}</span></td></tr>`;
  }

  function drawTable(root) {
    const rs = rows();
    U.$('#revTable', root).innerHTML = `<div class="table-wrap"><table><caption class="sr-only">평가 대상자 목록</caption>
      <thead><tr><th>사번</th><th>이름</th><th>소속</th><th>직급</th><th class="num">자기평가</th><th class="num">팀장평가</th><th>등급</th><th>상태</th></tr></thead>
      <tbody>${rs.map(rowHtml).join('') || '<tr><td colspan="8" class="empty">조건에 맞는 대상자가 없습니다.</td></tr>'}</tbody></table></div>`;
    U.$('#revCount', root).textContent = `${rs.length}명 표시 중`;
  }

  return {
    mount(root) {
      root.innerHTML = `
        <div class="grid g-2e" id="revSummary"></div>
        <section class="card">
          <div class="filters">
            <label class="field">소속<select id="fOrg">${U.options([{ value: 'all', label: '전체' }].concat(scopeOrgs().map((o) => ({ value: o.id, label: o.name }))), st.org)}</select></label>
            <label class="field">상태<select id="fStatus">${U.options([{ value: 'all', label: '전체' }, { value: 'self', label: '자기평가 대기' }, { value: 'mgr', label: '팀장평가 대기' }, { value: 'done', label: '평가 완료' }], st.status)}</select></label>
            <label class="field">검색<input id="fQ" type="search" placeholder="사번 또는 이름" value="${U.esc(st.q)}" autocomplete="off" /></label>
            <span class="spacer"></span><span id="revCount" class="hint" style="margin:0" role="status"></span>
          </div>
          <div id="revTable"></div>
          <p class="hint" style="margin:10px 0 0">팀장평가 점수는 0~100의 정수만 입력할 수 있습니다. 비우면 미평가로 돌아갑니다.</p>
        </section>`;
      drawSummary(root);
      drawTable(root);
      U.$('#fOrg', root).addEventListener('change', (ev) => { st.org = ev.target.value; drawTable(root); });
      U.$('#fStatus', root).addEventListener('change', (ev) => { st.status = ev.target.value; drawTable(root); });
      U.$('#fQ', root).addEventListener('input', (ev) => { st.q = ev.target.value; drawTable(root); });
      // 점수 입력: change(입력 확정) 시점에 검증한다
      U.$('#revTable', root).addEventListener('change', (ev) => {
        const input = ev.target.closest('input[data-emp]');
        if (!input) return;
        const v = HR.evals.find((x) => x.empId === input.dataset.emp);
        const raw = input.value.trim();
        const n = raw === '' ? null : Number(raw);
        if (n !== null && (!Number.isInteger(n) || n < 0 || n > 100)) {
          input.setAttribute('aria-invalid', 'true');
          input.value = v.mgr === null ? '' : v.mgr;
          U.toast('점수는 0~100 사이의 정수로 입력하세요.', 'error');
          return;
        }
        input.removeAttribute('aria-invalid');
        v.mgr = n;
        const tr = input.closest('tr'), g = HR.grade(n), s = STATUS[statusOf(v)];
        U.$('[data-cell="grade"]', tr).innerHTML = g ? `<span class="grade ${g}">${g}</span>` : '–';
        U.$('[data-cell="status"]', tr).innerHTML = `<span class="chip ${s[1]}">${s[0]}</span>`;
        drawSummary(root);
        App.refreshNav();
      });
    },
  };
})();
