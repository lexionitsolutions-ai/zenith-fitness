export type Meal = {
  title: string;
  time: string;
  main: string[];
  alternatives: string[];
  notes: string[];
  energy: string;
  protein: string;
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
  const target =
    value(
      "(?:(?:starting|initial) )?(?:daily )?calorie target|target calories|(?:target |daily |target daily )?calorie intake",
    ) || value("total calories", macro);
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
  for (const line of lines) {
    if (
      heading.test(line) ||
      /^(?:daily nutrition summary|approximate daily total|food options)/i.test(line)
    ) {
      current = undefined;
      continue;
    }
    const timed = line.match(timing);
    if (
      timed ||
      /^(?:optional )?(?:(?:pre|post)[- ]workout(?: meal| snack)?|breakfast|lunch|dinner|mid[- ]morning (?:meal|snack|option)|evening snack|bedtime meal)(?:\s*[-–—]\s*.+)?$/i.test(
        line,
      )
    ) {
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
      continue;
    }
    if (!current) continue;
    if (/^(?:healthy )?alternatives?\b/i.test(line)) {
      alternatives = true;
      const rest = line.replace(/^(?:healthy )?alternatives?\s*:?\s*/i, "");
      if (rest) current.alternatives.push(rest);
    } else if (/^calories:/i.test(line))
      current.energy = line.match(measure)?.[0] || "";
    else if (/^protein:/i.test(line))
      current.protein = line.match(measure)?.[0] || "";
    else if (line.startsWith("•"))
      (alternatives ? current.alternatives : current.main).push(
        line.slice(1).trim(),
      );
    else current.notes.push(line);
  }
  return {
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
    sections,
  };
}
export type DietPlan = ReturnType<typeof parsePlan>;
export function planError(p: DietPlan, memberName: string) {
  const normalize = (name: string) =>
    name.normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase();
  if (!p.name) return "Include the client’s name in the plan, for example Client Name: Priya Shah.";
  if (normalize(p.name) !== normalize(memberName))
    return "Client name does not match this member. Check the recipient and plan.";
  return "";
}

export function preparePlan(text: string, admissionId: string) {
  const formatted = text.split(/\r?\n/).map((line) =>
    /^(?:• )?(?:client|member) id:/i.test(clean(line))
      ? admissionId.startsWith("inquiry:") ? "" : "Client ID: " + admissionId
      : line,
  ).join("\n");
  return { text: formatted, plan: parsePlan(formatted) };
}
