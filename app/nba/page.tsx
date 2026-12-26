import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUserMembership } from "../../lib/membership";
import NbaScanner from "../../components/nba/NbaScanner";

export const dynamic = "force-dynamic";
export const metadata = { title: "NBA 正期望值分析 | XSI Sports AI" };

export default async function NbaPage() {
  const membership = await getCurrentUserMembership();
  if (!membership.isLoggedIn) redirect("/login");

  return (
    <main className="min-h-screen bg-[#fffaf3] px-4 py-8 pb-28 text-[#4a4038] sm:px-6 lg:pr-72">
      <div className="mx-auto max-w-[1250px]">
        <Link href="/" className="inline-flex rounded-full border border-[#e8dbc7] bg-white px-4 py-2 text-sm font-bold text-[#776754] hover:border-[#dcac45]">回首頁</Link>
        <section className="mt-6 rounded-[30px] border border-[#eedfc9] bg-gradient-to-br from-[#fff3ce] via-white to-[#e9f8ff] p-6 shadow-[0_12px_30px_rgba(95,75,55,0.08)] sm:p-8">
          <div className="flex flex-wrap items-center gap-3">
            <span className="rounded-full bg-[#fdf0bc] px-3 py-1 text-xs font-black tracking-[.15em] text-[#946617]">XSI NBA</span>
            <span className="rounded-full border border-[#e7d5a6] bg-white px-3 py-1 text-xs font-black text-[#8e661f]">VIP 會員專區</span>
          </div>
          <h1 className="mt-4 text-3xl font-black tracking-tight sm:text-4xl">🏀 NBA 正期望值分析</h1>
          <p className="mt-3 max-w-3xl text-sm leading-7 text-[#77685c] sm:text-base">隔日 NBA 真實賽程，同盤口比較多家賠率並估計去水後優勢。沒有符合門檻的選項時，系統保持空白。</p>
        </section>
        {membership.isVip ? <NbaScanner /> : (
          <section className="mt-6 rounded-[26px] border border-[#e9d7b5] bg-white p-8 text-center shadow-sm">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[#fff0c1] text-3xl">🔒</div>
            <h2 className="mt-4 text-xl font-black">此專區僅限有效 VIP 會員</h2>
            <p className="mt-2 text-sm text-[#8c7e70]">完成會員升級後即可查看隔日市場價格分析。</p>
            <Link href="/settings" className="mt-5 inline-block rounded-xl bg-[#f8c449] px-5 py-3 text-sm font-black text-[#3f3a36]">查看會員資格</Link>
          </section>
        )}
      </div>
    </main>
  );
}
