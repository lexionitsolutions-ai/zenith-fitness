"use client";

import { useEffect, useState } from "react";
import { Bell, ChevronLeft, ChevronRight, RefreshCw, Search } from "lucide-react";
import type { ReminderDelivery, RenewalReminderHistory } from "@/services/renewal-reminder-history.service";

const milestones = [5, 3, 1] as const;
const date = (value: string) => new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(value));
const time = (value: string) => new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }).format(new Date(value));
const platform = (value: string | null) => value === "IOS" ? "iPhone" : value === "ANDROID" ? "Android" : "Device";

function MilestoneStatus({ deliveries, days }: { deliveries: ReminderDelivery[]; days: number }) {
  const records = deliveries.filter(row => row.days === days);
  if (!records.length) return <p className="text-sm text-white/40">No record</p>;
  const sent = records.filter(row => row.status === "SENT").sort((a,b) => (b.sentAt ?? "").localeCompare(a.sentAt ?? ""));
  const failed = records.filter(row => row.status === "FAILED").length;
  const pending = records.filter(row => row.status === "PENDING").length;
  const skipped = records.filter(row => row.status === "SKIPPED").length;
  return <div className="text-sm">
    {sent.length > 0 && <><p className="font-bold text-emerald-300">Sent</p><p className="mt-1 text-xs text-white/65">{time(sent[0].sentAt ?? sent[0].createdAt)}</p><p className="mt-1 text-xs text-white/50">{[...new Set(sent.map(row => platform(row.platform)))].join(", ")}{sent.length > 1 ? ` · ${sent.length} devices` : ""}</p></>}
    {pending > 0 && <p className="mt-1 text-amber-200">{pending} pending</p>}
    {failed > 0 && <p className="mt-1 text-red-300">{failed} failed</p>}
    {skipped > 0 && <p className="mt-1 text-white/45">{skipped} skipped</p>}
  </div>;
}

