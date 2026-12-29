import { BMI_VALIDATION_RANGES } from "./utils/fitness-targets";

export function parseMeasurements([header, weight, fat, muscle, percent]: string[]) {
  const date = header.match(/Date:\s*([A-Za-z]{3})\s+(\d{1,2}),?\s+(20\d\d)\b/i);
  if (!date) throw Error();
  const month = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ").indexOf(date[1].toLowerCase()) + 1;
  const assessmentDate = [date[3], String(month).padStart(2,"0"), date[2].padStart(2,"0")].join("-");
  if (new Date(assessmentDate).toISOString().slice(0,10) !== assessmentDate) throw Error();
  function kg(row:string) {
    const value = row.match(/^(\d{1,3}(?:\.\d{1,2})?)\s*\(/)?.[1];
    if (!value) throw Error();
    return value;
  }
  const result = { assessmentDate, weightKg: kg(weight), fatMassKg: kg(fat), skeletalMuscleMassKg: kg(muscle), bodyFatPercentage: percent };
  if (!/^\d{1,2}(?:\.\d{1,2})?$/.test(percent)) throw Error();
  for (const [key, range] of Object.entries(BMI_VALIDATION_RANGES)) {
    const n = Number(result[key as keyof typeof result]);
    if (n < range.min || n > range.max) throw Error();
  }
  if (+result.skeletalMuscleMassKg + +result.fatMassKg >= +result.weightKg ||
      Math.abs(100 * +result.fatMassKg / +result.weightKg - +percent) > 0.15) throw Error();
  return result;
}
