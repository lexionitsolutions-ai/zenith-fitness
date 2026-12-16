import { describe, expect, it } from "vitest";
import { expiryDeliveryId, membershipExpiryReminder } from "./membership-expiry";

const period = (end: string, start = "2026-11-01", category = "GYM") => ({
  startDate: new Date(start), endDate: new Date(end), category,
});

describe("membership expiry reminders", () => {
  it.each([5, 3, 1])("reminds %i India calendar days before expiry", days => {
    expect(membershipExpiryReminder({ memberships: [period(`2026-12-${String(4 + days).padStart(2, "0")}`)] }, new Date("2026-12-04T03:30:00Z"))?.days).toBe(days);
  });
  it("uses the Indian date at the UTC day boundary", () => {
    expect(membershipExpiryReminder({ memberships: [period("2026-12-09")] }, new Date("2026-12-03T18:30:00Z"))?.days).toBe(5);
    expect(membershipExpiryReminder({ memberships: [period("2026-12-09")] }, new Date("2026-12-03T18:29:59Z"))).toBeNull();
  });
  it.each(["2026-12-03", "2026-12-04", "2026-12-06", "2026-12-08", "2026-12-10"])("does not remind on other milestones (%s)", end => {
    expect(membershipExpiryReminder({ memberships: [period(end)] }, new Date("2026-12-04T03:30:00Z"))).toBeNull();
  });
  it("uses canonical membership dates instead of retained legacy history", () => {
    expect(membershipExpiryReminder({ managementMemberId: "linked", memberships: [period("2026-12-09"), { ...period("2027-01-01"), managementMembershipId: "canonical" }] }, new Date("2026-12-04T03:30:00Z"))).toBeNull();
  });
  it("does not use upcoming or incomplete membership dates", () => {
    expect(membershipExpiryReminder({ memberships: [period("2026-12-09", "2026-12-05"), { startDate: null, endDate: new Date("2026-12-09"), category: null }] }, new Date("2026-12-04T03:30:00Z"))).toBeNull();
  });
  it("suppresses reminders when a contiguous renewal already covers expiry", () => {
    expect(membershipExpiryReminder({ memberships: [period("2026-12-09"), period("2027-01-09", "2026-12-10")] }, new Date("2026-12-04T03:30:00Z"))).toBeNull();
  });
  it("does not treat a renewal after a gap or a different category as coverage", () => {
    const now = new Date("2026-12-04T03:30:00Z");
    expect(membershipExpiryReminder({ memberships: [period("2026-12-09"), period("2027-01-09", "2026-12-11")] }, now)?.days).toBe(5);
    expect(membershipExpiryReminder({ memberships: [period("2026-12-09"), period("2027-01-09", "2026-12-10", "PT")] }, now)?.days).toBe(5);
  });
  it("selects the latest currently active expiry as the dashboard does", () => {
    expect(membershipExpiryReminder({ memberships: [period("2026-12-09"), period("2027-01-01")] }, new Date("2026-12-04T03:30:00Z"))).toBeNull();
  });
  it("deduplicates per user, device, expiry and milestone", () => {
    const id = expiryDeliveryId("user", "phone", "2026-12-09", 5);
    expect(expiryDeliveryId("user", "phone", "2026-12-09", 5)).toBe(id);
    expect(expiryDeliveryId("user", "phone", "2026-12-09", 3)).not.toBe(id);
    expect(expiryDeliveryId("user", "second-phone", "2026-12-09", 5)).not.toBe(id);
    expect(expiryDeliveryId("user", "phone", "2026-12-10", 5)).not.toBe(id);
    expect(id).toMatch(/^[a-f0-9]{8}-[a-f0-9]{4}-8[a-f0-9]{3}-a[a-f0-9]{3}-[a-f0-9]{12}$/);
  });
});
