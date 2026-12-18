import type {
  Content,
  TDocumentDefinitions,
  TableCell,
} from "pdfmake/interfaces";
import type { DietPlan } from "./diet-plan";

const green = "#10372d",
  gold = "#e5c553",
  ink = "#193b33";
const layout = {
  hLineWidth: () => 0,
  vLineWidth: () => 0,
  paddingTop: () => 7,
  paddingBottom: () => 7,
  paddingLeft: () => 8,
  paddingRight: () => 8,
};
function table(
  headers: string[],
  rows: string[][],
  widths: (number | "*")[],
): Content {
  const body: TableCell[][] = [
    headers.map((text) => ({
      text,
      bold: true,
      color: "#ffffff",
      fillColor: green,
      fontSize: 9,
    })),
    ...rows.map((row, i) =>
      row.map((text) => ({
        text,
        fillColor: i % 2 ? "#f5f1e5" : "#eaf3ee",
        fontSize: 10,
      })),
    ),
  ];
  return {
    table: { headerRows: 1, dontBreakRows: true, widths, body },
    layout,
    margin: [0, 0, 0, 12],
  };
}
export function dietDocument(p: DietPlan, logo: string): TDocumentDefinitions {
  const content: Content[] = [
    {
      table: {
        widths: ["*", 96],
        body: [
          [
            {
              stack: [
                {
                  text: "PERSONALIZED NUTRITION",
                  color: gold,
                  fontSize: 10,
                  bold: true,
                },
                {
                  text: p.name || "Your diet plan",
                  fontSize: 20,
                  bold: true,
                  margin: [0, 4, 0, 4],
                },
                {
                  text: [p.id, p.goal].filter(Boolean).join("   /   "),
                  fontSize: 10,
                },
              ],
              fillColor: green,
              color: "white",
              margin: [8, 9, 0, 8],
            },
            {
              image: logo,
              fit: [78, 70],
              alignment: "center",
              fillColor: green,
            },
          ],
        ],
      },
      layout,
      margin: [0, 0, 0, 16],
    },
    { text: "DAILY CALORIE TARGET", bold: true, color: green, fontSize: 10 },
    {
      text: p.target ? p.target + "/day" : "—",
      fontSize: 27,
      bold: true,
      color: green,
      margin: [0, 1, 0, 3],
    },
    {
      text: p.maintenance
        ? "Estimated maintenance   " + p.maintenance + "/day"
        : "",
      margin: [0, 0, 0, 14],
    },
    table(
      p.macros.map(([label]) => label),
      [p.macros.map(([, v]) => v || "—")],
      ["*", "*", "*", "*"],
    ),
    table(
      ["Current weight", "Target weight", "Target duration"],
      [[p.current || "—", p.weight || "—", p.duration || "—"]],
      ["*", "*", "*"],
    ),
    {
      text: "Daily meals",
      bold: true,
      color: green,
      fontSize: 16,
      margin: [0, 5, 0, 8],
    },
    table(
      ["Time", "Meal", "Energy", "Protein"],
      p.meals.map((m) => [
        m.time || (/post.workout/i.test(m.title) ? "After workout" : "—"),
        m.title,
        m.energy || "—",
        m.protein || "—",
      ]),
      [106, "*", 76, 53],
    ),
    {
      text: "Portions and alternatives follow. For the full consultation, open Diet in the Zenith app.",
      fontSize: 9,
      color: "#497063",
    },
  ];
  function startPage(title: string, subtitle: string) {
    content.push(
      {
        text: title,
        pageBreak: "before",
        fontSize: 21,
        color: green,
        bold: true,
        margin: [0, 0, 0, 5],
      },
      { text: subtitle, color: "#4c695d", fontSize: 10, margin: [0, 0, 0, 15] },
    );
  }
  const perPage = Math.max(4, Math.ceil(p.meals.length / 2));
  for (let index = 0; index < p.meals.length; index += perPage) {
    const batch = p.meals.slice(index, index + perPage);
    startPage(
      "Meals & alternatives",
      batch.length +
        " meals   /   " +
        (batch[0].time || batch[0].title) +
        "  –  " +
        (batch[batch.length - 1].time || batch[batch.length - 1].title),
    );
    for (const meal of batch) {
      const primary = meal.main.length ? meal.main : meal.notes;
      content.push(
        {
          text: [meal.time, meal.title].filter(Boolean).join("    /    "),
          fontSize: 11,
          bold: true,
          color: green,
          margin: [0, 4, 0, 5],
        },
        table(
          ["Food & portion", "Alternatives"],
          [
            [
              primary.join("\n"),
              meal.alternatives.map((s) => "• " + s).join("\n") || "—",
            ],
          ],
          ["*", "*"],
        ),
      );
      if (meal.notes.length && meal.main.length)
        content.push({
          text: meal.notes.join(" "),
          fontSize: 9,
          color: "#3d6656",
          margin: [0, -6, 0, 9],
        });
    }
  }
  const all = p.sections.flatMap((s) => s.lines);
  const checklistAt = all.findIndex((l) => /daily fitness checklist/i.test(l));
  const checklist =
    checklistAt < 0
      ? []
      : all
          .slice(checklistAt + 1, checklistAt + 9)
          .filter((l) => l.length < 115);
  const progress =
    p.sections.find((s) => /weekly progress/i.test(s.title))?.lines || [];
  const tracker = progress.filter(
    (l) =>
      /^check your weight|^compare your weekly|^record the following|^take front/i.test(
        l,
      ) && !l.endsWith(":"),
  );
  const measures = all
    .filter((l) =>
      /^(?:• )?(?:water|food allergies|doctor restrictions|diet type|recommended sleep|target sleep):/i.test(
        l,
      ),
    )
    .map((l) => l.replace(/^• /, ""));
  const disclaimer = p.sections.find((s) => /disclaimer/i.test(s.title))
    ?.lines[0];
  if (checklist.length || tracker.length || measures.length || disclaimer) {
    startPage(
      "Daily routine & progress",
      "Key reminders from your consultation",
    );
    if (measures.length)
      content.push(
        table(
          ["Focus", "Your plan"],
          measures
            .slice(0, 5)
            .map((line) => [
              line.split(":")[0],
              line.slice(line.indexOf(":") + 1).trim(),
            ]),
          [135, "*"],
        ),
      );
    if (checklist.length)
      content.push(
        table(
          ["Daily checklist", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
          checklist.map((line) => [
            line.replace(/^• /, ""),
            ...Array(7).fill(""),
          ]),
          ["*", 24, 24, 24, 24, 24, 24, 24],
        ),
      );
    if (tracker.length)
      content.push(
        {
          text: "Track your progress",
          bold: true,
          color: green,
          fontSize: 14,
          margin: [0, 4, 0, 6],
        },
        ...tracker
          .slice(0, 3)
          .map((text) => ({
            text,
            margin: [0, 0, 0, 4] as [number, number, number, number],
          })),
      );
    if (disclaimer)
      content.push({
        text: disclaimer,
        fontSize: 9,
        color: "#50665e",
        margin: [0, 10, 0, 0],
      });
  }
  return {
    info: {
      title: "Zenith Fitness · Personalized diet plan",
      author: "Zenith Fitness",
    },
    pageSize: "A4",
    pageMargins: [38, 52, 38, 48],
    defaultStyle: {
      font: "Roboto",
      fontSize: 10.5,
      lineHeight: 1.19,
      color: ink,
    },
    header: {
      text: "ZENITH FITNESS     /     NUTRITION",
      color: green,
      fontSize: 9,
      bold: true,
      margin: [38, 22, 0, 0],
    },
    footer: (page, total) => ({
      columns: [
        { text: "ZENITH FITNESS     •     PERSONAL DIET PLAN" },
        { text: page + "   /   " + total, alignment: "right" },
      ],
      fontSize: 8,
      color: "#53786a",
      margin: [38, 15, 38, 0],
    }),
    pageBreakBefore: (node, next) => !!node.headlineLevel && next.length === 0,
    content: p.meals.length ? content : [
      content[0],
      ...p.sections.flatMap((section): Content[] => [
        { text: section.title, bold: true, color: green, margin: [0, 12, 0, 6] },
        ...section.lines.map((text) => ({ text })),
      ]),
    ],
  };
}
