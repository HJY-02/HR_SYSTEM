/* ============================================================
 * payroll.js - 인건비: 월 선택 / 필터 / 정렬 / 합계 / 직원별 6개월 상세 / CSV 내보내기
 * ============================================================ */
Pages.payroll = (function () {
  'use strict';
  // 필터·정렬 상태는 화면을 이동했다 돌아와도 유지된다
  const st = { month: HR.MONTHS[HR.MONTHS.length - 1], org: 'all', type: 'all', q: '', sort: { key: 'total', dir: -1 } };

  const COLS = [
    { key: 'id', label: '사번' },
    { key: 'name', label: '이름' },
    { key: 'org', label: '소속' },
    { key: 'position', label: '직급' },
    { key: 'empType', label: '구분' },
    { key: 'base', label: '기본급', num: true },
    { key: 'ot', label: '연장수당', num: true },
    { key: 'allowance', label: '수당', num: true },
    { key: 'gross', label: '지급총액', num: true },
    { key: 'insurance', label: '회사부담 보험', num: true },
    { key: 'total', label: '총 인건비', num: true },
    { key: 'delta', label: '전월 대비', num: true },
  ];

  function getRows() {
    const idx = HR.MONTHS.indexOf(st.month);
    const prev = {};
    if (idx > 0) HR.payrollOf(HR.MONTHS[idx - 1]).forEach((p) => (prev[p.empId] = p.total));
    const q = st.q.trim().toLowerCase();
    let rows = HR.payrollOf(st.month).map((p) => {
      const e = HR.emp(p.empId);
      return Object.assign({}, p, { e, id: e.id, name: e.name, org: HR.orgName(e.orgId), orgId: e.orgId, position: e.position, empType: e.empType, delta: prev[p.empId] ? ((p.total - prev[p.empId]) / prev[p.empId]) * 100 : null });
    });
    rows = rows.filter((r) => (st.org === 'all' || r.orgId === st.org) && (st.type === 'all' || r.empType === st.type) && (!q || r.id.toLowerCase().includes(q) || U.nm(r.e).toLowerCase().includes(q)));
    const { key, dir } = st.sort;
    return rows.sort((a, b) => {
      const av = a[key] === null ? -Infinity : a[key], bv = b[key] === null ? -Infinity : b[key];
      return (typeof av === 'string' ? av.localeCompare(bv, 'ko') : av - bv) * dir;
    });
  }

  function drawTable(root) {
    const rows = getRows();
    const sum = (k) => rows.reduce((s, r) => s + r[k], 0);
    const head = COLS.map((c) => {
      const sorted = st.sort.key === c.key ? (st.sort.dir === 1 ? 'ascending' : 'descending') : 'none';
      return `<th scope="col" class="${c.num ? 'num' : ''}" aria-sort="${sorted}"><button class="sort" data-sort="${c.key}">${c.label}</button></th>`;
    }).join('');
    const body = rows.map((r) => `<tr>
      <td>${U.esc(r.id)}</td><td><button class="btn link" data-emp="${U.esc(r.id)}">${U.esc(U.nm(r.e))}</button></td>
      <td>${U.esc(r.org)}</td><td>${U.esc(r.position)}</td><td>${U.esc(r.empType)}</td>
      <td class="num">${U.won(r.base)}</td><td class="num">${U.won(r.ot)}</td><td class="num">${U.won(r.allowance)}</td>
      <td class="num">${U.won(r.gross)}</td><td class="num">${U.won(r.insurance)}</td><td class="num"><b>${U.won(r.total)}</b></td>
      <td class="num">${r.delta === null ? '–' : Math.abs(r.delta) >= 20 ? `<span class="chip warn">${U.signed(Number(r.delta.toFixed(1)), '%')}</span>` : U.signed(Number(r.delta.toFixed(1)), '%')}</td></tr>`).join('');
    U.$('#payTable', root).innerHTML = `
      <div class="table-wrap"><table><caption class="sr-only">${U.monthLabel(st.month)} 직원별 인건비</caption>
        <thead><tr>${head}</tr></thead>
        <tbody>${body || `<tr><td colspan="${COLS.length}" class="empty">조건에 맞는 직원이 없습니다.</td></tr>`}</tbody>
        <tfoot><tr><td colspan="5">합계 (${rows.length}명)</td><td class="num">${U.won(sum('base'))}</td><td class="num">${U.won(sum('ot'))}</td><td class="num">${U.won(sum('allowance'))}</td><td class="num">${U.won(sum('gross'))}</td><td class="num">${U.won(sum('insurance'))}</td><td class="num">${U.won(sum('total'))}</td><td></td></tr></tfoot>
      </table></div>`;
    U.$('#payCount', root).textContent = `${rows.length}명 표시 중`;
  }

  function openDetail(root, empId) {
    const e = HR.emp(empId);
    const rows = HR.payroll.filter((p) => p.empId === empId);
    U.$('#dlgTitle', root).textContent = `${U.label(e)} · ${HR.orgName(e.orgId)} ${e.position}`;
    U.$('#dlgBody', root).innerHTML = `
      <p class="hint">${e.empType} · 입사 ${e.hireDate}${e.leaveDate ? ' · 퇴사 ' + e.leaveDate : ''} · 연락처 ${U.esc(U.phone(e.phone) || '(없음)')} · 환산 시급 ${U.won(Math.round(HR.hourlyWage(e)))}원</p>
      <div class="table-wrap"><table><thead><tr><th>월</th><th class="num">기본급</th><th class="num">연장(시간)</th><th class="num">연장수당</th><th class="num">수당</th><th class="num">총 인건비</th></tr></thead>
      <tbody>${rows.map((p) => `<tr><td>${U.monthLabel(p.month)}</td><td class="num">${U.won(p.base)}</td><td class="num">${p.otHours}</td><td class="num">${U.won(p.ot)}</td><td class="num">${U.won(p.allowance)}</td><td class="num"><b>${U.won(p.total)}</b></td></tr>`).join('')}</tbody></table></div>`;
    U.$('#payDlg', root).showModal();
  }

  function exportCsv() {
    const rows = getRows();
    U.downloadCsv(`인건비_${st.month}.csv`, [COLS.map((c) => c.label)].concat(rows.map((r) => [r.id, U.nm(r.e), r.org, r.position, r.empType, r.base, r.ot, r.allowance, r.gross, r.insurance, r.total, r.delta === null ? '' : r.delta.toFixed(1) + '%'])));
    U.toast(`${rows.length}명의 인건비를 CSV로 저장했습니다.${U.state.masked ? ' (이름은 마스킹된 상태로 저장됩니다)' : ''}`, 'ok');
  }

  return {
    mount(root) {
      root.innerHTML = `
        <section class="card">
          <div class="filters">
            <label class="field">월<select id="fMonth">${U.options(HR.MONTHS.map((m) => ({ value: m, label: m.replace('-', '년 ') + '월' })), st.month)}</select></label>
            <label class="field">소속<select id="fOrg">${U.options([{ value: 'all', label: '전체' }].concat(HR.ORGS.map((o) => ({ value: o.id, label: o.name }))), st.org)}</select></label>
            <label class="field">고용형태<select id="fType">${U.options([{ value: 'all', label: '전체' }].concat(HR.EMP_TYPES.map((t) => ({ value: t, label: t }))), st.type)}</select></label>
            <label class="field">검색<input id="fQ" type="search" placeholder="사번 또는 이름" value="${U.esc(st.q)}" autocomplete="off" /></label>
            <span class="spacer"></span>
            <span id="payCount" class="hint" style="margin:0" role="status"></span>
            <button class="btn" id="btnCsv">CSV 내보내기</button>
          </div>
          <div id="payTable"></div>
          <p class="hint" style="margin:10px 0 0">연장수당 = 통상시급 × 1.5 × 연장시간 · 회사부담 보험은 (기본급+연장수당)의 약 10.65%로 단순 계산한 값입니다. 팀장·점장은 포괄임금이라 연장수당이 없습니다. 이름을 누르면 6개월 상세를 볼 수 있습니다.</p>
        </section>
        <dialog id="payDlg" aria-labelledby="dlgTitle"><div class="dlg-head"><h2 id="dlgTitle"></h2><button class="btn small" id="dlgClose">닫기</button></div><div class="dlg-body" id="dlgBody"></div></dialog>`;
      drawTable(root);
      U.$('#fMonth', root).addEventListener('change', (ev) => { st.month = ev.target.value; drawTable(root); });
      U.$('#fOrg', root).addEventListener('change', (ev) => { st.org = ev.target.value; drawTable(root); });
      U.$('#fType', root).addEventListener('change', (ev) => { st.type = ev.target.value; drawTable(root); });
      U.$('#fQ', root).addEventListener('input', (ev) => { st.q = ev.target.value; drawTable(root); });
      U.$('#btnCsv', root).addEventListener('click', exportCsv);
      U.$('#dlgClose', root).addEventListener('click', () => U.$('#payDlg', root).close());
      // 이벤트 위임: 표를 다시 그려도 리스너를 다시 달 필요가 없다
      U.$('#payTable', root).addEventListener('click', (ev) => {
        const s = ev.target.closest('[data-sort]');
        if (s) {
          const k = s.dataset.sort;
          st.sort = { key: k, dir: st.sort.key === k ? -st.sort.dir : -1 };
          drawTable(root);
          const again = U.$(`[data-sort="${k}"]`, root);
          if (again) again.focus();
          return;
        }
        const b = ev.target.closest('[data-emp]');
        if (b) openDetail(root, b.dataset.emp);
      });
    },
  };
})();
