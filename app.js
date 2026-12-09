(() => {
  const assets = [
    { name: 'Pikachu', ticker: 'PKM', price: 2450000, change: 4.82 },
    { name: 'Charizard', ticker: 'CHZ', price: 8750000, change: 2.16 },
    { name: 'Eevee', ticker: 'EEV', price: 1240000, change: -1.34 },
    { name: 'Mewtwo', ticker: 'MEW', price: 6350000, change: 6.08 },
    { name: 'Snorlax', ticker: 'SNX', price: 1980000, change: 0.73 }
  ];
  const ranges = { '1D': 24, '1W': 35, '1M': 48, '3M': 60, '1Y': 72, ALL: 84 };
  let selected = assets[0], mode = 'line', period = '1M', watched = new Set(['Pikachu', 'Charizard', 'Eevee']);
  const $ = (s) => document.querySelector(s), fmt = new Intl.NumberFormat('vi-VN');
  const svg = $('#chart'), tip = $('#tooltip');
  const money = (n) => '₫ ' + fmt.format(Math.round(n));
  const hash = (s) => [...s].reduce((a, c) => a + c.charCodeAt(0), 0);
  function points() {
    const count = ranges[period], seed = hash(selected.name), base = selected.price;
    let v = base * (.82 + (seed % 12) / 100), out = [];
    for (let i = 0; i < count; i++) {
      const drift = (base - v) / (count - i) * .82;
      const wave = Math.sin(i * .72 + seed) * base * .009 + Math.sin(i * 1.91 + seed) * base * .004;
      v += drift + wave;
      out.push({ x: 54 + i * (900 / (count - 1)), y: 315 - ((v / base) - .78) / .46 * 270, value: v });
    }
    out[out.length - 1].value = base; out[out.length - 1].y = 315 - ((base / base) - .78) / .46 * 270;
    return out;
  }
  function renderChart() {
    const pts = points(), min = Math.min(...pts.map(p => p.value)), max = Math.max(...pts.map(p => p.value));
    let html = '<defs><linearGradient id="area" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stop-color="#4b8cff" stop-opacity=".25"/><stop offset="100%" stop-color="#4b8cff" stop-opacity="0"/></linearGradient></defs>';
    [58, 124, 190, 256, 322].forEach((y, i) => { const val = max - (max - min) * i / 4; html += `<line class="grid-line" x1="52" y1="${y}" x2="955" y2="${y}"/><text class="axis-label" x="948" y="${y - 5}" text-anchor="end">${fmt.format(val / 1000000)}M</text>`; });
    if (mode === 'line') {
      const line = pts.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
      html += `<path class="area-fill" d="${line} L${pts.at(-1).x},330 L${pts[0].x},330 Z"/><path class="price-line" d="${line}"/><line class="crosshair" id="crosshair" x1="0" y1="50" x2="0" y2="330" style="display:none"/><circle class="chart-point" id="chartPoint" cx="0" cy="0" r="5" style="display:none"/>`;
    } else {
      const step = 900 / pts.length, body = Math.max(3, step * .48);
      pts.forEach((p, i) => { const open = i ? pts[i - 1].value : p.value * .995, close = p.value, high = Math.max(open, close) * 1.012, low = Math.min(open, close) * .988, scale = (v) => 315 - ((v / selected.price) - .78) / .46 * 270; const klass = close >= open ? 'candle-up' : 'candle-down'; html += `<line class="${klass}" x1="${p.x}" y1="${scale(high)}" x2="${p.x}" y2="${scale(low)}"/><rect class="${klass}" x="${p.x - body / 2}" y="${Math.min(scale(open), scale(close))}" width="${body}" height="${Math.max(2, Math.abs(scale(open) - scale(close)))}"/>`; });
    }
    svg.innerHTML = html;
  }
  function renderWatch() {
    $('#watchItems').innerHTML = [...watched].map(name => assets.find(a => a.name === name)).filter(Boolean).map(a => `<div class="watch-item ${a.name === selected.name ? 'selected' : ''}" data-name="${a.name}"><div class="watch-name">${a.name}<span class="watch-ticker">${a.ticker}/VND</span></div><div class="watch-price">${money(a.price)}<span class="watch-change ${a.change >= 0 ? 'positive' : 'negative'}">${a.change >= 0 ? '+' : ''}${a.change}%</span></div></div>`).join('');
    document.querySelectorAll('.watch-item').forEach(el => el.onclick = () => { selected = assets.find(a => a.name === el.dataset.name); update(); });
  }
  function update() {
    const delta = selected.price * selected.change / 100;
    $('#assetName').textContent = selected.name; $('#legendName').textContent = selected.name; $('#currentPrice').textContent = money(selected.price); $('#legendPrice').textContent = fmt.format(selected.price); $('#priceChange').innerHTML = `${selected.change >= 0 ? '▲' : '▼'} ${Math.abs(selected.change).toFixed(2)}% <small>HÔM NAY</small>`; $('#priceChange').className = `change ${selected.change >= 0 ? 'positive' : 'negative'}`; $('#legendChange').textContent = `${selected.change >= 0 ? '+' : ''}${selected.change.toFixed(2)}%`; $('#legendChange').className = selected.change >= 0 ? 'positive' : 'negative'; $('#highValue').textContent = money(selected.price + Math.abs(delta) * .47); $('#lowValue').textContent = money(selected.price - Math.abs(delta) * .7); renderChart(); renderWatch();
  }
  document.querySelectorAll('[data-period]').forEach(b => b.onclick = () => { period = b.dataset.period; document.querySelector('.periods .selected')?.classList.remove('selected'); b.classList.add('selected'); renderChart(); });
  $('#lineMode').onclick = () => { mode = 'line'; $('#lineMode').classList.add('active'); $('#candleMode').classList.remove('active'); renderChart(); };
  $('#candleMode').onclick = () => { mode = 'candle'; $('#candleMode').classList.add('active'); $('#lineMode').classList.remove('active'); renderChart(); };
  $('#themeToggle').onclick = () => document.body.classList.toggle('light');
  $('#fullscreenButton').onclick = () => { const card = $('.chart-card'); if (!document.fullscreenElement) card.requestFullscreen?.(); else document.exitFullscreen?.(); };
  $('#watchButton').onclick = () => { if (watched.has(selected.name)) watched.delete(selected.name); else watched.add(selected.name); $('#watchButton').innerHTML = `${watched.has(selected.name) ? '★' : '☆'} <span>${watched.has(selected.name) ? 'Đang theo dõi' : 'Theo dõi'}</span>`; renderWatch(); };
  $('#addWatch').onclick = () => { const available = assets.find(a => !watched.has(a.name)); if (!available) return alert('Đã thêm tất cả tài sản mẫu.'); watched.add(available.name); renderWatch(); };
  $('#refreshButton').onclick = () => { selected.price += Math.round((Math.random() - .46) * selected.price * .003); update(); };
  svg.addEventListener('mousemove', e => { if (mode !== 'line') return; const r = svg.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * 1000, pts = points(), p = pts.reduce((a, b) => Math.abs(b.x - x) < Math.abs(a.x - x) ? b : a); const cross = $('#crosshair'), dot = $('#chartPoint'); if (!cross || !dot) return; cross.setAttribute('x1', p.x); cross.setAttribute('x2', p.x); cross.style.display = 'block'; dot.setAttribute('cx', p.x); dot.setAttribute('cy', p.y); dot.style.display = 'block'; tip.style.display = 'block'; tip.textContent = money(p.value); tip.style.left = `${Math.min(e.clientX - r.left + 10, r.width - 110)}px`; tip.style.top = `${Math.max(6, e.clientY - r.top - 32)}px`; });
  svg.addEventListener('mouseleave', () => { tip.style.display = 'none'; const c = $('#crosshair'), p = $('#chartPoint'); if (c) c.style.display = 'none'; if (p) p.style.display = 'none'; });
  update();
})();
