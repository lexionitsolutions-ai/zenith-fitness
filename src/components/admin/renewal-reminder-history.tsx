"use client";

import { useEffect, useState } from "react";
import { Bell, ChevronLeft, ChevronRight, RefreshCw, Search } from "lucide-react";
import type { RenewalReminderHistory } from "@/services/renewal-reminder-history.service";

const milestones = [5, 3, 1] as const;
const date = (value: string) => new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(value));
const time = (value: string) => new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }).format(new Date(value));
function ReminderTable({ days, search }: { days: number; search: string }) {
  const [data, setData] = useState<RenewalReminderHistory | null>(null);
  const [page, setPage] = useState(1);
  const [refresh, setRefresh] = useState(0);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setBusy(true); setData(null); setError("");
      try {
        const response = await fetch(`/api/admin/notifications/renewal-history?${new URLSearchParams({ days: String(days), search, page: String(page) })}`, { cache: "no-store", signal: controller.signal });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error?.message ?? "Couldn't load renewal reminders.");
        if (!controller.signal.aborted) setData(result.data);
      } catch (failure) { if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : "Couldn't load renewal reminders."); }
      finally { if (!controller.signal.aborted) setBusy(false); }
    }, search ? 250 : 0);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [days, search, page, refresh]);
  const totalPages = Math.max(1, Math.ceil((data?.total ?? 0) / (data?.pageSize ?? 20)));
  return <section className="mt-6 overflow-hidden rounded-xl border border-white/10" aria-busy={busy}>
    <h3 className="flex items-center gap-3 bg-white/5 px-3 py-3 font-bold sm:px-5">
      {days}-day renewals
      {data && <span className="text-xs font-normal text-white/60">{data.total} records</span>}
    </h3>
    {error ? <p role="alert" className="p-4 text-red-200">{error} <button onClick={() => setRefresh(n => n + 1)} className="underline">Retry</button></p>
      : busy ? <p className="p-4 text-sm text-white/60">Loading reminders…</p>
      : !data?.rows.length ? <p className="p-4 text-sm text-white/60">No matching reminders.</p>
      : <table className="w-full table-fixed text-left text-xs sm:text-sm" aria-label={days + "-day renewals"}>
        <thead className="text-white/60"><tr>
          <th className="w-[32%] p-2 sm:px-5">Member</th>
          <th className="w-[21%] p-1">Expiry</th>
          <th className="w-[25%] p-1">Reminder</th>
          <th className="p-1">Renewed?</th>
        </tr></thead>
        <tbody>{data.rows.map(row => {
          const sent = row.deliveries.find(d => d.status === "SENT");
          const status = row.deliveries[0]?.status;
          return <tr key={row.userId + row.expiryDate} className="border-t border-white/10">
            <th scope="row" className="break-words px-2 py-3 font-semibold sm:px-5">{row.name}
              <span className="block text-xs font-normal text-white/55">{row.admissionId}</span>
            </th>
            <td className="p-1">{date(row.expiryDate)}</td>
            <td className="p-1">{sent ? <>Sent<span className="block text-xs text-white/60">{time(sent.sentAt ?? sent.createdAt)}</span></> : status?.toLowerCase() ?? "No record"}</td>
            <td className="p-1 font-semibold">{row.renewed === null ? <span className="text-white/60">Unclear</span>
              : row.renewed ? <span className="text-emerald-300">Yes</span> : <span className="text-amber-200">No</span>}</td>
          </tr>;
        })}</tbody>
      </table>}
    {totalPages > 1 && <div className="flex items-center justify-between border-t border-white/10 p-3 text-sm">
      <button disabled={busy || page <= 1} className="flex items-center disabled:opacity-30" onClick={() => setPage(n => n - 1)}><ChevronLeft size={16}/>Previous</button>
      {page} / {totalPages}
      <button disabled={busy || page >= totalPages} className="flex items-center disabled:opacity-30" onClick={() => setPage(n => n + 1)}>Next<ChevronRight size={16}/></button>
    </div>}
  </section>;
}

export function RenewalReminderHistoryPanel() {
  const [search, setSearch] = useState("");
  const [refresh, setRefresh] = useState(0);
  return <section className="mt-10">
    <div className="flex items-center justify-between">
      <h2 className="flex items-center gap-2 text-xl font-bold"><Bell size={20}/>Renewal reminder history</h2>
      <button aria-label="Refresh reminders" className="p-3" onClick={() => setRefresh(n => n + 1)}><RefreshCw size={18}/></button>
    </div>
    <label className="mt-4 flex items-center gap-2 rounded-xl border border-white/15 px-3">
      <Search size={18}/><input type="search" value={search} onChange={e => setSearch(e.target.value)} maxLength={120} placeholder="Search name or admission ID" aria-label="Search reminders" className="min-h-12 w-full min-w-0 bg-transparent text-sm"/>
    </label>
    <p className="mt-3 text-xs text-white/60">Times are in IST. Yes means a later membership in the same category is on file. Unclear means the original expiry could not be matched.</p>
    {milestones.map(days => <ReminderTable key={days + ":" + refresh + ":" + search} days={days} search={search}/>)}
  </section>;
}
