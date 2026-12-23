import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Helmet } from "react-helmet";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { Check, ImagePlus, Loader2, Pencil, Trash2 } from "lucide-react";
import { useOpsData } from "../helpers/useOpsData";
import { useOpsMutation } from "../helpers/useOpsMutation";
import { postSettingsSave } from "../endpoints/settings/save_POST.schema";
import { postSettingsLogo } from "../endpoints/settings/logo_POST.schema";
import {
  BRAND_SWATCHES,
  DEFAULT_DOC_BRAND,
  INVOICE_DUE_OPTIONS,
  QUOTE_EXPIRY_OPTIONS,
  addDays,
  dueLabel,
  expiryLabel,
  isHexColor,
  parseCc,
  type DocBrand,
} from "../helpers/docBrand";
import { pricing } from "../helpers/pricing";
import type { PublicDoc } from "../helpers/publicDocs";
import { PageHeader } from "../components/PageHeader";
import { SectionLabel } from "../components/SectionLabel";
import { Switch } from "../components/Switch";
import { Input } from "../components/Input";
import { Textarea } from "../components/Textarea";
import { Button } from "../components/Button";
import { Skeleton } from "../components/Skeleton";
import { DocView } from "../components/DocView";
import styles from "./settings.documents.module.css";

const SHOW: { k: "showQty" | "showUnitPrice" | "showLineTotals" | "showTotals"; label: string; hint?: string }[] = [
  { k: "showQty", label: "Quantities" },
  { k: "showUnitPrice", label: "Unit prices" },
  { k: "showLineTotals", label: "Line item totals" },
  { k: "showTotals", label: "Subtotal, discount and GST", hint: "The total always shows." },
];

/** A sample document built from the business's real details, for the live preview. */
function sampleDoc(kind: "quote" | "invoice", d: DocBrand, business: PublicDoc["business"]): PublicDoc {
  const lines = [
    { id: "1", name: "Mow and edge the front and back lawns", qty: 1, price: 65, addon: false },
    { id: "2", name: "Trim the hedges along the driveway", qty: 2, price: 70, addon: false },
    { id: "3", name: "Green waste removal", qty: 1, price: 25, addon: true },
  ];
  const t = pricing.calcTotals(lines, 0, d.gstDefault);
  const today = new Date();
  return {
    kind,
    num: kind === "quote" ? "Q-1042" : "INV-1042",
    date: today,
    customer: "Sam Taylor",
    address: "12 Sample St, Labrador QLD",
    lines,
    ...t,
    note: "",
    discount: 0,
    gstOn: d.gstDefault,
    business,
    style: { ...d, terms: kind === "quote" ? d.quoteTerms : d.invoiceTerms },
    ...(kind === "quote"
      ? { quoteStatus: "Awaiting" as const, validUntil: d.quoteExpiryDays ? addDays(today, d.quoteExpiryDays) : null, expired: false }
      : { dueDate: d.invoiceDueDays ? addDays(today, d.invoiceDueDays) : null, invoice: { paid: false, payOnline: true, bank: null } }),
  };
}

