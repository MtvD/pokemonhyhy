const intervals = { '1m': '1min', '5m': '5min', '15m': '15min', '30m': '30min', '1h': '1h', '4h': '4h', '1D': '1day', '1W': '1week', '1M': '1month' };

module.exports = async (req, res) => {
  const tf = req.query?.tf;
  if (typeof tf !== 'string' || !Object.hasOwn(intervals, tf)) {
    return res.status(400).json({ error: 'Khung thời gian không hợp lệ' });
  }
  const apiKey = process.env.TWELVE_DATA_API_KEY;
  if (!apiKey) return res.status(503).json({ error: 'Nguồn XAU/USD chưa được cấu hình trên máy chủ' });
  const params = new URLSearchParams({
    symbol: 'XAU/USD', interval: intervals[tf], outputsize: '2000', timezone: 'UTC', apikey: apiKey
  });
  try {
    const response = await fetch(`https://api.twelvedata.com/time_series?${params}`, { signal: AbortSignal.timeout(8000) });
    const data = await response.json();
    if (!response.ok || !Array.isArray(data.values)) {
      return res.status(502).json({ error: 'Twelve Data chưa trả nến XAU/USD. Kiểm tra quyền truy cập và hạn mức API.' });
    }
    const bars = data.values.map(({ datetime, open, high, low, close }) => ({
      time: Date.parse(datetime.includes(' ') ? datetime.replace(' ', 'T') + 'Z' : datetime) / 1000,
      open: Number(open), high: Number(high), low: Number(low), close: Number(close), volume: 0
    })).filter((bar) => Object.values(bar).every(Number.isFinite)).sort((a, b) => a.time - b.time);
    res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate=120');
    return res.json({ bars });
  } catch {
    return res.status(502).json({ error: 'Không kết nối được nguồn XAU/USD' });
  }
};
