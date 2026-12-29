import { expect, it } from "vitest";
import { parseMeasurements } from "./bmi-values";
import { calculateNextBmiDate } from "./utils/fitness-targets";

const fields = ["Date: Nov 30, 2026, 7:00 AM", "80 (55 - 70)", "16 (7 - 15)", "32.15 (22 - 30)", "20"];
it("uses the dated current measurements, ignoring reference ranges", () => {
  const values = parseMeasurements(fields);
  expect(values).toEqual({assessmentDate:"2026-11-30",weightKg:"80",fatMassKg:"16",skeletalMuscleMassKg:"32.15",bodyFatPercentage:"20"});
  expect(calculateNextBmiDate(new Date(values.assessmentDate)).toISOString().slice(0,10)).toBe("2027-01-14");
});
it("rejects invalid dates and inconsistent body fat", () => {
  expect(() => parseMeasurements(["Date: Nov 31, 2026", ...fields.slice(1)])).toThrow();
  expect(() => parseMeasurements([...fields.slice(0,4), "2.0"])).toThrow();
});
