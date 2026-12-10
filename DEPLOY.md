# Deploy to Vercel Hobby
Static HTML/CSS/JS plus one serverless function (`api/yahoo.js`, Node runtime). No build, database or environment variables.

1. Import `MtvD/pokemonhyhy` into the Vercel Hobby team.
2. Root Directory = repository root, Framework Preset = **Other**.
3. Leave Build Command and Install Command empty. Set Output Directory to `.`.
4. Deploy. Git pushes create Preview deployments; pushes to the production branch create Production deployments.

Market data comes from Binance, Yahoo Finance and DNSE (Vietnam, called directly from the browser) and is for reference only.

### Vàng giao ngay

Đặt biến môi trường `TWELVE_DATA_API_KEY` trong Vercel cho môi trường cần dùng
`XAUUSD`. Khóa phải có quyền đọc nến `XAU/USD` từ Twelve Data. Redeploy sau
khi thêm biến. `GC=F` và các hợp đồng tương lai khác vẫn dùng Yahoo Finance.
