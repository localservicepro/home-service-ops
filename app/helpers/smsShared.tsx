// Shared (app and server) SMS bits for the built-in texting allowance. No server imports.

// Characters in the GSM 03.38 basic set plus its extension table (which count double).
const GSM = "@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà";
const GSM_EXT = "^{}\\[~]|€\f";

/** How many SMS parts a message costs: 160/153 characters in plain text, 70/67 with emoji or other symbols. */
export function smsParts(text: string): number {
  let units = 0;
  let unicode = false;
  for (const ch of text) {
    if (GSM.includes(ch)) units += 1;
    else if (GSM_EXT.includes(ch)) units += 2;
    else {
      unicode = true;
      break;
    }
  }
  if (unicode) {
    const n = [...text].reduce((a, ch) => a + (ch.codePointAt(0)! > 0xffff ? 2 : 1), 0);
    return n <= 70 ? 1 : Math.ceil(n / 67);
  }
  return units <= 160 ? 1 : Math.ceil(units / 153);
}

export type SmsRoute = "mycrmsim" | "builtin" | null;

/** Which way a business's texts go: its own SMS Gateway first, then the built-in texting. */
export function pickSmsRoute(o: { gatewayReady: boolean; builtinConfigured: boolean; builtinEnabled: boolean }): SmsRoute {
  if (o.gatewayReady) return "mycrmsim";
  if (o.builtinConfigured && o.builtinEnabled) return "builtin";
  return null;
}

/** Business-name sender: 2 to 11 letters, numbers or spaces, at least one letter. */
export function checkSenderId(raw: string): { ok: true; value: string } | { ok: false; error: string } {
  const v = raw.trim().replace(/\s+/g, " ");
  if (!/^[A-Za-z0-9 ]{2,11}$/.test(v)) return { ok: false, error: "Use 2 to 11 letters, numbers or spaces." };
  if (!/[A-Za-z]/.test(v)) return { ok: false, error: "Include at least one letter." };
  return { ok: true, value: v };
}
