// Builds a plain RFC 5322 email (HTML + text alternative) for sending through Gmail's API.
// No server imports, so it can be tested.

export type MimeMessage = {
  fromName: string;
  fromEmail: string;
  to: string;
  cc?: string[];
  replyTo?: string;
  subject: string;
  html: string;
  text: string;
};

const b64 = (s: string) => Buffer.from(s, "utf8").toString("base64");
/** Header text: plain ASCII as is, anything else as a UTF-8 encoded word. */
export function encodeHeader(s: string): string {
  const clean = s.replace(/[\r\n]+/g, " ").trim();
  return /^[\x20-\x7e]*$/.test(clean) ? clean : `=?UTF-8?B?${b64(clean)}?=`;
}
/** "Name" <address>, with the name quoted or encoded as needed. */
export function mailbox(name: string, email: string): string {
  const addr = email.replace(/[\r\n<>]/g, "").trim();
  const n = name.replace(/[\r\n]+/g, " ").replace(/"/g, "").trim();
  if (!n) return addr;
  return /^[\x20-\x7e]*$/.test(n) ? `"${n}" <${addr}>` : `${encodeHeader(n)} <${addr}>`;
}
const wrap76 = (s: string) => s.replace(/.{76}/g, "$&\r\n");
const headerAddr = (s: string) => s.replace(/[\r\n,;<>]/g, "").trim();

export function buildMime(m: MimeMessage, boundary = `hso_${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`): string {
  const lines = [
    `From: ${mailbox(m.fromName, m.fromEmail)}`,
    `To: ${headerAddr(m.to)}`,
    ...(m.cc?.length ? [`Cc: ${m.cc.map(headerAddr).filter(Boolean).join(", ")}`] : []),
    ...(m.replyTo && m.replyTo.toLowerCase() !== m.fromEmail.toLowerCase() ? [`Reply-To: ${headerAddr(m.replyTo)}`] : []),
    `Subject: ${encodeHeader(m.subject)}`,
    "MIME-Version: 1.0",
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    "",
    `--${boundary}`,
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    wrap76(b64(m.text)),
    `--${boundary}`,
    "Content-Type: text/html; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    wrap76(b64(m.html)),
    `--${boundary}--`,
    "",
  ];
  return lines.join("\r\n");
}

/** Gmail's API wants the whole message as URL-safe base64. */
export const toBase64Url = (s: string) => Buffer.from(s, "utf8").toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
