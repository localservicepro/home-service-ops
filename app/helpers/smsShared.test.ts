import { describe, expect, it } from "vitest";
import { checkSenderId, pickSmsRoute, smsParts } from "./smsShared";

describe("smsParts", () => {
  it("counts plain-text parts", () => {
    expect(smsParts("Hi Jo")).toBe(1);
    expect(smsParts("a".repeat(160))).toBe(1);
    expect(smsParts("a".repeat(161))).toBe(2);
    expect(smsParts("a".repeat(306))).toBe(2);
    expect(smsParts("a".repeat(307))).toBe(3);
  });
  it("counts extended characters double", () => {
    expect(smsParts("€".repeat(80))).toBe(1);
    expect(smsParts("€".repeat(81))).toBe(2);
  });
  it("switches to the shorter limit with emoji", () => {
    expect(smsParts("Gate will be open 👍")).toBe(1);
    expect(smsParts("a".repeat(69) + "👍")).toBe(2);
    expect(smsParts("“quoted”" + "a".repeat(60))).toBe(1);
  });
});

describe("pickSmsRoute", () => {
  it("prefers the business's own gateway, then built-in", () => {
    expect(pickSmsRoute({ gatewayReady: true, builtinConfigured: true, builtinEnabled: true })).toBe("mycrmsim");
    expect(pickSmsRoute({ gatewayReady: false, builtinConfigured: true, builtinEnabled: true })).toBe("builtin");
    expect(pickSmsRoute({ gatewayReady: false, builtinConfigured: true, builtinEnabled: false })).toBeNull();
    expect(pickSmsRoute({ gatewayReady: false, builtinConfigured: false, builtinEnabled: true })).toBeNull();
  });
});

describe("checkSenderId", () => {
  it("accepts short business names", () => {
    expect(checkSenderId(" Green  Edge ")).toEqual({ ok: true, value: "Green Edge" });
    expect(checkSenderId("GreenEdge123").ok).toBe(false);
    expect(checkSenderId("1234").ok).toBe(false);
    expect(checkSenderId("Green-Edge").ok).toBe(false);
  });
});
