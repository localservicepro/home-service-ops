import { describe, expect, it } from "vitest";
import { defaultChannel, findContact, mergeThreads } from "./inboxMerge";

const sms = (o: Partial<Parameters<typeof mergeThreads>[0][number]>) => ({ phone: "+61400000001", clientId: null, name: null, lastText: "", lastDirection: "in" as const, lastAt: "2026-12-01T00:00:00Z", unread: 0, ...o });
const mail = (o: Partial<Parameters<typeof mergeThreads>[1][number]>) => ({ email: "jo@x.com", clientId: null, name: null, lastText: "", subject: "", lastDirection: "in" as const, lastAt: "2026-12-01T00:00:00Z", unread: 0, ...o });

describe("mergeThreads", () => {
  it("puts a client's texts and emails in one conversation", () => {
    const out = mergeThreads(
      [sms({ clientId: 7, name: "Jo", lastText: "See you Tue", lastAt: "2026-12-02T00:00:00Z", unread: 1 })],
      [mail({ clientId: 7, lastText: "Thanks for the quote", lastAt: "2026-12-03T00:00:00Z", unread: 1 })],
    );
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ key: "client:7", phone: "+61400000001", email: "jo@x.com", unread: 2, lastText: "Thanks for the quote", lastChannel: "email", lastInChannel: "email" });
    expect(out[0].channels.sort()).toEqual(["email", "sms"]);
  });
  it("keeps unknown numbers and addresses apart, newest first", () => {
    const out = mergeThreads([sms({ lastAt: "2026-12-01T00:00:00Z" })], [mail({ lastAt: "2026-12-05T00:00:00Z" })]);
    expect(out.map((c) => c.key)).toEqual(["jo@x.com", "+61400000001"]);
  });
  it("replies the way they last wrote, if that channel works", () => {
    const [c] = mergeThreads([sms({ clientId: 1, lastAt: "2026-12-04T00:00:00Z", lastDirection: "out" })], [mail({ clientId: 1, lastAt: "2026-12-01T00:00:00Z" })]);
    expect(c.lastInChannel).toBe("email");
    expect(defaultChannel(c, { sms: true, email: true })).toBe("email");
    expect(defaultChannel(c, { sms: true, email: false })).toBe("sms");
    expect(defaultChannel(c, { sms: false, email: false })).toBeNull();
  });
  it("finds a contact from an old link", () => {
    const list = mergeThreads([sms({ clientId: 3 })], [mail({ clientId: 3, email: "a@b.com" })]);
    expect(findContact(list, "+61400000001")?.key).toBe("client:3");
    expect(findContact(list, "A@B.com")?.key).toBe("client:3");
    expect(findContact(list, "client:3")?.key).toBe("client:3");
    expect(findContact(list, "nobody")).toBeNull();
  });
});
