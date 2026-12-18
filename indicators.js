/* Teylr — مصفوفة المؤشرات. ملف مستقل بيقرا نفس شموع GC=F ويرسم جدول التقاطع. */
(function () {
    'use strict';

    var SRC = 'https://r.jina.ai/https://query1.finance.yahoo.com/v8/finance/chart/GC%3DF';
    var CACHE_KEY = 'teylr.ind.v1';
    var CFG_KEY = 'teylr.macd.v1';
    var TF = [
        { id: '5m', label: 'خمس دقايق', interval: '5m', range: '5d' },
        { id: '15m', label: 'ربع ساعة', interval: '15m', range: '5d' },
        { id: '1h', label: 'ساعة', interval: '60m', range: '60d' },
        { id: '4h', label: 'أربع ساعات', interval: '60m', range: '60d' }
    ];

    function $(id) { return document.getElementById(id); }
    function num(v) { var n = parseFloat(String(v == null ? '' : v).replace(/,/g, '')); return isFinite(n) ? n : NaN; }
    function fmt(n, d) {
        if (n == null || !isFinite(n)) return '—';
        d = (d == null) ? 2 : d;
        var s = Math.abs(n).toFixed(d).split('.');
        s[0] = s[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
        return (n < 0 ? '−' : '') + s.join('.');
    }

    function readCfg() {
        var d = { fast: 9, slow: 50, sig: 6 };
        try {
            var o = JSON.parse(localStorage.getItem(CFG_KEY) || 'null');
            if (o && o.fast > 0 && o.slow > 0 && o.sig > 0) return o;
        } catch (e) {}
        return d;
    }
    function writeCfg(o) { try { localStorage.setItem(CFG_KEY, JSON.stringify(o)); } catch (e) {} }

    function readCache() {
        try { return JSON.parse(localStorage.getItem(CACHE_KEY) || 'null'); } catch (e) { return null; }
    }
    function writeCache(o) { try { localStorage.setItem(CACHE_KEY, JSON.stringify(o)); } catch (e) {} }

    function appCandles() {
        try {
            var c = JSON.parse(localStorage.getItem('teylr.candles.v1') || 'null');
            if (!c) return null;
            var out = {};
            if (c.bars15 && c.bars15.length) out['15m'] = c.bars15;
            if (c.bars4 && c.bars4.length) out['4h'] = c.bars4;
            if (c.bars1d && c.bars1d.length) out['1d'] = c.bars1d;
            return out;
        } catch (e) { return null; }
    }

    function parseChart(text) {
        var i = text.indexOf('{"chart"');
        if (i < 0) throw new Error('الرد مش شموع');
        var d = JSON.parse(text.slice(i));
        var res = d.chart && d.chart.result && d.chart.result[0];
        if (!res || !res.timestamp) throw new Error('مفيش شموع');
        var q = res.indicators.quote[0], out = [];
        for (var k = 0; k < res.timestamp.length; k++) {
            var o = q.open[k], h = q.high[k], l = q.low[k], c = q.close[k];
            if (o == null || h == null || l == null || c == null) continue;
            out.push({ t: res.timestamp[k], o: o, h: h, l: l, c: c });
        }
        return out;
    }

    function toFourHour(bars) {
        var out = [], cur = null;
        bars.forEach(function (b) {
            var bucket = Math.floor(b.t / 14400) * 14400;
            if (!cur || cur.t !== bucket) {
                if (cur) out.push(cur);
                cur = { t: bucket, o: b.o, h: b.h, l: b.l, c: b.c };
            } else {
                if (b.h > cur.h) cur.h = b.h;
                if (b.l < cur.l) cur.l = b.l;
                cur.c = b.c;
            }
        });
        if (cur) out.push(cur);
        return out;
    }

    /* ---------- مؤشرات ---------- */
    function emaSeries(vals, p) {
        var k = 2 / (p + 1), out = [], prev = null;
        for (var i = 0; i < vals.length; i++) {
            var v = vals[i];
            if (v == null || !isFinite(v)) { out.push(prev); continue; }
            prev = (prev == null) ? v : (v * k + prev * (1 - k));
            out.push(prev);
        }
        return out;
    }
    function smaSeries(vals, p) {
        var out = [], sum = 0;
        for (var i = 0; i < vals.length; i++) {
            sum += (vals[i] == null ? 0 : vals[i]);
            if (i >= p) sum -= (vals[i - p] == null ? 0 : vals[i - p]);
            out.push(i >= p - 1 ? sum / p : null);
        }
        return out;
    }
    /* Wilder ATR: TR لكل شمعة، البداية متوسط بسيط لأول p، وبعدها ((السابق×(p−1))+TR)/p */
    function atrSeries(bars, p) {
        var trs = [], i;
        for (i = 1; i < bars.length; i++) {
            var b = bars[i], pv = bars[i - 1];
            trs.push(Math.max(b.h - b.l, Math.abs(b.h - pv.c), Math.abs(b.l - pv.c)));
        }
        var out = new Array(bars.length).fill(null);
        if (trs.length < p) return out;
        var sum = 0;
        for (i = 0; i < p; i++) sum += trs[i];
        var atr = sum / p;
        out[p] = atr;
        for (i = p; i < trs.length; i++) {
            atr = ((atr * (p - 1)) + trs[i]) / p;
            out[i + 1] = atr;
        }
        return out;
    }
    function atrClosed(bars, p) {
        var s = atrSeries(bars, p);
        for (var i = s.length - 2; i >= 0; i--) if (s[i] != null) return s[i];
        return null;
    }

    function indRsi(bars, p) {
        p = p || 14;
        if (bars.length < p + 2) return null;
        var gain = 0, loss = 0, i;
        for (i = 1; i <= p; i++) {
            var d = bars[i].c - bars[i - 1].c;
            if (d >= 0) gain += d; else loss -= d;
        }
        var ag = gain / p, al = loss / p;
        for (i = p + 1; i < bars.length; i++) {
            var dd = bars[i].c - bars[i - 1].c;
            ag = (ag * (p - 1) + Math.max(dd, 0)) / p;
            al = (al * (p - 1) + Math.max(-dd, 0)) / p;
        }
        if (ag + al === 0) return { bull: true, value: 50, extreme: false };
        var rsi = 100 - (100 / (1 + ag / al));
        return { bull: rsi > 50, value: rsi, extreme: (rsi > 70 || rsi < 30) };
    }

    function indEma(bars, p) {
        if (bars.length < p + 2) return null;
        var e = emaSeries(bars.map(function (b) { return b.c; }), p);
        var v = e[e.length - 1], c = bars[bars.length - 1].c;
        if (v == null) return null;
        return { bull: c > v, value: v, close: c };
    }

    function indMacd(bars, cfg) {
        if (bars.length < cfg.slow + cfg.sig + 2) return null;
        var closes = bars.map(function (b) { return b.c; });
        var ef = emaSeries(closes, cfg.fast), es = emaSeries(closes, cfg.slow);
        var line = closes.map(function (_, i) {
            return (ef[i] == null || es[i] == null) ? null : (ef[i] - es[i]);
        });
        var sig = smaSeries(line, cfg.sig);
        var i2 = line.length - 1;
        if (line[i2] == null || sig[i2] == null) return null;
        var hist = line[i2] - sig[i2];
        return { bull: line[i2] > sig[i2] && hist > 0, value: line[i2], sig: sig[i2], hist: hist };
    }

    function indSuperTrend(bars, period, mult) {
        period = period || 10; mult = mult || 3;
        if (bars.length < period + 5) return null;
        var atr = atrSeries(bars, period);
        var up = null, lo = null, trend = 1, prevC = null;
        for (var i = 0; i < bars.length; i++) {
            var b = bars[i], a = atr[i];
            if (a == null || prevC == null) { prevC = b.c; continue; }
            var hl2 = (b.h + b.l) / 2;
            var bu = hl2 + mult * a, bl = hl2 - mult * a;
            var fu = (up == null) ? bu : ((bu < up || prevC > up) ? bu : up);
            var fl = (lo == null) ? bl : ((bl > lo || prevC < lo) ? bl : lo);
            trend = (prevC > fu) ? 1 : ((prevC < fl) ? -1 : trend);
            up = fu; lo = fl; prevC = b.c;
        }
        var line = trend === 1 ? lo : up;
        return { bull: trend === 1, value: line };
    }

    function indRangeFilter(bars, per, mult) {
        per = per || 100; mult = mult || 3;
        if (bars.length < per + 5) return null;
        var smooth = [], i, j;
        for (i = 0; i < bars.length; i++) {
            if (i === 0) { smooth.push(null); continue; }
            var from = Math.max(1, i - per + 1), sum = 0, cnt = 0;
            for (j = from; j <= i; j++) {
                sum += Math.max(bars[j].h, bars[j - 1].c) - Math.min(bars[j].l, bars[j - 1].c);
                cnt++;
            }
            smooth.push(cnt >= per ? sum / cnt : null);
        }
        var emaR = emaSeries(smooth, 2 * per - 1);
        var filter = null, dir = 1, prevC = null;
        for (i = 0; i < bars.length; i++) {
            var b = bars[i], r = emaR[i];
            if (r == null || prevC == null) { prevC = b.c; continue; }
            if (filter == null) filter = b.c;
            if (b.c > filter + mult * r) { filter = b.c - mult * r; dir = 1; }
            else if (b.c < filter - mult * r) { filter = b.c + mult * r; dir = -1; }
            prevC = b.c;
        }
        return { bull: dir === 1, value: filter };
    }

    function buildColumn(bars, cfg) {
        var rows = [];
        var e24 = indEma(bars, 24), e50 = indEma(bars, 50), e200 = indEma(bars, 200);
        var mac = indMacd(bars, cfg), st = indSuperTrend(bars, 10, 3), rf = indRangeFilter(bars, 100, 3);
        rows.push({ key: 'ema24', name: 'موفينج 24', r: e24, detail: e24 ? 'EMA24 = ' + fmt(e24.value) + ' · الإغلاق ' + fmt(e24.close) : 'مفيش شموع كفاية' });
        rows.push({ key: 'ema50', name: 'موفينج 50', r: e50, detail: e50 ? 'EMA50 = ' + fmt(e50.value) + ' · الإغلاق ' + fmt(e50.close) : 'مفيش شموع كفاية' });
        rows.push({ key: 'ema200', name: 'موفينج 200', r: e200, detail: e200 ? 'EMA200 = ' + fmt(e200.value) + ' · الإغلاق ' + fmt(e200.close) : 'مفيش شموع كفاية' });
        rows.push({
            key: 'macd', name: 'MACD (' + cfg.fast + ', ' + cfg.slow + ', ' + cfg.sig + ')', r: mac,
            detail: mac ? 'خط ' + fmt(mac.value) + ' · إشارة ' + fmt(mac.sig) + ' · هستوجرام ' + fmt(mac.hist) : 'مفيش شموع كفاية'
        });
        rows.push({ key: 'st', name: 'سوبر تريند', r: st, detail: st ? 'الخط ' + fmt(st.value) : 'مفيش شموع كفاية' });
        rows.push({ key: 'rf', name: 'رينج فلتر', r: rf, detail: rf ? 'الخط ' + fmt(rf.value) : 'مفيش شموع كفاية' });
        var rsi = indRsi(bars, 14);
        rows.push({
            key: 'rsi', name: 'RSI 14', r: rsi,
            detail: rsi ? 'RSI = ' + fmt(rsi.value, 1) + (rsi.extreme ? (rsi.value > 70 ? ' · منطقة تشبع شراء' : ' · منطقة تشبع بيع') : '') : 'مفيش شموع كفاية'
        });
        return rows;
    }

    function cell(r) {
        var word = r ? (r.bull ? 'صاعد' : 'هابط') : 'مش واضح';
        var cls = r ? (r.bull ? 'is-up' : 'is-down') : 'is-na';
        if (r && r.extreme) cls += ' is-warn';
        return '<button type="button" class="ind-cell ' + cls + '"><span class="ind-dot"></span>' + word + '</button>';
    }

    function render() {
        var box = $('indPanel');
        if (!box) return;
        var cache = readCache();
        var cfg = readCfg();
        if (!cache || !cache.bars || !cache.bars['15m']) {
            box.innerHTML = '<p class="ind-hint">لسه بيجيب شموع المؤشرات…</p>';
            return;
        }
        var cols = {}, rowsByName = null;
        TF.forEach(function (tf) {
            var bars = cache.bars[tf.id];
            cols[tf.id] = bars ? buildColumn(bars, cfg) : null;
        });
        rowsByName = cols['15m'] || cols['5m'];
        if (!rowsByName) { box.innerHTML = '<p class="ind-hint">مفيش شموع كفاية لسه.</p>'; return; }

        var html = '<div class="ind-head"><b>تقاطع المؤشرات</b><span class="ind-sub">كل خلية بتقول اتجاه المؤشر على الفريم ده، واضغط عليها تشوف الرقم اللي وراها.</span></div>';
        html += '<div class="ind-scroll"><table class="ind-table"><thead><tr><th class="ind-name-col">المؤشر</th>';
        TF.forEach(function (tf) { html += '<th>' + tf.label + '</th>'; });
        html += '</tr></thead><tbody>';

        rowsByName.forEach(function (row, ri) {
            html += '<tr><th class="ind-name-col">' + row.name + '</th>';
            TF.forEach(function (tf) {
                var c = cols[tf.id];
                var r = c ? c[ri].r : null;
                var det = c ? c[ri].detail : 'مفيش بيانات';
                html += '<td><span data-ind="' + row.name + ' · ' + tf.label + '" data-det="' + det.replace(/"/g, '&quot;') + '">' + cell(r) + '</span></td>';
            });
            html += '</tr>';
        });

        /* الإجماع */
        html += '<tr class="ind-cons"><th class="ind-name-col">الإجماع</th>';
        TF.forEach(function (tf) {
            var c = cols[tf.id];
            if (!c) { html += '<td><span class="ind-cons-cell is-na">—</span></td>'; return; }
            var up = 0, down = 0, na = 0, ext = 0;
            c.forEach(function (x) { if (!x.r) na++; else { if (x.r.bull) up++; else down++; if (x.r.extreme) ext++; } });
            var cls = up > down ? 'is-up' : (down > up ? 'is-down' : 'is-na');
            html += '<td><span class="ind-cons-cell ' + cls + '">' + up + ' صاعد · ' + down + ' هابط' +
                (na ? ' · ' + na + ' مش واضح' : '') + (ext ? ' · ' + ext + ' متطرف' : '') + '</span></td>';
        });
        html += '</tr></tbody></table></div>';
        html += '<div class="ind-detail" id="indDetail">دوس على أي خلية تشوف الرقم اللي وراها.</div>';

        /* ATR والستوب المقترح */
        var lot = 0.07;
        var lotsEl = $('trLots');
        if (lotsEl && num(lotsEl.value) > 0) lot = num(lotsEl.value);
        html += '<div class="ind-atr"><div class="ind-atr-head">ATR(14) والستوب المقترح <span class="ind-sub">لوت <bdi dir="ltr">' + fmt(lot, 2) + '</bdi> · العقد ١٠٠ أونصة</span></div>';
        html += '<table class="ind-table ind-atr-table"><thead><tr><th class="ind-name-col">الفريم</th><th>ATR نقطة</th><th>1×</th><th>1.5×</th><th>2×</th></tr></thead><tbody>';
        TF.forEach(function (tf) {
            var bars = cache.bars[tf.id];
            var v = bars ? atrClosed(bars, 14) : null;
            if (v == null) { html += '<tr><th class="ind-name-col">' + tf.label + '</th><td colspan="4">مفيش بيانات</td></tr>'; return; }
            var money = function (x) { return '$' + fmt(x * 100 * lot, 0); };
            html += '<tr><th class="ind-name-col">' + tf.label + '</th><td>' + fmt(v, 1) + '</td>' +
                '<td>' + fmt(v, 1) + ' · ' + money(v) + '</td>' +
                '<td>' + fmt(v * 1.5, 1) + ' · ' + money(v * 1.5) + '</td>' +
                '<td>' + fmt(v * 2, 1) + ' · ' + money(v * 2) + '</td></tr>';
        });
        html += '</tbody></table></div>';

        html += '<div class="ind-cfg">' +
            '<span class="ind-cfg-k">MACD</span>' +
            '<label>سريع <input type="text" inputmode="numeric" id="macdFast" dir="ltr" value="' + cfg.fast + '"></label>' +
            '<label>بطيء <input type="text" inputmode="numeric" id="macdSlow" dir="ltr" value="' + cfg.slow + '"></label>' +
            '<label>إشارة <input type="text" inputmode="numeric" id="macdSig" dir="ltr" value="' + cfg.sig + '"></label>' +
            '<button type="button" class="btn ghost small" id="macdSave">احفظ</button>' +
            '</div>';
        html += '<p class="ind-note">كل خلية بتقول المؤشر بيقرا إيه دلوقتي. مفيش ترجيح اتجاه، ومفيش احتمال ولا نسبة نجاح، ومفيش توصية دخول.</p>';

        box.innerHTML = html;

        /* ننشر نفس الحالة اللي الجدول اتحسب منها، عشان خلاصة تقراها من غير ما تعتمد على الـDOM */
        var consPub = TF.map(function (tf) {
            var c = cols[tf.id], up = 0, down = 0, na = 0, ext = 0;
            if (c) c.forEach(function (x) { if (!x.r) na++; else { if (x.r.bull) up++; else down++; if (x.r.extreme) ext++; } });
            return { id: tf.id, label: tf.label, ok: !!c, up: up, down: down, na: na, ext: ext };
        });
        var atrPub = {};
        TF.forEach(function (tf) { var b = cache.bars[tf.id]; atrPub[tf.id] = b ? atrClosed(b, 14) : null; });
        window.TEYLR_IND = { v: ((window.TEYLR_IND && window.TEYLR_IND.v) || 0) + 1, at: Date.now(), cons: consPub, atr: atrPub };

        try { document.dispatchEvent(new CustomEvent('teylr:ind')); } catch (e) {}
        box.querySelectorAll('td span[data-ind]').forEach(function (el) {
            el.addEventListener('click', function () {
                var d = $('indDetail');
                if (d) d.innerHTML = '<b>' + el.getAttribute('data-ind') + '</b> — ' + el.getAttribute('data-det');
            });
        });
        var save = $('macdSave');
        if (save) save.addEventListener('click', function () {
            var f = num($('macdFast').value), s = num($('macdSlow').value), g = num($('macdSig').value);
            if (!(f > 0 && s > 0 && g > 0 && f < s)) { var d = $('indDetail'); if (d) d.textContent = 'اكتب أرقام صحيحة، والسريع لازم أقل من البطيء.'; return; }
            writeCfg({ fast: Math.round(f), slow: Math.round(s), sig: Math.round(g) });
            render();
        });
    }

    var busy = false;
    function load(force) {
        if (busy) return;
        var cache = readCache();
        if (!force && cache && cache.at && (Date.now() - cache.at) < 4 * 60 * 1000) { render(); return; }
        /* لو app.js جاب الشموع خلاص، استخدمها فورًا من غير ما نضرب البروكسي تاني */
        var pre = appCandles();
        if (pre && pre['15m']) {
            var have = (cache && cache.bars) ? cache.bars : {};
            var merged = { '15m': pre['15m'], '4h': pre['4h'] || have['4h'], '1h': have['1h'], '5m': have['5m'] };
            writeCache({ at: (cache && cache.at) || Date.now(), bars: merged });
            render();
        }
        busy = true;
        var jobs = {};
        TF.forEach(function (tf) {
            if (jobs[tf.interval]) return;
            jobs[tf.interval] = true;
        });
        var urls = [
            { interval: '5m', range: '5d' },
            { interval: '60m', range: '60d' }
        ];
        Promise.all(urls.map(function (u) {
            var url = SRC + '?interval=' + u.interval + '&range=' + u.range + '&_=' + Date.now();
            return fetch(url, { cache: 'no-store' })
                .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); })
                .then(parseChart)
                .catch(function () { return null; });
        })).then(function (res) {
            var bars = {};
            var five = res[0], sixty = res[1];
            var pre2 = appCandles() || {};
            if (five && five.length) bars['5m'] = five;
            if (sixty && sixty.length) { bars['1h'] = sixty; bars['4h'] = toFourHour(sixty); }
            if (pre2['15m']) bars['15m'] = pre2['15m'];
            if (!bars['4h'] && pre2['4h']) bars['4h'] = pre2['4h'];
            var old = readCache();
            if (!bars['15m'] && old && old.bars) bars['15m'] = old.bars['15m'];
            if (!bars['4h'] && old && old.bars) bars['4h'] = old.bars['4h'];
            if (!bars['1h'] && old && old.bars) bars['1h'] = old.bars['1h'];
            if (!bars['5m'] && old && old.bars) bars['5m'] = old.bars['5m'];
            writeCache({ at: Date.now(), bars: bars });
            busy = false;
            render();
            var missing = TF.some(function (tf) { return !bars[tf.id]; });
            if (missing) {
                setTimeout(function () { load(true); }, 9000);
            }
        }).catch(function () { busy = false; render(); });
    }

    function boot() {
        if (!$('indPanel')) return;
        render();
        load(false);
        var tries = 0;
        var t = setInterval(function () {
            if (document.hidden) return;
            var c = readCache();
            var has = c && c.bars && c.bars['15m'] && c.bars['4h'];
            if (has || tries >= 8) { clearInterval(t); return; }
            tries++;
            load(true);
        }, 15000);
        setInterval(function () { if (!document.hidden) load(true); }, 4 * 60 * 1000);
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
})();
