import { useId } from "react";
import { Input } from "./Input";
import { Textarea } from "./Textarea";
import styles from "./LineOptionsPanel.module.css";

type Opt = { description?: string; optional?: boolean; group?: string | null; selected?: boolean };
type Mode = "included" | "optional" | "choice";

const modeOf = (l: Opt): Mode => (l.group ? "choice" : l.optional ? "optional" : "included");

/** Quote line extras: a description, and whether the client can tick it or pick it from a choice. */
export function LineOptionsPanel({ line, groups, onChange }: { line: Opt; groups: string[]; onChange: (p: Opt) => void }) {
  const listId = useId();
  const mode = modeOf(line);
  const setMode = (m: Mode) => {
    if (m === "included") onChange({ optional: undefined, group: undefined, selected: undefined });
    else if (m === "optional") onChange({ optional: true, group: undefined, selected: line.selected ?? false });
    else onChange({ optional: undefined, group: line.group || groups[0] || "Choose an option", selected: line.selected ?? !groups.length });
  };
  return (
    <div className={styles.panel}>
      <span className={styles.lbl}>Description on the quote</span>
      <Textarea
        value={line.description ?? ""}
        onChange={(e) => onChange({ description: e.target.value || undefined })}
        rows={2}
        maxLength={1000}
        placeholder="What's included, scope, notes for this item…"
      />
      <span className={styles.lbl}>The client…</span>
      <div className={styles.modes} role="radiogroup" aria-label="How the client sees this line">
        {(
          [
            ["included", "Always gets it"],
            ["optional", "Can add it"],
            ["choice", "Picks one"],
          ] as [Mode, string][]
        ).map(([m, label]) => (
          <button key={m} type="button" role="radio" aria-checked={mode === m} className={mode === m ? styles.modeOn : styles.mode} onClick={() => setMode(m)}>
            {label}
          </button>
        ))}
      </div>
      {mode === "optional" && (
        <>
          <label className={styles.check}>
            <input type="checkbox" checked={line.selected !== false} onChange={(e) => onChange({ selected: e.target.checked })} /> Ticked to start with
          </label>
          <span className={styles.hint}>An add-on the client can tick or untick on the quote. The total follows what they choose.</span>
        </>
      )}
      {mode === "choice" && (
        <>
          <Input value={line.group ?? ""} onChange={(e) => onChange({ group: e.target.value })} list={listId} placeholder="Choice heading, e.g. Choose your green waste option" maxLength={120} />
          <datalist id={listId}>
            {groups.map((g) => (
              <option key={g} value={g} />
            ))}
          </datalist>
          <label className={styles.check}>
            <input type="checkbox" checked={line.selected !== false} onChange={(e) => onChange({ selected: e.target.checked })} /> Picked to start with
          </label>
          <span className={styles.hint}>Lines with the same heading are alternatives: the client picks one.</span>
        </>
      )}
    </div>
  );
}
