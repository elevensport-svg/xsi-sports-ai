"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { MARKET_NAMES, MAX_QUOTE_AGE_MS, isCurrentCandidate, taipeiDayBounds, type Candidate, type DayChoice, type Market, type ScanResponse } from "../../lib/nba/ev";

const pct = (n: number) => (n * 100).toFixed(2) + "%";
const signedPct = (n: number) => (n > 0 ? "+" : "") + pct(n);
const time = (date: string) => new Intl.DateTimeFormat("zh-TW", { timeZone: "Asia/Taipei", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(date));
const stamp = (date: string) => new Intl.DateTimeFormat("zh-TW", { timeZone: "Asia/Taipei", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(date));
type Filter = "all" | Market;
const options: { key: Filter; label: string }[] = [{ key: "all", label: "全部" }, { key: "h2h", label: "獨贏" }, { key: "spreads", label: "讓分" }, { key: "totals", label: "大小分" }];

function Detail({ item }: { item: Candidate }) {
  return <details className="mt-2 text-xs text-[#817365]"><summary className="cursor-pointer font-bold text-[#8c6b32]">參考來源與計算</summary>
    <div className="mt-2 space-y-1 rounded-xl bg-[#f9f6ef] p-3">
      <p>去水機率來源：{item.referenceBooks.join("、")}</p>
      <p>報價與參考市場最早更新：{stamp(item.updatedAt)}</p>
      <p>估計 EV = {pct(item.probability)} × {item.odds.toFixed(2)} − 1 = {signedPct(item.ev)}</p>
    </div>
  </details>
}

export default function NbaScanner() {
  const [day, setDay] = useState<DayChoice>("tomorrow");
  const [report, setReport] = useState<ScanResponse | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [market, setMarket] = useState<Filter>("all");
  const [threshold, setThreshold] = useState(3);
  const [query, setQuery] = useState("");
  const [now, setNow] = useState(Date.now());
  const [refresh, setRefresh] = useState(0);

  const reload = useCallback(() => setRefresh(r => r + 1), []);
  useEffect(() => {
    const controller = new AbortController();
    setBusy(true); setError(""); setReport(null);
    async function getData() {
      try {
        const response = await fetch("/api/nba/scan?day=" + day, { cache: "no-store", signal: controller.signal });
        const data = await response.json();
        if (!response.ok) throw new Error(typeof data.message === "string" ? data.message : "無法讀取 NBA 資料。");
        if (!Array.isArray(data.games) || !Array.isArray(data.candidates)) throw new Error("賽事資料格式錯誤。");
        if (!controller.signal.aborted) { setReport(data as ScanResponse); setNow(Date.now()); }
      } catch (e) {
        if (!controller.signal.aborted) setError(e instanceof Error ? e.message : "無法取得資料，請稍後重試。");
      } finally { if (!controller.signal.aborted) setBusy(false); }
    }
    void getData();
    return () => controller.abort();
  }, [day, refresh]);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const active = useMemo(() => (report?.candidates || []).filter(c => isCurrentCandidate(c, now)), [report, now]);
  const qualified = active.filter(c => c.ev > 0 && c.ev + 1e-10 >= threshold / 100);
  const games = report?.games || [];
  const gameById = useMemo(() => new Map((report?.games || []).map(g => [g.id, g])), [report]);
  const shown = qualified.filter(c => market === "all" || c.market === market).filter(c => {
    const game = gameById.get(c.eventId);
    const text = [c.selection, c.book, game?.home, game?.away].join(" ").toLowerCase();
    return text.includes(query.trim().toLowerCase());
  });
  const date = report?.date || taipeiDayBounds(day, now).date;
  const officialPresent = report?.scheduleStatus === "ok";
  const hasOdds = report?.oddsStatus === "ok";
  return <div className="mt-6 space-y-6">
    <section className="rounded-[26px] border border-[#eaddc8] bg-white p-4 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-xs font-black uppercase tracking-[.15em] text-[#b2822c]">台灣時間</div>
          <h2 className="mt-1 text-xl font-black">{date} 賽程</h2>
          <p className="mt-1 text-sm text-[#87796c]">資料商：The Odds API · 美國區多家市場</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <div className="flex rounded-xl border border-[#ecdfca] bg-[#fbf7ef] p-1" aria-label="選擇賽事日期">
            {([{ key: "today", label: "今日" }, { key: "tomorrow", label: "明日" }] as const).map(d =>
              <button type="button" key={d.key} aria-pressed={day === d.key} onClick={() => setDay(d.key)} className={"rounded-lg px-4 py-2 text-sm font-bold " + (day === d.key ? "bg-[#f8cc59] text-[#463b2b]" : "text-[#827367]")}>{d.label}</button>
            )}
          </div>
          <button type="button" disabled={busy} onClick={reload} className="rounded-xl border border-[#dfcfb2] bg-white px-4 py-2 text-sm font-bold text-[#765b30] hover:bg-[#fff5d9] disabled:opacity-50">{busy ? "同步中…" : "更新資料"}</button>
        </div>
      </div>
      <div className="mt-4 rounded-xl border border-[#e9e1d2] bg-[#fbf8f2] p-3 text-sm text-[#77695c]" role="status">
        {busy ? "正在讀取真實賽程與賠率…" : error ? error : report?.message || (report?.updatedAt ? "最新有效報價時間：" + stamp(report.updatedAt) + "（台灣時間）" : "已讀取資料，但目前尚無有效報價。")}
      </div>
      {!busy && !error && report && <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: "已取得賽事", value: officialPresent ? String(games.length) : "—", hint: officialPresent ? "今日／明日實際賽程" : "資料來源未成功", color: "bg-[#fff7d9]" },
          { label: "雙邊市場報價", value: hasOdds ? String(report.counts.quotes) : "—", hint: "所有可讀取的完整雙邊報價", color: "bg-[#eaf7ff]" },
          { label: "符合 EV 門檻", value: hasOdds ? String(qualified.length) : "—", hint: "已排除過期與開賽市場", color: "bg-[#e8faf1]" },
          { label: "最高估計 EV", value: qualified.length ? signedPct(Math.max(...qualified.map(c => c.ev))) : "—", hint: "市場共識估算，非保證收益", color: "bg-[#f2ecff]" },
        ].map(s => <article key={s.label} className={s.color + " rounded-2xl border border-white p-4"}>
          <p className="text-sm font-bold text-[#706051]">{s.label}</p><strong className="mt-2 block text-2xl font-black tabular-nums sm:text-3xl">{s.value}</strong>
          <p className="mt-1 text-xs leading-5 text-[#887969]">{s.hint}</p>
        </article>)}
      </div>}
    </section>
    <section className="rounded-[26px] border border-[#eadfce] bg-white p-4 shadow-sm sm:p-6">
      <h2 className="text-xl font-black">實際賽程</h2>
      <p className="mt-1 text-sm text-[#88796d]">顯示資料商取得的賽事；缺少報價不代表沒有比賽。</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {games.map(game => <article key={game.id} className="rounded-2xl border border-[#ebdfca] bg-[#fffdf9] p-4">
          <div className="flex justify-between gap-3 text-xs font-bold text-[#9a805b]"><span>台灣 {time(game.start)}</span><span className={game.startMs <= now ? "text-[#a38c81]" : "text-[#468365]"}>{game.startMs <= now ? "已到開賽時間" : "未開賽"}</span></div>
          <div className="mt-3 flex items-center justify-between gap-2"><span className="font-black">{game.away}</span><span className="font-bold text-[#b69d78]">@</span><span className="text-right font-black">{game.home}</span></div>
          <div className="mt-3 flex flex-wrap gap-1.5 text-xs">
            {game.availableMarkets.map(m => <span key={m} className="rounded-md bg-[#f5ead6] px-2 py-1 text-[#846d4d]">{MARKET_NAMES[m]}</span>)}
            <span className="rounded-md bg-[#f4f2ed] px-2 py-1 text-[#8e8073]">{game.bookmakerCount ? game.bookmakerCount + " 家報價" : "尚無雙邊報價"}</span>
          </div>
        </article>)}
        {!games.length && <div className="col-span-full rounded-2xl bg-[#faf7f1] px-4 py-8 text-center text-sm text-[#8d8073]">{busy ? "同步賽程中…" : officialPresent ? "此日期目前沒有已取得的 NBA 賽事。" : "賽程尚未取得，請稍後更新。"}</div>}
      </div>
    </section>
    <section className="rounded-[26px] border border-[#eadfce] bg-white p-4 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h2 className="text-xl font-black">正期望值候選</h2><p className="mt-1 text-sm text-[#88796d]">排除未達門檻、過期報價、同盤口參考不足及無法估計走盤的市場。</p></div>
        <span className="rounded-full bg-[#e6f7ee] px-3 py-1 text-xs font-bold text-[#397956]">{shown.length} 個候選</span>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        {options.map(o => <button key={o.key} type="button" aria-pressed={market === o.key} onClick={() => setMarket(o.key)} className={"rounded-xl border px-4 py-2 text-sm font-bold " + (market === o.key ? "border-[#d9b35e] bg-[#fff2c9] text-[#85601e]" : "border-[#eadfce] bg-white text-[#786b5e]")}>{o.label}</button>)}
      </div>
      <div className="mt-4 grid gap-4 rounded-2xl border border-[#ede2d0] bg-[#fffcf7] p-4 sm:grid-cols-2">
        <label className="block text-sm font-bold text-[#77685c]">最低估計 EV：<span className="font-black text-[#437858]">+{threshold.toFixed(1)}%</span>
          <input type="range" min={0} max={20} step={0.5} value={threshold} onChange={e => setThreshold(Number(e.target.value))} className="mt-2 block w-full accent-[#50876a]" />
        </label>
        <label className="block text-sm font-bold text-[#77685c]">搜尋球隊／報價來源
          <input value={query} onChange={e => setQuery(e.target.value)} placeholder="例如 雷霆" className="mt-2 block w-full rounded-xl border border-[#e5d8c3] bg-white px-3 py-2 font-medium outline-none focus:border-[#d6a64b]" />
        </label>
      </div>
      <div className="mt-4 space-y-3">
        {shown.map(c => {
          const game = gameById.get(c.eventId);
          return <article key={c.key} className="rounded-2xl border border-[#d8e9dd] bg-[#fafffc] p-4">
            <div className="flex items-start justify-between gap-3"><div><p className="text-xs font-bold text-[#8c8075]">{game?.away} @ {game?.home} · {MARKET_NAMES[c.market]}</p><h3 className="mt-1 text-lg font-black">{c.selection}</h3><p className="mt-1 text-xs text-[#8b7a65]">報價來源：{c.book}</p></div>
              <div className="rounded-xl bg-[#e4f5e9] px-3 py-2 text-right text-[#34744f]"><span className="block text-xs font-bold">估計 EV</span><strong className="block text-xl font-black tabular-nums">{signedPct(c.ev)}</strong></div></div>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[["十進位賠率", c.odds.toFixed(2)], ["市場估計勝率", pct(c.probability)], ["盈虧平衡勝率", pct(c.breakEven)], ["其他參考莊家", c.referenceBooks.length + " 家"]].map(([label, value]) =>
                <div key={label} className="rounded-xl border border-[#e9e8dc] bg-white p-3"><div className="text-xs text-[#8e7e70]">{label}</div><div className="mt-1 font-black tabular-nums">{value}</div></div>
              )}
            </div>
            <Detail item={c} />
          </article>;
        })}
        {!shown.length && <div className="rounded-2xl border border-dashed border-[#e1d4bf] bg-[#fcf9f3] p-8 text-center"><h3 className="font-black text-[#635749]">{busy ? "正在掃描…" : "目前沒有符合條件的候選"}</h3><p className="mt-2 text-sm text-[#887a6b]">{busy ? "請稍候，正在取得資料商報價。" : "沒有可靠價格優勢時，不提供選項；可稍後更新資料或檢查篩選條件。"}</p></div>}
      </div>
      {report && <p className="mt-4 text-xs leading-6 text-[#837668]">排除的雙邊報價：過期／時間異常 {report.counts.stale} 組、整數盤未估走盤 {report.counts.wholeLine} 組、參考來源不足 {report.counts.insufficient} 組、已到開賽時間 {report.counts.started} 組。</p>}
    </section>
    <section className="rounded-[24px] border border-[#e8dfd0] bg-[#fffdf9] p-5 text-sm leading-7 text-[#807164]">
      <h2 className="text-base font-black text-[#504236]">計算與限制</h2>
      <p className="mt-2">每個候選排除目標莊家，至少使用兩家同盤口的其他新鮮報價；將雙邊隱含機率去水，取中位數作為機率估計。EV = 估計勝率 × 十進位賠率 − 1。</p>
      <p>資料最多快取 15 分鐘；報價超過 {MAX_QUOTE_AGE_MS / 60000} 分鐘、已開賽、沒有走盤機率的整數盤均不列為候選。每次更新不保證資料商回傳新價格。</p>
      <p>市場共識並非真實勝率，也未經樣本外驗證。本系統僅供價格分析，不會自動下單；不會將未驗證的場次寫入既有歷史勝率。</p>
    </section>
  </div>;
}
