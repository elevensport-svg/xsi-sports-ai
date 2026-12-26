import test from "node:test";
import assert from "node:assert/strict";
import { analyzeNba, taipeiDayBounds, isCurrentCandidate } from "../lib/nba/ev.ts";
const now = Date.parse("2026-12-22T14:00:00Z");
const update = "2026-12-22T13:55:00Z";
const event = { id: "fixture", home_team: "Los Angeles Lakers", away_team: "Golden State Warriors", commence_time: "2026-12-23T01:00:00Z" };
function book(key, a, b, market="h2h", line, last_update=update) {
  const names = market === "totals" ? ["Over", "Under"] : [event.home_team, event.away_team];
  return { key, title: key, last_update, markets: [{key: market, outcomes: [
    {name: names[0],price:a,...(line===undefined?{}:{point:line})},
    {name: names[1],price:b,...(line===undefined?{}:{point:market==="spreads"?-line:line})}
  ]}] };
}
test("Taiwan tomorrow boundaries", () => {
  const bounds=taipeiDayBounds("tomorrow",now);
  assert.equal(bounds.date,"2026-12-23");
  assert.equal(bounds.from,"2026-12-22T16:00:00Z");
  assert.equal(bounds.to,"2026-12-23T15:59:59Z");
});
test("unpriced real schedule is preserved",()=>{
  const r=analyzeNba([event],[],"tomorrow",now);
  assert.equal(r.games.length,1);assert.equal(r.candidates.length,0);
});
test("independent median, fair chance, and best candidate",()=>{
  const e={...event,bookmakers:[book("Target",2.2,1.7),book("Ref A",1.8,2.1),book("Ref B",1.8,2.1)]};
  const r=analyzeNba([event],[e],"tomorrow",now);
  const x=r.candidates.find(c=>c.book==="Target"&&c.side==="A");
  assert(x);assert.equal(x.referenceBooks.length,2);
  assert(Math.abs(x.probability-(1/1.8)/(1/1.8+1/2.1))<1e-12);
  assert(Math.abs(x.ev-(x.probability*2.2-1))<1e-12);
  assert(isCurrentCandidate(x,now));assert(!isCurrentCandidate(x,now+31*60000));
});
test("no EV if reference prices are insufficient or on different lines",()=>{
  const e={...event,bookmakers:[book("Target",2.2,1.7,"spreads",-3.5),book("Ref A",1.8,2.1,"spreads",-4.5),book("Ref B",1.8,2.1,"spreads",-3.5)]};
  const r=analyzeNba([event],[e],"tomorrow",now);
  assert.equal(r.candidates.length,0);
});
test("whole line without push estimate excluded",()=>{
  const e={...event,bookmakers:[book("A",2.2,1.7,"totals",230),book("B",1.8,2.1,"totals",230),book("C",1.8,2.1,"totals",230)]};
  const r=analyzeNba([event],[e],"tomorrow",now);assert.equal(r.candidates.length,0);assert.equal(r.counts.wholeLine,3);
});
test("stale and already started quotes excluded",()=>{
  const stale="2026-12-22T12:00:00Z";
  const e={...event,bookmakers:[book("A",2.2,1.7),book("B",1.8,2.1,"h2h",undefined,stale),book("C",1.8,2.1)]};
  let r=analyzeNba([event],[e],"tomorrow",now);assert.equal(r.candidates.length,0);assert.equal(r.counts.stale,1);
  const started={...e,commence_time:"2026-12-22T13:00:00Z"};
  r=analyzeNba([started],[started],"today",now);assert.equal(r.candidates.length,0);assert.equal(r.counts.started,3);
});
test("same bookmaker duplicate cannot count as second reference",()=>{
  const e={...event,bookmakers:[book("A",2.2,1.7),book("B",1.8,2.1),book("B",1.8,2.1)]};
  assert.equal(analyzeNba([event],[e],"tomorrow",now).candidates.length,0);
});
