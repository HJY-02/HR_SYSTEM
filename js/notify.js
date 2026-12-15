/* ============================================================
 * notify.js - 알림 (헤더의 종 아이콘)
 * 알림은 따로 저장하지 않고 "지금 데이터"에서 계산한다.
 *   - 내가 결재할 문서 / 내가 올린 문서의 진행·결과
 *   - 평가·교육 마감, (인사팀) 데이터 점검 오류, 공지
 * 읽음 표시만 브라우저 저장소에 남긴다. 상태가 바뀌면 id가 달라져 다시 "안 읽음"이 된다.
 * ============================================================ */
const Notify = (function () {
  'use strict';

  const readSet = () => new Set(U.store.get('read', []));

  function build() {
    const me = U.actor(), items = [];
    const nameOf = (id) => U.nm(HR.emp(id));
    HR.docs.forEach((d) => {
      const cur = d.status === '진행' ? d.line[d.step] : null;
      const brief = U.docBrief(d);
      if (cur && cur.empId === me.id) {
        items.push({ id: `appr:${d.id}:${d.step}`, kind: 'warn', icon: '✍', title: '결재 요청', text: `${nameOf(d.empId)} · ${d.type} · ${brief}`, link: `#/approvals?doc=${d.id}`, date: d.createdAt });
      }
      if (d.empId === me.id) {
        if (d.status === '진행' && d.signed.length) {
          const last = d.signed[d.signed.length - 1];
          items.push({ id: `prog:${d.id}:${d.step}`, kind: 'info', icon: '➜', title: `${last.role} 승인 · ${cur.role} 결재 대기`, text: `${d.type} · ${brief}`, link: `#/approvals?doc=${d.id}`, date: last.at });
        } else if (d.status !== '진행') {
          const last = d.signed[d.signed.length - 1];
          items.push({ id: `res:${d.id}:${d.status}`, kind: d.status === '승인' ? 'ok' : 'error', icon: d.status === '승인' ? '✔' : '✖', title: `${d.type} ${d.status}`, text: `${brief}${last && last.comment ? ' · ' + last.comment : ''}`, link: `#/approvals?doc=${d.id}`, date: last ? last.at : d.createdAt });
        }
      }
    });
    // 평가 (자기평가 미제출)
    const ev = HR.evals.find((v) => v.empId === me.id);
    if (ev && ev.self === null) items.push({ id: 'eval:self', kind: 'warn', icon: '📝', title: '자기평가 미제출', text: '2026 하반기 자기평가를 12/31까지 제출해 주세요.', link: '#/myreview', date: HR.BASE_DATE });
    // 근로시간 (이번 주 계획이 52시간을 넘으면)
    const st = HR.weekStats(me.id);
    if (st.hours > 52) items.push({ id: 'wk:52', kind: 'error', icon: '⚠', title: '주 52시간 초과 계획', text: `이번 주 근무계획이 ${st.hours}시간입니다.`, link: '#/home', date: HR.BASE_DATE });
    // 인사팀: 데이터 점검 오류
    if (U.state.role === 'hr') {
      const errs = Checks.run().filter((c) => c.sev === 'error').length;
      if (errs) items.push({ id: 'chk:' + errs, kind: 'error', icon: '🔎', title: `데이터 점검 오류 ${errs}건`, text: '퇴사 후 급여, 최저시급 미달 등 확인이 필요합니다.', link: '#/checks', date: HR.BASE_DATE });
    }
    // 공지 (상단 2건)
    HR.notices.slice(0, 2).forEach((n, i) => items.push({ id: 'ntc:' + i, kind: 'info', icon: '📢', title: `[${n.tag}] 공지`, text: n.title, link: '#/home', date: n.period.slice(0, 10) }));
    return items.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  }

  function list() {
    const rs = readSet();
    return build().map((n) => ({ ...n, unread: !rs.has(n.id) }));
  }
  const unreadCount = () => list().filter((n) => n.unread).length;
  function markRead(id) { const rs = readSet(); rs.add(id); U.store.set('read', Array.from(rs).slice(-200)); }
  function markAll() { const rs = readSet(); build().forEach((n) => rs.add(n.id)); U.store.set('read', Array.from(rs).slice(-200)); }

  return { list, unreadCount, markRead, markAll };
})();
