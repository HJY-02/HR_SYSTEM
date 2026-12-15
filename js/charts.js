/* ============================================================
 * charts.js - 외부 라이브러리 없이 SVG/HTML로 그리는 간단한 차트
 * 반환값은 HTML 문자열이다. (사용 전 데이터는 숫자뿐이라 XSS 위험 없음, 라벨은 esc 처리)
 * ============================================================ */
const Charts = (function () {
  'use strict';
  const esc = U.esc;

  // 눈금이 깔끔하게 떨어지도록 최대값을 올림
  function niceMax(v) {
    const raw = (v || 1) / 4;
    const mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const step = [1, 2, 2.5, 5, 10].find((x) => x * mag >= raw) * mag;
    return { step, max: step * 4 };
  }

  /* 누적 막대: labels=['7월',...], series=[{name,color,values:[]}] */
  function stacked(o) {
    const W = 640, H = o.height || 260, pl = 50, pr = 10, pt = 24, pb = 26;
    const totals = o.labels.map((_, i) => o.series.reduce((s, x) => s + x.values[i], 0));
    const { step, max } = niceMax(Math.max.apply(null, totals));
    const bw = (W - pl - pr) / o.labels.length;
    const y = (v) => pt + (H - pt - pb) * (1 - v / max);
    let g = '';
    for (let t = 0; t <= 4; t++) {
      const v = step * t;
      g += `<line class="grid-line" x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}"/><text x="${pl - 6}" y="${y(v) + 4}" text-anchor="end">${o.fmtTick(v)}</text>`;
    }
    let bars = '';
    o.labels.forEach((lab, i) => {
      const x = pl + bw * i + bw * 0.2, w = bw * 0.6;
      let acc = 0;
      o.series.forEach((s) => {
        const v = s.values[i];
        bars += `<rect x="${x.toFixed(1)}" y="${y(acc + v).toFixed(1)}" width="${w.toFixed(1)}" height="${(y(acc) - y(acc + v)).toFixed(1)}" fill="${s.color}"><title>${esc(lab)} ${esc(s.name)}: ${o.fmtTotal(v)}</title></rect>`;
        acc += v;
      });
      bars += `<text class="tot" x="${(x + w / 2).toFixed(1)}" y="${(y(acc) - 6).toFixed(1)}" text-anchor="middle">${o.fmtTotal(acc)}</text>`;
      bars += `<text x="${(x + w / 2).toFixed(1)}" y="${H - 8}" text-anchor="middle">${esc(lab)}</text>`;
    });
    const summary = o.labels.map((l, i) => `${l} ${o.fmtTotal(totals[i])}`).join(', ');
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.ariaLabel + ': ' + summary)}">${g}${bars}</svg>` + legend(o.series);
  }

  function legend(series) {
    return `<div class="legend">${series.map((s) => `<span><i style="background:${s.color}"></i>${esc(s.name)}</span>`).join('')}</div>`;
  }

  /* 가로 막대: items=[{label,value,display,alt}] */
  function hbars(items, fixedMax) {
    const max = fixedMax || Math.max.apply(null, items.map((i) => i.value)) || 1; // fixedMax: 상한(예: 52시간)에 맞춰 길이를 비교하고 싶을 때
    return `<ul class="hbars">${items
      .map((i) => `<li><span>${esc(i.label)}</span><span class="bar" aria-hidden="true"><span class="${i.alt ? 'alt' : ''}" style="width:${((i.value / max) * 100).toFixed(1)}%"></span></span><span class="v">${esc(i.display)}</span></li>`)
      .join('')}</ul>`;
  }

  /* 등급 분포 + 가이드라인(파란 선). counts={S,A,B,C} */
  function gradeDist(counts) {
    const total = Object.values(counts).reduce((a, b) => a + b, 0);
    const scale = 60; // 막대 폭 100% = 60%
    if (!total) return '<p class="hint">아직 확정된 평가가 없습니다.</p>';
    return `<div class="dist">${['S', 'A', 'B', 'C']
      .map((g) => {
        const p = (counts[g] / total) * 100, guide = HR.GRADE_GUIDE[g];
        const over = p - guide > 5;
        return `<div class="dist-row"><span class="grade ${g}">${g}</span>
          <span class="bar" aria-hidden="true"><span style="width:${Math.min(100, (p / scale) * 100)}%"></span><i style="left:${(guide / scale) * 100}%"></i></span>
          <span class="v${over ? ' over' : ''}">${counts[g]}명 · ${p.toFixed(1)}% <small>(가이드 ${guide}%)</small>${over ? '<span class="sr-only"> 가이드 초과</span>' : ''}</span></div>`;
      })
      .join('')}</div>`;
  }

  /* 세로 막대(요일별 시간 등): o={labels, values, hi(강조할 막대 index), max, fmt, ariaLabel}
   * 강조 막대는 검정, 나머지는 연한 파랑. 0인 날은 짧은 회색 선으로 보여 준다. */
  function bars(o) {
    const W = 520, H = o.height || 230, pl = 34, pr = 8, pt = 26, pb = 28, n = o.labels.length;
    const { step, max } = niceMax(o.max || Math.max.apply(null, o.values));
    const bw = (W - pl - pr) / n, y = (v) => pt + (H - pt - pb) * (1 - v / max);
    let g = '';
    for (let t = 0; t <= 4; t++) g += `<line class="grid-line" x1="${pl}" x2="${W - pr}" y1="${y(step * t)}" y2="${y(step * t)}"/><text x="${pl - 6}" y="${y(step * t) + 4}" text-anchor="end">${step * t}</text>`;
    let b = '';
    o.values.forEach((v, i) => {
      const x = pl + bw * i + bw * 0.18, w = bw * 0.64, h = Math.max(v ? 3 : 2, y(0) - y(v));
      const fill = v === 0 ? '#d8dbe2' : i === o.hi ? 'var(--ink)' : '#b9cffc';
      b += `<rect x="${x.toFixed(1)}" y="${(y(0) - h).toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="5" fill="${fill}"><title>${esc(o.labels[i])} ${esc(o.fmt(v))}</title></rect>`;
      b += `<text class="tot" x="${(x + w / 2).toFixed(1)}" y="${(y(0) - h - 6).toFixed(1)}" text-anchor="middle">${v ? esc(o.fmt(v)) : ''}</text><text x="${(x + w / 2).toFixed(1)}" y="${H - 9}" text-anchor="middle"${i === o.hi ? ' font-weight="700"' : ''}>${esc(o.labels[i])}</text>`;
    });
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.ariaLabel + ': ' + o.labels.map((l, i) => l + ' ' + o.fmt(o.values[i])).join(', '))}">${g}${b}</svg>`;
  }

  return { stacked, legend, hbars, gradeDist, bars };
})();