export function RenewalReminderHistoryPanel() {
  const [data, setData] = useState<RenewalReminderHistory | null>(null);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [refresh, setRefresh] = useState(0);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setBusy(true); setError("");
      try {
        const response = await fetch(`/api/admin/notifications/renewal-history?${new URLSearchParams({ search, page: String(page) })}`, { cache: "no-store", signal: controller.signal });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error?.message ?? "Couldn't load renewal reminders.");
        if (!controller.signal.aborted) setData(result.data);
      } catch (failure) { if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : "Couldn't load renewal reminders."); }
      finally { if (!controller.signal.aborted) setBusy(false); }
    }, search ? 250 : 0);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [search, page, refresh]);
  const totalPages = Math.max(1, Math.ceil((data?.total ?? 0) / (data?.pageSize ?? 20)));
  return <section className="mt-10" aria-labelledby="renewal-history-title" aria-busy={busy}>
    <div className="flex items-start justify-between gap-3">
      <div><h2 id="renewal-history-title" className="flex items-center gap-2 text-xl font-bold"><Bell size={21} className="shrink-0 text-zenith-400" />Renewal reminder history</h2><p className="mt-2 text-sm text-white/60">See who was sent a reminder 5, 3 and 1 day before membership expiry.</p></div>
      <button type="button" onClick={() => setRefresh(value => value + 1)} disabled={busy} aria-label="Refresh renewal reminders" className="rounded-xl border border-white/15 p-3 text-zenith-300 disabled:opacity-40"><RefreshCw size={18} className={busy ? "animate-spin" : ""} /></button>
    </div>
    <div className="mt-5 grid grid-cols-3 gap-2 sm:gap-4">{milestones.map(days => {
      const summary = data?.summary.find(row => Number(row.days) === days);
      return <div key={days} className="rounded-2xl border border-zenith-400/20 bg-zenith-500/5 p-3 sm:p-4"><p className="text-xs text-white/60 sm:text-sm">{days}-day reminders sent</p><p className="mt-2 text-2xl font-bold text-zenith-300">{data ? summary?.sent ?? 0 : "—"}</p><p className="mt-1 text-xs text-white/45">{summary?.members ?? 0} members</p></div>;
    })}</div>
    <label className="mt-5 flex items-center gap-2 rounded-xl border border-white/15 bg-black/20 px-3"><Search size={18} className="shrink-0 text-white/45" /><input type="search" value={search} onChange={event => { setSearch(event.target.value); setPage(1); }} maxLength={120} placeholder="Search member name or admission ID" aria-label="Search renewal reminders" className="min-h-12 w-full min-w-0 bg-transparent text-sm outline-none" /></label>
    {error && <p role="alert" className="mt-4 rounded-xl bg-red-500/10 p-3 text-sm text-red-200">{error} <button type="button" onClick={() => setRefresh(value => value + 1)} className="underline">Try again</button></p>}
    {!data && busy && <p role="status" className="mt-5 text-sm text-white/60">Loading renewal reminders…</p>}
    {data && !data.rows.length && !error && <p className="mt-5 rounded-2xl border border-white/10 p-5 text-sm text-white/60">{search ? "No renewal reminders match this member." : "No renewal reminders have been recorded yet."}</p>}
    <div className="mt-5 space-y-4">{data?.rows.map(row => <article key={`${row.userId}:${row.expiryDate}`} className="overflow-hidden rounded-2xl border border-white/10 bg-white/[.025]">
      <div className="border-b border-white/10 p-4"><h3 className="font-bold">{row.name} <span className="ml-1 text-sm font-normal text-zenith-300">{row.admissionId ?? "No admission ID"}</span></h3><p className="mt-1 text-sm text-white/55">Membership expiry: {date(row.expiryDate)}</p></div>
      <div className="grid grid-cols-3 divide-x divide-white/10">{milestones.map(days => <div key={days} className="min-w-0 p-3 sm:p-4"><p className="mb-2 text-xs font-bold text-white/65">{days} days before</p><MilestoneStatus deliveries={row.deliveries} days={days} /></div>)}</div>
      <details className="border-t border-white/10 p-4"><summary className="cursor-pointer text-sm font-bold text-zenith-300">View messages and delivery details</summary><div className="mt-4 space-y-3">{row.deliveries.map(delivery => <div key={delivery.id} className="rounded-xl bg-black/20 p-3 text-sm">
        <p className="text-xs text-white/55">{delivery.days}-day reminder · {platform(delivery.platform)} · {delivery.status === "SENT" ? "Sent to push provider" : delivery.status.toLowerCase()}</p><p className="mt-2 font-bold">{delivery.title}</p>{delivery.message && <p className="mt-1 whitespace-pre-wrap break-words text-white/75">{delivery.message}</p>}<p className="mt-2 text-xs text-white/45">{delivery.sentAt ? `Sent ${time(delivery.sentAt)}` : `Queued ${time(delivery.createdAt)}`} IST</p>{delivery.error && <p className="mt-2 text-xs text-red-200">{delivery.error}</p>}
      </div>)}</div></details>
    </article>)}</div>
    {data && data.total > 0 && <div className="mt-5 flex items-center justify-between gap-3 text-sm"><button type="button" onClick={() => setPage(value => value - 1)} disabled={busy || page <= 1} className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-white/15 px-3 disabled:opacity-30"><ChevronLeft size={16} />Previous</button><p className="text-white/55">Page {page} of {totalPages}</p><button type="button" onClick={() => setPage(value => value + 1)} disabled={busy || page >= totalPages} className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-white/15 px-3 disabled:opacity-30">Next<ChevronRight size={16} /></button></div>}
    <p className="mt-4 text-xs leading-relaxed text-white/45">Times are in India time. “Sent” means the push provider accepted the message; it does not confirm that the member saw it. “No record” means there is no saved reminder for that stage and membership expiry.</p>
  </section>;
}
