// Teylr collector: pulls gold items from sources that publish a feed for syndication.
// It never invents, rewrites or re-dates a post. If a source fails, it records the failure
// and leaves the published data alone.
import { writeFileSync, existsSync, readFileSync } from 'node:fs';

const SOURCES = [
  { id: 'inv-forex', name: 'Investing.com — Forex', url: 'https://www.investing.com/rss/news_11.rss', type: 'rss' },
  { id: 'inv-economy', name: 'Investing.com — Economy', url: 'https://www.investing.com/rss/news_25.rss', type: 'rss' },
  { id: 'inv-commodities', name: 'Investing.com — Commodities', url: 'https://www.investing.com/rss/news_95.rss', type: 'rss' }
];

const GOLD = /(gold|xau|xauusd|bullion|precious metal)/i;
const UA = 'TeylrBot/1.0 (+https://github.com/hassanmohameddesign/teylr; gold news collector)';

function parseRss(xml) {
  const items = [];
  const blocks = xml.split(/<item[\s>]/i).slice(1);
  for (const raw of blocks) {
    const block = '<item ' + raw;
    const get = (tag) => {
      const m = new RegExp('<' + tag + '[^>]*>([\\s\\S]*?)<\\/' + tag + '>', 'i').exec(block);
      if (!m) return '';
      return m[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    };
    const title = get('title');
    const link = get('link');
    const date = get('pubDate');
    const desc = get('description');
    if (!title || !link) continue;
    const t = Date.parse(date);
    items.push({ title, link, date: isFinite(t) ? new Date(t).toISOString() : null, summary: desc.slice(0, 400) });
  }
  return items;
}

async function fetchSource(src) {
  const res = await fetch(src.url, { headers: { 'user-agent': UA, accept: 'application/rss+xml, application/xml, text/xml' } });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const xml = await res.text();
  if (!/<item[\s>]/i.test(xml)) throw new Error('no items in feed');
  const all = parseRss(xml);
  const gold = all.filter((i) => GOLD.test(i.title) || GOLD.test(i.summary));
  return { all: all.length, gold: gold.slice(0, 20) };
}

const status = { ranAt: new Date().toISOString(), sources: [], published: 0 };
let feed = { at: null, sources: [], items: [] };
if (existsSync('newsfeed.json')) {
  try { feed = JSON.parse(readFileSync('newsfeed.json', 'utf8')); } catch { /* keep defaults */ }
}

const fresh = [];
for (const src of SOURCES) {
  try {
    const out = await fetchSource(src);
    status.sources.push({ id: src.id, name: src.name, ok: true, items: out.all, gold: out.gold.length });
    for (const it of out.gold) fresh.push({ ...it, source: src.name, sourceId: src.id });
  } catch (e) {
    status.sources.push({ id: src.id, name: src.name, ok: false, error: String(e && e.message || e) });
  }
}

if (fresh.length) {
  const seen = new Map();
  for (const it of [...fresh, ...(feed.items || [])]) {
    if (!it || !it.link) continue;
    if (!seen.has(it.link)) seen.set(it.link, it);
  }
  const items = [...seen.values()]
    .filter((i) => i.date)
    .sort((a, b) => Date.parse(b.date) - Date.parse(a.date))
    .slice(0, 40);
  feed = { at: new Date().toISOString(), sources: status.sources.filter((s) => s.ok).map((s) => s.name), items };
  status.published = items.length;
  writeFileSync('newsfeed.json', JSON.stringify(feed, null, 2) + '\n');
}

writeFileSync('collector-status.json', JSON.stringify(status, null, 2) + '\n');
console.log(JSON.stringify(status, null, 2));
if (!status.sources.some((s) => s.ok)) process.exitCode = 1;
