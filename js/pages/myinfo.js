/* ============================================================
 * myinfo.js - 내 인사정보 (본인 것만): 인사카드 + 인사 이력 + 연차 + 우리 팀
 * 연락처는 마스킹 스위치를 따른다.
 * ============================================================ */
Pages.myinfo = {
  mount(root) {
    const e = U.actor(), lv = HR.leaveBalance(e);
    const days = HR.toDays(HR.BASE_DATE) - HR.toDays(e.hireDate);
    const tenure = `${Math.floor(days / 365)}년 ${Math.floor((days % 365) / 30)}개월`;
    const events = [{ date: e.hireDate, type: '입사', detail: `${HR.orgName(e.orgId)} · ${e.position} · ${e.empType}` }]
      .concat(HR.history.filter((h) => h.empId === e.id).map((h) => ({ date: h.date, type: h.type, detail: h.detail })))
      .concat(HR.docs.filter((d) => d.empId === e.id && d.status === '승인').map((d) => ({ date: d.createdAt, type: d.type, detail: U.docBrief(d) + ' 승인' })))
      .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
    const team = HR.employees.filter((x) => x.orgId === e.orgId && HR.isActive(x));
    const row = (k, v) => `<div><dt>${k}</dt><dd>${v}</dd></div>`;
    root.innerHTML = `
      <div class="grid g-req">
        <section class="card"><div class="me" style="display:flex;gap:14px;align-items:center;margin-bottom:14px">
            <span class="avatar" aria-hidden="true" style="width:56px;height:56px;font-size:1.4rem">${U.esc(U.nm(e)[0])}</span>
            <div><h2 style="margin:0;font-size:1.2rem">${U.esc(U.nm(e))} <small class="hint" style="margin:0">${e.id}</small></h2>
              <p class="hint" style="margin:2px 0 0">${U.esc(HR.orgName(e.orgId))} · ${e.position}</p></div></div>
          <dl class="cardinfo">${row('소속', U.esc(HR.orgName(e.orgId)))}${row('직위', e.position)}${row('고용형태', e.empType)}${row('입사일', `${e.hireDate} <small class="hint" style="margin:0">(근속 ${tenure})</small>`)}
            ${row('주 소정근로', e.weeklyHours + '시간')}${row('연락처', U.esc(U.phone(e.phone)) || '<span class="chip error">누락</span>')}${row('결재선', HR.approvalLine(e).map((s) => `${s.role} ${U.esc(U.nm(HR.emp(s.empId)))}`).join(' → '))}</dl>
          <p class="hint" style="margin:12px 0 0">정보가 다르면 인사팀에 정정을 요청하세요. 직접 수정할 수 없습니다.</p></section>
        <aside class="grid" style="align-content:start;margin:0">
          <section class="card"><h2>연차 현황</h2><div class="stats4 three"><div><b>${lv.granted}</b><span>발생</span></div><div><b>${lv.used}</b><span>사용</span></div><div><b>${lv.left}</b><span>잔여(일)</span></div></div>
            <p style="margin:12px 0 0"><a class="btn small primary" href="#/request?type=leave">휴가 신청</a></p></section>
          <section class="card"><h2>우리 팀 (${team.length}명)</h2>
            <ul class="mini-list">${team.map((x) => `<li><span>${U.esc(U.nm(x))}${x.id === e.id ? ' <span class="chip dark">나</span>' : ''}</span><span class="hint" style="margin:0">${x.position} · ${x.empType}</span></li>`).join('')}</ul></section>
        </aside>
      </div>
      <section class="card"><h2>인사 이력</h2><p class="hint">입사·발령·승인된 휴가와 연장근무를 최신 순으로 보여줍니다.</p>
        <ol class="timeline">${events.map((v) => `<li><span class="when">${v.date}</span><span class="chip ${v.type === '입사' ? 'ok' : v.type === '퇴사' ? 'error' : 'info'}">${U.esc(v.type)}</span><span>${U.esc(v.detail)}</span></li>`).join('')}</ol></section>`;
  },
};
