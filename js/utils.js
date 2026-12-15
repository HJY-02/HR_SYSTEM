/* ============================================================
 * utils.js - 공통 도구 (이스케이프, 서식, 마스킹, CSV, 토스트)
 * ============================================================ */
const U = (function () {
  'use strict';
  const state = { masked: true, role: 'hr' }; // 개인정보 마스킹(기본 ON) / 보기 모드: hr(인사팀) | lead(점장) | staff(직원)

  // "지금 화면을 보는 사람"과 볼 수 있는 범위. 인사팀은 null(전체)
  const me = () => (state.role === 'hr' ? null : HR.emp(HR.PERSONAS[state.role]));
  const canSee = (e) => state.role === 'hr' || (state.role === 'lead' && e.orgId === me().orgId) || (state.role === 'staff' && e.id === me().id);

  // 화면에 찍는 모든 문자열은 esc()를 거친다 (XSS 방지)
  const esc = (s) =>
    String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const won = (n) => Number(n || 0).toLocaleString('ko-KR');
  const manwon = (n) => Math.round(n / 10000).toLocaleString('ko-KR');
  const eok = (n, d) => (n / 1e8).toFixed(d === undefined ? 2 : d) + '억';
  const pct = (a, b, d) => (b ? ((a / b) * 100).toFixed(d === undefined ? 1 : d) : '0.0');
  const signed = (n, suffix) => (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n).toLocaleString('ko-KR', { maximumFractionDigits: 1 }) + (suffix || '');

  /* ----- 마스킹 ----- */
  const maskName = (n) => (n.length <= 1 ? n : n.length === 2 ? n[0] + '*' : n[0] + '*'.repeat(n.length - 2) + n[n.length - 1]);
  const nm = (e) => (state.masked ? maskName(e.name) : e.name);
  const label = (e) => `${e.id} ${nm(e)}`;
  const phone = (p) => (!p ? '' : state.masked ? p.replace(/(\d{3})-(\d{3,4})-(\d{4})/, '$1-****-$3') : p);

  /* ----- 날짜 ----- */
  const DOW = ['월', '화', '수', '목', '금', '토', '일'];
  const md = (s) => `${Number(s.slice(5, 7))}/${Number(s.slice(8))}`;
  const monthLabel = (ym) => `${Number(ym.slice(5))}월`;

  /* ----- DOM ----- */
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const options = (items, selected) =>
    items.map((it) => `<option value="${esc(it.value)}"${String(it.value) === String(selected) ? ' selected' : ''}>${esc(it.label)}</option>`).join('');

  /* ----- CSV 다운로드 (엑셀에서 한글이 깨지지 않도록 BOM 추가) ----- */
  function downloadCsv(filename, rows) {
    const cell = (v) => {
      let s = v === null || v === undefined ? '' : String(v);
      if (typeof v === 'string' && /^[=+\-@]/.test(s)) s = "'" + s; // 엑셀 수식 주입 방지
      return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    const blob = new Blob(['﻿' + rows.map((r) => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  /* ----- 토스트 (스크린리더용 aria-live 영역) ----- */
  let toastTimer;
  function toast(msg, kind) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.className = 'toast show ' + (kind || '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (el.className = 'toast'), 3200);
  }

  return { state, me, canSee, esc, won, manwon, eok, pct, signed, maskName, nm, label, phone, DOW, md, monthLabel, $, $$, options, downloadCsv, toast };
})();

// 각 화면 파일(js/pages/*.js)이 Pages.dashboard = {...} 형태로 자기 자신을 등록한다
const Pages = {};
