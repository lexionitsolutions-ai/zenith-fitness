"use client";
import { useActionState, useRef, startTransition } from "react";
import { save } from "./actions";
export function Form({
  op,
  planId,
  children,
  label,
}: {
  op: string;
  planId?: string;
  children?: React.ReactNode;
  label: string;
}) {
  const ref = useRef<HTMLFormElement>(null);
  const [message, action, busy] = useActionState(
    async (prev: string, data: FormData) => {
      const result = await save(prev, data);
      if (result === "Saved") window.dispatchEvent(new Event("meal-saved"));
      if (result === "Saved" && op === "meal" && !data.has("mealId"))
        ref.current?.reset();
      return result;
    },
    "",
  );
  return (
    <form
      ref={ref}
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        if (["delete", "remove"].includes(op) && !confirm(label + "?")) return;
        startTransition(() => action(data));
      }}
      className="space-y-3"
    >
      <input type="hidden" name="op" value={op} />
      <input type="hidden" name="planId" value={planId || ""} />
      {children}
      <button
        disabled={busy}
        className={
          ["delete", "remove"].includes(op)
            ? "text-sm text-red-300"
            : "rounded-xl bg-[#e5c553] px-4 py-2 font-bold text-black disabled:opacity-50"
        }
      >
        {busy ? "Saving…" : label}
      </button>
      <span role="status" className="block text-sm text-amber-200">
        {!busy && message}
      </span>
    </form>
  );
}
