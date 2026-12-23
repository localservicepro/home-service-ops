import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Minus, Plus, X, Send, SlidersHorizontal } from "lucide-react";
import { toast } from "sonner";
import type { OutputType as Snapshot, Quote, Job, LineItem } from "../endpoints/ops/snapshot_GET.schema";
import { postQuotesSave } from "../endpoints/quotes/save_POST.schema";
import { useOpsMutation } from "../helpers/useOpsMutation";
import { pricing } from "../helpers/pricing";
import { Input } from "./Input";
import { Textarea } from "./Textarea";
import { Switch } from "./Switch";
import { Button } from "./Button";
import { Chip } from "./Chip";
import { Initials } from "./Initials";
import { SectionLabel } from "./SectionLabel";
import { PhotoGallery } from "./PhotoGallery";
import { JobDetailsList } from "./JobDetailsList";
import { AddressInput } from "./AddressInput";
import { LineOptionsPanel } from "./LineOptionsPanel";
import { isChoice } from "../helpers/lineOptions";
import { cleanArea, fmtM2, totalM2, type PropertyArea } from "../helpers/areaShared";
import { postClientsAreas } from "../endpoints/clients/areas_POST.schema";
import { AreaMapView } from "./AreaMapView";
import { AreaTracerSheet, type TracedArea } from "./AreaTracer";
import { prefetchLocation } from "../helpers/locateOne";
import { Ruler } from "lucide-react";
import styles from "./QuoteBuilder.module.css";

type EditLine = Omit<LineItem, "price"> & { price: string };
const lid = () => `l${Date.now()}${Math.floor(Math.random() * 1000)}`;

