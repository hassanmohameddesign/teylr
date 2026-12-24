/* Teylr simplicity pass (preview only): chart owns the screen, one panel of numbers, everything else in one sheet. */
(function () {
  'use strict';
  var TFS = { '15': '15m', '30': '30m', '60': '1h', '240': '4H', '1d': '1D', '1w': '1W' };
  function el(id) { return document.getElementById(id); }
  function num(n, d) { return Number(n).toLocaleString('en-US', { minimumFractionDigits: d == null ? 2 : d, maximumFractionDigits: d == null ? 2 : d }); }
  function store(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function load(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  /* volume toggle flag read by app.js at draw time */
  window.__TVOL = load('teylr.vol.v1') !== '0';
  window.__TMACD = (function () {
    try { var o = JSON.parse(load('teylr.macd.v1') || 'null'); return !!(o && o.on); } catch (e) { return false; }
  })();
  if (load('teylr.maV1') == null) store('teylr.maV1', JSON.stringify({ on: false, len: 24 }));
  /* one definition at a time; default is his rule set as he described it: the gap is required */
  var DEF = load('teylr.def.v1') === 'loose' ? 'loose' : 'strict';
  /* the candles file the app draws from carries its own timestamp; show how old it is */
  var CANDLE_AT = null;
  (function () {
    try {
      fetch('data/candles.json', { cache: 'no-store' })
        .then(function (r) { return r.ok ? r.json() : null })
        .then(function (j) {
          if (!j) return;
          var d = Date.parse(j.generatedAt || '');
          if (!isFinite(d)) return;
          CANDLE_AT = d;
          try { paint(); } catch (e) {}
        })
        .catch(function () {});
    } catch (e) {}
  })();
  function needGap() { return DEF !== 'loose'; }

  function activeTf() {
    var r = el('crtTfRow'), on = r && r.querySelector('.chip.is-on');
    return on ? on.getAttribute('data-crt') : '240';
  }
  function series() {
    try { return window.TEYLR_SERIES ? window.TEYLR_SERIES(activeTf()) : null; } catch (e) { return null; }
  }

  /* ---------- sheet ---------- */
  function sheet() {
    if (el('tvSheet')) return el('tvSheet');
    var d = document.createElement('div'); d.id = 'tvSheet'; d.className = 'tv-sheet';
    d.innerHTML = '<div class="tv-sheet-inner">' +
      '<div class="tv-sheet-head"><span class="tv-sheet-title">كل حاجة تانية</span>' +
      '<button class="tv-info" id="tvInfo" aria-label="التفاصيل">i</button>' +
      '<button class="tv-close" id="tvClose" aria-label="قفل">✕</button></div>' +
      '<div id="tvSheetBody"></div></div>';
    document.body.appendChild(d);
    d.addEventListener('click', function (e) { if (e.target === d) close(); });
    return d;
  }
  function open() { sheet().classList.add('is-open'); }
  function toTop() { try { window.scrollTo(0, 0); } catch (e) {} }
  function close() { var s = el('tvSheet'); if (s) s.classList.remove('is-open'); }

  /* ---------- header + decision panel ---------- */
  function buildHead() {
    if (el('tvHead')) return;
    var h = document.createElement('div'); h.id = 'tvHead'; h.className = 'tv-head';
    h.innerHTML = '<span class="tv-sym">XAU/USD</span><span class="tv-tf" id="tvTf"></span>' +
      '<span class="tv-age" id="tvAge"></span>' +
      '<button class="tv-menu" id="tvMenu" aria-label="الإعدادات">⋯</button>';
    var page = el('viewChart');
    page.parentNode.insertBefore(h, page);
    el('tvMenu').addEventListener('click', open);
  }
  function buildPanel() {
    if (el('tvDec')) return;
    var p = document.createElement('div'); p.id = 'tvDec'; p.className = 'tv-dec';
    p.innerHTML =
      '<div class="tv-row"><span class="tv-k">الإشارة</span><span class="tv-v tv-big" id="tvSide">—</span></div>' +
      '<div class="tv-row"><span class="tv-k">القوة</span><span class="tv-vgrp"><span class="tv-meta" id="tvStrMeta"></span><span class="tv-v" id="tvState">—</span></span></div>' +
      '<div class="tv-row tv-row-prob"><span class="tv-k">النسبة</span><span class="tv-vgrp"><span class="tv-meta tv-wrap" id="tvProbMeta"></span><span class="tv-v tv-big" id="tvProb">—</span></span></div>' +
      '<div class="tv-row"><span class="tv-k">السعر</span><span class="tv-vgrp"><span class="tv-meta" id="tvPriceAge"></span><span class="tv-v tv-big" id="tvPrice">—</span></span></div>' +
      '<div class="tv-row"><span class="tv-k">أقرب مستوى</span><span class="tv-vgrp"><span class="tv-meta" id="tvLevelDist"></span><span class="tv-v" id="tvLevel">—</span></span></div>' +
      '<div class="tv-honest" id="tvHonest"><span class="tv-honest-t" id="tvHonestT">—</span><button class="tv-info-btn" id="tvHonestI" aria-label="التفاصيل">i</button></div>';
    var head = el('tvHead');
    head.parentNode.insertBefore(p, head.nextSibling);
  }

  /* ---------- indicators ---------- */
  function indPanel() {
    if (el('tvInd')) return el('tvInd');
    var ma = { on: true, len: 24 };
    try { var m = JSON.parse(load('teylr.maV1') || 'null'); if (m) { ma.on = !!m.on; if (isFinite(m.len)) ma.len = m.len; } } catch (e) {}
    var macd = { fast: 9, slow: 50, sig: 6 };
    try { var c = JSON.parse(load('teylr.macd.v1') || 'null'); if (c && c.fast > 0) macd = c; } catch (e) {}
    var volOn = load('teylr.vol.v1') !== '0';

    var w = document.createElement('div');
    w.id = 'tvInd'; w.className = 'tv-ind';
    w.innerHTML =
      '<div class="tv-ind-row" data-ind="ma"><label class="tv-ind-name"><input type="checkbox" id="tvMaOn"' + (ma.on ? ' checked' : '') + '><span>متوسط متحرك</span></label>' +
        '<span class="tv-ind-p"><input type="number" id="tvMaLen" min="2" max="200" value="' + ma.len + '"><span>شمعة</span></span></div>' +
      '<div class="tv-ind-row" data-ind="macd"><label class="tv-ind-name"><input type="checkbox" id="tvMacdOn"' + (window.__TMACD ? ' checked' : '') + '><span>MACD</span></label>' +
        '<span class="tv-ind-p"><input type="number" id="tvMacdF" min="2" max="60" value="' + macd.fast + '">' +
        '<input type="number" id="tvMacdS" min="3" max="120" value="' + macd.slow + '">' +
        '<input type="number" id="tvMacdG" min="2" max="60" value="' + macd.sig + '"></span></div>' +
      '<div class="tv-ind-row" data-ind="vol"><label class="tv-ind-name"><input type="checkbox" id="tvVolOn"' + (volOn ? ' checked' : '') + '><span>الحجم</span></label>' +
        '<span class="tv-ind-p tv-ind-hint">تحت الشارت</span></div>' +
      '<div class="tv-ind-add"><button type="button" class="tv-ind-btn" id="tvIndAdd">+ مؤشر</button>' +
        '<span class="tv-ind-note">MA · MACD · الحجم</span></div>';
    return w;
  }
  function wireInd(root) {
    function applyMa() {
      var on = root.querySelector('#tvMaOn').checked;
      var len = Math.max(2, Math.min(200, parseInt(root.querySelector('#tvMaLen').value, 10) || 24));
      store('teylr.maV1', JSON.stringify({ on: on, len: len }));
      reloadSoon();
    }
    function applyMacdOn() {
      var on = root.querySelector('#tvMacdOn').checked;
      var c = { fast: 9, slow: 50, sig: 6, on: on };
      try { var o = JSON.parse(load('teylr.macd.v1') || 'null'); if (o) { c.fast = o.fast; c.slow = o.slow; c.sig = o.sig; } } catch (e) {}
      store('teylr.macd.v1', JSON.stringify(c));
      reloadSoon();
    }
    function applyMacd() {
      var f = Math.max(2, Math.min(60, parseInt(root.querySelector('#tvMacdF').value, 10) || 9));
      var s = Math.max(3, Math.min(120, parseInt(root.querySelector('#tvMacdS').value, 10) || 50));
      var g = Math.max(2, Math.min(60, parseInt(root.querySelector('#tvMacdG').value, 10) || 6));
      store('teylr.macd.v1', JSON.stringify({ fast: f, slow: s, sig: g, on: window.__TMACD }));
      window.dispatchEvent(new Event('resize'));
    }
    function applyVol() {
      var on = root.querySelector('#tvVolOn').checked;
      store('teylr.vol.v1', on ? '1' : '0');
      window.__TVOL = on;
      reloadSoon();
    }
    var t = null;
    function reloadSoon() { if (t) clearTimeout(t); t = setTimeout(function () { location.reload(); }, 700); }
    root.querySelector('#tvMaOn').addEventListener('change', applyMa);
    root.querySelector('#tvMaLen').addEventListener('change', applyMa);
    ['#tvMacdF', '#tvMacdS', '#tvMacdG'].forEach(function (id) { root.querySelector(id).addEventListener('change', applyMacd); });
    root.querySelector('#tvVolOn').addEventListener('change', applyVol);
    root.querySelector('#tvMacdOn').addEventListener('change', applyMacdOn);
    root.querySelector('#tvIndAdd').addEventListener('click', function () {
      var box = root.querySelector('.tv-ind-note');
      box.textContent = 'المتاح دلوقتي: MA · MACD · الحجم. أي مؤشر تاني بيتضاف بكود.';
      box.classList.add('is-open');
    });
  }

  /* ---------- move everything else into the sheet ---------- */
  function movePanels() {
    var body = sheet().querySelector('#tvSheetBody');
    if (body.dataset.done) return;
    body.dataset.done = '1';

    var tabs = document.createElement('div'); tabs.className = 'tv-tabs';
    tabs.innerHTML = '<button class="tv-tab is-on" data-tab="plan">الخطة</button>' +
      '<button class="tv-tab" data-tab="tf">الفريمات</button>' +
      '<button class="tv-tab" data-tab="data">البيانات</button>' +
      '<button class="tv-tab" data-tab="check">الفحص</button>' +
      '<button class="tv-tab" data-tab="news">الأخبار</button>';
    body.appendChild(tabs);
    tabs.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-tab]'); if (!b) return;
      var id = b.getAttribute('data-tab');
      [].forEach.call(tabs.querySelectorAll('.tv-tab'), function (x) { x.classList.toggle('is-on', x === b); });
      [].forEach.call(body.querySelectorAll('[data-pane]'), function (p) { p.hidden = p.getAttribute('data-pane') !== id; });
    });
    function pane(id) { var d = document.createElement('div'); d.setAttribute('data-pane', id); d.hidden = id !== 'plan'; body.appendChild(d); return d; }
    var pPlan = pane('plan'), pTf = pane('tf'), pData = pane('data'), pCheck = pane('check'), pNews = pane('news');

    var tfWrap = document.createElement('div'); tfWrap.className = 'tv-sec';
    var tfTitle = document.createElement('div'); tfTitle.className = 'tv-sec-t'; tfTitle.textContent = 'الفريم';
    tfWrap.appendChild(tfTitle);
    var tf = el('crtTfRow');
    if (tf) {
      tfWrap.appendChild(tf);
      tf.style.display = 'flex'; tf.style.position = 'static'; tf.style.flexWrap = 'wrap'; tf.style.gap = '6px'; tf.style.marginTop = '6px';
    }
    pTf.appendChild(tfWrap);

    var indWrap = document.createElement('div'); indWrap.className = 'tv-sec';
    var indTitle = document.createElement('div'); indTitle.className = 'tv-sec-t'; indTitle.textContent = 'المؤشرات';
    indWrap.appendChild(indTitle);
    var ip = indPanel(); indWrap.appendChild(ip); body.appendChild(indWrap);
    wireInd(ip);

    var condWrap = document.createElement('div'); condWrap.className = 'tv-sec';
    var condT = document.createElement('div'); condT.className = 'tv-sec-t'; condT.textContent = 'الشروط';
    var defRow = document.createElement('div'); defRow.className = 'tv-def';
    defRow.innerHTML = '<span class="tv-def-k">الفجوة السعرية</span><span class="tv-seg">' +
      '<button type="button" data-def="strict"' + (needGap() ? ' class="is-on"' : '') + '>إلزامية</button>' +
      '<button type="button" data-def="loose"' + (needGap() ? '' : ' class="is-on"') + '>اختيارية</button></span>';
    var condBox = document.createElement('div'); condBox.id = 'tvConds'; condBox.className = 'tv-conds';
    condWrap.appendChild(condT); condWrap.appendChild(defRow); condWrap.appendChild(condBox); pPlan.appendChild(condWrap);
    defRow.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-def]'); if (!b) return;
      store('teylr.def.v1', b.getAttribute('data-def'));
      setTimeout(function () { location.reload(); }, 200);
    });

    var tblWrap = document.createElement('div'); tblWrap.className = 'tv-sec';
    var tblT = document.createElement('div'); tblT.className = 'tv-sec-t'; tblT.textContent = 'القياس على كل فريم';
    var tblBox = document.createElement('div'); tblBox.id = 'tvTbl'; tblBox.className = 'tv-tbl';
    tblWrap.appendChild(tblT); tblWrap.appendChild(tblBox); pPlan.appendChild(tblWrap);

    [['spotData', 'البيانات', pData], ['mtData', 'ميتاتريدر', pData], ['zoneSection', 'الفحص', pCheck]].forEach(function (pair) {
      var n = el(pair[0]); if (!n) return;
      var wrap = document.createElement('div'); wrap.className = 'tv-sec';
      var t = document.createElement('div'); t.className = 'tv-sec-t'; t.textContent = pair[1];
      wrap.appendChild(t); wrap.appendChild(n); pair[2].appendChild(wrap);
    });
    var newsEl = el('scannerSection') || el('scannerBody');
    if (newsEl) {
      var nw = document.createElement('div'); nw.className = 'tv-sec';
      var nt = document.createElement('div'); nt.className = 'tv-sec-t'; nt.textContent = 'الأخبار';
      nw.appendChild(nt); nw.appendChild(newsEl); pNews.appendChild(nw);
    } else {
      pNews.innerHTML = '<div class="tv-sec"><div class="tv-sec-t">الأخبار</div><div class="tv-empty">مفيش أخبار متاحة دلوقتي</div></div>';
    }
  }

  /* ---------- nav ---------- */
  function nav() {
    var nav = el('appNav'); if (!nav || nav.dataset.slim) return; nav.dataset.slim = '1';
    var keep = ['chart', 'conditions'];

    Array.prototype.slice.call(nav.querySelectorAll('.nav-btn')).forEach(function (b) {
      if (keep.indexOf(b.getAttribute('data-view')) < 0) b.style.display = 'none';
    });

  }


  /* ---------- measured probability: his four conditions replayed on the series the app holds ---------- */
  var RANGE = 24, LOOK = 24, ATRN = 14, MULT = 1.5, RR = 2;
  function atrAt(bars, i, len) {
    var sum = 0, n = 0;
    for (var k = Math.max(1, i - len + 1); k <= i; k++) {
      var tr = Math.max(bars[k].h - bars[k].l, Math.abs(bars[k].h - bars[k - 1].c), Math.abs(bars[k].l - bars[k - 1].c));
      sum += tr; n++;
    }
    return n ? sum / n : 0;
  }
  function rangeAt(bars, i, len) {
    var hi = -Infinity, lo = Infinity;
    for (var k = Math.max(0, i - len); k < i; k++) {
      if (bars[k].h > hi) hi = bars[k].h;
      if (bars[k].l < lo) lo = bars[k].l;
    }
    return { hi: hi, lo: lo };
  }
  function openGap(bars, from, to, dir) {
    for (var k = Math.max(1, from); k <= to; k++) {
      var p = bars[k - 1], b = bars[k], filled = false;
      if (dir === 'up' && b.l > p.h) {
        for (var m = k + 1; m <= to; m++) if (bars[m].l <= p.h) { filled = true; break; }
        if (!filled) return { lo: p.h, hi: b.l };
      }
      if (dir === 'dn' && b.h < p.l) {
        for (var m2 = k + 1; m2 <= to; m2++) if (bars[m2].h >= p.l) { filled = true; break; }
        if (!filled) return { lo: b.h, hi: p.l };
      }
    }
    return null;
  }
  function gapOpen(bars, from, to, dir) {
    for (var k = Math.max(1, from); k <= to; k++) {
      var p = bars[k - 1], b = bars[k], filled = false;
      if (dir === 'up' && b.l > p.h) {
        for (var m = k + 1; m <= to; m++) if (bars[m].l <= p.h) { filled = true; break; }
        if (!filled) return true;
      }
      if (dir === 'dn' && b.h < p.l) {
        for (var m2 = k + 1; m2 <= to; m2++) if (bars[m2].h >= p.l) { filled = true; break; }
        if (!filled) return true;
      }
    }
    return false;
  }
  function scan(bars, needGap) {
    var out = [];
    for (var i = RANGE + 2; i < bars.length - 1; i++) {
      var r = rangeAt(bars, i, RANGE), b = bars[i];
      var up = b.h > r.hi && b.c < r.hi, dn = b.l < r.lo && b.c > r.lo;
      if (!up && !dn) continue;
      var dir = up ? 'up' : 'dn', trig = -1;
      for (var j = i + 1; j <= Math.min(i + LOOK, bars.length - 1); j++) {
        if (dir === 'up' && bars[j].c > r.hi) { trig = j; break; }
        if (dir === 'dn' && bars[j].c < r.lo) { trig = j; break; }
      }
      if (trig < 0) continue;
      if (needGap !== false && !gapOpen(bars, i - RANGE, trig, dir)) continue;
      var a = atrAt(bars, trig, ATRN);
      if (!(a > 0)) continue;
      var entry = bars[trig].c;
      var stop = dir === 'up' ? entry - a * MULT : entry + a * MULT;
      var target = dir === 'up' ? entry + a * MULT * RR : entry - a * MULT * RR;
      var res = null;
      for (var k = trig + 1; k <= Math.min(trig + LOOK, bars.length - 1); k++) {
        var bb = bars[k];
        if (dir === 'up') { if (bb.l <= stop) { res = 'loss'; break; } if (bb.h >= target) { res = 'win'; break; } }
        else { if (bb.h >= stop) { res = 'loss'; break; } if (bb.l <= target) { res = 'win'; break; } }
      }
      out.push({ i: i, trig: trig, dir: dir, res: res, t: bars[trig].t });
      i = trig;
    }
    return out;
  }
  function stats(setups) {
    var w = 0, l = 0, first = null, last = null;
    setups.forEach(function (s) {
      if (s.res === 'win') w++;
      else if (s.res === 'loss') l++;
      if (first == null) first = s.t;
      last = s.t;
    });
    var n = w + l;
    return { w: w, l: l, n: n, rate: n ? Math.round((w / n) * 100) : null, first: first, last: last, all: setups.length };
  }
  function span(a, b) {
    if (!a || !b) return '';
    var d = Math.max(1, Math.round((b - a) / 86400));
    if (d < 60) return d + ' يوم';
    if (d < 400) return Math.round(d / 30) + ' شهر';
    return (Math.round(d / 365 * 10) / 10) + ' سنة';
  }
  function liveSetup(bars) {
    if (!bars || bars.length < RANGE + 3) return null;
    var n = bars.length, sweep = null;
    for (var k = n - 1; k >= Math.max(1, n - RANGE); k--) {
      var bb = bars[k], rr = rangeAt(bars, k, RANGE);
      if (bb.h > rr.hi && bb.c < rr.hi) { sweep = { dir: 'up', i: k, r: rr }; break; }
      if (bb.l < rr.lo && bb.c > rr.lo) { sweep = { dir: 'dn', i: k, r: rr }; break; }
    }
    if (!sweep) return null;
    var last = bars[n - 1], met = 1;
    if (last.c >= sweep.r.lo && last.c <= sweep.r.hi) met++;              /* رجوع للمنطقة */
    if (gapOpen(bars, sweep.i - RANGE, n - 1, sweep.dir)) met++;           /* فجوة سعرية */
    var broke = false;
    for (var j = sweep.i + 1; j < n; j++) {
      if (sweep.dir === 'up' ? bars[j].c > sweep.r.hi : bars[j].c < sweep.r.lo) { broke = true; break; }
    }
    if (broke) met++;                                                      /* إغلاق بره المدى */
    return { dir: sweep.dir, met: met };
  }
  var _btCache = {};
  function backtest(tf, bars) {
    if (!bars || bars.length < 60) return null;
    var key = tf + '|' + DEF + '|' + bars.length + '|' + bars[bars.length - 1].t;
    if (_btCache[key]) return _btCache[key];
    var st = stats(scan(bars, needGap()));
    st.span = span(st.first, st.last);
    _btCache = {}; _btCache[key] = st;
    return st;
  }

  /* ---------- ONE evaluator: the four rules, evaluated once per bar. Everything on screen reads this. ---------- */
  function evalState(bars, i) {
    if (!bars || bars.length < RANGE + 3) return null;
    if (i == null) i = bars.length - 1;
    var sweep = null;
    for (var k = i; k >= Math.max(1, i - RANGE + 1); k--) {
      var bb = bars[k], rr = rangeAt(bars, k, RANGE);
      if (bb.h > rr.hi && bb.c < rr.hi) { sweep = { dir: 'up', i: k, r: rr }; break; }
      if (bb.l < rr.lo && bb.c > rr.lo) { sweep = { dir: 'dn', i: k, r: rr }; break; }
    }
    if (!sweep) return { dir: null, met: 0, conds: [false, false, false, false], sweep: null };
    var last = bars[i], c1 = true, c2 = false, c3 = false, c4 = false;
    /* 1 سحب سيولة: a wick through the range that closed back inside */
    if (last.c >= sweep.r.lo && last.c <= sweep.r.hi) c2 = true;
    if (gapOpen(bars, sweep.i - RANGE, i, sweep.dir)) c3 = true;
    for (var j = sweep.i + 1; j <= i; j++) {
      if (sweep.dir === 'up' ? bars[j].c > sweep.r.hi : bars[j].c < sweep.r.lo) { c4 = true; break; }
    }
    var met = (c1 ? 1 : 0) + (c2 ? 1 : 0) + (c3 ? 1 : 0) + (c4 ? 1 : 0);
    return { dir: sweep.dir, met: met, conds: [c1, c2, c3, c4], sweep: sweep };
  }
  function metOf(st) { return !st ? 0 : (needGap() ? st.met : (st.met - (st.conds[2] ? 0 : 1))); }
  function maxOf() { return needGap() ? 4 : 3; }
  function strengthOf(met) { var mx = maxOf(); return met >= mx ? 'قوي' : met >= mx - 1 ? 'متوسط' : 'ضعيف'; }
  function wordOf(dir) { return dir === 'up' ? 'شراء' : dir === 'dn' ? 'بيع' : 'مفيش سيت أب'; }

  /* per timeframe, both definitions, each on the longest history that timeframe holds */
  var _tbl = null;
  function table() {
    if (_tbl) return _tbl;
    var keys = ['15', '30', '60', '240', '1d', '1w'], rows = [];
    keys.forEach(function (k) {
      var b = null;
      try { b = window.TEYLR_SERIES ? window.TEYLR_SERIES(k) : null; } catch (e) {}
      if (!b || b.length < 60) { rows.push({ tf: k, bars: b ? b.length : 0, strict: null, loose: null }); return; }
      var st = stats(scan(b, true)), lo = stats(scan(b, false));
      st.span = span(st.first, st.last); lo.span = span(lo.first, lo.last);
      rows.push({ tf: k, bars: b.length, strict: st, loose: lo });
    });
    _tbl = rows;
    return rows;
  }
  function rateLine(st, tf) {
    if (!st) return '—';
    if (st.all === 0) return 'مفيش حالات';
    if (st.n === 0) return st.all + ' سيت أب · ولا واحد اتحسم';
    var t = st.rate + '% · ' + st.n + ' حالة' + (st.n < 30 ? ' · عيّنة صغيرة' : '');
    return t;
  }
  function renderTable() {
    var host = el('tvTbl'); if (!host) return;
    var rows = table(), h = '<div class="tv-tbl-head"><span>الفريم</span><span>٤ شروط</span><span>٣ شروط</span></div>';
    rows.forEach(function (r) {
      h += '<div class="tv-tbl-row"><span>' + (TFS[r.tf] || r.tf) + '</span>' +
           '<span>' + rateLine(r.strict) + '</span>' +
           '<span>' + rateLine(r.loose) + '</span></div>';
    });
    host.innerHTML = h;
  }
  function condRows() {
    var bars = series(), st = evalState(bars);
    var names = ['سحب سيولة', 'رجوع للمنطقة', 'فجوة سعرية', 'إغلاق بره المدى'];
    var last = bars && bars.length ? bars[bars.length - 1] : null;
    var out = [];
    for (var i = 0; i < 4; i++) {
      var ok = st ? st.conds[i] : false;
      var reading = '', side = '';
      if (st && st.sweep) {
        var sw = st.sweep, r = sw.r, up = sw.dir === 'up';
        if (i === 0) {
          reading = up ? 'ذيل ' + num(bars[sw.i].h) + ' فوق ' + num(r.hi) + ' · قفل ' + num(bars[sw.i].c)
                       : 'ذيل ' + num(bars[sw.i].l) + ' تحت ' + num(r.lo) + ' · قفل ' + num(bars[sw.i].c);
          side = up ? 'فوق' : 'تحت';
        } else if (i === 1) {
          var inside = last && last.c >= r.lo && last.c <= r.hi;
          reading = last ? (inside ? 'قفل ' + num(last.c) + ' داخل ' + num(r.lo) + ' – ' + num(r.hi)
                                   : 'آخر قفل ' + num(last.c) + ' بره ' + num(r.lo) + ' – ' + num(r.hi)) : '';
          side = inside ? 'جوه' : 'بره';
        } else if (i === 2) {
          var g = openGap(bars, sw.i - RANGE, bars.length - 1, sw.dir);
          reading = g ? num(g.lo) + ' – ' + num(g.hi) : 'مفيش فجوة مفتوحة';
          side = g ? (up ? 'فوق' : 'تحت') : '—';
        } else {
          var lvl = up ? r.hi : r.lo;
          /* a condition that is not met must describe the threshold, never claim the close happened */
          reading = last ? (ok ? 'قفل ' + num(last.c) + ' ' + (up ? 'فوق ' : 'تحت ') + num(lvl)
                               : 'لسه ما قفلش ' + (up ? 'فوق ' : 'تحت ') + num(lvl) + ' · آخر قفل ' + num(last.c)) : '';
          side = up ? 'فوق' : 'تحت';
        }
      }
      var opt = (i === 2 && !needGap());
      out.push({ name: names[i], ok: ok, reading: reading, side: side, opt: opt });
    }
    return out;
  }
  function condsHTML() {
    var rows = condRows(), h = '';
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      var cls = r.opt ? 'is-opt' : (r.ok ? 'is-ok' : 'is-no');
      var mark = r.opt ? 'اختيارية' : (r.ok ? '✓' : '✗');
      h += '<div class="tv-cond ' + cls + '">' +
             '<div class="tv-cond-top"><span class="tv-cond-n">' + r.name + '</span>' +
             '<span class="tv-cond-s">' + (r.side || '') + '</span><b>' + mark + '</b></div>' +
             (r.reading ? '<div class="tv-cond-r">' + r.reading + '</div>' : '') +
           '</div>';
    }
    return h;
  }
  function renderConds() {
    var a = el('tvConds'); if (a) a.innerHTML = condsHTML();
    var b = el('tvConds2'); if (b) b.innerHTML = condsHTML();
  }

  /* ---------- arrows drawn from the same rules as the panel ---------- */
  window.TEYLR_ARROWS = function (ctx, bars, from, to, xOf, yOf) {
    try {
      var setups = scan(bars, needGap());
      for (var i = 0; i < setups.length; i++) {
        var st = setups[i];
        if (st.trig < from || st.trig >= to) continue;
        var b = bars[st.trig], up = st.dir === 'up';
        var x = xOf(st.trig - from);
        var y = up ? yOf(b.l) + 15 : yOf(b.h) - 15;
        ctx.save();
        ctx.fillStyle = up ? '#0f7a56' : '#a83426';
        ctx.beginPath();
        if (up) { ctx.moveTo(x, y - 7); ctx.lineTo(x + 5.5, y + 3.5); ctx.lineTo(x - 5.5, y + 3.5); }
        else { ctx.moveTo(x, y + 7); ctx.lineTo(x + 5.5, y - 3.5); ctx.lineTo(x - 5.5, y - 3.5); }
        ctx.closePath(); ctx.fill();
        if (st.re != null && st.re >= from && st.re < to) {
          var rb = bars[st.re], rx = xOf(st.re - from), ry = yOf(rb.c);
          ctx.beginPath();
          ctx.arc(rx, ry, 4.5, 0, 6.2832);
          ctx.lineWidth = 1.6;
          ctx.strokeStyle = up ? '#0F6B4A' : '#B23B2E';
          ctx.stroke();
        }
        ctx.restore();
      }
    } catch (e) {}
  };
  /* ---------- panel values ---------- */
  function levels(s) {
    if (!s || s.length < 5) return null;
    var from = Math.max(0, s.length - 24), hi = -Infinity, lo = Infinity;
    for (var i = from; i < s.length; i++) { if (s[i].h > hi) hi = s[i].h; if (s[i].l < lo) lo = s[i].l; }
    return { hi: hi, lo: lo };
  }
  function nearestParts(price, lv) {
    if (!lv) return null;
    var up = lv.hi, dn = lv.lo, dUp = up - price, dDn = price - dn;
    var first = dUp <= dDn ? { side: 'فوق', v: up, d: dUp, o: { side: 'تحت', v: dn } }
                           : { side: 'تحت', v: dn, d: dDn, o: { side: 'فوق', v: up } };
    if (first.d <= 3) return { value: 'السعر على المستوى', meta: 'التالي ' + first.o.side + ' ' + num(first.o.v) };
    return { value: num(first.v), meta: first.side + ' · ' + (first.d < 10 ? first.d.toFixed(1) : String(Math.round(first.d))) + ' نقطة' };
  }
  function nearest(price, lv) {
    if (!lv) return '—';
    var up = lv.hi, dn = lv.lo;
    var dUp = up - price, dDn = price - dn;
    var first = dUp <= dDn ? { side: 'فوق', v: up, d: dUp, other: { side: 'تحت', v: dn, d: dDn } }
                           : { side: 'تحت', v: dn, d: dDn, other: { side: 'فوق', v: up, d: dUp } };
    /* a distance of a few piasters is not information: say it plainly and give the level that matters */
    if (first.d <= 3) {
      return 'على المستوى · التالي ' + first.other.side + ' ' + num(first.other.v);
    }
    var d = first.d < 10 ? first.d.toFixed(1) : String(Math.round(first.d));
    return first.side + ' ' + num(first.v) + ' · ' + d;
  }
  function readState() {
    var st = '—', cls = '';
    var side = '—';
    var cd = el('chartCond');
    if (cd) {
      var txt = cd.innerText || '';
      var m = txt.match(/الأقوى:\s*(\S+)\s*·\s*فوق\s*(\d+)\s*مقابل\s*تحت\s*(\d+)/);
      if (m) side = m[1] + ' · ' + m[2] + ' / ' + m[3];
      else { var m2 = txt.match(/الأقوى:\s*(\S+)/); if (m2) side = m2[1]; }
    }
    var s = series();
    var price = s && s.length ? s[s.length - 1].c : null;
    return { st: st, cls: cls, side: side, price: price, s: s };
  }
  function paint() {
    var tf = activeTf();
    var t = el('tvTf'); if (t) t.textContent = TFS[tf] || '4H';
    var ageText = '';
    var ageEl = el('tvAge');
    if (ageEl) {
      var bars0 = series(), lastBar = bars0 && bars0.length ? bars0[bars0.length - 1] : null;
      if (lastBar) {
        var mins = Math.max(0, Math.round((Date.now() / 1000 - lastBar.t) / 60));
        var d = new Date(lastBar.t * 1000);
        var hh = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
        ageText = hh + ' · ' + (mins < 60 ? mins + ' د' : Math.round(mins / 60) + ' س');
        ageEl.textContent = ageText;
      } else ageEl.textContent = 'مفيش بيانات';
    }
    var s = readState();
    var e1 = el('tvState'), e2 = el('tvSide'), e3 = el('tvPrice'), e4 = el('tvLevel'), e5 = el('tvProb');
    if (e1) { e1.textContent = s.st; e1.className = 'tv-v ' + s.cls; }
    /* verdict from the live setup, then the measured rate from the same four rules replayed on this series */
    var live = evalState(s.s);
    /* a direction needs at least two of the four conditions confirmed */
    var MIN_SIG = 2;
    var met = live && live.dir ? metOf(live) : 0;
    if (e2) {
      if (!live || !live.dir) { e2.textContent = 'مفيش سيت أب'; e2.className = 'tv-v tv-big'; }
      else if (met < MIN_SIG) { e2.textContent = 'لا إشارة'; e2.className = 'tv-v tv-big is-idle'; }
      else {
        e2.textContent = wordOf(live.dir);
        e2.className = 'tv-v tv-big ' + (live.dir === 'up' ? 'is-ok' : 'is-no');
      }
    }
    var sm = el('tvStrMeta');
    if (sm) sm.textContent = live && live.dir ? metOf(live) + '/' + maxOf() : '';
    if (e1) {
      var full = live && live.dir && metOf(live) >= maxOf();
      e1.textContent = !live || !live.dir ? '—' : (full ? 'قوية' : metOf(live) >= maxOf() - 1 ? 'متوسطة' : 'ضعيفة');
      e1.className = 'tv-v' + (!live || !live.dir ? '' : (full ? ' is-ok' : ''));
    }
    var pm = el('tvProbMeta');
    if (e5) {
      var st2 = backtest(tf, s.s);
      if (!st2 || st2.all === 0) {
        var _sr = (s && s.s) || [];
        var _dspan = _sr.length > 1 ? Math.round((_sr[_sr.length - 1].t - _sr[0].t) / 86400) : 0;
        e5.textContent = _dspan > 0 ? 'مفيش سيت أب في آخر ' + _dspan + ' يوم' : 'مفيش سيت أب في آخر الفترة';
        e5.className = 'tv-v tv-mid';
        if (pm) pm.textContent = '';
      } else if (st2.n === 0) {
        e5.textContent = 'مفيش حسم'; e5.className = 'tv-v tv-mid';
        if (pm) pm.textContent = st2.all + ' سيت أب · ولا واحد اتحسم';
      } else {
        e5.textContent = st2.rate + '%';
        if (pm) pm.textContent = 'على ' + st2.n + ' صفقة · ' + st2.span + ' · ' + (TFS[tf] || '4H') +
          (st2.n < 30 ? ' · عيّنة صغيرة' : '') + ' · الفجوة ' + (needGap() ? 'إلزامية' : 'اختيارية');
        e5.className = 'tv-v tv-big' + (st2.n < 30 ? ' is-warn' : '');
      }
    }
    if (e3) e3.textContent = s.price == null ? '—' : num(s.price);
    var pa = el('tvPriceAge'); if (pa) pa.textContent = ageText;
    var hn = el('tvHonestT');
    if (hn) {
      var _at = CANDLE_AT || window.__CANDLE_AT || null;
      var _fa = _at ? Math.round((Date.now() - _at) / 60000) : null;
      var _fs = '';
      if (_fa != null && _fa >= 0) {
        var _fd = new Date(_at);
        var _fh = String(_fd.getHours()).padStart(2, '0') + ':' + String(_fd.getMinutes()).padStart(2, '0');
        _fs = ' · ملف الشموع ' + _fh + (_fa >= 20 ? ' · متأخر ' + _fa + ' د' : '') + (window.__CANDLE_STALE ? ' · فريم ناقص' : '');
      }
      hn.textContent = 'سعر سبوت حقيقي · آخر شمعة ' + (ageText || 'مفيش بيانات') + _fs;
    }
    if (e4) {
      var lv = levels(s.s), nst = s.price == null ? null : nearestParts(s.price, lv);
      e4.textContent = nst ? nst.value : '—';
      var ld = el('tvLevelDist'); if (ld) ld.textContent = nst ? nst.meta : '';
    }
    renderConds(); renderTable();

  }

  /* ---------- chart fills the screen ---------- */
  function fit() {
    var cv = el('levelChart'); if (!cv) return;
    var nav = el('appNav'); var navH = nav ? nav.getBoundingClientRect().height : 62;
    var top = cv.getBoundingClientRect().top;
    var hgt = Math.max(260, Math.round(window.innerHeight - top - navH - 4));
    if (Math.abs((parseFloat(cv.style.height) || 0) - hgt) > 2) {
      cv.style.height = hgt + 'px';
      window.dispatchEvent(new Event('resize'));
    }
  }

  function boot() {
    var vc = document.getElementById('viewConditions');
    if (vc && !document.getElementById('tvConds2')) {
      var cb = document.createElement('div'); cb.id = 'tvConds2'; cb.className = 'tv-conds tv-conds-screen';
      vc.insertBefore(cb, vc.firstChild);
    }
    buildHead(); buildPanel(); movePanels(); nav(); paint();
    var cv0 = document.querySelector('[data-view="chart"]'); if (cv0) cv0.click();
    setTimeout(toTop, 1500); setTimeout(paint, 2000);
    setTimeout(fit, 400); setTimeout(fit, 1400);
    window.addEventListener('resize', function () { setTimeout(fit, 80); });
    setInterval(paint, 2500);
    document.addEventListener('click', function (e) {
      var t = e.target;
      if (!t || !t.closest) return;
      if (t.closest('[data-view]')) {
        setTimeout(paint, 300); setTimeout(fit, 120);
        for (var k = 0; k < 20; k++) setTimeout(toTop, k * 80);
      }
      if (t.id === 'tvClose') close();
      if (t.id === 'tvHonestI') open();
      if (t.id === 'tvInfo') { var sh = el('tvSheet'); if (sh) sh.classList.toggle('tv-prose'); }
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(boot, 1200); });
  else setTimeout(boot, 1200);
})();
