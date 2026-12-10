(() => {
  const dialog = document.querySelector('#symbolSearch');
  const input = dialog.querySelector('input');
  const results = dialog.querySelector('.search-results');
  const status = dialog.querySelector('[role=status]');
  const labels = { binance: 'Binance', yahoo: 'Yahoo Finance', vn: 'DNSE', spot: 'Twelve Data' };
  const normalize = (value) => value.toUpperCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/Đ/g, 'D');
  const compact = (value) => normalize(value).replace(/[\s/-]/g, '');
  let catalog, timer, request, revision = 0, onSelect;

  async function json(url, signal) {
    const response = await fetch(url, { signal });
    if (!response.ok) throw new Error('Search unavailable');
    return response.json();
  }

  function binanceCatalog() {
    catalog ||= json('https://data-api.binance.vision/api/v3/exchangeInfo?symbolStatus=TRADING', AbortSignal.timeout(5000))
      .then(({ symbols }) => symbols.filter((item) => item.isSpotTradingAllowed &&
        /^[A-Z0-9]{2,20}$/.test(item.symbol)).map((item) => ({
          source: 'binance', symbol: item.symbol, name: `${item.baseAsset}/${item.quoteAsset}`
        })))
      .catch((error) => { catalog = null; throw error; });
    return catalog;
  }

  function rank(item, q) {
    if (!q) return 0;
    if (!compact(q)) return 3;
    const symbol = compact(item.symbol);
    const name = normalize(item.name || '');
    if (symbol === compact(q) || compact(item.name || '') === compact(q)) return 0;
    if (symbol.startsWith(compact(q))) return 1;
    if (name.includes(normalize(q)) || symbol.includes(compact(q))) return 2;
    return 3;
  }

  function paint(items, q) {
    const unique = new Map();
    for (const item of items) {
      const key = `${item.source}:${item.symbol}`;
      unique.set(key, { ...unique.get(key), ...item, name: item.name || unique.get(key)?.name });
    }
    results.replaceChildren();
    for (const item of [...unique.values()].sort((a, b) => rank(a, q) - rank(b, q)).slice(0, 24)) {
      const row = document.createElement('button');
      row.type = 'button';
      const symbol = document.createElement('strong');
      symbol.textContent = item.symbol;
      const detail = document.createElement('span');
      detail.textContent = [item.name, item.market, labels[item.source]].filter(Boolean).join(' · ');
      row.append(symbol, detail);
      row.onclick = () => { dialog.close(); onSelect(item); };
      results.append(row);
    }
  }

  function search() {
    clearTimeout(timer);
    request?.abort();
    const id = ++revision;
    const q = input.value.trim();
    const local = window.ChartApp.presets.filter((item) => rank(item, q) < 3);
    paint(local, q);
    status.textContent = q.length < 2 ? 'Nhập ít nhất 2 ký tự để tìm thêm mã.' : 'Đang tìm…';
    if (q.length < 2) return;
    timer = setTimeout(async () => {
      request = new AbortController();
      const signal = request.signal;
      const exactVN = /^[A-Z0-9]{2,12}$/.test(q.toUpperCase()) && !local.some((item) => item.source === 'vn' && item.symbol === q.toUpperCase());
      const fx = /^[a-z]{3}\s*\/\s*[a-z]{3}$/i.test(q) ? compact(q) + '=X' : q;
      const yahoo = json(`/api/symbol-search?q=${encodeURIComponent(fx)}`, signal)
        .catch(async (error) => {
          const symbol = fx.toUpperCase();
          if (signal.aborted || !/^[A-Z0-9.^=\-]{1,24}$/.test(symbol)) throw error;
          const item = await json(`/api/yahoo?symbol=${encodeURIComponent(symbol)}&interval=1d&days=7`, signal);
          if (!item.bars?.length) throw error;
          return [{ source: 'yahoo', symbol, name: item.name, market: item.exchange }];
        });
      const answers = await Promise.allSettled([
        binanceCatalog().then((items) => items.filter((item) => rank(item, q) < 3).slice(0, 18)),
        yahoo,
        exactVN ? window.VNData.quote(q.toUpperCase()).then(() => [{ source: 'vn', symbol: q.toUpperCase() }], () => []) : []
      ]);
      if (id !== revision || !dialog.open) return;
      paint(local.concat(...answers.map((answer) => answer.value || [])), q);
      const partial = answers.some((answer) => answer.status === 'rejected');
      status.textContent = partial ? 'Một số nguồn chưa phản hồi.' : results.childElementCount ? '' : 'Không tìm thấy mã phù hợp.';
    }, 350);
  }

  input.addEventListener('input', search);
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') { event.preventDefault(); results.firstElementChild?.click(); }
  });
  dialog.querySelector('.search-close').onclick = () => dialog.close();
  dialog.addEventListener('close', () => { clearTimeout(timer); request?.abort(); revision++; });
  window.SymbolSearch = { open(select) {
    onSelect = select;
    input.value = '';
    dialog.showModal();
    search();
    input.focus();
  } };
})();
