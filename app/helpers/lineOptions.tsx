// Shared (app and server): optional and "choose one" quote lines the client picks.
//
// A line is a choice when it's `optional` (the client ticks it on or off) or has a `group`
// (lines with the same group title are alternatives: the client picks exactly one).
// `selected === false` means not chosen; anything else counts as chosen, so lines saved
// before options existed keep counting.

export type OptionLine = { id: string; optional?: boolean; group?: string | null; selected?: boolean };

export const isChoice = (l: OptionLine) => !!l.optional || !!l.group;
export const isChosen = (l: OptionLine) => !isChoice(l) || l.selected !== false;

/** Each choose-one group keeps exactly one chosen line (the first chosen, else the first). */
export function normalizeChoices<T extends OptionLine>(lines: T[]): T[] {
  const picked = new Map<string, string>();
  for (const l of lines) {
    if (!l.group) continue;
    if (!picked.has(l.group) && l.selected !== false) picked.set(l.group, l.id);
  }
  for (const l of lines) if (l.group && !picked.has(l.group)) picked.set(l.group, l.id);
  return lines.map((l) => {
    if (l.group) return { ...l, selected: picked.get(l.group) === l.id };
    if (l.optional) return { ...l, selected: l.selected !== false };
    return l;
  });
}

/** The client's picks: the ids of the choice lines they want. Other lines are untouched. */
export function applyChoices<T extends OptionLine>(lines: T[], chosenIds: string[]): T[] {
  const want = new Set(chosenIds);
  // A group the client didn't answer keeps the business's pre-selected line.
  const answered = new Set(lines.filter((l) => l.group && want.has(l.id)).map((l) => l.group!));
  return normalizeChoices(
    lines.map((l) => {
      if (l.group) return answered.has(l.group) ? { ...l, selected: want.has(l.id) } : l;
      if (l.optional) return { ...l, selected: want.has(l.id) };
      return l;
    }),
  );
}

/** Lines that count toward the total, and that carry over to the job and invoice. */
export const chosenLines = <T extends OptionLine>(lines: T[]) => lines.filter(isChosen);

/** For the job/invoice: only what was chosen, without the choice markers. */
export function settleLines<T extends OptionLine>(lines: T[]): T[] {
  return chosenLines(normalizeChoices(lines)).map((l) => {
    const { optional: _o, group: _g, selected: _s, ...rest } = l;
    return rest as T;
  });
}

/** Lines in display order with each group's title once, for rendering. */
export function groupForDisplay<T extends OptionLine>(lines: T[]): ({ type: "line"; line: T } | { type: "group"; title: string; lines: T[] })[] {
  const out: ({ type: "line"; line: T } | { type: "group"; title: string; lines: T[] })[] = [];
  const seen = new Map<string, { type: "group"; title: string; lines: T[] }>();
  for (const l of lines) {
    if (!l.group) {
      out.push({ type: "line", line: l });
      continue;
    }
    let g = seen.get(l.group);
    if (!g) {
      g = { type: "group", title: l.group, lines: [] };
      seen.set(l.group, g);
      out.push(g);
    }
    g.lines.push(l);
  }
  return out;
}
