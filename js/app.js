/* ============================================================
 * app.js - 해시 라우터 + 공통 UI
 *   · 왼쪽 메뉴 트리(그룹 접기, ★ 자주 쓰는 메뉴)
 *   · 상단 통합검색 (@직원 $조직 #메뉴, 비우면 자주 쓰는/최근 메뉴)
 *   · 알림 종 (안 읽은 개수는 빨간 배지, 누르면 읽음 처리 후 해당 화면으로 이동)
 *   · 보기 모드(인사팀·팀장·사원) 전환, 개인정보 마스킹 스위치
 * URL 예: index.html#/payroll , index.html#/approvals?doc=DOC-2026-0001
 *
 * 메뉴는 역할(roles)에 따라 걸러서 보여주고, 주소창에 직접 입력해도
 * 권한이 없는 화면이면 그 역할의 첫 화면으로 돌려보낸다.
 * (데모용 화면 분기이며 실제 권한 통제는 서버에서 해야 한다)
 * ============================================================ */
const App = (function () {
  'use strict';

  const ROLES = {
    hr: { label: '인사팀', home: 'dashboard' },
    lead: { label: '팀장', home: 'home' },
    staff: { label: '사원', home: 'home' },
  };
  const ALL = ['hr', 'lead', 'staff'];

  const myPending = () => { const me = U.actor(); return HR.docs.filter((d) => d.status === '진행' && d.line[d.step] && d.line[d.step].empId === me.id).length; };
  const myOpen = () => { const me = U.actor(); return HR.docs.filter((d) => d.status === '진행' && d.empId === me.id).length; };

  // label / sub 는 문자열이거나 (역할) => 문자열. group 이 없으면 최상위 메뉴
  const ROUTES = [
    { key: 'home', roles: ['lead', 'staff'], label: '홈', kw: '메인 대시보드 출퇴근',
      sub: (r) => {
        const me = U.actor();
        if (r === 'lead') { const crew = HR.employees.filter((e) => e.orgId === me.orgId && HR.isActive(e)); return `${HR.orgName(me.orgId)} ${crew.length}명 · 결재 대기 ${myPending()}건 · 팀 평가 ${HR.evals.filter((v) => HR.emp(v.empId).orgId === me.orgId && v.mgr !== null).length}/${HR.evals.filter((v) => HR.emp(v.empId).orgId === me.orgId).length}명 완료`; }
        return `${U.nm(me)}님, 이번 주 ${HR.weekStats(me.id).hours}시간 근무 예정이고 결재 진행 중인 문서는 ${myOpen()}건입니다.`;
      } },
    { key: 'dashboard', roles: ['hr'], label: '대시보드', kw: '홈 메인 인건비',
      sub: () => {
        const cur = HR.MONTHS[HR.MONTHS.length - 1], prev = HR.MONTHS[HR.MONTHS.length - 2];
        const a = HR.payrollTotals(cur).total, b = HR.payrollTotals(prev).total, errs = Checks.run().filter((c) => c.sev === 'error').length;
        return `${U.monthLabel(cur)} 총 인건비 ${U.eok(a)}(전월 대비 ${U.signed(Number((((a - b) / b) * 100).toFixed(1)), '%')}) · 확인이 필요한 오류 ${errs}건`;
      } },
    { key: 'approvals', group: '전자결재', roles: ALL, label: '결재함', kw: '결재 승인 반려 문서', sub: '내가 처리할 결재와 내가 올린 문서의 진행 상태를 봅니다.' },
    { key: 'request', group: '전자결재', roles: ALL, label: '신청서', kw: '휴가 연차 연장근무 근태 정정 재택 증명서 인사정보 변경 신청 기안', sub: '휴가·연장근무·근태 정정·재택·증명서·인사정보 변경을 신청하면 결재선이 자동으로 정해집니다.' },
    { key: 'myinfo', group: '나의 인사', roles: ALL, label: '내 인사정보', kw: '인사카드 근속 소속 잔여연차', sub: '내 인사카드와 인사 이력, 연차 현황을 확인합니다.' },
    { key: 'payslip', group: '나의 인사', roles: ALL, label: '급여명세서', kw: '급여 월급 명세 공제', sub: '월별 지급·공제 내역과 실수령액을 확인합니다.' },
    { key: 'myreview', group: '나의 인사', roles: ['lead', 'staff'], label: '내 평가', kw: '자기평가 평가', sub: '자기평가 점수를 입력하고 진행 상태를 확인합니다.' },
    { key: 'roster', group: '조직·근무', roles: ['hr', 'lead'], label: '직원명부', kw: '직원 조회 명단 검색 보고서', sub: (r) => (r === 'lead' ? '우리 팀 구성원을 조건으로 찾아 조회·내려받습니다.' : '검색 조건을 정하고 직원 명부를 조회·내려받습니다.') },
    { key: 'schedule', group: '조직·근무', roles: ['hr', 'lead'], label: '근무 스케줄', kw: '근무표 시프트 재택', sub: (r) => (r === 'lead' ? '우리 팀의 주간 근무표를 수정하고 근로시간 위반을 바로 확인합니다.' : '조직별 주간 근무표를 수정하고 근로시간 위반을 바로 확인합니다.') },
    { key: 'review', group: '조직·근무', roles: ['hr', 'lead'], label: '평가 관리', kw: '평가 등급 팀장평가', sub: (r) => (r === 'lead' ? '우리 팀원의 팀장평가 점수를 입력합니다.' : '2026 하반기 평가 진행 현황과 등급 분포를 관리합니다.') },
    { key: 'payroll', group: '인사 운영', roles: ['hr'], label: '인건비', kw: '급여 인건비 조회', sub: '월별 인건비를 소속·직급·고용형태별로 조회하고 내려받습니다.' },
    { key: 'people', group: '인사 운영', roles: ['hr'], label: '입사·퇴사·발령', kw: '입사 퇴사 발령 조직변경 인사정보', sub: '입사·퇴사·발령·조직 변경을 입력하고 입력 오류를 막습니다.' },
    { key: 'bulk', group: '인사 운영', roles: ['hr'], label: '인사 일괄 입력', kw: '일괄 입사 퇴사 발령 엑셀 붙여넣기', sub: '여러 명의 입사·퇴사·발령을 표에 붙여넣고 행별 오류를 확인한 뒤 한 번에 저장합니다.' },
    { key: 'checks', group: '인사 운영', roles: ['hr'], label: '데이터 점검', kw: '오류 점검 검증', sub: '인사·급여·근무 데이터의 오류와 확인 필요 항목을 모아 봅니다.' },
  ];
  const GROUPS = ['전자결재', '나의 인사', '조직·근무', '인사 운영'];
  const ICONS = { home: '🏠', dashboard: '📊', approvals: '✍️', request: '📝', myinfo: '🪪', payslip: '💰', myreview: '🎯', roster: '👥', schedule: '🗓️', review: '🏅', payroll: '💵', people: '🔄', bulk: '🧾', checks: '🔎' };
  ROUTES.forEach((r) => { r.icon = ICONS[r.key] || '📄'; });
  const val = (v, role) => (typeof v === 'function' ? v(role) : v);
  const role = () => U.state.role;
  const visible = (r) => r.roles.includes(role());
  const byKey = (k) => ROUTES.find((r) => r.key === k);
  const openGroups = new Set(GROUPS);

  const favKeys = () => U.store.get('fav', ['approvals', 'request', 'payslip']).filter((k) => byKey(k) && visible(byKey(k)));
  const recentKeys = () => U.store.get('recent', []).filter((k) => byKey(k) && visible(byKey(k)));
  function toggleFav(key) {
    const all = U.store.get('fav', ['approvals', 'request', 'payslip']);
    U.store.set('fav', all.includes(key) ? all.filter((k) => k !== key) : all.concat(key));
  }

  function parseHash() {
    const [path, qs] = location.hash.replace(/^#\/?/, '').split('?');
    return { key: path || ROLES[role()].home, params: new URLSearchParams(qs || '') };
  }
  const currentKey = () => { const r = byKey(parseHash().key); return r && visible(r) ? r.key : ROLES[role()].home; };

  /* ---------------- 왼쪽 메뉴 트리 ---------------- */
  function renderNav(activeKey) {
    const badge = { approvals: myPending(), checks: role() === 'hr' ? Checks.run().filter((c) => c.sev === 'error').length : 0 };
    const item = (r) => {
      const n = badge[r.key] || 0, label = val(r.label, role());
      return `<div class="nav-item"><a href="#/${r.key}"${r.key === activeKey ? ' aria-current="page"' : ''}><span>${label}</span>${n ? `<span class="count" aria-label="${n}건">${n}</span>` : ''}</a></div>`;
    };
    const vis = ROUTES.filter(visible);
    let html = '';
    html += vis.filter((r) => !r.group).map(item).join('');
    html += GROUPS.filter((g) => vis.some((r) => r.group === g)).map((g) => {
      const open = openGroups.has(g), rows = vis.filter((r) => r.group === g);
      const hasBadge = rows.some((r) => badge[r.key]);
      return `<div class="nav-group"><button type="button" class="nav-gh" data-group="${g}" aria-expanded="${open}"><span>${g}</span>${!open && hasBadge ? '<i class="gdot" aria-hidden="true"></i>' : ''}<span class="chev" aria-hidden="true">${open ? '▾' : '▸'}</span></button>` +
        `<div class="nav-gb"${open ? '' : ' hidden'}>${rows.map(item).join('')}</div></div>`;
    }).join('');
    U.$('#nav').innerHTML = html;
  }

  // 화면 안에서 데이터를 고친 뒤 메뉴 배지·알림·상단 정보를 다시 그릴 때 사용
  function refreshChrome() {
    renderNav(currentKey());
    renderBell();
    U.$('#whoami').textContent = whoText();
  }

  function whoText() {
    const me = U.actor();
    return `${HR.orgName(me.orgId)} ${me.position} ${U.nm(me)}`;
  }

  /* ---------------- 알림 종 ---------------- */
  const relDate = (d) => { const n = HR.toDays(HR.BASE_DATE) - HR.toDays(d); return n <= 0 ? '오늘' : n === 1 ? '어제' : n < 8 ? n + '일 전' : U.md(d); };
  function renderBell() {
    const n = Notify.unreadCount(), badge = U.$('#bellBadge');
    badge.textContent = n > 99 ? '99+' : String(n);
    badge.hidden = n === 0;
    U.$('#bell').setAttribute('aria-label', n ? `알림 ${n}건 안 읽음` : '알림 (안 읽은 알림 없음)');
    if (!U.$('#notiPanel').hidden) renderNotiPanel();
  }
  function renderNotiPanel() {
    const items = Notify.list(), n = items.filter((i) => i.unread).length;
    U.$('#notiPanel').innerHTML = `<div class="noti-head"><b>알림</b><span class="hint" style="margin:0">${n ? `안 읽음 ${n}건` : '모두 읽었습니다'}</span><button type="button" class="btn link" data-readall${n ? '' : ' disabled'}>모두 읽음</button></div>` +
      `<ul class="noti-items">${items.map((i) => `<li><button type="button" class="noti-row ${i.kind}${i.unread ? ' unread' : ''}" data-noti="${U.esc(i.id)}" data-link="${U.esc(i.link)}"><span class="ico" aria-hidden="true">${i.icon}</span><span class="tx"><b>${U.esc(i.title)}</b><span>${U.esc(i.text)}</span></span><span class="when">${relDate(i.date)}${i.unread ? '<i class="udot" aria-label="안 읽음"></i>' : ''}</span></button></li>`).join('') || '<li class="empty">새 알림이 없습니다.</li>'}</ul>`;
  }
  function setPanel(open) {
    const panel = U.$('#notiPanel');
    panel.hidden = !open;
    U.$('#bell').setAttribute('aria-expanded', String(open));
    if (open) { closeSearch(); setApps(false); renderNotiPanel(); }
  }

  /* ---------------- 앱 메뉴 (즐겨찾기 + 전체 메뉴, 구글 앱 메뉴처럼 3열 아이콘) ---------------- */
  let appsEdit = false;
  function renderApps() {
    const favs = favKeys(), vis = ROUTES.filter(visible);
    const tile = (r) => {
      const on = favs.includes(r.key), label = val(r.label, role());
      if (appsEdit) return `<button type="button" class="tile edit${on ? ' on' : ''}" data-togfav="${r.key}" aria-pressed="${on}" aria-label="${label} 즐겨찾기 ${on ? '해제' : '추가'}"><span class="ti">${r.icon}</span><span>${label}</span><i class="tmark" aria-hidden="true">${on ? '−' : '+'}</i></button>`;
      return `<a class="tile" href="#/${r.key}" data-go><span class="ti">${r.icon}</span><span>${label}</span></a>`;
    };
    const favTiles = favs.map((k) => byKey(k));
    U.$('#appsPanel').innerHTML = `<section class="apps-fav"><div class="apps-head"><h2>내 즐겨찾기</h2><button type="button" class="pen" data-edit aria-pressed="${appsEdit}" aria-label="${appsEdit ? '편집 완료' : '즐겨찾기 편집'}" title="${appsEdit ? '완료' : '편집'}">${appsEdit ? '완료' : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16zM14 6l4 4"/></svg>'}</button></div>` +
      `<div class="tiles">${favTiles.map(tile).join('') || '<p class="hint" style="grid-column:1/-1;margin:6px 0">연필 버튼을 눌러 자주 쓰는 메뉴를 추가하세요.</p>'}</div></section>` +
      `<section class="apps-all"><h3>${appsEdit ? '추가할 메뉴' : '전체 메뉴'}</h3>` +
      [''].concat(GROUPS).map((g) => { const rows = vis.filter((r) => (r.group || '') === g); return rows.length ? `${g ? `<div class="apps-grp">${g}</div>` : ''}<div class="tiles">${rows.map(tile).join('')}</div>` : ''; }).join('') + '</section>';
  }
  function setApps(open) {
    const p = U.$('#appsPanel');
    p.hidden = !open;
    U.$('#appsBtn').setAttribute('aria-expanded', String(open));
    if (open) { closeSearch(); const n = U.$('#notiPanel'); if (!n.hidden) { n.hidden = true; U.$('#bell').setAttribute('aria-expanded', 'false'); } appsEdit = false; renderApps(); }
  }

  /* ---------------- 통합검색 ---------------- */
  let gsActive = -1;
  const closeSearch = () => { U.$('#gsPanel').hidden = true; U.$('#gs').setAttribute('aria-expanded', 'false'); gsActive = -1; };
  function searchGroups(raw) {
    let q = raw.trim(), mode = 'all';
    if (/^[@$#]/.test(q)) { mode = q[0]; q = q.slice(1).trim(); }
    const ql = q.toLowerCase();
    const menuItem = (r) => ({ label: val(r.label, role()), sub: r.group || '메뉴', href: '#/' + r.key });
    const groups = [];
    if (!raw.trim()) {
      const favs = favKeys().map(byKey).map(menuItem), recent = recentKeys().map(byKey).map(menuItem);
      if (favs.length) groups.push({ title: '자주 쓰는 메뉴', items: favs });
      if (recent.length) groups.push({ title: '최근 본 메뉴', items: recent });
      groups.push({ title: '검색 방법', hint: true, items: [{ label: '@홍길동', sub: '직원(이름·사번)' }, { label: '$인사기획팀', sub: '조직' }, { label: '#급여', sub: '메뉴' }] });
      return groups;
    }
    if (mode === 'all' || mode === '#') {
      const m = ROUTES.filter(visible).filter((r) => !ql || (val(r.label, role()) + ' ' + (r.group || '') + ' ' + (r.kw || '')).toLowerCase().includes(ql)).map(menuItem);
      if (m.length) groups.push({ title: '메뉴', items: m.slice(0, 6) });
    }
    const canRoster = visible(byKey('roster'));
    if ((mode === 'all' || mode === '$') && canRoster) {
      const o = HR.ORGS.filter((x) => (role() === 'hr' || x.id === U.me().orgId) && (!ql || x.name.toLowerCase().includes(ql)))
        .map((x) => ({ label: x.name, sub: x.type + ' · ' + HR.employees.filter((e) => e.orgId === x.id && HR.isActive(e)).length + '명', href: '#/roster?org=' + x.id }));
      if (o.length) groups.push({ title: '조직', items: o.slice(0, 5) });
    }
    if ((mode === 'all' || mode === '@') && (mode === '@' || ql)) {
      const emps = HR.employees.filter((e) => U.canSee(e) && (!ql || e.name.toLowerCase().includes(ql) || e.id.toLowerCase().includes(ql)))
        .map((e) => ({ label: U.nm(e), sub: `${e.id} · ${HR.orgName(e.orgId)} ${e.position}`, href: canRoster ? '#/roster?q=' + e.id : '#/myinfo' }));
      if (emps.length) groups.push({ title: '직원', items: emps.slice(0, 6) });
    }
    return groups;
  }
  function renderSearch() {
    const panel = U.$('#gsPanel'), groups = searchGroups(U.$('#gs').value);
    let idx = 0;
    panel.innerHTML = groups.map((g) => `<div class="gs-group"><div class="gs-title">${g.title}</div>` + g.items.map((i) => {
      if (g.hint) return `<div class="gs-hint"><code>${U.esc(i.label)}</code><span>${U.esc(i.sub)}</span></div>`;
      return `<a href="${U.esc(i.href)}" role="option" id="gsopt${idx}" data-i="${idx++}"><b>${U.esc(i.label)}</b><span>${U.esc(i.sub)}</span></a>`;
    }).join('') + '</div>').join('') || '<div class="gs-empty">검색 결과가 없습니다. 메뉴 이름이나 직원·조직 이름으로 찾아보세요.</div>';
    panel.hidden = false;
    gsActive = -1;
    U.$('#gs').setAttribute('aria-expanded', 'true');
  }
  function moveActive(delta) {
    const opts = U.$$('#gsPanel [role=option]');
    if (!opts.length) return;
    gsActive = (gsActive + delta + opts.length) % opts.length;
    opts.forEach((o, i) => o.classList.toggle('active', i === gsActive));
    opts[gsActive].scrollIntoView({ block: 'nearest' });
    U.$('#gs').setAttribute('aria-activedescendant', opts[gsActive].id);
  }

  /* ---------------- 화면 그리기 ---------------- */
  function render(moveFocus) {
    const { key, params } = parseHash();
    let route = ROUTES.find((r) => r.key === key);
    if (!route || !visible(route)) {
      // 권한 없는 화면 → 이 역할의 첫 화면으로
      route = byKey(ROLES[role()].home);
      history.replaceState(null, '', '#/' + route.key);
    }
    if (route.key !== ROLES[role()].home) U.store.set('recent', [route.key].concat(U.store.get('recent', []).filter((k) => k !== route.key)).slice(0, 5));
    renderNav(route.key);
    renderBell();
    setPanel(false);
    setApps(false);
    closeSearch();
    U.$('#pageTitle').textContent = val(route.label, role());
    U.$('#pageSub').textContent = val(route.sub, role());
    U.$('#whoami').textContent = whoText();
    document.title = `${val(route.label, role())} · HR System`;
    const view = U.$('#view');
    view.innerHTML = '';
    Pages[route.key].mount(view, params);
    if (moveFocus) {
      window.scrollTo(0, 0);
      U.$('#pageTitle').focus({ preventScroll: true }); // 화면 전환을 스크린리더에 알림
    }
  }

  function setRole(next) {
    U.state.role = next;
    U.$('#roleSelect').value = next;
    const target = '#/' + ROLES[next].home;
    U.toast(`보기 모드: ${ROLES[next].label} — ${whoText()}`);
    if (location.hash === target) render(true);
    else location.hash = target; // hashchange 가 다시 그려 준다
  }

  function init() {
    U.$('#baseDate').textContent = `기준일 ${HR.BASE_DATE}`;
    U.$('#roleSelect').innerHTML = Object.keys(ROLES).map((k) => `<option value="${k}">${ROLES[k].label}</option>`).join('');
    U.$('#roleSelect').addEventListener('change', (ev) => setRole(ev.target.value));
    const toggle = U.$('#maskToggle');
    toggle.addEventListener('change', () => {
      U.state.masked = toggle.checked;
      U.toast(toggle.checked ? '개인정보 마스킹을 켰습니다.' : '개인정보 마스킹을 껐습니다. 화면 공유 시 주의하세요.');
      render(false);
    });

    // 메뉴 트리: 그룹 접기
    U.$('#nav').addEventListener('click', (ev) => {
      const grp = ev.target.closest('[data-group]');
      if (grp) { const g = grp.dataset.group; if (openGroups.has(g)) openGroups.delete(g); else openGroups.add(g); renderNav(currentKey()); const again = U.$(`[data-group="${g}"]`); if (again) again.focus(); }
    });

    // 앱 메뉴
    U.$('#appsBtn').addEventListener('click', (ev) => { ev.stopPropagation(); setApps(U.$('#appsPanel').hidden); });
    U.$('#appsPanel').addEventListener('click', (ev) => {
      ev.stopPropagation();
      if (ev.target.closest('[data-edit]')) { appsEdit = !appsEdit; renderApps(); const b = U.$('[data-edit]'); if (b) b.focus(); return; }
      const t = ev.target.closest('[data-togfav]');
      if (t) { toggleFav(t.dataset.togfav); renderApps(); const again = U.$(`[data-togfav="${t.dataset.togfav}"]`); if (again) again.focus(); return; }
      if (ev.target.closest('[data-go]')) setApps(false);
    });

    // 알림
    U.$('#bell').addEventListener('click', (ev) => { ev.stopPropagation(); setPanel(U.$('#notiPanel').hidden); });
    U.$('#notiPanel').addEventListener('click', (ev) => {
      ev.stopPropagation();
      if (ev.target.closest('[data-readall]')) { Notify.markAll(); renderBell(); renderNotiPanel(); return; }
      const row = ev.target.closest('[data-noti]');
      if (!row) return;
      Notify.markRead(row.dataset.noti);
      const link = row.dataset.link;
      setPanel(false);
      if (location.hash === link) render(true); else location.hash = link;
      renderBell();
    });

    // 통합검색
    const gs = U.$('#gs'), panel = U.$('#gsPanel');
    gs.addEventListener('focus', () => { setPanel(false); renderSearch(); });
    gs.addEventListener('input', renderSearch);
    gs.addEventListener('keydown', (ev) => {
      if (ev.key === 'ArrowDown') { ev.preventDefault(); if (panel.hidden) renderSearch(); moveActive(1); }
      else if (ev.key === 'ArrowUp') { ev.preventDefault(); moveActive(-1); }
      else if (ev.key === 'Enter') { const opts = U.$$('#gsPanel [role=option]'), t = opts[gsActive] || opts[0]; if (t) { ev.preventDefault(); location.hash = t.getAttribute('href'); gs.value = ''; gs.blur(); closeSearch(); } }
      else if (ev.key === 'Escape') { closeSearch(); gs.blur(); }
    });
    panel.addEventListener('mousedown', (ev) => ev.preventDefault()); // 항목을 누를 때 입력창 포커스가 먼저 빠지지 않게
    panel.addEventListener('click', (ev) => { if (ev.target.closest('a')) { gs.value = ''; closeSearch(); } });
    document.addEventListener('click', (ev) => {
      if (!ev.target.closest('.gsearch')) closeSearch();
      if (!ev.target.closest('.bell-wrap')) setPanel(false);
      if (!ev.target.closest('.apps-wrap')) setApps(false);
    });
    document.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape' && !U.$('#notiPanel').hidden) { setPanel(false); U.$('#bell').focus(); }
      if (ev.key === 'Escape' && !U.$('#appsPanel').hidden) { setApps(false); U.$('#appsBtn').focus(); }
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName);
      if ((ev.key === '/' && !typing) || ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'k')) { ev.preventDefault(); gs.focus(); }
    });
    gs.addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== gs) closeSearch(); }, 120));

    window.addEventListener('hashchange', () => render(true));
    render(false);
  }

  return { init, render, refreshChrome, refreshNav: refreshChrome, ROUTES };
})();

document.addEventListener('DOMContentLoaded', App.init);
