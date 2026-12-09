# Chart Viewer

TradingView-style candlestick viewer built on [Lightweight Charts](https://github.com/tradingview/lightweight-charts) v5 (vendored in `vendor/`, Apache-2.0). No build step.

## Features
- Candles, Heikin Ashi, OHLC bars, line, area; volume pane; log and % price scales; dark/light theme; fullscreen.
- Timeframes: 1m, 5m, 15m, 30m, 1h, 4h, 1D, 1W, 1M.
- Range buttons (1D, 5D, 1M, 3M, 6M, YTD, 1Y, 5Y, All) set the visible window and a matching timeframe, like TradingView.
- Navigation like TradingView: wheel zooms around the cursor, horizontal wheel/trackpad pans, drag pans (with inertia), pinch, drag an axis to rescale, double-click an axis to reset, `»` button jumps to the latest bar, `A` toggles price auto-scale. Keys: `+`/`-` zoom, `←`/`→` pan, `End` latest bar, `Alt+R` reset.
- Older history loads automatically (Binance, Vietnam) as you scroll left.
- Realtime: Binance WebSocket; Vietnam polled every 10 s; Yahoo polled every 20 s.
- Indicators: SMA 20/50/200, EMA 21, Bollinger Bands, RSI 14 (own pane).
- Drawing tools: horizontal line, trend line (saved per symbol in localStorage), magnet crosshair.
- Position planner (button `Lệnh`): choose BUY/SELL, enter a volume (e.g. 0.1) and contract size; Entry/TP/SL lines appear on the chart and can be dragged (or typed) to see profit/loss in the quote currency, % and R:R. Calculation only, no real orders. Forex defaults to 100000 per lot, VN30 futures to 100,000 VND per point; VN stock prices snap to the HOSE price step (10/50/100 VND).
- Watchlist with colored lists, like TradingView flags: each list has a color, a symbol can be in several lists (colored dots on each row), the `⚑` button tags the symbol on screen, chips filter by list. Create, rename, recolor, collapse, delete lists; add Binance, Yahoo or Vietnam symbols (validated on add); drag and drop symbols between lists and reorder lists; live price and % change. Stored in localStorage.

## Data sources (free, no API key)
| Source | Covers | Access |
| --- | --- | --- |
| Binance public market data (`data-api.binance.vision`) | Crypto spot pairs | Browser calls REST + WebSocket directly |
| Yahoo Finance chart endpoint | Stocks, indices, forex, futures | Through `api/yahoo.js` (Vercel function; Yahoo has no CORS) |
| DNSE / Entrade chart API (`services.entrade.com.vn/chart-api/v2/ohlcs`) | Vietnam: HOSE/HNX/UPCoM stocks, indices (VNINDEX, VN30, HNX, HNX30, UPCOM), VN30 futures (VN30F1M) | Browser calls it directly (CORS allowed), see `vn.js` |
| DNSE / Entrade chart API (`services.entrade.com.vn/chart-api/v2/ohlcs`) | Vietnam: HOSE/HNX/UPCoM stocks, indices (VNINDEX, VN30, HNX, HNX30, UPCOM), VN30 futures (VN30F1M) | Browser calls it directly (CORS allowed), see `vn.js` |

Vietnam notes: DNSE quotes stocks in thousand VND; `vn.js` converts them to VND. DNSE returns only completed bars, so the open bar (including today's daily bar) is rebuilt from 1-minute bars. 4h, 1W and 1M are aggregated from 1H/1D. Daily history starts in 2012. One retry is made on DNSE 5xx errors. VNDirect `dchart-api` also has free data but blocks some clients, so it is not used. These are unofficial public endpoints and may change without notice.

Vietnam data notes: DNSE quotes stocks in thousand VND; `vn.js` converts them to VND. DNSE only returns completed bars, so the open bar (including today's daily bar) is rebuilt from 1-minute bars and polled every 10 s. 4h, 1W and 1M are aggregated from 1H/1D. Daily history starts in 2012; intraday history is loaded page by page while scrolling left. TP/SL for VN stocks snap to the HOSE price step (10/50/100 VND); VN30 futures use 100,000 VND per point. VNDirect `dchart-api` also works from normal browsers but blocks some clients, so it is not used.

Yahoo history limits: 1m ≈ 7 days, 5/15/30m ≈ 60 days, 1h/4h ≈ 2 years. 4h bars are aggregated from 1h. Yahoo data is unofficial and may be delayed.

## Run
- Full (Binance + Vietnam + Yahoo): `npx vercel dev`
- Binance and Vietnam only: any static server in this folder, e.g. `npx serve .`

Deployment: see `DEPLOY.md`.
