// Vietnam market data from DNSE (Entrade) public chart API. Free, no key, CORS-enabled, so the browser calls it directly.
// Stocks are quoted by DNSE in thousand VND; they are converted to VND here. Indices and derivatives are in points.
window.VNData = (() => {
  'use strict';
  const BASE = 'https://services.entrade.com.vn/chart-api/v2/ohlcs/';
  const INDICES = new Set(['VNINDEX', 'VN30', 'VN100', 'VNMID', 'VNSML', 'VNALL', 'VNXALL', 'VNX50', 'VNDIAMOND', 'VNFINLEAD', 'VNFINSELECT', 'HNX', 'HNX30', 'UPCOM']);
  const DERIV = /^(VN30F|VN100F|41I|GB05F|GB10F)/;
  // Chart timeframe -> DNSE resolution, and how many days one history page covers (0 = full history in one call).
  const RES = { '1m': '1', '5m': '5', '15m': '15', '30m': '30', '1h': '1H', '4h': '1H', '1D': '1D', '1W': '1D', '1M': '1D' };
  const WIN = { '1m': 5, '5m': 25, '15m': 70, '30m': 140, '1h': 400, '4h': 800, '1D': 0, '1W': 0, '1M': 0 };
  const DAY = 86400;
  const kinds = new Map(); // resolved instrument type per symbol

  const guessKind = (s) => (INDICES.has(s) ? 'index' : DERIV.test(s) ? 'derivative' : 'stock');
  const kindOf = (s) => kinds.get(s) || guessKind(s);

  async function raw(kind, symbol, res, from, to) {
    const url = `${BASE}${kind}?symbol=${encodeURIComponent(symbol)}&resolution=${res}&from=${Math.floor(from)}&to=${Math.floor(to)}`;
    let r = await fetch(url, { signal: AbortSignal.timeout(10000) });
    // DNSE occasionally answers 5xx under load; one quick retry usually succeeds.
    if (r.status >= 500) { await new Promise((ok) => setTimeout(ok, 800)); r = await fetch(url, { signal: AbortSignal.timeout(10000) }); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      const err = new Error(j.message === 'invalid symbol' ? 'Mã không tồn tại trên DNSE' : (j.message || `DNSE HTTP ${r.status}`));
      err.invalid = j.message === 'invalid symbol';
      throw err;
    }
    const t = j.t || [], k = kind === 'stock';
    const px = (v) => (k ? Math.round(v * 1000) : v);
    const out = [];
    for (let i = 0; i < t.length; i++) {
      if (![j.o[i], j.h[i], j.l[i], j.c[i]].every(Number.isFinite)) continue;
      out.push({ time: t[i], open: px(j.o[i]), high: px(j.h[i]), low: px(j.l[i]), close: px(j.c[i]), volume: j.v[i] || 0 });
    }
    return out;
  }

  // Resolve the instrument type once (stock / index / derivative) by trying the likely endpoint first.
  async function rawAuto(symbol, res, from, to) {
    if (kinds.has(symbol)) return raw(kinds.get(symbol), symbol, res, from, to);
    const first = guessKind(symbol);
    const order = [first, ...['stock', 'index', 'derivative'].filter((k) => k !== first)];
    let lastErr;
    for (const k of order) {
      try {
        const bars = await raw(k, symbol, res, from, to);
        kinds.set(symbol, k);
        return bars;
      } catch (e) {
        lastErr = e;
        if (!e.invalid) throw e;
      }
    }
    throw lastErr;
  }

  function aggregate(src, bucket) {
    const out = [];
    for (const b of src) {
      const t = bucket(b.time), last = out.at(-1);
      if (last && last.time === t) {
        last.high = Math.max(last.high, b.high); last.low = Math.min(last.low, b.low);
        last.close = b.close; last.volume += b.volume;
      } else out.push({ ...b, time: t });
    }
    return out;
  }
  const dayStart = (t) => t - (t % DAY);
  const weekStart = (t) => { const d = dayStart(t); return d - ((new Date(d * 1000).getUTCDay() + 6) % 7) * DAY; };
  const monthStart = (t) => { const d = new Date(t * 1000); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) / 1000; };

  const RES_SEC = { '1': 60, '5': 300, '15': 900, '30': 1800, '1H': 3600, '1D': DAY };
  const bucketOf = (res) => (res === '1D' ? dayStart : (t) => t - (t % RES_SEC[res]));

  // DNSE returns only completed bars (and the daily bar only after the session closes).
  // Rebuild the still-open bar(s) from 1-minute bars so the chart stays live like TradingView.
  async function withTail(symbol, res, bars, from, to) {
    if (res === '1') return bars;
    const start = Math.max(from, bars.length ? bars.at(-1).time + RES_SEC[res] : from);
    if (start > to || to - start > 10 * DAY) return bars;
    try {
      const mins = await rawAuto(symbol, '1', start, to);
      return bars.concat(aggregate(mins.filter((b) => b.time >= start), bucketOf(res)));
    } catch { return bars; }
  }

  // Bars for a chart timeframe between [from, to] (unix seconds).
  async function fetchBars(symbol, tf, from, to) {
    const res = RES[tf];
    let bars = await rawAuto(symbol, res, from, to);
    if (res === '1D') bars = aggregate(bars, dayStart);
    bars = await withTail(symbol, res, bars, res === '1D' ? dayStart(from) : from, to);
    if (tf === '4h') bars = aggregate(bars, (t) => Math.floor(t / 14400) * 14400);
    else if (tf === '1W') bars = aggregate(bars, weekStart);
    else if (tf === '1M') bars = aggregate(bars, monthStart);
    return bars;
  }

  // Start of the bucket a bar belongs to, so live polling can re-fetch the full current bucket.
  const bucketStart = (tf, t) => (tf === '1W' ? weekStart(t) : tf === '1M' ? monthStart(t) : t);

  async function quote(symbol) {
    const now = Math.floor(Date.now() / 1000);
    const d = await fetchBars(symbol, '1D', now - 20 * DAY, now);
    if (!d.length) throw new Error('Không có dữ liệu');
    const last = d.at(-1), prev = d.at(-2);
    return { price: last.close, chg: prev ? ((last.close - prev.close) / prev.close) * 100 : 0 };
  }

  // Minimum price step. Stocks use the HOSE ladder (10 / 50 / 100 VND); HNX and UPCoM use 100 VND for all prices.
  const tickSize = (symbol, price) => {
    const k = kindOf(symbol);
    if (k === 'index') return 0.01;
    if (k === 'derivative') return 0.1;
    return price < 10000 ? 10 : price < 50000 ? 50 : 100;
  };

  return { fetchBars, quote, kindOf, tickSize, window: (tf) => WIN[tf], bucketStart, SYMBOL_RE: /^[A-Z0-9]{2,12}$/ };
})();
