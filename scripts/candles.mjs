// Teylr candle collector: pulls GC=F candles from Yahoo and writes them into the repo,
// so the app loads its chart from its own origin with no proxy and no key.
// It never invents a bar. If a timeframe fails, the previous bars for it are kept as-is
// and marked stale in the file, and the run fails visibly.
import { writeFileSync, existsSync, readFileSync, mkdirSync } from 'node:fs';

const UA = 'Mozilla/5.0 (compatible; TeylrBot/1.0; +https://github.com/hassanmohameddesign/teylr)';
const SYMBOL = 'GC%3DF';
const WANT = [
  { key: '15m|5d', interval: '15m', range: '5d' },
  { key: '30m|60d', interval: '30m', range: '60d' },
  { key: '60m|30d', interval: '60m', range: '30d' },
  { key: '1d|6mo', interval: '1d', range: '6mo' },
  { key: '1wk|3y', interval: '1wk', range: '3y' }
];

async function one(interval, range) {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${SYMBOL}?interval=${interval}&range=${range}&includePrePost=false`;
  const res = await fetch(url, { headers: { 'user-agent': UA, accept: 'application/json' } });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const txt = await res.text();
  if (!/"result"/.test(txt)) throw new Error('no result in payload');
  const j = JSON.parse(txt);
  const r = (j.chart && j.chart.result && j.chart.result[0]) || null;
  if (!r || !r.timestamp) throw new Error('no timestamps');
  const q = (r.indicators && r.indicators.quote && r.indicators.quote[0]) || {};
  const bars = [];
  for (let i = 0; i < r.timestamp.length; i++) {
    const o = q.open ? q.open[i] : null, h = q.high ? q.high[i] : null;
    const l = q.low ? q.low[i] : null, c = q.close ? q.close[i] : null;
    const v = q.volume ? q.volume[i] : null;
    if (o == null || h == null || l == null || c == null) continue;
    if (v === 0 && o === h && h === l && l === c) continue;
    bars.push([r.timestamp[i], +o.toFixed(2), +h.toFixed(2), +l.toFixed(2), +c.toFixed(2), v == null ? null : v]);
  }
  if (!bars.length) throw new Error('no bars after cleaning');
  return bars;
}

// 4h built from the 1h series the same way the app builds it
function agg4h(h1) {
  const out = [];
  for (const b of h1) {
    const slot = Math.floor(b[0] / 14400) * 14400;
    const last = out[out.length - 1];
    if (last && last[0] === slot) {
      last[2] = Math.max(last[2], b[2]);
      last[3] = Math.min(last[3], b[3]);
      last[4] = b[4];
      last[5] = (last[5] == null ? 0 : last[5]) + (b[5] == null ? 0 : b[5]);
    } else out.push([slot, b[1], b[2], b[3], b[4], b[5]]);
  }
  return out;
}

let prev = { series: {} };
if (existsSync('data/candles.json')) {
  try { prev = JSON.parse(readFileSync('data/candles.json', 'utf8')); } catch { /* rebuild */ }
}

const out = { generatedAt: new Date().toISOString(), symbol: 'GC=F', source: 'Yahoo Finance chart API (COMEX gold futures)', series: {} };
const failures = [];
let got = 0;

for (const w of WANT) {
  try {
    const bars = await one(w.interval, w.range);
    out.series[w.key] = { interval: w.interval, range: w.range, lastBar: bars[bars.length - 1][0], count: bars.length, stale: false, bars };
    got++;
    console.log(`ok ${w.key} ${bars.length} bars, last ${new Date(bars[bars.length - 1][0] * 1000).toISOString()}`);
  } catch (e) {
    failures.push(`${w.key}: ${e.message}`);
    const old = prev.series && prev.series[w.key];
    if (old && old.bars && old.bars.length) {
      out.series[w.key] = { ...old, stale: true };
      console.log(`FAIL ${w.key}: ${e.message} - kept ${old.bars.length} previous bars, marked stale`);
    } else {
      console.log(`FAIL ${w.key}: ${e.message} - no previous bars to keep`);
    }
  }
}

if (out.series['60m|30d'] && !out.series['60m|30d'].stale) {
  const b4 = agg4h(out.series['60m|30d'].bars);
  out.series['4h'] = { interval: '4h', range: '30d', derivedFrom: '60m|30d', lastBar: b4[b4.length - 1][0], count: b4.length, stale: false, bars: b4 };
  console.log(`ok 4h ${b4.length} bars derived from 1h`);
}

out.failures = failures;
mkdirSync('data', { recursive: true });
writeFileSync('data/candles.json', JSON.stringify(out) + '\n');
console.log(JSON.stringify({ generatedAt: out.generatedAt, ok: got, failed: failures.length, bytes: JSON.stringify(out).length }, null, 2));
if (!got) process.exitCode = 1;
