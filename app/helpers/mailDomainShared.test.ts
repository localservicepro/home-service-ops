import { describe, expect, it } from "vitest";
import { checkBusinessAddress, htmlToText, parseAddress, replyTarget, replyText, toDnsRecord } from "./mailDomainShared";

describe("checkBusinessAddress", () => {
  it("accepts an address on the business's own domain", () => {
    expect(checkBusinessAddress(" Office@GreenEdge.com.au ")).toEqual({ ok: true, email: "office@greenedge.com.au", domain: "greenedge.com.au" });
  });
  it("turns away free mailboxes, the app's domain and junk", () => {
    expect(checkBusinessAddress("jo@gmail.com").ok).toBe(false);
    expect(checkBusinessAddress("jo@bigpond.com").ok).toBe(false);
    expect(checkBusinessAddress("x@home.localservicepro.com.au").ok).toBe(false);
    // The parent of the app's sending domain is a normal business domain.
    expect(checkBusinessAddress("hi@parent.example", "mail.parent.example")).toMatchObject({ ok: true, domain: "parent.example" });
    expect(checkBusinessAddress("hi@mail.parent.example", "mail.parent.example").ok).toBe(false);
    expect(checkBusinessAddress("not an email").ok).toBe(false);
    expect(checkBusinessAddress("r-abc@reply.greenedge.com.au").ok).toBe(false);
  });
});

describe("toDnsRecord", () => {
  it("gives hosts relative to the business's domain", () => {
    const d = "greenedge.com.au";
    expect(toDnsRecord("send", d, d, { type: "TXT", name: "resend._domainkey", value: "p=x" })).toMatchObject({ host: "resend._domainkey", fqdn: "resend._domainkey.greenedge.com.au" });
    expect(toDnsRecord("send", d, d, { type: "MX", name: "send", value: "feedback-smtp", priority: 10 })).toMatchObject({ host: "send", priority: 10 });
    const r = `reply.${d}`;
    expect(toDnsRecord("reply", r, d, { type: "MX", name: "", value: "inbound-smtp" })).toMatchObject({ host: "reply", fqdn: r });
    expect(toDnsRecord("reply", r, d, { type: "MX", name: "reply.greenedge.com.au.", value: "x" })).toMatchObject({ host: "reply" });
    expect(toDnsRecord("send", d, d, { type: "TXT", name: "@", value: "x" })).toMatchObject({ host: "@" });
  });
});

describe("replies", () => {
  it("keeps the client's words and drops the quoted email", () => {
    const t = "Yes please, Tuesday works.\n\nThanks\n\nOn Mon, 7 Dec 2026 at 9:00 am, Green Edge <x@reply.y.com> wrote:\n> Your quote is ready";
    expect(replyText(t)).toBe("Yes please, Tuesday works.\n\nThanks");
    expect(replyText("Sounds good\n-----Original Message-----\nFrom: a")).toBe("Sounds good");
    expect(replyText("Ok\nFrom: Green Edge\nSent: Monday\nTo: me")).toBe("Ok");
    expect(replyText("> quoted only\nreal line")).toBe("real line");
  });
  it("reads addresses and reply tokens", () => {
    expect(parseAddress('"Jo Smith" <Jo@X.com>')).toEqual({ name: "Jo Smith", email: "jo@x.com" });
    expect(parseAddress("jo@x.com")).toEqual({ name: "", email: "jo@x.com" });
    expect(replyTarget(["someone@else.com", "Green Edge <r-abc123def@reply.greenedge.com.au>"])).toEqual({ token: "abc123def", domain: "greenedge.com.au" });
    expect(replyTarget(["office@reply.greenedge.com.au"])).toEqual({ token: null, domain: "greenedge.com.au" });
    expect(replyTarget(["jo@greenedge.com.au"])).toBeNull();
  });
  it("turns HTML into text", () => {
    expect(htmlToText("<div>Hi&nbsp;there<br>Tuesday?</div><blockquote>old</blockquote>")).toBe("Hi there\nTuesday?");
  });
});
