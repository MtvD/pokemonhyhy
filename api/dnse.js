const kinds = new Set(['stock', 'index', 'derivative']);
const resolutions = new Set(['1', '5', '15', '30', '1H', '1D']);

module.exports = async (req, res) => {
  const { kind, symbol, resolution, from, to } = req.query || {};
  const timestamp = (value) => typeof value === 'string' && /^\d{1,10}$/.test(value);
  if (!kinds.has(kind) || typeof symbol !== 'string' || !/^[A-Z0-9]{2,12}$/.test(symbol) ||
      !resolutions.has(resolution) || !timestamp(from) || !timestamp(to) || Number(from) >= Number(to)) {
    return res.status(400).json({ message: 'Yêu cầu dữ liệu DNSE không hợp lệ' });
  }
  const query = new URLSearchParams({ symbol, resolution, from, to });
  try {
    const response = await fetch(`https://services.entrade.com.vn/chart-api/v2/ohlcs/${kind}?${query}`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(7500)
    });
    const data = await response.json();
    if (data?.message === 'invalid symbol') return res.status(404).json({ message: 'invalid symbol' });
    if (!response.ok) return res.status(502).json({ message: 'DNSE tạm thời không trả dữ liệu' });
    if (!Array.isArray(data?.t)) return res.status(502).json({ message: 'Dữ liệu DNSE không hợp lệ' });
    res.setHeader('Cache-Control', 's-maxage=10, stale-while-revalidate=30');
    return res.status(200).json(data);
  } catch {
    return res.status(502).json({ message: 'Không kết nối được DNSE' });
  }
};
