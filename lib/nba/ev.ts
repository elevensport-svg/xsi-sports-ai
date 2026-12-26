// Pure, independently testable pricing and date utilities. No API keys.
export type Market = "h2h" | "spreads" | "totals";
export type DayChoice = "today" | "tomorrow";
export type EventInfo = {
  id: string;
  home_team: string;
  away_team: string;
  commence_time: string;
};
type Outcome = { name: string; price: number; point?: number };
type ProviderMarket = { key: string; last_update?: string; outcomes: Outcome[] };
type Book = { key: string; title: string; last_update?: string; markets: ProviderMarket[] };
export type OddsEvent = EventInfo & { bookmakers?: Book[] };

export type Candidate = {
  key: string;
  eventId: string;
  market: Market;
  line: number | null;
  side: "A" | "B";
  selection: string;
  book: string;
  odds: number;
  probability: number;
  breakEven: number;
  ev: number;
  updatedAt: string;
  updatedMs: number;
  startMs: number;
  referenceBooks: string[];
};
export type ScheduledGame = {
  id: string; home: string; away: string; start: string; startMs: number;
  bookmakerCount: number; quoteCount: number;
  availableMarkets: Market[];
};
export type ScanReport = {
  date: string;
  games: ScheduledGame[];
  candidates: Candidate[];
  counts: { quotes: number; eligible: number; stale: number; wholeLine: number; insufficient: number; started: number };
  updatedAt: string | null;
};
export type ScanResponse = ScanReport & {
  scheduleStatus: "ok" | "unavailable";
  oddsStatus: "ok" | "unavailable" | "missing" | "quota";
  message: string | null;
};

