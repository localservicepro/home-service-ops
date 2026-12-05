import { Component, type ReactNode } from "react";

// After an update, a browser still running the old version asks for page files that no longer
// exist. Reload once to pick up the new version (guarded so it can't loop).
const RELOAD_KEY = "hso.reloadedForUpdate";
export const isStaleChunkError = (e: unknown) =>
  /dynamically imported module|Importing a module script failed|Failed to fetch dynamically|error loading dynamically|ChunkLoadError|Unable to preload CSS/i.test(
    e instanceof Error ? `${e.name} ${e.message}` : String(e),
  );
export function reloadForUpdate() {
  try {
    const last = Number(sessionStorage.getItem(RELOAD_KEY) || 0);
    if (Date.now() - last < 30_000) return false;
    sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
  } catch {
    /* private mode: reload anyway */
  }
  window.location.reload();
  return true;
}

/** Catches a page that fails to load or crashes, and shows a way out instead of a blank screen. */
export class AppErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  componentDidCatch(error: Error) {
    console.error("[app]", error);
    if (isStaleChunkError(error)) reloadForUpdate();
  }
  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    const stale = isStaleChunkError(error);
    return (
      <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24, background: "var(--background, #f3f6fa)", fontFamily: "var(--font-family-base, system-ui)" }}>
        <div style={{ maxWidth: 440, width: "100%", padding: 24, borderRadius: 16, background: "#fff", border: "1px solid #dfe6ee", boxShadow: "0 10px 30px rgba(8,23,43,.08)" }}>
          <h1 style={{ margin: 0, fontSize: 20, color: "#08172b" }}>{stale ? "The app has been updated" : "Something went wrong on this page"}</h1>
          <p style={{ margin: "8px 0 16px", fontSize: 14, color: "#5a7189", lineHeight: 1.5 }}>
            {stale ? "Reload to get the latest version." : "Reload to try again. If it keeps happening, send us the message below."}
          </p>
          {!stale && (
            <pre style={{ margin: "0 0 16px", padding: 10, borderRadius: 10, background: "#f3f6fa", fontSize: 12, color: "#08172b", whiteSpace: "pre-wrap", wordBreak: "break-word", maxHeight: 160, overflow: "auto" }}>
              {error.message || String(error)}
            </pre>
          )}
          <div style={{ display: "flex", gap: 8 }}>
            <button type="button" onClick={() => window.location.reload()} style={{ flex: 1, height: 40, border: "none", borderRadius: 10, background: "#1479d6", color: "#fff", fontWeight: 700, cursor: "pointer" }}>
              Reload
            </button>
            <button type="button" onClick={() => (window.location.href = "/")} style={{ flex: 1, height: 40, borderRadius: 10, border: "1px solid #dfe6ee", background: "#fff", color: "#08172b", fontWeight: 700, cursor: "pointer" }}>
              Go home
            </button>
          </div>
        </div>
      </div>
    );
  }
}
