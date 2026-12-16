/* ============================================================
 * approvals.js - 결재함: 내가 처리할 결재 / 내가 올린 문서 / 결재 완료 / (인사팀) 전체 문서
 * 문서는 결재선(기안 → 팀장 → 인사팀)을 따라 한 단계씩 넘어간다.
 *  - 연장근무: 그 주 예상 근로시간이 52시간을 넘으면 승인할 수 없다.
 *  - 휴가: 신청 일수가 잔여 연차보다 많으면 승인할 수 없다.
 *  - 반려할 때는 의견을 꼭 적는다.
 * ============================================================ */
Pages.approvals = (function () {
  'use strict';
  const st = { tab: 'todo' };
  const me = () => U.actor();
  const isTodo = (d) => d.status === '진행' && d.line[d.step] && d.line[d.step].empId === me().id;
  const TABS = [
    { key: 'todo', label: '결재 대기', fn: isTodo },
    { key: 'mine', label: '내가 올린 문서', fn: (d) => d.empId === me().id },
    { key: 'done', label: '결재 완료', fn: (d) => d.signed.some((s) => s.by === me().id) },
    { key: 'all', label: '전체 문서', fn: () => true, only: 'hr' },
  ];
  const tabs = () => TABS.filter((t) => !t.only || t.only === U.state.role);
  const chip = (s) => `<span class="chip ${s === '승인' ? 'ok' : s === '반려' ? 'error' : 'warn'}">${s === '진행' ? '결재 중' : s}</span>`;
  const sorted = (rows) => rows.slice().sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : b.id.localeCompare(a.id)));

  // 문서에서 "다음에 누가 결재하는지"를 한눈에 보여주는 한 줄
  function flow(d) {
    const steps = [{ role: '기안', cls: 'done', who: HR.emp(d.empId) }].concat(d.line.map((s, i) => {
      const sg = d.signed[i];
      const cls = sg ? (sg.result === '승인' ? 'done' : 'rej') : d.status === '진행' && i === d.step ? 'now' : '';
      return { role: s.role, cls, who: HR.emp(s.empId) };
    }));
    return `<ol class="flow">${steps.map((s) => `<li class="fs ${s.cls}"><span class="ic" aria-hidden="true">${s.cls === 'done' ? '✓' : s.cls === 'rej' ? '✕' : s.cls === 'now' ? '●' : '○'}</span><span><b>${s.role}</b><small>${U.esc(U.nm(s.who))}</small></span></li>`).join('')}</ol>`;
  }

  function detail(d) {
    const e = HR.emp(d.empId);
    let body = '', block = '';
    if (d.type === '휴가') {
      const lv = HR.leaveBalance(e);
      body = `<dt>휴가 종류</dt><dd>${U.esc(d.data.kind)}</dd><dt>기간</dt><dd>${d.data.from}${d.data.to !== d.data.from ? ' ~ ' + d.data.to : ''} (${d.data.days}일)</dd><dt>사유</dt><dd>${U.esc(d.data.reason || '–')}</dd>` +
        `<dt>잔여 연차</dt><dd>${lv.left}일 <small class="hint" style="margin:0">(발생 ${lv.granted} · 사용 ${lv.used}${lv.pending ? ' · 결재 중 ' + lv.pending : ''})</small></dd>`;
      if (d.data.kind !== '병가' && d.data.days > lv.left) block = `잔여 연차(${lv.left}일)보다 신청 일수(${d.data.days}일)가 많아 승인할 수 없습니다.`;
    } else if (d.type === '근태정정') {
      body = `<dt>정정 일자</dt><dd>${d.data.date}</dd><dt>정정 내용</dt><dd>${U.esc(d.data.kind)} → ${U.esc(d.data.time)}</dd><dt>사유</dt><dd>${U.esc(d.data.reason || '–')}</dd>`;
    } else if (d.type === '재택근무') {
      body = `<dt>재택 일자</dt><dd>${d.data.date}(${U.DOW[(HR.toDays(d.data.date) + 3) % 7]})</dd><dt>사유</dt><dd>${U.esc(d.data.reason || '–')}</dd>`;
      const plan = HR.schedule[e.id] || [], idx = HR.toDays(d.data.date) - HR.toDays(HR.WEEK_START);
      if (HR.weekIdx(d.data.date) === 0 && (plan[idx] === 'V' || plan[idx] === 'OFF')) block = '그 날은 근무표상 연차·휴무라서 재택으로 승인할 수 없습니다.';
    } else if (d.type === '증명서') {
      body = `<dt>증명서</dt><dd>${U.esc(d.data.kind)} ${d.data.copies}부</dd><dt>제출처</dt><dd>${U.esc(d.data.purpose)}</dd><dt>사유</dt><dd>${U.esc(d.data.reason || '–')}</dd>` +
        `<dt>재직 정보</dt><dd>${U.esc(HR.orgName(e.orgId))} ${e.position} · ${e.empType} · 입사 ${e.hireDate}</dd>`;
    } else if (d.type === '정보변경') {
      const val = d.data.item === '주소' ? d.data.value : U.phone(d.data.value);
      body = `<dt>변경 항목</dt><dd>${U.esc(d.data.item)}</dd><dt>변경 후 내용</dt><dd>${U.esc(val)}</dd><dt>사유</dt><dd>${U.esc(d.data.reason || '–')}</dd>`;
    } else {
      const p = HR.otProjected(d);
      body = `<dt>연장 일자</dt><dd>${d.data.date}(${U.DOW[(HR.toDays(d.data.date) + 3) % 7]})</dd><dt>시간</dt><dd>${d.data.start}–${d.data.end} (${d.data.hours}시간)</dd><dt>사유</dt><dd>${U.esc(d.data.reason || '–')}</dd>` +
        `<dt>예상 주간 근로시간</dt><dd class="${p > 52 ? 'up' : ''}">${p}시간 ${p > 52 ? '<span class="chip error">52h 초과</span>' : '<span class="hint" style="margin:0">(그 주 근무계획 + 이번 신청)</span>'}</dd>`;
      if (p > 52) block = `승인하면 그 주 근로시간이 ${p}시간이 되어 주 52시간을 넘기므로 승인할 수 없습니다.`;
    }
    const log = d.signed.map((s) => `<li>${s.result === '승인' ? '✓' : '✕'} <b>${s.role}</b> ${U.esc(U.nm(HR.emp(s.by)))} ${s.result} · ${s.at}${s.comment ? ` — “${U.esc(s.comment)}”` : ''}</li>`).join('');
    const act = isTodo(d) ? `
      <form id="actForm" novalidate>
        ${block ? `<p class="banner error" role="alert">${block}</p>` : ''}
        <div class="field"><label for="actComment">의견 <small>(반려할 때는 꼭 적어 주세요)</small></label><textarea id="actComment" rows="2" maxlength="100" placeholder="예: 일정 조정 후 다시 올려 주세요"></textarea><span class="err" id="actErr" hidden>반려 사유를 입력하세요.</span></div>
        <div class="dlg-actions"><button class="btn primary" type="button" data-act="approve"${block ? ' disabled' : ''}>${d.line[d.step].role === '인사팀' ? '최종 승인' : '승인'}</button><button class="btn" type="button" data-act="reject">반려</button></div>
      </form>` : '';
    return `<div class="flow-wrap">${flow(d)}</div><dl class="kv"><dt>기안자</dt><dd>${U.esc(U.label(e))} · ${U.esc(HR.orgName(e.orgId))} ${e.position}</dd><dt>기안일</dt><dd>${d.createdAt}</dd>${body}</dl>` +
      (log ? `<h3 class="sub-h">결재 이력</h3><ul class="log">${log}</ul>` : '') + act;
  }

  // 최종 승인된 문서를 실제 데이터에 반영한다 (이번 주 근무표, 인사정보)
  function apply(d) {
    const e = HR.emp(d.empId), plan = HR.schedule[e.id], day = (date) => HR.toDays(date) - HR.toDays(HR.WEEK_START);
    if (d.type === '재택근무' && plan && HR.weekIdx(d.data.date) === 0 && ['F8', 'F9', 'F10'].includes(plan[day(d.data.date)])) plan[day(d.data.date)] = 'R9';
    if (d.type === '휴가' && plan && d.data.kind !== '병가') {
      for (let t = HR.toDays(d.data.from); t <= HR.toDays(d.data.to); t++) { const i = t - HR.toDays(HR.WEEK_START); if (i >= 0 && i < 5 && d.data.days >= 1) plan[i] = 'V'; }
    }
    if (d.type === '정보변경' && d.data.item === '연락처') e.phone = d.data.value;
  }

  function act(d, kind, comment) {
    const step = d.line[d.step];
    d.signed.push({ role: step.role, by: me().id, at: HR.BASE_DATE, result: kind === 'approve' ? '승인' : '반려', comment: comment || '' });
    if (kind === 'reject') d.status = '반려';
    else { d.step++; if (d.step >= d.line.length) { d.status = '승인'; apply(d); } }
  }

  function draw(root, opts) {
    opts = opts || {};
    const ts = tabs();
    if (!ts.some((t) => t.key === st.tab)) st.tab = 'todo';
    const cur = ts.find((t) => t.key === st.tab);
    const rows = sorted(HR.docs.filter(cur.fn));
    const nTodo = HR.docs.filter(isTodo).length, nMine = HR.docs.filter((d) => d.empId === me().id && d.status === '진행').length;
    const nDone = HR.docs.filter((d) => d.status === '승인' && (d.empId === me().id || d.signed.some((s) => s.by === me().id))).length;
    root.innerHTML = `
      <div class="grid g-kpi">
        <div class="card kpi ${nTodo ? 'alert' : ''}"><div class="label">내가 처리할 결재</div><div class="value">${nTodo}<small>건</small></div><div class="note">${nTodo ? '아래 목록에서 문서를 눌러 처리하세요' : '처리할 결재가 없습니다'}</div></div>
        <div class="card kpi"><div class="label">내가 올린 문서 (결재 중)</div><div class="value">${nMine}<small>건</small></div></div>
        <div class="card kpi"><div class="label">승인 완료</div><div class="value">${nDone}<small>건</small></div></div>
      </div>
      <section class="card">
        <div class="tabs" role="tablist" aria-label="결재함 구분">${ts.map((t) => `<button type="button" role="tab" id="tab-${t.key}" aria-selected="${t.key === st.tab}" tabindex="${t.key === st.tab ? 0 : -1}" data-tab="${t.key}">${t.label}<span class="tcount">${HR.docs.filter(t.fn).length}</span></button>`).join('')}
          <span class="spacer"></span><a class="btn small primary" href="#/request">+ 새 신청서</a></div>
        <div class="table-wrap" role="tabpanel" aria-labelledby="tab-${st.tab}"><table><caption class="sr-only">${cur.label} 문서 목록</caption>
          <thead><tr><th>문서번호</th><th>종류</th><th>기안자</th><th>기안일</th><th>내용</th><th>결재 진행</th><th>상태</th></tr></thead>
          <tbody>${rows.map((d) => { const e = HR.emp(d.empId), c = d.status === '진행' ? d.line[d.step] : null; return `<tr class="clickable" data-open="${d.id}"><td><button type="button" class="btn link" data-open-btn="${d.id}">${d.id}</button></td><td>${d.type}</td><td>${U.esc(U.label(e))}</td><td>${d.createdAt}</td><td>${U.esc(U.docBrief(d))}</td><td>${c ? `<span class="hint" style="margin:0">${c.role} 결재 대기</span>` : '–'}</td><td>${chip(d.status)}</td></tr>`; }).join('') || `<tr><td colspan="7" class="empty">${st.tab === 'todo' ? '처리할 결재가 없습니다. 👍' : '문서가 없습니다.'}</td></tr>`}</tbody></table></div>
      </section>
      <dialog id="docDlg" aria-labelledby="docDlgT"><div class="dlg-head"><h2 id="docDlgT"></h2><button type="button" class="btn small" data-close>닫기</button></div><div class="dlg-body" id="docDlgBody"></div></dialog>`;

    const dlg = U.$('#docDlg', root);
    let openId = null;
    const open = (id, from) => {
      const d = HR.docs.find((x) => x.id === id);
      if (!d) return;
      openId = id;
      U.$('#docDlgT', root).innerHTML = `${U.esc(d.type)} 신청서 <small class="hint" style="margin:0">${d.id}</small> ${chip(d.status)}`;
      U.$('#docDlgBody', root).innerHTML = detail(d);
      if (!dlg.open) dlg.showModal();
      dlg.dataset.from = from || '';
    };
    dlg.addEventListener('close', () => { openId = null; if (location.hash.includes('doc=')) history.replaceState(null, '', '#/approvals'); const b = dlg.dataset.from && U.$(`[data-open-btn="${dlg.dataset.from}"]`, root); if (b) b.focus(); });
    dlg.addEventListener('click', (ev) => {
      if (ev.target === dlg || ev.target.closest('[data-close]')) { dlg.close(); return; }
      const b = ev.target.closest('[data-act]');
      if (!b || b.disabled) return;
      const d = HR.docs.find((x) => x.id === openId), comment = U.$('#actComment', dlg).value.trim();
      if (b.dataset.act === 'reject' && !comment) { const er = U.$('#actErr', dlg), ta = U.$('#actComment', dlg); er.hidden = false; ta.setAttribute('aria-invalid', 'true'); ta.setAttribute('aria-describedby', 'actErr'); ta.focus(); return; }
      act(d, b.dataset.act, comment);
      dlg.close();
      App.refreshChrome();
      draw(root);
      U.$('#pageTitle').focus({ preventScroll: true });
      U.toast(`${HR.emp(d.empId) ? U.nm(HR.emp(d.empId)) : ''} 님의 ${d.type} 신청을 ${b.dataset.act === 'approve' ? (d.status === '승인' ? '최종 승인' : '승인') : '반려'}했습니다.`, b.dataset.act === 'approve' ? 'ok' : '');
    });
    U.$('section.card', root).addEventListener('click', (ev) => { // #view 는 화면이 바뀌어도 남아 있으므로 매번 새로 만든 요소에만 리스너를 단다
      const t = ev.target.closest('[data-tab]');
      if (t) { st.tab = t.dataset.tab; draw(root); U.$(`#tab-${st.tab}`, root).focus(); return; }
      const r = ev.target.closest('[data-open]');
      if (r) open(r.dataset.open, r.dataset.open);
    });
    U.$('.tabs', root).addEventListener('keydown', (ev) => {
      if (ev.key !== 'ArrowRight' && ev.key !== 'ArrowLeft') return;
      const i = ts.findIndex((t) => t.key === st.tab), n = ts[(i + (ev.key === 'ArrowRight' ? 1 : ts.length - 1)) % ts.length];
      st.tab = n.key; draw(root); U.$(`#tab-${st.tab}`, root).focus();
    });
    if (opts.doc) open(opts.doc);
  }

  return {
    mount(root, params) {
      const doc = params && params.get('doc');
      if (doc) { const d = HR.docs.find((x) => x.id === doc); if (d) { const t = tabs().find((x) => x.fn(d) && x.key !== 'all'); st.tab = t ? t.key : tabs()[tabs().length - 1].key; } }
      draw(root, { doc });
    },
  };
})();