export function QuoteBuilder({
  data,
  quote,
  fromJob,
  forClientId,
  onSaved,
  inSheet,
  className,
}: {
  data: Snapshot;
  quote?: Quote;
  fromJob?: Job;
  /** Start a new quote for this client (e.g. from the client panel). */
  forClientId?: number;
  /** Called after saving instead of opening the quote's page (e.g. the quote panel on a client). */
  onSaved?: (id: number, how: "send" | "draft") => void;
  /** Shown inside a side panel: the buttons stick to the panel's bottom. */
  inSheet?: boolean;
  className?: string;
}) {
  const navigate = useNavigate();
  // On wide screens the builder fills the rest of the window (three columns, each scrolling on its own).
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [fitHeight, setFitHeight] = useState<number | null>(null);
  useLayoutEffect(() => {
    if (inSheet) return;
    const mq = window.matchMedia("(min-width: 1100px)");
    const fit = () => {
      const el = wrapRef.current;
      if (!el || !mq.matches) return setFitHeight(null);
      const top = el.getBoundingClientRect().top + window.scrollY;
      setFitHeight(Math.max(480, window.innerHeight - top - 12));
    };
    fit();
    window.addEventListener("resize", fit);
    mq.addEventListener("change", fit);
    return () => {
      window.removeEventListener("resize", fit);
      mq.removeEventListener("change", fit);
    };
  }, [inSheet]);
  const [query, setQuery] = useState("");
  const [clientId, setClientId] = useState<number | null>(null);
  const [customer, setCustomer] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [addingAddr, setAddingAddr] = useState(false);
  const [lines, setLines] = useState<EditLine[]>([]);
  const [discount, setDiscount] = useState("");
  // New quotes start with the business's GST setting (Branding & documents).
  const [gst, setGst] = useState(quote ? quote.gst : (data.settings.docs?.gstDefault ?? true));
  const [note, setNote] = useState("");
  const [customName, setCustomName] = useState("");
  const [customPrice, setCustomPrice] = useState("");
  // The line whose description and options are open.
  const [openOpts, setOpenOpts] = useState<string | null>(null);
  // This quote's own terms; null = the business's standard quote terms.
  const [terms, setTerms] = useState<string | null>(quote?.terms ?? null);
  // Traced property area shown on the quote.
  const [area, setArea] = useState<PropertyArea | null>(quote?.area ?? null);

  // Prefill once from the quote being adjusted, or from the request it's quoting.
  useEffect(() => {
    const src = quote ?? fromJob;
    if (!src) return;
    setCustomer(src.customer);
    setQuery(src.customer);
    setClientId(src.clientId);
    setConfirmed(true);
    setAddress(src.address);
    const srcClient = src.clientId ? data.clients.find((c) => c.id === src.clientId) : undefined;
    setPhone(srcClient?.phone || (fromJob?.phone ?? ""));
    setEmail(srcClient?.email ?? "");
    if (quote) {
      setLines(quote.lines.map((l) => ({ ...l, price: String(l.price) })));
      setDiscount(quote.discount ? String(quote.discount) : "");
      setGst(quote.gst);
      setNote(quote.note);
    } else if (fromJob) {
      // Preload the requested services at their current prices (all editable).
      if (fromJob.lines.length) {
        setLines(fromJob.lines.map((l) => ({ ...l, id: lid(), price: String(l.price) })));
      } else if (fromJob.service) {
        const byName = new Map(data.services.map((s) => [s.name.toLowerCase(), s]));
        const whole = byName.get(fromJob.service.trim().toLowerCase());
        const names = whole ? [fromJob.service] : fromJob.service.split(/\s*,\s*/).filter(Boolean);
        setLines(
          names.map((n) => {
            const svc = byName.get(n.trim().toLowerCase());
            return { id: lid(), kind: svc ? "service" : "custom", refId: svc?.id ?? null, parentId: null, name: svc?.name ?? n, qty: 1, price: svc?.price ? String(svc.price) : "" };
          }),
        );
      }
      // CRM notes are internal; they show under Request details instead of going to the customer.
      if (fromJob.source !== "leadconnector") {
        setNote(fromJob.notes.replace(/\n?Email: .*$/m, "").replace(/\n?— Sent from your website form$/m, "").trim());
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quote?.id, fromJob?.id]);

  const client = clientId ? data.clients.find((c) => c.id === clientId) : undefined;
  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q || confirmed) return [];
    return data.clients.filter((c) => c.name.toLowerCase().includes(q)).slice(0, 5);
  }, [query, confirmed, data.clients]);

  const pickClient = (id: number) => {
    const c = data.clients.find((x) => x.id === id)!;
    setClientId(c.id);
    setCustomer(c.name);
    setQuery(c.name);
    setConfirmed(true);
    setAddingAddr(false);
    setAddress(c.addresses.length === 1 ? c.addresses[0] : "");
    setPhone(c.phone);
    setEmail(c.email);
  };
  // A new quote started from a client: fill in who it's for.
  useEffect(() => {
    if (!quote && !fromJob && forClientId && data.clients.some((c) => c.id === forClientId)) pickClient(forClientId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [forClientId]);
  const addNewCustomer = () => {
    setClientId(null);
    setCustomer(query.trim());
    setConfirmed(true);
    setAddress("");
    setPhone("");
    setEmail("");
  };

  const services = data.services.filter((s) => s.active || lines.some((l) => l.refId === s.id));
  const addService = (sid: number) => {
    const s = data.services.find((x) => x.id === sid)!;
    setLines((ls) => [...ls, { id: lid(), kind: "service", refId: s.id, parentId: null, name: s.name, qty: 1, price: s.price ? String(s.price) : "" }]);
  };
  const addAddon = (parent: EditLine, addonId: number) => {
    const a = data.addons.find((x) => x.id === addonId)!;
    setLines((ls) => {
      const idx = ls.findIndex((l) => l.id === parent.id);
      let end = idx + 1;
      while (end < ls.length && ls[end].parentId === parent.id) end++;
      const line: EditLine = { id: lid(), kind: "addon", refId: a.id, parentId: parent.id, name: a.name, qty: 1, price: String(a.price) };
      return [...ls.slice(0, end), line, ...ls.slice(end)];
    });
  };
  const patch = (id: string, p: Partial<EditLine>) => setLines((ls) => ls.map((l) => (l.id === id ? { ...l, ...p } : l)));
  // Options: picking a line as a choice's default un-picks the others in that choice.
  const patchOpt = (id: string, p: Partial<EditLine>) =>
    setLines((ls) => {
      const next = ls.map((l) => (l.id === id ? { ...l, ...p } : l));
      const me = next.find((l) => l.id === id);
      if (me?.group && me.selected !== false && ("selected" in p || "group" in p))
        return next.map((l) => (l.id !== id && l.group === me.group ? { ...l, selected: false } : l));
      return next;
    });
  // Measuring: saved to the client (when there is one) and attached to this quote.
  const [tracing, setTracing] = useState<{ area?: PropertyArea } | null>(null);
  const saveArea = useOpsMutation(postClientsAreas);
  const onTraced = (a: TracedArea) => {
    if (!clientId) {
      setArea(cleanArea(a));
      setTracing(null);
      return;
    }
    saveArea.mutate(
      { action: "save", clientId, area: a },
      {
        onSuccess: (out) => {
          if (out.saved) setArea(out.saved);
          setTracing(null);
        },
      },
    );
  };
  // Picked a property: look it up now so "Measure on the map" opens straight onto it.
  useEffect(() => {
    if (!address.trim() || area) return;
    const t = setTimeout(() => prefetchLocation(address), 800);
    return () => clearTimeout(t);
  }, [address, area]);
  const groups = [...new Set(lines.map((l) => l.group?.trim()).filter((g): g is string => !!g))];
  const hasChoices = lines.some(isChoice);
  const remove = (id: string) => setLines((ls) => ls.filter((l) => l.id !== id && l.parentId !== id));
  const addCustom = () => {
    if (!customName.trim()) return;
    setLines((ls) => [...ls, { id: lid(), kind: "custom", refId: null, parentId: null, name: customName.trim(), qty: 1, price: customPrice }]);
    setCustomName("");
    setCustomPrice("");
  };

  const totals = pricing.calcTotals(lines, discount, gst);
  // Saving doesn't email or text anything. "Send" saves, then opens the quote's send screen
  // (email, SMS or both) so it actually goes out; "Save draft" just saves.
  const save = useOpsMutation(postQuotesSave);
  const [mode, setMode] = useState<"send" | "draft">("send");

  const submit = (how: "send" | "draft") => {
    setMode(how);
    const clean = lines
      .filter((l) => l.name.trim())
      .map((l) => {
        const group = l.group?.trim() || undefined;
        const description = l.description?.trim() || undefined;
        return {
          ...l,
          name: l.name.trim(),
          price: pricing.toNum(l.price),
          qty: Math.max(1, l.qty),
          description,
          group,
          optional: !group && l.optional ? true : undefined,
          selected: group || l.optional ? l.selected !== false : undefined,
        };
      });
    save.mutate(
      {
        ...(quote ? { id: quote.id } : {}),
        clientId,
        customer: customer.trim(),
        address: address.trim(),
        phone: phone.trim(),
        email: email.trim(),
        note,
        terms,
        area: area ? { id: area.id, address: area.address, name: area.name, shapes: area.shapes.map((x) => ({ id: x.id, label: x.label, path: x.path })) } : null,
        lines: clean,
        discount: pricing.toNum(discount),
        gst,
        ...(!quote && fromJob ? { fromJobId: fromJob.id } : {}),
      },
      {
        onSuccess: (out) => {
          if (onSaved) return onSaved(out.id, how);
          if (how === "draft") toast.success(quote ? "Changes saved" : "Quote saved as a draft");
          navigate(`/quotes/${out.id}${how === "send" ? "?send=1" : ""}`, { replace: true });
        },
      },
    );
  };

  const emailInvalid = !!email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const canSend = confirmed && customer.trim() && !emailInvalid && lines.some((l) => l.name.trim()) && !save.isPending;

  const requestJob = fromJob ?? (quote?.requestJobId ? data.jobs.find((j) => j.id === quote.requestJobId) : undefined);
  const requestPhotos = requestJob?.photos ?? [];

  return (
    <div ref={wrapRef} className={`${styles.wrap} ${inSheet ? styles.inSheet : styles.page} ${className ?? ""}`} style={fitHeight ? { height: fitHeight } : undefined}>
      <div className={styles.colA}>
      {/* customer */}
      <section className={styles.card}>
        <SectionLabel>Customer</SectionLabel>
        {confirmed ? (
          <div className={styles.picked}>
            <Initials name={customer} size={38} />
            <div className={styles.pickedText}>
              <div className={styles.pickedName}>{customer}</div>
              <div className={styles.pickedMeta}>{client ? "Existing client" : "New customer — saved to Clients when sent"}</div>
            </div>
            <button className={styles.textBtn} onClick={() => { setConfirmed(false); setClientId(null); }}>Change</button>
          </div>
        ) : (
          <>
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search clients or type a new name" autoFocus={!forClientId} />
            {query.trim() && (
              <div className={styles.suggest}>
                {matches.map((c) => (
                  <button key={c.id} className={styles.suggestRow} onClick={() => pickClient(c.id)}>
                    <Initials name={c.name} size={28} />
                    <span className={styles.suggestName}>{c.name}</span>
                    <span className={styles.suggestMeta}>{c.addresses.length} propert{c.addresses.length === 1 ? "y" : "ies"}</span>
                  </button>
                ))}
                {!matches.some((m) => m.name.toLowerCase() === query.trim().toLowerCase()) && (
                  <button className={styles.suggestRow} onClick={addNewCustomer}>
                    <span className={styles.plus}><Plus size={15} /></span>
                    <span className={styles.suggestName}>Add “{query.trim()}” as new customer</span>
                  </button>
                )}
              </div>
            )}
          </>
        )}

        {confirmed && (
          <div className={styles.contact}>
            <label className={styles.contactField}>
              <span className={styles.subLbl}>Phone</span>
              <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="04xx xxx xxx" inputMode="tel" autoComplete="off" />
            </label>
            <label className={styles.contactField}>
              <span className={styles.subLbl}>Email</span>
              <Input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Where the quote and invoice go" type="email" inputMode="email" autoComplete="off" />
            </label>
            {emailInvalid ? (
              <p className={styles.contactError}>Check the email address.</p>
            ) : !email.trim() ? (
              <p className={styles.contactHint}>Add an email so you can send the quote and invoice straight to them.</p>
            ) : null}
          </div>
        )}

        {confirmed && (
          <div className={styles.addr}>
            <div className={styles.subLbl}>Property</div>
            {client && client.addresses.length > 0 && !addingAddr ? (
              <div className={styles.chips}>
                {client.addresses.map((a) => (
                  <Chip key={a} selected={address === a} onClick={() => setAddress(a)}>{a}</Chip>
                ))}
                <Chip onClick={() => { setAddingAddr(true); setAddress(""); }}><Plus size={13} /> New address</Chip>
              </div>
            ) : (
              <AddressInput value={address} onChange={setAddress} />
            )}
          </div>
        )}
      </section>

      {/* photos the customer attached to their request (e.g. from the website form) */}
      {requestJob && (requestJob.customFields.length > 0 || (requestJob.source === "leadconnector" && requestJob.notes)) && (
        <section className={styles.card}>
          <SectionLabel>Request details</SectionLabel>
          <JobDetailsList fields={requestJob.customFields} />
          {requestJob.source === "leadconnector" && requestJob.notes && requestPhotos.length === 0 && (
            <p className={styles.reqNotes}>{requestJob.notes}</p>
          )}
        </section>
      )}
      {requestPhotos.length > 0 && (
        <section className={styles.card}>
          <SectionLabel>Customer photos ({requestPhotos.length})</SectionLabel>
          <PhotoGallery photos={requestPhotos} size="lg" />
          {requestJob?.notes && <p className={styles.reqNotes}>{requestJob.notes.replace(/\n?— Sent from your website form$/m, "").trim()}</p>}
        </section>
      )}

      <section className={`${styles.card} ${styles.late}`}>
        <SectionLabel>Note to customer</SectionLabel>
        <Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} placeholder="Scope, inclusions, access notes…" />
      </section>

      <section className={`${styles.card} ${styles.late}`}>
        <SectionLabel>Terms</SectionLabel>
        <label className={styles.tRow}>
          <span>Use my standard quote terms</span>
          <Switch checked={terms === null} onCheckedChange={(v) => setTerms(v ? null : data.settings.docs?.quoteTerms ?? "")} />
        </label>
        {terms === null ? (
          <p className={styles.optHint}>
            {data.settings.docs?.quoteTerms ? "Your standard terms from Settings → Branding & documents go on this quote." : "No standard terms yet. Add them in Settings → Branding & documents, or turn this off to write terms for this quote."}
          </p>
        ) : (
          <Textarea value={terms} onChange={(e) => setTerms(e.target.value)} rows={5} maxLength={4000} placeholder="Terms for this quote: scope, access, payment, cancellations…" />
        )}
      </section>
      </div>

      <div className={styles.colB}>
      {/* services */}
      <section className={styles.card}>
        <SectionLabel>Services</SectionLabel>
        <div className={styles.chips}>
          {services.map((s) => (
            <Chip key={s.id} onClick={() => addService(s.id)}>
              <Plus size={13} /> {s.name}
              <span className={styles.chipPrice}>{s.price ? pricing.moneyShort(s.price) : "Quote"}</span>
            </Chip>
          ))}
        </div>

        {lines.length > 0 && (
          <div className={styles.lines}>
            {lines.map((l) => {
              const suggestions =
                l.kind === "service" && l.refId
                  ? data.addons.filter((a) => a.serviceIds.includes(l.refId!) && !lines.some((x) => x.parentId === l.id && x.refId === a.id))
                  : [];
              return (
                <div key={l.id} className={l.kind === "addon" ? styles.addonLine : styles.lineBlock}>
                  <div className={styles.line}>
                    {l.kind === "custom" ? (
                      <Input value={l.name} onChange={(e) => patch(l.id, { name: e.target.value })} className={styles.lineNameInput} />
                    ) : (
                      <span className={styles.lineName}>{l.kind === "addon" ? "↳ " : ""}{l.name}</span>
                    )}
                    <div className={styles.qty}>
                      <button onClick={() => patch(l.id, { qty: Math.max(1, l.qty - 1) })} aria-label="Less"><Minus size={13} /></button>
                      <span>{l.qty}</span>
                      <button onClick={() => patch(l.id, { qty: Math.min(999, l.qty + 1) })} aria-label="More"><Plus size={13} /></button>
                    </div>
                    <Input value={l.price} onChange={(e) => patch(l.id, { price: e.target.value })} placeholder="$0" inputMode="decimal" className={styles.priceInput} />
                    <button className={styles.x} onClick={() => remove(l.id)} aria-label={`Remove ${l.name}`}><X size={14} /></button>
                  </div>
                  <button type="button" className={styles.optToggle} onClick={() => setOpenOpts(openOpts === l.id ? null : l.id)} aria-expanded={openOpts === l.id}>
                    <SlidersHorizontal size={12} />
                    {l.group ? `Choice: ${l.group}${l.selected !== false ? " · picked" : ""}` : l.optional ? `Optional add-on${l.selected !== false ? " · ticked" : ""}` : "Description & options"}
                    {l.description ? " · has description" : ""}
                  </button>
                  {openOpts === l.id && <LineOptionsPanel line={l} groups={groups} onChange={(p) => patchOpt(l.id, p)} />}
                  {suggestions.length > 0 && (
                    <div className={styles.addonChips}>
                      {suggestions.map((a) => (
                        <button key={a.id} className={styles.addonChip} onClick={() => addAddon(l, a.id)}>
                          + {a.name} <b>{pricing.moneyShort(a.price)}</b>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        <div className={styles.custom}>
          <Input value={customName} onChange={(e) => setCustomName(e.target.value)} placeholder="Custom item" />
          <Input value={customPrice} onChange={(e) => setCustomPrice(e.target.value)} placeholder="$0" inputMode="decimal" className={styles.priceInput} />
          <Button variant="secondary" onClick={addCustom} disabled={!customName.trim()}>Add</Button>
        </div>
      </section>

      </div>

      <div className={styles.colC}>
      <div className={styles.colCBody}>
      {/* measured area shown on the quote */}
      {confirmed && (
        <section className={styles.card}>
          <SectionLabel>Property area</SectionLabel>
          {area ? (
            <>
              <AreaMapView area={area} title={`${area.name} · ${fmtM2(totalM2(area))}`} />
              <div className={styles.chips}>
                <Chip onClick={() => setTracing({ area })}>Edit area</Chip>
                <Chip onClick={() => setArea(null)}><X size={13} /> Remove from quote</Chip>
              </div>
            </>
          ) : (
            <>
              {(client?.areas ?? []).length > 0 && (
                <div className={styles.chips}>
                  {[...(client?.areas ?? [])]
                    .sort((a, b) => Number(b.address === address) - Number(a.address === address))
                    .map((a) => (
                      <Chip key={a.id} onClick={() => setArea(a)}>
                        <Plus size={13} /> {a.name} <span className={styles.chipPrice}>{fmtM2(totalM2(a))}</span>
                      </Chip>
                    ))}
                </div>
              )}
              <div className={styles.chips}>
                <Chip onClick={() => setTracing({})} disabled={!address.trim()}>
                  <Ruler size={13} /> Measure on the map
                </Chip>
              </div>
              <p className={styles.optHint}>
                {address.trim() ? "Optional. Trace the lawn or work area on a satellite map; it shows on the quote with its size." : "Pick the property first to measure it on the map."}
              </p>
            </>
          )}
          <AreaTracerSheet
            open={!!tracing}
            onOpenChange={(v) => !v && setTracing(null)}
            address={tracing?.area?.address || address}
            initial={tracing?.area}
            saving={saveArea.isPending}
            onSave={onTraced}
          />
        </section>
      )}

      {/* totals */}
      <section className={styles.card}>
        <div className={styles.tRow}><span>Subtotal</span><span>{pricing.fmtMoney(totals.sub)}</span></div>
        <div className={styles.tRow}>
          <span>Discount</span>
          <Input value={discount} onChange={(e) => setDiscount(e.target.value)} placeholder="$0" inputMode="decimal" className={styles.priceInput} />
        </div>
        <label className={styles.tRow}>
          <span>Add GST (10%) {gst && <em className={styles.gst}>{pricing.fmtMoney(totals.gst)}</em>}</span>
          <Switch checked={gst} onCheckedChange={setGst} />
        </label>
        <div className={styles.total}><span>Total</span><span>{pricing.fmtMoney(totals.total)}</span></div>
        {hasChoices && <p className={styles.optHint}>With the options picked to start with. The client can change them on the quote, and the total follows.</p>}
      </section>

      </div>

      <div className={styles.sendBar}>
        <Button size="lg" variant="outline" onClick={() => submit("draft")} disabled={!canSend} className={styles.draft}>
          {save.isPending && mode === "draft" ? "Saving…" : quote ? "Save changes" : "Save draft"}
        </Button>
        <Button size="lg" onClick={() => submit("send")} disabled={!canSend} className={styles.send}>
          <Send size={17} /> {save.isPending && mode === "send" ? "Saving…" : `${quote ? "Save & resend" : "Send quote"} · ${pricing.fmtMoney(totals.total)}`}
        </Button>
      </div>
      </div>
    </div>
  );
}