export default function DocumentSettingsPage() {
  const { data } = useOpsData();
  const saved = data?.settings.docs;
  const [docs, setDocs] = useState<DocBrand | null>(null);
  const [ccText, setCcText] = useState("");
  const [hexText, setHexText] = useState("");
  const [previewKind, setPreviewKind] = useState<"quote" | "invoice">("quote");
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (saved && !docs) {
      setDocs(saved);
      setCcText(saved.cc.join(", "));
      setHexText(saved.color);
    }
  }, [saved, docs]);

  const cc = useMemo(() => parseCc(ccText), [ccText]);
  const current = docs ? { ...docs, cc: cc.emails } : null;
  const dirty = !!(current && saved && JSON.stringify(current) !== JSON.stringify(saved));
  const set = <K extends keyof DocBrand>(k: K, v: DocBrand[K]) => setDocs((d) => (d ? { ...d, [k]: v } : d));
  const setColor = (hex: string) => {
    setHexText(hex);
    if (isHexColor(hex)) set("color", hex.toUpperCase());
  };

  const save = useOpsMutation(postSettingsSave, "Branding saved");
  const upload = useMutation({
    mutationFn: async (f: File) => {
      const type = f.type;
      if (!/^image\/(png|jpeg|webp)$/.test(type)) throw new Error("Please choose a PNG, JPEG or WebP image.");
      const { presignedUrl, url } = await postSettingsLogo({ contentType: type, sizeBytes: f.size });
      const put = await fetch(presignedUrl, { method: "PUT", body: f, headers: { "Content-Type": type } });
      if (!put.ok) throw new Error("The logo didn't upload. Check the connection and try again.");
      return url;
    },
    onSuccess: (url) => {
      set("logoUrl", url);
      toast.success("Logo added. Save to use it.");
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't upload the logo"),
  });

  const biz = data?.settings.business;
  const business: PublicDoc["business"] = {
    name: biz?.name || "Your business",
    phone: biz?.phone ?? "",
    email: biz?.email ?? "",
    abn: biz?.abn ?? "",
    address: biz?.address ?? "",
    website: biz?.website ?? "",
  };
  const missing = biz ? [!biz.abn && "ABN", !biz.address && "address", !biz.phone && "phone", !biz.email && "email"].filter(Boolean) : [];

  return (
    <div>
      <Helmet>
        <title>Branding & documents · Local Service Pro</title>
      </Helmet>
      <PageHeader back="/settings" title="Branding & documents" subtitle="How your quotes, invoices and emails look to customers" />
      <div className={styles.pad}>
        {!docs || !current ? (
          <Skeleton className={styles.skel} />
        ) : (
          <div className={styles.layout}>
            <div className={styles.form}>
              <section>
                <SectionLabel>Your brand</SectionLabel>
                <div className={styles.card}>
                  <div className={styles.row}>
                    <div className={styles.rowText}>
                      <b>Logo</b>
                      <small>On every quote, invoice and customer email. PNG, JPEG or WebP, up to 2 MB. A wide logo on a white or clear background looks best.</small>
                    </div>
                  </div>
                  <div className={styles.logoRow}>
                    <div className={styles.logoBox}>
                      {upload.isPending ? <Loader2 className={styles.spin} size={22} /> : docs.logoUrl ? <img src={docs.logoUrl} alt="Your logo" /> : <span>No logo yet</span>}
                    </div>
                    <div className={styles.logoBtns}>
                      <Button size="sm" variant="outline" onClick={() => fileRef.current?.click()} disabled={upload.isPending}>
                        <ImagePlus size={15} /> {docs.logoUrl ? "Replace" : "Upload logo"}
                      </Button>
                      {docs.logoUrl && (
                        <Button size="sm" variant="ghost" onClick={() => set("logoUrl", null)}>
                          <Trash2 size={15} /> Remove
                        </Button>
                      )}
                    </div>
                    <input
                      ref={fileRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      hidden
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.target.value = "";
                        if (f) upload.mutate(f);
                      }}
                    />
                  </div>

                  <div className={styles.row}>
                    <div className={styles.rowText}>
                      <b>Brand colour</b>
                      <small>Used for headings, lines and buttons on your documents and emails.</small>
                    </div>
                  </div>
                  <div className={styles.swatches}>
                    {BRAND_SWATCHES.map((s) => (
                      <button
                        key={s.hex}
                        type="button"
                        title={s.name}
                        aria-label={s.name}
                        className={styles.swatch}
                        style={{ background: s.hex }}
                        onClick={() => setColor(s.hex)}
                      >
                        {docs.color === s.hex && <Check size={15} />}
                      </button>
                    ))}
                    <label className={styles.custom}>
                      <input type="color" value={docs.color} onChange={(e) => setColor(e.target.value)} aria-label="Pick a colour" />
                      <Input
                        value={hexText}
                        onChange={(e) => setColor(e.target.value.startsWith("#") ? e.target.value : `#${e.target.value}`)}
                        maxLength={7}
                        className={styles.hex}
                        aria-label="Colour code"
                      />
                    </label>
                  </div>

                  <div className={`${styles.row} ${styles.last}`}>
                    <div className={styles.rowText}>
                      <b>Business details</b>
                      <small>
                        {[business.name, business.abn && `ABN ${business.abn}`, business.address, business.phone, business.email].filter(Boolean).join(" · ")}
                        {missing.length > 0 && <em className={styles.warn}> Add your {missing.join(", ")} so they show on documents.</em>}
                      </small>
                    </div>
                    <Button size="sm" variant="outline" asChild>
                      <Link to="/settings"><Pencil size={14} /> Edit</Link>
                    </Button>
                  </div>
                </div>
              </section>

              <section>
                <SectionLabel>What customers see</SectionLabel>
                <div className={styles.card}>
                  <p className={styles.lead}>Choose the columns on your quotes and invoices. To keep your rates private, hide quantities and unit prices.</p>
                  {SHOW.map((s) => (
                    <div key={s.k} className={styles.row}>
                      <div className={styles.rowText}>
                        <b>{s.label}</b>
                        {s.hint && <small>{s.hint}</small>}
                      </div>
                      <Switch checked={docs[s.k]} onCheckedChange={(v) => set(s.k, v)} aria-label={s.label} />
                    </div>
                  ))}
                </div>
              </section>

              <section>
                <SectionLabel>Quotes</SectionLabel>
                <div className={styles.card}>
                  <div className={styles.row}>
                    <div className={styles.rowText}>
                      <b>Quote expiry</b>
                      <small>How long a customer has to accept, counted from when you send it. After that they're asked to contact you.</small>
                    </div>
                  </div>
                  <div className={styles.chips}>
                    {QUOTE_EXPIRY_OPTIONS.map((n) => (
                      <button key={n} type="button" className={docs.quoteExpiryDays === n ? styles.chipOn : styles.chip} onClick={() => set("quoteExpiryDays", n)}>
                        {expiryLabel(n)}
                      </button>
                    ))}
                  </div>
                  <div className={styles.row}>
                    <div className={styles.rowText}>
                      <b>Add GST to new quotes</b>
                      <small>The starting setting for each new quote. You can still switch it per quote.</small>
                    </div>
                    <Switch checked={docs.gstDefault} onCheckedChange={(v) => set("gstDefault", v)} aria-label="Add GST to new quotes" />
                  </div>
                  <label className={styles.field}>
                    <b>Quote terms</b>
                    <small>At the bottom of every quote: how to accept, what's included, your terms and conditions.</small>
                    <Textarea
                      rows={4}
                      maxLength={2000}
                      value={docs.quoteTerms}
                      placeholder="e.g. Prices include all labour and green waste removal. Work is booked once the quote is accepted. Weather may move your booking by a day."
                      onChange={(e) => set("quoteTerms", e.target.value)}
                    />
                  </label>
                </div>
              </section>

              <section>
                <SectionLabel>Invoices</SectionLabel>
                <div className={styles.card}>
                  <div className={styles.row}>
                    <div className={styles.rowText}>
                      <b>Payment due</b>
                      <small>Shown on the invoice and in the email, counted from when you send it.</small>
                    </div>
                  </div>
                  <div className={styles.chips}>
                    {INVOICE_DUE_OPTIONS.map((n) => (
                      <button key={n} type="button" className={docs.invoiceDueDays === n ? styles.chipOn : styles.chip} onClick={() => set("invoiceDueDays", n)}>
                        {dueLabel(n)}
                      </button>
                    ))}
                  </div>
                  <label className={styles.field}>
                    <b>Payment terms</b>
                    <small>At the bottom of every invoice. Your bank details are added for you from Payment settings.</small>
                    <Textarea
                      rows={4}
                      maxLength={2000}
                      value={docs.invoiceTerms}
                      placeholder="e.g. Thanks for your business! Please use the invoice number as your payment reference."
                      onChange={(e) => set("invoiceTerms", e.target.value)}
                    />
                  </label>
                </div>
              </section>

              <section>
                <SectionLabel>Sending</SectionLabel>
                <div className={styles.card}>
                  <label className={styles.field}>
                    <b>CC these addresses</b>
                    <small>Copied on every quote, invoice and receipt you email, for example your bookkeeper. Separate with commas. Up to 5.</small>
                    <Input value={ccText} placeholder="accounts@yourbusiness.com.au" onChange={(e) => setCcText(e.target.value)} />
                    {cc.bad.length > 0 && <em className={styles.warn}>Not an email address: {cc.bad.join(", ")}</em>}
                  </label>
                </div>
              </section>

              <div className={`${styles.saveBar} ${dirty ? styles.saveOn : ""}`}>
                <span>{dirty ? "You have unsaved changes" : "All changes saved"}</span>
                <div className={styles.saveBtns}>
                  {dirty && (
                    <Button
                      variant="ghost"
                      onClick={() => {
                        setDocs(saved!);
                        setCcText(saved!.cc.join(", "));
                        setHexText(saved!.color);
                      }}
                    >
                      Undo
                    </Button>
                  )}
                  <Button disabled={!dirty || save.isPending || cc.bad.length > 0} onClick={() => save.mutate({ docs: current })}>
                    {save.isPending ? "Saving…" : "Save"}
                  </Button>
                </div>
              </div>
            </div>

            <aside className={styles.preview}>
              <div className={styles.previewHead}>
                <div>
                  <b>Preview</b>
                  <small>A sample with these settings, as your customer sees it.</small>
                </div>
                <div className={styles.seg}>
                  {(["quote", "invoice"] as const).map((k) => (
                    <button key={k} type="button" className={previewKind === k ? styles.segOn : ""} onClick={() => setPreviewKind(k)}>
                      {k === "quote" ? "Quote" : "Invoice"}
                    </button>
                  ))}
                </div>
              </div>
              <DocView compact doc={sampleDoc(previewKind, current, business)} />
              {JSON.stringify(current) === JSON.stringify({ ...DEFAULT_DOC_BRAND }) && (
                <p className={styles.tip}>Add your logo and colour to make every quote and invoice look like yours.</p>
              )}
            </aside>
          </div>
        )}
      </div>
    </div>
  );
}
