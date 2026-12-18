/* Teylr — حاسبة مخاطرة الذهب على قواعد FundedNext Stellar Instant
   كل الأرقام اللي في القواعد متأكد منها من صفحات FundedNext يوم 18 ديسمبر 2026. */

(function () {
    'use strict';

    var MLL_PCT = 0.06;            // 6% trailing maximum loss, capped at the initial balance
    var RISK_CAP_PCT = 0.03;       // 3% cumulative risk at any time, measured on the initial balance
    var CONTRACT_OZ = 100;         // XAUUSD: 100 ounces per lot
    var COMMISSION_RATE = 0.000016; // 0.0016% per side on metals
    var METALS_LEVERAGE = 7.5;     // 1:7.5 on commodities for Stellar Instant
    var MARGIN_WARN_PCT = 0.7;     // 70% cumulative margin is listed as gambling-style behaviour
    var REWARD_SHARE = 0.7;        // 70% in tiers 1 and 2

    var STORE_KEY = 'teylr.v1';

    var STEPS = [
        { title: 'التحيز اليومي', text: 'السوق رايح فين النهاردة؟ من الشمعة اليومية أو شمعة الـ4 ساعات. تحيز صاعد: تدور على شراء. هابط: تدور على بيع. مش واضح؟ مفيش صفقة.' },
        { title: 'سحب السيولة', text: 'السعر بياخد القاع اللي قبله أو القمة اللي قبلها، وبعدين يرجع. ده سحب السيولة: بيصطاد الستوبات اللي ورا المستوى، وبعدها بيتحرك في الاتجاه الحقيقي.' },
        { title: 'الإغلاق فوق أو تحت الشمعة اللي قبلها', text: 'لازم إغلاق شمعة فوق الشمعة السابقة في الشراء، أو تحتها في البيع. إغلاق بجسم، مش ذيل بس. لو رجع جوه الشمعة، يبقى لسه مفيش تأكيد.' },
        { title: 'CISD', text: 'تغيّر في اتجاه التسليم. في الشراء: السعر بيقفل فوق بداية آخر سلسلة شمعات هابطة، يعني اللي كان بيسلّم لتحت وقف. في البيع العكس.' },
        { title: 'FVG', text: 'فجوة سعرية سايبها شمعة قوية: فراغ بين قاعها وقمة الشمعة اللي قبلها. السعر بيرجع يلمس جزء منها، وده مكان الدخول.' },
        { title: 'المخاطرة والعائد', text: 'حدد الوقف والهدف الأول، وبعدين احسب اللوت من الحاسبة فوق. المخاطرة أقل من 1% والحد الرسمي 3% لكل الصفقات المفتوحة. العائد ضعف المخاطرة على الأقل.' },
        { title: 'الدخول', text: 'الأمر بيتحط بعد ما كل اللي فوق يتأكد، بستوب وهدف من أول لحظة. صفقة من غير ستوب = 100% مخاطرة في نظر الشركة.' }
    ];

    var BREACHES = [
        { name: 'الحد المتحرك 6%', detail: 'على حساب 6,000 دولار الحد بيبدأ 5,640، وبيطلع مع كل ربح، وبينتهي عند 6,000. نزول الإيكويتي تحته في أي لحظة، حتى بخسارة عائمة، بيقفل الحساب.', value: '6%' },
        { name: 'صفقة من غير ستوب لوز', detail: 'الشركة بتحسبها 100% مخاطرة على الحساب، وده مخالفة.', value: '100%' },
        { name: 'مخاطرة أكتر من 3% في وقت واحد', detail: 'مجموع كل الصفقات المفتوحة مع بعض، محسوبة على رأس المال الأولي. أول مرة: إنذار وخصم أرباح الصفقات المخالفة. تاني مرة: الحد ينزل لـ1% بشكل دايم.', value: '3%' },
        { name: 'صفقات أقل من 30 ثانية', detail: 'لو أرباح الصفقات اللي بتتقفل في أقل من 30 ثانية وصلت 30% من أرباح الدورة، بتتخصم كلها. عند 20% بيجيلك إنذار.', value: '30%' },
        { name: 'صفقة وقت الأخبار', detail: 'اتفتحت أو اتقفلت في 5 دقايق قبل أو بعد خبر قوي على أصل مرتبط: 40% بس من الربح بيتحسب، والخسارة كاملة عليك.', value: '40%' },
        { name: 'مارجن 70% أو أكتر', detail: 'مفيش حد رسمي للمارجن في صفحة حدود المخاطرة، بس صفحة الممنوعات بتعتبر استخدام مارجن 70% أو أكتر سلوك مقامرة. والأفضل تفضل تحت 30%.', value: '70%' },
        { name: 'ممنوعات تانية', detail: 'تحوط بين حسابات، مشاركة الحساب، إشارات أو نسخ من حد تاني، شبكة أوامر، وبوت من غير الإضافة المدفوعة.', value: '' }
    ];

    var ALLOWED = [
        { name: 'مفيش حد خسارة يومي', detail: 'مفيش حد يومي خالص. القاعدة اللي بتقفل الحساب هي الحد المتحرك بس.' },
        { name: 'مفيش هدف ربح ولا أيام تداول', detail: 'الحساب ممول من أول يوم، ومفيش حد أدنى لأيام التداول ولا نسبة ثبات.' },
        { name: 'السواب والعمولة', detail: 'مش داخلين في حساب الـ3%، بس بيتخصموا من الرصيد فعليًا. الحاسبة بتحسب العمولة.' },
        { name: 'الاحتفاظ بالصفقة', detail: 'overnight وفي الويكند مسموح، بس فيه سواب.' },
        { name: 'نسبة الربح', detail: '70% من أول يوم، و80% من Tier 3 وطالع.' },
        { name: 'السحب', detail: 'عند 5% نمو: بيتأكد في آخر اليوم، ولازم تحوّل قبل ما تدخل صفقة جديدة وإلا الخيار بيتقفل لحد آخر اليوم. أو بعد 14 يوم بنمو 1% على الأقل.' },
        { name: 'السحب مش بيرجّع الحد لتحت', detail: 'الحد بيفضل مكانه، فالفرق بين رصيدك والحد بيقل. خد بالك من حجم السحب.' }
    ];

    var SOURCES = [
        { label: 'قواعد حساب Stellar Instant', href: 'https://help.fundednext.com/en/articles/17253243-stellar-instant-account' },
        { label: 'الحد المتحرك 6% بالتفصيل', href: 'https://help.fundednext.com/en/articles/11641163-what-are-the-daily-loss-limit-and-the-maximum-loss-limit-for-the-stellar-instant-accounts' },
        { label: 'حدود المخاطرة 3%', href: 'https://help.fundednext.com/en/articles/14702245-what-are-the-risk-limits-on-a-fundednext-account' },
        { label: 'قاعدة الـ30 ثانية', href: 'https://help.fundednext.com/en/articles/14702484-understanding-the-quick-strike-parameter-on-fundednext' },
        { label: 'الممنوعات والقواعد العامة', href: 'https://fundednext.com/general-rules/cfds/what-is-forbidden' },
        { label: 'الرافعة والعمولة', href: 'https://fundednext.com/general-rules/cfds/symbols-and-conditions' },
        { label: 'حجم العقد (الذهب 100 أونصة)', href: 'https://help.fundednext.com/en/articles/8020350-what-is-the-contract-size-of-the-instruments' },
        { label: 'صفحة خطة Stellar Instant', href: 'https://fundednext.com/cfds/stellar-instant' }
    ];

    var RADAR = [
        { name: 'فجوة سعرية (FVG) لسه ما اتقفلتش', text: 'بيدور على 3 شمعات ورا بعض: فراغ بين قمة الشمعة الأولى وقاع التالتة، والسعر لسه ما رجعش يلمسه.' },
        { name: 'سحب سيولة قاع أو قمة', text: 'شمعة بتطلع فوق قمة قريبة أو تنزل تحت قاع قريب، وبعدين تقفل تاني جوه المستوى.' },
        { name: 'إزاحة كسرت الهيكل', text: 'حركة بجسم أكبر من متوسط الشمعات اللي قبلها، وبتقفل فوق آخر قمة أو تحت آخر قاع.' }
    ];

    /* ---------- helpers ---------- */
    function $(id) { return document.getElementById(id); }

    function fmt(n, digits) {
        if (!isFinite(n)) return '0';
        var d = typeof digits === 'number' ? digits : 2;
        return n.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
    }
    function money(n, digits) { return '$' + fmt(n, digits); }
    function num(value) { var n = parseFloat(String(value).replace(/,/g, '')); return isFinite(n) ? n : NaN; }
    function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

    /* ---------- state ---------- */
    var store = {
        initial: '6000',
        rows: [],
        plan: [false, false, false, false, false, false, false],
        defaults: { dir: 'buy', riskPct: '1' },
        theme: 'auto',
        today: null,
        alert: null
    };

    var ui = {
        entry: '', stop: '', target: '',
        kind: 'trade', rowDir: 'buy',
        confirmClear: false
    };

    var saveState = $('saveState');

    function setSave(state) {
        saveState.setAttribute('data-state', state);
        saveState.textContent = state === 'failed' ? 'مش بيتحفظ على الجهاز' : 'بيتحفظ على جهازك';
    }

    function load() {
        try {
            var raw = localStorage.getItem(STORE_KEY);
            if (raw) {
                var data = JSON.parse(raw);
                if (data && typeof data === 'object') {
                    if (typeof data.initial === 'string') store.initial = data.initial;
                    if (Array.isArray(data.rows)) store.rows = data.rows;
                    if (Array.isArray(data.plan) && data.plan.length === STEPS.length) store.plan = data.plan.map(Boolean);
                    if (data.defaults) {
                        if (data.defaults.dir === 'sell' || data.defaults.dir === 'buy') store.defaults.dir = data.defaults.dir;
                        if (typeof data.defaults.riskPct === 'string') store.defaults.riskPct = data.defaults.riskPct;
                    }
                    if (data.theme === 'light' || data.theme === 'dark' || data.theme === 'auto') store.theme = data.theme;
                    if (data.today && typeof data.today === 'object') store.today = data.today;
                    if (data.alert && typeof data.alert === 'object') store.alert = data.alert;
                    if (Array.isArray(data.trades)) store.trades = data.trades;
                }
            }
            setSave('saved');
        } catch (e) {
            setSave('failed');
        }
    }

    function save() {
        try {
            localStorage.setItem(STORE_KEY, JSON.stringify(store));
            setSave('saved');
        } catch (e) {
            setSave('failed');
        }
    }


    /* ---------- theme ---------- */
    function systemDark() {
        return !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
    }
    function currentTheme() {
        if (store.theme === 'light' || store.theme === 'dark') return store.theme;
        return systemDark() ? 'dark' : 'light';
    }
    function chartTheme() { return currentTheme() === 'dark' ? 'dark' : 'light'; }
    function applyTheme() {
        var t = currentTheme();
        document.documentElement.setAttribute('data-theme', t);
        var btn = $('themeBtn');
        if (btn) {
            btn.textContent = t === 'dark' ? '☀' : '☾';
            btn.setAttribute('aria-label', t === 'dark' ? 'بدّل للوضع النهاري' : 'بدّل للوضع الليلي');
        }
        var meta = document.querySelector('meta[name="theme-color"]');
        if (meta) meta.setAttribute('content', t === 'dark' ? '#1b1716' : '#ffffff');
    }

    /* ---------- today plan ---------- */
    function todayKey() {
        var d = new Date();
        return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    }
    function ensureToday() {
        if (!store.today || store.today.date !== todayKey() || !Array.isArray(store.today.levels)) {
            store.today = { date: todayKey(), bias: 'none', levels: ['', '', ''], note: '' };
        }
    }
    function renderToday() {
        ensureToday();
        var el = $('todayDate');
        if (!el) return;
        try {
            el.textContent = new Date().toLocaleDateString('ar-EG', { day: '2-digit', month: 'long' });
        } catch (e) { el.textContent = store.today.date; }
        [].forEach.call($('todayBiasRow').querySelectorAll('.chip'), function (chip) {
            chip.classList.toggle('is-on', chip.getAttribute('data-bias') === store.today.bias);
        });
        [1, 2, 3].forEach(function (i) {
            var input = $('todayLevel' + i);
            if (input && document.activeElement !== input) input.value = store.today.levels[i - 1] || '';
        });
        var note = $('todayNote');
        if (note && document.activeElement !== note) note.value = store.today.note || '';
    }

    /* ---------- price alert ---------- */
    function alertState() {
        if (!store.alert || typeof store.alert !== 'object') {
            store.alert = { level: '', dir: 'above', active: false, hitAt: 0, symbol: 'XAUUSD' };
        }
        if (store.alert.dir !== 'above' && store.alert.dir !== 'below') store.alert.dir = 'above';
        if (!store.alert.symbol || !SYMBOLS[store.alert.symbol]) store.alert.symbol = 'XAUUSD';
        return store.alert;
    }
    function renderAlert() {
        var a = alertState();
        var input = $('alertLevel');
        if (input && document.activeElement !== input) input.value = a.level || '';
        [].forEach.call($('alertDirRow').querySelectorAll('.chip'), function (chip) {
            chip.classList.toggle('is-on', chip.getAttribute('data-alertdir') === a.dir);
        });
        [].forEach.call($('alertSymRow').querySelectorAll('.chip'), function (chip) {
            chip.classList.toggle('is-on', chip.getAttribute('data-sym') === a.symbol);
        });
        var status = $('alertStatus');
        if (status) {
            status.innerHTML = '';
            if (a.hitAt) {
                status.appendChild(callout('التنبيه اتحقق', a.symbol + ' وصل ' + fmt(num(a.level), 2) + ' ' + (a.dir === 'above' ? 'أو فوقه' : 'أو تحته') + ' — ' + radarTime(a.hitAt / 1000), 'warning'));
            } else if (a.active && num(a.level) > 0) {
                var p = document.createElement('p');
                p.className = 'caption';
                p.textContent = 'مستني ' + a.symbol + ' يبقى ' + (a.dir === 'above' ? 'فوق' : 'تحت') + ' ' + fmt(num(a.level), 2) + '، وبيتأكد مع كل تحديث للشموع.';
                status.appendChild(p);
            }
        }
        var banner = $('alertBanner');
        if (banner) {
            if (a.hitAt) {
                banner.innerHTML = '';
                var b = document.createElement('b');
                b.textContent = 'تنبيه السعر اتحقق';
                var t = document.createElement('span');
                t.textContent = a.symbol + ' عدّى ' + fmt(num(a.level), 2) + ' (' + (a.dir === 'above' ? 'فوق' : 'تحت') + ').';
                banner.appendChild(b);
                banner.appendChild(t);
                banner.hidden = false;
            } else {
                banner.hidden = true;
            }
        }
    }
    function evaluateAlert(a, bars) {
        if (!bars || !bars.length) return;
        var level = num(a.level);
        if (!(level > 0)) return;
        var last = bars[bars.length - 1];
        var hit = a.dir === 'above' ? last.c >= level : last.c <= level;
        if (hit) {
            a.active = false;
            a.hitAt = Date.now();
            save();
        }
        renderAlert();
    }
    function checkAlert(bars) {
        var a = alertState();
        if (!a.active) return;
        if (a.symbol === 'XAUUSD') { evaluateAlert(a, bars); return; }
        renderAlert();
        radarFetchSymbol(a.symbol, '15m', '5d').then(function (bars2) {
            evaluateAlert(a, bars2);
        }).catch(function () { /* keep waiting quietly */ });
    }

    /* ---------- stats ---------- */
    function logStats() {
        var trades = store.rows.filter(function (r) { return r.kind === 'trade'; });
        var wins = trades.filter(function (r) { return Number(r.result) > 0; });
        var losses = trades.filter(function (r) { return Number(r.result) < 0; });
        var decided = wins.length + losses.length;
        var sum = function (arr) { return arr.reduce(function (t, r) { return t + Math.abs(Number(r.result) || 0); }, 0); };
        var rrs = [];
        trades.forEach(function (r) {
            var e = num(r.entry), st = num(r.stop), tg = num(r.target);
            if (e > 0 && st > 0 && tg > 0) {
                var risk = Math.abs(e - st), reward = Math.abs(tg - e);
                if (risk > 0) rrs.push(reward / risk);
            }
        });
        var byDay = {};
        trades.forEach(function (r) {
            var k = (r.date && r.date.trim()) ? r.date.trim() : 'بدون تاريخ';
            byDay[k] = (byDay[k] || 0) + (Number(r.result) || 0);
        });
        var best = null, worst = null;
        Object.keys(byDay).forEach(function (k) {
            if (best === null || byDay[k] > byDay[best]) best = k;
            if (worst === null || byDay[k] < byDay[worst]) worst = k;
        });
        var streak = 0, streakSign = 0;
        for (var i = trades.length - 1; i >= 0; i--) {
            var v = Number(trades[i].result) || 0;
            if (v === 0) continue;
            var sign = v > 0 ? 1 : -1;
            if (streakSign === 0) { streakSign = sign; streak = 1; }
            else if (sign === streakSign) streak++;
            else break;
        }
        return {
            trades: trades.length,
            wins: wins.length,
            losses: losses.length,
            winRate: decided ? (wins.length / decided) * 100 : 0,
            avgWin: wins.length ? sum(wins) / wins.length : 0,
            avgLoss: losses.length ? sum(losses) / losses.length : 0,
            avgRR: rrs.length ? rrs.reduce(function (a, b) { return a + b; }, 0) / rrs.length : 0,
            bestDay: best, bestValue: best ? byDay[best] : 0,
            worstDay: worst, worstValue: worst ? byDay[worst] : 0,
            streak: streak, streakSign: streakSign
        };
    }

    /* ---------- account maths ---------- */
    function initialNum() { var n = num(store.initial); return isFinite(n) && n > 0 ? n : 0; }

    function runAccount(initial, rows) {
        var equity = initial;
        var peak = initial;
        var running = rows.map(function (row) {
            equity = equity + (Number(row.result) || 0);
            if (equity > peak) peak = equity;
            var mll = Math.min(peak - initial * MLL_PCT, initial);
            return { row: row, equity: equity, mll: mll, room: equity - mll };
        });
        var mllFinal = Math.min(peak - initial * MLL_PCT, initial);
        return { running: running, equity: equity, peak: peak, mll: mllFinal, room: equity - mllFinal };
    }

    function account() { return runAccount(initialNum(), store.rows); }

    /* ---------- calculator ---------- */
    function calc() {
        var initial = initialNum();
        var entry = num(ui.entry), stop = num(ui.stop), target = num(ui.target), riskPct = num(store.defaults.riskPct);
        if (!(entry > 0) || !(stop > 0) || !(target > 0) || !(riskPct > 0) || !(initial > 0)) return null;
        var acc = account();
        var isBuy = store.defaults.dir === 'buy';
        var stopDist = isBuy ? entry - stop : stop - entry;
        var targetDist = isBuy ? target - entry : entry - target;
        var budget = (initial * riskPct) / 100;
        var perLotCommission = CONTRACT_OZ * entry * COMMISSION_RATE * 2;
        var perLotStop = CONTRACT_OZ * stopDist;
        var perLot = perLotStop + perLotCommission;
        var lots = perLot > 0 ? Math.floor((budget / perLot) * 100) / 100 : 0;
        if (lots < 0) lots = 0;
        var stopRisk = lots * perLotStop;
        var commission = lots * perLotCommission;
        var totalRisk = stopRisk + commission;
        var rewardGross = lots * CONTRACT_OZ * targetDist;
        var rewardNet = rewardGross - commission;
        var rr = stopDist > 0 ? targetDist / stopDist : 0;
        var rrNet = totalRisk > 0 ? rewardNet / totalRisk : 0;
        var notional = lots * CONTRACT_OZ * entry;
        var margin = notional / METALS_LEVERAGE;
        var marginPct = acc.equity > 0 ? (margin / acc.equity) * 100 : 0;
        var maxLotsByMargin = Math.floor(((acc.equity * MARGIN_WARN_PCT * METALS_LEVERAGE) / (CONTRACT_OZ * entry)) * 100) / 100;
        var maxLotsByRisk = perLotStop > 0 ? Math.floor(((initial * RISK_CAP_PCT) / perLotStop) * 100) / 100 : 0;
        var equityAfterLoss = acc.equity - totalRisk;
        return {
            entry: entry, stop: stop, target: target, dir: store.defaults.dir,
            stopDist: stopDist, targetDist: targetDist, lots: lots,
            stopRisk: stopRisk, commission: commission, totalRisk: totalRisk,
            rewardNet: rewardNet, rr: rr, rrNet: rrNet,
            margin: margin, marginPct: marginPct,
            maxLotsByMargin: maxLotsByMargin, maxLotsByRisk: maxLotsByRisk,
            equityAfterLoss: equityAfterLoss, roomAfterLoss: equityAfterLoss - acc.mll,
            riskPctOfInitial: initial > 0 ? (stopRisk / initial) * 100 : 0,
            totalRiskPctOfInitial: initial > 0 ? (totalRisk / initial) * 100 : 0,
            badDirection: stopDist <= 0,
            badTarget: targetDist <= 0,
            acc: acc
        };
    }

    /* ---------- rendering ---------- */
    function row(label, value, cls) {
        var d = document.createElement('div');
        d.className = 'row';
        var dt = document.createElement('dt');
        dt.textContent = label;
        var dd = document.createElement('dd');
        dd.textContent = value;
        if (cls) dd.className = cls;
        d.appendChild(dt);
        d.appendChild(dd);
        return d;
    }

    function stat(label, value, hint, opts) {
        opts = opts || {};
        var d = document.createElement('div');
        d.className = 'stat' + (opts.lead ? ' is-lead' : '') + (opts.bad ? ' is-bad' : '');
        var l = document.createElement('span'); l.className = 'stat-label'; l.textContent = label;
        var v = document.createElement('span'); v.className = 'stat-value'; v.dir = 'ltr'; v.textContent = value;
        d.appendChild(l); d.appendChild(v);
        if (hint) { var h = document.createElement('span'); h.className = 'stat-hint'; h.textContent = hint; d.appendChild(h); }
        return d;
    }

    function callout(title, text, tone) {
        var d = document.createElement('div');
        d.className = 'callout' + (tone ? ' is-' + tone : '');
        var b = document.createElement('b'); b.textContent = title;
        var p = document.createElement('p'); p.textContent = text;
        d.appendChild(b); d.appendChild(p);
        return d;
    }

    function renderAccount() {
        var acc = account();
        var initial = initialNum();
        var growth = initial > 0 ? ((acc.equity - initial) / initial) * 100 : 0;
        var fivePct = initial * 0.05;
        var profit = acc.equity - initial;
        var toFive = Math.max(fivePct - profit, 0);
        var reward = Math.max(profit, 0) * REWARD_SHARE;

        $('equityNow').textContent = money(acc.equity);
        var list = $('accountFacts');
        list.innerHTML = '';
        list.appendChild(row('أعلى رصيد وصلت له', money(acc.peak)));
        list.appendChild(row('الحد المتحرك دلوقتي', money(acc.mll)));
        list.appendChild(row('فاضل قبل الحد', money(acc.room) + ' · ' + fmt(initial > 0 ? (acc.room / initial) * 100 : 0, 1) + '% من رأس المال', acc.room <= initial * 0.02 ? 'is-red' : ''));
        list.appendChild(row('نمو الحساب', fmt(growth, 2) + '%'));
        list.appendChild(row('باقي لهدف الـ5 بالميّة', toFive > 0 ? money(toFive) : 'وصلت · اطلب المكافأة', 'is-teal'));
        list.appendChild(row('مكافأتك عند 70 بالميّة', money(reward)));
        renderBars(initial, profit, acc);
    }

    function barItem(label, valueText, pct, red) {
        var wrap = document.createElement('div');
        wrap.className = 'bar-item';
        var head = document.createElement('div');
        head.className = 'bar-head';
        var b = document.createElement('b');
        b.textContent = label;
        var v = document.createElement('span');
        v.dir = 'ltr';
        v.textContent = valueText;
        head.appendChild(b); head.appendChild(v);
        var track = document.createElement('div');
        track.className = 'bar-track';
        var fill = document.createElement('div');
        fill.className = 'bar-fill' + (red ? ' is-red' : '');
        fill.style.width = Math.max(0, Math.min(100, pct)) + '%';
        track.appendChild(fill);
        wrap.appendChild(head); wrap.appendChild(track);
        return wrap;
    }

    function renderBars(initial, profit, acc) {
        var box = $('accountBars');
        if (!box) return;
        box.innerHTML = '';
        if (!(initial > 0)) return;
        var fiveTarget = initial * 0.05;
        var growthPct = fiveTarget > 0 ? (profit / fiveTarget) * 100 : 0;
        var fullBuffer = initial * MLL_PCT;
        var roomPct = fullBuffer > 0 ? (acc.room / fullBuffer) * 100 : 0;
        box.appendChild(barItem('نحو هدف الـ5 بالميّة', fmt(growthPct, 0) + '% من ' + money(fiveTarget), growthPct, false));
        box.appendChild(barItem('فاضل من الحد المتحرك', fmt(roomPct, 0) + '% · ' + money(acc.room), roomPct, roomPct <= 25));
    }

    function renderStats() {
        var box = $('statsBody');
        if (!box) return;
        var s2 = logStats();
        box.innerHTML = '';
        if (!s2.trades) {
            box.appendChild(callout('لسه مفيش صفقات', 'سجّل صفقاتك تحت، والإحصائيات هتتحسب منها لوحدها.', 'warning'));
            return;
        }
        var grid = document.createElement('div');
        grid.className = 'stats';
        grid.appendChild(stat('عدد الصفقات', String(s2.trades), 'الصفقات المسجلة، بدون السحوبات'));
        grid.appendChild(stat('كسبانة / خسرانة', s2.wins + ' / ' + s2.losses));
        grid.appendChild(stat('نسبة الكسبانة', fmt(s2.winRate, 0) + '%', 'من الصفقات اللي نتيجتها مش صفر'));
        grid.appendChild(stat('متوسط الربح', money(s2.avgWin), 'للصفقات الكسبانة بس'));
        grid.appendChild(stat('متوسط الخسارة', money(s2.avgLoss), 'للصفقات الخسرانة بس'));
        grid.appendChild(stat('متوسط العائد للمخاطرة', s2.avgRR ? '1 : ' + fmt(s2.avgRR, 2) : '—', 'من الدخول والوقف والهدف المسجلين'));
        grid.appendChild(stat('أحسن يوم', s2.bestDay ? money(s2.bestValue) : '—', s2.bestDay || ''));
        grid.appendChild(stat('أوحش يوم', s2.worstDay ? money(s2.worstValue) : '—', s2.worstDay || '', { bad: s2.worstValue < 0 }));
        grid.appendChild(stat('السلسلة الحالية', s2.streak ? String(s2.streak) : '—', s2.streak ? (s2.streakSign > 0 ? 'صفقات كسبانة ورا بعض' : 'صفقات خسرانة ورا بعض') : ''));
        box.appendChild(grid);
    }

    function renderCalc() {
        var c = calc();
        var out = $('calcResults');
        var notes = $('calcNotes');
        out.innerHTML = '';
        notes.innerHTML = '';

        if (!c) {
            notes.appendChild(callout('اكتب الأرقام', 'اكتب سعر الدخول والوقف والهدف. الحاسبة هتطلع اللوت والمخاطرة والعائد والمارجن.'));
            return;
        }

        var stats = document.createElement('div');
        stats.className = 'stats';
        stats.appendChild(stat('حجم الصفقة', fmt(c.lots, 2) + ' لوت', 'قيمتها ' + fmt(c.lots * CONTRACT_OZ * c.entry) + ' دولار', { lead: true }));
        stats.appendChild(stat('المخاطرة', money(c.totalRisk), fmt(c.totalRiskPctOfInitial, 2) + '% من رأس المال · الوقف لوحده ' + fmt(c.stopRisk) + ' دولار'));
        stats.appendChild(stat('العائد لو الهدف اتضرب', money(c.rewardNet), 'بعد العمولة'));
        stats.appendChild(stat('العائد للمخاطرة', '1 : ' + fmt(c.rr, 2), 'صافي بعد العمولة 1 : ' + fmt(c.rrNet, 2)));
        stats.appendChild(stat('المارجن المطلوب', money(c.margin), fmt(c.marginPct, 0) + '% من رصيدك · أقصى لوت تحت 70 بالميّة: ' + fmt(c.maxLotsByMargin, 2), { bad: c.marginPct >= 70 }));
        stats.appendChild(stat('لو ضرب الوقف', money(c.equityAfterLoss), 'فاضل للحد ' + fmt(c.roomAfterLoss) + ' دولار'));
        out.appendChild(stats);

        if (c.badDirection) {
            notes.appendChild(callout('الوقف في الاتجاه الغلط', 'في ' + (c.dir === 'buy' ? 'الشراء' : 'البيع') + ' الوقف لازم يكون ' + (c.dir === 'buy' ? 'تحت' : 'فوق') + ' الدخول.', 'danger'));
        } else if (c.badTarget) {
            notes.appendChild(callout('الهدف مش في اتجاه الصفقة', 'الهدف لازم يكون ' + (c.dir === 'buy' ? 'فوق' : 'تحت') + ' الدخول.', 'warning'));
        } else if (c.lots === 0) {
            notes.appendChild(callout('مفيش لوت بحجم المخاطرة ده', 'أقل لوت في المنصة 0.01. على المسافة دي، أقل مخاطرة ممكنة أكبر من الرقم اللي حددته. يعني الصفقة دي كبيرة على المخاطرة اللي اخترتها، مش إنك تصغّرها أكتر.', 'warning'));
        }

        if (c.totalRiskPctOfInitial > 3) {
            notes.appendChild(callout('دي مخالفة قاعدة الـ3 بالميّة', 'المخاطرة على الصفقة دي ' + fmt(c.totalRiskPctOfInitial, 2) + '% من رأس المال، والحد الرسمي 3% لكل الصفقات المفتوحة في نفس الوقت. قلل اللوت.', 'danger'));
        }
        if (c.marginPct >= 70 && c.lots > 0) {
            notes.appendChild(callout('المارجن عالي', 'الصفقة دي بتاخد ' + fmt(c.marginPct, 0) + '% من رصيدك مارجن. FundedNext بتعتبر 70% أو أكتر سلوك مقامرة، وبتنصح إنك تفضل تحت 30%. أقصى لوت عند السعر ده: ' + fmt(c.maxLotsByMargin, 2) + '.', 'danger'));
        }
        if (c.roomAfterLoss < 0) {
            notes.appendChild(callout('الخسارة دي بتقفل الحساب', 'لو ضرب الوقف، رصيدك ينزل تحت الحد المتحرك. الصفقة دي أكبر من المساحة اللي فاضلة لك.', 'danger'));
        }
    }

    function renderPlan() {
        var done = store.plan.filter(Boolean).length;
        var text = done === 0 ? 'مفيش خطوة متأكدة لسه. ابدأ من التحيز.' : done + ' من ' + STEPS.length + ' خطوات تمام.';
        if (done === STEPS.length) text += ' كل حاجة اتأكدت، راجع الأرقام في الحاسبة وبعدها ادخل.';
        $('planProgress').textContent = text;

        var box = $('planSteps');
        box.innerHTML = '';
        STEPS.forEach(function (step, index) {
            var b = document.createElement('button');
            b.type = 'button';
            b.className = 'step' + (store.plan[index] ? ' is-done' : '');
            b.setAttribute('aria-pressed', store.plan[index] ? 'true' : 'false');
            var n = document.createElement('span');
            n.className = 'step-num';
            n.textContent = store.plan[index] ? '✓' : String(index + 1);
            var body = document.createElement('span');
            body.className = 'step-body';
            var t = document.createElement('span');
            t.className = 'step-title';
            t.textContent = step.title;
            var x = document.createElement('span');
            x.className = 'step-text';
            x.textContent = step.text;
            body.appendChild(t); body.appendChild(x);
            b.appendChild(n); b.appendChild(body);
            b.addEventListener('click', function () {
                store.plan[index] = !store.plan[index];
                save();
                renderPlan();
            });
            box.appendChild(b);
        });
    }

    function renderLog() {
        var acc = account();
        var list = $('logList');
        list.innerHTML = '';
        $('logActions').hidden = store.rows.length === 0;

        if (store.rows.length === 0) {
            var p = document.createElement('p');
            p.className = 'empty';
            p.textContent = 'لسه مفيش صفقات مسجلة. أول صفقة تسجلها هتظهر هنا بالرصيد والمساحة الفاضلة بعدها.';
            list.appendChild(p);
            return;
        }

        acc.running.slice().reverse().forEach(function (entry) {
            var r = entry.row;
            var wrap = document.createElement('div');
            wrap.className = 'log-row';

            var head = document.createElement('div');
            head.className = 'log-head';
            var title = document.createElement('span');
            title.className = 'log-title';
            title.textContent = (r.kind === 'withdraw' ? 'سحب مكافأة' : (r.dir === 'buy' ? 'شراء' : 'بيع')) + (r.date ? ' · ' + r.date : '');
            var value = document.createElement('span');
            var res = Number(r.result) || 0;
            value.className = 'log-value ' + (res >= 0 ? 'up' : 'down');
            value.dir = 'ltr';
            value.textContent = (res >= 0 ? '+' : '−') + money(Math.abs(res));
            head.appendChild(title); head.appendChild(value);
            wrap.appendChild(head);

            if (r.kind !== 'withdraw') {
                var meta1 = document.createElement('div');
                meta1.className = 'log-meta';
                meta1.dir = 'ltr';
                meta1.textContent = (r.entry || '-') + ' → ' + (r.stop || '-') + ' → ' + (r.target || '-');
                wrap.appendChild(meta1);
            }

            var meta2 = document.createElement('div');
            meta2.className = 'log-meta';
            meta2.textContent = 'الرصيد بعدها ' + money(entry.equity) + ' · فاضل للحد ' + money(entry.room);
            wrap.appendChild(meta2);

            var noteInput = document.createElement('input');
            noteInput.type = 'text';
            noteInput.className = 'input note-input';
            noteInput.placeholder = 'ملاحظة على الصفقة';
            noteInput.value = r.note || '';
            noteInput.addEventListener('change', function () {
                r.note = noteInput.value.trim();
                save();
            });
            wrap.appendChild(noteInput);

            var del = document.createElement('button');
            del.type = 'button';
            del.className = 'log-remove';
            del.textContent = 'امسح';
            del.addEventListener('click', function () {
                store.rows = store.rows.filter(function (x) { return x.id !== r.id; });
                save();
                renderAll();
            });
            wrap.appendChild(del);
            list.appendChild(wrap);
        });
    }

    function renderStatic() {
        var breaches = $('breachRules');
        breaches.innerHTML = '';
        BREACHES.forEach(function (item) {
            var d = document.createElement('div');
            d.className = 'row';
            var body = document.createElement('div');
            body.className = 'row-body';
            var dt = document.createElement('dt');
            dt.textContent = item.name;
            var dd = document.createElement('dd');
            dd.textContent = item.detail;
            body.appendChild(dt); body.appendChild(dd);
            d.appendChild(body);
            if (item.value) {
                var v = document.createElement('span');
                v.className = 'value';
                v.dir = 'ltr';
                v.textContent = item.value;
                d.appendChild(v);
            }
            breaches.appendChild(d);
        });

        var allowed = $('allowedRules');
        allowed.innerHTML = '';
        ALLOWED.forEach(function (item) {
            var d = document.createElement('div');
            d.className = 'row';
            var body = document.createElement('div');
            body.className = 'row-body';
            var dt = document.createElement('dt');
            dt.textContent = item.name;
            var dd = document.createElement('dd');
            dd.textContent = item.detail;
            body.appendChild(dt); body.appendChild(dd);
            d.appendChild(body);
            allowed.appendChild(d);
        });

        var sources = $('sources');
        sources.innerHTML = '';
        SOURCES.forEach(function (s) {
            var li = document.createElement('li');
            var a = document.createElement('a');
            a.href = s.href;
            a.target = '_blank';
            a.rel = 'noopener';
            a.textContent = s.label;
            li.appendChild(a);
            sources.appendChild(li);
        });
    }

    function renderAll() {
        renderAccount();
        renderCalc();
        renderPlan();
        renderLog();
        renderStats();
        renderAlert();
    }

    /* ---------- chart (drawn only, no external widget) ---------- */

    /* ---------- radar ---------- */
    var RADAR_CACHE_KEY = 'teylr.candles.v1';
    var RADAR_SRC = 'https://r.jina.ai/https://query1.finance.yahoo.com/v8/finance/chart/GC%3DF';
    var RADAR_FRESH_MS = 5 * 60 * 1000;
    var chartZoom = 0;
    var chartShift = 0;
    var crtTf = '240';
    try { crtTf = localStorage.getItem('teylr.crtTf') || '240'; } catch (e) { crtTf = '240'; }
    if (crtTf !== '1d' && crtTf !== '240' && crtTf !== '15') crtTf = '240';
    var SYMBOLS = { XAUUSD: 'GC=F', EURUSD: 'EURUSD=X', GBPUSD: 'GBPUSD=X', USDJPY: 'USDJPY=X' };
    var refreshMs = 60000;
    var radarBusy = false;
    var radarState = { error: null };

    function radarReadCache() {
        try { return JSON.parse(localStorage.getItem(RADAR_CACHE_KEY) || 'null'); } catch (e) { return null; }
    }
    function radarWriteCache(obj) {
        try { localStorage.setItem(RADAR_CACHE_KEY, JSON.stringify(obj)); } catch (e) {}
    }
    function radarTime(ts) {
        if (!ts) return '';
        try {
            return new Date(ts * 1000).toLocaleString('ar-EG', {
                timeZone: 'Africa/Cairo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit'
            });
        } catch (e) { return new Date(ts * 1000).toISOString().slice(5, 16).replace('T', ' '); }
    }
    function parseChart(text) {
        var i = text.indexOf('{"chart"');
        if (i < 0) throw new Error('الرد مش شموع');
        var d = JSON.parse(text.slice(i));
        var res = d.chart && d.chart.result && d.chart.result[0];
        if (!res || !res.timestamp) throw new Error('مفيش شموع في الرد');
        var q = res.indicators.quote[0];
        var out = [];
        for (var k = 0; k < res.timestamp.length; k++) {
            var o = q.open[k], h = q.high[k], l = q.low[k], c = q.close[k];
            if (o == null || h == null || l == null || c == null) continue;
            var vol = q.volume ? q.volume[k] : null;
            out.push({ t: res.timestamp[k], o: o, h: h, l: l, c: c, v: (vol == null ? null : vol) });
        }
        return out;
    }
    function radarFetchSymbol(sym, interval, range) {
        var yahoo = SYMBOLS[sym] || SYMBOLS.XAUUSD;
        var base = 'https://r.jina.ai/https://query1.finance.yahoo.com/v8/finance/chart/' + encodeURIComponent(yahoo);
        return fetch(base + '?interval=' + interval + '&range=' + range + '&_=' + Date.now(), { cache: 'no-store' })
            .then(function (r) {
                if (!r.ok) throw new Error('HTTP ' + r.status);
                return r.text();
            }).then(parseChart);
    }
    function radarFetch(interval, range) {
        var url = RADAR_SRC + '?interval=' + interval + '&range=' + range + '&_=' + Date.now();
        return fetch(url, { cache: 'no-store' }).then(function (r) {
            if (!r.ok) throw new Error('HTTP ' + r.status);
            return r.text();
        }).then(parseChart);
    }
    function toFourHour(bars) {
        var out = [], cur = null;
        bars.forEach(function (b) {
            var bucket = Math.floor(b.t / 14400) * 14400;
            if (!cur || cur.t !== bucket) {
                if (cur) out.push(cur);
                cur = { t: bucket, o: b.o, h: b.h, l: b.l, c: b.c, v: (b.v == null ? null : b.v) };
            } else {
                if (b.h > cur.h) cur.h = b.h;
                if (b.l < cur.l) cur.l = b.l;
                cur.c = b.c;
                if (b.v != null) cur.v = (cur.v || 0) + b.v;
            }
        });
        if (cur) out.push(cur);
        return out;
    }
    function swingHigh(bars, from, to) {
        var m = -Infinity;
        for (var i = Math.max(0, from); i < to && i < bars.length; i++) if (bars[i].h > m) m = bars[i].h;
        return m;
    }
    function swingLow(bars, from, to) {
        var m = Infinity;
        for (var i = Math.max(0, from); i < to && i < bars.length; i++) if (bars[i].l < m) m = bars[i].l;
        return m;
    }
    function fvgList(bars) {
        var n = bars.length;
        if (n < 10) return [];
        var gaps = [];
        for (var i = Math.max(0, n - 80); i < n - 2; i++) {
            var a = bars[i], c = bars[i + 2];
            if (c.l > a.h) gaps.push({ dir: 'up', lo: a.h, hi: c.l, t: c.t, idx: i });
            else if (c.h < a.l) gaps.push({ dir: 'down', lo: c.h, hi: a.l, t: c.t, idx: i });
        }
        var live = [];
        gaps.forEach(function (g) {
            var touched = false;
            for (var j = g.idx + 3; j < n; j++) {
                if (bars[j].l <= g.hi && bars[j].h >= g.lo) { touched = true; break; }
            }
            if (!touched) live.push(g);
        });
        return live;
    }
    function findFvg(bars) {
        var n = bars.length;
        if (n < 10) return { ok: false, text: 'مفيش شموع كفاية.' };
        var gaps = [];
        for (var i = Math.max(0, n - 80); i < n - 2; i++) {
            var a = bars[i], c = bars[i + 2];
            if (c.l > a.h) gaps.push({ dir: 'up', lo: a.h, hi: c.l, t: c.t, idx: i });
            else if (c.h < a.l) gaps.push({ dir: 'down', lo: c.h, hi: a.l, t: c.t, idx: i });
        }
        var price = bars[n - 1].c;
        var live = [];
        gaps.forEach(function (g) {
            var touched = false;
            for (var j = g.idx + 3; j < n; j++) {
                if (bars[j].l <= g.hi && bars[j].h >= g.lo) { touched = true; break; }
            }
            if (!touched) live.push(g);
        });
        if (!live.length) return { ok: false, text: 'مفيش فجوة سعرية لسه ما اتغطتش في آخر ٨٠ شمعة.' };
        var below = null, above = null;
        live.forEach(function (g) {
            if (g.hi <= price) { if (!below || g.hi > below.hi) below = g; }
            else if (g.lo >= price) { if (!above || g.lo < above.lo) above = g; }
        });
        var parts = [];
        if (below) parts.push('تحت السعر: ' + fmt(below.lo, 2) + ' – ' + fmt(below.hi, 2) + ' (شمعة ' + radarTime(below.t) + ')');
        if (above) parts.push('فوق السعر: ' + fmt(above.lo, 2) + ' – ' + fmt(above.hi, 2) + ' (شمعة ' + radarTime(above.t) + ')');
        if (!parts.length) parts.push('فيه ' + live.length + ' فجوة مفتوحة بس مش قريبة من السعر الحالي.');
        return { ok: true, text: parts.join(' · ') };
    }
    function findSweep(bars) {
        var n = bars.length;
        if (n < 40) return { ok: false, text: 'مفيش شموع كفاية.' };
        var hi = swingHigh(bars, n - 40, n - 10);
        var lo = swingLow(bars, n - 40, n - 10);
        for (var i = n - 10; i < n; i++) {
            var b = bars[i];
            if (b.h > hi && b.c < hi) return { ok: true, text: 'شمعة سحبت فوق ' + fmt(hi, 2) + ' (وصلت ' + fmt(b.h, 2) + ') وقفلت تحته عند ' + fmt(b.c, 2) + ' — ' + radarTime(b.t) };
            if (b.l < lo && b.c > lo) return { ok: true, text: 'شمعة سحبت تحت ' + fmt(lo, 2) + ' (وصلت ' + fmt(b.l, 2) + ') وقفلت فوقه عند ' + fmt(b.c, 2) + ' — ' + radarTime(b.t) };
        }
        return { ok: false, text: 'آخر ١٠ شموع مافيهاش سحب لقمة ' + fmt(hi, 2) + ' أو قاع ' + fmt(lo, 2) + ' ورجوع بإغلاق.' };
    }
    function findDisplacement(bars) {
        var n = bars.length;
        if (n < 25) return { ok: false, text: 'مفيش شموع كفاية.' };
        var sum = 0, cnt = 0;
        for (var i = n - 21; i < n - 1; i++) { sum += Math.abs(bars[i].c - bars[i].o); cnt++; }
        var avg = cnt ? sum / cnt : 0;
        var hi = swingHigh(bars, n - 30, n - 6);
        var lo = swingLow(bars, n - 30, n - 6);
        for (var k = n - 6; k < n; k++) {
            var b = bars[k];
            var body = Math.abs(b.c - b.o);
            if (avg > 0 && body > avg * 1.5) {
                if (b.c > hi && b.c > b.o) return { ok: true, text: 'شمعة جسمها ' + fmt(body, 2) + ' (متوسط ٢٠ شمعة ' + fmt(avg, 2) + ') وقفلت فوق ' + fmt(hi, 2) + ' عند ' + fmt(b.c, 2) + ' — ' + radarTime(b.t) };
                if (b.c < lo && b.c < b.o) return { ok: true, text: 'شمعة جسمها ' + fmt(body, 2) + ' (متوسط ٢٠ شمعة ' + fmt(avg, 2) + ') وقفلت تحت ' + fmt(lo, 2) + ' عند ' + fmt(b.c, 2) + ' — ' + radarTime(b.t) };
            }
        }
        return { ok: false, text: 'مفيش شمعة إزاحة كسرت الهيكل في آخر ٦ شموع (لازم جسم أكبر من ١.٥ ضعف متوسط ٢٠ شمعة).' };
    }
    function radarItem(name, tf, res) {
        var li = document.createElement('li');
        li.className = 'radar-item';
        var head = document.createElement('div');
        head.className = 'radar-head';
        var b = document.createElement('b');
        b.textContent = name + ' · ' + tf;
        var st = document.createElement('span');
        st.className = 'radar-state';
        st.textContent = res.ok ? 'متحقق' : 'مش متحقق';
        head.appendChild(b); head.appendChild(st);
        var p = document.createElement('p');
        p.textContent = res.text;
        li.appendChild(head); li.appendChild(p);
        return li;
    }
    function renderRadar() {
        var box = $('radarBody');
        if (!box) return;
        var cache = radarReadCache();
        box.innerHTML = '';

        var bar = document.createElement('div');
        bar.className = 'radar-head';
        var stamp = document.createElement('span');
        stamp.className = 'caption';
        stamp.style.margin = '0';
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn ghost small';
        btn.textContent = radarBusy ? 'بيحدّث…' : 'حدّث الشموع';
        btn.addEventListener('click', function () { loadRadar(true); });
        bar.appendChild(stamp); bar.appendChild(btn);
        box.appendChild(bar);

        if (cache && cache.bars15 && cache.bars4) {
            var age = Date.now() - (cache.fetchedAt || 0);
            stamp.textContent = 'آخر تحديث ' + radarTime((cache.fetchedAt || 0) / 1000) + (age > RADAR_FRESH_MS ? ' · البيانات مش حديثة' : '');
            var list = document.createElement('ul');
            list.className = 'radar-list';
            list.appendChild(radarItem('فجوة سعرية غير متغطاة', '15 دقيقة', findFvg(cache.bars15)));
            list.appendChild(radarItem('سحب سيولة وإغلاق جوه', '15 دقيقة', findSweep(cache.bars15)));
            list.appendChild(radarItem('إزاحة كسرت الهيكل', '15 دقيقة', findDisplacement(cache.bars15)));
            list.appendChild(radarItem('فجوة سعرية غير متغطاة', '4 ساعات', findFvg(cache.bars4)));
            list.appendChild(radarItem('سحب سيولة وإغلاق جوه', '4 ساعات', findSweep(cache.bars4)));
            list.appendChild(radarItem('إزاحة كسرت الهيكل', '4 ساعات', findDisplacement(cache.bars4)));
            box.appendChild(list);
            var p = document.createElement('p');
            p.className = 'caption';
            p.textContent = 'المصدر: ذهب فيوتشرز COMEX برمز GC=F من Yahoo، مش سبوت XAUUSD بالظبط. الفرق بينهم عادة بسيط بس مش صفر، فطابقه على سعر البروكر بتاعك. الشموع مخزّنة على جهازك، ولو الجلب فشل بيفضل يعرض آخر شموع نزلت ويقولك وقتها.';
            box.appendChild(p);
        } else if (radarState.error) {
            stamp.textContent = '';
            box.appendChild(callout('البيانات مش متاحة', radarState.error, 'warning'));
        } else {
            stamp.textContent = radarBusy ? 'بيجيب الشموع…' : 'لسه مفيش شموع — دوس «حدّث الشموع».';
        }
    }
    function loadRadar(force) {
        if (radarBusy) return;
        var cache = radarReadCache();
        if (!force && cache && cache.bars15 && (Date.now() - (cache.fetchedAt || 0)) < RADAR_FRESH_MS) { renderRadar(); return; }
        if (!navigator.onLine) {
            radarState.error = 'مفيش نت. الشموع اللي مخزّنة بتظهر لو موجودة.';
            renderRadar();
            return;
        }
        radarBusy = true;
        radarState.error = null;
        renderRadar();
        var prevCache = radarReadCache();
        Promise.all([
            radarFetch('15m', '5d'),
            radarFetch('60m', '30d'),
            radarFetch('1d', '6mo').catch(function () { return null; })
        ]).then(function (res) {
            var bars15 = res[0], bars4 = toFourHour(res[1]);
            var bars1d = res[2] || (prevCache && prevCache.bars1d) || [];
            if (!bars15.length || !bars4.length) throw new Error('مفيش شموع في الرد');
            radarWriteCache({ fetchedAt: Date.now(), bars15: bars15, bars4: bars4, bars1d: bars1d });
            radarBusy = false;
            refreshMs = 60000;
            renderRadar();
            renderRead();
            checkAlert(bars15);
        }).catch(function (e) {
            radarBusy = false;
            refreshMs = 120000;
            radarState.error = 'جربت أجيب الشموع ومعرفتش (' + (e && e.message ? e.message : 'خطأ') + ').';
            renderRadar();
        });
    }

    /* ---------- market read ---------- */
    function pivotPoints(bars, lb) {
        var highs = [], lows = [];
        if (!bars || bars.length < lb * 2 + 2) return { highs: highs, lows: lows };
        for (var i = lb; i < bars.length - lb; i++) {
            var isH = true, isL = true;
            for (var j = 1; j <= lb; j++) {
                if (!(bars[i].h > bars[i - j].h && bars[i].h > bars[i + j].h)) isH = false;
                if (!(bars[i].l < bars[i - j].l && bars[i].l < bars[i + j].l)) isL = false;
                if (!isH && !isL) break;
            }
            if (isH) highs.push({ t: bars[i].t, p: bars[i].h });
            if (isL) lows.push({ t: bars[i].t, p: bars[i].l });
        }
        return { highs: highs, lows: lows };
    }
    function biasFrom(bars) {
        if (!bars || bars.length < 30) return { dir: 'none', title: 'مش واضح', text: 'مفيش شموع كفاية على الأربع ساعات عشان أحدد الهيكل.' };
        var p = pivotPoints(bars, 2);
        var H = p.highs.slice(-2), L = p.lows.slice(-2);
        if (H.length < 2 || L.length < 2) {
            return { dir: 'none', title: 'مش واضح', text: 'القمم والقيعان اللي في الشموع الحالية مش كفاية لتحديد الهيكل.' };
        }
        var hUp = H[1].p > H[0].p, lUp = L[1].p > L[0].p;
        var dir = hUp && lUp ? 'up' : (!hUp && !lUp ? 'down' : 'mixed');
        var title = dir === 'up' ? 'صاعد' : (dir === 'down' ? 'هابط' : 'مش واضح');
        var txt = 'آخر قمتين: ' + fmt(H[0].p, 2) + ' (' + radarTime(H[0].t) + ') و' + fmt(H[1].p, 2) + ' (' + radarTime(H[1].t) + '). ' +
                  'آخر قاعين: ' + fmt(L[0].p, 2) + ' (' + radarTime(L[0].t) + ') و' + fmt(L[1].p, 2) + ' (' + radarTime(L[1].t) + '). ' +
                  (dir === 'up' ? 'القمم والقيعان بيتحركوا لفوق مع بعض، فالهيكل صاعد.' :
                   dir === 'down' ? 'القمم والقيعان بيتحركوا لتحت مع بعض، فالهيكل هابط.' :
                   'القمم والقيعان مش ماشيين في نفس الاتجاه، فالهيكل مختلط ومفيش تحيز واضح.');
        var lastH = H[1].p, lastL = L[1].p;
        var change;
        if (dir === 'up') {
            change = 'اللي بيغيّر القراية: إغلاق شمعة ٤ ساعات تحت <bdi dir="ltr">' + fmt(lastL, 2) + '</bdi> (آخر قاع) يخلي آخر قاع أوطى من اللي قبله، وساعتها القمم والقيعان مش هيبقوا ماشيين في نفس الاتجاه.';
        } else if (dir === 'down') {
            change = 'اللي بيغيّر القراية: إغلاق شمعة ٤ ساعات فوق <bdi dir="ltr">' + fmt(lastH, 2) + '</bdi> (آخر قمة) يخلي آخر قمة أعلى من اللي قبلها، وساعتها القمم والقيعان مش هيبقوا ماشيين في نفس الاتجاه.';
        } else {
            change = 'اللي بيغيّر القراية: إغلاق شمعة ٤ ساعات فوق <bdi dir="ltr">' + fmt(lastH, 2) + '</bdi> يخلي آخر قمة أعلى من اللي قبلها، أو إغلاق تحت <bdi dir="ltr">' + fmt(lastL, 2) + '</bdi> يخلي آخر قاع أوطى من اللي قبله.';
        }
        return { dir: dir, title: title, text: txt, change: change, highs: H, lows: L };
    }
    function renderBias() {
        var box = $('biasBody');
        if (!box) return;
        var cache = radarReadCache();
        box.innerHTML = '';
        var head = document.createElement('div');
        head.className = 'read-bias';
        var b = document.createElement('b');
        var tag = document.createElement('span');
        tag.textContent = 'هيكل الأربع ساعات';
        head.appendChild(b); head.appendChild(tag);
        box.appendChild(head);
        var p = document.createElement('p');
        p.className = 'read-line';
        box.appendChild(p);
        if (!cache || !cache.bars4) {
            b.textContent = 'لسه مفيش شموع';
            p.textContent = 'دوس «حدّث الشموع» في الرادار تحت، وبعدها الهيكل هيتحسب من الشموع.';
            return;
        }
        var bias = biasFrom(cache.bars4);
        if (bias.dir === 'up') head.className = 'read-bias is-up';
        if (bias.dir === 'down') head.className = 'read-bias is-down';
        b.textContent = bias.title;
        p.textContent = bias.text;
        if (bias.change) {
            var chg = document.createElement('p');
            chg.className = 'read-line read-change';
            chg.innerHTML = bias.change;
            box.appendChild(chg);
        }
        var note = document.createElement('p');
        note.className = 'caption';
        note.textContent = 'ده وصف لهيكل الشموع اللي فات، مش توقع ولا توصية شراء أو بيع.';
        box.appendChild(note);
    }
    function renderConditions() {
        var box = $('conditionsBody');
        if (!box) return;
        box.innerHTML = '';
        var cache = radarReadCache();
        if (!cache || !cache.bars15 || !cache.bars4) return;
        var rows = [
            ['فجوة · 15د', findFvg(cache.bars15).ok],
            ['سحب · 15د', findSweep(cache.bars15).ok],
            ['إزاحة · 15د', findDisplacement(cache.bars15).ok],
            ['فجوة · 4س', findFvg(cache.bars4).ok],
            ['سحب · 4س', findSweep(cache.bars4).ok],
            ['إزاحة · 4س', findDisplacement(cache.bars4).ok]
        ];
        var met = rows.filter(function (r) { return r[1]; }).length;
        var head = document.createElement('p');
        head.className = 'read-line';
        head.textContent = met + ' من 6 شروط متحققة دلوقتي.';
        box.appendChild(head);
        var grid = document.createElement('div');
        grid.className = 'cond-grid';
        rows.forEach(function (r) {
            var d = document.createElement('div');
            d.className = 'cond' + (r[1] ? ' is-on' : '');
            var t = document.createElement('span');
            t.textContent = r[0];
            var v = document.createElement('b');
            v.textContent = r[1] ? 'متحقق' : 'مش متحقق';
            d.appendChild(t); d.appendChild(v);
            grid.appendChild(d);
        });
        box.appendChild(grid);
        var act = document.createElement('div');
        act.className = 'actions';
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn ghost small';
        btn.textContent = 'افتح الرادار كامل';
        btn.addEventListener('click', function () {
            var sec = $('radarSection');
            if (sec) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
        act.appendChild(btn);
        box.appendChild(act);
    }
    var briefData = null;

    function daySummary(bars) {
        if (!bars || !bars.length) return [];
        var map = {}, order = [];
        bars.forEach(function (b) {
            var k = dayKey(b.t);
            if (!map[k]) {
                map[k] = { key: k, o: b.o, h: b.h, l: b.l, c: b.c };
                order.push(k);
            } else {
                var d = map[k];
                if (b.h > d.h) d.h = b.h;
                if (b.l < d.l) d.l = b.l;
                d.c = b.c;
            }
        });
        return order.map(function (k) { return map[k]; }).reverse();
    }

    function avgRange(bars, n) {
        if (!bars || bars.length < 5) return 0;
        var use = bars.slice(-Math.min(n, bars.length - 1), -1);
        if (!use.length) return 0;
        var sum = 0;
        use.forEach(function (b) { sum += (b.h - b.l); });
        return sum / use.length;
    }

    function renderBrief(data) {
        var box = $('briefBody');
        if (!box) return;
        box.innerHTML = '';
        var head = document.createElement('p');
        head.className = 'chart-label';
        head.textContent = 'القراية اليومية';
        box.appendChild(head);
        if (!data || !data.date) {
            var p0 = document.createElement('p');
            p0.className = 'read-line';
            p0.textContent = 'مفيش قراية مكتوبة لسه. بتتحدث كل صباح.';
            box.appendChild(p0);
            return;
        }
        var dateLine = document.createElement('p');
        dateLine.className = 'brief-date';
        var stale = data.date !== todayKey();
        dateLine.textContent = 'قراية يوم ' + data.date + (stale ? ' — دي من يوم فات، مش النهاردة' : '');
        if (stale) dateLine.style.color = 'var(--red)';
        box.appendChild(dateLine);
        (data.items || []).forEach(function (item) {
            var row = document.createElement('div');
            row.className = 'brief-item';
            var t = document.createElement('span');
            t.className = 'brief-time';
            t.textContent = item.time || '';
            var body = document.createElement('span');
            body.textContent = (item.title || '') + (item.note ? ' — ' + item.note : '');
            row.appendChild(t); row.appendChild(body);
            box.appendChild(row);
        });
        if (data.analysts && data.analysts.text) {
            var a = document.createElement('p');
            a.className = 'read-line';
            a.textContent = 'المحللين: ' + data.analysts.text;
            if (data.analysts.source) {
                var link = document.createElement('a');
                link.href = data.analysts.source;
                link.target = '_blank';
                link.rel = 'noopener';
                link.textContent = ' المصدر';
                link.style.color = 'var(--teal)';
                a.appendChild(link);
            }
            box.appendChild(a);
        }
        if (data.read) {
            var r = document.createElement('p');
            r.className = 'read-line';
            r.textContent = data.read;
            box.appendChild(r);
        }
        function block(title, rows) {
            if (!rows || !rows.length) return;
            var h = document.createElement('p');
            h.className = 'brief-sub';
            h.textContent = title;
            box.appendChild(h);
            rows.forEach(function (x) { box.appendChild(x); });
        }
        function line(parts) {
            var d = document.createElement('div');
            d.className = 'brief-item';
            parts.forEach(function (p, i) {
                var sp = document.createElement('span');
                if (i === 0 && p.t) sp.className = 'brief-time';
                sp.textContent = p.t || p.x || '';
                d.appendChild(sp);
            });
            return d;
        }
        /* كل أرقام السعر هنا محسوبة من نفس الشموع اللي الشارت بيرسمها، مش مكتوبة في brief.json */
        var stB = todayStats();
        if (stB) {
            var pn = document.createElement('p');
            pn.className = 'read-line';
            pn.innerHTML = '<b>السعر دلوقتي:</b> <bdi dir="ltr">' + fmt(stB.price, 2) + '</bdi> <span class="tp-sub">(' + ltrTime(stB.lastT) + ' · آخر شمعة ١٥ دقيقة)</span>';
            box.appendChild(pn);
        }
        var cacheB = radarReadCache();
        var daysB = daySummary(cacheB && cacheB.bars15);
        if (daysB.length) {
            var rowsT = [];
            var usualB = avgRange(cacheB && cacheB.bars1d, 14);
            rowsT.push(line([{ t: 'النهاردة' }, { x: ' افتتاح ' + fmt(daysB[0].o, 2) + ' · أعلى ' + fmt(daysB[0].h, 2) + ' · أوطى ' + fmt(daysB[0].l, 2) + ' · المدى ' + fmt(daysB[0].h - daysB[0].l, 2) + ' نقطة' + (usualB ? ' (متوسط مدى آخر ١٤ يوم ' + fmt(usualB, 2) + ')' : '') }]));
            if (daysB[1]) {
                rowsT.push(line([{ t: 'امبارح' }, { x: ' افتتاح ' + fmt(daysB[1].o, 2) + ' · أعلى ' + fmt(daysB[1].h, 2) + ' · أوطى ' + fmt(daysB[1].l, 2) + ' · إغلاق ' + fmt(daysB[1].c, 2) }]));
            }
            block('شمعة النهاردة وامبارح — من نفس الشموع', rowsT);
        }
        block('الجلسات', (data.sessions || []).map(function (x) {
            return line([{ t: x.time || '' }, { x: (x.title ? x.title + ': ' : '') + (x.note || '') }]);
        }));
        block('المحركات', (data.drivers || []).map(function (x) {
            var d = document.createElement('div');
            d.className = 'brief-item';
            var sp = document.createElement('span');
            sp.textContent = x.text || '';
            d.appendChild(sp);
            if (x.source) {
                var a = document.createElement('a');
                a.href = x.source;
                a.target = '_blank';
                a.rel = 'noopener';
                a.textContent = ' المصدر';
                a.style.color = 'var(--teal)';
                d.appendChild(a);
            }
            return d;
        }));
        block('أحداث النهاردة', (data.events || []).map(function (x) {
            return line([{ t: x.time || '' }, { x: x.text || '' }]);
        }));
        block('مستويات فوق', (data.levelsAbove || []).map(function (x) {
            return line([{ t: x.price || '' }, { x: x.note ? ' ' + x.note : '' }]);
        }));
        block('مستويات تحت', (data.levelsBelow || []).map(function (x) {
            return line([{ t: x.price || '' }, { x: x.note ? ' ' + x.note : '' }]);
        }));
    }
    var DIR_WORD = { up: 'صاعد', down: 'هابط', wait: 'مستني' };

    function shortDate(d) {
        var M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        var parts = String(d || '').split('-');
        if (parts.length !== 3) return String(d || '');
        var mi = parseInt(parts[1], 10) - 1;
        return parseInt(parts[2], 10) + ' ' + (M[mi] || '');
    }

    function majorityLine(nUp, nDown, nWait, total) {
        var top = Math.max(nUp, nDown, nWait);
        var tied = (nUp === top ? 1 : 0) + (nDown === top ? 1 : 0) + (nWait === top ? 1 : 0);
        if (tied > 1) return 'مفيش أغلبية واضحة: ' + nUp + ' صاعد و' + nDown + ' هابط و' + nWait + ' مستني، من ' + total + '.';
        if (top === nUp) return 'الأغلبية في اللي منشور: ' + nUp + ' من ' + total + ' شايفين صاعد.';
        if (top === nDown) return 'الأغلبية في اللي منشور: ' + nDown + ' من ' + total + ' شايفين هابط.';
        return 'الأغلبية في اللي منشور: ' + nWait + ' من ' + total + ' مستنيين.';
    }

    function renderAnalysts(a) {
        var box = $('analystsBody');
        if (!box) return;
        box.innerHTML = '';
        if (!a || !a.items || !a.items.length) {
            box.innerHTML = '<p class="read-line">مفيش تحليلات مكتوبة لسه. بتتحدث من brief.json.</p>';
            return;
        }
        var items = a.items;
        var nUp = 0, nDown = 0, nWait = 0;
        items.forEach(function (it) {
            if (it.dir === 'up') nUp++;
            else if (it.dir === 'down') nDown++;
            else nWait++;
        });
        var total = items.length;
        var pct = function (n) { return total ? (n / total * 100) : 0; };

        if (a.note) {
            var n = document.createElement('p');
            n.className = 'caption';
            n.textContent = a.note;
            box.appendChild(n);
        }
        var tally = document.createElement('div');
        tally.className = 'an-tally';
        tally.innerHTML =
            '<div class="an-nums">' +
                '<div class="an-num"><b>' + total + '</b><span>تحليل</span></div>' +
                '<div class="an-num is-up"><b>' + nUp + '</b><span>صاعد</span></div>' +
                '<div class="an-num is-down"><b>' + nDown + '</b><span>هابط</span></div>' +
                '<div class="an-num is-wait"><b>' + nWait + '</b><span>مستني</span></div>' +
            '</div>' +
            '<div class="an-bar">' +
                '<span class="an-seg is-up" style="width:' + pct(nUp) + '%"></span>' +
                '<span class="an-seg is-down" style="width:' + pct(nDown) + '%"></span>' +
                '<span class="an-seg is-wait" style="width:' + pct(nWait) + '%"></span>' +
            '</div>' +
            '<p class="an-major">' + majorityLine(nUp, nDown, nWait, total) + '</p>' +
            '<p class="an-tally-note">ده عدّ لتحليلات منشورة بأسماء أصحابها. مش احتمال ولا نسبة نجاح، ومش ترتيب ولا ترجيح.</p>';
        box.appendChild(tally);

        var filters = document.createElement('div');
        filters.className = 'an-filters';
        filters.id = 'anFilters';
        [['all', 'الكل'], ['up', 'صاعد'], ['down', 'هابط'], ['wait', 'مستني'], ['school', 'ونفس مدرستي']].forEach(function (f, i) {
            var b = document.createElement('button');
            b.type = 'button';
            b.className = 'chip' + (i === 0 ? ' is-on' : '');
            b.setAttribute('data-f', f[0]);
            b.textContent = f[1];
            filters.appendChild(b);
        });
        box.appendChild(filters);

        var count = document.createElement('p');
        count.className = 'an-count';
        count.id = 'anCount';
        count.textContent = 'بيظهر ' + total + ' من ' + total;
        box.appendChild(count);

        var list = document.createElement('div');
        list.className = 'an-list';
        list.id = 'anList';
        list.setAttribute('data-filter', 'all');

        items.forEach(function (it, idx) {
            var card = document.createElement('article');
            card.className = 'an-card' + (it.school ? ' is-school' : '');
            card.setAttribute('data-dir', it.dir || 'wait');
            card.setAttribute('data-school', it.school ? '1' : '0');

            var top = document.createElement('div');
            top.className = 'an-top';
            var num = document.createElement('span');
            num.className = 'an-num-tag';
            num.textContent = (idx + 1);
            var nm = document.createElement('b');
            nm.className = 'an-name';
            nm.textContent = it.name || '';
            var badge = document.createElement('span');
            badge.className = 'an-badge is-' + (it.dir || 'wait');
            badge.textContent = DIR_WORD[it.dir] || 'مستني';
            var tag = document.createElement('span');
            tag.className = 'an-school-tag' + (it.school ? ' is-on' : '');
            tag.textContent = it.school ? 'نفس المدرسة' : 'مدرسة تانية';
            top.appendChild(num); top.appendChild(nm); top.appendChild(badge); top.appendChild(tag);
            card.appendChild(top);

            var meta = document.createElement('div');
            meta.className = 'an-meta';
            var plat = document.createElement('span');
            plat.className = 'an-plat';
            plat.textContent = it.platform || '';
            var dt = document.createElement('span');
            dt.textContent = shortDate(it.date);
            meta.appendChild(plat); meta.appendChild(dt);
            card.appendChild(meta);

            var sum = document.createElement('p');
            sum.className = 'an-sum';
            sum.textContent = it.summary || '';
            card.appendChild(sum);

            if (it.levels && it.levels.length) {
                var lv = document.createElement('div');
                lv.className = 'an-levels';
                it.levels.forEach(function (x) {
                    var s = document.createElement('span');
                    s.className = 'an-level';
                    s.textContent = x;
                    lv.appendChild(s);
                });
                card.appendChild(lv);
            }

            if (it.confirm || it.invalid) {
                var dl = document.createElement('dl');
                dl.className = 'an-cond';
                if (it.confirm) {
                    var d1 = document.createElement('div');
                    d1.innerHTML = '<dt>التأكيد</dt><dd>' + it.confirm + '</dd>';
                    dl.appendChild(d1);
                }
                if (it.invalid) {
                    var d2 = document.createElement('div');
                    d2.className = 'is-invalid';
                    d2.innerHTML = '<dt>الإلغاء</dt><dd>' + it.invalid + '</dd>';
                    dl.appendChild(d2);
                }
                card.appendChild(dl);
            }

            if (it.note) {
                var nt = document.createElement('p');
                nt.className = 'an-note';
                nt.textContent = it.note;
                card.appendChild(nt);
            }

            if (it.image && window.ANALYST_IMAGES && ANALYST_IMAGES[it.image]) {
                var img = document.createElement('img');
                img.className = 'an-img';
                img.loading = 'lazy';
                img.decoding = 'async';
                img.alt = 'شارت ' + (it.name || '');
                img.src = ANALYST_IMAGES[it.image];
                card.appendChild(img);
            } else if (!it.note) {
                var noImg = document.createElement('p');
                noImg.className = 'an-note';
                noImg.textContent = 'مفيش صورة شارت منشورة مع التحليل ده.';
                card.appendChild(noImg);
            }

            if (it.link) {
                var a2 = document.createElement('a');
                a2.className = 'an-link';
                a2.href = it.link;
                a2.target = '_blank';
                a2.rel = 'noopener';
                a2.textContent = 'البوست الأصلي على ' + (it.platform || 'المصدر');
                card.appendChild(a2);
            }
            list.appendChild(card);
        });
        box.appendChild(list);

        filters.addEventListener('click', function (e) {
            var b = e.target.closest('[data-f]');
            if (!b) return;
            var f = b.getAttribute('data-f');
            [].forEach.call(filters.querySelectorAll('.chip'), function (c) {
                c.classList.toggle('is-on', c === b);
            });
            list.setAttribute('data-filter', f);
            var shown = 0;
            [].forEach.call(list.querySelectorAll('.an-card'), function (c) {
                var ok = f === 'all' ? true : (f === 'school' ? c.getAttribute('data-school') === '1' : c.getAttribute('data-dir') === f);
                if (ok) shown++;
            });
            count.textContent = 'بيظهر ' + shown + ' من ' + total;
        });
    }

    function loadBrief() {
        fetch('./brief.json', { cache: 'no-store' }).then(function (r) {
            if (!r.ok) throw new Error('HTTP ' + r.status);
            return r.json();
        }).then(function (data) {
            briefData = data;
            renderBrief(data);
            renderAnalysts(data && data.analysts);
        }).catch(function () {
            briefData = null;
            renderBrief(null);
            renderAnalysts(null);
        });
    }
    function cssVar(name) {
        try {
            return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
        } catch (e) { return ''; }
    }
    function axisLabel(ts, tf) {
        var M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        var d = new Date(ts * 1000);
        if (isNaN(d.getTime())) return '';
        var s = d.getDate() + ' ' + M[d.getMonth()];
        if (tf === '15') {
            s += ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
        }
        return s;
    }

    function chartPalette() {
        if (currentTheme() === 'dark') {
            return {
                bg: '#171312', grid: '#2b2524', dim: '#8f8783',
                premium: '#3b2028', discount: '#2e2b2a', range: '#241f1e',
                fvgA: '#5a2a35', fvgALine: '#7d3a48',
                fvgB: '#3f3c3b', fvgBLine: '#565250',
                fvgC: '#302b2a', fvgCLine: '#474241',
                label: '#e8e2dc', mark: '#f2ece7', upFill: '#e6ded8', upLine: '#f7f1ec', line: '#f2ece7',
                volUp: '#5f8f80', volDown: '#94595c', macdLine: '#e8e2dc', macdSig: '#9c948f'
            };
        }
        return {
            bg: '#ffffff', grid: '#f1f1f1', dim: '#9a9a9a',
            premium: '#ffdde3', discount: '#dcdddf', range: '#efefed',
            fvgA: '#f0a2b3', fvgALine: '#d97e93',
            fvgB: '#b3b5b9', fvgBLine: '#8e9095',
            fvgC: '#d6d6d1', fvgCLine: '#b5b5ae',
            label: '#2e2e2e', mark: '#000000', upFill: '#bdbdbd', upLine: '#7a7a7a', line: '#111111',
            volUp: '#93b8ac', volDown: '#dda7ad', macdLine: '#2e2e2e', macdSig: '#9a9a9a'
        };
    }

    function emaSeries(vals, period) {
        var k = 2 / (period + 1), out = [], prev = null;
        for (var i = 0; i < vals.length; i++) {
            var v = vals[i];
            if (v == null || !isFinite(v)) { out.push(prev); continue; }
            prev = (prev == null) ? v : (v * k + prev * (1 - k));
            out.push(prev);
        }
        return out;
    }

    function macdSeries(bars) {
        var closes = bars.map(function (b) { return b.c; });
        var e12 = emaSeries(closes, 12), e26 = emaSeries(closes, 26);
        var line = closes.map(function (_, i) {
            return (e12[i] == null || e26[i] == null) ? null : (e12[i] - e26[i]);
        });
        var sig = emaSeries(line, 9);
        var hist = line.map(function (m, i) {
            return (m == null || sig[i] == null) ? null : (m - sig[i]);
        });
        return { line: line, sig: sig, hist: hist };
    }

    function volShort(v) {
        if (v == null || !isFinite(v)) return '';
        if (v >= 1e6) return (v / 1e6).toFixed(1) + 'M';
        if (v >= 1e3) return (v / 1e3).toFixed(1) + 'K';
        return String(Math.round(v));
    }

    function zoomDefault() { return crtTf === '1d' ? 30 : (crtTf === '15' ? 90 : 60); }
    function zoomTotal() {
        var c = radarReadCache();
        if (!c) return 0;
        var src = crtTf === '1d' ? c.bars1d : (crtTf === '15' ? c.bars15 : c.bars4);
        return src ? src.length : 0;
    }
    function setZoom(next) {
        var total = zoomTotal();
        if (!total) return;
        chartZoom = Math.max(12, Math.min(Math.max(12, total), Math.round(next)));
        chartShift = Math.min(chartShift, Math.max(0, total - chartZoom));
        drawLevelChart();
    }
    function zoomBy(f) {
        setZoom((chartZoom || zoomDefault()) * f);
    }
    function panBy(moved) {
        var total = zoomTotal();
        var n = chartZoom || zoomDefault();
        chartShift = Math.max(0, Math.min(Math.max(0, total - n), chartShift + moved));
        drawLevelChart();
    }

    function niceStep(span, px, minPx) {
        var slots = Math.max(2, Math.floor(px / minPx));
        var raw = span / slots;
        if (!(raw > 0)) return 1;
        var mag = Math.pow(10, Math.floor(Math.log(raw) / Math.LN10));
        var norm = raw / mag;
        var mult = norm <= 1 ? 1 : (norm <= 2 ? 2 : (norm <= 2.5 ? 2.5 : (norm <= 5 ? 5 : 10)));
        return mult * mag;
    }

    function drawLevelChart() {
        var cv = $('levelChart');
        if (!cv) return;
        var cache = radarReadCache();
        var dpr = window.devicePixelRatio || 1;
        var w = cv.clientWidth || 330;
        var h = cv.clientHeight || 540;
        cv.width = Math.round(w * dpr);
        cv.height = Math.round(h * dpr);
        var g = cv.getContext('2d');
        var P = chartPalette();
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        var daily = crtTf === '1d';
        var srcBars = crtTf === '1d' ? (cache && cache.bars1d) : (crtTf === '15' ? (cache && cache.bars15) : (cache && cache.bars4));
        var all = srcBars && srcBars.length ? srcBars : null;

        g.fillStyle = P.bg;
        g.fillRect(0, 0, w, h);
        if (!all || all.length < 8) {
            g.fillStyle = P.dim;
            g.font = '12px sans-serif';
            g.textAlign = 'center';
            g.fillText('مفيش شموع لسه على الفريم ده', w / 2, h / 2);
            return;
        }
        var defN = zoomDefault();
        var nWant = Math.min(all.length, chartZoom || defN);
        var endIdx = Math.max(nWant, all.length - Math.min(chartShift, all.length - nWant));
        var startIdx = endIdx - nWant;
        var bars = all.slice(startIdx, endIdx);

        /* panes: price, volume, macd */
        var padR = 56, padL = 6, padT = 34, padB = 18, gap = 12;
        var avail = h - padT - padB;
        var volH = Math.round(avail * 0.13);
        var macdH = Math.round(avail * 0.22);
        var priceH = avail - volH - macdH - gap * 2;
        var priceBot = padT + priceH;
        var volTop = priceBot + gap, volBot = volTop + volH;
        var macdTop = volBot + gap, macdBot = h - padB;

        /* fit the price scale to the visible candles, pulling in the range levels only when close */
        var lo = Infinity, hi = -Infinity;
        bars.forEach(function (b) { if (b.l < lo) lo = b.l; if (b.h > hi) hi = b.h; });
        var liveLast = all[all.length - 2];
        var crh = liveLast.h, crl = liveLast.l;
        var span0 = Math.max(hi - lo, 0.5);
        [crh, crl].forEach(function (v) {
            if (v > hi && v - hi <= span0 * 0.6) hi = v;
            if (v < lo && lo - v <= span0 * 0.6) lo = v;
        });
        var pad = (hi - lo) * 0.08 || 0.5;
        var min = lo - pad, max = hi + pad;
        var plotW = w - padL - padR;
        var step = plotW / bars.length;
        function xAt(i) { return padL + (i + 0.5) * step; }
        function yAt(v) { return padT + (max - v) / (max - min) * priceH; }

        var yCRH = yAt(crh), yCRL = yAt(crl);

        g.fillStyle = P.premium;
        g.fillRect(padL, padT, plotW, Math.max(0, Math.min(priceBot, yCRH) - padT));
        g.fillStyle = P.discount;
        g.fillRect(padL, Math.max(padT, yCRL), plotW, Math.max(0, priceBot - Math.max(padT, yCRL)));
        g.fillStyle = P.range;
        g.fillRect(padL, Math.max(padT, yCRH), plotW, Math.max(1, Math.min(priceBot, yCRL) - Math.max(padT, yCRH)));

        g.save();
        g.strokeStyle = P.grid;
        g.setLineDash([1, 3]);
        g.lineWidth = 1;
        for (var gx = padL; gx < w - padR; gx += 34) {
            g.beginPath(); g.moveTo(gx, padT); g.lineTo(gx, priceBot); g.stroke();
        }
        g.restore();

        var gaps = fvgList(bars);
        gaps.forEach(function (gapObj) {
            var y1 = yAt(gapObj.hi), y2 = yAt(gapObj.lo);
            var rawH = Math.abs(y2 - y1);
            var top = Math.min(y1, y2), hgt = Math.max(2, rawH);
            var startX = xAt(Math.max(0, gapObj.idx));
            var above = gapObj.lo >= crh;
            var below = gapObj.hi <= crl;
            var fillC = above ? P.fvgA : (below ? P.fvgB : P.fvgC);
            var lineC = above ? P.fvgALine : (below ? P.fvgBLine : P.fvgCLine);
            g.fillStyle = fillC;
            g.fillRect(startX, top, w - padR - startX, hgt);
            if (rawH >= 3.5) {
                g.strokeStyle = lineC;
                g.lineWidth = 1;
                g.strokeRect(startX + 0.5, top + 0.5, w - padR - startX - 1, Math.max(1, hgt - 1));
            }
            g.fillStyle = P.label;
            g.font = '8px sans-serif';
            g.textAlign = 'left';
            if (rawH >= 9) g.fillText(gapObj.dir === 'up' ? 'FVG+' : 'FVG-', startX + 2, top + 8);
        });

        var bw = Math.max(1.6, step * 0.6);
        bars.forEach(function (b, i) {
            var up = b.c >= b.o;
            var x = xAt(i);
            g.strokeStyle = P.mark;
            g.lineWidth = 1;
            g.beginPath();
            g.moveTo(x, yAt(b.h));
            g.lineTo(x, yAt(b.l));
            g.stroke();
            var yo = yAt(b.o), yc = yAt(b.c);
            var top = Math.min(yo, yc), hgt = Math.max(1.4, Math.abs(yc - yo));
            if (up) {
                g.fillStyle = P.upFill;
                g.fillRect(x - bw / 2, top, bw, hgt);
                g.strokeStyle = P.upLine;
                g.lineWidth = 1;
                g.strokeRect(x - bw / 2, top, bw, hgt);
            } else {
                g.fillStyle = P.mark;
                g.fillRect(x - bw / 2, top, bw, hgt);
            }
        });

        /* ---- volume ---- */
        var volMax = 0, volAny = false;
        bars.forEach(function (b) {
            if (b.v != null && isFinite(b.v)) { volAny = true; if (b.v > volMax) volMax = b.v; }
        });
        g.save();
        g.strokeStyle = P.grid;
        g.setLineDash([1, 3]);
        g.lineWidth = 1;
        g.beginPath(); g.moveTo(padL, volBot); g.lineTo(w - padR, volBot); g.stroke();
        g.restore();
        g.fillStyle = P.dim;
        g.font = '8px sans-serif';
        g.textAlign = 'left';
        g.direction = 'ltr';
        g.fillText('VOL', padL + 1, volTop + 8);
        if (volAny && volMax > 0) {
            bars.forEach(function (b, i) {
                if (b.v == null || !isFinite(b.v) || b.v <= 0) return;
                var vh = Math.max(1, (b.v / volMax) * (volH - 10));
                g.fillStyle = (b.c >= b.o) ? P.volUp : P.volDown;
                g.fillRect(xAt(i) - bw / 2, volBot - vh, bw, vh);
            });
            g.fillStyle = P.dim;
            g.textAlign = 'right';
            g.fillText(volShort(volMax), w - padR, volTop + 8);
        } else {
            g.fillStyle = P.dim;
            g.textAlign = 'center';
            g.fillText('الفوليوم لسه مش في الفيد', padL + plotW / 2, volTop + volH / 2 + 3);
        }
        g.direction = 'inherit';

        /* ---- macd ---- */
        var ms = macdSeries(all);
        var vis = [];
        for (var k2 = startIdx; k2 < endIdx; k2++) {
            vis.push({ line: ms.line[k2], sig: ms.sig[k2], hist: ms.hist[k2] });
        }
        var maxAbs = 0;
        vis.forEach(function (m) {
            [m.line, m.sig, m.hist].forEach(function (v) {
                if (v != null && isFinite(v) && Math.abs(v) > maxAbs) maxAbs = Math.abs(v);
            });
        });
        var midM = (macdTop + macdBot) / 2;
        function yM(v) { return midM - (maxAbs ? (v / maxAbs) : 0) * (macdH / 2 - 5); }
        g.save();
        g.strokeStyle = P.grid;
        g.setLineDash([2, 3]);
        g.lineWidth = 1;
        g.beginPath(); g.moveTo(padL, midM); g.lineTo(w - padR, midM); g.stroke();
        g.restore();
        if (maxAbs > 0) {
            vis.forEach(function (m, i) {
                if (m.hist == null || !isFinite(m.hist)) return;
                var y1 = yM(m.hist);
                g.fillStyle = (m.hist >= 0) ? P.volUp : P.volDown;
                g.fillRect(xAt(i) - bw / 2, Math.min(midM, y1), bw, Math.max(1, Math.abs(y1 - midM)));
            });
            [['line', P.macdLine, 1.3], ['sig', P.macdSig, 1]].forEach(function (spec) {
                g.strokeStyle = spec[1];
                g.lineWidth = spec[2];
                g.beginPath();
                var started = false;
                vis.forEach(function (m, i) {
                    var v = m[spec[0]];
                    if (v == null || !isFinite(v)) { started = false; return; }
                    if (!started) { g.moveTo(xAt(i), yM(v)); started = true; }
                    else g.lineTo(xAt(i), yM(v));
                });
                g.stroke();
            });
        }
        g.fillStyle = P.dim;
        g.font = '8px sans-serif';
        g.textAlign = 'left';
        g.direction = 'ltr';
        g.fillText('MACD 12 26 9', padL + 1, macdTop + 8);
        g.direction = 'inherit';

        /* ---- price scale on the right ---- */
        var axisX = w - padR;
        var lastClose = all[all.length - 1].c;
        var hasTag = lastClose >= min && lastClose <= max;
        var yTag = hasTag ? yAt(lastClose) : -999;
        g.save();
        g.strokeStyle = P.grid;
        g.lineWidth = 1;
        g.beginPath(); g.moveTo(axisX, padT); g.lineTo(axisX, macdBot); g.stroke();
        g.restore();
        var tickStep = niceStep(max - min, priceH, 30);
        g.font = '8.5px sans-serif';
        g.textAlign = 'left';
        g.direction = 'ltr';
        var tickV = Math.ceil(min / tickStep) * tickStep;
        for (; tickV <= max + 1e-9; tickV += tickStep) {
            var ty = yAt(tickV);
            if (ty < padT - 2 || ty > priceBot + 2) continue;
            g.save();
            g.strokeStyle = P.grid;
            g.setLineDash([1, 3]);
            g.beginPath(); g.moveTo(padL, ty); g.lineTo(axisX, ty); g.stroke();
            g.restore();
            if (hasTag && Math.abs(ty - yTag) < 9) continue;
            g.fillStyle = P.dim;
            g.fillText(fmt(tickV, 2), axisX + 4, ty + 3);
        }
        g.direction = 'inherit';

        /* ---- current price tag: its own lane at the far right ---- */
        if (hasTag) {
            g.save();
            g.strokeStyle = P.dim;
            g.setLineDash([2, 3]);
            g.lineWidth = 1;
            g.beginPath(); g.moveTo(padL, yTag); g.lineTo(axisX, yTag); g.stroke();
            g.restore();
            var tagTxt = fmt(lastClose, 2);
            g.font = '9px sans-serif';
            g.direction = 'ltr';
            g.textAlign = 'left';
            var tw = g.measureText(tagTxt).width;
            g.fillStyle = P.mark;
            g.fillRect(axisX + 1, yTag - 7, Math.min(padR - 2, tw + 8), 14);
            g.fillStyle = P.bg;
            g.fillText(tagTxt, axisX + 5, yTag + 3.5);
            g.direction = 'inherit';
        }

        /* ---- level boxes: one column, left of the tag lane, nudged apart ---- */
        var st15 = crtTf === '15' ? todayStats() : null;
        var lvls = [
            { v: crh, text: 'CRH ' + fmt(crh, 2), color: P.line },
            { v: crl, text: 'CRL ' + fmt(crl, 2), color: P.line }
        ];
        if (st15 && st15.pdh !== null) {
            if (st15.pdh >= min && st15.pdh <= max) lvls.push({ v: st15.pdh, text: 'PDH ' + fmt(st15.pdh, 2), color: P.dim });
            if (st15.pdl >= min && st15.pdl <= max) lvls.push({ v: st15.pdl, text: 'PDL ' + fmt(st15.pdl, 2), color: P.dim });
        }
        lvls.forEach(function (L) { L.y0 = yAt(L.v); });
        lvls.sort(function (a, b) { return a.y0 - b.y0; });
        var boxH = 15;
        var stack = [];
        lvls.forEach(function (L) {
            var y = L.y0;
            if (stack.length) {
                var prevL = stack[stack.length - 1];
                if (y < prevL.y + boxH) y = prevL.y + boxH;
            }
            stack.push({ v: L.v, text: L.text, color: L.color, y0: L.y0, y: y });
        });
        if (stack.length) {
            var over = stack[stack.length - 1].y - (priceBot - 6);
            if (over > 0) stack.forEach(function (L) { L.y -= over; });
            var under = (padT + 6) - stack[0].y;
            if (under > 0) stack.forEach(function (L) { L.y += under; });
        }

        g.strokeStyle = P.line;
        g.lineWidth = 1;
        g.beginPath(); g.moveTo(padL, yCRH); g.lineTo(axisX, yCRH); g.stroke();
        g.beginPath(); g.moveTo(padL, yCRL); g.lineTo(axisX, yCRL); g.stroke();

        g.font = '8.5px sans-serif';
        g.direction = 'ltr';
        g.textAlign = 'right';
        stack.forEach(function (L) {
            if (Math.abs(L.y - L.y0) > 0.6) {
                g.save();
                g.strokeStyle = L.color;
                g.globalAlpha = 0.6;
                g.lineWidth = 1;
                g.beginPath(); g.moveTo(axisX - 4, L.y); g.lineTo(axisX - 4, L.y0); g.stroke();
                g.restore();
            }
            var tw2 = g.measureText(L.text).width;
            var bx = axisX - 8 - tw2 - 6;
            g.fillStyle = P.bg;
            g.globalAlpha = 0.94;
            g.fillRect(bx, L.y - 7, tw2 + 8, 14);
            g.globalAlpha = 1;
            g.strokeStyle = L.color;
            g.lineWidth = 1;
            g.strokeRect(bx + 0.5, L.y - 6.5, tw2 + 7, 13);
            g.fillStyle = L.color;
            g.fillText(L.text, axisX - 12, L.y + 3);
        });
        g.direction = 'inherit';

        /* dashed previous-day lines and their sweep dots */
        if (st15 && st15.pdh !== null) {
            [{ v: st15.pdh, sw: st15.sweptHigh }, { v: st15.pdl, sw: st15.sweptLow }].forEach(function (L) {
                if (L.v < min || L.v > max) return;
                var y = yAt(L.v);
                g.save();
                g.strokeStyle = P.dim;
                g.setLineDash([4, 3]);
                g.lineWidth = 1;
                g.beginPath(); g.moveTo(padL, y); g.lineTo(axisX, y); g.stroke();
                g.restore();
                if (!L.sw) return;
                for (var q = startIdx; q < endIdx; q++) {
                    if (all[q].t === L.sw.t) {
                        var sx2 = xAt(q - startIdx);
                        g.fillStyle = P.mark;
                        g.beginPath();
                        g.arc(sx2, y, 2.6, 0, Math.PI * 2);
                        g.fill();
                        break;
                    }
                }
            });
        }

        /* ---- sweeps ---- */
        var marks = 0, lastHigh = -1, lastLow = -1;
        var sweepHits = [];
        for (var i = Math.max(0, bars.length - 24); i < bars.length; i++) {
            var b = bars[i];
            var sweepHigh = b.h > crh && b.c < crh;
            var sweepLow = b.l < crl && b.c > crl;
            if (!sweepHigh && !sweepLow) continue;
            marks++;
            sweepHits.push({ i: i, high: sweepHigh, low: sweepLow && !sweepHigh });
            if (sweepHigh) lastHigh = i;
            if (sweepLow) lastLow = i;
            if (marks > 6) break;
        }
        sweepHits.forEach(function (hit) {
            var x = xAt(hit.i);
            g.fillStyle = P.mark;
            if (hit.high) {
                var ty = yAt(bars[hit.i].h) - 3;
                g.beginPath();
                g.moveTo(x, ty);
                g.lineTo(x - 3.5, ty - 6);
                g.lineTo(x + 3.5, ty - 6);
                g.closePath(); g.fill();
            }
            if (hit.low) {
                var by = yAt(bars[hit.i].l) + 3;
                g.beginPath();
                g.moveTo(x, by);
                g.lineTo(x - 3.5, by + 6);
                g.lineTo(x + 3.5, by + 6);
                g.closePath(); g.fill();
            }
        });
        g.font = '8px sans-serif';
        g.textAlign = 'center';
        g.fillStyle = P.mark;
        function placeLabel(x, y) {
            var lx2 = Math.min(x, axisX - 26);
            if (Math.abs(lx2 - x) > 0.5) g.textAlign = 'right'; else g.textAlign = 'center';
            var ly2 = y;
            if (Math.abs(ly2 - yCRH) < 11) ly2 = yCRH + (y <= yCRH ? -13 : 13);
            if (Math.abs(ly2 - yCRL) < 11) ly2 = yCRL + (y <= yCRL ? -13 : 13);
            g.fillText('SWEEP', lx2, ly2);
            g.textAlign = 'center';
        }
        if (lastHigh >= 0) {
            placeLabel(xAt(lastHigh), yAt(bars[lastHigh].h) - 11);
        }
        if (lastLow >= 0) {
            var lx = xAt(lastLow), ly = yAt(bars[lastLow].l) + 17;
            var clash = lastHigh >= 0 && Math.abs(lx - xAt(lastHigh)) < 26 && Math.abs(ly - (yAt(bars[lastHigh].h) - 11)) < 13;
            if (!clash) placeLabel(lx, ly);
        }

        /* ---- axis captions ---- */
        g.fillStyle = P.dim;
        g.font = '9px sans-serif';
        g.direction = 'ltr';
        g.textAlign = 'left';
        g.fillText(axisLabel(bars[0].t, crtTf), padL, h - 5);
        g.textAlign = 'right';
        g.fillText(axisLabel(bars[bars.length - 1].t, crtTf), axisX, h - 5);
        var tfTag = daily ? '1D' : (crtTf === '15' ? '15m' : '4H');
        g.fillText(tfTag, axisX, 20);
        g.direction = 'inherit';

        if (!cv.__panWired) {
            cv.__panWired = true;
            cv.style.touchAction = 'pan-y';
            var dragX = null;
            cv.addEventListener('pointerdown', function (e) {
                if (e.pointerType && e.pointerType !== 'mouse') return;
                dragX = e.clientX;
            });
            cv.addEventListener('pointerup', function () { dragX = null; });
            cv.addEventListener('pointerleave', function () { dragX = null; });
            cv.addEventListener('pointermove', function (e) {
                if (e.pointerType && e.pointerType !== 'mouse') return;
                if (dragX === null) return;
                var dx = e.clientX - dragX;
                var per = cv.clientWidth / Math.max(1, chartZoom || zoomDefault());
                if (Math.abs(dx) < per) return;
                var moved = Math.round(dx / per);
                dragX = e.clientX;
                panBy(moved);
            });
            cv.addEventListener('wheel', function (e) {
                e.preventDefault();
                zoomBy(e.deltaY > 0 ? 1.2 : 0.83);
            }, { passive: false });

            var touchX = null, accum = 0, pinchStart = 0, pinchBase = 0;
            cv.addEventListener('touchstart', function (e) {
                if (e.touches.length >= 2) {
                    touchX = null;
                    pinchStart = Math.hypot(
                        e.touches[0].clientX - e.touches[1].clientX,
                        e.touches[0].clientY - e.touches[1].clientY
                    );
                    pinchBase = chartZoom || zoomDefault();
                } else if (e.touches.length === 1) {
                    touchX = e.touches[0].clientX;
                    accum = 0;
                    pinchStart = 0;
                }
            }, { passive: true });
            cv.addEventListener('touchmove', function (e) {
                if (e.touches.length >= 2 && pinchStart > 0) {
                    e.preventDefault();
                    var d = Math.hypot(
                        e.touches[0].clientX - e.touches[1].clientX,
                        e.touches[0].clientY - e.touches[1].clientY
                    );
                    if (d > 8) setZoom(pinchBase * (pinchStart / d));
                    return;
                }
                if (e.touches.length === 1 && touchX !== null) {
                    var dx = e.touches[0].clientX - touchX;
                    touchX = e.touches[0].clientX;
                    var per = cv.clientWidth / Math.max(1, chartZoom || zoomDefault());
                    accum += dx;
                    var moved = accum > 0 ? Math.floor(accum / per) : Math.ceil(accum / per);
                    if (moved !== 0) {
                        accum -= moved * per;
                        panBy(moved);
                    }
                }
            }, { passive: false });
            cv.addEventListener('touchend', function (e) {
                if (!e.touches.length) { touchX = null; pinchStart = 0; accum = 0; }
                else if (e.touches.length === 1) { touchX = e.touches[0].clientX; accum = 0; pinchStart = 0; }
            });
            cv.addEventListener('touchcancel', function () { touchX = null; pinchStart = 0; accum = 0; });
        }
    }


    function ltrTime(ts) {
        var M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        var d = new Date(ts * 1000);
        if (isNaN(d.getTime())) return '';
        return d.getDate() + ' ' + M[d.getMonth()] + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    }
    function dayWord(ts) {
        var M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        var d = new Date(ts * 1000);
        var now = new Date();
        if (d.toDateString() === now.toDateString()) return 'النهاردة';
        var y = new Date(now.getTime() - 86400000);
        if (d.toDateString() === y.toDateString()) return 'امبارح';
        return 'من يوم ' + d.getDate() + ' ' + M[d.getMonth()];
    }
    function tfBars() {
        var c = radarReadCache();
        if (!c) return null;
        var b = crtTf === '1d' ? c.bars1d : (crtTf === '15' ? c.bars15 : c.bars4);
        return b && b.length > 5 ? b : null;
    }

    function dayKey(ts) {
        var d = new Date(ts * 1000);
        return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    }
    function condFacts(bars) {
        if (!bars || bars.length < 6) return null;
        var n = bars.length;
        var prev = bars[n - 2];
        var crh = prev.h, crl = prev.l;
        var price = bars[n - 1].c;
        var sweep = null, breakOut = null, i, j;
        for (i = Math.max(0, n - 24); i < n; i++) {
            var b = bars[i];
            if (b.h > crh && b.c < crh) sweep = { kind: 'above', level: crh, wick: b.h, close: b.c, t: b.t };
            else if (b.l < crl && b.c > crl) sweep = { kind: 'below', level: crl, wick: b.l, close: b.c, t: b.t };
        }
        for (j = n - 1; j >= Math.max(0, n - 24); j--) {
            if (bars[j].c > crh) { breakOut = { dir: 'above', price: bars[j].c, t: bars[j].t }; break; }
            if (bars[j].c < crl) { breakOut = { dir: 'below', price: bars[j].c, t: bars[j].t }; break; }
        }
        var gaps = fvgList(bars), near = null;
        gaps.forEach(function (g) {
            var d = price < g.lo ? (g.lo - price) : (price > g.hi ? (price - g.hi) : 0);
            if (!near || d < near.d) near = { g: g, d: d };
        });
        return { crh: crh, crl: crl, price: price, sweep: sweep, breakOut: breakOut, near: near, met: (sweep ? 1 : 0) + (breakOut ? 1 : 0) + (near ? 1 : 0) };
    }
    function todayStats() {
        var c = radarReadCache();
        if (!c || !c.bars15 || c.bars15.length < 12) return null;
        var bars = c.bars15;
        var lastKey = dayKey(bars[bars.length - 1].t);
        var today = [], prev = [], keys = [];
        bars.forEach(function (b) {
            var k = dayKey(b.t);
            if (keys.indexOf(k) < 0) keys.push(k);
            if (k === lastKey) today.push(b);
        });
        if (today.length < 2) return null;
        var prevKey = null;
        for (var i = keys.length - 1; i >= 0; i--) { if (keys[i] !== lastKey) { prevKey = keys[i]; break; } }
        if (prevKey) bars.forEach(function (b) { if (dayKey(b.t) === prevKey) prev.push(b); });
        var o = today[0].o, hi = -Infinity, lo = Infinity, hiT = 0, loT = 0;
        today.forEach(function (b) { if (b.h > hi) { hi = b.h; hiT = b.t; } if (b.l < lo) { lo = b.l; loT = b.t; } });
        var last = today[today.length - 1];
        var pdh = null, pdl = null;
        if (prev.length) {
            pdh = -Infinity; pdl = Infinity;
            prev.forEach(function (b) { if (b.h > pdh) pdh = b.h; if (b.l < pdl) pdl = b.l; });
        }
        var sweptHigh = null, sweptLow = null;
        if (pdh !== null) {
            today.forEach(function (b) {
                if (b.h > pdh && (!sweptHigh || b.h > sweptHigh.wick)) sweptHigh = { wick: b.h, t: b.t };
                if (b.l < pdl && (!sweptLow || b.l < sweptLow.wick)) sweptLow = { wick: b.l, t: b.t };
            });
        }
        return {
            key: lastKey, open: o, high: hi, low: lo, highT: hiT, lowT: loT,
            price: last.c, lastT: last.t, bars: today.length,
            pdh: pdh, pdl: pdl, sweptHigh: sweptHigh, sweptLow: sweptLow
        };
    }
    function placeInRange(price, lo, hi) {
        if (!(hi > lo)) return 'المدى لسه ما اتكوّنش';
        var f = (price - lo) / (hi - lo);
        var where = f >= 0.6667 ? 'التلت العلوي' : (f >= 0.3333 ? 'التلت الأوسط' : 'التلت الواطي');
        return where + ' من مدى اليوم (بعد <bdi dir="ltr">' + fmt(f * 100, 0) + '</bdi>% من قاع اليوم)';
    }
    function renderTodayPanel() {
        var box = $('todayPanel');
        if (!box) return;
        var st = todayStats();
        if (!st) {
            box.innerHTML = '<div class="tp-head">النهاردة</div><div class="tp-row">مفيش شموع كفاية لليوم الحالي لسه.</div>';
            return;
        }
        var html = '<div class="tp-head">النهاردة · <bdi dir="ltr">' + ltrTime(st.lastT).split(' ').slice(0, 2).join(' ') + '</bdi> <span class="tp-sub">(' + st.bars + ' شمعة ١٥ دقيقة)</span></div>';
        html += '<div class="tp-row"><span class="tp-k">الافتتاح</span> <bdi dir="ltr">' + fmt(st.open, 2) + '</bdi> · <span class="tp-k">أعلى</span> <bdi dir="ltr">' + fmt(st.high, 2) + '</bdi> (<bdi dir="ltr">' + ltrTime(st.highT) + '</bdi>) · <span class="tp-k">أوطى</span> <bdi dir="ltr">' + fmt(st.low, 2) + '</bdi> (<bdi dir="ltr">' + ltrTime(st.lowT) + '</bdi>)</div>';
        html += '<div class="tp-row"><span class="tp-k">السعر دلوقتي</span> <bdi dir="ltr">' + fmt(st.price, 2) + '</bdi> · <span class="tp-k">مدى اليوم</span> <bdi dir="ltr">' + fmt(st.high - st.low, 2) + '</bdi> نقطة</div>';
        html += '<div class="tp-row">السعر في ' + placeInRange(st.price, st.low, st.high) + '</div>';

        var sweptTxt;
        if (st.pdh === null) {
            sweptTxt = 'مفيش يوم سابق في الشموع المتاحة، فمش قادر أقول اتسحب ولا لأ.';
        } else if (st.sweptHigh && st.sweptLow) {
            sweptTxt = 'اتسحب الاتنين: قمة اليوم اللي فات <bdi dir="ltr">' + fmt(st.pdh, 2) + '</bdi> (وصل <bdi dir="ltr">' + fmt(st.sweptHigh.wick, 2) + '</bdi> · <bdi dir="ltr">' + ltrTime(st.sweptHigh.t) + '</bdi>) وقاع اليوم اللي فات <bdi dir="ltr">' + fmt(st.pdl, 2) + '</bdi> (وصل <bdi dir="ltr">' + fmt(st.sweptLow.wick, 2) + '</bdi> · <bdi dir="ltr">' + ltrTime(st.sweptLow.t) + '</bdi>)';
        } else if (st.sweptHigh) {
            sweptTxt = 'اتسحبت قمة اليوم اللي فات <bdi dir="ltr">' + fmt(st.pdh, 2) + '</bdi> ووصل <bdi dir="ltr">' + fmt(st.sweptHigh.wick, 2) + '</bdi> · <bdi dir="ltr">' + ltrTime(st.sweptHigh.t) + '</bdi>. قاع اليوم اللي فات <bdi dir="ltr">' + fmt(st.pdl, 2) + '</bdi> ما اتسحبش.';
        } else if (st.sweptLow) {
            sweptTxt = 'اتسحب قاع اليوم اللي فات <bdi dir="ltr">' + fmt(st.pdl, 2) + '</bdi> ووصل <bdi dir="ltr">' + fmt(st.sweptLow.wick, 2) + '</bdi> · <bdi dir="ltr">' + ltrTime(st.sweptLow.t) + '</bdi>. قمة اليوم اللي فات <bdi dir="ltr">' + fmt(st.pdh, 2) + '</bdi> ما اتسحبتش.';
        } else {
            sweptTxt = 'مفيش سحب: السعر لسه ما عدّاش قمة اليوم اللي فات <bdi dir="ltr">' + fmt(st.pdh, 2) + '</bdi> ولا قاعه <bdi dir="ltr">' + fmt(st.pdl, 2) + '</bdi>.';
        }
        html += '<div class="tp-row"><span class="tp-k">مستويات اليوم اللي فات</span> ' + sweptTxt + '</div>';

        var cache = radarReadCache();
        var tfs = [
            { name: '15 دقيقة', bars: cache.bars15 },
            { name: '4 ساعات', bars: cache.bars4 },
            { name: 'اليومي', bars: cache.bars1d }
        ];
        html += '<div class="tp-verdicts">';
        tfs.forEach(function (t) {
            var f = condFacts(t.bars);
            if (!f) { html += '<div class="tp-v"><b>' + t.name + '</b>: مفيش شموع كفاية.</div>'; return; }
            var miss = [];
            if (!f.sweep) miss.push('سحب');
            if (!f.breakOut) miss.push('إغلاق بره المدى');
            if (!f.near) miss.push('فجوة مفتوحة');
            var line = '<div class="tp-v"><b>' + t.name + '</b>: <bdi dir="ltr">' + f.met + '/3</bdi> متحققة';
            line += miss.length ? ' — ناقص: ' + miss.join(' و') : ' — التلاتة متحققين';
            if (f.sweep && dayKey(f.sweep.t) === st.key) {
                line += ' · السحب النهاردة عند <bdi dir="ltr">' + fmt(f.sweep.wick, 2) + '</bdi> (<bdi dir="ltr">' + ltrTime(f.sweep.t) + '</bdi>)، والسعر دلوقتي <bdi dir="ltr">' + fmt(f.price, 2) + '</bdi> أي بعيد <bdi dir="ltr">' + fmt(Math.abs(f.price - f.sweep.wick), 2) + '</bdi> نقطة';
            } else if (f.sweep) {
                line += ' · آخر سحب ' + dayWord(f.sweep.t) + ' عند <bdi dir="ltr">' + fmt(f.sweep.wick, 2) + '</bdi>';
            }
            line += '</div>';
            html += line;
        });
        html += '</div>';
        html += '<div class="tp-note">كل ده محسوب من شموع نفس اليوم: السعر والوقت والمسافة. مفيش تفسير لسبب الحركة، ومفيش دخول ولا وقف ولا هدف.</div>';
        box.innerHTML = html;
    }

    function renderConditionsPanel() {
        var box = $('condPanel');
        if (!box) return;
        var bars = tfBars();
        var tfName = crtTf === '1d' ? 'اليومي' : (crtTf === '15' ? '١٥ دقيقة' : '٤ ساعات');
        if (!bars) {
            box.innerHTML = '<div class="cond-head">شروط الفريم · ' + tfName + '</div><div class="cond-row">مفيش شموع على الفريم ده لسه.</div>';
            return;
        }
        var n = bars.length;
        var prev = bars[n - 2], last = bars[n - 1];
        var crh = prev.h, crl = prev.l;
        var price = last.c;
        var rows = [];

        var sweep = null;
        for (var i = Math.max(0, n - 24); i < n; i++) {
            var b = bars[i];
            if (b.h > crh && b.c < crh) { sweep = { kind: 'above', level: crh, wick: b.h, close: b.c, t: b.t }; }
            else if (b.l < crl && b.c > crl) { sweep = { kind: 'below', level: crl, wick: b.l, close: b.c, t: b.t }; }
        }
        var breakOut = null;
        for (var j = n - 1; j >= Math.max(0, n - 24); j--) {
            if (bars[j].c > crh) { breakOut = { dir: 'above', price: bars[j].c, t: bars[j].t }; break; }
            if (bars[j].c < crl) { breakOut = { dir: 'below', price: bars[j].c, t: bars[j].t }; break; }
        }
        var gaps = fvgList(bars);
        var near = null;
        gaps.forEach(function (g) {
            var d = price < g.lo ? (g.lo - price) : (price > g.hi ? (price - g.hi) : 0);
            if (!near || d < near.d) near = { g: g, d: d };
        });

        function ok(v) { return v ? '<span class="cond-yes">متحقق</span>' : '<span class="cond-no">مش متحقق</span>'; }

        rows.push({ k: 'سحب سيولة', v: ok(!!sweep), d: sweep
            ? (sweep.kind === 'above'
                ? 'ذيل وصل <bdi dir="ltr">' + fmt(sweep.wick, 2) + '</bdi> فوق CRH <bdi dir="ltr">' + fmt(sweep.level, 2) + '</bdi> وقفل <bdi dir="ltr">' + fmt(sweep.close, 2) + '</bdi> · <bdi dir="ltr">' + ltrTime(sweep.t) + '</bdi> · ' + dayWord(sweep.t)
                : 'ذيل وصل <bdi dir="ltr">' + fmt(sweep.wick, 2) + '</bdi> تحت CRL <bdi dir="ltr">' + fmt(sweep.level, 2) + '</bdi> وقفل <bdi dir="ltr">' + fmt(sweep.close, 2) + '</bdi> · <bdi dir="ltr">' + ltrTime(sweep.t) + '</bdi> · ' + dayWord(sweep.t))
            : 'مفيش شمعة سحبت فوق CRH أو تحت CRL وقفلت جوه في آخر ٢٤ شمعة.' });
        rows.push({ k: 'إغلاق بره المدى', v: ok(!!breakOut), d: breakOut
            ? 'آخر إغلاق ' + (breakOut.dir === 'above' ? 'فوق CRH' : 'تحت CRL') + ' عند <bdi dir="ltr">' + fmt(breakOut.price, 2) + '</bdi> · <bdi dir="ltr">' + ltrTime(breakOut.t) + '</bdi> · ' + dayWord(breakOut.t)
            : 'مفيش إغلاق فوق CRH ولا تحت CRL في آخر ٢٤ شمعة.' });
        rows.push({ k: 'فجوة سعرية مفتوحة', v: ok(!!near), d: near
            ? '<bdi dir="ltr">' + fmt(near.g.lo, 2) + ' – ' + fmt(near.g.hi, 2) + '</bdi> · ' + (near.d === 0 ? 'السعر جوه الفجوة دلوقتي' : 'السعر بعيد عنها <bdi dir="ltr">' + fmt(near.d, 2) + '</bdi> نقطة') + ' · اتعملت <bdi dir="ltr">' + ltrTime(near.g.t) + '</bdi> · ' + dayWord(near.g.t)
            : 'مفيش فجوة لسه ما اتغطتش في آخر ٨٠ شمعة.' });

        var distCRH = price - crh, distCRL = price - crl;
        var inside = price <= crh && price >= crl;
        rows.push({ k: 'السعر دلوقتي', v: '<bdi dir="ltr">' + fmt(price, 2) + '</bdi>', d: 'آخر شمعة <bdi dir="ltr">' + ltrTime(last.t) + '</bdi> · ' + dayWord(last.t) });

        var pos = inside
            ? 'السعر لسه جوه المدى بين CRL <bdi dir="ltr">' + fmt(crl, 2) + '</bdi> و CRH <bdi dir="ltr">' + fmt(crh, 2) + '</bdi>'
            : (price > crh
                ? 'السعر فوق CRH <bdi dir="ltr">' + fmt(crh, 2) + '</bdi> بفرق <bdi dir="ltr">' + fmt(distCRH, 2) + '</bdi> نقطة'
                : 'السعر تحت CRL <bdi dir="ltr">' + fmt(crl, 2) + '</bdi> بفرق <bdi dir="ltr">' + fmt(Math.abs(distCRL), 2) + '</bdi> نقطة');

        var metCount = (sweep ? 1 : 0) + (breakOut ? 1 : 0) + (near ? 1 : 0);
        var html = '<div class="cond-head">شروط الفريم · ' + tfName + ' — <bdi dir="ltr">' + metCount + '/3</bdi> متحققة</div>';
        html += '<div class="cond-row cond-pos">' + pos + '</div>';
        rows.forEach(function (r) {
            html += '<div class="cond-row"><div class="cond-k">' + r.k + '</div><div class="cond-v">' + r.v + '</div><div class="cond-d">' + r.d + '</div></div>';
        });
        html += '<div class="cond-note">الأرقام دي من الشموع نفسها: السعر والوقت والمسافة. مفيش هنا دخول ولا وقف ولا هدف ولا نصيحة.</div>';
        box.innerHTML = html;
    }

    function scenarioLevels() {
        var cache = radarReadCache();
        if (!cache) return null;
        var src = crtTf === '1d' ? cache.bars1d : (crtTf === '15' ? cache.bars15 : cache.bars4);
        if (!src || src.length < 3) return null;
        var prev = src[src.length - 2], last = src[src.length - 1];
        var price = last.c;
        var ups = [{ v: prev.h, name: 'قمة الشمعة اللي فاتت' }];
        var dns = [{ v: prev.l, name: 'قاع الشمعة اللي فاتت' }];
        var st = todayStats();
        if (st && st.pdh !== null) {
            ups.push({ v: st.pdh, name: 'قمة اليوم اللي فات' });
            dns.push({ v: st.pdl, name: 'قاع اليوم اللي فات' });
        }
        var up = ups.filter(function (x) { return x.v > price; }).sort(function (a, b) { return a.v - b.v; })[0] || null;
        var down = dns.filter(function (x) { return x.v < price; }).sort(function (a, b) { return b.v - a.v; })[0] || null;
        return { price: price, up: up, down: down };
    }

    function renderScenario() {
        var box = $('scenarioPanel');
        if (!box) return;
        var s = scenarioLevels();
        var tfName = crtTf === '1d' ? 'اليومي' : (crtTf === '15' ? '١٥ دقيقة' : '٤ ساعات');
        if (!s) {
            box.innerHTML = '<div class="sc-head">السيناريو · ' + tfName + '</div><div class="sc-row">مفيش شموع كافية على الفريم ده لسه.</div>';
            return;
        }
        var html = '<div class="sc-head">السيناريو · ' + tfName + '</div>';
        html += '<div class="sc-block"><b>لو لفوق</b><p>' + (s.up
            ? 'محتاج إغلاق شمعة فوق <bdi dir="ltr">' + fmt(s.up.v, 2) + '</bdi> (' + s.up.name + ')، وبعدها يفضل يتداول فوقه. لو قفل تاني تحته، الشرط ده مش قايم.'
            : 'مفيش مستوى مرسوم فوق السعر على الفريم ده، فمفيش شرط مكتوب للجانب ده دلوقتي.') + '</p></div>';
        html += '<div class="sc-block"><b>لو لتحت</b><p>' + (s.down
            ? 'محتاج إغلاق شمعة تحت <bdi dir="ltr">' + fmt(s.down.v, 2) + '</bdi> (' + s.down.name + ')، وبعدها يفضل يتداول تحته. لو قفل تاني فوقه، الشرط ده مش قايم.'
            : 'مفيش مستوى مرسوم تحت السعر على الفريم ده، فمفيش شرط مكتوب للجانب ده دلوقتي.') + '</p></div>';
        html += '<div class="sc-note">الشروط دي مبنية على المستويات المرسومة على الشارت. مفيش ترجيح لجانب على التاني، ومفيش احتمال ولا دخول ولا وقف ولا هدف.</div>';
        box.innerHTML = html;
    }

    function renderRead() {
        renderBias();
        renderConditions();
        drawLevelChart();
        renderTodayPanel();
        renderSpot();
        renderConditionsPanel();
        renderScenario();
        renderTrades();
        if (briefData) renderBrief(briefData);
    }

    /* ---------- trades dashboard ---------- */
    var trDir = 'buy';

    function tradesList() {
        if (!Array.isArray(store.trades)) store.trades = [];
        return store.trades;
    }
    function equityNow() {
        var base = initialNum();
        store.rows.forEach(function (r) { if (r.kind === 'trade') base += (Number(r.result) || 0); });
        return base;
    }
    /* ---------- live spot (gold-api) ---------- */
    var SPOT_SRC = 'https://api.gold-api.com/price/XAU';
    var SPOT_MS = 5000;
    var SPOT_KEY = 'teylr.spot.v1';
    var spotState = { price: null, at: null, err: null, busy: false };
    function spotRead() {
        try { return JSON.parse(localStorage.getItem(SPOT_KEY) || 'null'); } catch (e) { return null; }
    }
    function spotWrite(o) { try { localStorage.setItem(SPOT_KEY, JSON.stringify(o)); } catch (e) {} }
    function spotFresh() {
        if (spotState.price) return spotState.price;
        var c = spotRead();
        if (c && c.price && c.at && (Date.now() - c.at) < 10 * 60 * 1000) return c.price;
        return null;
    }
    function pollSpot() {
        if (spotState.busy) return;
        spotState.busy = true;
        fetch(SPOT_SRC + '?_=' + Date.now(), { cache: 'no-store' })
            .then(function (r) {
                if (!r.ok) throw new Error('HTTP ' + r.status);
                return r.json();
            }).then(function (d) {
                var p = Number(d && d.price);
                if (!isFinite(p) || p <= 0) throw new Error('السعر مش مفهوم');
                spotState.price = p;
                spotState.at = d.updatedAt ? Date.parse(d.updatedAt) : Date.now();
                if (!isFinite(spotState.at)) spotState.at = Date.now();
                spotState.err = null;
                spotState.busy = false;
                spotWrite({ price: spotState.price, at: spotState.at });
                renderSpot();
                renderTrades();
            }).catch(function (e) {
                spotState.busy = false;
                spotState.err = (e && e.message) ? e.message : 'خطأ';
                renderSpot();
            });
    }
    function renderSpot() {
        var box = $('spotPanel');
        if (!box) return;
        var c = radarReadCache();
        var bars = c ? (crtTf === '1d' ? c.bars1d : (crtTf === '15' ? c.bars15 : c.bars4)) : null;
        var last = (bars && bars.length) ? bars[bars.length - 1] : null;
        var spot = spotState.price;
        var spotAt = spotState.at;
        if (!spot) { var s = spotRead(); if (s && s.price) { spot = s.price; spotAt = s.at; } }
        var basis = (spot && last) ? (last.c - spot) : null;
        var html = '';
        html += '<div class="spot-row is-spot">' +
            '<span class="spot-k">سبوت XAU</span>' +
            '<b class="spot-v" id="spotPrice" dir="ltr">' + (spot ? fmt(spot, 2) : '—') + '</b>' +
            '<span class="spot-t">' + (spot ? 'آخر تحديث ' + ltrTime(Math.round((spotAt || 0) / 1000)) : (spotState.err ? 'الفيد مش راضي يرد' : 'بيجيب…')) + '</span>' +
            '</div>';
        html += '<div class="spot-row">' +
            '<span class="spot-k">عقود GC=F</span>' +
            '<b class="spot-v" id="chartPrice" dir="ltr">' + (last ? fmt(last.c, 2) : '—') + '</b>' +
            '<span class="spot-t">' + (last ? 'آخر شمعة ' + ltrTime(last.t) : 'مفيش شموع') + '</span>' +
            '</div>';
        html += '<div class="spot-basis">' +
            (basis === null ? 'الفرق بينهم: —' : 'الفرق (عقود − سبوت) <bdi dir="ltr">' + ptsTxt(basis) + '</bdi> نقطة') +
            ' <span class="spot-note">الفرق طبيعي في الذهب (كونتانجو) ومش خطأ.</span></div>';
        box.innerHTML = html;
    }

    function livePrice() {
        var s = spotFresh();
        if (s) return s;
        var st = todayStats();
        return st ? st.price : null;
    }
    function tradeCalc(t, price) {
        var dir = t.dir === 'sell' ? -1 : 1;
        var pts = (price - t.entry) * dir;
        var riskPts = Math.abs(t.entry - t.stop);
        return {
            pts: pts,
            money: pts * CONTRACT_OZ * t.lots,
            toStop: Math.abs(price - t.stop),
            toTarget: Math.abs(t.target - price),
            riskPts: riskPts,
            riskMoney: riskPts * CONTRACT_OZ * t.lots,
            r: riskPts > 0 ? pts / riskPts : null
        };
    }
    function zeroish(v) { return Math.abs(v) < 0.005 ? 0 : v; }

    /* ---------- pre-trade conformity check ---------- */
    function atrOf(bars, period) {
        period = period || 14;
        if (!bars || bars.length < period + 2) return null;
        var sum = 0, cnt = 0;
        for (var i = bars.length - period; i < bars.length; i++) {
            var p = bars[i - 1], b = bars[i];
            var tr = Math.max(b.h - b.l, Math.abs(b.h - p.c), Math.abs(b.l - p.c));
            sum += tr; cnt++;
        }
        return cnt ? sum / cnt : null;
    }

    function preTradeCheck(dir) {
        var c = radarReadCache();
        if (!c || !c.bars15 || c.bars15.length < 45) return null;
        var bars = c.bars15, n = bars.length;
        var prev = bars[n - 2], crh = prev.h, crl = prev.l;
        var price = livePrice();
        if (price === null) price = bars[n - 1].c;
        var isBuy = dir !== 'sell';
        var rows = [];

        /* 1 سحب سيولة */
        var sweep = null;
        for (var i = Math.max(0, n - 24); i < n; i++) {
            var b = bars[i];
            if (isBuy && b.l < crl && b.c > crl) sweep = { kind: 'below', level: crl, wick: b.l, close: b.c, t: b.t };
            if (!isBuy && b.h > crh && b.c < crh) sweep = { kind: 'above', level: crh, wick: b.h, close: b.c, t: b.t };
        }
        rows.push({
            key: 'sweep', name: 'سحب سيولة', ok: !!sweep,
            val: sweep
                ? 'وصل ' + fmt(sweep.wick, 2) + ' ورجع ' + (isBuy ? 'فوق' : 'تحت') + ' ' + fmt(sweep.level, 2)
                : 'مفيش سحب ' + (isBuy ? 'تحت ' + fmt(crl, 2) : 'فوق ' + fmt(crh, 2)) + ' في آخر ٢٤ شمعة'
        });

        /* 2 إغلاق جوه النطاق */
        var insideClose = !!(sweep && sweep.close > crl && sweep.close < crh);
        rows.push({
            key: 'inside', name: 'إغلاق جوه النطاق', ok: insideClose,
            val: sweep ? 'قفلت عند ' + fmt(sweep.close, 2) + ' (النطاق ' + fmt(crl, 2) + ' – ' + fmt(crh, 2) + ')' : 'مفيش شمعة سحب أعرف أقيس إغلاقها'
        });

        /* 3 فجوة مفتوحة في اتجاه الصفقة */
        var gaps = fvgList(bars);
        var want = isBuy ? 'up' : 'down';
        var mine = gaps.filter(function (g) { return g.dir === want; });
        var best = null;
        mine.forEach(function (g) {
            var d = (isBuy && g.hi <= price) ? (price - g.hi) : ((!isBuy && g.lo >= price) ? (g.lo - price) : 9999);
            if (!best || d < best.d) best = { g: g, d: d };
        });
        rows.push({
            key: 'fvg', name: 'فجوة سعرية مفتوحة', ok: !!best,
            val: best ? fmt(best.g.lo, 2) + ' – ' + fmt(best.g.hi, 2) + ' · ' + fmt(best.d, 2) + ' نقطة من السعر' : 'مفيش فجوة ' + (isBuy ? 'صاعدة' : 'هابطة') + ' مفتوحة'
        });

        /* 4 إزاحة: جسم >= 1.0 × ATR(14) في اتجاه الصفقة */
        var atr = atrOf(bars, 14);
        var disp = null;
        if (atr) {
            for (var k = Math.max(0, n - 8); k < n; k++) {
                var bb = bars[k];
                var body = Math.abs(bb.c - bb.o);
                var rightWay = isBuy ? bb.c > bb.o : bb.c < bb.o;
                if (rightWay && body >= atr) { if (!disp || body > disp.body) disp = { body: body, t: bb.t }; }
            }
        }
        rows.push({
            key: 'disp', name: 'إزاحة', ok: !!disp,
            val: atr ? (disp ? fmt(disp.body / atr, 1) + '× ATR · ' + radarTime(disp.t) : 'أكبر جسم ' + (isBuy ? 'صاعد' : 'هابط') + ' في آخر ٨ شموع أقل من 1.0× ATR (' + fmt(atr, 2) + ')') : 'مفيش شموع كفاية لحساب ATR'
        });

        /* 5 توافق ترند ٤ ساعات (EMA20 على آخر شمعة مقفولة) */
        var b4 = c.bars4 || [];
        var trendOk = false, trendVal = 'مفيش شموع ٤ ساعات كفاية';
        if (b4.length > 21) {
            var closes4 = b4.map(function (x) { return x.c; });
            var e20 = emaSeries(closes4, 20);
            var lastClosed = b4[b4.length - 2], emaLast = e20[e20.length - 2];
            if (emaLast != null) {
                trendOk = isBuy ? (lastClosed.c > emaLast) : (lastClosed.c < emaLast);
                trendVal = 'إغلاق ٤ س ' + fmt(lastClosed.c, 2) + (isBuy ? ' فوق ' : ' تحت ') + 'EMA20 ' + fmt(emaLast, 2);
            }
        }
        rows.push({ key: 'trend', name: 'توافق ترند ٤ ساعات', ok: trendOk, val: trendVal });

        /* 6 السعر لسه ما دخلش الفجوة */
        var gapUntouched = !!(best && best.d > 0 && price < best.g.hi && (isBuy ? price <= best.g.hi : true));
        if (best) gapUntouched = !(price >= best.g.lo && price <= best.g.hi);
        rows.push({
            key: 'gapfree', name: 'السعر لسه ما دخلش الفجوة', ok: gapUntouched,
            val: best ? (gapUntouched ? 'السعر بره الفجوة (' + fmt(price, 2) + ')' : 'السعر جوه الفجوة (' + fmt(price, 2) + ')') : 'مفيش فجوة أصلًا'
        });

        var passCount = rows.filter(function (r) { return r.ok; }).length;
        var fails = rows.filter(function (r) { return !r.ok; }).map(function (r) { return r.name; });
        return { rows: rows, pass: passCount, total: rows.length, fails: fails, atr: atr, gap: best ? best.g : null, price: price, crh: crh, crl: crl };
    }
    function ptsTxt(v) { v = zeroish(v); return (v >= 0 ? '+' : '−') + fmt(Math.abs(v), 2); }
    function moneySigned(v) { v = zeroish(v); return (v >= 0 ? '+$' : '−$') + fmt(Math.abs(v), 2); }

    function formNums() {
        var g = function (id) { var el = $(id); return el ? num(el.value) : NaN; };
        return { entry: g('trEntry'), stop: g('trStop'), target: g('trTarget'), lots: g('trLots') };
    }
    function openRiskMoney() {
        var s = 0;
        tradesList().forEach(function (t) {
            if (!t.closedAt) s += Math.abs(t.entry - t.stop) * CONTRACT_OZ * t.lots;
        });
        return s;
    }
    function renderCheck() {
        var box = $('checkPanel');
        if (!box) return;
        var f = formNums();
        if (!(f.entry > 0 && f.stop > 0 && f.target > 0 && f.lots > 0)) {
            box.innerHTML = '<p class="chk-hint">اكتب الدخول والوقف والهدف واللوت، وبعدين دوس «افحص». الفحص بيقارن الصفقة بقواعدك على شموع ١٥ دقيقة و٤ ساعات.</p>';
            return;
        }
        var chk = preTradeCheck(trDir);
        if (!chk) { box.innerHTML = '<p class="chk-hint">مفيش شموع كافية للفحص لسه — سيب الرادار يجيب الشموع الأول.</p>'; return; }
        var eq = equityNow();
        var stopPts = Math.abs(f.entry - f.stop);
        var tgtPts = Math.abs(f.target - f.entry);
        var riskMoney = stopPts * CONTRACT_OZ * f.lots;
        var riskPct = eq > 0 ? (riskMoney / eq * 100) : 0;
        var totalPct = eq > 0 ? ((openRiskMoney() + riskMoney) / eq * 100) : 0;
        var acc = account();
        var roomPts = f.lots > 0 ? (acc.room / (CONTRACT_OZ * f.lots)) : null;
        var rr = stopPts > 0 ? (tgtPts / stopPts) : 0;
        var okCount = chk.pass;

        var html = '<div class="chk-head"><b>مطابقة ' + okCount + ' من ' + chk.total + '</b>' +
            '<span class="chk-sub">قواعد الدخول على شموع ١٥ دقيقة و٤ ساعات</span></div>';
        html += '<ul class="chk-rows">';
        chk.rows.forEach(function (r) {
            html += '<li class="chk-row ' + (r.ok ? 'is-ok' : 'is-no') + '">' +
                '<span class="chk-dot"></span>' +
                '<span class="chk-name">' + r.name + '</span>' +
                '<span class="chk-val">' + r.val + ' <b>' + (r.ok ? '✓' : '✗') + '</b></span>' +
                '</li>';
        });
        html += '</ul>';
        html += '<div class="chk-risk">';
        html += '<div class="chk-line"><span>المخاطرة</span><b dir="ltr">$' + fmt(riskMoney, 2) + '</b><span dir="ltr">' + fmt(riskPct, 2) + '%</span> من الحساب</div>';
        html += '<div class="chk-flags">' +
            '<span class="chk-flag ' + (riskPct <= 1 ? 'is-ok' : 'is-no') + '">' + (riskPct <= 1 ? '✓' : '✗') + ' الريسك في حدود ١٪</span>' +
            '<span class="chk-flag ' + (totalPct <= 3 ? 'is-ok' : 'is-no') + '">' + (totalPct <= 3 ? '✓' : '✗') + ' إجمالي المفتوح بعد الصفقة ' + fmt(totalPct, 2) + '% (الحد ٣٪)</span>' +
            '</div>';
        html += '<div class="chk-line"><span>خط الـ٦٪</span> فاضل <b dir="ltr">$' + fmt(acc.room, 2) + '</b>' +
            (roomPts === null ? '' : ' · <bdi dir="ltr">' + fmt(roomPts, 0) + '</bdi> نقطة بلوت <bdi dir="ltr">' + fmt(f.lots, 2) + '</bdi>') + '</div>';
        html += '<div class="chk-line"><span>الوقف والهدف</span> وقف <bdi dir="ltr">' + fmt(stopPts, 2) + '</bdi> نقطة · هدف <bdi dir="ltr">' + fmt(tgtPts, 2) + '</bdi> نقطة · <bdi dir="ltr">R 1 : ' + fmt(rr, 2) + '</bdi></div>';
        html += '</div>';
        html += '<p class="chk-note">الفحص بيقول الصفقة مطابقة لقواعدك ولا لأ، وبيسجّل اللي مش مطابق. مش توقع، ومش احتمال نجاح.</p>';
        box.innerHTML = html;
    }

    function renderDiscipline() {
        var box = $('trDiscipline');
        if (!box) return;
        var list = tradesList().filter(function (t) { return t.check; });
        if (!list.length) {
            box.innerHTML = '<p class="tr-empty">لسه مفيش صفقات مسجّلة بفحص. أول صفقة تحفظها بعد الفحص هتظهر هنا.</p>';
            return;
        }
        var good = list.filter(function (t) { return t.check.pass; });
        var bad = list.filter(function (t) { return !t.check.pass; });
        var netOf = function (arr) {
            var s = 0;
            arr.forEach(function (t) {
                if (t.closedAt) s += (t.exit - t.entry) * (t.dir === 'sell' ? -1 : 1);
            });
            return s;
        };
        var openOf = function (arr) { return arr.filter(function (t) { return !t.closedAt; }).length; };
        box.innerHTML =
            '<div class="disc-row"><span class="disc-k">مطابقة</span><b dir="ltr">' + good.length + '</b>' +
                '<span class="disc-sub">مفتوح <bdi dir="ltr">' + openOf(good) + '</bdi> · صافي نقط المقفول <bdi dir="ltr">' + ptsTxt(netOf(good)) + '</bdi></span></div>' +
            '<div class="disc-row is-bad"><span class="disc-k">مخالفة</span><b dir="ltr">' + bad.length + '</b>' +
                '<span class="disc-sub">مفتوح <bdi dir="ltr">' + openOf(bad) + '</bdi> · صافي نقط المقفول <bdi dir="ltr">' + ptsTxt(netOf(bad)) + '</bdi></span></div>' +
            '<p class="disc-note">ده سجل التزامك بقواعدك انت. مش توقع ولا نسبة نجاح، ومش بيقول حاجة عن الصفقة الجاية.</p>';
    }

    function renderTrades() {
        var openBox = $('trOpen'), closedBox = $('trClosed'), strip = $('trStrip');
        if (!openBox || !closedBox || !strip) return;
        var list = tradesList();
        var open = list.filter(function (t) { return !t.closedAt; });
        var closed = list.filter(function (t) { return t.closedAt; });
        var price = livePrice();

        var openRisk = 0, openPts = 0, openMoney = 0;
        open.forEach(function (t) {
            var c = tradeCalc(t, price === null ? t.entry : price);
            openRisk += c.riskMoney;
            openPts += c.pts;
            openMoney += c.money;
        });
        var eq = equityNow();
        var riskPct = eq > 0 ? (openRisk / eq * 100) : 0;
        var closedPts = 0, wins = 0, losses = 0;
        closed.forEach(function (t) {
            var pts = (t.exit - t.entry) * (t.dir === 'sell' ? -1 : 1);
            closedPts += pts;
            if (pts > 0) wins++;
            else if (pts < 0) losses++;
        });

        strip.innerHTML =
            '<div class="tr-stat"><b>' + open.length + '</b><span>صفقة مفتوحة</span></div>' +
            '<div class="tr-stat"><b>' + fmt(riskPct, 1) + '%</b><span>مخاطرة مفتوحة من الحساب</span></div>' +
            '<div class="tr-stat"><b><bdi dir="ltr">' + ptsTxt(closedPts) + '</bdi></b><span>صافي نقط المقفول</span></div>' +
            '<div class="tr-stat"><b><bdi dir="ltr">' + wins + ' / ' + losses + '</bdi></b><span>كسبان / خسران (مقفول)</span></div>';

        if (!open.length) {
            openBox.innerHTML = '<p class="tr-empty">مفيش صفقات مفتوحة. سجّل صفقة من الفورم فوق.</p>';
        } else {
            var html = '';
            open.forEach(function (t) {
                var c = tradeCalc(t, price === null ? t.entry : price);
                html += '<div class="tr-row ' + (t.dir === 'sell' ? 'is-sell' : 'is-buy') + '">' +
                    '<div class="tr-head"><b>' + (t.sym || 'XAUUSD') + ' · ' + (t.dir === 'sell' ? 'بيع' : 'شراء') + '</b>' +
                    '<span class="tr-pnl ' + (c.money >= 0 ? 'is-up' : 'is-down') + '"><bdi dir="ltr">' + ptsTxt(c.pts) + '</bdi> نقطة · <bdi dir="ltr">' + moneySigned(c.money) + '</bdi></span></div>' +
                    '<div class="tr-meta">دخول <bdi dir="ltr">' + fmt(t.entry, 2) + '</bdi> · وقف <bdi dir="ltr">' + fmt(t.stop, 2) + '</bdi> · هدف <bdi dir="ltr">' + fmt(t.target, 2) + '</bdi> · اللوت <bdi dir="ltr">' + fmt(t.lots, 2) + '</bdi></div>' +
                    '<div class="tr-meta">السعر دلوقتي <bdi dir="ltr">' + (price === null ? '—' : fmt(price, 2)) + '</bdi> · للوقف <bdi dir="ltr">' + fmt(c.toStop, 2) + '</bdi> نقطة · للهدف <bdi dir="ltr">' + fmt(c.toTarget, 2) + '</bdi> نقطة · R <bdi dir="ltr">' + (c.r === null ? '—' : fmt(zeroish(c.r), 2)) + '</bdi></div>' +
                    '<div class="tr-meta">مخاطرة الصفقة لو ضرب الوقف <bdi dir="ltr">$' + fmt(c.riskMoney, 2) + '</bdi></div>' +
                    '<div class="tr-actions"><button type="button" class="btn ghost small" data-close="' + t.id + '">اقفل عند السعر الحالي</button></div>' +
                    '</div>';
            });
            openBox.innerHTML = html;
        }

        if (!closed.length) {
            closedBox.innerHTML = '<p class="tr-empty">مفيش صفقات مقفولة لسه.</p>';
        } else {
            var ch = '';
            closed.slice().reverse().forEach(function (t) {
                var pts = (t.exit - t.entry) * (t.dir === 'sell' ? -1 : 1);
                var money = pts * CONTRACT_OZ * t.lots;
                ch += '<div class="tr-row ' + (t.dir === 'sell' ? 'is-sell' : 'is-buy') + '">' +
                    '<div class="tr-head"><b>' + (t.sym || 'XAUUSD') + ' · ' + (t.dir === 'sell' ? 'بيع' : 'شراء') + '</b>' +
                    '<span class="tr-pnl ' + (money >= 0 ? 'is-up' : 'is-down') + '"><bdi dir="ltr">' + ptsTxt(pts) + '</bdi> نقطة · <bdi dir="ltr">' + moneySigned(money) + '</bdi></span></div>' +
                    '<div class="tr-meta">دخول <bdi dir="ltr">' + fmt(t.entry, 2) + '</bdi> · خروج <bdi dir="ltr">' + fmt(t.exit, 2) + '</bdi> · اللوت <bdi dir="ltr">' + fmt(t.lots, 2) + '</bdi> · ' + (t.closedAt ? radarTime(Math.round(t.closedAt / 1000)) : '') + '</div>' +
                    '<div class="tr-actions"><button type="button" class="btn ghost small" data-del="' + t.id + '">امسح</button></div>' +
                    '</div>';
            });
            closedBox.innerHTML = ch;
        }
        renderDiscipline();
    }

    function addTrade() {
        var state = $('trAddState');
        var entry = num($('trEntry').value), stop = num($('trStop').value), target = num($('trTarget').value), lots = num($('trLots').value);
        if (!isFinite(entry) || !isFinite(stop) || !isFinite(target) || !isFinite(lots) || entry <= 0 || stop <= 0 || target <= 0 || lots <= 0) {
            if (state) state.textContent = 'اكتب الأربع أرقام كلهم.';
            return;
        }
        if (trDir === 'buy' && !(stop < entry && target > entry)) {
            if (state) state.textContent = 'في الشراء: الوقف تحت الدخول والهدف فوقه.';
            return;
        }
        if (trDir === 'sell' && !(stop > entry && target < entry)) {
            if (state) state.textContent = 'في البيع: الوقف فوق الدخول والهدف تحته.';
            return;
        }
        var chk = preTradeCheck(trDir);
        tradesList().push({
            id: uid(),
            sym: ($('trSym') && $('trSym').value) || 'XAUUSD',
            dir: trDir,
            entry: entry, stop: stop, target: target, lots: lots,
            openedAt: Date.now(),
            check: chk ? { pass: chk.fails.length === 0, fails: chk.fails, count: chk.pass, total: chk.total } : null
        });
        save();
        $('trEntry').value = ''; $('trStop').value = ''; $('trTarget').value = ''; $('trLots').value = '';
        if (state) {
            if (chk && chk.fails.length) state.textContent = 'اتسجلت — مخالفة: ' + chk.fails.join(' · ');
            else if (chk) state.textContent = 'اتسجلت — مطابقة لكل القواعد.';
            else state.textContent = 'اتسجلت.';
        }
        renderTrades();
        renderCheck();
        renderDiscipline();
    }

    function closeTrade(id) {
        var price = livePrice();
        if (price === null) return;
        tradesList().forEach(function (t) {
            if (t.id === id && !t.closedAt) {
                t.exit = price;
                t.closedAt = Date.now();
            }
        });
        save();
        renderTrades();
    }

    function deleteTrade(id) {
        store.trades = tradesList().filter(function (t) { return t.id !== id; });
        save();
        renderTrades();
    }

    /* ---------- trade form wiring ---------- */
    (function () {
        var b = $('trCheck');
        if (b) b.addEventListener('click', function () { renderCheck(); });
        ['trEntry', 'trStop', 'trTarget', 'trLots'].forEach(function (id) {
            var el = $(id);
            if (el) el.addEventListener('change', function () { renderCheck(); });
        });
    })();

    /* ---------- views ---------- */
    var VIEWS = { home: 'viewHome', trades: 'viewTrades', analysts: 'viewAnalysts' };

    function showView(v) {
        if (!VIEWS[v]) v = 'home';
        Object.keys(VIEWS).forEach(function (k) {
            var el = $(VIEWS[k]);
            if (el) el.hidden = (k !== v);
        });
        [].forEach.call(document.querySelectorAll('.nav-btn'), function (b) {
            b.classList.toggle('is-on', b.getAttribute('data-view') === v);
        });
        document.body.setAttribute('data-view', v);
        try { localStorage.setItem('teylr.view', v); } catch (e) {}
        if (v === 'trades') { renderTrades(); renderCheck(); }
        window.scrollTo(0, 0);
    }

    /* ---------- review text ---------- */
    function reviewText() {
        var acc = account();
        var c = calc();
        var lines = [];
        lines.push('مراجعة صفقة — تيّلر');
        lines.push('');

        if (c) {
            lines.push('الاتجاه: ' + (c.dir === 'buy' ? 'شراء' : 'بيع'));
            lines.push('الدخول: ' + fmt(c.entry, 2));
            lines.push('الوقف: ' + fmt(c.stop, 2) + '  (المسافة ' + fmt(Math.abs(c.stopDist), 2) + ')');
            lines.push('الهدف: ' + fmt(c.target, 2) + '  (المسافة ' + fmt(Math.abs(c.targetDist), 2) + ')');
            lines.push('اللوت: ' + fmt(c.lots, 2));
            lines.push('المخاطرة: ' + fmt(c.totalRisk) + ' دولار (' + fmt(c.totalRiskPctOfInitial, 2) + '% من رأس المال)');
            lines.push('العائد لو الهدف اتضرب: ' + fmt(c.rewardNet) + ' دولار بعد العمولة');
            lines.push('العائد للمخاطرة: 1 : ' + fmt(c.rr, 2) + ' (صافي 1 : ' + fmt(c.rrNet, 2) + ')');
            lines.push('المارجن: ' + fmt(c.margin) + ' دولار (' + fmt(c.marginPct, 0) + '% من الرصيد)');
            lines.push('لو ضرب الوقف: الرصيد ' + fmt(c.equityAfterLoss) + ' وفاضل للحد ' + fmt(c.roomAfterLoss) + ' دولار');
        } else {
            lines.push('الحاسبة لسه فاضية — مفيش دخول ووقف وهدف، فمفيش لوت ولا مخاطرة محسوبة.');
        }

        lines.push('');
        lines.push('الرصيد الحالي: ' + fmt(acc.equity) + ' · الحد المتحرك: ' + fmt(acc.mll) + ' · فاضل للحد: ' + fmt(acc.room) + ' دولار');
        lines.push('');

        var doneTitles = STEPS.filter(function (s, i) { return store.plan[i]; }).map(function (s) { return s.title; });
        var leftTitles = STEPS.filter(function (s, i) { return !store.plan[i]; }).map(function (s) { return s.title; });
        lines.push('الخطوات المتأكدة (' + doneTitles.length + ' من ' + STEPS.length + '): ' + (doneTitles.length ? doneTitles.join('، ') : 'مفيش'));
        lines.push('الخطوات الناقصة: ' + (leftTitles.length ? leftTitles.join('، ') : 'مفيش، كلها تمام'));

        return lines.join('\n');
    }

    function openReview() {
        $('reviewText').textContent = reviewText();
        $('reviewCopyState').textContent = '';
        $('reviewSheet').hidden = false;
    }

    function closeReview() {
        $('reviewSheet').hidden = true;
    }

    function copyReview() {
        var text = $('reviewText').textContent;
        var state = $('reviewCopyState');
        function fallback() {
            try {
                var ta = document.createElement('textarea');
                ta.value = text;
                ta.setAttribute('readonly', '');
                ta.style.position = 'fixed';
                ta.style.top = '-1000px';
                document.body.appendChild(ta);
                ta.select();
                var ok = document.execCommand('copy');
                document.body.removeChild(ta);
                state.textContent = ok ? 'تم النسخ' : 'اضغط مطوّل على النص وانسخه';
            } catch (e) {
                state.textContent = 'اضغط مطوّل على النص وانسخه';
            }
        }
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text).then(function () { state.textContent = 'تم النسخ'; }, fallback);
        } else {
            fallback();
        }
    }

    /* ---------- wiring ---------- */
    function wire() {
        $('initial').addEventListener('input', function (e) {
            store.initial = e.target.value;
            save();
            renderAccount();
            renderCalc();
        });

        ['entry', 'stop', 'target'].forEach(function (id) {
            $(id).addEventListener('input', function (e) {
                ui[id] = e.target.value;
                renderCalc();
            });
        });

        $('riskPct').addEventListener('input', function (e) {
            store.defaults.riskPct = e.target.value;
            save();
            renderCalc();
        });

        $('dirRow').addEventListener('click', function (e) {
            var b = e.target.closest('[data-dir]');
            if (!b) return;
            store.defaults.dir = b.getAttribute('data-dir');
            save();
            [].forEach.call($('dirRow').querySelectorAll('.chip'), function (chip) {
                chip.classList.toggle('is-on', chip === b);
            });
            renderCalc();
        });

        $('kindRow').addEventListener('click', function (e) {
            var b = e.target.closest('[data-kind]');
            if (!b) return;
            ui.kind = b.getAttribute('data-kind');
            [].forEach.call($('kindRow').querySelectorAll('.chip'), function (chip) {
                chip.classList.toggle('is-on', chip === b);
            });
            var isTrade = ui.kind === 'trade';
            $('tradeFields').hidden = !isTrade;
            $('withdrawFields').hidden = isTrade;
        });

        $('rowDirRow').addEventListener('click', function (e) {
            var b = e.target.closest('[data-rowdir]');
            if (!b) return;
            ui.rowDir = b.getAttribute('data-rowdir');
            [].forEach.call($('rowDirRow').querySelectorAll('.chip'), function (chip) {
                chip.classList.toggle('is-on', chip === b);
            });
        });

        $('addRow').addEventListener('click', function () {
            var note = $('logNote');
            note.innerHTML = '';
            var date = $('rowDate').value.trim();
            var entry = $('rowEntry').value.trim();
            var stop = $('rowStop').value.trim();
            var target = $('rowTarget').value.trim();

            if (ui.kind === 'withdraw') {
                var amount = num($('rowWithdraw').value);
                if (!isFinite(amount) || amount <= 0) {
                    note.appendChild(callout('ناقص', 'اكتب المبلغ المسحوب بالدولار.', 'warning'));
                    return;
                }
                store.rows.push({ id: uid(), date: date, kind: 'withdraw', dir: 'buy', entry: '', stop: '', target: '', result: -Math.abs(amount) });
                $('rowWithdraw').value = '';
            } else {
                var result = num($('rowResult').value);
                if (!(num(entry) > 0) || !(num(stop) > 0) || !(num(target) > 0)) {
                    note.appendChild(callout('ناقص', 'الصفقة محتاجة الدخول والوقف والهدف.', 'warning'));
                    return;
                }
                if (!isFinite(result)) {
                    note.appendChild(callout('ناقص', 'اكتب النتيجة بالدولار. ربح موجب وخسارة سالبة.', 'warning'));
                    return;
                }
                store.rows.push({ id: uid(), date: date, kind: 'trade', dir: ui.rowDir, entry: entry, stop: stop, target: target, result: result, note: ($('rowNote') ? $('rowNote').value.trim() : '') });
                if ($('rowNote')) $('rowNote').value = '';
                $('rowEntry').value = '';
                $('rowStop').value = '';
                $('rowTarget').value = '';
                $('rowResult').value = '';
            }
            if (store.rows.length > 60) store.rows = store.rows.slice(-60);
            save();
            renderAll();
        });

        $('clearLog').addEventListener('click', function () {
            if (ui.confirmClear) {
                store.rows = [];
                ui.confirmClear = false;
                $('clearLog').textContent = 'امسح السجل كله';
                save();
                renderAll();
            } else {
                ui.confirmClear = true;
                $('clearLog').textContent = 'متأكد؟ اضغط تاني';
            }
        });

        $('resetPlan').addEventListener('click', function () {
            store.plan = STEPS.map(function () { return false; });
            save();
            renderPlan();
        });

        /* theme */
        $('themeBtn').addEventListener('click', function () {
            store.theme = currentTheme() === 'dark' ? 'light' : 'dark';
            save();
            applyTheme();
            drawLevelChart();
        });
        if (window.matchMedia) {
            var mq = window.matchMedia('(prefers-color-scheme: dark)');
            var onScheme = function () {
                if (store.theme === 'auto') {
                    applyTheme();
                    drawLevelChart();
                }
            };
            if (mq.addEventListener) mq.addEventListener('change', onScheme);
            else if (mq.addListener) mq.addListener(onScheme);
        }

        /* today */
        $('todayBiasRow').addEventListener('click', function (e) {
            var b = e.target.closest('[data-bias]');
            if (!b) return;
            ensureToday();
            store.today.bias = b.getAttribute('data-bias');
            save();
            renderToday();
        });
        [1, 2, 3].forEach(function (i) {
            $('todayLevel' + i).addEventListener('input', function (e) {
                ensureToday();
                store.today.levels[i - 1] = e.target.value;
                save();
            });
        });
        $('todayNote').addEventListener('input', function (e) {
            ensureToday();
            store.today.note = e.target.value;
            save();
        });

        /* price alert */
        $('alertDirRow').addEventListener('click', function (e) {
            var b = e.target.closest('[data-alertdir]');
            if (!b) return;
            alertState().dir = b.getAttribute('data-alertdir');
            save();
            renderAlert();
        });
        $('alertSymRow').addEventListener('click', function (e) {
            var b = e.target.closest('[data-sym]');
            if (!b) return;
            alertState().symbol = b.getAttribute('data-sym');
            save();
            renderAlert();
        });
        $('alertSave').addEventListener('click', function () {
            var a = alertState();
            var level = num($('alertLevel').value);
            if (!(level > 0)) {
                $('alertStatus').innerHTML = '';
                $('alertStatus').appendChild(callout('ناقص', 'اكتب مستوى سعري الأول.', 'warning'));
                return;
            }
            a.level = String(level);
            a.active = true;
            a.hitAt = 0;
            save();
            renderAlert();
            var cache = radarReadCache();
            if (a.symbol === 'XAUUSD' && cache && cache.bars15) {
                checkAlert(cache.bars15);
            } else {
                checkAlert(null);
            }
        });
        $('alertClear').addEventListener('click', function () {
            var a = alertState();
            a.active = false;
            a.hitAt = 0;
            a.level = '';
            save();
            renderAlert();
        });

        /* live spot every 5s */
        pollSpot();
        setInterval(function () { if (!document.hidden) pollSpot(); }, SPOT_MS);

        /* auto refresh candles (backs off to 2 min if the proxy refuses) */
        (function scheduleRefresh() {
            setTimeout(function () {
                if (!document.hidden) loadRadar(true);
                scheduleRefresh();
            }, refreshMs);
        })();

        /* crt timeframe */
        var crtRow = $('crtTfRow');
        if (crtRow) {
            [].forEach.call(crtRow.querySelectorAll('.chip'), function (chip) {
                chip.classList.toggle('is-on', chip.getAttribute('data-crt') === crtTf);
            });
            crtRow.addEventListener('click', function (e) {
                var b = e.target.closest('[data-crt]');
                if (!b) return;
                crtTf = b.getAttribute('data-crt');
                try { localStorage.setItem('teylr.crtTf', crtTf); } catch (err) {}
                [].forEach.call(crtRow.querySelectorAll('.chip'), function (chip) {
                    chip.classList.toggle('is-on', chip === b);
                });
                var c = radarReadCache();
                if (crtTf === '1d' && !(c && c.bars1d && c.bars1d.length)) {
                    drawLevelChart();
                    radarFetch('1d', '6mo').then(function (bars1d) {
                        var cc = radarReadCache() || { fetchedAt: Date.now(), bars15: [], bars4: [] };
                        cc.bars1d = bars1d;
                        radarWriteCache(cc);
                        drawLevelChart();
                    }).catch(function () {
                        drawLevelChart();
                    });
                } else {
                    drawLevelChart();
                }
                renderConditionsPanel();
                renderScenario();
            });
        }

        /* install */
        var installEvent = null;
        window.addEventListener('beforeinstallprompt', function (event) {
            window.__teylrInstallable = true;
            event.preventDefault();
            installEvent = event;
            var bar = $('installHint');
            if (bar) bar.hidden = false;
        });
        var installBtn = $('installBtn');
        if (installBtn) {
            installBtn.addEventListener('click', function () {
                if (installEvent && installEvent.prompt) installEvent.prompt();
            });
        }
        window.addEventListener('appinstalled', function () {
            var bar = $('installHint');
            if (bar) bar.hidden = true;
        });

        var nav = $('appNav');
        if (nav) {
            nav.addEventListener('click', function (e) {
                var b = e.target.closest('[data-view]');
                if (!b) return;
                showView(b.getAttribute('data-view'));
            });
        }
        var trDirRow = $('trDirRow');
        if (trDirRow) {
            trDirRow.addEventListener('click', function (e) {
                var b = e.target.closest('[data-trdir]');
                if (!b) return;
                trDir = b.getAttribute('data-trdir');
                [].forEach.call(trDirRow.querySelectorAll('.chip'), function (c) {
                    c.classList.toggle('is-on', c === b);
                });
            });
        }
        if ($('trAdd')) $('trAdd').addEventListener('click', addTrade);
        if ($('trOpen')) {
            $('trOpen').addEventListener('click', function (e) {
                var b = e.target.closest('[data-close]');
                if (b) closeTrade(b.getAttribute('data-close'));
            });
        }
        if ($('trClosed')) {
            $('trClosed').addEventListener('click', function (e) {
                var b = e.target.closest('[data-del]');
                if (b) deleteTrade(b.getAttribute('data-del'));
            });
        }

        var zin = $('zoomIn'), zout = $('zoomOut');
        if (zin) zin.addEventListener('click', function () { zoomBy(0.75); });
        if (zout) zout.addEventListener('click', function () { zoomBy(1.33); });

        $('reviewBtn').addEventListener('click', openReview);
        $('reviewClose').addEventListener('click', closeReview);
        $('reviewCopy').addEventListener('click', copyReview);
        $('reviewSheet').addEventListener('click', function (e) {
            if (e.target === $('reviewSheet')) closeReview();
        });
    }

    /* ---------- boot ---------- */
    load();
    applyTheme();
    ensureToday();
    renderStatic();
    $('initial').value = store.initial;
    $('riskPct').value = store.defaults.riskPct;
    [].forEach.call($('dirRow').querySelectorAll('.chip'), function (chip) {
        chip.classList.toggle('is-on', chip.getAttribute('data-dir') === store.defaults.dir);
    });
    wire();
    renderAll();
    renderRadar();
    renderRead();
    loadBrief();
    renderToday();
    renderStats();
    renderAlert();
    loadRadar();
    renderTrades();
    var startView = 'home';
    try { startView = localStorage.getItem('teylr.view') || 'home'; } catch (e) {}
    showView(startView);

    if ('serviceWorker' in navigator) {
        window.addEventListener('load', function () {
            navigator.serviceWorker.register('./sw.js').catch(function () { /* offline copy unavailable */ });
        });
    }
})();
