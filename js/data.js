/* ============================================================
 * data.js - 더미 데이터 생성
 * 실제 개인정보는 하나도 없고, 시드 고정 난수로 매번 같은 데이터를 만든다.
 * 점검 화면을 보여주기 위해 일부러 오류 데이터("PLANT")를 몇 건 심어 두었다.
 * ============================================================ */
(function () {
  'use strict';

  const BASE_DATE = '2026-12-15'; // 데모 기준일 (고정)
  const WEEK_START = '2026-12-14'; // 근무표 대상 주(월요일)
  const MONTHS = ['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12'];
  const MIN_WAGE = 10320; // 최저시급(데모 값)
  const WEEKS_PER_MONTH = 4.345;

  /* ---------- 난수 / 날짜 도구 ---------- */
  function mulberry32(seed) {
    return function () {
      seed |= 0;
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const rand = mulberry32(20261215);
  const int = (a, b) => a + Math.floor(rand() * (b - a + 1));
  const pick = (arr) => arr[Math.floor(rand() * arr.length)];
  const gauss = () => (rand() + rand() + rand() + rand() - 2) / 0.58; // 대략 표준정규

  const toDays = (s) => Math.floor(Date.parse(s + 'T00:00:00Z') / 86400000);
  const fromDays = (n) => new Date(n * 86400000).toISOString().slice(0, 10);
  const randomDate = (a, b) => fromDays(int(toDays(a), toDays(b)));
  const monthStart = (ym) => ym + '-01';
  const monthEnd = (ym) => {
    const [y, m] = ym.split('-').map(Number);
    return fromDays(Date.UTC(y, m, 1) / 86400000 - 1);
  };
  const daysInMonth = (ym) => Number(monthEnd(ym).slice(8));

  /* ---------- 조직 ---------- */
  const ORGS = [
    { id: 'HQ-PS', name: '인사기획팀', type: '본사' },
    { id: 'HQ-FN', name: '재무팀', type: '본사' },
    { id: 'HQ-ST', name: '리테일전략팀', type: '본사' },
    { id: 'HQ-OP', name: '운영지원팀', type: '본사' },
    { id: 'HQ-IT', name: 'IT팀', type: '본사' },
    { id: 'ST-HD', name: '홍대점', type: '매장' },
    { id: 'ST-GN', name: '강남점', type: '매장' },
    { id: 'ST-SS', name: '성수점', type: '매장' },
    { id: 'ST-YD', name: '여의도점', type: '매장' },
    { id: 'ST-CT', name: '센텀시티점', type: '매장' },
    { id: 'ST-DS', name: '동성로점', type: '매장' },
  ];
  const POSITIONS = ['사원', '선임', '매니저', '팀장', '점장'];
  const EMP_TYPES = ['정규직', '계약직', '파트타이머'];

  /* ---------- 직원 ---------- */
  const SUR = '김이박최정강조윤장임한오서신권황안송류홍'.split('');
  const GIV = ['민준', '서연', '지후', '하윤', '도윤', '서윤', '예준', '지우', '주원', '수아', '현우', '지민', '건우', '채원', '선우', '유진', '준서', '다은', '시우', '소율', '태양', '나연', '승현', '가온', '재윤', '은서', '동혁', '보라', '성민', '이든'];
  const usedNames = new Set();
  const newName = () => {
    let n;
    do { n = pick(SUR) + pick(GIV); } while (usedNames.has(n));
    usedNames.add(n);
    return n;
  };
  const newPhone = () => `010-${int(1000, 9999)}-${int(1000, 9999)}`;

  const BASE_PAY = { 팀장: 6200000, 점장: 4700000, 매니저: 4100000, 선임: 3700000, 사원: 3000000 };
  const paidHoursPerMonth = (weeklyHours) => weeklyHours * (weeklyHours >= 15 ? 1.2 : 1) * WEEKS_PER_MONTH; // 주휴 포함

  const employees = [];
  let seq = 0;
  function addEmp(orgId, position, empType, opts) {
    opts = opts || {};
    const weeklyHours = empType === '파트타이머' ? 20 : 40;
    let base;
    if (empType === '파트타이머') {
      const hourly = opts.hourly || 11000 + int(0, 4) * 100;
      base = Math.round((hourly * paidHoursPerMonth(weeklyHours)) / 10) * 10;
    } else if (empType === '계약직') {
      base = 2900000 + int(0, 4) * 50000;
    } else {
      base = BASE_PAY[position] + int(0, 6) * (position === '사원' ? 50000 : 100000);
    }
    const senior = position === '팀장' || position === '점장';
    const e = {
      id: 'E' + String(++seq).padStart(4, '0'),
      name: opts.name || newName(),
      orgId, position, empType, weeklyHours, base,
      hireDate: opts.hireDate || (senior ? randomDate('2019-03-01', '2022-12-31') : randomDate('2020-01-01', '2026-08-31')),
      leaveDate: opts.leaveDate || null,
      phone: opts.phone !== undefined ? opts.phone : newPhone(),
    };
    employees.push(e);
    return e;
  }

  // 본사
  [['HQ-PS', ['팀장', '선임', '사원']], ['HQ-FN', ['팀장', '매니저', '사원']], ['HQ-ST', ['팀장', '매니저', '선임', '사원']], ['HQ-OP', ['팀장', '선임', '사원']], ['HQ-IT', ['팀장', '선임', '사원']]].forEach(([org, ps]) => ps.forEach((p) => addEmp(org, p, '정규직')));
  addEmp('HQ-PS', '사원', '계약직');

  // 매장 (점장1 / 매니저1 / 사원3 / 파트타이머3)
  const storeStaff = {};
  ORGS.filter((o) => o.type === '매장').forEach((o) => {
    const list = (storeStaff[o.id] = []);
    list.push(addEmp(o.id, '점장', '정규직'));
    list.push(addEmp(o.id, '매니저', '정규직'));
    for (let i = 0; i < 3; i++) list.push(addEmp(o.id, '사원', '정규직'));
    for (let i = 0; i < 3; i++) list.push(addEmp(o.id, '사원', '파트타이머'));
  });

  // 최근 입·퇴사 (정상 데이터)
  const gnNew = storeStaff['ST-GN'][2]; gnNew.hireDate = '2026-12-01';
  storeStaff['ST-YD'][3].hireDate = '2026-11-02';
  const hdLeaver = storeStaff['ST-HD'][6]; hdLeaver.leaveDate = '2026-11-30';

  /* ---------- PLANT: 일부러 심은 오류 데이터 (점검 화면용) ---------- */
  // 1) 퇴사했는데 퇴사 이후 급여가 계속 지급됨
  const ssLeaver = storeStaff['ST-SS'][4]; ssLeaver.leaveDate = '2026-10-31';
  // 2) 연락처 누락
  storeStaff['ST-DS'][2].phone = '';
  // 3) 최저시급 미달 파트타이머
  const lowWage = storeStaff['ST-CT'][5];
  lowWage.base = Math.round((9800 * paidHoursPerMonth(lowWage.weeklyHours)) / 10) * 10;
  // 4) 같은 이름+연락처로 이중 등록된 의심 건
  const dupSrc = storeStaff['ST-CT'][3];
  employees.push({ ...dupSrc, id: 'E' + String(++seq).padStart(4, '0'), orgId: 'ST-YD', hireDate: '2026-11-10' });

  /* ---------- 급여 ---------- */
  const payroll = [];
  const otFactor = { '2026-07': 1.0, '2026-08': 0.9, '2026-09': 1.0, '2026-10': 1.15, '2026-11': 1.35, '2026-12': 1.6 }; // 연말 시즌 연장근로 증가
  const orgOf = (id) => ORGS.find((o) => o.id === id);

  employees.forEach((e) => {
    const isPT = e.empType === '파트타이머';
    const hourly = e.base / paidHoursPerMonth(e.weeklyHours);
    MONTHS.forEach((m) => {
      const ms = monthStart(m), me = monthEnd(m);
      const leftEarlier = e.leaveDate && e.leaveDate < ms;
      const planted = e.id === ssLeaver.id; // 퇴사 후에도 지급(오류)
      if (e.hireDate > me) return;
      if (leftEarlier && !planted) return;

      let ratio = 1;
      const dim = daysInMonth(m);
      if (e.hireDate >= ms) ratio = (dim - Number(e.hireDate.slice(8)) + 1) / dim;
      if (e.leaveDate && e.leaveDate >= ms && e.leaveDate <= me) ratio = Math.min(ratio, Number(e.leaveDate.slice(8)) / dim);

      const base = Math.round((e.base * ratio) / 10) * 10;
      const fixedOT = e.position === '팀장' || e.position === '점장'; // 포괄임금: 별도 연장수당 없음
      const baseHours = isPT ? int(0, 4) : orgOf(e.orgId).type === '매장' ? int(2, 20) : int(0, 22);
      const otHours = fixedOT ? 0 : Math.round(baseHours * otFactor[m]);
      const ot = Math.round((hourly * 1.5 * otHours) / 10) * 10;
      let allowance = 0;
      if (e.weeklyHours >= 35) allowance += Math.round(200000 * ratio); // 식대
      if (e.position === '팀장') allowance += 400000;
      if (e.position === '점장') allowance += 300000;
      const gross = base + ot + allowance;
      const insurance = Math.round(((base + ot) * 0.1065) / 10) * 10; // 회사부담 4대보험(근사치)
      payroll.push({ empId: e.id, month: m, base, ot, otHours, allowance, gross, insurance, total: gross + insurance });
    });
  });

  /* ---------- 근무 스케줄 (이번 주) ---------- */
  const SHIFTS = {
    O: { label: '오픈', time: '10:00–19:00', hours: 8 },
    M: { label: '미들', time: '12:00–21:00', hours: 8 },
    C: { label: '마감', time: '14:00–22:30', hours: 7.5 },
    H: { label: '단시간', time: '17:00–22:00', hours: 5 },
    OFF: { label: '휴무', time: '', hours: 0 },
    // 본사(사무직) 유연근무: 출근 시간대를 고르고 일부는 재택
    F8: { label: '조기', time: '08:00–17:00', hours: 8 },
    F9: { label: '기본', time: '09:00–18:00', hours: 8 },
    F10: { label: '늦은', time: '10:00–19:00', hours: 8 },
    R9: { label: '재택', time: '09:00–18:00', hours: 8 },
    V: { label: '연차', time: '', hours: 0 },
  };
  const SHIFT_ORDER = ['O', 'M', 'C', 'H', 'OFF'];
  const SHIFT_ORDER_HQ = ['F8', 'F9', 'F10', 'R9', 'V', 'OFF'];
  const weekEnd = fromDays(toDays(WEEK_START) + 6);
  const schedule = {}; // empId -> [7개 근무코드]
  ORGS.filter((o) => o.type === '매장').forEach((o) => {
    const crew = employees.filter((e) => e.orgId === o.id && e.hireDate <= weekEnd && (!e.leaveDate || e.leaveDate >= WEEK_START));
    const regulars = crew.filter((e) => e.empType !== '파트타이머');
    const parts = crew.filter((e) => e.empType === '파트타이머');
    regulars.forEach((e, i) => {
      const offA = (i * 2 + 1) % 7, offB = (i * 2 + 3) % 7;
      schedule[e.id] = [0, 1, 2, 3, 4, 5, 6].map((d) => (d === offA || d === offB ? 'OFF' : ['O', 'M', 'C'][(i + d) % 3]));
    });
    parts.forEach((e, j) => {
      schedule[e.id] = [0, 1, 2, 3, 4, 5, 6].map((d) => ((d + j * 2) % 7 < 4 ? (d >= 5 ? 'C' : 'H') : 'OFF'));
    });
    // PLANT: 성수점 직원 1명이 7일 연속·주 52시간 초과 (보정 전에 넣어서 다른 날 인원 구성이 깨지지 않게 한다)
    if (o.id === 'ST-SS') schedule[storeStaff['ST-SS'][2].id] = ['M', 'M', 'M', 'M', 'M', 'M', 'M'];
    // 정상 근무표는 매일 오픈·마감 담당이 최소 1명씩 있도록 보정한다
    for (let d = 0; d < 7; d++) {
      ['O', 'C'].forEach((need) => {
        const codes = crew.map((e) => schedule[e.id][d]);
        if (codes.includes(need)) return;
        const donor = regulars.find((e) => schedule[e.id][d] === 'M') || regulars.find((e) => schedule[e.id][d] !== 'OFF' && schedule[e.id][d] !== (need === 'O' ? 'C' : 'O'));
        if (donor) schedule[donor.id][d] = need;
      });
    }
  });
  // 본사 직원은 평일 유연근무(출근 시간대 선택 + 일부 재택), 주말 휴무
  employees.filter((e) => orgOf(e.orgId).type === '본사' && e.hireDate <= weekEnd && (!e.leaveDate || e.leaveDate >= WEEK_START)).forEach((e, i) => {
    const pat = [['F9', 'F9', 'F10', 'R9', 'F9'], ['F8', 'F8', 'F9', 'F9', 'R9'], ['F10', 'F9', 'R9', 'F9', 'F8'], ['R9', 'F9', 'F9', 'F10', 'F9']][i % 4];
    schedule[e.id] = pat.concat(['OFF', 'OFF']);
  });
  // PLANT: 홍대점 수요일 근무 인원 부족
  {
    const working = Object.keys(schedule).filter((id) => employees.find((e) => e.id === id).orgId === 'ST-HD' && schedule[id][2] !== 'OFF');
    while (working.length > 3) schedule[working.pop()][2] = 'OFF';
  }

  /* ---------- 평가 (2026 하반기) ---------- */
  const evals = [];
  employees.forEach((e) => {
    if (e.leaveDate || e.hireDate > '2026-09-30') return;
    const self = rand() < 0.9 ? Math.min(100, Math.max(50, Math.round(80 + gauss() * 8))) : null;
    const mgr = self !== null && rand() < 0.78 ? Math.min(100, Math.max(50, Math.round(79 + gauss() * 8))) : null;
    evals.push({ empId: e.id, self, mgr });
  });
  const GRADE_GUIDE = { S: 10, A: 30, B: 50, C: 10 }; // 상대평가 가이드(%)
  const grade = (score) => (score === null || score === undefined ? null : score >= 90 ? 'S' : score >= 80 ? 'A' : score >= 70 ? 'B' : 'C');

  /* ---------- 인사 이력 ---------- */
  const history = [
    { date: '2026-12-01', type: '입사', empId: gnNew.id, detail: `${orgOf('ST-GN').name} · 사원 · 정규직` },
    { date: '2026-11-30', type: '퇴사', empId: hdLeaver.id, detail: '사유: 계약만료' },
    { date: '2026-11-02', type: '입사', empId: storeStaff['ST-YD'][3].id, detail: `${orgOf('ST-YD').name} · 사원 · 정규직` },
    { date: '2026-10-31', type: '퇴사', empId: ssLeaver.id, detail: '사유: 자진퇴사' },
  ];

  /* ---------- 역할별 데모 계정 / 연장근무 신청 / 근태 / 게시판 ---------- */
  // 보기 모드별 "나": 인사기획팀의 팀장(lead) / 계약직 사원(staff) / 결재를 처리하는 인사팀 담당자(hr)
  const PERSONAS = { lead: employees[0].id, staff: employees.find((e) => e.empType === '계약직').id, hr: employees[1].id };
  // 데모 계정(사원): 자기평가 입력 → 팀장평가 흐름을 보여줄 수 있게 아직 미제출 상태로 둔다
  { const v = evals.find((x) => x.empId === PERSONAS.staff); if (v) { v.self = null; v.mgr = null; } }

  const hoursBetween = (a, b) => {
    const m = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
    return (m(b) - m(a)) / 60;
  };
  /* ----- 전자결재 문서 (휴가·연장근무) -----
   * { id:'DOC-2026-0001', type, empId(기안자), createdAt, status:'진행'|'승인'|'반려',
   *   step(지금 결재할 단계 index), line:[{role:'팀장'|'인사팀', empId}], signed:[{role,by,at,result}], data }
   * 결재선: 기안 → 팀장 → 인사팀 (팀장이 기안하면 인사팀만) */
  const docs = [];
  let docSeq = 0;
  const teamLead = (orgId) => employees.find((e) => e.orgId === orgId && (e.position === '팀장' || e.position === '점장') && !e.leaveDate);
  // 결재선: 증명서·인사정보 변경은 인사팀 단독, 나머지는 팀장 → 인사팀. 본인 결재 단계는 건너뛰고, 비면 팀장이 맡는다.
  const HR_ONLY = ['증명서', '정보변경'];
  const approvalLine = (emp, type) => {
    const lead = teamLead(emp.orgId), hrStep = { role: '인사팀', empId: PERSONAS.hr };
    const line = (HR_ONLY.includes(type) ? [hrStep] : (lead ? [{ role: '팀장', empId: lead.id }] : []).concat([hrStep])).filter((s) => s.empId !== emp.id);
    return line.length ? line : [{ role: '팀장', empId: lead ? lead.id : PERSONAS.lead }];
  };
  const makeDoc = (type, emp, data, createdAt) => ({ id: 'DOC-2026-' + String(++docSeq).padStart(4, '0'), type, empId: emp.id, createdAt: createdAt || BASE_DATE, status: '진행', step: 0, line: approvalLine(emp, type), signed: [], data });
  const addDoc = (type, emp, data) => { const d = makeDoc(type, emp, data); docs.unshift(d); return d; };
  {
    const E = (id) => employees.find((e) => e.id === id);
    const sign = (d, n, by) => { for (let i = 0; i < n; i++) d.signed.push({ role: d.line[i].role, by: by[i], at: BASE_DATE, result: '승인' }); d.step = n; };
    const d1 = makeDoc('연장근무', E(PERSONAS.staff), { date: '2026-12-17', start: '19:00', end: '21:00', hours: 2 }, '2026-12-14');
    const d2 = makeDoc('휴가', employees[2], { kind: '연차', from: '2026-12-23', to: '2026-12-24', days: 2 }, '2026-12-15');
    const d3 = makeDoc('휴가', E(PERSONAS.staff), { kind: '반차(오전)', from: '2026-12-10', to: '2026-12-10', days: 0.5 }, '2026-12-08');
    sign(d3, 2, [PERSONAS.lead, PERSONAS.hr]); d3.status = '승인';
    const d4 = makeDoc('연장근무', employees[2], { date: '2026-12-18', start: '19:00', end: '22:00', hours: 3 }, '2026-12-11');
    sign(d4, 1, [PERSONAS.lead]);
    const d5 = makeDoc('휴가', E(PERSONAS.lead), { kind: '연차', from: '2026-12-28', to: '2026-12-30', days: 3 }, '2026-12-12');
    const d6 = makeDoc('증명서', employees[2], { kind: '재직증명서', copies: 1, purpose: '금융기관 제출', reason: '' }, '2026-12-15');
    docs.push(d6, d5, d4, d3, d2, d1);
  }
  const weekIdx = (date) => Math.floor((toDays(date) - toDays(WEEK_START)) / 7);
  // 이 연장근무 문서를 포함했을 때 그 주의 예상 근로시간
  const otProjected = (d) => {
    const e = employees.find((x) => x.id === d.empId), w = weekIdx(d.data.date);
    const base = w === 0 ? HR.weekStats(e.id).hours : e.weeklyHours;
    const others = docs.filter((x) => x.type === '연장근무' && x.empId === d.empId && x.id !== d.id && x.status !== '반려' && weekIdx(x.data.date) === w).reduce((s, x) => s + x.data.hours, 0);
    return base + others + d.data.hours;
  };
  const attendance = {}; // empId -> { date, in:'HH:MM', out:'HH:MM' } (출퇴근 버튼으로 기록)
  const notices = [
    { tag: '공지', title: '연말 휴가 사용 및 연차 소진 안내 (12/31까지)', period: '2026-12-10 ~ 2026-12-31' },
    { tag: '교육', title: '개인정보 보호 교육 이수 안내 (12/31까지)', period: '2026-12-01 ~ 2026-12-31' },
    { tag: '공지', title: '2026 하반기 평가 일정 안내', period: '2026-11-25 ~ 2026-12-31' },
    { tag: '기타', title: '연장근로 사전 신청 방법 안내', period: '2026-01-01 ~ 2026-12-31' },
    { tag: '기타', title: '근로기준법령 게시', period: '2025-01-01 ~ 2028-12-31' },
  ];

  // 아래 세 값은 이름·사번으로 정해지는 "데모용 가짜 값"이다 (실제 근태 이력 데이터는 없음)
  const hashOf = (s) => Array.from(s).reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  function leaveBalance(e) {
    const years = Math.floor((toDays(BASE_DATE) - toDays(e.hireDate)) / 365);
    const granted = years < 1 ? 11 : Math.min(25, 15 + Math.floor((years - 1) / 2));
    const leaves = (status) => docs.filter((d) => d.type === '휴가' && d.empId === e.id && d.status === status && d.data.kind !== '병가').reduce((s, d) => s + d.data.days, 0);
    const used = Math.min(granted, (hashOf(e.id) % 9) + 2) + leaves('승인'); // 기존 사용분 + 승인된 신청
    const pending = leaves('진행'); // 결재 진행 중인 신청 일수
    return { granted, used, pending, left: granted - used };
  }
  function attendanceSummary(e) {
    const h = hashOf(e.id);
    return { late: h % 3, early: (h >> 3) % 2, out: (h >> 5) % 3, absent: 0 };
  }
  function monthWork(e) {
    const ym = BASE_DATE.slice(0, 7), dim = daysInMonth(ym);
    const daily = e.weeklyHours / 5;
    let weekdays = 0, elapsed = 0;
    for (let d = 1; d <= dim; d++) {
      const date = ym + '-' + String(d).padStart(2, '0');
      const dow = new Date(date + 'T00:00:00Z').getUTCDay();
      if (dow >= 1 && dow <= 5) { weekdays++; if (date <= BASE_DATE) elapsed++; }
    }
    const row = payroll.find((p) => p.empId === e.id && p.month === ym);
    const ot = row ? row.otHours : 0;
    const worked = Math.round((elapsed * daily + (ot * elapsed) / weekdays) * 10) / 10;
    const planned = Math.round((weekdays * daily + ot) * 10) / 10;
    return { worked, planned, standard: Math.round(weekdays * daily), limit: Math.floor((52 * dim) / 7) };
  }

  /* ---------- 조회 도구 ---------- */
  const HR = {
    PERSONAS, docs, attendance, notices, hoursBetween, leaveBalance, attendanceSummary, monthWork, teamLead, approvalLine, addDoc, otProjected, weekIdx, SHIFT_ORDER_HQ,
    BASE_DATE, WEEK_START, MONTHS, MIN_WAGE, WEEKS_PER_MONTH,
    ORGS, POSITIONS, EMP_TYPES, SHIFTS, SHIFT_ORDER, GRADE_GUIDE,
    employees, payroll, schedule, evals, history,
    grade, paidHoursPerMonth, monthStart, monthEnd, toDays, fromDays,
    org: (id) => ORGS.find((o) => o.id === id),
    orgName: (id) => (ORGS.find((o) => o.id === id) || { name: '(없음)' }).name,
    emp: (id) => employees.find((e) => e.id === id),
    isActive: (e, date) => e.hireDate <= (date || BASE_DATE) && (!e.leaveDate || e.leaveDate >= (date || BASE_DATE)),
    hourlyWage: (e) => e.base / paidHoursPerMonth(e.weeklyHours),
    payrollOf: (month) => payroll.filter((p) => p.month === month),
    payrollTotals(month) {
      const rows = this.payrollOf(month);
      const sum = (k) => rows.reduce((s, r) => s + r[k], 0);
      return { headcount: rows.length, base: sum('base'), ot: sum('ot'), otHours: sum('otHours'), allowance: sum('allowance'), gross: sum('gross'), insurance: sum('insurance'), total: sum('total') };
    },
    weekStats(empId) {
      const days = schedule[empId] || [];
      const hours = days.reduce((s, c) => s + SHIFTS[c].hours, 0);
      let streak = 0, maxStreak = 0;
      days.forEach((c) => { streak = c === 'OFF' ? 0 : streak + 1; maxStreak = Math.max(maxStreak, streak); });
      return { hours, maxStreak, workDays: days.filter((c) => c !== 'OFF').length };
    },
    nextEmpId: () => 'E' + String(employees.reduce((m, e) => Math.max(m, Number(e.id.slice(1))), 0) + 1).padStart(4, '0'),
  };
  window.HR = HR;
})();
