import { beforeEach, describe, expect, it, vi } from "vitest";
import { contractDefaults, docxText, pricing, site } from "./helpers.js";

const settings = vi.hoisted(() => ({ get: null }));
vi.mock("../src/config.js", () => ({
  config: { mail: { apiKey: "test", from: "site@exemple.test", to: "proprietaire@exemple.test" }, publicUrl: "https://exemple.test" },
}));
vi.mock("../src/mail-templates.js", () => ({
  renderTemplate: async (name, lang, vars) => ({ subject: name, text: JSON.stringify(vars) }),
}));
vi.mock("../src/db.js", () => ({
  contentSchema: {},
  getContractSettings: async () => contractDefaults(),
  getSetting: (key) => settings.get(key),
}));
const { notifyNewRequest } = await import("../src/mail.js");

const request = {
  name: "Zoé Martin",
  email: "zoe@exemple.test",
  lang: "en",
  arrival: "2027-07-10",
  departure: "2027-07-17",
  createdAt: new Date("2027-03-01T10:00:00Z"),
  adults: 2,
};

describe("contracts sent with a request", () => {
  const sent = async (r) => {
    await notifyNewRequest(r);
    return JSON.parse(fetch.mock.calls.at(-1)[1].body);
  };
  beforeEach(() => {
    settings.get = async (key) => (key === "pricing" ? pricing() : site);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("{}")),
    );
  });

  it("joins the guest's language and French", async () => {
    const mail = await sent(request);
    expect(mail.to).toBe("proprietaire@exemple.test");
    expect(mail.attachments.map((a) => a.filename)).toEqual(["contract-zoe-martin-2027-07-10.docx", "contrat-zoe-martin-2027-07-10.docx"]);
    const [en, fr] = await Promise.all(mail.attachments.map((a) => docxText(Buffer.from(a.content, "base64"))));
    expect(en).toContain("€1,400.00");
    expect(fr).toContain("1 400,00 €");
  });

  it("joins a single contract for a French guest, none for a question", async () => {
    expect((await sent({ ...request, lang: "fr" })).attachments).toHaveLength(1);
    expect((await sent({ ...request, kind: "question" })).attachments).toBeUndefined();
  });

  it("still warns the owners when the contract fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    settings.get = async (key) => (key === "pricing" ? pricing() : null);
    expect((await sent(request)).attachments).toBeUndefined();
  });
});
