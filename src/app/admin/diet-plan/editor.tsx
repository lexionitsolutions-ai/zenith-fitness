"use client";
import { useActionState, useMemo, useState } from "react";
import { sendDiet } from "@/app/diet-consultation/actions";
import { preparePlan, planError } from "@/lib/diet-plan";
import { PlanCard } from "@/components/diet/plan-card";
export function Editor({
  id,
  name,
  code,
}: {
  id: string;
  name: string;
  code: string;
}) {
  const [message, send, busy] = useActionState(sendDiet, "");
  const [text, setText] = useState("");
  const [verified, setVerified] = useState(false);
  const plan = useMemo(() => preparePlan(text, code).plan, [text, code]);
  const issue = planError(plan, name);
  return (
    <form action={send} className="space-y-4">
      <input name="id" type="hidden" value={id} />
      <label className="block font-semibold">
        Personalized diet plan
        <textarea
          name="plan"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setVerified(false);
          }}
          placeholder="Paste the full Zenith Fitness plan, including Client Name: followed by the member’s full name"
          maxLength={80000}
          required
          className="mt-2 min-h-56 w-full rounded-2xl border border-white/20 bg-white/5 p-4 text-sm font-normal"
        />
      </label>
      {text && issue && (
        <p role="alert" className="text-amber-200">
          {issue}
        </p>
      )}
      {text && !issue && (
        <>
          <p className="text-sm text-white/70">
            Member preview · {name} · {code.startsWith("inquiry:") ? "Free diet inquiry" : code}
          </p>
          <PlanCard plan={plan} />
          <label className="flex items-start gap-3 rounded-xl bg-white/5 p-4">
            <input
              type="checkbox"
              className="mt-1"
              checked={verified}
              onChange={(e) => setVerified(e.target.checked)}
              name="verified"
              value="yes"
              required
            />
            I checked the plan and recipient, {name} ({code.startsWith("inquiry:") ? "Free diet inquiry" : code}).
          </label>
        </>
      )}
      <button
        disabled={!!issue || !verified || busy}
        className="w-full rounded-xl bg-[#e5c553] p-3 font-bold text-black disabled:opacity-40"
      >
        {busy ? "Sending…" : "Send diet plan"}
      </button>
      {message && <p role="alert">{message}</p>}
    </form>
  );
}
