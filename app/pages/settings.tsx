import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Helmet } from "react-helmet";
import {
  ChevronRight,
  Leaf,
  CreditCard,
  Receipt,
  LogOut,
  Plug,
  Globe,
  HardHat,
  Smartphone,
  LifeBuoy,
  BookOpen,
  ShieldCheck,
  Pencil,
  Phone,
  Mail,
  MapPin,
  BadgeCheck,
  Link as LinkIcon,
  Palette,
  type LucideIcon,
} from "lucide-react";
import { useMe } from "../helpers/useMe";
import { isNativeApp } from "../helpers/nativeApp";
import type { Settings } from "../endpoints/ops/snapshot_GET.schema";
import { useOpsData } from "../helpers/useOpsData";
import { useOpsMutation } from "../helpers/useOpsMutation";
import { postSettingsSave } from "../endpoints/settings/save_POST.schema";
import { PageHeader } from "../components/PageHeader";
import { SectionLabel } from "../components/SectionLabel";
import { Initials } from "../components/Initials";
import { Input } from "../components/Input";
import { Button } from "../components/Button";
import { Skeleton } from "../components/Skeleton";
import { BottomSheet } from "../components/BottomSheet";
import { TeamCard } from "../components/TeamCard";
import { DeleteAccountButton } from "../components/DeleteAccountButton";
import { NotificationsCard } from "../components/NotificationsCard";
import { MessagePrefsCard } from "../components/MessagePrefsCard";
import { JobRemindersCard } from "../components/JobRemindersCard";
import { useAuth } from "../helpers/useAuth";
import styles from "./settings.module.css";

type Owner = Settings["owner"];
type Business = Settings["business"];

function SignOutButton() {
  const { logout } = useAuth();
  const navigate = useNavigate();
  return (
    <Button
      variant="outline"
      className={styles.signOut}
      onClick={async () => {
        await logout();
        navigate("/login");
      }}
    >
      <LogOut size={15} /> Sign out
    </Button>
  );
}

// wide = full width in the edit sheet.
const OWNER_FIELDS: { k: keyof Owner; label: string; ph?: string; type?: string; wide?: boolean }[] = [
  { k: "first", label: "First name" },
  { k: "last", label: "Last name" },
  { k: "role", label: "Role", ph: "Owner" },
  { k: "phone", label: "Mobile", type: "tel" },
  { k: "email", label: "Email", type: "email", wide: true },
];
const BIZ_FIELDS: { k: keyof Business; label: string; ph?: string; type?: string; wide?: boolean }[] = [
  { k: "name", label: "Business name", wide: true },
  { k: "abn", label: "ABN", ph: "12 345 678 901" },
  { k: "phone", label: "Phone", type: "tel" },
  { k: "email", label: "Email", type: "email", wide: true },
  { k: "address", label: "Address", wide: true },
  { k: "website", label: "Website" },
  { k: "area", label: "Service area", ph: "Suburbs you cover" },
];

type Tile = { to: string; icon: LucideIcon; title: string; sub: string; show?: boolean };

