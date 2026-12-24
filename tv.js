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
  /* one definition at a time; default is his rule set as he described it: the gap is required */
  var DEF = load('teylr.def.v1') === 'loose' ? 'loose' : 'strict';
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
      '<button class="tv-menu" id="tvMenu" aria-label="الإعدادات">⋯</button>';
    var page = el('viewChart');
    page.parentNode.insertBefore(h, page);
    el('tvMenu').addEventListener('click', open);
  }
  function buildPanel() {
    if (el('tvDec')) return;
    var p = document.createElement('div'); p.id = 'tvDec'; p.className = 'tv-dec';
    p.innerHTML = '<div class="tv-row"><span class="tv-k">القرار</span><span class="tv-v" id="tvSide">—</span></div>' +
      '<div class="tv-row"><span class="tv-k">الاحتمال</span><span class="tv-v" id="tvProb">—</span></div>' +
      '<div class="tv-row"><span class="tv-k">الحالة</span><span class="tv-v" id="tvState">—</span></div>' +
      '<div class="tv-row"><span class="tv-k">السعر</span><span class="tv-v" id="tvPrice">—</span></div>' +
      '<div class="tv-row"><span class="tv-k">أقرب مستوى</span><span class="tv-v" id="tvLevel">—</span></div>';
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
      '<div class="tv-ind-row" data-ind="macd"><label class="tv-ind-name"><input type="checkbox" id="tvMacdOn" checked><span>MACD</span></label>' +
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
    function applyMacd() {
      var f = Math.max(2, Math.min(60, parseInt(root.querySelector('#tvMacdF').value, 10) || 9));
      var s = Math.max(3, Math.min(120, parseInt(root.querySelector('#tvMacdS').value, 10) || 50));
      var g = Math.max(2, Math.min(60, parseInt(root.querySelector('#tvMacdG').value, 10) || 6));
      store('teylr.macd.v1', JSON.stringify({ fast: f, slow: s, sig: g }));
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

    var tfWrap = document.createElement('div'); tfWrap.className = 'tv-sec';
    var tfTitle = document.createElement('div'); tfTitle.className = 'tv-sec-t'; tfTitle.textContent = 'الفريم';
    tfWrap.appendChild(tfTitle);
    var tf = el('crtTfRow');
    if (tf) {
      tfWrap.appendChild(tf);
      tf.style.display = 'flex'; tf.style.position = 'static'; tf.style.flexWrap = 'wrap'; tf.style.gap = '6px'; tf.style.marginTop = '6px';
    }
    body.appendChild(tfWrap);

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
    condWrap.appendChild(condT); condWrap.appendChild(defRow); condWrap.appendChild(condBox); body.appendChild(condWrap);
    defRow.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-def]'); if (!b) return;
      store('teylr.def.v1', b.getAttribute('data-def'));
      setTimeout(function () { location.reload(); }, 200);
    });

    var tblWrap = document.createElement('div'); tblWrap.className = 'tv-sec';
    var tblT = document.createElement('div'); tblT.className = 'tv-sec-t'; tblT.textContent = 'القياس على كل فريم';
    var tblBox = document.createElement('div'); tblBox.id = 'tvTbl'; tblBox.className = 'tv-tbl';
    tblWrap.appendChild(tblT); tblWrap.appendChild(tblBox); body.appendChild(tblWrap);

    [['spotData', 'البيانات'], ['mtData', 'ميتاتريدر'], ['zoneSection', 'المناطق']].forEach(function (pair) {
      var n = el(pair[0]); if (!n) return;
      var wrap = document.createElement('div'); wrap.className = 'tv-sec';
      var t = document.createElement('div'); t.className = 'tv-sec-t'; t.textContent = pair[1];
      wrap.appendChild(t); wrap.appendChild(n); body.appendChild(wrap);
    });
  }

  /* ---------- nav ---------- */
  function nav() {
    var nav = el('appNav'); if (!nav || nav.dataset.slim) return; nav.dataset.slim = '1';
    var keep = ['chart', 'conditions'];
    var more = document.createElement('button');
    more.type = 'button'; more.className = 'nav-btn'; more.innerHTML = '<span>المزيد</span>';
    more.addEventListener('click', open);
    Array.prototype.slice.call(nav.querySelectorAll('.nav-btn')).forEach(function (b) {
      if (keep.indexOf(b.getAttribute('data-view')) < 0) b.style.display = 'none';
    });
    var condBtn = nav.querySelector('[data-view="conditions"]');
    if (condBtn) condBtn.addEventListener('click', function (e) {
      e.preventDefault(); e.stopPropagation(); open();
    }, true);
    nav.appendChild(more);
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
  function renderConds() {
    var host = el('tvConds'); if (!host) return;
    var st = evalState(series());
    var names = ['سحب سيولة', 'رجوع للمنطقة', 'فجوة سعرية', 'إغلاق بره المدى'];
    var h = '';
    for (var i = 0; i < 4; i++) {
      var ok = st ? st.conds[i] : false;
      var opt = (i === 2 && !needGap());
      h += '<div class="tv-cond ' + (opt ? 'is-opt' : (ok ? 'is-ok' : 'is-no')) + '"><span>' + names[i] +
           '</span><b>' + (opt ? 'اختيارية' : (ok ? '✓' : '✗')) + '</b></div>';
    }
    host.innerHTML = h;
  }

  window.__TVSCAN = function (b, g) { return scan(b, g); };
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
    var s = readState();
    var e1 = el('tvState'), e2 = el('tvSide'), e3 = el('tvPrice'), e4 = el('tvLevel'), e5 = el('tvProb');
    if (e1) { e1.textContent = s.st; e1.className = 'tv-v ' + s.cls; }
    /* verdict from the live setup, then the measured rate from the same four rules replayed on this series */
    var live = evalState(s.s);
    if (e2) {
      if (!live || !live.dir) { e2.textContent = 'مفيش سيت أب'; e2.className = 'tv-v'; }
      else {
        e2.textContent = wordOf(live.dir) + ' · ' + strengthOf(metOf(live)) + ' · ' + metOf(live) + '/' + maxOf();
        e2.className = 'tv-v ' + (live.dir === 'up' ? 'is-ok' : 'is-no');
      }
    }
    /* الحالة comes from the same evaluator, so the verdict can never contradict it */
    if (e1) {
      var full = live && live.dir && metOf(live) >= maxOf();
      var stWord = !live || !live.dir ? 'مفيش سيت أب' : (full ? 'كامل' : 'ناقص ' + metOf(live) + '/' + maxOf());
      e1.textContent = stWord + (live && live.dir ? ' · ' + (live.dir === 'up' ? 'فوق' : 'تحت') : '');
      e1.className = 'tv-v ' + (!live || !live.dir ? '' : (full ? 'is-ok' : 'is-no'));
    }
    if (e5) {
      var st2 = backtest(tf, s.s);
      if (!st2 || st2.all === 0) { e5.textContent = 'مفيش حالات كفاية على الفريم ده'; e5.className = 'tv-v'; }
      else if (st2.n === 0) { e5.textContent = st2.all + ' سيت أب · ولا واحد اتحسم · ' + (TFS[tf] || '4H'); e5.className = 'tv-v is-no'; }
      else {
        var txt = st2.rate + '% · ' + st2.n + ' حالة · ' + (TFS[tf] || '4H') + ' · ' + st2.span +
                  ' · الفجوة ' + (needGap() ? 'إلزامية' : 'اختيارية');
        if (st2.n < 30) { txt += ' · عيّنة صغيرة'; e5.className = 'tv-v is-no'; }
        else e5.className = 'tv-v';
        e5.textContent = txt;
      }
    }
    if (e3) e3.textContent = s.price == null ? '—' : num(s.price);
    if (e4) e4.textContent = s.price == null ? '—' : nearest(s.price, levels(s.s));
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
    buildHead(); buildPanel(); movePanels(); nav(); paint(); setTimeout(toTop, 1500);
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
      if (t.id === 'tvInfo') { var sh = el('tvSheet'); if (sh) sh.classList.toggle('tv-prose'); }
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(boot, 1200); });
  else setTimeout(boot, 1200);
})();
