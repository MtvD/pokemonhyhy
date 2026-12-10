(() => {
  'use strict';
  const LW = window.LightweightCharts;
  const $ = (s) => document.querySelector(s);

  // ---------- Configuration ----------
  const FOREX = {
    EUR: ['USD', 'JPY', 'GBP', 'CHF', 'AUD', 'CAD', 'NZD'],
    GBP: ['USD', 'JPY', 'CHF', 'AUD', 'CAD', 'NZD'],
    USD: ['JPY', 'CHF', 'CAD'],
    AUD: ['USD', 'JPY', 'NZD', 'CAD'],
    NZD: ['USD', 'JPY'],
    CAD: ['JPY', 'CHF'],
    CHF: ['JPY']
  };
  const forexGroups = Object.entries(FOREX).map(([base, quotes]) => ({
    base,
    items: quotes.map((quote) => ({
      source: 'yahoo', symbol: (base === 'USD' ? quote : base + quote) + '=X',
      name: base + '/' + quote
    }))
  }));
  const commodities = [
    { source: 'spot', symbol: 'XAUUSD', name: 'XAU/USD · Vàng giao ngay' },
    { source: 'yahoo', symbol: 'GC=F', name: 'Vàng kỳ hạn · Gold futures' },
    { source: 'yahoo', symbol: 'SI=F', name: 'Bạc kỳ hạn · Silver futures' },
    { source: 'yahoo', symbol: 'CL=F', name: 'Dầu WTI kỳ hạn' },
    { source: 'yahoo', symbol: 'BZ=F', name: 'Dầu Brent kỳ hạn' }
  ];
  const PRESETS = [
    { source: 'binance', symbol: 'BTCUSDT', name: 'Bitcoin' },
    { source: 'binance', symbol: 'ETHUSDT', name: 'Ethereum' },
    { source: 'binance', symbol: 'BNBUSDT', name: 'BNB' },
    { source: 'binance', symbol: 'SOLUSDT', name: 'Solana' },
    { source: 'binance', symbol: 'XRPUSDT', name: 'XRP' },
    { source: 'binance', symbol: 'DOGEUSDT', name: 'Dogecoin' },
    { source: 'yahoo', symbol: 'AAPL', name: 'Apple' },
    { source: 'yahoo', symbol: 'MSFT', name: 'Microsoft' },
    { source: 'yahoo', symbol: 'NVDA', name: 'NVIDIA' },
    { source: 'yahoo', symbol: 'TSLA', name: 'Tesla' },
    { source: 'yahoo', symbol: '^GSPC', name: 'S&P 500' },
    { source: 'yahoo', symbol: '^IXIC', name: 'Nasdaq Composite' },
    ...forexGroups.flatMap(({ items }) => items),
    { source: 'yahoo', symbol: 'SPY', name: 'SPDR S&P 500 ETF' },
    { source: 'yahoo', symbol: 'QQQ', name: 'Invesco Nasdaq 100 ETF' },
    ...commodities,
    { source: 'vn', symbol: 'VNINDEX', name: 'VN-Index' },
    { source: 'vn', symbol: 'VN30', name: 'VN30' },
    { source: 'vn', symbol: 'HNX', name: 'HNX-Index' },
    { source: 'vn', symbol: 'UPCOM', name: 'UPCoM-Index' },
    { source: 'vn', symbol: 'VN30F1M', name: 'Phái sinh VN30 tháng gần' },
    { source: 'vn', symbol: 'FPT', name: 'FPT' },
    { source: 'vn', symbol: 'VCB', name: 'Vietcombank' },
    { source: 'vn', symbol: 'HPG', name: 'Hòa Phát' },
    { source: 'vn', symbol: 'VNM', name: 'Vinamilk' },
    { source: 'vn', symbol: 'MWG', name: 'Thế Giới Di Động' },
    { source: 'vn', symbol: 'SSI', name: 'Chứng khoán SSI' }
  ];
  const SOURCE_LABEL = { binance: 'Binance', yahoo: 'Yahoo', vn: 'DNSE', spot: 'Twelve Data' };
  const SYMBOL_RE = { spot: /^XAUUSD$/, binance: /^[A-Z0-9]{2,20}$/, yahoo: /^[A-Z0-9.^=\-]{1,24}$/, vn: /^[A-Z0-9]{2,12}$/ };
  // s: bar length (s); b: Binance interval; y: Yahoo interval; yDays: Yahoo history limit; agg: aggregate seconds
  const TFS = {
    '1m': { s: 60, b: '1m', y: '1m', yDays: 7, poll: 1 },
    '5m': { s: 300, b: '5m', y: '5m', yDays: 59, poll: 2 },
    '15m': { s: 900, b: '15m', y: '15m', yDays: 59, poll: 2 },
    '30m': { s: 1800, b: '30m', y: '30m', yDays: 59, poll: 2 },
    '1h': { s: 3600, b: '1h', y: '60m', yDays: 729, poll: 5 },
    '4h': { s: 14400, b: '4h', y: '60m', yDays: 729, poll: 5, agg: 14400 },
    '1D': { s: 86400, b: '1d', y: '1d', yDays: 0, poll: 10 },
    '1W': { s: 604800, b: '1w', y: '1wk', yDays: 0, poll: 60 },
    '1M': { s: 2592000, b: '1M', y: '1mo', yDays: 0, poll: 400 }
  };
  // Same idea as TradingView's bottom bar: each range also picks a suitable timeframe.
  const RANGES = [
    { k: '1D', tf: '1m', sec: 86400 }, { k: '5D', tf: '5m', sec: 5 * 86400 },
    { k: '1M', tf: '30m', sec: 30 * 86400 }, { k: '3M', tf: '1h', sec: 91 * 86400 },
    { k: '6M', tf: '1D', sec: 182 * 86400 }, { k: 'YTD', tf: '1D', ytd: true },
    { k: '1Y', tf: '1D', sec: 365 * 86400 }, { k: '5Y', tf: '1W', sec: 5 * 365 * 86400 },
    { k: 'All', tf: '1M', all: true }
  ];
  const BINANCE_REST = 'https://data-api.binance.vision/api/v3/klines';
  const BINANCE_WS = 'wss://data-stream.binance.vision/ws/';
  const PAGE = 1000;
  const DEFAULT_BARS = 130;

  // ---------- State ----------
  const saved = (() => { try { return JSON.parse(localStorage.getItem('chart-state') || '{}'); } catch { return {}; } })();
  const state = Object.assign(
    { source: 'binance', symbol: 'BTCUSDT', tf: '1h', type: 'candles', theme: 'dark', volume: true, log: false, pct: false, range: null, ind: [], magnet: false },
    saved
  );
  if (!Array.isArray(state.ind)) state.ind = [];
  if (!TFS[state.tf]) state.tf = '1h';
  let bars = [], hasMore = false, loadingMore = false, gen = 0, ws = null, poller = null, meta = {};
  let chart, main, vol;

  const persist = () => { try { localStorage.setItem('chart-state', JSON.stringify(state)); } catch { /* ignore */ } };

  // ---------- Formatting ----------
  const isIntraday = () => TFS[state.tf].s < 86400;
  const dateFmt = { day: '2-digit', month: 'short', year: 'numeric' };
  const fmtTime = (t) => {
    const d = new Date(t * 1000);
    if (!isIntraday()) return d.toLocaleDateString(undefined, { ...dateFmt, timeZone: 'UTC' });
    return d.toLocaleString(undefined, { ...dateFmt, hour: '2-digit', minute: '2-digit', hour12: false });
  };
  const tickFmt = (t, type) => {
    const d = new Date(t * 1000), tz = isIntraday() ? undefined : 'UTC';
    if (type === 0) return d.toLocaleDateString(undefined, { year: 'numeric', timeZone: tz });
    if (type === 1) return d.toLocaleDateString(undefined, { month: 'short', timeZone: tz });
    if (type === 2) return d.toLocaleDateString(undefined, { day: 'numeric', timeZone: tz });
    return d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', hour12: false });
  };
  const precisionFor = (p) => (p >= 1 ? 2 : p >= 0.01 ? 4 : p >= 0.0001 ? 6 : 8);
  // VN stocks trade in whole VND.
  function instrumentPrecision(source, symbol, price) {
    if (source === 'vn' && window.VNData.kindOf(symbol) === 'stock') return 0;
    if (source === 'yahoo' && symbol.endsWith('=X')) return symbol.includes('JPY') ? 3 : 5;
    return precisionFor(price);
  }
  const pricePrec = (price) => instrumentPrecision(state.source, state.symbol, price);
  const fmtPrice = (v) => (v == null ? '—' : v.toFixed(pricePrec(Math.abs(bars.at(-1)?.close ?? v))));
  const fmtVol = (v) => Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 2 }).format(v);

  // ---------- Chart setup ----------
  function themeColors() {
    const dark = state.theme === 'dark';
    return {
      layout: { background: { type: 'solid', color: dark ? '#131722' : '#ffffff' }, textColor: dark ? '#d1d4dc' : '#131722' },
      grid: { vertLines: { color: dark ? '#1f2433' : '#f0f3fa' }, horzLines: { color: dark ? '#1f2433' : '#f0f3fa' } },
      rightPriceScale: { borderColor: dark ? '#2a2e39' : '#e0e3eb' },
      timeScale: { borderColor: dark ? '#2a2e39' : '#e0e3eb' }
    };
  }

  function initChart() {
    chart = LW.createChart($('#chart'), {
      autoSize: true,
      ...themeColors(),
      crosshair: { mode: state.magnet ? LW.CrosshairMode.Magnet : LW.CrosshairMode.Normal },
      localization: { timeFormatter: fmtTime },
      timeScale: { timeVisible: true, secondsVisible: false, rightOffset: 8, shiftVisibleRangeOnNewBar: true, minBarSpacing: 0.3, tickMarkFormatter: tickFmt, ...themeColors().timeScale },
      rightPriceScale: { scaleMargins: { top: 0.08, bottom: 0.2 }, ...themeColors().rightPriceScale },
      handleScroll: { mouseWheel: true, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: true },
      kineticScroll: { mouse: true, touch: true },
      handleScale: { mouseWheel: true, pinch: true, axisPressedMouseMove: true, axisDoubleClickReset: true }
    });
    vol = chart.addSeries(LW.HistogramSeries, { priceFormat: { type: 'volume' }, priceScaleId: 'vol', lastValueVisible: false, priceLineVisible: false });
    chart.priceScale('vol').applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
    buildMain();
    chart.subscribeCrosshairMove((p) => {
      if (p.time) { const b = findBar(p.time); if (b) return showLegend(b); }
      if (bars.length) showLegend(bars.at(-1));
    });
    chart.subscribeClick(onChartClick);
    chart.timeScale().subscribeVisibleLogicalRangeChange((r) => {
      if (r && r.from < 20 && hasMore && !loadingMore) loadOlderKeepingView();
      updateNavButtons(r);
    });
    const el = $('#chart');
    ['pointerup', 'dblclick', 'wheel'].forEach((ev) => el.addEventListener(ev, () => setTimeout(syncAuto, 0)));
  }

  // ---------- Indicators ----------
  const INDS = {
    sma20: { label: 'SMA 20', color: '#f6c343' },
    sma50: { label: 'SMA 50', color: '#2962ff' },
    sma200: { label: 'SMA 200', color: '#e040fb' },
    ema21: { label: 'EMA 21', color: '#00bcd4' },
    bb: { label: 'Bollinger (20, 2)' },
    rsi: { label: 'RSI (14)' }
  };
  let indSeries = {}, indTimer = null;

  const smaPts = (n) => {
    const out = []; let sum = 0;
    for (let i = 0; i < bars.length; i++) {
      sum += bars[i].close; if (i >= n) sum -= bars[i - n].close;
      if (i >= n - 1) out.push({ time: bars[i].time, value: sum / n });
    }
    return out;
  };
  const emaPts = (n) => {
    const k = 2 / (n + 1), out = []; let e;
    for (let i = 0; i < bars.length; i++) {
      e = i === 0 ? bars[i].close : bars[i].close * k + e * (1 - k);
      if (i >= n - 1) out.push({ time: bars[i].time, value: e });
    }
    return out;
  };
  const bbPts = (n, m) => {
    const mid = [], up = [], lo = [];
    for (let i = n - 1; i < bars.length; i++) {
      let s = 0; for (let j = i - n + 1; j <= i; j++) s += bars[j].close;
      const mean = s / n; let v = 0; for (let j = i - n + 1; j <= i; j++) v += (bars[j].close - mean) ** 2;
      const sd = Math.sqrt(v / n), t = bars[i].time;
      mid.push({ time: t, value: mean }); up.push({ time: t, value: mean + m * sd }); lo.push({ time: t, value: mean - m * sd });
    }
    return [lo, mid, up];
  };
  const rsiPts = (n) => {
    const out = []; let ag = 0, al = 0;
    for (let i = 1; i < bars.length; i++) {
      const d = bars[i].close - bars[i - 1].close, g = Math.max(d, 0), l = Math.max(-d, 0);
      if (i <= n) { ag += g / n; al += l / n; } else { ag = (ag * (n - 1) + g) / n; al = (al * (n - 1) + l) / n; }
      if (i >= n) out.push({ time: bars[i].time, value: al === 0 ? 100 : 100 - 100 / (1 + ag / al) });
    }
    return out;
  };
  const lineOpts = (color) => ({ color, lineWidth: 1, lastValueVisible: false, priceLineVisible: false, crosshairMarkerVisible: false });

  function ensureInd(key) {
    if (indSeries[key]) return;
    if (key === 'bb') {
      indSeries.bb = ['#2962ff', '#ff9800', '#2962ff'].map((c) => chart.addSeries(LW.LineSeries, lineOpts(c)));
    } else if (key === 'rsi') {
      const s = chart.addSeries(LW.LineSeries, { ...lineOpts('#7e57c2'), lastValueVisible: true, priceFormat: { type: 'price', precision: 2, minMove: 0.01 } }, 1);
      [70, 30].forEach((p) => s.createPriceLine({ price: p, color: '#787b86', lineWidth: 1, lineStyle: 2, axisLabelVisible: false }));
      indSeries.rsi = [s];
      try { chart.panes()[1].setHeight(140); } catch { /* older API */ }
    } else {
      indSeries[key] = [chart.addSeries(LW.LineSeries, lineOpts(INDS[key].color))];
    }
  }
  function removeInd(key) {
    (indSeries[key] || []).forEach((s) => chart.removeSeries(s));
    delete indSeries[key];
  }
  function refreshIndicators() {
    for (const key of Object.keys(INDS)) {
      if (!state.ind.includes(key)) { removeInd(key); continue; }
      ensureInd(key);
      const s = indSeries[key];
      if (key === 'bb') bbPts(20, 2).forEach((d, i) => s[i].setData(d));
      else if (key === 'rsi') s[0].setData(rsiPts(14));
      else if (key.startsWith('sma')) s[0].setData(smaPts(+key.slice(3)));
      else s[0].setData(emaPts(+key.slice(3)));
    }
  }
  const scheduleIndicators = () => {
    if (indTimer || !state.ind.length) return;
    indTimer = setTimeout(() => { indTimer = null; refreshIndicators(); }, 400);
  };

  // ---------- Drawings (horizontal line, trend line) ----------
  let drawings = (() => { try { return JSON.parse(localStorage.getItem('chart-draw') || '{}'); } catch { return {}; } })();
  let drawObjs = [], tool = null, pending = null;
  const drawKey = () => `${state.source}:${state.symbol}`;
  const saveDrawings = () => { try { localStorage.setItem('chart-draw', JSON.stringify(drawings)); } catch { /* ignore */ } };
  function clearDrawObjs() {
    drawObjs.forEach((o) => { if (o.line) main.removePriceLine(o.line); else chart.removeSeries(o.series); });
    drawObjs = [];
  }
  function renderDrawings() {
    clearDrawObjs();
    for (const d of drawings[drawKey()] || []) {
      if (d.type === 'h') {
        drawObjs.push({ line: main.createPriceLine({ price: d.price, color: '#f6c343', lineWidth: 1, lineStyle: 2, axisLabelVisible: true, title: '' }) });
      } else {
        const s = chart.addSeries(LW.LineSeries, { ...lineOpts('#f6c343'), lineWidth: 2 });
        s.setData([{ time: d.t1, value: d.p1 }, { time: d.t2, value: d.p2 }]);
        drawObjs.push({ series: s });
      }
    }
    window.dispatchEvent(new Event('chart:redraw'));
  }
  function addDrawing(d) {
    (drawings[drawKey()] ||= []).push(d);
    saveDrawings(); renderDrawings();
  }
  function setTool(t) {
    tool = tool === t ? null : t; pending = null;
    $('#toolH').classList.toggle('on', tool === 'h');
    $('#toolT').classList.toggle('on', tool === 't');
    $('#chart').style.cursor = tool ? 'crosshair' : '';
    status(tool === 'h' ? 'Nhấp để đặt đường ngang (Esc để huỷ)' : tool === 't' ? 'Nhấp 2 điểm để vẽ đường xu hướng (Esc để huỷ)' : `${bars.length} nến`);
  }
  function onChartClick(p) {
    if (!tool || !p.point) return;
    const price = main.coordinateToPrice(p.point.y);
    if (price == null) return;
    if (tool === 'h') { addDrawing({ type: 'h', price }); setTool(null); return; }
    const t = p.time ?? chart.timeScale().coordinateToTime(p.point.x);
    if (t == null) return;
    if (!pending) { pending = { t, price }; status('Chọn điểm thứ hai'); return; }
    let a = pending, b = { t, price };
    pending = null;
    if (a.t === b.t) return;
    if (a.t > b.t) [a, b] = [b, a];
    addDrawing({ type: 't', t1: a.t, p1: a.price, t2: b.t, p2: b.price });
    setTool(null);
  }

  // ---------- Main series ----------
  function heikin() {
    const out = []; let po, pc;
    for (const b of bars) {
      const c = (b.open + b.high + b.low + b.close) / 4, o = out.length ? (po + pc) / 2 : (b.open + b.close) / 2;
      out.push({ time: b.time, open: o, high: Math.max(b.high, o, c), low: Math.min(b.low, o, c), close: c });
      po = o; pc = c;
    }
    return out;
  }
  function mainData() {
    if (state.type === 'line' || state.type === 'area') return bars.map((b) => ({ time: b.time, value: b.close }));
    if (state.type === 'ha') return heikin();
    return bars.map(({ time, open, high, low, close }) => ({ time, open, high, low, close }));
  }

  function buildMain() {
    if (main) {
      clearDrawObjs();
      Object.keys(indSeries).forEach(removeInd);
      chart.removeSeries(main);
    }
    const up = '#26a69a', down = '#ef5350';
    switch (state.type) {
      case 'bars': main = chart.addSeries(LW.BarSeries, { upColor: up, downColor: down }); break;
      case 'line': main = chart.addSeries(LW.LineSeries, { color: '#2962ff', lineWidth: 2 }); break;
      case 'area': main = chart.addSeries(LW.AreaSeries, { lineColor: '#2962ff', topColor: 'rgba(41,98,255,.35)', bottomColor: 'rgba(41,98,255,0)' }); break;
      default: main = chart.addSeries(LW.CandlestickSeries, { upColor: up, downColor: down, borderVisible: false, wickUpColor: up, wickDownColor: down });
    }
    applyPrecision();
    setSeriesData();
  }

  // TradingView-style navigation helpers: jump-to-latest button and the price-scale A (auto) toggle.
  function updateNavButtons(r) {
    r = r || chart.timeScale().getVisibleLogicalRange();
    $('#rtBtn').hidden = !(r && bars.length && r.to < bars.length - 2);
  }
  function syncAuto() {
    $('#autoBtn').classList.toggle('on', chart.priceScale('right').options().autoScale);
  }

  function applyPrecision() {
    const p = pricePrec(bars.at(-1)?.close ?? 1);
    main.applyOptions({ priceFormat: { type: 'price', precision: p, minMove: Math.pow(10, -p) } });
  }

  function setSeriesData() {
    main.setData(mainData());
    vol.setData(bars.map((b) => ({ time: b.time, value: b.volume, color: b.close >= b.open ? 'rgba(38,166,154,.45)' : 'rgba(239,83,80,.45)' })));
    vol.applyOptions({ visible: state.volume });
    refreshIndicators();
    renderDrawings();
  }

  function findBar(t) {
    let lo = 0, hi = bars.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (bars[mid].time === t) return bars[mid];
      if (bars[mid].time < t) lo = mid + 1; else hi = mid - 1;
    }
    return null;
  }

  function showLegend(b) {
    const i = bars.indexOf(b), prev = i > 0 ? bars[i - 1].close : b.open;
    const chg = b.close - prev, pct = prev ? (chg / prev) * 100 : 0, cls = chg >= 0 ? 'up' : 'down';
    $('#lgOhlc').innerHTML =
      `<span class="${cls}"><b>O</b>${fmtPrice(b.open)}</span><span class="${cls}"><b>H</b>${fmtPrice(b.high)}</span>` +
      `<span class="${cls}"><b>L</b>${fmtPrice(b.low)}</span><span class="${cls}"><b>C</b>${fmtPrice(b.close)}</span>` +
      `<span class="${cls}">${chg >= 0 ? '+' : ''}${fmtPrice(chg)} (${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%)</span>` +
      `<span><b>Vol</b>${fmtVol(b.volume)}</span>`;
  }

  // ---------- Data sources ----------
  async function fetchBinance(symbol, interval, endTimeMs) {
    const u = new URL(BINANCE_REST);
    u.searchParams.set('symbol', symbol);
    u.searchParams.set('interval', interval);
    u.searchParams.set('limit', PAGE);
    if (endTimeMs) u.searchParams.set('endTime', endTimeMs);
    const r = await fetch(u, { signal: AbortSignal.timeout(10000) });
    if (!r.ok) {
      const j = await r.json().catch(() => ({}));
      throw new Error(j.msg || `Binance HTTP ${r.status}`);
    }
    return (await r.json()).map((k) => ({
      time: Math.floor(k[0] / 1000), open: +k[1], high: +k[2], low: +k[3], close: +k[4], volume: +k[5]
    }));
  }

  function aggregate(src, sec) {
    const out = [];
    for (const b of src) {
      const t = Math.floor(b.time / sec) * sec, last = out.at(-1);
      if (last && last.time === t) {
        last.high = Math.max(last.high, b.high); last.low = Math.min(last.low, b.low);
        last.close = b.close; last.volume += b.volume;
      } else out.push({ ...b, time: t });
    }
    return out;
  }

  async function fetchYahoo(symbol, tf, days) {
    const cfg = TFS[tf];
    const r = await fetch(`/api/yahoo?symbol=${encodeURIComponent(symbol)}&interval=${cfg.y}&days=${days}`, { signal: AbortSignal.timeout(12000) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
    meta = { name: j.name, currency: j.currency, exchange: j.exchange };
    return cfg.agg ? aggregate(j.bars, cfg.agg) : j.bars;
  }

  function cleanBars(list) {
    const out = [];
    for (const b of list.slice().sort((a, c) => a.time - c.time)) {
      if (out.length && out.at(-1).time === b.time) out[out.length - 1] = b; else out.push(b);
    }
    return out;
  }

  // ---------- Loading ----------
  async function fetchChartBars(source, symbol, tf) {
    const cfg = TFS[tf];
    if (source === 'spot') return fetchSpotGold(tf);
    if (source === 'binance') return fetchBinance(symbol, cfg.b);
    if (source === 'vn') return fetchVN(symbol, tf);
    return fetchYahoo(symbol, tf, cfg.yDays);
  }

  const isNetworkError = (error) => error instanceof TypeError || error.name === 'TimeoutError';

  async function load() {
    const id = ++gen;
    pending = null;
    window.dispatchEvent(new Event('chart:symbol'));
    stopLive();
    meta = {};
    overlay('Đang tải dữ liệu…');
    status(`Đang tải ${state.symbol} ${state.tf}…`);
    $('#lgSymbol').textContent = state.symbol;
    $('#lgMeta').textContent = `${state.tf} · ${SOURCE_LABEL[state.source]}`;
    try {
      const { source, symbol, tf } = state;
      let data;
      try {
        data = await fetchChartBars(source, symbol, tf);
      } catch (error) {
        if (!isNetworkError(error)) throw error;
        if (id !== gen) return;
        data = await fetchChartBars(source, symbol, tf);
      }
      if (id !== gen) return;
      if (!data.length) throw new Error('Không có dữ liệu cho mã/khung thời gian này');
      bars = cleanBars(data);
      hasMore = state.source === 'binance' ? data.length >= PAGE : state.source === 'vn' ? window.VNData.window(state.tf) > 0 : false;
      applyPrecision();
      setSeriesData();
      if (meta.name) $('#lgMeta').textContent = `${meta.name} · ${state.tf} · ${meta.exchange || 'Yahoo'}${meta.currency ? ' · ' + meta.currency : ''}`;
      showLegend(bars.at(-1));
      overlay(null);
      await applyView(id);
      if (id !== gen) return;
      status(`${bars.length} nến`);
      startLive(id);
    } catch (e) {
      if (id !== gen) return;
      const source = SOURCE_LABEL[state.source];
      const reason = isNetworkError(e) ? `Không kết nối được nguồn ${source}.` : e.message;
      overlay(`${state.symbol} · ${state.tf} — ${reason}`, true);
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.className = 'btn';
      retry.textContent = 'Thử lại';
      retry.onclick = load;
      $('#overlay').append(retry);
      if (state.source === 'spot' && e.status === 503) {
        const futures = document.createElement('button');
        futures.type = 'button';
        futures.className = 'btn';
        futures.textContent = 'Xem vàng kỳ hạn (GC=F)';
        futures.onclick = () => setSymbol('yahoo', 'GC=F');
        $('#overlay').append(futures);
      }
      status('Lỗi tải dữ liệu');
    }
  }

  async function applyView(id) {
    const ts = chart.timeScale(), r = RANGES.find((x) => x.k === state.range);
    if (!r) {
      ts.setVisibleLogicalRange({ from: Math.max(0, bars.length - DEFAULT_BARS), to: bars.length + 8 });
      return;
    }
    const last = bars.at(-1).time;
    let from;
    if (r.all) { from = 0; } else if (r.ytd) { from = Date.UTC(new Date().getUTCFullYear(), 0, 1) / 1000; } else { from = last - r.sec; }
    for (let i = 0; i < 15 && hasMore && bars[0].time > from && id === gen; i++) {
      if (!(await loadOlder())) break;
    }
    if (id !== gen) return;
    if (r.all) { ts.fitContent(); return; }
    const first = bars.findIndex((b) => b.time >= from);
    ts.setVisibleLogicalRange({ from: Math.max(0, first < 0 ? 0 : first) - 0.5, to: bars.length + 4 });
  }

  // VN (DNSE): one page covers VNData.window(tf) days; 	o defaults to now.
  async function fetchVN(symbol, tf, to) {
    const now = Math.floor(Date.now() / 1000), end = to ?? now, days = window.VNData.window(tf);
    const bars = await window.VNData.fetchBars(symbol, tf, days ? end - days * 86400 : 0, end);
    const kind = window.VNData.kindOf(symbol);
    meta = { name: symbol, exchange: kind === 'stock' ? 'Cổ phiếu VN' : kind === 'index' ? 'Chỉ số VN' : 'Phái sinh VN', currency: kind === 'index' ? '' : 'VND' };
    return bars;
  }
  async function fetchOlderVN() {
    const to = bars[0].time - 1, days = window.VNData.window(state.tf);
    // Long holidays (e.g. Tet) can leave a whole page empty, so widen once before giving up.
    for (const span of [days, days * 4]) {
      const older = await window.VNData.fetchBars(state.symbol, state.tf, to - span * 86400, to);
      if (older.length) return older;
    }
    return [];
  }

  // Prepend older history (Binance pages, VN windows); returns number of bars added.
  async function loadOlder() {
    if (!hasMore || loadingMore || (state.source !== 'binance' && state.source !== 'vn')) return 0;
    loadingMore = true;
    const id = gen;
    try {
      const older = state.source === 'vn'
        ? await fetchOlderVN()
        : await fetchBinance(state.symbol, TFS[state.tf].b, bars[0].time * 1000 - 1);
      if (id !== gen) return 0;
      if (state.source === 'vn' ? !older.length : older.length < PAGE) hasMore = false;
      const before = bars.length;
      bars = cleanBars([...older, ...bars]);
      const added = bars.length - before;
      setSeriesData();
      return added;
    } catch (e) {
      status(`Không tải được dữ liệu cũ: ${e.message}`);
      hasMore = false;
      return 0;
    } finally {
      loadingMore = false;
    }
  }

  async function loadOlderKeepingView() {
    const lr = chart.timeScale().getVisibleLogicalRange();
    const added = await loadOlder();
    if (added && lr) chart.timeScale().setVisibleLogicalRange({ from: lr.from + added, to: lr.to + added });
  }

  // ---------- Realtime ----------
  function applyTick(b) {
    const last = bars.at(-1);
    if (!last || b.time < last.time) return;
    if (b.time === last.time) bars[bars.length - 1] = b; else bars.push(b);
    main.update(mainData().at(-1));
    scheduleIndicators();
    vol.update({ time: b.time, value: b.volume, color: b.close >= b.open ? 'rgba(38,166,154,.45)' : 'rgba(239,83,80,.45)' });
    if (!document.querySelector('#chart:hover')) showLegend(bars.at(-1));
  }

  function startLive(id) {
    const cfg = TFS[state.tf];
    if (state.source === 'binance') {
      const url = `${BINANCE_WS}${state.symbol.toLowerCase()}@kline_${cfg.b}`;
      const open = () => {
        ws = new WebSocket(url);
        ws.onopen = () => $('#liveDot').classList.add('on');
        ws.onmessage = (e) => {
          const k = JSON.parse(e.data).k;
          if (k) applyTick({ time: Math.floor(k.t / 1000), open: +k.o, high: +k.h, low: +k.l, close: +k.c, volume: +k.v });
        };
        ws.onclose = () => {
          $('#liveDot').classList.remove('on');
          if (id === gen) setTimeout(() => { if (id === gen) open(); }, 3000);
        };
      };
      open();
    } else if (state.source === 'vn') {
      // DNSE has no free stream; poll the current bucket every 10 s.
      poller = setInterval(async () => {
        if (document.hidden || !bars.length) return;
        try {
          const now = Math.floor(Date.now() / 1000);
          const from = window.VNData.bucketStart(state.tf, bars.at(-1).time);
          const fresh = await window.VNData.fetchBars(state.symbol, state.tf, from, now);
          if (id !== gen) return;
          fresh.filter((b) => b.time >= bars.at(-1).time).forEach(applyTick);
          $('#liveDot').classList.add('on');
        } catch { $('#liveDot').classList.remove('on'); }
      }, 10000);
    } else if (state.source === 'yahoo' || state.source === 'spot') {
      poller = setInterval(async () => {
        if (document.hidden) return;
        try {
          const fresh = state.source === 'spot' ? await fetchSpotGold(state.tf) : await fetchYahoo(state.symbol, state.tf, cfg.poll);
          if (id !== gen) return;
          fresh.slice(-3).forEach(applyTick);
          $('#liveDot').classList.add('on');
        } catch { $('#liveDot').classList.remove('on'); }
      }, state.source === 'spot' ? 60000 : 20000);
    }
  }

  async function fetchSpotGold(tf) {
    const response = await fetch(`/api/spot-gold?tf=${encodeURIComponent(tf)}`, { signal: AbortSignal.timeout(12000) });
    const data = await response.json();
    if (!response.ok) {
      const error = new Error(data.error || 'Không tải được nến XAU/USD');
      error.status = response.status;
      throw error;
    }
    return data.bars;
  }

  function stopLive() {
    $('#liveDot').classList.remove('on');
    if (ws) { ws.onclose = null; ws.close(); ws = null; }
    if (poller) { clearInterval(poller); poller = null; }
  }

  // ---------- UI ----------
  function overlay(msg, isError) {
    const o = $('#overlay');
    o.hidden = !msg;
    o.textContent = msg || '';
    o.classList.toggle('error', !!isError);
  }
  const status = (t) => { $('#status').textContent = t; };

  function renderControls() {
    $('#symbolInput').textContent = '⌕ ' + state.symbol;
    $('#tfGroup').innerHTML = Object.keys(TFS).map((k) => `<button data-tf="${k}" class="${k === state.tf ? 'active' : ''}">${k}</button>`).join('');
    $('#ranges').innerHTML = RANGES.map((r) => `<button data-range="${r.k}" class="${r.k === state.range ? 'active' : ''}">${r.k}</button>`).join('');
    document.querySelectorAll('#typeGroup button').forEach((b) => b.classList.toggle('active', b.dataset.type === state.type));
    $('#indMenu').innerHTML = Object.entries(INDS).map(([k, v]) =>
      `<label><input type="checkbox" data-ind="${k}" ${state.ind.includes(k) ? 'checked' : ''}> ${v.label}</label>`).join('');
    $('#magnetBtn').classList.toggle('on', state.magnet);
    $('#volBtn').classList.toggle('on', state.volume);
    $('#logBtn').classList.toggle('on', state.log);
    $('#pctBtn').classList.toggle('on', state.pct);
  }

  function applyTheme() {
    document.body.classList.toggle('light', state.theme === 'light');
    chart.applyOptions(themeColors());
  }

  function applyScaleMode() {
    // 0 normal, 1 logarithmic, 2 percentage
    chart.priceScale('right').applyOptions({ mode: state.pct ? 2 : state.log ? 1 : 0 });
  }

  function setSymbol(source, symbol) {
    symbol = symbol.trim().toUpperCase();
    const ok = (SYMBOL_RE[source] || SYMBOL_RE.yahoo).test(symbol);
    if (!ok) { overlay('Mã không hợp lệ', true); return; }
    Object.assign(state, { source, symbol });
    persist(); renderControls(); load();
  }

  function zoom(factor) {
    const r = chart.timeScale().getVisibleLogicalRange();
    if (!r) return;
    chart.timeScale().setVisibleLogicalRange({ from: r.to - (r.to - r.from) * factor, to: r.to });
  }

  function bind() {
    $('#symbolInput').onclick = () => window.SymbolSearch.open(({ source, symbol }) => setSymbol(source, symbol));
    $('#tfGroup').onclick = (e) => {
      const tf = e.target.dataset?.tf; if (!tf) return;
      state.tf = tf; state.range = null; persist(); renderControls(); load();
    };
    $('#ranges').onclick = (e) => {
      const k = e.target.dataset?.range; if (!k) return;
      state.range = k; state.tf = RANGES.find((r) => r.k === k).tf; persist(); renderControls(); load();
    };
    $('#typeGroup').onclick = (e) => {
      const t = e.target.dataset?.type; if (!t) return;
      state.type = t; persist(); renderControls(); buildMain();
    };
    $('#indBtn').onclick = (e) => { e.stopPropagation(); $('#indMenu').hidden = !$('#indMenu').hidden; };
    $('#indMenu').onclick = (e) => e.stopPropagation();
    $('#indMenu').onchange = (e) => {
      const k = e.target.dataset?.ind; if (!k) return;
      state.ind = e.target.checked ? [...new Set([...state.ind, k])] : state.ind.filter((x) => x !== k);
      persist(); refreshIndicators();
    };
    document.addEventListener('click', () => { $('#indMenu').hidden = true; });
    $('#magnetBtn').onclick = () => {
      state.magnet = !state.magnet;
      chart.applyOptions({ crosshair: { mode: state.magnet ? LW.CrosshairMode.Magnet : LW.CrosshairMode.Normal } });
      persist(); renderControls();
    };
    $('#toolH').onclick = () => setTool('h');
    $('#toolT').onclick = () => setTool('t');
    $('#toolClear').onclick = () => { delete drawings[drawKey()]; saveDrawings(); renderDrawings(); };
    $('#volBtn').onclick = () => { state.volume = !state.volume; vol.applyOptions({ visible: state.volume }); persist(); renderControls(); };
    $('#logBtn').onclick = () => { state.log = !state.log; if (state.log) state.pct = false; applyScaleMode(); persist(); renderControls(); };
    $('#pctBtn').onclick = () => { state.pct = !state.pct; if (state.pct) state.log = false; applyScaleMode(); persist(); renderControls(); };
    $('#rtBtn').onclick = () => chart.timeScale().scrollToRealTime();
    $('#autoBtn').onclick = () => {
      const ps = chart.priceScale('right');
      ps.applyOptions({ autoScale: !ps.options().autoScale });
      syncAuto();
    };
    $('#zoomIn').onclick = () => zoom(0.7);
    $('#zoomOut').onclick = () => zoom(1 / 0.7);
    $('#resetBtn').onclick = () => { chart.priceScale('right').applyOptions({ autoScale: true }); chart.timeScale().fitContent(); };
    $('#themeBtn').onclick = () => { state.theme = state.theme === 'dark' ? 'light' : 'dark'; persist(); applyTheme(); };
    $('#fsBtn').onclick = () => { if (!document.fullscreenElement) $('#app').requestFullscreen?.(); else document.exitFullscreen?.(); };
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && tool) setTool(tool);
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
      const ts = chart.timeScale(), r = ts.getVisibleLogicalRange();
      if (e.key === '+' || e.key === '=') zoom(0.7);
      else if (e.key === '-') zoom(1 / 0.7);
      else if (e.key === 'End') ts.scrollToRealTime();
      else if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && r) {
        const d = (r.to - r.from) * 0.1 * (e.key === 'ArrowLeft' ? -1 : 1);
        ts.setVisibleLogicalRange({ from: r.from + d, to: r.to + d });
        e.preventDefault();
      } else if (e.altKey && e.key.toLowerCase() === 'r') $('#resetBtn').click();
    });
    setInterval(() => { $('#clock').textContent = new Date().toLocaleTimeString(undefined, { hour12: false }); }, 1000);
  }

  // Public API used by the watchlist panel.
  window.ChartApp = {
    open(source, symbol) { setSymbol(source, symbol); },
    current: () => ({ source: state.source, symbol: state.symbol }),
    range: () => chart.timeScale().getVisibleLogicalRange(),
    chart: () => chart,
    main: () => main,
    lastPrice: () => bars.at(-1)?.close,
    precision: () => pricePrec(bars.at(-1)?.close ?? 1),
    meta: () => ({ ...meta }),
    instrumentPrecision, presets: PRESETS, forexGroups, commodities
  };

  // ---------- Boot ----------
  initChart();
  applyTheme();
  applyScaleMode();
  renderControls();
  bind();
  load();
})();