export default function SettingsPage() {
  const { data: me } = useMe();
  const { data } = useOpsData();
  const [editing, setEditing] = useState(false);
  const [owner, setOwner] = useState<Owner | null>(null);
  const [biz, setBiz] = useState<Business | null>(null);

  // The edit sheet starts from what's saved each time it opens.
  useEffect(() => {
    if (data && editing) {
      setOwner(data.settings.owner);
      setBiz(data.settings.business);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing]);

  const save = useOpsMutation(postSettingsSave, "Details saved");
  const savedOwner = data?.settings.owner;
  const savedBiz = data?.settings.business;
  const ownerDirty = !!(owner && savedOwner && JSON.stringify(owner) !== JSON.stringify(savedOwner));
  const bizDirty = !!(biz && savedBiz && JSON.stringify(biz) !== JSON.stringify(savedBiz));

  const tiles: Tile[] = [
    { to: "/settings/services", icon: Leaf, title: "Services & add-ons", sub: `${data?.services.length ?? 0} services · ${data?.addons.length ?? 0} add-ons` },
    { to: "/crew", icon: HardHat, title: "Crew", sub: "Your team, rates and who's available" },
    { to: "/settings/integrations", icon: Plug, title: "Integrations", sub: "Calendar, LeadConnector, payments, Xero, QuickBooks, reviews" },
    { to: "/settings/documents", icon: Palette, title: "Branding & documents", sub: "Logo, colour, terms and what customers see" },
    { to: "/settings/payments", icon: CreditCard, title: "Payment settings", sub: "Methods, card provider, bank details" },
    { to: "/settings/form", icon: Globe, title: "Website form", sub: "Quote request form for your website" },
    { to: "/settings/billing", icon: Receipt, title: "Plan & billing", sub: "Subscription, limits and invoices" },
    { to: "/download", icon: Smartphone, title: "Get the Android app", sub: "For your phone, or send the link to your crew", show: !isNativeApp() },
    { to: "/guides", icon: BookOpen, title: "Guides", sub: "How every feature works, with screenshots" },
    { to: "/support", icon: LifeBuoy, title: "Help & support", sub: "Ask a question or report a problem" },
    { to: "/admin", icon: ShieldCheck, title: "Staff admin", sub: "Every business's requests · Sales Brain", show: !!me?.platformAdmin },
  ];

  const facts: { icon: LucideIcon; value: string; label: string }[] = savedBiz
    ? [
        { icon: Phone, value: savedBiz.phone, label: "Phone" },
        { icon: Mail, value: savedBiz.email, label: "Email" },
        { icon: MapPin, value: savedBiz.address, label: "Address" },
        { icon: BadgeCheck, value: savedBiz.abn ? `ABN ${savedBiz.abn}` : "", label: "ABN" },
        { icon: LinkIcon, value: savedBiz.website.replace(/^https?:\/\//, ""), label: "Website" },
      ].filter((f) => f.value)
    : [];

  return (
    <div>
      <Helmet>
        <title>Settings · Local Service Pro</title>
      </Helmet>
      <PageHeader back="/" title="Settings" subtitle={savedBiz?.name || " "} />
      <div className={styles.pad}>
        {!savedOwner || !savedBiz ? (
          <Skeleton className={styles.skel} />
        ) : (
          <>
            {/* Who and what: one compact card; details are edited in a sheet. */}
            <section className={styles.hero}>
              <div className={styles.heroTop}>
                <Initials name={`${savedOwner.first} ${savedOwner.last}`} size={46} />
                <div className={styles.heroText}>
                  <div className={styles.heroName}>{savedBiz.name || "Your business"}</div>
                  <div className={styles.heroSub}>
                    {`${savedOwner.first} ${savedOwner.last}`.trim() || "Your name"} · {savedOwner.role || "Owner"}
                    {savedBiz.area ? ` · ${savedBiz.area}` : ""}
                  </div>
                </div>
                <Button size="sm" variant="outline" className={styles.editBtn} onClick={() => setEditing(true)}>
                  <Pencil size={14} /> Edit<span className={styles.wideOnly}>&nbsp;details</span>
                </Button>
              </div>
              {facts.length > 0 ? (
                <ul className={styles.facts}>
                  {facts.map(({ icon: Icon, value, label }) => (
                    <li key={label} title={`${label}: ${value}`}>
                      <Icon size={13} /> <span>{value}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <button type="button" className={styles.factsEmpty} onClick={() => setEditing(true)}>
                  Add your phone, email, address and ABN. They appear on quotes and invoices.
                </button>
              )}
            </section>

            {/* The main job of this page: get to each part of the setup. */}
            <section>
              <SectionLabel>Manage</SectionLabel>
              <div className={styles.tiles}>
                {tiles
                  .filter((t) => t.show !== false)
                  .map(({ to, icon: Icon, title, sub }) => (
                    <Link key={to} to={to} className={styles.tile}>
                      <span className={styles.tileIcon}>
                        <Icon size={18} />
                      </span>
                      <span className={styles.tileText}>
                        <b>{title}</b>
                        <small>{sub}</small>
                      </span>
                      <ChevronRight size={16} className={styles.chev} />
                    </Link>
                  ))}
              </div>
            </section>

            <div className={styles.prefs}>
              <div className={styles.prefCol}>
                <SectionLabel>How clients hear from you</SectionLabel>
                <MessagePrefsCard />
              </div>
              <div className={styles.prefCol}>
                <SectionLabel>Job reminders</SectionLabel>
                <JobRemindersCard />
              </div>
              <div className={styles.prefCol}>
                <SectionLabel>Notifications</SectionLabel>
                <NotificationsCard />
              </div>
              <div className={styles.prefCol}>
                <SectionLabel>Team & logins</SectionLabel>
                <TeamCard />
              </div>
            </div>

            <div className={styles.account}>
              <SignOutButton />
              <DeleteAccountButton />
            </div>
          </>
        )}
      </div>

      <BottomSheet
        open={editing}
        onOpenChange={setEditing}
        title="Your details"
        description="Your business details appear on quotes, invoices and emails to clients."
        footer={
          <div className={styles.sheetFoot}>
            <Button variant="outline" size="lg" onClick={() => setEditing(false)}>
              Cancel
            </Button>
            <Button
              size="lg"
              disabled={(!ownerDirty && !bizDirty) || save.isPending}
              onClick={() =>
                save.mutate(
                  { ...(ownerDirty && owner ? { owner } : {}), ...(bizDirty && biz ? { business: biz } : {}) },
                  { onSuccess: () => setEditing(false) },
                )
              }
            >
              {save.isPending ? "Saving…" : "Save"}
            </Button>
          </div>
        }
      >
        {owner && biz && (
          <div className={styles.form}>
            <h3>Business</h3>
            <div className={styles.grid}>
              {BIZ_FIELDS.map((f) => (
                <label key={f.k} className={`${styles.field} ${f.wide ? styles.wide : ""}`}>
                  <span>{f.label}</span>
                  <Input type={f.type ?? "text"} value={biz[f.k]} placeholder={f.ph} onChange={(e) => setBiz({ ...biz, [f.k]: e.target.value })} />
                </label>
              ))}
            </div>
            <h3>You</h3>
            <div className={styles.grid}>
              {OWNER_FIELDS.map((f) => (
                <label key={f.k} className={`${styles.field} ${f.wide ? styles.wide : ""}`}>
                  <span>{f.label}</span>
                  <Input type={f.type ?? "text"} value={owner[f.k]} placeholder={f.ph} onChange={(e) => setOwner({ ...owner, [f.k]: e.target.value })} />
                </label>
              ))}
            </div>
          </div>
        )}
      </BottomSheet>
    </div>
  );
}
