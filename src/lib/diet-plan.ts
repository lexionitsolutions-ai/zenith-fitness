export type Meal = {
  title: string;
  time: string;
  main: string[];
  alternatives: string[];
  notes: string[];
  energy: string;
  protein: string;
  adjusted?: boolean;
};
export type PlanSection = { title: string; lines: string[] };

function clean(line: string) {
  return line
    .replace(/\s*\*+/g, " ")
    .replace(/🔟/gu, "10")
    .replace(/[▪✅]/gu, "• ")
    .replace(/[\p{Extended_Pictographic}\uFE0F\u200D\u20E3]/gu, "")
    .replace(/\s+/g, " ")
    .replace(/\s+:/g, ":")
    .trim();
}
const timing =
  /^(\d{1,2}:\d{2}\s*(?:[ap]\.?m\.?)?(?:\s*[-–—]\s*\d{1,2}:\d{2}\s*(?:[ap]\.?m\.?)?)?)\s*[-–—|:]\s*(.+)$/i;
const heading = /^(?:\d{1,2}[.)]?\s+[A-Z]|DISCLAIMER$)/;
const measure = /\d[\d,.]*(?:\s*[-–—]\s*\d[\d,.]*)?\s*(?:kg|kcal|grams?|g)\b/i;
export function parsePlan(text: string) {
  const lines = text
    .split(/\r?\n/)
    .map(clean)
    .filter((l) => l && !/^[-–━─_=]{3,}$/.test(l));
  const sections: PlanSection[] = [{ title: "Member profile", lines: [] }];
  for (const line of lines) {
    if (
      heading.test(line) &&
      !timing.test(line) &&
      !line.startsWith("•") &&
      line === line.toUpperCase() &&
      !/^\d+\s*(?:G|ML|KG|KCAL)\b/.test(line)
    ) {
      sections.push({ title: line.replace(/^\d+[.)]?\s+/, ""), lines: [] });
    } else sections[sections.length - 1].lines.push(line);
  }
  const field = (pattern: string, source = lines) => {
    const re = new RegExp("^(?:• )?(?:" + pattern + ")\\s*:\\s*(.+)$", "i");
    return (
      source
        .find((l) => re.test(l))
        ?.match(re)?.[1]
        ?.trim() || ""
    );
  };
  const value = (pattern: string, source = lines) =>
    field(pattern, source).match(measure)?.[0] || "";
  const macro =
    sections.find((s) => /MACRONUTRIENT|MACRO TARGET/i.test(s.title))?.lines ??
    lines;
  // A plan may put the suggested intake on the line after its label.
  const targetLabel = /^(?:• )?(?:(?:suggested|recommended) )?(?:(?:starting|initial) (?:point|intake|target|nutrition target)|(?:(?:starting|initial) )?(?:(?:daily )?calorie target|daily calories|target calories|(?:target |daily |target daily )?calorie intake)):\s*(.*)$/i;
  let target = "";
  for (const [index, line] of lines.entries()) {
    const match = line.match(targetLabel);
    if (!match) continue;
    const amount = (match[1] || lines[index + 1] || "").match(measure)?.[0];
    if (amount && /kcal$/i.test(amount)) {
      target = amount;
      if (!/[-–—]/.test(amount)) break;
    }
  }
  target ||= value("total calories", macro);
  const maintenance = value("(?:estimated )?maintenance calories");
  const macros = [
    ["Protein", value("protein", macro)],
    ["Carbohydrates", value("carbohydrates|carbs", macro)],
    ["Healthy fats", value("(?:healthy )?fats?", macro)],
    ["Dietary fibre", value("(?:dietary )?fib(?:re|er)", macro)],
  ];
  const meals: Meal[] = [];
  let current: Meal | undefined,
    alternatives = false;
  const start = lines.findIndex((l) =>
    /^(?:\d+[.)]?\s*)?(?:full[- ]day|daily) (?:diet|meal) plan\b/i.test(l),
  );
  const mealLines = text
    .split(/\r?\n/)
    .map((l) => clean(l.replace(/^\s*\*\s+/, "• ")))
    .filter((l) => l && !/^[-–━─_=]{3,}$/.test(l));
  const schedule =
    start >= 0
      ? mealLines.slice(mealLines.indexOf(lines[start]) + 1)
      : mealLines;
  const adjustedAt = lines.findIndex((l) =>
    /^portion adjustment for the initial /i.test(l),
  );
  const adjustmentEnd = lines.findIndex(
    (l, i) =>
      i > adjustedAt &&
      /^(?:daily nutritional targets|portion measurement guide|(?:\d+\s*)?food options)/i.test(
        l,
      ),
  );
  const adjusted =
    adjustedAt < 0
      ? []
      : lines.slice(adjustedAt, adjustmentEnd < 0 ? undefined : adjustmentEnd);
  const guidance = adjusted.filter((l) =>
    /^(?:this adjusted version|adjusted daily (?:calories|protein):)/i.test(l),
  );
  const oil = adjusted
    .find((l) => /total cooking oil.+reduce from/i.test(l))
    ?.match(/\bto (\d+ teaspoons? across the day)/i)?.[1];
  if (oil) guidance.push("Total cooking oil: " + oil + ".");
  const units = schedule.find((l) => /^all food quantities/i.test(l));
  if (units) guidance.push(units);
  let option = "";
  for (const line of schedule) {
    if (
      /^(?:\d+[.)]?\s*)?(?:daily nutrition summary|approximate daily total|food options|suggested 7-day|weekly meal rotation|water schedule|hydration schedule|daily routine|portion adjustment|foods to avoid|disclaimer)\b/i.test(
        line,
      )
    ) {
      if (start >= 0 || meals.length) break;
      continue;
    }
    if (
      heading.test(line) &&
      line === line.toUpperCase() &&
      !/^\d+\s*(?:G|ML|KG|KCAL)\b/.test(line)
    ) {
      if (start >= 0 && meals.length) break;
      current = undefined;
      continue;
    }
    const timed = line.match(timing);
    const named =
      /^(?:optional )?(?:(?:pre|post)[- ]workout(?: meal| snack)?|breakfast|lunch|dinner|mid[- ]morning (?:meal|snack|option)|evening snack|bedtime meal)(?:\s*[-–—]\s*.+)?$/i.test(
        line,
      );
    if (timed || named) {
      current = {
        title: timed?.[2] || line,
        time: timed?.[1]?.trim() || "",
        main: [],
        alternatives: [],
        notes: [],
        energy: "",
        protein: "",
      };
      meals.push(current);
      alternatives = false;
      option = "";
      continue;
    }
    if (!current) continue;
    if (/^(?:recommended(?: meal)?|suggested average):$/i.test(line)) continue;
    if (
      /^(?:(?:healthy|optional|possible earlier) )?alternatives?\b/i.test(line)
    ) {
      alternatives = true;
      const rest = line.replace(
        /^(?:(?:healthy|optional|possible earlier) )?alternatives?\s*:?\s*/i,
        "",
      );
      if (rest) current.alternatives.push(rest);
    } else if (/^option \d+:$/i.test(line) && alternatives) {
      option = line;
    } else if (
      /^(?:approx(?:imately)?\.? )?(?:calories|protein)\s*[:–—-]/i.test(line)
    ) {
      if (alternatives) current.alternatives.push(line);
      else if (/calories/i.test(line))
        current.energy ||= line.match(measure)?.[0] || "";
      else current.protein ||= line.match(measure)?.[0] || "";
    } else if (line.startsWith("•")) {
      const item = line.slice(1).trim();
      if (!alternatives) current.main.push(item);
      else if (option) {
        const list = current.alternatives;
        if (list.at(-1)?.startsWith(option))
          list[list.length - 1] += ", " + item;
        else list.push(option + " " + item);
      } else current.alternatives.push(item);
    } else if (/^suitable .+ options$/i.test(line)) {
      option = line + ":";
    } else current.notes.push(line);
  }
  for (let i = meals.length - 1; i >= 0; i--) {
    const m = meals[i];
    if (
      !m.main.length &&
      !m.notes.length &&
      !m.alternatives.length &&
      !m.energy &&
      !m.protein
    ) {
      meals.splice(i, 1);
      continue;
    }
    const label = m.title.toLowerCase().replace(/ meal$/, "");
    const dist = adjusted.find(
      (l) =>
        l.toLowerCase().startsWith(label + " ") &&
        /approximately .+kcal/i.test(l),
    );
    if (dist) {
      m.adjusted = true;
      m.energy = dist.match(measure)?.[0] || m.energy;
      m.protein = "";
    }
    m.main = m.main.flatMap((item) => {
      if (oil && /^cooking oil(?: allowance)?\s*[-–—]/i.test(item)) return [];
      for (const rule of adjusted) {
        const match = rule.match(
          /^(.+?)\s*[-–—]\s*reduce from (\d+ g) to (\d+ g)\b/i,
        );
        if (
          !match ||
          !item.includes(match[2]) ||
          !item.split(match[2])[0].match(/(?:^|\D)$/)
        )
          continue;
        const prefix = match[1].toLowerCase();
        const food = prefix.replace(/^(breakfast|lunch|evening|dinner) /, "");
        if (
          label.startsWith(prefix.split(" ")[0]) &&
          item.toLowerCase().includes(food)
        )
          return [item.replace(match[2], match[3])];
      }
      return [item];
    });
  }
  const hasAdjustedMeals =
    meals.some((m) => m.adjusted) &&
    meals.every(
      (m) =>
        m.adjusted ||
        /option|wake[- ]up|bedtime|post[- ]workout/i.test(m.title),
    );
  return {
    hasAdjustedMeals,
    name: field("(?:(?:client|member) )?(?:full )?name"),
    id: field("client id|member id"),
    goal: field("goal"),
    duration: field("(?:target )?duration"),
    current: value("current weight"),
    weight: value("(?:target|desired) weight"),
    target,
    maintenance,
    macros,
    meals,
    guidance,
    sections,
  };
}
export type DietPlan = ReturnType<typeof parsePlan>;
export function planError(p: DietPlan, memberName: string) {
  const normalize = (name: string) =>
    name.normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase();
  if (!p.name)
    return "Include the client’s name in the plan, for example Client Name: Priya Shah.";
  if (normalize(p.name) !== normalize(memberName))
    return "Client name does not match this member. Check the recipient and plan.";
  return "";
}

export function preparePlan(text: string, admissionId: string) {
  const formatted = text
    .split(/\r?\n/)
    .map((line) =>
      /^(?:• )?(?:client|member) id:/i.test(clean(line))
        ? admissionId.startsWith("inquiry:")
          ? ""
          : "Client ID: " + admissionId
        : line,
    )
    .join("\n");
  return { text: formatted, plan: parsePlan(formatted) };
}
