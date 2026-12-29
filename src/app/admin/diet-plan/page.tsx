import { requireActiveRole } from "@/lib/auth/authorize";
import { pendingRequests, pendingRequest } from "@/services/diet-request";
import { Editor } from "./editor";
import Link from "next/link";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ id?: string; sent?: string }>;
}) {
  await requireActiveRole(["ADMIN"]);
  const { id, sent } = await searchParams;
  const request = id ? await pendingRequest(id) : null;
  const rows = request ? [] : await pendingRequests();
  return (
    <main className="safe-x mx-auto max-w-2xl space-y-5 px-4 py-6">
      <h1 className="text-3xl font-black">Diet Plan</h1>
      {request ? (
        <>
          <Link href="/admin/diet-plan" className="block text-amber-200">
            ← Pending requests
          </Link>
          <h2 className="text-xl font-bold">
            {request.fullName} · {request.admissionId.startsWith("inquiry:") ? "Free diet inquiry" : request.admissionId}
          </h2>
          <details
            open
            className="rounded-2xl border border-white/10 bg-white/5 p-4"
          >
            <summary className="cursor-pointer font-semibold">
              Consultation answers
            </summary>
            <table className="mt-3 w-full table-fixed text-left text-sm [overflow-wrap:anywhere]">
              <tbody>
                {Object.entries(request.answers)
                  .filter(([, v]) => v)
                  .map(([k, v]) => (
                    <tr key={k} className="border-t border-white/10">
                      <th className="w-2/5 py-2 pr-2 font-medium capitalize text-white/60">
                        {k.replace(/([A-Z])/g, " $1")}
                      </th>
                      <td className="whitespace-pre-line py-2">{v}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </details>
          <Editor
            key={request.id}
            id={request.id}
            name={request.fullName}
            code={request.admissionId}
          />
        </>
      ) : (
        <>
          {sent === "1" && (
            <p
              role="status"
              className="rounded-xl bg-emerald-400/10 p-3 text-emerald-200"
            >
              Plan sent to the member’s Diet section.
            </p>
          )}
          {id && <p>This request is no longer pending.</p>}
          <h2 className="font-bold text-amber-200">
            Pending requests · {rows.length}
          </h2>
          {!rows.length && (
            <p className="text-white/60">
              All caught up. New consultations will appear here.
            </p>
          )}
          {rows.map((row) => (
            <Link
              prefetch={false}
              key={row.id}
              href={"/admin/diet-plan?id=" + row.id}
              className="flex items-center justify-between gap-2 rounded-2xl border border-white/10 bg-[#10241e] p-4"
            >
              <div>
                <b>{row.fullName}</b>
                <p className="text-sm text-white/60">
                  {row.admissionId.startsWith("inquiry:") ? "Free diet inquiry" : row.admissionId} ·{" "}
                  {row.createdAt.toLocaleDateString("en-IN", {
                    timeZone: "Asia/Kolkata",
                    dateStyle: "medium",
                  })}
                </p>
              </div>
              <span className="text-amber-200">Review ›</span>
            </Link>
          ))}
        </>
      )}
    </main>
  );
}
