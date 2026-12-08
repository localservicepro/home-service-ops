import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { GUIDES, searchGuides } from "./index";
import { CATEGORIES } from "./categories";

const media = path.resolve(__dirname, "../../public/guides");

describe("guides", () => {
  it("have unique slugs and known categories", () => {
    const slugs = GUIDES.map((g) => g.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const g of GUIDES) expect(CATEGORIES.some((c) => c.key === g.category)).toBe(true);
  });
  it("link only to guides that exist", () => {
    const slugs = new Set(GUIDES.map((g) => g.slug));
    for (const g of GUIDES) {
      for (const r of g.related ?? []) expect(slugs.has(r), `${g.slug} → ${r}`).toBe(true);
      for (const b of g.blocks) {
        const texts = "p" in b ? [b.p] : "steps" in b ? b.steps : "list" in b ? b.list : "tip" in b ? [b.tip] : "note" in b ? [b.note] : "warn" in b ? [b.warn] : [];
        for (const t of texts) for (const m of t.matchAll(/\]\(\/guides\/([a-z0-9-]+)\)/g)) expect(slugs.has(m[1]), `${g.slug} links to ${m[1]}`).toBe(true);
      }
    }
  });
  it("use screenshots and demos that are in public/guides", () => {
    for (const g of GUIDES) {
      const files = [g.cover, ...g.blocks.flatMap((b) => ("img" in b ? [b.img] : "video" in b ? [b.video, b.poster] : []))].filter(Boolean) as string[];
      for (const f of files) expect(fs.existsSync(path.join(media, f)), `${g.slug}: ${f}`).toBe(true);
    }
  });
  it("search finds guides by title, keywords and body text", () => {
    expect(searchGuides(GUIDES, "qr")[0].slug).toBe("card-qr");
    expect(searchGuides(GUIDES, "bank proof").some((g) => g.slug === "bank-proof")).toBe(true);
    expect(searchGuides(GUIDES, "zzzz-nothing")).toEqual([]);
  });
});
