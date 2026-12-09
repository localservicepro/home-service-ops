import { describe, expect, it } from "vitest";
import { buildMime, encodeHeader, mailbox } from "./mailMime";

describe("mailMime", () => {
  it("encodes non-ASCII headers", () => {
    expect(encodeHeader("Quote Q-1042")).toBe("Quote Q-1042");
    expect(encodeHeader("Quote · $253")).toMatch(/^=\?UTF-8\?B\?.+\?=$/);
  });
  it("quotes names and strips header injection", () => {
    expect(mailbox("Green Edge", "a@b.co")).toBe('"Green Edge" <a@b.co>');
    expect(mailbox("Evil\r\nBcc: x@y.z", "a@b.co")).toBe('"Evil Bcc: x@y.z" <a@b.co>');
  });
  it("builds a two-part message with cc and reply-to", () => {
    const m = buildMime(
      { fromName: "Green Edge", fromEmail: "me@gmail.com", to: "c@x.com", cc: ["acc@x.com"], replyTo: "office@x.com", subject: "Hi", html: "<b>Hi</b>", text: "Hi" },
      "B",
    );
    expect(m).toContain('From: "Green Edge" <me@gmail.com>');
    expect(m).toContain("Cc: acc@x.com");
    expect(m).toContain("Reply-To: office@x.com");
    expect(m).toContain('boundary="B"');
    expect(m).toContain(Buffer.from("<b>Hi</b>").toString("base64"));
    expect(m.endsWith("--B--\r\n")).toBe(true);
  });
  it("leaves out Reply-To when it's the sender", () => {
    expect(buildMime({ fromName: "", fromEmail: "me@x.com", to: "c@x.com", replyTo: "ME@x.com", subject: "s", html: "h", text: "t" })).not.toContain("Reply-To");
  });
});
