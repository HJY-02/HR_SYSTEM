/* ============================================================
 * schedule.js - 근무 스케줄: 매장별 주간 근무표
 * 칸을 누르면 오픈→미들→마감→단시간→휴무 순으로 바뀌고,
 * 주간 근로시간·연속근무·일별 인원 점검이 바로 다시 계산된다.
 * ============================================================ */
Pages.schedule = (function () {
  'use strict';
  const st = { store: 'ST-HD' };
  // 점장은 자기 매장만, 인사팀은 모든 매장
  const stores = () => HR.ORGS.filter((o) => o.type === '매장' && (U.state.role === 'hr' || o.id === U.me().orgId));
  const crewOf = (store) => HR.employees.filter((e) => e.orgId === store && HR.schedule[e.id]);
  const dates = () => [0, 1, 2, 3, 4, 5, 6].map((d) => HR.fromDays(HR.toDays(HR.WEEK_START) + d));

  function draw(root, focus) {
    const crew = crewOf(st.store);
    const ds = dates();
    const issues = Checks.run().filter((c) => c.link.endsWith('store=' + st.store));
    const head = ds.map((d, i) => `<th scope="col" class="dayhead ${i >= 5 ? 'weekend' : ''}">${U.DOW[i]}<small>${U.md(d)}</small></th>`).join('');

    const body = crew.map((e) => {
      const stat = HR.weekStats(e.id);
      const cls = stat.hours > 52 || stat.maxStreak >= 7 ? 'error' : stat.hours > 40 && e.empType !== '파트타이머' ? 'warn' : '';
      const cells = HR.schedule[e.id].map((c, d) => {
        const s = HR.SHIFTS[c];
        return `<td><button class="shift ${c}" data-emp="${e.id}" data-day="${d}" title="${s.time || '휴무'}" aria-label="${U.esc(U.nm(e))} ${U.DOW[d]}요일 ${s.label}${s.time ? ' ' + s.time : ''}. 누르면 다음 근무로 바뀝니다.">${s.label}</button></td>`;
      }).join('');
      return `<tr><th scope="row" class="who">${U.esc(U.label(e))}<br><small class="hint" style="margin:0">${e.position} · ${e.empType}</small></th>${cells}
        <td class="hours ${cls}">${stat.hours}h${stat.maxStreak >= 7 ? ' <span class="chip error">7연속</span>' : stat.hours > 52 ? ' <span class="chip error">52h↑</span>' : ''}</td></tr>`;
    }).join('');

    const count = (d, fn) => crew.filter((e) => fn(HR.schedule[e.id][d])).length;
    const foot = (label, fn, min) =>
      `<tr><td class="who" style="text-align:left;background:#fafafa">${label}</td>${[0, 1, 2, 3, 4, 5, 6].map((d) => { const n = count(d, fn); return `<td class="${n < min ? 'low' : ''}">${n}</td>`; }).join('')}<td></td></tr>`;

    root.innerHTML = `
      <section class="card">
        <div class="filters">
          <label class="field">매장<select id="fStore">${U.options(stores().map((o) => ({ value: o.id, label: o.name })), st.store)}</select></label>
          <span class="hint" style="margin:0">${HR.WEEK_START} ~ ${ds[6]} (이번 주) · 칸을 누르면 근무가 바뀝니다</span>
          <span class="spacer"></span>
          <div class="legend-shifts" aria-label="근무 범례">${HR.SHIFT_ORDER.filter((c) => c !== 'OFF').map((c) => `<span class="shift ${c}" style="width:auto;padding:3px 8px">${HR.SHIFTS[c].label} ${HR.SHIFTS[c].time}</span>`).join('')}</div>
        </div>
        <div class="table-wrap"><table class="sched"><caption class="sr-only">${U.esc(HR.orgName(st.store))} 주간 근무표</caption>
          <thead><tr><th scope="col" class="who">직원</th>${head}<th scope="col">주간 합계</th></tr></thead>
          <tbody>${body}</tbody>
          <tfoot>${foot('근무 인원 (4명↑)', (c) => c !== 'OFF', 4)}${foot('오픈 (1명↑)', (c) => c === 'O', 1)}${foot('마감 (1명↑)', (c) => c === 'C', 1)}</tfoot>
        </table></div>
      </section>
      <section class="card" style="margin-top:16px" aria-live="polite"><h2>${U.esc(HR.orgName(st.store))} 점검 결과</h2>
        <p class="hint">주 52시간 초과·7일 연속 근무는 오류, 주 40시간 초과·인원 부족은 경고입니다. 칸을 바꾸면 즉시 다시 계산됩니다.</p>
        <ul class="issues">${issues.map((i) => `<li class="issue ${i.sev}"><span class="t"><span class="chip ${i.sev}">${i.sev === 'error' ? '오류' : '경고'}</span> ${U.esc(i.title)}</span><span class="d">${U.esc(i.detail)}</span></li>`).join('') || '<li class="empty">이 매장은 점검 항목이 없습니다. 👍</li>'}</ul>
      </section>`;

    U.$('#fStore', root).addEventListener('change', (ev) => { st.store = ev.target.value; draw(root); });
    U.$$('.shift[data-emp]', root).forEach((b) => b.addEventListener('click', () => {
      const row = HR.schedule[b.dataset.emp], d = Number(b.dataset.day);
      row[d] = HR.SHIFT_ORDER[(HR.SHIFT_ORDER.indexOf(row[d]) + 1) % HR.SHIFT_ORDER.length];
      draw(root, b.dataset.emp + ':' + d);
      App.refreshNav();
    }));
    if (focus) { const [id, d] = focus.split(':'); const el = U.$(`.shift[data-emp="${id}"][data-day="${d}"]`, root); if (el) el.focus(); }
  }

  return {
    mount(root, params) {
      const s = params && params.get('store');
      if (s && stores().some((o) => o.id === s)) st.store = s;
      if (!stores().some((o) => o.id === st.store)) st.store = stores()[0].id; // 역할이 바뀌어 볼 수 없는 매장이면 첫 매장으로
      draw(root);
    },
  };
})();
