import { FoodCredits } from "@/components/diet/food-credits";
import { requireActiveRole } from "@/lib/auth/authorize";
import { customFoods } from "@/services/pt-custom";
import {
  base,
  catalogWith,
  key,
  names,
  parsePortion,
  portions,
  type Food,
} from "@/services/pt-library";
import { prisma } from "@/lib/database/prisma";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
const path = "/admin/foods";
async function update(form: FormData) {
  "use server";
  await requireActiveRole(["ADMIN"]);
  const validName = z
    .string()
    .trim()
    .min(2)
    .max(80)
    .refine(
      (s) =>
        /^\p{L}/u.test(s) &&
        portions(s).length === 1 &&
        parsePortion(s).food === key(s),
    );
  const name = String(form.get("name")).trim();
  if (form.get("remove") === "yes") {
    const original = base.find((row) => key(row.name) === key(name));
    if (original) {
      const { aliases, serving, kcal, liquid, source, cup, measures } =
        original;
      await prisma.$executeRaw`UPDATE zenith_app."PtFood" SET aliases=${aliases}::text[],serving=${serving},kcal=${kcal},liquid=${liquid},source=${source},catalog=${JSON.stringify({ cup, measures })}::jsonb WHERE "name"=${original.name} AND catalog IS NULL`;
    } else
      await prisma.$executeRaw`DELETE FROM zenith_app."PtFood" WHERE "name"=${name} AND catalog IS NULL`;
  } else {
    const parsed = z
      .object({
        name: validName,
        kcal: z.coerce.number().positive().max(1000),
        serving: z.coerce.number().positive().max(5000),
        source: z.string().trim().min(2).max(80),
        aliases: z.array(validName).max(15),
        liquid: z.boolean(),
      })
      .safeParse({
        name,
        kcal: form.get("kcal"),
        serving: form.get("serving"),
        source: form.get("source"),
        aliases: String(form.get("aliases") || "")
          .split(",")
          .map((x) => x.trim())
          .filter(Boolean),
        liquid: form.has("liquid"),
      });
    if (!parsed.success) redirect(path + "?error=invalid");
    const food = parsed.data;
    const saved = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(415221)`;
      const existing = await tx.$queryRaw<
        Food[]
      >`SELECT * FROM zenith_app."PtFood" WHERE catalog IS NULL`;
      const rows = [...existing, ...base];
      const canonical =
        rows.find((r) => key(r.name) === key(name))?.name ?? name;
      const pending = new Set(names(food));
      if (
        rows.some(
          (r) =>
            key(r.name) !== key(name) && names(r).some((n) => pending.has(n)),
        )
      )
        return false;
      const { kcal, serving, source, liquid } = food;
      const aliases = [...new Set(food.aliases.map(key))].filter(
        (a) => a !== key(name),
      );
      await tx.$executeRaw`INSERT INTO zenith_app."PtFood" ("name","kcal","serving","source","aliases","liquid") VALUES (${canonical},${kcal},${serving},${source},${aliases}::text[],${liquid}) ON CONFLICT ("name") DO UPDATE SET "kcal"=EXCLUDED."kcal","serving"=EXCLUDED."serving","source"=EXCLUDED."source","aliases"=EXCLUDED."aliases","liquid"=EXCLUDED."liquid","catalog"=NULL`;
      return true;
    });
    if (!saved) redirect(path + "?error=alias");
  }
  revalidatePath("/diet-logging");
  redirect(path + "?saved=1");
}
function Editor({ row }: { row?: Food }) {
  return (
    <form
      action={update}
      className="space-y-3 rounded-xl bg-white/5 p-4 [&_input]:rounded-lg [&_input]:bg-black/40 [&_input]:p-2"
    >
      <input
        className="w-full"
        required
        name="name"
        placeholder="Food name"
        defaultValue={row?.name}
        readOnly={!!row}
      />
      <input
        className="w-full"
        name="aliases"
        placeholder="Other spellings, separated by commas"
        defaultValue={row?.aliases.join(", ")}
      />
      <label className="block">
        <input type="checkbox" name="liquid" defaultChecked={row?.liquid} />{" "}
        Drink (use ml)
      </label>
      <label className="block">
        kcal per 100 g or ml
        <input
          className="w-full"
          name="kcal"
          required
          type="number"
          min=".01"
          step="any"
          max="1000"
          defaultValue={row?.kcal}
        />
      </label>
      <label className="block">
        Single serving in g or ml
        <input
          className="w-full"
          name="serving"
          required
          type="number"
          min=".01"
          step="any"
          max="5000"
          defaultValue={row?.serving}
        />
      </label>
      <input
        className="w-full"
        name="source"
        placeholder="Nutrition source or product label"
        required
        defaultValue={row?.source}
      />
      <button className="rounded-lg bg-amber-300 p-2 text-black">
        Save food
      </button>
      {row && (
        <details>
          <summary>Remove from custom library</summary>
          <button name="remove" value="yes" className="text-red-300">
            Confirm removal
          </button>
        </details>
      )}
    </form>
  );
}
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; saved?: string }>;
}) {
  await requireActiveRole(["ADMIN"]);
  const rows = await customFoods(),
    params = await searchParams;
  return (
    <main className="mx-auto max-w-lg space-y-4 p-5">
      <h1 className="text-2xl font-bold">Food Library</h1>
      <p>
        {catalogWith(rows).length.toLocaleString("en-IN")} foods · {rows.length}{" "}
        custom
      </p>
      <p className="text-sm text-white/70">
        Use the same name to override a built-in food for future meals.
        Previously saved calories stay unchanged.
      </p>
      {params.error ? (
        <p role="alert">
          {params.error === "alias"
            ? "That spelling belongs to another food."
            : "Check the values. Use names without quantities or serving units."}
        </p>
      ) : params.saved ? (
        <p>Library updated.</p>
      ) : null}
      <Editor />
      <FoodCredits />
      {rows.map((row) => (
        <details key={row.name}>
          <summary>
            {row.name} · {row.kcal} kcal / 100 {row.liquid ? "ml" : "g"}
          </summary>
          <Editor row={row} />
        </details>
      ))}
    </main>
  );
}
