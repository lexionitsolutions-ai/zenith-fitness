"use client";
import { mealVoiceEnabled } from "@/lib/meal-voice-enabled";
import { useId, useState, useRef, useEffect } from "react";
import { VoiceInput } from "./voice-input";
import { suggestions } from "@/services/pt-search";
import { parsePortion, portions, type Food } from "@/services/pt-library";

export function FoodInput({
  ai,
  initial,
  custom,
}: {
  ai: boolean;
  initial?: string;
  custom: Food[];
}) {
  const container = useRef<HTMLDivElement>(null);
  const serial = useRef(0);
  const [voiceAdded, setVoiceAdded] = useState(false);
  const [rows, setRows] = useState(() =>
    portions(initial || "").map(({ part }, index) => {
      const prefix = parsePortion(part).prefix;
      return {
        key: -index,
        quantity: prefix.trim(),
        food: part.slice(prefix.length).trim(),
      };
    }),
  );
  useEffect(() => {
    const form = container.current?.closest("form");
    const reset = () =>
      setRows([{ key: ++serial.current, quantity: "", food: "" }]);
    form?.addEventListener("reset", reset);
    return () => form?.removeEventListener("reset", reset);
  }, []);
  return (
    <div ref={container} className="meal-fields space-y-2">
      <input
        type="hidden"
        name="description"
        value={rows
          .map((row) => portionText(row.quantity, row.food))
          .join(", ")}
      />
      {mealVoiceEnabled && !initial && (
        <VoiceInput
          ai={ai}
          add={(items) => {
            setVoiceAdded(true);
            const added = items.map((item) => ({
              ...item,
              key: ++serial.current,
            }));
            setRows((old) => [
              ...old.filter((r) => r.food.trim() || r.quantity.trim()),
              ...added,
            ]);
          }}
        />
      )}
      {rows.map((row, index) => (
        <FoodRow
          key={row.key}
          index={index}
          custom={custom}
          quantity={row.quantity}
          food={row.food}
          update={(patch) =>
            setRows((list) =>
              list.map((item) =>
                item.key === row.key ? { ...item, ...patch } : item,
              ),
            )
          }
          remove={
            rows.length > 1
              ? () =>
                  setRows((list) => list.filter((item) => item.key !== row.key))
              : undefined
          }
          autoFocus={!voiceAdded && row.key > 0 && rows.length > 1}
        />
      ))}
      <button
        type="button"
        className="min-h-11 text-sm font-bold text-amber-200"
        onClick={() => {
          setVoiceAdded(false);
          setRows([...rows, { key: ++serial.current, quantity: "", food: "" }]);
        }}
      >
        + Add food item
      </button>
    </div>
  );
}

function portionText(quantity: string, food: string) {
  const q = quantity.trim();
  return (
    (parsePortion(q).amount === undefined ? "1 " : "") + q + " " + food.trim()
  );
}

function FoodRow({
  index,
  quantity,
  food,
  update,
  remove,
  autoFocus,
  custom,
}: {
  custom: Food[];
  index: number;
  quantity: string;
  food: string;
  update: (patch: { quantity?: string; food?: string }) => void;
  remove?: () => void;
  autoFocus: boolean;
}) {
  const id = useId(),
    ref = useRef<HTMLInputElement>(null);
  const [options, setOptions] = useState<ReturnType<typeof suggestions>>([]);
  const [active, setActive] = useState(-1);
  function refresh(el: HTMLInputElement) {
    const text = portionText(quantity, el.value);
    setOptions(
      el.value.trim().length >= 2 ? suggestions(text, text.length, custom) : [],
    );
    setActive(-1);
  }
  function choose(i: number) {
    const el = ref.current,
      option = options[i];
    if (!el || !option) return;
    update({ food: option.row.name });
    el.focus();
    setActive(-1);
    setOptions([]);
  }
  return (
    <div
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOptions([]);
      }}
    >
      <div className="flex items-end gap-2">
        <label className="w-[34%] shrink-0 text-xs text-white/70">
          Quantity
          <input
            className="mt-1 block min-h-11 w-full min-w-0 rounded-xl bg-black/40 px-2 text-base text-white"
            required
            pattern=".*\S.*"
            autoFocus={autoFocus}
            placeholder="1 bowl"
            value={quantity}
            maxLength={40}
            onChange={(e) => update({ quantity: e.target.value })}
          />
        </label>
        <label className="min-w-0 flex-1 text-xs text-white/70">
          Food item
          <input
            className="mt-1 block min-h-11 w-full min-w-0 rounded-xl bg-black/40 px-2 text-base text-white"
            ref={ref}
            required
            pattern=".*\S.*"
            maxLength={160}
            placeholder="Rice"
            value={food}
            role="combobox"
            aria-expanded={options.length > 0}
            aria-autocomplete="list"
            aria-controls={id}
            aria-activedescendant={options[active] ? id + active : undefined}
            onChange={(e) => {
              update({ food: e.currentTarget.value });
              refresh(e.currentTarget);
            }}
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
                if (active >= 0) choose(active);
                else setOptions([]);
              }
            }}
          />
        </label>
        {remove && (
          <button
            type="button"
            aria-label={`Remove food ${index + 1}`}
            onClick={remove}
            className="h-11 w-8 text-xl text-red-300"
          >
            ×
          </button>
        )}
      </div>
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
