import { afterEach, it, expect, vi } from "vitest";
import { generateKeyPairSync } from "node:crypto";
import { estimate } from "./pt-calories";
import { suggestions } from "./pt-search";
const adult = new Date("1993-01-01");
const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
function mock(
  info: unknown = { projectId: "test", billingEnabled: false },
  status = 200,
  kcal = 180,
  name = "methi malai kofta",
) {
  vi.stubEnv("PT_GEMINI_API_KEY","test-key");
  vi.stubEnv("PT_GEMINI_PROJECT_ID", "test");
  vi.stubEnv("PT_GEMINI_CLIENT_EMAIL", "diet@test.iam.gserviceaccount.com");
  vi.stubEnv(
    "PT_GEMINI_PRIVATE_KEY",
    privateKey.export({ format: "pem", type: "pkcs8" }).toString(),
  );
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ access_token: "test" }))
    .mockResolvedValueOnce(Response.json(info))
    .mockResolvedValueOnce(
      Response.json(
        {
          candidates: [
            {
              finishReason: "STOP",
              content: {
                parts: [
                  {
                    text: JSON.stringify([
                      {
                        name,
                        kcal,
                        liquid: false,
                        serving: 50,
                      },
                    ]),
                  },
                ],
              },
            },
          ],
        },
        { status },
      ),
    );
  vi.stubGlobal("fetch", fetcher);
  return fetcher;
}
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
it("resolves drinks locally, including glasses and regional aliases", async () => {
  const f = mock();
  expect(
    (
      await estimate(
        "1 glass of watermelon juice, 250ml tarbuj juice, 2 glasses orange juice",
        [],
        adult,
      )
    )?.map((i) => i.kcal),
  ).toEqual([60, 75, 180]);
  const q = "1 glass waterm";
  expect(suggestions(q, q.length)[0].value).toBe("1 glass Watermelon Juice");
  expect(f).not.toHaveBeenCalled();
});
it("sends only unique unmatched names and preserves meal order", async () => {
  const f = mock();
  const r = await estimate(
    "2 chapati, 1 methi malai kofta, 1 glass watermelon juice, 2 methi malai kofta",
    [],
    adult,
  );
  expect(r?.map((i) => i.kcal)).toEqual([210, 90, 60, 180]);
  expect(JSON.parse(f.mock.calls[2][1].body).contents[0].parts[0].text).toBe(
    '["methi malai kofta"]',
  );
  expect(r?.[1].food).toContain("Gemini estimate");
});
it.each([
  { projectId: "test", billingEnabled: true },
  { projectId: "test", billingEnabled: false, billingAccountName: "linked" },
  { projectId: "other", billingEnabled: false },
  {},
])("fails closed for unsafe billing %j", async (info) => {
  const f = mock(info);
  expect(await estimate("1 methi malai kofta", [], adult)).toBeNull();
  expect(f).toHaveBeenCalledTimes(2);
});
it("does not retry a quota error or accept invalid calorie data", async () => {
  for (const status of [429, 200]) {
    const f = mock(undefined, status, -1);
    expect(await estimate("1 egg, 1 methi malai kofta", [], adult)).toBeNull();
    expect(f).toHaveBeenCalledTimes(3);
  }
});
it("keeps incomplete portions and age-ineligible accounts offline", async () => {
  const f = mock();
  for (const dob of [undefined, new Date()])
    expect(await estimate("1 methi malai kofta", [], dob)).toBeNull();
  expect(await estimate("methi malai kofta", [], adult)).toBeNull();
  expect(f).not.toHaveBeenCalled();
});

it("keeps the AI key separate from billing credentials",async()=>{const f=mock();await estimate("1 methi malai kofta",[],adult); expect(f.mock.calls[1][1].headers["x-goog-api-key"]).toBeUndefined();expect(f.mock.calls[2][1].headers).toEqual({"x-goog-api-key":"test-key","Content-Type":"application/json"});});

it("keeps diet and regular Coke separate for cans and ml", async () => {
  const f = mock();
  const items = await estimate("250 ml Diet Coke, 1 can Coke, 1 can Diet Coke", [], adult);
  expect(items?.map(i => i.kcal)).toEqual([0, 145, 0]);
  expect(items?.[1].food).toContain("330 ml");
  expect(f).not.toHaveBeenCalled();
});
it("asks Gemini only for an unknown canned drink and accepts zero kcal", async () => {
  const f = mock(undefined, 200, 0, "sparkling lime zero");
  const items = await estimate("1 can Coke, 1 can sparkling lime zero", [], adult);
  expect(items?.map(i => i.kcal)).toEqual([145, 0]);
  expect(items?.[1].food).toContain("Gemini estimate");
  expect(JSON.parse(f.mock.calls[2][1].body).contents[0].parts[0].text).toBe('["sparkling lime zero"]');
});
