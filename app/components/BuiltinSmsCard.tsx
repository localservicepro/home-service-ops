import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertCircle, Check, MessageSquareText, Send } from "lucide-react";
import { getSmsBuiltin } from "../endpoints/sms/builtin_GET.schema";
import { postSmsBuiltin } from "../endpoints/sms/builtin_POST.schema";
import { useMe } from "../helpers/useMe";
import { Button } from "./Button";
import { Input } from "./Input";
import { Progress } from "./Progress";
import { Skeleton } from "./Skeleton";
import { Switch } from "./Switch";
import card from "./XeroCard.module.css";
import styles from "./BuiltinSmsCard.module.css";

export const SMS_BUILTIN_KEY = ["sms", "builtin"];

/** Settings: texting included with the plan (the platform's ClickSend account), no setup needed. */
export function BuiltinSmsCard() {
  const qc = useQueryClient();
  const { data: me } = useMe();
  const { data, isLoading } = useQuery({ queryKey: SMS_BUILTIN_KEY, queryFn: () => getSmsBuiltin(), staleTime: 30_000 });
  const [busy, setBusy] = useState<string | null>(null);
  const [testTo, setTestTo] = useState("");
  const [alerts, setAlerts] = useState(false);
  const [alertPhone, setAlertPhone] = useState("");
  const [sender, setSender] = useState("");
  useEffect(() => {
    if (!data) return;
    setAlerts(data.prefs.ownerAlerts);
    setAlertPhone(data.prefs.ownerPhone);
    setSender(data.senderId ?? "");
  }, [data]);

  const run = async (key: string, body: Parameters<typeof postSmsBuiltin>[0], ok?: (to?: string) => string) => {
    setBusy(key);
    try {
      const r = await postSmsBuiltin(body);
      if (ok) toast.success(ok(r.to));
      await qc.invalidateQueries({ queryKey: SMS_BUILTIN_KEY });
      qc.invalidateQueries({ queryKey: ["sms", "status"] });
      qc.invalidateQueries({ queryKey: ["settings", "messages"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setBusy(null);
    }
  };

  if (!isLoading && data && !data.configured && !me?.platformAdmin) return null;
  const gateway = data?.route === "mycrmsim";
  const on = !!data?.enabled && !!data?.configured;
  const pct = data && data.allowance > 0 ? Math.min(100, Math.round((data.used / data.allowance) * 100)) : 0;
  const alertsDirty = !!data && (alerts !== data.prefs.ownerAlerts || (alerts && alertPhone.trim() !== data.prefs.ownerPhone));

  return (
    <div className={card.card}>
      <div className={card.head}>
        <span className={`${card.icon} ${on && !gateway ? card.iconOn : ""}`}>
          <MessageSquareText size={18} />
        </span>
        <div className={card.text}>
          <b>Texting included</b>
          {isLoading ? (
            <Skeleton className={card.skel} />
          ) : gateway ? (
            <small>Your SMS Gateway is connected, so texts go from your own number. This takes over if you disconnect it.</small>
          ) : data?.senderId ? (
            <small>
              Texts to clients come from <strong>{data.senderId}</strong>. Nothing to set up.
            </small>
          ) : (
            <small>Text quotes, invoices, reminders and review requests to clients. They come from a shared number and start with your business name.</small>
          )}
        </div>
        {data?.configured && !gateway && (
          <span className={`${card.badge} ${on ? "" : card.warnBadge}`}>
            {on ? <Check size={12} /> : <AlertCircle size={12} />} {on ? "On" : "Off"}
          </span>
        )}
      </div>

      {data && !data.configured && (
        <p className={card.warn}>
          <AlertCircle size={14} /> Not set up for the app yet: add CLICKSEND_USERNAME and CLICKSEND_API_KEY to the Supabase Edge Function secrets. See docs/INTEGRATIONS.md, section 9b. Only platform admins see this card until then.
        </p>
      )}

      {data?.configured && (
        <>
          <div className={styles.usage}>
            <div className={styles.usageTop}>
              <span>
                <b>{data.used}</b> of {data.allowance} texts used this month
              </span>
              <span>Resets on the 1st</span>
            </div>
            <Progress value={pct} className={`${styles.full} ${pct >= 90 ? styles.over : ""}`} aria-label="Texts used this month" />
          </div>
          <p className={card.hint}>A long text counts as 2 or more. Connect your own SMS Gateway for unlimited texts from your own number.</p>

          <div className={styles.row}>
            <span>
              <b>Use built-in texting</b>
              <small>Off means texts only go through your own SMS Gateway.</small>
            </span>
            <Switch checked={data.enabled} disabled={busy === "enable"} onCheckedChange={(v) => run("enable", { action: "enable", enabled: v }, () => (v ? "Texting switched on" : "Texting switched off"))} aria-label="Use built-in texting" />
          </div>

          {!gateway && on && (
            <>
              <div className={styles.row}>
                <span>
                  <b>Text me about new enquiries</b>
                  <small>Website enquiries and quote accept/decline replies. Counts toward your texts.</small>
                </span>
                <Switch checked={alerts} onCheckedChange={setAlerts} aria-label="Text me about new enquiries" />
              </div>
              {alerts && <Input value={alertPhone} onChange={(e) => setAlertPhone(e.target.value)} placeholder="Your mobile, 04xx xxx xxx" inputMode="tel" aria-label="Your mobile" />}
              {alertsDirty && (
                <Button disabled={busy === "alerts"} onClick={() => run("alerts", { action: "alerts", ownerAlerts: alerts, ownerPhone: alertPhone }, () => "Saved")}>
                  {busy === "alerts" ? "Saving…" : "Save"}
                </Button>
              )}
              <div className={styles.inline}>
                <Input value={testTo} onChange={(e) => setTestTo(e.target.value)} placeholder="Mobile for a test text" inputMode="tel" aria-label="Mobile for a test text" />
                <Button variant="outline" disabled={testTo.trim().length < 8 || busy === "test"} onClick={() => run("test", { action: "test", to: testTo }, (to) => `Test sent to ${to}`)}>
                  <Send size={14} /> {busy === "test" ? "Sending…" : "Send test"}
                </Button>
              </div>
            </>
          )}

          {me?.platformAdmin && (
            <div className={styles.row}>
              <span>
                <b>Business-name sender (platform admin)</b>
                <small>Only after it's registered with the ACMA in ClickSend under this business's ABN. Leave empty for the shared number.</small>
                <span className={styles.inline} style={{ marginTop: 6 }}>
                  <Input value={sender} onChange={(e) => setSender(e.target.value)} placeholder="e.g. GreenEdge" maxLength={11} aria-label="Business-name sender" />
                  <Button variant="outline" disabled={busy === "sender" || sender.trim() === (data.senderId ?? "")} onClick={() => run("sender", { action: "sender", senderId: sender }, () => "Sender saved")}>
                    Save
                  </Button>
                </span>
              </span>
            </div>
          )}
        </>
      )}
    </div>
  );
}
