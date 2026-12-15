/* ============================================================
 * app.js - 해시 라우터 + 공통 UI (역할별 메뉴, 보기 모드 전환, 마스킹 스위치)
 * URL 예: index.html#/payroll , index.html#/schedule?store=ST-SS
 *
 * 메뉴는 역할(roles)에 따라 걸러서 보여주고, 주소창에 직접 입력해도
 * 권한이 없는 화면이면 그 역할의 첫 화면으로 돌려보낸다.
 * (데모용 화면 분기이며 실제 권한 통제는 서버에서 해야 한다)
 * ============================================================ */
const App = (function () {
  'use strict';

  const ROLES = {
    hr: { label: '인사팀', home: 'dashboard' },
    lead: { label: '점장', home: 'home' },
    staff: { label: '직원', home: 'home' },
  };

  // label / sub 는 문자열이거나 (역할) => 문자열
  const ROUTES = [
    { key: 'home', roles: ['lead', 'staff'], label: (r) => (r === 'lead' ? '매장 홈' : '직원 홈'), sub: (r) => (r === 'lead' ? '오늘 근무자, 이번 주 점검 결과, 승인 대기를 한눈에 봅니다.' : '출퇴근, 주간 근무계획, 근무현황, 연장근무 신청을 한 화면에서 처리합니다.') },
    { key: 'dashboard', roles: ['hr'], label: '대시보드', sub: '인건비·근무·평가 현황을 한 화면에서 확인합니다.' },
    { key: 'payroll', roles: ['hr'], label: '인건비', sub: '월별 인건비를 소속·직급·고용형태별로 조회하고 내려받습니다.' },
    { key: 'schedule', roles: ['hr', 'lead'], label: '근무 스케줄', sub: (r) => (r === 'lead' ? '우리 매장의 주간 근무표를 수정하고 근로시간 위반을 바로 확인합니다.' : '매장별 주간 근무표를 수정하고 근로시간 위반을 바로 확인합니다.') },
    { key: 'review', roles: ['hr', 'lead'], label: '평가', sub: (r) => (r === 'lead' ? '우리 매장 팀원의 팀장평가 점수를 입력합니다.' : '2026 하반기 평가 진행 현황과 등급 분포를 관리합니다.') },
    { key: 'myreview', roles: ['staff'], label: '내 평가', sub: '자기평가 점수를 입력하고 진행 상태를 확인합니다.' },
    { key: 'approvals', roles: ['lead'], label: '승인함', sub: '팀원이 올린 연장근무 신청을 근로시간과 함께 보고 승인·반려합니다.' },
    { key: 'people', roles: ['hr'], label: '인사정보', sub: '입사·퇴사·발령·조직 변경을 입력하고 입력 오류를 막습니다.' },
    { key: 'checks', roles: ['hr'], label: '데이터 점검', sub: '인사·급여·근무 데이터의 오류와 확인 필요 항목을 모아 봅니다.' },
  ];
  const val = (v, role) => (typeof v === 'function' ? v(role) : v);
  const role = () => U.state.role;
  const visible = (r) => r.roles.includes(role());
  const pendingApprovals = () => {
    const me = U.me();
    return me ? HR.otRequests.filter((q) => q.status === '대기' && HR.emp(q.empId).orgId === me.orgId).length : 0;
  };

  function parseHash() {
    const [path, qs] = location.hash.replace(/^#\/?/, '').split('?');
    return { key: path || ROLES[role()].home, params: new URLSearchParams(qs || '') };
  }

  function renderNav(activeKey) {
    const badge = { checks: role() === 'hr' ? Checks.run().filter((c) => c.sev === 'error').length : 0, approvals: role() === 'lead' ? pendingApprovals() : 0 };
    U.$('#nav').innerHTML = ROUTES.filter(visible).map((r) => {
      const n = badge[r.key] || 0;
      return `<a href="#/${r.key}"${r.key === activeKey ? ' aria-current="page"' : ''}><span>${val(r.label, role())}</span>${n ? `<span class="count" aria-label="${n}건">${n}</span>` : ''}</a>`;
    }).join('');
  }

  // 화면 안에서 데이터를 고친 뒤 메뉴 배지만 갱신할 때 사용
  function refreshNav() {
    const r = ROUTES.find((x) => x.key === parseHash().key && visible(x));
    renderNav(r ? r.key : ROLES[role()].home);
  }

  function whoText() {
    const me = U.me();
    return me ? `${HR.orgName(me.orgId)} ${me.position} ${me.name}` : '인사기획 담당자';
  }

  function render(moveFocus) {
    const { key, params } = parseHash();
    let route = ROUTES.find((r) => r.key === key);
    if (!route || !visible(route)) {
      // 권한 없는 화면 → 이 역할의 첫 화면으로
      route = ROUTES.find((r) => r.key === ROLES[role()].home);
      history.replaceState(null, '', '#/' + route.key);
    }
    renderNav(route.key);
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
    window.addEventListener('hashchange', () => render(true));
    render(false);
  }

  return { init, render, refreshNav, ROUTES };
})();

document.addEventListener('DOMContentLoaded', App.init);
