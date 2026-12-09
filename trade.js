(() => {
  'use strict';
  // Position planner: volume -> P/L at Entry / TP / SL, with draggable lines on the chart (like forex brokers).
  // It only calculates; it never sends orders.
  const KEY = 'chart-plan';
  const $ = (s) => document.querySelector(s);
  const App = window.ChartApp;
  const panel = $('#tradePanel'), btn = $('#tradeBtn'), chartEl = $('#chart');
  if (!App || !panel) return;

  const saved = (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } })();
  const store = { vol: 0.1, contracts: {}, plans: {}, open: false, ...saved };
  const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch { /* ignore */ } };

  let plan = null, key = '', lines = {}, lineMain = null, drag = null;

  const keyOf = () => { const c = App.current(); return `${c.source}:${c.symbol}`; };
  const isForex = () => App.current().symbol.endsWith('=X');
  const defaultContract = () => {
    const { source, symbol: s } = App.current();
    // VN30 index futures: 100,000 VND per point. VN stocks: quantity is in shares.
    if (source === 'vn') return window.VNData.kindOf(s) === 'derivative' ? 100000 : 1;
    return s.endsWith('=X') ? 100000 : s === 'GC=F' ? 100 : s === 'CL=F' ? 1000 : 1;
  };
  const contract = () => store.contracts[key] ?? defaultContract();
  const prec = () => App.precision();
  const isVN = () => App.current().source === 'vn';
  const vnStock = () => isVN() && window.VNData.kindOf(App.current().symbol) === 'stock';
  const tick = (p) => (isVN() ? window.VNData.tickSize(App.current().symbol, p ?? App.lastPrice() ?? 0) : Math.pow(10, -prec()));
  const rnd = (v) => { const t = tick(v); return +(Math.round(v / t) * t).toFixed(prec()); };
  const dir = () => (plan.side === 'buy' ? 1 : -1);
  const units = () => store.vol * contract();

  function ccy() {
    const { source, symbol } = App.current();
    if (source === 'binance') {
      for (const q of ['USDT', 'USDC', 'FDUSD', 'BUSD', 'TUSD', 'BTC', 'ETH', 'BNB', 'EUR', 'TRY', 'BRL']) {
        if (symbol.endsWith(q) && symbol.length > q.length) return q;
      }
      return '';
    }
    if (source === 'vn') return window.VNData.kindOf(symbol) === 'index' ? 'điểm' : 'VND';
    if (symbol.endsWith('=X')) return symbol.slice(3, 6);
    return App.meta().currency || '';
  }
  const num = (v, d = 2) => v.toLocaleString(undefined, { minimumFractionDigits: d, maximumFractionDigits: d });
  const md = () => (ccy() === 'VND' ? 0 : 2);
  const money = (v) => `${v >= 0 ? '+' : '−'}${num(Math.abs(v), md())} ${ccy()}`.trim();
  const pl = (price) => (price - plan.entry) * dir() * units();
  const dist = (price) => {
    const d = Math.abs(price - plan.entry);
    if (isForex()) return `${num(d / (App.current().symbol.includes('JPY') ? 0.01 : 0.0001), 1)} pips`;
    if (vnStock()) return `${num(d, 0)} VND`;
    return `${num(d, prec())} điểm`;
  };

  // ---------- Panel ----------
  panel.innerHTML = `
    <div class="tp-side"><button class="buy" data-side="buy">BUY</button><button class="sell" data-side="sell">SELL</button></div>
    <div class="tp-row"><label id="tpVolLabel">Số lượng</label><input id="tpVol" type="number" min="0" step="any"><span></span></div>
    <div class="tp-row"><label title="Số đơn vị trên 1 lot. Crypto/cổ phiếu = 1, forex = 100000">Hợp đồng</label><input id="tpContract" type="number" min="0" step="any"><span></span></div>
    <div class="tp-row"><label>Entry</label><input id="tpEntry" type="number" step="any"><span><button id="tpNow" class="btn" title="Lấy giá hiện tại">⟳</button></span></div>
    <div class="tp-row"><label class="up">TP</label><input id="tpTp" type="number" step="any"><span class="tp-pl up" id="tpTpPl"></span></div>
    <div class="tp-row"><label class="down">SL</label><input id="tpSl" type="number" step="any"><span class="tp-pl down" id="tpSlPl"></span></div>
    <div class="tp-sum" id="tpSum"></div>
    <div class="tp-actions"><button class="primary" id="tpCreate">Tạo lệnh</button><button id="tpClear">Xoá</button></div>
    <p class="tp-note">Chỉ tính toán, không gửi lệnh thật. Kéo đường Entry / TP / SL trên biểu đồ để chỉnh.</p>`;
  const el = (id) => panel.querySelector(id);
  const f = { vol: el('#tpVol'), contract: el('#tpContract'), entry: el('#tpEntry'), tp: el('#tpTp'), sl: el('#tpSl') };

  function setStep() {
    const p = App.lastPrice() || 1, t = tick(), s = Math.max(t, rnd(p * 0.0005));
    ['entry', 'tp', 'sl'].forEach((k) => { f[k].step = s; });
  }

  function sync() {
    panel.querySelectorAll('.tp-side button').forEach((b) => b.classList.toggle('on', !!plan && b.dataset.side === plan.side));
    el('#tpVolLabel').textContent = isForex() ? 'Lot' : App.current().source === 'vn' ? (window.VNData.kindOf(App.current().symbol) === 'derivative' ? 'Hợp đồng' : 'Cổ phiếu') : 'Số lượng';
    if (document.activeElement !== f.vol) f.vol.value = store.vol;
    if (document.activeElement !== f.contract) f.contract.value = contract();
    const has = !!plan;
    ['entry', 'tp', 'sl'].forEach((k) => { f[k].disabled = !has; if (has && document.activeElement !== f[k]) f[k].value = plan[k]; if (!has) f[k].value = ''; });
    el('#tpCreate').textContent = has ? 'Đặt lại' : 'Tạo lệnh';
    if (!has) {
      el('#tpTpPl').textContent = ''; el('#tpSlPl').textContent = '';
      el('#tpSum').innerHTML = 'Nhập khối lượng rồi bấm “Tạo lệnh”.';
      return;
    }
    const tpPl = pl(plan.tp), slPl = pl(plan.sl);
    el('#tpTpPl').textContent = `${money(tpPl)} (${num(((plan.tp - plan.entry) / plan.entry) * 100 * dir(), 2)}%)`;
    el('#tpSlPl').textContent = `${money(slPl)} (${num(((plan.sl - plan.entry) / plan.entry) * 100 * dir(), 2)}%)`;
    const rr = Math.abs(plan.tp - plan.entry) / Math.abs(plan.entry - plan.sl);
    el('#tpSum').innerHTML =
      `Quy mô: <b>${num(units(), Number.isInteger(units()) ? 0 : units() < 1 ? 4 : 2)}</b> ${vnStock() ? 'cổ phiếu' : 'đơn vị'} · Giá trị: <b>${num(plan.entry * units(), md())} ${ccy()}</b><br>` +
      `Rủi ro (SL): <b class="down">${num(Math.abs(slPl), md())} ${ccy()}</b> · Lợi nhuận (TP): <b class="up">${num(Math.abs(tpPl), md())} ${ccy()}</b><br>` +
      `R : R = <b>1 : ${Number.isFinite(rr) ? num(rr, 2) : '—'}</b> · Cách entry: TP ${dist(plan.tp)}, SL ${dist(plan.sl)}`;
  }

  // ---------- Chart lines ----------
  const titleFor = (k) => (k === 'entry' ? `${plan.side.toUpperCase()} ${store.vol}` : `${k.toUpperCase()} ${money(pl(plan[k]))}`);
  function clearLines() {
    if (lineMain && lineMain === App.main()) {
      Object.values(lines).forEach((l) => { try { lineMain.removePriceLine(l); } catch { /* already gone */ } });
    }
    lines = {}; lineMain = null;
  }
  function drawLines() {
    clearLines();
    if (!plan) return;
    const m = App.main(); if (!m) return;
    lineMain = m;
    const colors = { entry: '#2962ff', tp: '#26a69a', sl: '#ef5350' };
    Object.keys(colors).forEach((k) => {
      lines[k] = m.createPriceLine({ price: plan[k], color: colors[k], lineWidth: 2, lineStyle: k === 'entry' ? 2 : 0, axisLabelVisible: true, title: titleFor(k) });
    });
    // Keep the three levels inside the auto-scaled range so they never disappear off-screen.
    m.applyOptions({
      autoscaleInfoProvider: (base) => {
        const r = base();
        if (!r || !plan) return r;
        return {
          priceRange: {
            minValue: Math.min(r.priceRange.minValue, plan.entry, plan.tp, plan.sl),
            maxValue: Math.max(r.priceRange.maxValue, plan.entry, plan.tp, plan.sl)
          },
          margins: r.margins
        };
      }
    });
  }
  function updateLines() {
    if (!plan) return;
    if (!lineMain || lineMain !== App.main()) { drawLines(); return; }
    Object.keys(lines).forEach((k) => lines[k].applyOptions({ price: plan[k], title: titleFor(k) }));
  }
  function commit(redraw) {
    if (plan) store.plans[key] = plan; else delete store.plans[key];
    persist(); sync();
    if (redraw) drawLines(); else updateLines();
  }

  // ---------- Plan operations ----------
  function createPlan(side) {
    const p = App.lastPrice(); if (p == null) return;
    side = side || plan?.side || 'buy';
    const d = side === 'buy' ? 1 : -1, e = rnd(p);
    plan = { side, entry: e, tp: rnd(e * (1 + 0.02 * d)), sl: rnd(e * (1 - 0.01 * d)) };
    setStep(); commit(true);
  }
  function setSide(side) {
    if (!plan) { createPlan(side); return; }
    if (plan.side === side) return;
    plan = { side, entry: plan.entry, tp: rnd(2 * plan.entry - plan.tp), sl: rnd(2 * plan.entry - plan.sl) };
    commit(false);
  }
  // Move one level; entry moves the whole position, TP/SL stay on their own side of entry.
  function setLevel(k, v) {
    if (!plan || !Number.isFinite(v) || v <= 0) return false;
    v = rnd(v);
    const t = tick(plan.entry), d = dir();
    if (k === 'entry') {
      const delta = v - plan.entry;
      if (plan.tp + delta <= 0 || plan.sl + delta <= 0) return false;
      plan = { ...plan, entry: v, tp: rnd(plan.tp + delta), sl: rnd(plan.sl + delta) };
    } else if (k === 'tp') {
      plan = { ...plan, tp: d > 0 ? Math.max(v, rnd(plan.entry + t)) : Math.min(v, rnd(plan.entry - t)) };
    } else {
      plan = { ...plan, sl: d > 0 ? Math.min(v, rnd(plan.entry - t)) : Math.max(v, rnd(plan.entry + t)) };
    }
    return true;
  }

  panel.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.side) setSide(b.dataset.side);
    else if (b.id === 'tpNow') { if (plan) { const p = App.lastPrice(); if (p != null) { setLevel('entry', p); commit(false); } } else createPlan(); }
    else if (b.id === 'tpCreate') createPlan();
    else if (b.id === 'tpClear') { plan = null; commit(true); }
  });
  f.vol.addEventListener('input', () => {
    const v = Number(f.vol.value);
    if (Number.isFinite(v) && v >= 0) { store.vol = v; persist(); sync(); updateLines(); }
  });
  f.contract.addEventListener('input', () => {
    const v = Number(f.contract.value);
    if (Number.isFinite(v) && v > 0) { store.contracts[key] = v; persist(); sync(); updateLines(); }
  });
  ['entry', 'tp', 'sl'].forEach((k) => {
    f[k].addEventListener('change', () => {
      if (!setLevel(k, Number(f[k].value))) { sync(); return; }
      commit(false); sync();
    });
  });

  // ---------- Dragging lines on the chart ----------
  const paneWidth = () => {
    const w = chartEl.clientWidth;
    try { return w - App.chart().priceScale('right').width(); } catch { return w - 70; }
  };
  function hit(e) {
    if (!plan || !App.main()) return null;
    if ($('#toolH')?.classList.contains('on') || $('#toolT')?.classList.contains('on')) return null;
    const r = chartEl.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    if (x < 0 || x > paneWidth()) return null;
    let best = null, bd = 7;
    for (const k of ['entry', 'tp', 'sl']) {
      const cy = App.main().priceToCoordinate(plan[k]);
      if (cy == null) continue;
      const d = Math.abs(cy - y);
      if (d <= bd) { best = k; bd = d; }
    }
    return best;
  }
  chartEl.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    const k = hit(e); if (!k) return;
    e.preventDefault(); e.stopPropagation();
    drag = { k, id: e.pointerId };
    try { chartEl.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    chartEl.classList.add('near-line');
  }, true);
  chartEl.addEventListener('pointermove', (e) => {
    if (drag) {
      e.stopPropagation();
      const y = e.clientY - chartEl.getBoundingClientRect().top;
      const price = App.main().coordinateToPrice(y);
      if (price != null && setLevel(drag.k, price)) { sync(); updateLines(); }
      return;
    }
    chartEl.classList.toggle('near-line', !!hit(e));
  }, true);
  const endDrag = (e) => {
    if (!drag) return;
    e.stopPropagation();
    try { chartEl.releasePointerCapture(drag.id); } catch { /* ignore */ }
    drag = null; chartEl.classList.remove('near-line');
    commit(false);
  };
  chartEl.addEventListener('pointerup', endDrag, true);
  chartEl.addEventListener('pointercancel', endDrag, true);

  // ---------- Wiring ----------
  function onSymbol() {
    key = keyOf();
    plan = store.plans[key] || null;
    clearLines(); setStep(); sync();
  }
  window.addEventListener('chart:symbol', onSymbol);
  window.addEventListener('chart:redraw', () => { if (plan) { setStep(); drawLines(); } sync(); });

  const setOpen = (open) => {
    panel.hidden = !open; btn.classList.toggle('on', open); store.open = open; persist();
    if (open && !plan && App.lastPrice() != null) createPlan(); else sync();
  };
  btn.onclick = () => setOpen(panel.hidden);

  onSymbol();
  panel.hidden = !store.open; btn.classList.toggle('on', store.open);
})();

