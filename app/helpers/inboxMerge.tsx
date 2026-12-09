// Inbox: one conversation per contact, whether they texted, emailed or both.
// Pure (no server imports) so it can be tested.

export type Channel = "sms" | "email";

type SmsThread = { phone: string; clientId: number | null; name: string | null; lastText: string; lastDirection: "in" | "out"; lastAt: string | null; unread: number };
type MailThread = { email: string; clientId: number | null; name: string | null; lastText: string; subject: string; lastDirection: "in" | "out"; lastAt: Date | string; unread: number };

export type Contact = {
  /** client:<id>, else the phone (+61…) or the email address. */
  key: string;
  clientId: number | null;
  name: string | null;
  phone: string | null;
  email: string | null;
  channels: Channel[];
  lastText: string;
  lastAt: number;
  lastDirection: "in" | "out";
  lastChannel: Channel;
  /** Unread conversations on each channel, added up. */
  unread: number;
  /** Channel of the newest message they sent, to reply the same way. */
  lastInChannel: Channel | null;
};

const ms = (d: Date | string | null) => (d ? new Date(d).getTime() || 0 : 0);

export function mergeThreads(sms: SmsThread[], mail: MailThread[]): Contact[] {
  const byKey = new Map<string, Contact>();
  const add = (key: string, c: Omit<Contact, "key" | "channels" | "lastInChannel"> & { channel: Channel }) => {
    const cur = byKey.get(key);
    const lastIn = c.lastDirection === "in" ? c.channel : null;
    if (!cur) {
      byKey.set(key, { key, clientId: c.clientId, name: c.name, phone: c.phone, email: c.email, channels: [c.channel], lastText: c.lastText, lastAt: c.lastAt, lastDirection: c.lastDirection, lastChannel: c.lastChannel, unread: c.unread, lastInChannel: lastIn });
      return;
    }
    if (!cur.channels.includes(c.channel)) cur.channels.push(c.channel);
    cur.phone ??= c.phone;
    cur.email ??= c.email;
    cur.name ??= c.name;
    cur.unread += c.unread;
    if (c.lastAt > cur.lastAt) {
      cur.lastText = c.lastText;
      cur.lastAt = c.lastAt;
      cur.lastDirection = c.lastDirection;
      cur.lastChannel = c.lastChannel;
      if (lastIn) cur.lastInChannel = lastIn;
    } else if (!cur.lastInChannel && lastIn) cur.lastInChannel = lastIn;
  };
  for (const t of sms) {
    add(t.clientId ? `client:${t.clientId}` : t.phone, {
      channel: "sms", clientId: t.clientId, name: t.name, phone: t.phone, email: null,
      lastText: t.lastText, lastAt: ms(t.lastAt), lastDirection: t.lastDirection, lastChannel: "sms", unread: t.unread,
    });
  }
  for (const t of mail) {
    add(t.clientId ? `client:${t.clientId}` : t.email, {
      channel: "email", clientId: t.clientId, name: t.name, phone: null, email: t.email,
      lastText: t.lastText || t.subject, lastAt: ms(t.lastAt), lastDirection: t.lastDirection, lastChannel: "email", unread: t.unread,
    });
  }
  return [...byKey.values()].sort((a, b) => b.lastAt - a.lastAt);
}

/** The contact a link points at: its key, or a phone / email that belongs to it. */
export function findContact(list: Contact[], ref: string | null) {
  if (!ref) return null;
  const r = ref.toLowerCase();
  return list.find((c) => c.key === ref || c.phone === ref || c.email === r) ?? null;
}

/** Which channel the reply box starts on: how they last reached you, else whatever works. */
export function defaultChannel(c: { lastInChannel: Channel | null; lastChannel: Channel | null }, can: Record<Channel, boolean>): Channel | null {
  for (const ch of [c.lastInChannel, c.lastChannel, "sms", "email"] as (Channel | null)[]) if (ch && can[ch]) return ch;
  return null;
}
