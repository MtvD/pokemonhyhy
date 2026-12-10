(() => {
  'use strict';
  // Colored lists, like TradingView flags: every list has a color, a symbol can sit in several lists at once.
  const KEY = 'chart-watchlists', OPEN_KEY = 'chart-wl-open';
  const PALETTE = ['#f23645', '#ff9800', '#fbc02d', '#4caf50', '#00bcd4', '#2962ff', '#9c27b0', '#e91e63'];
  const $ = (s) => document.querySelector(s);
  const root = $('#watchlist');
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const keyOf = (i) => `${i.source}:${i.symbol}`;
  const SRC_TAG = { binance: 'BINANCE', yahoo: 'YAHOO', vn: 'VN', spot: 'SPOT' };
  const BINANCE = 'https://data-api.binance.vision/api/v3/ticker/24hr';
  const safeColor = (c, i = 0) => (/^#[0-9a-f]{6}$/i.test(c) ? c : PALETTE[i % PALETTE.length]);

  const FAVORITES = 'favorites';
  const defaults = () => ({
    view: FAVORITES,
    groups: [
      { id: uid(), name: 'Crypto', color: PALETTE[3], collapsed: false, items: ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT'].map((symbol) => ({ source: 'binance', symbol })) },
      { id: uid(), name: 'Cổ phiếu & chỉ số', color: PALETTE[5], collapsed: false, items: ['AAPL', 'NVDA', 'TSLA', '^GSPC'].map((symbol) => ({ source: 'yahoo', symbol })) },
      { id: uid(), name: 'Chứng khoán VN', color: PALETTE[0], collapsed: false, items: ['VNINDEX', 'VN30', 'FPT', 'HPG', 'VCB'].map((symbol) => ({ source: 'vn', symbol })) }
    ]
  });
  const load = () => {
    try {
      const d = JSON.parse(localStorage.getItem(KEY));
      if (d && Array.isArray(d.groups)) {
        d.groups.forEach((g, i) => { g.color = safeColor(g.color, i); g.items = g.items || []; });
        d.view = d.view || FAVORITES;
        return d;
      }
    } catch { /* ignore */ }
    return defaults();
  };
  let data = load();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* ignore */ } };
  if (!data.marketGroupsAdded) {
    const templates = [
      { name: 'Hàng hóa', items: window.ChartApp.commodities },
      ...window.ChartApp.forexGroups.map(({ base, items }) => ({ name: `Forex · ${base}`, items }))
    ];
    templates.forEach(({ name, items }, i) => {
      if (data.groups.some((g) => g.name === name)) return;
      data.groups.push({
        id: uid(), name, items: items.map(({ source, symbol }) => ({ source, symbol })),
        color: safeColor('', i), collapsed: true
      });
    });
    data.marketGroupsAdded = true;
    save();
  }
  const group = (id) => data.groups.find((g) => g.id === id);
  if (!group(FAVORITES)) {
    data.groups.unshift({ id: FAVORITES, name: 'Yêu thích', color: '#f6c343', items: [] });
  }
  if (!group(data.view)) data.view = FAVORITES;
  save();

  const isFavorite = (item) => group(FAVORITES).items.some((entry) => keyOf(entry) === keyOf(item));
  const tagsOf = (key) => data.groups.filter((g) => g.items.some((i) => keyOf(i) === key));
  const quotes = new Map();
  let lastYahoo = 0, lastVN = 0, drag = null, popCtx = null;

  // ---------- Quotes ----------
  async function binanceQuotes(symbols) {
    const out = new Map();
    const one = async (s) => {
      const r = await fetch(`${BINANCE}?symbol=${s}`);
      if (!r.ok) throw new Error('Mã không tồn tại trên Binance');
      const j = await r.json();
      out.set(`binance:${s}`, { price: +j.lastPrice, chg: +j.priceChangePercent });
    };
    if (symbols.length > 1) {
      try {
        const r = await fetch(`${BINANCE}?symbols=${encodeURIComponent(JSON.stringify(symbols))}`);
        if (r.ok) {
          (await r.json()).forEach((j) => out.set(`binance:${j.symbol}`, { price: +j.lastPrice, chg: +j.priceChangePercent }));
          return out;
        }
      } catch { /* fall through */ }
    }
    await Promise.all(symbols.map((s) => one(s).catch(() => out.set(`binance:${s}`, { error: true }))));
    return out;
  }
  async function marketQuote(symbol, source) {
    const r = await fetch(source === 'spot' ? '/api/spot-gold?tf=1D' : `/api/yahoo?symbol=${encodeURIComponent(symbol)}&interval=1d&days=7`);
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.bars || !j.bars.length) throw new Error(j.error || 'Không có dữ liệu');
    const last = j.bars.at(-1), prev = j.bars.at(-2);
    return { price: last.close, chg: prev ? ((last.close - prev.close) / prev.close) * 100 : 0 };
  }
  async function refreshQuotes(force) {
    if (document.hidden) return;
    const items = new Map();
    for (const g of data.groups) {
      if (data.view !== g.id) continue;
      g.items.forEach((i) => items.set(keyOf(i), i));
    }
    const b = [...items.values()].filter((i) => i.source === 'binance').map((i) => i.symbol);
    const tasks = [];
    if (b.length) tasks.push(binanceQuotes(b).then((m) => m.forEach((v, k) => quotes.set(k, v))).catch(() => {}));
    if (force || Date.now() - lastYahoo > 60000) {
      lastYahoo = Date.now();
      [...items.values()].filter((i) => (i.source === 'yahoo' || i.source === 'spot') && (force ? !quotes.get(keyOf(i)) || quotes.get(keyOf(i)).error : true)).forEach((i) =>
        tasks.push(marketQuote(i.symbol, i.source).then((q) => quotes.set(keyOf(i), q)).catch(() => quotes.set(keyOf(i), { error: true }))));
    }
    // VN quotes: one DNSE request per symbol, every 30 s (prices move slower than crypto ticks here).
    if (window.VNData && (force || Date.now() - lastVN > 30000)) {
      lastVN = Date.now();
      [...items.values()].filter((i) => i.source === 'vn' && (force ? !quotes.get(keyOf(i)) || quotes.get(keyOf(i)).error : true)).forEach((i) =>
        tasks.push(window.VNData.quote(i.symbol).then((q) => quotes.set(keyOf(i), q)).catch(() => quotes.set(keyOf(i), { error: true }))));
    }
    await Promise.all(tasks);
    paintQuotes();
  }
  function paintQuotes() {
    root.querySelectorAll('.wl-item').forEach((li) => {
      const q = quotes.get(li.dataset.key), price = li.querySelector('.wl-price'), chg = li.querySelector('.wl-chg');
      if (!q) return;
      if (q.error) { price.textContent = '—'; chg.textContent = ''; return; }
      const { source, symbol } = li.dataset;
      const digits = window.ChartApp.instrumentPrecision(source, symbol, q.price);
      price.textContent = q.price.toLocaleString(undefined, {
        minimumFractionDigits: digits, maximumFractionDigits: digits
      });
      chg.textContent = `${q.chg >= 0 ? '+' : ''}${q.chg.toFixed(2)}%`;
      chg.className = `wl-chg ${q.chg >= 0 ? 'up' : 'down'}`;
    });
  }

  // ---------- Rendering ----------
  const dot = (g) => `<i class="wl-dot" style="background:${g.color}" title="${esc(g.name)}"></i>`;

  function renderGroup(g) {
    const cur = window.ChartApp ? window.ChartApp.current() : {};
    const curKey = `${cur.source}:${cur.symbol}`;
    return `
      <section class="wl-group" data-gid="${g.id}" style="--c:${g.color}">
        <ul class="wl-items" data-gid="${g.id}">
          ${g.items.map((i) => `
          <li class="wl-item ${keyOf(i) === curKey ? 'active' : ''}" draggable="true" data-gid="${g.id}" data-key="${keyOf(i)}" data-source="${i.source}" data-symbol="${esc(i.symbol)}">
            <button type="button" class="wl-sym" aria-label="Mở biểu đồ ${esc(i.symbol)}">${esc(i.symbol)}<span class="wl-dots">${tagsOf(keyOf(i)).map(dot).join('')}</span><small>${SRC_TAG[i.source] || ''}</small></button>
            <span class="wl-price">…</span><span class="wl-chg"></span>
            <span class="wl-rowact"><button type="button" class="wl-star" data-act="favorite"
              aria-label="Yêu thích ${esc(i.symbol)}" aria-pressed="${isFavorite(i)}">${isFavorite(i) ? '★' : '☆'}</button><button data-act="flag" data-popanchor title="Gắn nhóm màu">⚑</button>${g.id === FAVORITES ? '' : '<button data-act="remove" title="Xoá khỏi nhóm này">✕</button>'}</span>
          </li>`).join('') || (g.id === FAVORITES ? '<li class="wl-empty">Bấm ☆ bên cạnh một mã để lưu vào Yêu thích.</li>' : '<li class="wl-empty">Chưa có mã. Bấm ＋ để thêm.</li>')}
        </ul>
      </section>`;
  }

  function render() {
    const activeGroup = group(data.view) || group(FAVORITES);
    data.view = activeGroup.id;
    root.innerHTML = `
      <div class="wl-head">
        <select class="wl-list-select" aria-label="Chọn danh sách theo dõi">
          ${data.groups.map((g) => `<option value="${esc(g.id)}" ${data.view === g.id ? 'selected' : ''}>${esc(g.name)} (${g.items.length})</option>`).join('')}
        </select>
        <div class="wl-head-actions" ${activeGroup ? `data-gid="${esc(activeGroup.id)}"` : ''}>
          <button type="button" data-act="search" aria-label="Tìm và mở biểu đồ" title="Tìm và mở biểu đồ">⌕</button>
          ${activeGroup ? '<button type="button" data-act="add-symbol" aria-label="Thêm mã vào danh sách" title="Thêm mã vào danh sách">＋</button>' : ''}
          <details class="wl-list-menu">
            <summary aria-label="Quản lý danh sách" title="Quản lý danh sách">⋯</summary>
            <div class="wl-list-menu-panel">
              <button type="button" data-act="new-group">Tạo danh sách</button>
              ${activeGroup.id !== FAVORITES ? '<button type="button" data-act="rename">Đổi tên</button><button type="button" data-act="del-group">Xóa danh sách</button>' : ''}
            </div>
          </details>
        </div>
      </div>
      <div class="wl-columns" aria-hidden="true"><span>Mã</span><span>Giá</span><span>Thay đổi</span><span></span></div>
      <div class="wl-body">${renderGroup(activeGroup)}</div>`;
    paintQuotes();
    updateFlagBtn();
    updateChartStar();
  }

  // ---------- Popover (flag menu / color palette) ----------
  const pop = document.createElement('div');
  pop.id = 'wlPop'; pop.className = 'wl-pop'; pop.hidden = true;
  document.body.appendChild(pop);

  function popHtml() {
    if (!popCtx) return '';
    if (popCtx.type === 'color') {
      const g = group(popCtx.gid);
      return `<div class="pop-title">Màu nhóm</div><div class="pop-colors">${PALETTE.map((c) =>
        `<button data-pop="color" data-c="${c}" class="${g && g.color === c ? 'on' : ''}" style="background:${c}" aria-label="${c}"></button>`).join('')}</div>`;
    }
    const key = keyOf(popCtx.item);
    return `<div class="pop-title">Gắn nhóm màu cho <b>${esc(popCtx.item.symbol)}</b></div>
      ${data.groups.map((g) => `<label class="pop-row"><input type="checkbox" data-pop="toggle" data-gid="${g.id}" ${g.items.some((i) => keyOf(i) === key) ? 'checked' : ''}>${dot(g)}<span>${esc(g.name)}</span></label>`).join('') || '<p class="wl-empty">Chưa có nhóm.</p>'}
      <button class="pop-new" data-pop="new">＋ Nhóm màu mới…</button>`;
  }
  function openPop(anchor, ctx) {
    popCtx = ctx;
    pop.innerHTML = popHtml();
    pop.hidden = false;
    const r = anchor.getBoundingClientRect(), w = 230;
    pop.style.left = `${Math.max(6, Math.min(r.left, window.innerWidth - w - 6))}px`;
    pop.style.top = `${Math.min(r.bottom + 4, window.innerHeight - pop.offsetHeight - 6)}px`;
  }
  const closePop = () => { pop.hidden = true; popCtx = null; };
  document.addEventListener('click', (e) => {
    if (!pop.hidden && !pop.contains(e.target) && !e.target.closest('[data-popanchor]')) closePop();
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closePop(); });

  function toggleMembership(gid, item, on) {
    const g = group(gid); if (!g) return;
    const has = g.items.some((i) => keyOf(i) === keyOf(item));
    if (on && !has) g.items.push({ source: item.source, symbol: item.symbol });
    if (!on && has) g.items = g.items.filter((i) => keyOf(i) !== keyOf(item));
    save(); render(); refreshQuotes(true);
  }
  pop.addEventListener('change', (e) => {
    if (e.target.dataset.pop === 'toggle' && popCtx?.item) { toggleMembership(e.target.dataset.gid, popCtx.item, e.target.checked); pop.innerHTML = popHtml(); }
  });
  pop.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-pop]'); if (!b) return;
    if (b.dataset.pop === 'color' && popCtx?.gid) {
      const g = group(popCtx.gid); if (g) { g.color = safeColor(b.dataset.c); save(); render(); }
      closePop();
    } else if (b.dataset.pop === 'new' && popCtx?.item) {
      const item = popCtx.item, g = newGroup(prompt('Tên nhóm màu mới:'));
      if (g) { g.items.push({ source: item.source, symbol: item.symbol }); save(); render(); refreshQuotes(true); pop.innerHTML = popHtml(); }
    }
  });

  // Top-bar flag button (current symbol).
  const chartStar = $('#chartFavorite');
  function updateChartStar() {
    const selected = isFavorite(window.ChartApp.current());
    chartStar.textContent = selected ? '★' : '☆';
    chartStar.setAttribute('aria-pressed', String(selected));
  }
  chartStar.onclick = () => {
    const item = window.ChartApp.current();
    toggleMembership(FAVORITES, item, !isFavorite(item));
  };

  const flagBtn = $('#flagBtn');
  function updateFlagBtn() {
    if (!flagBtn || !window.ChartApp) return;
    const cur = window.ChartApp.current(), tags = tagsOf(`${cur.source}:${cur.symbol}`);
    flagBtn.style.color = tags[0] ? tags[0].color : '';
    flagBtn.title = tags.length ? `Đang ở: ${tags.map((g) => g.name).join(', ')}` : 'Gắn nhóm màu';
  }
  if (flagBtn) {
    flagBtn.setAttribute('data-popanchor', '');
    flagBtn.addEventListener('click', () => {
      if (!pop.hidden && popCtx?.item) { closePop(); return; }
      openPop(flagBtn, { type: 'flag', item: window.ChartApp.current() });
    });
  }

  // ---------- Mutations ----------
  const cleanName = (n) => (n || '').trim().slice(0, 40);
  function newGroup(name) {
    name = cleanName(name); if (!name) return null;
    const used = new Set(data.groups.map((g) => g.color));
    const color = PALETTE.find((c) => !used.has(c)) || PALETTE[data.groups.length % PALETTE.length];
    const g = { id: uid(), name, color, collapsed: false, items: [] };
    data.groups.push(g); save(); return g;
  }
  function addItem(gid, item) {
    const g = group(gid);
    if (!g || g.items.some((i) => keyOf(i) === keyOf(item))) return;
    g.items.push(item); save();
  }

  root.addEventListener('change', (event) => {
    if (!event.target.matches('.wl-list-select')) return;
    data.view = event.target.value;
    save();
    closePop();
    render();
    root.querySelector('.wl-list-select').focus();
    refreshQuotes(true);
  });

  root.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-act]');
    const li = e.target.closest('.wl-item');
    if (!btn) {
      if (li) openChart(li.dataset, li.querySelector('.wl-sym'));
      return;
    }
    const act = btn.dataset.act, gid = btn.closest('[data-gid]')?.dataset.gid;
    const g = gid ? group(gid) : null;
    switch (act) {
      case 'favorite':
        if (li) {
          const id = li.dataset.key;
          toggleMembership(FAVORITES, li.dataset, !isFavorite(li.dataset));
          const row = [...root.querySelectorAll('.wl-item')].find((entry) => entry.dataset.key === id);
          (row?.querySelector('.wl-star') || root.querySelector('.wl-list-select')).focus();
        }
        break;
      case 'search':
        window.SymbolSearch.open(({ source, symbol }) => openChart({ source, symbol }, btn));
        break;
      case 'new-group': { const g2 = newGroup(prompt('Tên nhóm màu mới:')); if (g2) { data.view = g2.id; save(); } render(); break; }
      case 'flag': if (li) { if (!pop.hidden) closePop(); openPop(btn, { type: 'flag', item: { source: li.dataset.source, symbol: li.dataset.symbol } }); } break;
      case 'color': if (g) { if (!pop.hidden) closePop(); openPop(btn, { type: 'color', gid }); } break;
      case 'add-symbol':
        if (g) window.SymbolSearch.open(({ source, symbol }) => {
          addItem(gid, { source, symbol });
          render();
          refreshQuotes(true);
        });
        break;
      case 'rename': if (g && gid !== FAVORITES) { const n = cleanName(prompt('Đổi tên nhóm:', g.name)); if (n) { g.name = n; save(); render(); } } break;
      case 'del-group':
        if (g && gid !== FAVORITES && confirm(`Xoá nhóm “${g.name}” và ${g.items.length} mã trong nhóm?`)) {
          data.groups = data.groups.filter((x) => x.id !== gid); save(); render();
        }
        break;
      case 'remove': if (g && li) { g.items = g.items.filter((i) => keyOf(i) !== li.dataset.key); save(); render(); } break;
      default:
    }
  });

  // Drag & drop: move/copy-free move of symbols between groups, reorder groups by header.
  root.addEventListener('dragstart', (e) => {
    const li = e.target.closest?.('.wl-item'), head = e.target.closest?.('.wl-ghead');
    if (li) drag = { kind: 'item', gid: li.dataset.gid, key: li.dataset.key };
    else if (head) drag = { kind: 'group', gid: head.dataset.gid };
    else return;
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', drag.kind);
  });
  root.addEventListener('dragover', (e) => { if (drag && e.target.closest('.wl-group')) e.preventDefault(); });
  root.addEventListener('drop', (e) => {
    if (!drag) return;
    const target = e.target.closest('.wl-group'); if (!target) return;
    e.preventDefault();
    const tg = group(target.dataset.gid);
    if (drag.kind === 'group') {
      const from = data.groups.findIndex((g) => g.id === drag.gid), to = data.groups.findIndex((g) => g.id === tg.id);
      if (from !== to) { const [m] = data.groups.splice(from, 1); data.groups.splice(to, 0, m); }
    } else {
      const src = group(drag.gid), item = src && src.items.find((i) => keyOf(i) === drag.key);
      const overLi = e.target.closest('.wl-item');
      if (item && !(tg !== src && tg.items.some((i) => keyOf(i) === drag.key))) {
        src.items = src.items.filter((i) => i !== item);
        let idx = overLi ? tg.items.findIndex((i) => keyOf(i) === overLi.dataset.key) : tg.items.length;
        if (idx < 0) idx = tg.items.length;
        tg.items.splice(idx, 0, item);
      }
    }
    drag = null; save(); render();
  });
  root.addEventListener('dragend', () => { drag = null; });

  // ---------- Panel visibility & boot ----------
  const mobile = matchMedia('(max-width: 760px)');
  const app = $('#app');
  const backButton = $('#mobileWatchlistBack');
  let selectedRow;
  let listScroll = 0;
  history.replaceState({ ...history.state, watchlistChart: null }, '');

  function showMobileView() {
    const chartView = mobile.matches && !!history.state?.watchlistChart;
    app.classList.toggle('mobile-chart', chartView);
    if (mobile.matches && !chartView) {
      selectedRow?.focus({ preventScroll: true });
      root.querySelector('.wl-body').scrollTop = listScroll;
    }
  }

  function openChart({ source, symbol }, focusTarget) {
    if (mobile.matches) {
      selectedRow = focusTarget;
      listScroll = root.querySelector('.wl-body').scrollTop;
      closePop();
      setChartOptions(false);
      history.pushState({ ...history.state, watchlistChart: { source, symbol } }, '');
      showMobileView();
      backButton.focus();
    }
    window.ChartApp.open(source, symbol);
  }

  window.addEventListener('popstate', () => {
    showMobileView();
    const selection = history.state?.watchlistChart;
    if (selection && mobile.matches) window.ChartApp.open(selection.source, selection.symbol);
  });
  mobile.addEventListener('change', showMobileView);
  const optionsButton = $('#mobileChartOptions');
  const chartTools = app.querySelector('.chart-tools');
  document.addEventListener('click', (event) => {
    if (!mobile.matches && !chartTools.contains(event.target)) chartTools.open = false;
  });
  chartTools.addEventListener('keydown', (event) => {
    if (!mobile.matches && event.key === 'Escape' && chartTools.open) {
      chartTools.open = false;
      chartTools.querySelector('summary').focus();
    }
  });
  function setChartOptions(open) {
    app.classList.toggle('chart-options-open', open);
    optionsButton.setAttribute('aria-expanded', String(open));
    if (mobile.matches) chartTools.open = open;
    if (!open) $('#indMenu').hidden = true;
  }
  optionsButton.onclick = () => setChartOptions(!app.classList.contains('chart-options-open'));
  backButton.onclick = () => history.back();

  const setOpen = (open) => {
    root.hidden = !open;
    $('#wlToggle').classList.toggle('on', open);
    $('#wlToggle').setAttribute('aria-pressed', String(open));
    try { localStorage.setItem(OPEN_KEY, open ? '1' : '0'); } catch { /* ignore */ }
  };
  $('#wlToggle').onclick = () => setOpen(root.hidden);
  setOpen(localStorage.getItem(OPEN_KEY) !== '0');

  window.addEventListener('chart:symbol', () => {
    const cur = window.ChartApp.current();
    root.querySelectorAll('.wl-item').forEach((li) => li.classList.toggle('active', li.dataset.key === `${cur.source}:${cur.symbol}`));
    updateFlagBtn();
    updateChartStar();
    if (!pop.hidden && popCtx?.type === 'flag') { popCtx.item = cur; pop.innerHTML = popHtml(); }
  });

  render();
  refreshQuotes();
  setInterval(refreshQuotes, 10000);
})();
