// Usage: node --env-file=.env.local scripts/check-api-env.mjs
// Outputs only presence/absence; never prints actual credentials.
const entries = [
  ["NEXT_PUBLIC_SUPABASE_URL", "Supabase 專案 URL（登入與資料庫）"],
  ["NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "Supabase 公開金鑰（登入與會員）"],
  ["SUPABASE_SECRET_KEY", "Supabase 伺服器密鑰（原網站管理查詢）"],
  ["ODDS_API_KEY", "The Odds API（NBA、MLB、足球賠率）"],
  ["CRON_SECRET", "Vercel 排程授權（自動同步與結算）"],
  ["SPORTMONKS_API_TOKEN", "Sportmonks 測試 API"],
  ["SUPABASE_SERVICE_ROLE_KEY", "舊版 Supabase 服務端金鑰（部分原始碼備援）"],
  ["NEXT_PUBLIC_SUPABASE_ANON_KEY", "舊版公開金鑰（足球近況快取備援）"],
];
for (const [name, description] of entries) {
  const present = typeof process.env[name] === "string" && process.env[name].trim().length > 0;
  console.log((present ? "已設定" : "未設定") + "  " + name + "  " + description);
}
console.log("本檢查只確認是否有值，不驗證金鑰是否有效；不會輸出金鑰。");
