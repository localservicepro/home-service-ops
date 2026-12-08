// The in-app Guides (knowledge base). Each guide is plain data: a list of blocks the Guides page
// renders. Text can use **bold** and [links](/path) (in-app paths open in the app).

export type Block =
  | { h: string }
  | { p: string }
  | { steps: string[] }
  | { list: string[] }
  | { tip: string }
  | { note: string }
  | { warn: string }
  /** A screenshot in public/guides/ (webp). */
  | { img: string; caption: string; wide?: boolean }
  /** A short demo video in public/guides/ (mp4), with a poster frame. */
  | { video: string; poster: string; caption: string }
  /** A row of label/value facts, e.g. what each status means. */
  | { table: [string, string][]; head?: [string, string] };

export type Audience = "everyone" | "office" | "crew";

export type CategoryKey = "start" | "quotes" | "jobs" | "schedule" | "crew" | "payments" | "clients" | "messages" | "reviews" | "settings" | "help";

export type Guide = {
  slug: string;
  title: string;
  summary: string;
  category: CategoryKey;
  audience: Audience;
  /** Reading time, in minutes. */
  minutes: number;
  /** Extra words people might search for. */
  keywords?: string[];
  /** Shown on the card and at the top. */
  cover?: string;
  blocks: Block[];
  related?: string[];
};
