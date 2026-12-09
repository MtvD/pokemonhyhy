// Vercel serverless proxy for Yahoo Finance chart data (Yahoo does not send CORS headers).
// GET /api/yahoo?symbol=AAPL&interval=60m&days=729  (days=0 means full history)
const INTERVALS = new Set(['1m', '5m', '15m', '30m', '60m', '1d', '1wk', '1mo']);
const SYMBOL_RE = /^[A-Za-z0-9.^=\-]{1,24}$/;

module.exports = async (req, res) => {
  const { symbol = '', interval = '', days = '0' } = req.query || {};
  if (!SYMBOL_RE.test(symbol) || !INTERVALS.has(interval)) {
    return res.status(400).json({ error: 'Invalid symbol or interval' });
  }
  const d = Math.min(Math.max(parseInt(days, 10) || 0, 0), 36500);
  const now = Math.floor(Date.now() / 1000);
  const period1 = d ? now - d * 86400 : 0;
  const url =
    `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}` +
    `?interval=${interval}&period1=${period1}&period2=${now + 86400}&includePrePost=false&events=div%2Csplit`;
  try {
    const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'application/json' } });
    const json = await r.json().catch(() => null);
    const result = json && json.chart && json.chart.result && json.chart.result[0];
    if (!r.ok || !result) {
      const msg = (json && json.chart && json.chart.error && json.chart.error.description) || `Yahoo HTTP ${r.status}`;
      return res.status(r.ok ? 404 : 502).json({ error: msg });
    }
    const ts = result.timestamp || [];
    const q = (result.indicators && result.indicators.quote && result.indicators.quote[0]) || {};
    const bars = [];
    for (let i = 0; i < ts.length; i++) {
      const o = q.open[i], h = q.high[i], l = q.low[i], c = q.close[i];
      if (o == null || h == null || l == null || c == null) continue;
      bars.push({ time: ts[i], open: o, high: h, low: l, close: c, volume: q.volume[i] || 0 });
    }
    const meta = result.meta || {};
    res.setHeader('Cache-Control', 's-maxage=10, stale-while-revalidate=30');
    return res.status(200).json({
      symbol: meta.symbol, name: meta.shortName || meta.longName || meta.symbol,
      currency: meta.currency, exchange: meta.exchangeName, bars
    });
  } catch (e) {
    return res.status(502).json({ error: 'Upstream request failed' });
  }
};
