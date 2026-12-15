"use client";
import { useId, useState, useRef } from "react";
import { suggestions } from "@/services/pt-search";
import type { Food } from "@/services/pt-library";

export function FoodInput({
  initial,
  custom,
}: {
  initial?: string;
  custom: Food[];
}) {
  const id = useId(),
    ref = useRef<HTMLTextAreaElement>(null);
  const [options, setOptions] = useState<ReturnType<typeof suggestions>>([]);
  const [active, setActive] = useState(-1);
  function refresh(el: HTMLTextAreaElement) {
    setOptions(suggestions(el.value, el.selectionStart, custom));
    setActive(-1);
  }
  function choose(i: number) {
    const el = ref.current,
      option = options[i];
    if (!el || !option) return;
    el.value = option.value;
    el.focus();
    el.setSelectionRange(option.caret, option.caret);
    setOptions([]);
  }
  return (
    <div
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOptions([]);
      }}
    >
      <textarea
        className="w-full rounded-xl bg-black/40 p-3"
        ref={ref}
        required
        name="description"
        maxLength={500}
        placeholder="2 chapati, 1 wati dal, 100 g rice"
        defaultValue={initial}
        aria-label="Foods and quantities"
        aria-autocomplete="list"
        aria-controls={id}
        aria-activedescendant={options[active] ? id + active : undefined}
        onChange={(e) => refresh(e.currentTarget)}
        onClick={(e) => refresh(e.currentTarget)}
        onKeyDown={(e) => {
          if (!options.length || e.nativeEvent.isComposing) return;
          if (e.key === "Escape") {
            setOptions([]);
            return;
          }
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            setActive(
              (active +
                (e.key === "ArrowDown" ? 1 : active < 0 ? 0 : -1) +
                options.length) %
                options.length,
            );
            return;
          }
          if (e.key === "Enter") {
            e.preventDefault();
            choose(Math.max(active, 0));
          }
        }}
      />
      <div
        id={id}
        role="listbox"
        aria-label="Suggested foods"
        className="divide-y divide-white/10 overflow-hidden rounded-xl bg-black/30"
      >
        {options.map(({ row, food, kcal }, i) => (
          <button
            key={row.name}
            type="button"
            id={id + i}
            role="option"
            aria-selected={active === i}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => choose(i)}
            className="flex w-full items-center justify-between gap-2 p-3 text-left text-sm hover:bg-white/10 aria-selected:bg-white/10"
          >
            <span>
              {food}
              <small className="block text-white/60">{row.source}</small>
            </span>
            <b className="shrink-0 text-amber-300">{kcal} kcal</b>
          </button>
        ))}
      </div>
    </div>
  );
}