const TEAMS: Record<string, string> = {
  "Atlanta Hawks": "老鷹", "Boston Celtics": "塞爾提克", "Brooklyn Nets": "籃網",
  "Charlotte Hornets": "黃蜂", "Chicago Bulls": "公牛", "Cleveland Cavaliers": "騎士",
  "Dallas Mavericks": "獨行俠", "Denver Nuggets": "金塊", "Detroit Pistons": "活塞",
  "Golden State Warriors": "勇士", "Houston Rockets": "火箭", "Indiana Pacers": "溜馬",
  "Los Angeles Clippers": "快艇", "LA Clippers": "快艇", "Los Angeles Lakers": "湖人", "LA Lakers": "湖人",
  "Memphis Grizzlies": "灰熊", "Miami Heat": "熱火", "Milwaukee Bucks": "公鹿",
  "Minnesota Timberwolves": "灰狼", "New Orleans Pelicans": "鵜鶘", "New York Knicks": "尼克",
  "Oklahoma City Thunder": "雷霆", "Orlando Magic": "魔術", "Philadelphia 76ers": "76人",
  "Phoenix Suns": "太陽", "Portland Trail Blazers": "拓荒者", "Sacramento Kings": "國王",
  "San Antonio Spurs": "馬刺", "Toronto Raptors": "暴龍", "Utah Jazz": "爵士", "Washington Wizards": "巫師",
};
export const MARKET_NAMES: Record<Market, string> = { h2h: "獨贏", spreads: "讓分", totals: "大小分" };
export const MAX_QUOTE_AGE_MS = 30 * 60 * 1000;
export const teamName = (name: string) => TEAMS[name] || name;
export function taipeiDate(time: number | Date) {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Taipei", year: "numeric", month: "2-digit", day: "2-digit" }).format(time);
}
export function taipeiDayBounds(choice: DayChoice, now = Date.now()) {
  const date = taipeiDate(now + (choice === "tomorrow" ? 86_400_000 : 0));
  const start = Date.parse(date + "T00:00:00+08:00");
  return { date, start, end: start + 86_400_000, from: new Date(start).toISOString().replace(".000", ""), to: new Date(start + 86_399_000).toISOString().replace(".000", "") };
}
export function isCurrentCandidate(candidate: Candidate, now: number) {
  return candidate.startMs > now && candidate.updatedMs >= now - MAX_QUOTE_AGE_MS && candidate.updatedMs <= now + 60_000;
}
export function median(values: number[]) {
  const a = [...values].sort((x, y) => x - y);
  const middle = Math.floor(a.length / 2);
  return a.length % 2 ? a[middle] : (a[middle - 1] + a[middle]) / 2;
}
function validMarket(key: unknown): key is Market { return key === "h2h" || key === "spreads" || key === "totals"; }
function validEvent(event: EventInfo, start: number, end: number) {
  return event && typeof event.id === "string" && event.id.length > 0 && typeof event.home_team === "string" &&
    typeof event.away_team === "string" && Number.isFinite(Date.parse(event.commence_time)) &&
    Date.parse(event.commence_time) >= start && Date.parse(event.commence_time) < end;
}
function validPrice(price: unknown): price is number { return typeof price === "number" && Number.isFinite(price) && price > 1 && price <= 1000; }
type Quote = { bookKey: string; book: string; market: Market; line: number | null; a: number; b: number; probabilityA: number; updatedMs: number; };
function quoteFrom(event: OddsEvent, book: Book, market: ProviderMarket): Quote | null {
  if (!book || !book.key || !market || !validMarket(market.key) || !Array.isArray(market.outcomes) || market.outcomes.length !== 2) return null;
  const a = market.outcomes.find(o => o.name === (market.key === "totals" ? "Over" : event.home_team));
  const b = market.outcomes.find(o => o.name === (market.key === "totals" ? "Under" : event.away_team));
  if (!a || !b || !validPrice(a.price) || !validPrice(b.price)) return null;
  let line: number | null = null;
  if (market.key !== "h2h") {
    if (typeof a.point !== "number" || typeof b.point !== "number" || !Number.isFinite(a.point) || !Number.isInteger(a.point * 2)) return null;
    if (b.point !== (market.key === "spreads" ? -a.point : a.point)) return null;
    if (market.key === "totals" && a.point <= 0) return null;
    line = a.point === 0 ? 0 : a.point;
  }
  const noVigA = (1 / a.price) / (1 / a.price + 1 / b.price);
  return { bookKey: book.key, book: book.title || book.key, market: market.key, line, a: a.price, b: b.price, probabilityA: noVigA, updatedMs: Date.parse(market.last_update || book.last_update || "") };
}
function selection(event: OddsEvent, q: Quote, side: "A"|"B") {
  if (q.market === "totals") return (side === "A" ? "大分 " : "小分 ") + q.line;
  const team = teamName(side === "A" ? event.home_team : event.away_team);
  if (q.market === "h2h") return team + " 獨贏";
  const amount = side === "A" ? q.line! : -q.line!;
  return team + " " + (amount > 0 ? "+" : "") + amount;
}
export function analyzeNba(scheduled: EventInfo[], odds: OddsEvent[], choice: DayChoice, now = Date.now()): ScanReport {
  const bounds = taipeiDayBounds(choice, now);
  const all = new Map<string, OddsEvent>();
  for (const event of scheduled) if (validEvent(event, bounds.start, bounds.end)) all.set(event.id, { ...event, bookmakers: [] });
  for (const event of odds) if (validEvent(event, bounds.start, bounds.end)) all.set(event.id, event);
  const games: ScheduledGame[] = [], candidates = new Map<string, Candidate>();
  const counts = { quotes: 0, eligible: 0, stale: 0, wholeLine: 0, insufficient: 0, started: 0 };
  let latest = 0;
  for (const event of all.values()) {
    const quoteMap = new Map<string, Quote>();
    const startMs = Date.parse(event.commence_time);
    for (const book of Array.isArray(event.bookmakers) ? event.bookmakers : []) {
      if (!book) continue;
      for (const market of Array.isArray(book.markets) ? book.markets : []) {
        const q = quoteFrom(event, book, market);
        if (!q) continue;
        const key = [q.bookKey, q.market, q.line].join("|");
        const previous = quoteMap.get(key);
        if (!previous || q.updatedMs > previous.updatedMs) quoteMap.set(key, q);
      }
    }
    const quotes = [...quoteMap.values()];
    counts.quotes += quotes.length;
    games.push({ id: event.id, home: teamName(event.home_team), away: teamName(event.away_team), start: event.commence_time, startMs,
      bookmakerCount: new Set(quotes.map(q => q.bookKey)).size, quoteCount: quotes.length,
      availableMarkets: [...new Set(quotes.map(q => q.market))] });
    if (startMs <= now) { counts.started += quotes.length; continue; }
    const groups = new Map<string, Quote[]>();
    for (const q of quotes) {
      if (!Number.isFinite(q.updatedMs) || q.updatedMs < now - MAX_QUOTE_AGE_MS || q.updatedMs > now + 60_000) { counts.stale++; continue; }
      latest = Math.max(latest, q.updatedMs);
      // With no estimate for push probability, whole-point markets cannot be compared on unconditional EV.
      if (q.line !== null && Number.isInteger(q.line)) { counts.wholeLine++; continue; }
      const group = q.market + "|" + q.line;
      groups.set(group, [...(groups.get(group) || []), q]);
    }
    for (const group of groups.values()) {
      for (const q of group) {
        const refs = group.filter(r => r.bookKey !== q.bookKey);
        if (refs.length < 2) { counts.insufficient++; continue; }
        counts.eligible++;
        const pA = median(refs.map(r => r.probabilityA));
        const updatedMs = Math.min(q.updatedMs, ...refs.map(r => r.updatedMs));
        for (const side of ["A", "B"] as const) {
          const price = side === "A" ? q.a : q.b;
          const probability = side === "A" ? pA : 1 - pA;
          const ev = probability * price - 1;
          if (ev <= 1e-10) continue;
          const key = [event.id, q.market, q.line, side].join("|");
          const result: Candidate = { key, eventId: event.id, market: q.market, line: q.line, side, selection: selection(event, q, side),
            book: q.book, odds: price, probability, breakEven: 1 / price, ev,
            updatedMs, updatedAt: new Date(updatedMs).toISOString(), startMs,
            referenceBooks: refs.map(r => r.book) };
          const existing = candidates.get(key);
          if (!existing || result.ev > existing.ev || (result.ev === existing.ev && result.odds > existing.odds)) candidates.set(key, result);
        }
      }
    }
  }
  return { date: bounds.date, games: games.sort((a, b) => a.startMs - b.startMs),
    candidates: [...candidates.values()].sort((a, b) => b.ev - a.ev), counts,
    updatedAt: latest ? new Date(latest).toISOString() : null };
}
