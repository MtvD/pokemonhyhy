module.exports = async (req, res) => {
  const q = String(req.query?.q || '').trim();
  if (q.length < 2 || q.length > 64) return res.status(400).json({ error: 'Invalid query' });
  const params = new URLSearchParams({ q, quotesCount: '12', newsCount: '0' });
  try {
    const response = await fetch(`https://query1.finance.yahoo.com/v1/finance/search?${params}`, {
      headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'application/json' },
      signal: AbortSignal.timeout(4500)
    });
    if (!response.ok) throw new Error('Yahoo search unavailable');
    const { quotes = [] } = await response.json();
    res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600');
    return res.json(quotes.filter((item) => /^[A-Z0-9.^=\-]{1,24}$/.test(item.symbol))
      .map((item) => ({ source: 'yahoo', symbol: item.symbol, name: item.shortname || item.longname, market: item.exchDisp })));
  } catch {
    return res.status(502).json({ error: 'Yahoo search unavailable' });
  }
};
