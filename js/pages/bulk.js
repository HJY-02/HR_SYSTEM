/* ============================================================
 * bulk.js - 입사/퇴사/발령 일괄 입력 (표 형태)
 * 엑셀에서 복사해 붙여넣거나 직접 입력하고, 행마다 오류를 알려준다.
 * 검증·반영 규칙은 한 건 입력 화면(people.js)의 FORMS 를 그대로 쓴다.
 * 한 행이라도 오류가 있으면 아무것도 저장하지 않는다.
 * ============================================================ */
Pages.bulk = (function () {
  'use strict';
  const MAX_ROWS = 100;
  const same = (list) => list.map((x) => ({ value: x, label: x }));
  const orgOpts = () => HR.ORGS.map((o) => ({ value: o.id, label: o.name }));

  // 열 정의: key 는 FORMS 의 필드 이름과 같다. def 는 새 행의 기본값
  const TYPES = {
    hire: {
      label: '입사',
      cols: () => [
        { key: 'name', label: '이름', ph: '김민준', w: 88 },
        { key: 'phone', label: '연락처', ph: '010-0000-0000', w: 124 },
        { key: 'orgId', label: '소속', opts: orgOpts(), w: 112 },
        { key: 'position', label: '직급', opts: same(HR.POSITIONS), w: 80 },
        { key: 'empType', label: '고용형태', opts: same(HR.EMP_TYPES), def: '정규직', w: 104 },
        { key: 'weeklyHours', label: '주 시간', def: '40', w: 48 },
        { key: 'hireDate', label: '입사일', ph: 'YYYY-MM-DD', def: HR.BASE_DATE, w: 104 },
        { key: 'base', label: '월 기본급(원)', ph: '3000000', w: 88 },
      ],
      sample: () => [
        { name: '김가람', phone: '010-2000-0001', orgId: 'ST-HD', position: '사원', empType: '정규직', weeklyHours: '40', hireDate: HR.BASE_DATE, base: '3000000' },
        { name: '이누리', phone: '010-2000', orgId: 'ST-GN', position: '사원', empType: '파트타이머', weeklyHours: '20', hireDate: HR.BASE_DATE, base: '1200000' },
        { name: '박새봄', phone: '010-2000-0003', orgId: 'HQ-ST', position: '사원', empType: '계약직', weeklyHours: '40', hireDate: HR.BASE_DATE, base: '1800000' },
      ],
    },
    leave: {
      label: '퇴사',
      cols: () => [
        { key: 'empId', label: '사번', ph: 'E0001', w: 90 },
        { key: 'leaveDate', label: '퇴사일', ph: 'YYYY-MM-DD', def: HR.BASE_DATE, w: 112 },
        { key: 'reason', label: '사유', opts: same(Pages.people.REASONS), def: Pages.people.REASONS[0], w: 130 },
      ],
      sample: () => [
        { empId: 'E0020', leaveDate: '2026-12-31', reason: '계약만료' },
        { empId: 'E9999', leaveDate: '2026-12-31', reason: '자진퇴사' },
        { empId: 'E0021', leaveDate: '2018-01-01', reason: '자진퇴사' },
      ],
    },
    transfer: {
      label: '발령',
      cols: () => [
        { key: 'empId', label: '사번', ph: 'E0001', w: 90 },
        { key: 'orgId', label: '변경 소속', opts: orgOpts(), w: 130 },
        { key: 'position', label: '변경 직급', opts: same(HR.POSITIONS), w: 90 },
        { key: 'date', label: '발령일', ph: 'YYYY-MM-DD', def: HR.BASE_DATE, w: 112 },
      ],
      sample: () => [
        { empId: 'E0022', orgId: 'ST-SS', position: '매니저', date: HR.BASE_DATE },
        { empId: 'E0023', orgId: 'ST-GN', position: '사원', date: '2027-01-05' },
        { empId: 'E0022', orgId: 'ST-YD', position: '사원', date: HR.BASE_DATE },
      ],
    },
  };

  const st = { type: 'hire', rows: {}, checked: {}, done: [] };
  const cols = () => TYPES[st.type].cols();
  const blank = () => cols().reduce((r, c) => ((r[c.key] = c.def || ''), r), {});
  const isEmpty = (r) => cols().every((c) => String(r[c.key]).trim() === (c.def || ''));
  const rows = () => st.rows[st.type] || (st.rows[st.type] = [blank(), blank(), blank()]);

  /* ---------- 붙여넣은 값 정리: 엑셀에서 흔히 오는 형식을 받아 준다 ---------- */
  function normalize(col, raw) {
    let s = String(raw).trim();
    if (!s) return '';
    if (col.opts) { const hit = col.opts.find((o) => o.value === s || o.label === s); return hit ? hit.value : s; }
    if (col.key === 'empId') return s.toUpperCase();
    if (col.key === 'base' || col.key === 'weeklyHours') return s.replace(/[,원\s]/g, '');
    if (col.key === 'phone') return s.replace(/^(010)[\s.-]?(\d{4})[\s.-]?(\d{4})$/, '$1-$2-$3');
    if (/Date$|^date$/.test(col.key)) {
      const m = s.match(/^(\d{4})[./-]\s?(\d{1,2})[./-]\s?(\d{1,2})\.?$/);
      if (m) s = `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
    }
    return s;
  }

  /* ---------- 검증 ---------- */
  function check() {
    const def = Pages.people.FORMS[st.type], list = cols();
    const seen = {};
    return rows().map((row, i) => {
      if (isEmpty(row)) return { empty: true, errors: {} };
      const v = {};
      list.forEach((c) => { v[c.key] = String(row[c.key]).trim(); });
      const errors = {};
      def.validate(v, errors);
      // 목록에 없는 값 (붙여넣기로만 들어올 수 있다)
      list.filter((c) => c.opts && v[c.key] && !c.opts.some((o) => o.value === v[c.key])).forEach((c) => { errors[c.key] = `${c.label} '${v[c.key]}'은(는) 목록에 없습니다.`; });
      if (st.type === 'hire') {
        const key = v.name + '|' + v.phone;
        if (v.name && v.phone && seen[key] !== undefined) errors.phone = `${seen[key] + 1}행과 이름·연락처가 같습니다.`;
        else seen[key] = i;
      } else {
        const emp = HR.emp(v.empId);
        if (!emp) errors.empId = v.empId ? `사번 ${v.empId}인 직원이 없습니다.` : '사번을 입력하세요.';
        else if (emp.leaveDate) errors.empId = `이미 퇴사 처리된 직원입니다 (${emp.leaveDate}).`;
        else if (seen[v.empId] !== undefined) errors.empId = `${seen[v.empId] + 1}행과 같은 직원입니다.`;
        else seen[v.empId] = i;
      }
      return { empty: false, v, errors };
    });
  }

  /* ---------- 그리기 ---------- */
  function cell(c, row, i) {
    const val = row[c.key];
    const attr = `data-r="${i}" data-c="${c.key}" style="width:${c.w}px" aria-label="${i + 1}행 ${c.label}"`;
    if (!c.opts) return `<input type="text" ${attr} value="${U.esc(val)}" placeholder="${U.esc(c.ph || '')}" autocomplete="off" />`;
    const unknown = val && !c.opts.some((o) => o.value === val) ? [{ value: val, label: val + ' (?)' }] : [];
    return `<select ${attr}>${U.options([{ value: '', label: '선택' }].concat(c.opts, unknown), val)}</select>`;
  }

  const who = (row) => { const e = HR.emp(String(row.empId).trim().toUpperCase()); return e ? `${U.nm(e)} · ${HR.orgName(e.orgId)} ${e.position}` : '–'; };

  function drawGrid(wrap) {
    const list = cols(), hasEmp = st.type !== 'hire';
    U.$('#bulkGrid', wrap).innerHTML = `<div class="table-wrap"><table class="bulk-table"><caption class="sr-only">${TYPES[st.type].label} 일괄 입력</caption>
      <thead><tr><th>행</th>${list.map((c) => `<th>${c.label}</th>${c.key === 'empId' ? '<th>대상 확인</th>' : ''}`).join('')}<th>검증</th><th><span class="sr-only">행 삭제</span></th></tr></thead>
      <tbody>${rows().map((row, i) => `<tr data-row="${i}"><td>${i + 1}</td>${list.map((c) => `<td>${cell(c, row, i)}</td>${hasEmp && c.key === 'empId' ? `<td class="who">${U.esc(who(row))}</td>` : ''}`).join('')}
        <td class="state"></td><td><button type="button" class="btn small" data-del="${i}" aria-label="${i + 1}행 삭제" title="행 삭제">×</button></td></tr>
        <tr class="msg-row" data-msg="${i}" hidden><td></td><td class="result" colspan="${list.length + (hasEmp ? 3 : 2)}"></td></tr>`).join('')}</tbody></table></div>`;
    paint(wrap);
  }

  // 입력칸은 그대로 두고 오류 표시만 갱신한다 (다시 그리면 커서 위치를 잃는다)
  function paint(wrap) {
    const results = check(), shown = st.checked[st.type];
    results.forEach((res, i) => {
      const tr = U.$(`tr[data-row="${i}"]`, wrap);
      if (!tr) return;
      const msgs = shown ? Object.values(res.errors) : [];
      U.$$('[data-c]', tr).forEach((el) => {
        if (shown && res.errors[el.dataset.c]) el.setAttribute('aria-invalid', 'true');
        else el.removeAttribute('aria-invalid');
      });
      U.$('.state', tr).innerHTML = !shown || res.empty ? '<span class="hint">–</span>'
        : msgs.length ? '<span class="chip error">오류</span>' : '<span class="chip ok">정상</span>';
      const note = U.$(`tr[data-msg="${i}"]`, wrap);
      note.hidden = !msgs.length;
      U.$('.result', note).innerHTML = msgs.map((m) => `<span class="err">${U.esc(m)}</span>`).join('');
    });
    const filled = results.filter((r) => !r.empty), bad = filled.filter((r) => Object.keys(r.errors).length).length;
    U.$('#bulkCount', wrap).textContent = !filled.length ? '입력한 행이 없습니다.'
      : shown ? `입력 ${filled.length}행 · 정상 ${filled.length - bad}행 · 오류 ${bad}행` : `입력 ${filled.length}행`;
    return { filled, bad };
  }

  function draw(wrap) {
    U.$$('[data-tab]', wrap).forEach((b) => { const on = b.dataset.tab === st.type; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; });
    U.$('#bulkDone', wrap).innerHTML = st.done.length
      ? `<div class="banner" role="status"><b>${st.done.length}건을 저장했습니다.</b><ul>${st.done.map((m) => `<li>${U.esc(m)}</li>`).join('')}</ul><a href="#/people">변경 이력 보기</a></div>` : '';
    drawGrid(wrap);
  }

  /* ---------- 동작 ---------- */
  function addRows(wrap, n) {
    const room = MAX_ROWS - rows().length;
    if (room <= 0) { U.toast(`한 번에 ${MAX_ROWS}행까지 입력할 수 있습니다.`, 'error'); return; }
    for (let i = 0; i < Math.min(n, room); i++) rows().push(blank());
    drawGrid(wrap);
  }

  // 발령: 소속·직급이 비어 있으면 현재 값으로 채워 바꿀 것만 고치게 한다
  function fillCurrent(row) {
    const e = HR.emp(row.empId);
    if (!e) return;
    if (!row.orgId) row.orgId = e.orgId;
    if (!row.position) row.position = e.position;
  }

  function onPaste(wrap, ev) {
    const el = ev.target.closest('[data-c]');
    const text = ev.clipboardData && ev.clipboardData.getData('text');
    if (!el || !text || !/[\t\n]/.test(text.replace(/[\r\n]+$/, ''))) return; // 값 하나면 기본 붙여넣기
    ev.preventDefault();
    const list = cols(), r0 = Number(el.dataset.r), c0 = list.findIndex((c) => c.key === el.dataset.c);
    const lines = text.replace(/\r/g, '').replace(/\n+$/, '').split('\n').map((l) => l.split('\t'));
    const usable = lines.slice(0, MAX_ROWS - r0);
    usable.forEach((values, i) => {
      const row = rows()[r0 + i] || (rows()[r0 + i] = blank());
      values.forEach((val, j) => { const c = list[c0 + j]; if (c) row[c.key] = normalize(c, val) || c.def || ''; });
      if (st.type === 'transfer') fillCurrent(row);
    });
    st.checked[st.type] = true;
    st.done = [];
    draw(wrap);
    U.toast(usable.length < lines.length ? `${MAX_ROWS}행까지만 붙여넣었습니다.` : `${usable.length}행을 붙여넣었습니다.`);
  }

  function onChange(wrap, el) {
    const row = rows()[Number(el.dataset.r)], col = cols().find((c) => c.key === el.dataset.c);
    row[col.key] = el.value = normalize(col, el.value);
    const tr = el.closest('tr');
    if (col.key === 'empId') {
      if (st.type === 'transfer') { fillCurrent(row); U.$$('select[data-c]', tr).forEach((s) => { s.value = row[s.dataset.c]; }); }
      U.$('.who', tr).textContent = who(row);
    }
    if (col.key === 'empType') { row.weeklyHours = el.value === '파트타이머' ? '20' : '40'; U.$('[data-c="weeklyHours"]', tr).value = row.weeklyHours; }
    paint(wrap);
  }

  function save(wrap) {
    st.checked[st.type] = true;
    const { filled, bad } = paint(wrap);
    if (!filled.length) { U.toast('입력한 행이 없습니다.', 'error'); return; }
    if (bad) {
      U.toast(`오류 ${bad}행을 고쳐야 저장할 수 있습니다. 아직 아무것도 저장하지 않았습니다.`, 'error');
      const first = U.$('[aria-invalid="true"]', wrap);
      if (first) first.focus();
      return;
    }
    const def = Pages.people.FORMS[st.type];
    st.done = filled.map((r) => def.apply(r.v));
    st.rows[st.type] = null;
    st.checked[st.type] = false;
    draw(wrap);
    App.refreshNav();
    U.toast(`${st.done.length}건을 저장했습니다.`, 'ok');
  }

  return {
    mount(root) {
      st.done = [];
      root.innerHTML = `
        <section class="card bulk">
          <div class="tabs" role="tablist" aria-label="처리 유형">${Object.keys(TYPES).map((k) => `<button type="button" role="tab" data-tab="${k}">${TYPES[k].label}</button>`).join('')}</div>
          <p class="hint">엑셀에서 여러 칸을 복사해 첫 칸에 붙여넣으면 표가 채워집니다. 열 순서는 아래 표와 같게 맞추세요(대상 확인 열은 제외). 한 행이라도 오류가 있으면 저장하지 않습니다.</p>
          <div id="bulkDone"></div>
          <div class="bulk-bar">
            <button type="button" class="btn" data-add="1">행 추가</button>
            <button type="button" class="btn" data-add="5">5행 추가</button>
            <button type="button" class="btn" data-sample>예시 채우기</button>
            <button type="button" class="btn" data-clear>전체 비우기</button>
            <span id="bulkCount" class="hint" role="status"></span>
          </div>
          <div id="bulkGrid"></div>
          <div class="cond-actions"><button type="button" class="btn" data-check>검증</button><button type="button" class="btn primary" data-save>저장</button></div>
        </section>`;
      const wrap = U.$('.bulk', root); // 화면을 그릴 때마다 새로 생기는 요소에만 이벤트를 건다
      draw(wrap);

      const hasInput = () => rows().some((r) => !isEmpty(r));
      const goTab = (key) => { st.type = key; st.done = []; draw(wrap); };
      wrap.addEventListener('click', (ev) => {
        const b = ev.target.closest('button');
        if (!b) return;
        if (b.dataset.tab) { goTab(b.dataset.tab); return; }
        if (b.dataset.add) { addRows(wrap, Number(b.dataset.add)); return; }
        if (b.dataset.del !== undefined) {
          rows().splice(Number(b.dataset.del), 1);
          if (!rows().length) rows().push(blank());
          drawGrid(wrap);
          return;
        }
        if (b.hasAttribute('data-sample')) {
          if (hasInput() && !window.confirm('입력한 내용을 예시로 바꿀까요?')) return;
          st.rows[st.type] = TYPES[st.type].sample();
          st.checked[st.type] = false; st.done = []; draw(wrap);
          return;
        }
        if (b.hasAttribute('data-clear')) {
          if (hasInput() && !window.confirm('입력한 행을 모두 비울까요?')) return;
          st.rows[st.type] = null; st.checked[st.type] = false; st.done = []; draw(wrap);
          return;
        }
        if (b.hasAttribute('data-check')) {
          st.checked[st.type] = true;
          const { filled, bad } = paint(wrap);
          U.toast(!filled.length ? '입력한 행이 없습니다.' : bad ? `오류 ${bad}행을 확인하세요.` : '모든 행이 정상입니다.', !filled.length || bad ? 'error' : 'ok');
          return;
        }
        if (b.hasAttribute('data-save')) save(wrap);
      });
      wrap.addEventListener('input', (ev) => { if (ev.target.matches('input[data-c]')) rows()[Number(ev.target.dataset.r)][ev.target.dataset.c] = ev.target.value; });
      wrap.addEventListener('change', (ev) => { if (ev.target.matches('[data-c]')) onChange(wrap, ev.target); });
      wrap.addEventListener('paste', (ev) => onPaste(wrap, ev));
      wrap.addEventListener('keydown', (ev) => {
        const tab = ev.target.closest('[data-tab]');
        if (!tab || (ev.key !== 'ArrowLeft' && ev.key !== 'ArrowRight')) return;
        const keys = Object.keys(TYPES), next = keys[(keys.indexOf(st.type) + (ev.key === 'ArrowRight' ? 1 : keys.length - 1)) % keys.length];
        goTab(next);
        U.$(`[data-tab="${next}"]`, wrap).focus();
      });
    },
  };
})();
