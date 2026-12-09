import { describe, expect, it } from "vitest";
import { realmsFromWebhook } from "./qboWebhook";

describe("QuickBooks webhook", () => {
  it("reads the classic format", () => {
    const body = {
      eventNotifications: [
        { realmId: "123", dataChangeEvent: { entities: [{ name: "Payment", id: "9", operation: "Create" }] } },
        { realmId: "456", dataChangeEvent: { entities: [{ name: "Customer", id: "1", operation: "Update" }] } },
      ],
    };
    expect(realmsFromWebhook(body)).toEqual(["123"]);
  });
  it("reads CloudEvents", () => {
    const body = [
      { type: "qbo.invoice.updated.v1", intuitaccountid: "777" },
      { type: "qbo.payment.created.v1", intuitaccountid: "777" },
      { type: "qbo.vendor.updated.v1", intuitaccountid: "888" },
    ];
    expect(realmsFromWebhook(body)).toEqual(["777"]);
  });
  it("ignores junk", () => {
    expect(realmsFromWebhook(null)).toEqual([]);
    expect(realmsFromWebhook({ hello: 1 })).toEqual([]);
  });
});
