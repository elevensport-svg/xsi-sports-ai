import { NextResponse } from "next/server";
import { getCurrentUserMembership } from "../../../../lib/membership";
import { analyzeNba, taipeiDayBounds, type DayChoice, type EventInfo, type OddsEvent, type ScanResponse } from "../../../../lib/nba/ev";

export const dynamic = "force-dynamic";
export const maxDuration = 30;
const BASE = "https://api.the-odds-api.com/v4/sports/basketball_nba/";
const CACHE_SECONDS = 900;
const privateHeaders = { "Cache-Control": "private, no-store" };
type DataResult<T> = { status: "ok" | "unavailable" | "quota"; items: T[] };

async function provider<T>(endpoint: "events" | "odds", key: string, choice: DayChoice, now: number): Promise<DataResult<T>> {
  const bounds = taipeiDayBounds(choice, now);
  const url = new URL(endpoint, BASE);
  url.searchParams.set("dateFormat", "iso");
  url.searchParams.set("commenceTimeFrom", bounds.from);
  url.searchParams.set("commenceTimeTo", bounds.to);
  if (endpoint === "odds") {
    url.searchParams.set("regions", "us");
    url.searchParams.set("markets", "h2h,spreads,totals");
    url.searchParams.set("oddsFormat", "decimal");
  }
  try {
    // Shared server cache by day and endpoint. API key is only transmitted to its provider.
    const response = await fetch(url, {
      headers: { "x-api-key": key, Accept: "application/json" },
      next: { revalidate: CACHE_SECONDS },
      signal: AbortSignal.timeout(12_000),
    });
    if (!response.ok) return { status: [401, 403, 429].includes(response.status) ? "quota" : "unavailable", items: [] };
    const data: unknown = await response.json();
    return Array.isArray(data) ? { status: "ok", items: data as T[] } : { status: "unavailable", items: [] };
  } catch {
    // Never send provider URLs, upstream bodies, or secrets back to a member.
    return { status: "unavailable", items: [] };
  }
}

export async function GET(request: Request) {
  const membership = await getCurrentUserMembership();
  if (!membership.isLoggedIn) return NextResponse.json({ message: "請先登入會員。" }, { status: 401, headers: privateHeaders });
  if (!membership.isVip) return NextResponse.json({ message: "此功能僅限有效 VIP 會員。" }, { status: 403, headers: privateHeaders });

  const selected = new URL(request.url).searchParams.get("day") || "tomorrow";
  if (selected !== "today" && selected !== "tomorrow") return NextResponse.json({ message: "僅支援今日與明日賽事。" }, { status: 400, headers: privateHeaders });
  const choice: DayChoice = selected;
  const start = Date.now();
  const key = process.env.ODDS_API_KEY?.trim();
  if (!key) {
    const data: ScanResponse = { ...analyzeNba([], [], choice, start), scheduleStatus: "unavailable", oddsStatus: "missing",
      message: "管理者尚未設定 ODDS_API_KEY，暫時無法取得賽程與賠率。" };
    return NextResponse.json(data, { headers: privateHeaders });
  }

  // An unpriced schedule remains visible if the paid odds endpoint is temporarily unavailable.
  const schedule = await provider<EventInfo>("events", key, choice, start);
  const quote = schedule.status === "ok" && schedule.items.length === 0
    ? { status: "ok" as const, items: [] as OddsEvent[] }
    : await provider<OddsEvent>("odds", key, choice, start);
  // Keep the original date if midnight crosses during the upstream requests.
  const report = analyzeNba(schedule.items, quote.items, choice, start);
  const scheduleStatus = schedule.status === "ok" || quote.status === "ok" ? "ok" : "unavailable";
  const data: ScanResponse = {
    ...report, scheduleStatus, oddsStatus: quote.status,
    message: quote.status === "quota" ? "賠率資料商拒絕請求，可能金鑰失效或額度不足，請聯絡管理者。"
      : quote.status === "unavailable" ? "目前無法取得真實賠率，暫不提供任何 EV 候選。"
      : schedule.status !== "ok" ? "完整賽程暫時無法取得，目前僅顯示賠率服務有提供的賽事。" : null,
  };
  return NextResponse.json(data, { headers: privateHeaders });
}
