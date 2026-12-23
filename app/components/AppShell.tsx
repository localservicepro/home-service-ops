import { ReactNode, Suspense, lazy, useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import {
  Home,
  ClipboardList,
  CalendarDays,
  CreditCard,
  Users,
  HardHat,
  ShieldCheck,
  UserRound,
  Zap,
  Settings as SettingsIcon,
  LogOut,
  FileText,
  MessageSquare,
  Smartphone,
  X,
  LifeBuoy,
  BookOpen,
  Star,
} from "lucide-react";
import { useAuth } from "../helpers/useAuth";
import { useMe } from "../helpers/useMe";
import { opsFormat } from "../helpers/opsFormat";
import { postCrmPull } from "../endpoints/crm/pull_POST.schema";
import { getGbpStatus } from "../endpoints/gbp/status_GET.schema";
import { postPaySync } from "../endpoints/payments/sync_POST.schema";
import { AuthLoadingState } from "./AuthLoadingState";
import { Button } from "./Button";
import type { BillingSummary } from "../helpers/plans";
import { saveReturnTo, peekReturnTo, clearReturnTo } from "../helpers/returnTo";
import { enablePush, isNativeApp } from "../helpers/nativeApp";
import { DeleteAccountButton } from "./DeleteAccountButton";
import { useEmailThreads, useInboxThreads } from "../helpers/useInbox";
import { isAndroidBrowser } from "../helpers/appDownload";
import { getSupportList } from "../endpoints/support/list_GET.schema";
import { SupportRequestSheet } from "./SupportRequestSheet";

// Only signed-out visitors see the marketing page; keep it out of the app's first download.
const LandingPage = lazy(() => import("./LandingPage").then((m) => ({ default: m.LandingPage })));
import styles from "./AppShell.module.css";

const INBOX_NAV = { to: "/inbox", label: "Inbox", icon: MessageSquare, match: (p: string) => p.startsWith("/inbox") };
const ADMIN_NAV = [
  { to: "/", label: "Home", icon: Home, match: (p: string) => p === "/" },
  INBOX_NAV,
  { to: "/quotes", label: "Quotes", icon: FileText, match: (p: string) => p.startsWith("/quotes") },
  { to: "/jobs", label: "Jobs", icon: ClipboardList, match: (p: string) => p.startsWith("/jobs") },
  // Schedule holds the calendar and the map with routes (Dispatch moved in there).
  { to: "/schedule", label: "Schedule", icon: CalendarDays, match: (p: string) => p.startsWith("/schedule") || p.startsWith("/dispatch") },
  { to: "/payments", label: "Payments", icon: CreditCard, match: (p: string) => p.startsWith("/payments") },
  { to: "/clients", label: "Clients", icon: Users, match: (p: string) => p.startsWith("/clients") },
  { to: "/reviews", label: "Reviews", icon: Star, match: (p: string) => p.startsWith("/reviews") },
  { to: "/crew", label: "Crew", icon: HardHat, match: (p: string) => p.startsWith("/crew") },
];
const CREW_NAV = [
  { to: "/field", label: "My Jobs", icon: ShieldCheck, match: (p: string) => p === "/field" || p.startsWith("/jobs") },
  { to: "/schedule", label: "Schedule", icon: CalendarDays, match: (p: string) => p.startsWith("/schedule") },
  { to: "/field/profile", label: "Profile", icon: UserRound, match: (p: string) => p.startsWith("/field/profile") },
];
const ADMIN_ONLY = ["/payments", "/clients", "/crew", "/settings", "/quotes", "/dispatch", "/reviews"];
const SETTINGS_NAV = { to: "/settings", label: "Settings", icon: SettingsIcon, match: (p: string) => p.startsWith("/settings") };
// Detail and form pages read best in a narrower centred column on wide screens.
// (The quote builder is the exception: it spreads into columns across the full width.)
const NARROW = /^\/(clients|crew)\/.+|^\/quotes\/(?!new\b|[^/]+\/edit\b).+|^\/settings\/(?!form|integrations).+|^\/field\/profile/;
// Job detail and the main settings page go two-column on big screens, so they get a medium-width column.
// (Job detail spreads into three columns across the full width, like the quote builder.)
const MEDIUM = /^\/settings\/?$|^\/settings\/(form|integrations)/;

// Trial ending, subscription problems and job-limit warnings, for owners and office admins.
function BillingBanner({ billing: b }: { billing: BillingSummary }) {
  const days = b.trialEndsAt ? Math.max(0, Math.ceil((new Date(b.trialEndsAt).getTime() - Date.now()) / 86_400_000)) : 0;
  let msg: string | null = null;
  let tone = styles.bannerInfo;
  if (b.status === "expired") {
    msg = "Your free trial has ended. The app is read-only until you choose a plan.";
    tone = styles.bannerBad;
  } else if (b.status === "past_due") {
    msg = "Your last subscription payment failed. Update your card to keep access.";
    tone = styles.bannerBad;
  } else if (b.jobsThisMonth >= b.jobLimit) {
    msg = `You've used all ${b.jobLimit} scheduled jobs for this month.`;
    tone = styles.bannerBad;
  } else if (b.jobsThisMonth >= b.jobLimit * 0.8) {
    msg = `${b.jobsThisMonth} of ${b.jobLimit} scheduled jobs used this month.`;
    tone = styles.bannerWarn;
  } else if (b.status === "trial" && days <= 5) {
    msg = `${days} day${days === 1 ? "" : "s"} left in your free trial.`;
  }
  if (!msg) return null;
  return (
    <Link to="/settings/billing" className={`${styles.banner} ${tone}`}>
      <span>{msg}</span>
      <b>{b.status === "trial" || b.status === "expired" ? "Choose a plan" : b.status === "past_due" ? "Fix billing" : "Upgrade"} →</b>
    </Link>
  );
}

const GET_APP_DISMISSED = "hso-get-app-dismissed";

// Android phone browsers (not the app itself): a one-line nudge to install the app.
function GetAppBanner() {
  const [show, setShow] = useState(() => {
    if (!isAndroidBrowser() || isNativeApp()) return false;
    try {
      return !localStorage.getItem(GET_APP_DISMISSED);
    } catch {
      return true;
    }
  });
  if (!show) return null;
  const dismiss = () => {
    try {
      localStorage.setItem(GET_APP_DISMISSED, "1");
    } catch {
      /* private mode */
    }
    setShow(false);
  };
  return (
    <div className={`${styles.banner} ${styles.bannerInfo}`}>
      <Link to="/download" className={styles.getApp}>
        <Smartphone size={15} />
        <span>Get the Home Service Ops app for your phone</span>
        <b>Install →</b>
      </Link>
      <button type="button" className={styles.bannerClose} onClick={dismiss} aria-label="Dismiss">
        <X size={15} />
      </button>
    </div>
  );
}

// Signed-in app frame. Signed-out visitors go to /login; the console (admin or crew)
// follows the user's role in their business.
export function AppShell({ children, className }: { children: ReactNode; className?: string }) {
  const { logout } = useAuth();
  const { data: me, error, isLoading, authState } = useMe();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const crew = me?.role === "crew";
  const qc = useQueryClient();
  // Unread client texts for the Inbox badge (office only; quiet until SMS Gateway is set up).
  const inbox = useInboxThreads({ enabled: !!me && me.role !== "crew" && me.onboarded });
  const emailInbox = useEmailThreads({ enabled: !!me && me.role !== "crew" && me.onboarded });
  // Reviews waiting for a reply (Google sign-in listings): a badge on Reviews.
  const gbp = useQuery({ queryKey: ["gbp", "status"], queryFn: () => getGbpStatus(), staleTime: 60_000, enabled: !!me && me.role !== "crew" && me.onboarded });
  // Support: replies from Local Service Pro waiting on this business (office only).
  const [supportOpen, setSupportOpen] = useState(false);
  const support = useQuery({
    queryKey: ["support", "list"],
    queryFn: () => getSupportList(),
    enabled: !!me && me.role !== "crew" && me.onboarded,
    refetchInterval: 3 * 60 * 1000,
    staleTime: 60 * 1000,
  });
  const supportWaiting = support.data?.tickets.filter((t) => t.status === "pending").length ?? 0;

  // Android app: register this phone for alerts once signed in (asks for permission the first time).
  const meId = me?.userId;
  useEffect(() => {
    if (meId && isNativeApp()) enablePush();
  }, [meId]);

  // Office view: check LeadConnector for new leads when the app opens and every few minutes
  // (the server throttles this and skips it when sync isn't set up).
  useEffect(() => {
    if (!me || crew) return;
    const check = () => {
      postCrmPull({})
        .then((r) => {
          if (r.imported) qc.invalidateQueries({ queryKey: ["ops"] });
        })
        .catch(() => undefined);
      // Pick up Square / direct debit payments even when webhooks aren't set up.
      postPaySync({})
        .then((r) => {
          if (r.updated) qc.invalidateQueries({ queryKey: ["ops"] });
        })
        .catch(() => undefined);
    };
    // Let the screen's own data load first; these are background checks.
    const first = setTimeout(check, 4000);
    const t = setInterval(check, 3 * 60 * 1000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [me?.businessId, crew, qc]);

  useEffect(() => {
    if (crew && (pathname === "/" || ADMIN_ONLY.some((p) => pathname.startsWith(p)))) {
      navigate("/field", { replace: true });
    }
    if (me && !crew && pathname.startsWith("/field")) navigate("/", { replace: true });
  }, [crew, me, pathname, navigate]);

  useEffect(() => {
    if (authState.type === "authenticated" && peekReturnTo() === pathname + window.location.search + window.location.hash) clearReturnTo();
  }, [authState.type, pathname]);

  if (authState.type === "loading") return <AuthLoadingState title="Signing you in" />;
  if (authState.type === "unauthenticated") {
    // Signed-out web visitors to the home page see the marketing page; the installed
    // mobile app (and every other page) goes straight to sign-in.
    if (pathname === "/" && !isNativeApp()) {
      return (
        <Suspense fallback={<AuthLoadingState title="Loading" />}>
          <LandingPage />
        </Suspense>
      );
    }
    saveReturnTo(pathname + window.location.search + window.location.hash);
    return <Navigate to="/login" replace />;
  }
  if (isLoading) return <AuthLoadingState title="Loading your business" />;
  if (error || !me) {
    return (
      <div className={styles.stage}>
        <div className={styles.orphan}>
          <h1>No business linked</h1>
          <p>{error instanceof Error ? error.message : "Your login isn't linked to a business."} Ask the business owner for a new invite link.</p>
          <Button variant="outline" onClick={async () => { await logout(); navigate("/login"); }}>Sign out</Button>
          <DeleteAccountButton />
        </div>
      </div>
    );
  }
  // Suspended by Local Service Pro: a notice instead of the business; support stays open.
  if (me.suspended && !me.supportView) {
    return (
      <div className={styles.stage}>
        <div className={styles.orphan}>
          <h1>Account suspended</h1>
          <p>
            Local Service Pro has suspended {me.businessName ? <b>{me.businessName}</b> : "this account"}
            {me.suspended.reason ? `: ${me.suspended.reason}` : "."} Your data is kept. Message us to sort it out.
          </p>
          {me.role !== "crew" ? (
            <Button onClick={() => setSupportOpen(true)}>
              <LifeBuoy size={16} /> Message support
            </Button>
          ) : (
            <p>Ask the business owner, or email support@localservicepro.com.au.</p>
          )}
          <Button variant="outline" onClick={async () => { await logout(); navigate("/login"); }}>Sign out</Button>
        </div>
        {me.role !== "crew" && <SupportRequestSheet open={supportOpen} onOpenChange={setSupportOpen} showListLink={false} />}
      </div>
    );
  }
  // A new owner finishes setup before using the app.
  if (me.role === "owner" && !me.onboarded) return <Navigate to="/onboarding" replace />;

  // Phones: Crew moves to Settings so the bottom bar keeps Inbox next to Home.
  const nav = crew ? CREW_NAV : ADMIN_NAV.filter((n) => n.to !== "/crew" && n.to !== "/reviews");
  const unread = (inbox.data?.unread ?? 0) + (emailInbox.data?.unread ?? 0);
  const toReply = gbp.data?.source === "google" ? gbp.data.unreplied : 0;
  const sideNav = crew ? CREW_NAV : [...ADMIN_NAV, SETTINGS_NAV];
  const width = NARROW.test(pathname) ? styles.narrow : MEDIUM.test(pathname) ? styles.medium : "";
  const roleLabel = me.role === "owner" ? "Owner" : me.role === "admin" ? "Office admin" : "Crew";
  return (
    <div className={`${styles.stage} ${className ?? ""}`}>
      {/* Tablet and desktop: navigation lives in a side rail instead of the bottom bar. */}
      <aside className={styles.sidebar} aria-label="Sidebar">
        <Link to={crew ? "/field" : "/"} className={styles.sideBrand}>
          <span className={styles.logo}>
            <Zap size={15} fill="currentColor" strokeWidth={0} />
          </span>
          <span className={styles.sideBrandText}>
            <span className={styles.brandName}>{me.businessName || "Local Service Pro"}</span>
            <span className={styles.brandTag}>HOME SERVICE OPS</span>
          </span>
        </Link>
        <nav className={styles.sideNav} aria-label="Main">
          {sideNav.map((n) => {
            const active = n.match(pathname);
            const Icon = n.icon;
            return (
              <Link
                key={n.to}
                to={n.to}
                title={n.label}
                className={`${styles.sideItem} ${active ? styles.sideActive : ""}`}
              >
                <Icon size={20} strokeWidth={1.9} />
                <span>{n.label}</span>
                {n.to === "/inbox" && unread > 0 && <i className={styles.sideBadge}>{unread > 99 ? "99+" : unread}</i>}
                {n.to === "/reviews" && toReply > 0 && <i className={styles.sideBadge}>{toReply > 99 ? "99+" : toReply}</i>}
              </Link>
            );
          })}
        </nav>
        {/* Guides sits just above Support (and at the bottom for crew, who don't have Support). */}
        <Link
          to="/guides"
          title="Guides: how to use the app"
          className={`${styles.sideItem} ${styles.sideGuides} ${pathname.startsWith("/guides") ? styles.sideActive : ""} ${crew ? styles.sideGuidesLast : ""}`}
        >
          <BookOpen size={19} strokeWidth={1.9} />
          <span>Guides</span>
        </Link>
        {!crew && (
          <button type="button" className={`${styles.sideItem} ${styles.sideSupport}`} onClick={() => setSupportOpen(true)} title="Message Local Service Pro support">
            <LifeBuoy size={19} strokeWidth={1.9} />
            <span>Support</span>
            {supportWaiting > 0 && <i className={styles.sideBadge} title="Replies waiting">{supportWaiting}</i>}
          </button>
        )}
        <div className={styles.sideFoot}>
          <Link to={crew ? "/field/profile" : "/settings"} className={styles.sideAccount} title="Your account">
            <span className={styles.sideAvatar}>{opsFormat.initials(me.displayName || me.email)}</span>
            <span className={styles.sideAccountText}>
              <b>{me.displayName || me.email}</b>
              <small>{roleLabel}</small>
            </span>
          </Link>
          <button
            className={styles.sideLogout}
            title="Sign out"
            aria-label="Sign out"
            onClick={async () => {
              await logout();
              navigate("/login");
            }}
          >
            <LogOut size={17} />
          </button>
        </div>
      </aside>
      <div className={styles.column}>
        <header className={styles.brandBar}>
          <Link to={crew ? "/field" : "/"} className={styles.brand}>
            <span className={styles.logo}>
              <Zap size={15} fill="currentColor" strokeWidth={0} />
            </span>
            <span className={styles.brandText}>
              <span className={styles.brandName}>{me.businessName || "Local Service Pro"}</span>
              <span className={styles.brandTag}>HOME SERVICE OPS</span>
            </span>
          </Link>
          <span className={styles.headActions}>
            <Link to="/guides" className={styles.supportBtn} aria-label="Guides">
              <BookOpen size={19} strokeWidth={1.9} />
            </Link>
            {!crew && (
              <button type="button" className={styles.supportBtn} onClick={() => setSupportOpen(true)} aria-label="Message support">
                <LifeBuoy size={19} strokeWidth={1.9} />
                {supportWaiting > 0 && <i className={styles.navBadge}>{supportWaiting}</i>}
              </button>
            )}
            <Link to={crew ? "/field/profile" : "/settings"} className={styles.account} aria-label="Your account">
              {opsFormat.initials(me.displayName || me.email)}
            </Link>
          </span>
        </header>
        <GetAppBanner />
        {!crew && <BillingBanner billing={me.billing} />}
        <main className={styles.main}>
          <div className={`${styles.content} ${width}`}>{children}</div>
        </main>
        {!crew && <SupportRequestSheet open={supportOpen} onOpenChange={setSupportOpen} />}
        <nav className={styles.nav} aria-label="Main">
          {nav.map((n) => {
            const active = n.match(pathname);
            const Icon = n.icon;
            return (
              <Link key={n.to} to={n.to} className={`${styles.navItem} ${active ? styles.navActive : ""}`}>
                <span className={styles.navIcon}>
                  <Icon size={21} strokeWidth={1.9} />
                  {n.to === "/inbox" && unread > 0 && <i className={styles.navBadge}>{unread > 9 ? "9+" : unread}</i>}
                </span>
                <span>{n.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
