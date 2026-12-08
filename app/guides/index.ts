import type { Guide } from "./types";
import { START } from "./content/start";
import { QUOTES } from "./content/quotes";
import { JOBS } from "./content/jobs";
import { SCHEDULE } from "./content/schedule";
import { CREW } from "./content/crew";
import { PAYMENTS } from "./content/payments";
import { CLIENTS } from "./content/clients";
import { MESSAGES } from "./content/messages";
import { REVIEWS } from "./content/reviews";
import { SETTINGS } from "./content/settings";
import { HELP } from "./content/help";

export const GUIDES: Guide[] = [...START, ...QUOTES, ...JOBS, ...SCHEDULE, ...CREW, ...PAYMENTS, ...CLIENTS, ...MESSAGES, ...REVIEWS, ...SETTINGS, ...HELP];
export const guideBySlug = new Map(GUIDES.map((g) => [g.slug, g]));

/** Plain text of a guide, for search. */
export function guideText(g: Guide) {
  const parts: string[] = [g.title, g.summary, ...(g.keywords ?? [])];
  for (const b of g.blocks) {
    if ("h" in b) parts.push(b.h);
    if ("p" in b) parts.push(b.p);
    if ("tip" in b) parts.push(b.tip);
    if ("note" in b) parts.push(b.note);
    if ("warn" in b) parts.push(b.warn);
    if ("steps" in b) parts.push(...b.steps);
    if ("list" in b) parts.push(...b.list);
    if ("table" in b) parts.push(...b.table.flat());
    if ("img" in b || "video" in b) parts.push(b.caption);
  }
  return parts.join(" ").replace(/\*\*|\[|\]\([^)]*\)/g, "").toLowerCase();
}

/** Guides matching every word of the query, best (title) matches first. */
export function searchGuides(list: Guide[], q: string) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return list;
  return list
    .map((g) => {
      const text = guideText(g);
      if (!words.every((w) => text.includes(w))) return null;
      const t = `${g.title} ${(g.keywords ?? []).join(" ")}`.toLowerCase();
      return { g, score: words.filter((w) => t.includes(w)).length * 10 + words.filter((w) => g.summary.toLowerCase().includes(w)).length };
    })
    .filter((x): x is { g: Guide; score: number } => !!x)
    .sort((a, b) => b.score - a.score)
    .map((x) => x.g);
}
