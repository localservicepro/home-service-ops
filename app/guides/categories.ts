import {
  Rocket,
  FileText,
  ClipboardList,
  CalendarDays,
  HardHat,
  CreditCard,
  Users,
  MessageSquare,
  Star,
  Settings,
  LifeBuoy,
  type LucideIcon,
} from "lucide-react";
import type { CategoryKey } from "./types";

export const CATEGORIES: { key: CategoryKey; title: string; blurb: string; icon: LucideIcon }[] = [
  { key: "start", title: "Getting started", blurb: "Set up your business and find your way around", icon: Rocket },
  { key: "quotes", title: "Requests & quotes", blurb: "From a new enquiry to an accepted price", icon: FileText },
  { key: "jobs", title: "Jobs", blurb: "Every stage of a job, photos, extras and the timer", icon: ClipboardList },
  { key: "schedule", title: "Schedule, map & routes", blurb: "Bookings, the map, directions and route optimisation", icon: CalendarDays },
  { key: "crew", title: "Crew & the field app", blurb: "Your team, their logins and their day on the phone", icon: HardHat },
  { key: "payments", title: "Payments & invoices", blurb: "Invoices, card, bank, cash, direct debit and proof", icon: CreditCard },
  { key: "clients", title: "Clients", blurb: "Your customer list, properties, maps and history", icon: Users },
  { key: "messages", title: "Messages & reminders", blurb: "Inbox, texts, emails, reminders and notifications", icon: MessageSquare },
  { key: "reviews", title: "Google reviews", blurb: "Business Profile, review requests and replies", icon: Star },
  { key: "settings", title: "Settings & integrations", blurb: "Services, payments, calendars, accounting and your plan", icon: Settings },
  { key: "help", title: "Troubleshooting & help", blurb: "Fixes for common problems and how to reach us", icon: LifeBuoy },
];
