import type { DietPlan } from "@/lib/diet-plan";
import { DownloadPlan } from "./download-plan";
import { ArrowRight, ChevronDown } from "lucide-react";

export function PlanCard({
  plan: p,
  mealsOnly = false,
}: {
  plan: DietPlan;
  mealsOnly?: boolean;
}) {
  const main = p.hasAdjustedMeals ? p.meals.filter((m) => m.adjusted) : p.meals;
  const extras = p.hasAdjustedMeals ? p.meals.filter((m) => !m.adjusted) : [];
  return (
    <section className="min-w-0 space-y-5 [overflow-wrap:anywhere]">
      {!mealsOnly && (
        <div className="overflow-hidden rounded-3xl border border-[#dabc5a]/40 bg-gradient-to-br from-[#173c31] to-[#0c1b17] shadow-lg">
          <div className="p-5">
            <p className="text-xs font-bold uppercase tracking-[.18em] text-[#e5c553]">
              Zenith Fitness · {p.target ? "Daily target" : "Diet plan"}
            </p>
            {p.target && (
              <h2 className="mt-2 text-4xl font-black tracking-tight text-amber-100">
                {p.target}
                <span className="text-lg">/day</span>
              </h2>
            )}
            {p.maintenance && (
              <p className="mt-1 text-sm text-white/70">
                Maintenance · {p.maintenance}/day
              </p>
            )}
            <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {p.macros.map(
                ([label, value], i) =>
                  value && (
                    <div className="rounded-2xl bg-black/25 p-3" key={label}>
                      <div className="text-xs text-white/75">
                        {["🥩", "🍚", "🥑", "🥗"][i]} {label}
                      </div>
                      <b className="mt-1 block text-xl">{value}</b>
                    </div>
                  ),
              )}
            </div>
          </div>
          {(p.current || p.weight || p.goal || p.duration) && (
            <div className="border-t border-white/10 bg-black/20 p-5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs text-white/70">Current weight</p>
                  <b className="text-2xl">{p.current || "—"}</b>
                </div>
                <ArrowRight className="text-amber-300" />
                <div className="text-right">
                  <p className="text-xs text-white/70">Target weight</p>
                  <b className="text-2xl text-amber-200">{p.weight || "—"}</b>
                </div>
              </div>
              <p className="mt-2 text-sm text-white/70">
                {[p.goal, p.duration].filter(Boolean).join(" · ")}
              </p>
            </div>
          )}
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-bold">
          {p.meals.length ? "Daily meals" : "Diet plan"}
        </h2>
        {!mealsOnly && <DownloadPlan plan={p} />}
      </div>
      {p.guidance.length > 0 && (
        <div className="space-y-1 rounded-2xl bg-amber-200/10 p-4 text-sm text-amber-100">
          {p.guidance.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </div>
      )}
      <div className="space-y-3">
        {main.map((m, i) => (
          <details
            key={i}
            open={/breakfast/i.test(m.title)}
            className="group rounded-2xl border border-white/10 bg-[#10241e] p-4"
          >
            <summary className="flex cursor-pointer list-none items-center justify-between gap-2">
              <div>
                {m.time && (
                  <p className="text-xs font-bold tracking-wide text-[#e5c553]">
                    {m.time}
                  </p>
                )}
                <h3 className="mt-1 font-bold">{m.title}</h3>
                <p className="mt-1 text-xs text-white/65">
                  {[
                    m.energy,
                    m.protein && m.protein + " protein",
                    m.alternatives.length
                      ? m.alternatives.length + " alternatives"
                      : "",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
              <ChevronDown
                className="shrink-0 group-open:rotate-180"
                size={18}
              />
            </summary>
            {m.main.length > 0 && (
              <ul className="mt-3 list-disc space-y-1 pl-5 text-sm leading-6 marker:text-amber-300">
                {m.main.map((s, j) => (
                  <li key={j}>{s}</li>
                ))}
              </ul>
            )}
            {m.notes.length > 0 && (
              <div className="mt-2 text-sm text-white/80">
                {m.notes
                  .slice(0, m.main.length ? 1 : m.notes.length)
                  .map((note, j) => (
                    <p key={j}>{note}</p>
                  ))}
              </div>
            )}
            {(m.alternatives.length > 0 ||
              (m.main.length > 0 && m.notes.length > 1)) && (
              <details className="mt-3">
                <summary className="cursor-pointer text-sm font-semibold text-emerald-200">
                  Options &amp; notes
                </summary>
                {m.alternatives.length > 0 && (
                  <div className="mt-3 rounded-xl bg-emerald-400/10 p-3 text-sm">
                    <b className="text-emerald-200">Alternatives</b>
                    <ul className="mt-1 list-disc space-y-1 pl-4">
                      {m.alternatives.map((s, j) => (
                        <li key={j}>{s}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {m.main.length > 0 &&
                  m.notes.slice(1).map((s, j) => (
                    <p key={j} className="mt-2 text-sm leading-6 text-white/75">
                      {s}
                    </p>
                  ))}
              </details>
            )}
          </details>
        ))}
      </div>
      {extras.length > 0 && (
        <details className="rounded-2xl bg-white/5 p-4">
          <summary className="cursor-pointer font-bold">
            Water, workout notes &amp; optional items
          </summary>
          {extras.map((m, i) => (
            <div key={i} className="mt-3 border-t border-white/10 pt-3 text-sm">
              <b className="text-amber-200">
                {m.time} {m.title}
              </b>
              {m.main.concat(m.notes).map((line, j) => (
                <p key={j} className="mt-1">
                  {line}
                </p>
              ))}
              {m.alternatives.length > 0 && (
                <details className="mt-2">
                  <summary>Alternatives</summary>
                  {m.alternatives.map((l, j) => (
                    <p key={j}>{l}</p>
                  ))}
                </details>
              )}
            </div>
          ))}
        </details>
      )}
      <details
        open={!p.meals.length}
        className="rounded-2xl border border-amber-300/30 p-4"
      >
        <summary className="cursor-pointer font-bold text-amber-200">
          Read the full diet plan
        </summary>
        {p.sections.map((section, i) => (
          <section key={i} className="mt-6 space-y-2 text-sm leading-6">
            <h3 className="border-b border-white/15 pb-2 font-bold text-amber-200">
              {section.title}
            </h3>
            {section.lines.map((s, j) =>
              s.includes(" | ") ? (
                <div
                  className="flex flex-wrap justify-between gap-2 rounded-lg bg-white/5 p-2"
                  key={j}
                >
                  {s.split(" | ").map((cell, k) => (
                    <span key={k}>{cell}</span>
                  ))}
                </div>
              ) : (
                <p
                  className={
                    s.endsWith(":") || /^Option \d|^[A-Z][A-Z /-]{4}/.test(s)
                      ? "pt-2 font-bold text-emerald-200"
                      : "text-white/80"
                  }
                  key={j}
                >
                  {s}
                </p>
              ),
            )}
          </section>
        ))}
      </details>
    </section>
  );
}
