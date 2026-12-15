/* ============================================================
 * checks.js - 데이터 점검 규칙
 * 화면에서 값을 고칠 때마다 다시 계산하므로 항상 최신 상태를 보여준다.
 * 결과 항목: { sev: 'error'|'warn', cat, title, detail, link }
 * ============================================================ */
const Checks = (function () {
  'use strict';

  const RULES = [
    { cat: '필수값', sev: 'error', desc: '연락처·소속·직급·입사일·기본급이 비어 있는 직원' },
    { cat: '날짜', sev: 'error', desc: '퇴사일이 입사일보다 빠른 직원' },
    { cat: '최저임금', sev: 'error', desc: '환산 시급이 최저시급 미만인 재직자' },
    { cat: '중복', sev: 'warn', desc: '이름과 연락처가 모두 같은 직원이 2명 이상' },
    { cat: '급여', sev: 'error', desc: '퇴사 월 이후에 급여가 생성된 직원' },
    { cat: '근무시간', sev: 'error', desc: '주 52시간 초과 근무 / 7일 연속 근무 (주휴일 미보장)' },
    { cat: '근무시간', sev: 'warn', desc: '정규직·계약직 주 40시간 초과 (연장근로 합의·수당 확인)' },
    { cat: '근무인원', sev: 'warn', desc: '매장 일 근무 인원 4명 미만, 오픈·마감 담당 없음' },
    { cat: '근무인원', sev: 'error', desc: '퇴사일 이후 날짜에 근무가 배정된 직원' },
    { cat: '평가', sev: 'warn', desc: '자기평가 또는 팀장평가가 아직 끝나지 않은 대상자' },
  ];

  function run() {
    const out = [];
    const add = (sev, cat, title, detail, link) => out.push({ sev, cat, title, detail, link });
    const emps = HR.employees;

    // 1) 필수값 / 날짜 / 최저임금
    const required = [['phone', '연락처'], ['orgId', '소속'], ['position', '직급'], ['hireDate', '입사일'], ['base', '기본급']];
    emps.forEach((e) => {
      const missing = required.filter(([k]) => !e[k]).map(([, l]) => l);
      if (missing.length) add('error', '필수값', `${U.label(e)} 필수 항목 누락`, `${missing.join(', ')} 값이 비어 있습니다. (${HR.orgName(e.orgId)})`, '#/people');
      if (e.leaveDate && e.hireDate && e.leaveDate < e.hireDate) add('error', '날짜', `${U.label(e)} 퇴사일이 입사일보다 빠름`, `입사 ${e.hireDate} / 퇴사 ${e.leaveDate}`, '#/people');
      if (e.base && HR.isActive(e)) {
        const hourly = HR.hourlyWage(e);
        if (hourly < HR.MIN_WAGE) add('error', '최저임금', `${U.label(e)} 최저시급 미달`, `환산 시급 ${U.won(Math.round(hourly))}원 < 최저시급 ${U.won(HR.MIN_WAGE)}원 (${HR.orgName(e.orgId)} · ${e.empType})`, '#/payroll');
      }
    });

    // 2) 중복 등록 의심 (이름 + 연락처)
    const groups = {};
    emps.forEach((e) => { if (e.phone) (groups[e.name + '|' + e.phone] = groups[e.name + '|' + e.phone] || []).push(e); });
    Object.values(groups).filter((g) => g.length > 1).forEach((g) =>
      add('warn', '중복', `${g.map((e) => U.label(e)).join(' / ')} 중복 등록 의심`, `이름과 연락처가 같은 직원이 ${g.length}명입니다. (${g.map((e) => HR.orgName(e.orgId)).join(', ')})`, '#/people'));

    // 3) 퇴사 후 급여 지급
    emps.filter((e) => e.leaveDate).forEach((e) => {
      const after = HR.payroll.filter((p) => p.empId === e.id && p.month > e.leaveDate.slice(0, 7));
      if (after.length) add('error', '급여', `${U.label(e)} 퇴사 후 급여 지급`, `퇴사일 ${e.leaveDate} 이후 ${after.map((p) => U.monthLabel(p.month)).join('·')} 급여 ${U.won(after.reduce((s, p) => s + p.gross, 0))}원이 생성되었습니다.`, '#/payroll');
    });

    // 4) 근무 스케줄
    Object.keys(HR.schedule).forEach((id) => {
      const e = HR.emp(id);
      if (!e) return;
      const st = HR.weekStats(id);
      if (st.hours > 52) add('error', '근무시간', `${U.label(e)} 주 ${st.hours}시간 근무 (52시간 초과)`, `${HR.orgName(e.orgId)} · 이번 주 근무 ${st.workDays}일`, '#/schedule?store=' + e.orgId);
      else if (st.hours > 40 && e.empType !== '파트타이머') add('warn', '근무시간', `${U.label(e)} 주 ${st.hours}시간 근무 (40시간 초과)`, `연장근로 사전 합의·수당 지급 여부를 확인하세요. (${HR.orgName(e.orgId)})`, '#/schedule?store=' + e.orgId);
      if (st.maxStreak >= 7) add('error', '근무시간', `${U.label(e)} 7일 연속 근무`, `주 1회 유급휴일이 보장되지 않습니다. (${HR.orgName(e.orgId)})`, '#/schedule?store=' + e.orgId);
      if (e.leaveDate) {
        HR.schedule[id].forEach((c, d) => {
          const date = HR.fromDays(HR.toDays(HR.WEEK_START) + d);
          if (c !== 'OFF' && date > e.leaveDate) add('error', '근무인원', `${U.label(e)} 퇴사 후 근무 배정`, `퇴사일 ${e.leaveDate} 이후인 ${U.md(date)}(${U.DOW[d]})에 근무가 배정되어 있습니다.`, '#/schedule?store=' + e.orgId);
        });
      }
    });
    HR.ORGS.filter((o) => o.type === '매장').forEach((o) => {
      const ids = Object.keys(HR.schedule).filter((id) => HR.emp(id) && HR.emp(id).orgId === o.id);
      if (!ids.length) return; // 근무자가 없는 매장(조직 이동 후 등)은 점검하지 않는다
      for (let d = 0; d < 7; d++) {
        const codes = ids.map((id) => HR.schedule[id][d]);
        const total = codes.filter((c) => c !== 'OFF').length;
        const opens = codes.filter((c) => c === 'O').length;
        const closes = codes.filter((c) => c === 'C').length;
        const problems = [];
        if (total < 4) problems.push(`근무 ${total}명`);
        if (!opens) problems.push('오픈 담당 없음');
        if (!closes) problems.push('마감 담당 없음');
        if (problems.length) add('warn', '근무인원', `${o.name} ${U.DOW[d]}요일 인원 부족`, problems.join(' · ') + ' (기준: 4명 이상, 오픈·마감 각 1명 이상)', '#/schedule?store=' + o.id);
      }
    });

    // 5) 평가 미완료
    const pendingSelf = HR.evals.filter((v) => v.self === null).length;
    const pendingMgr = HR.evals.filter((v) => v.self !== null && v.mgr === null).length;
    if (pendingSelf + pendingMgr) add('warn', '평가', `평가 미완료 ${pendingSelf + pendingMgr}명`, `자기평가 대기 ${pendingSelf}명 · 팀장평가 대기 ${pendingMgr}명`, '#/review');

    // 오류 먼저, 같은 심각도 안에서는 분류 순
    return out.sort((a, b) => (a.sev === b.sev ? a.cat.localeCompare(b.cat, 'ko') : a.sev === 'error' ? -1 : 1));
  }

  return { run, RULES };
})();
