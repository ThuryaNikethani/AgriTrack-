import {
  Bell,
  Boxes,
  Contact,
  FileBarChart,
  FlaskConical,
  HandCoins,
  Languages,
  Layers,
  LayoutDashboard,
  LineChart,
  PartyPopper,
  ShoppingBasket,
  Sparkles,
  Sprout,
  UserRound,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { Dictionary } from "@/i18n/dictionaries";

export type GuideStepKey = keyof Dictionary["guide"]["steps"];

export type GuideStep = {
  key: GuideStepKey;
  icon: LucideIcon;
  /** Page the step is about. */
  href?: string;
  adminOnly?: boolean;
};

/** The guide's steps, in order. Texts are in i18n/messages/guide.ts. */
export const GUIDE_STEPS: GuideStep[] = [
  { key: "welcome", icon: Sparkles },
  { key: "language", icon: Languages },
  { key: "dashboard", icon: LayoutDashboard, href: "/dashboard" },
  { key: "batches", icon: Layers, href: "/batches" },
  { key: "crops", icon: Sprout, href: "/crops" },
  { key: "harvests", icon: ShoppingBasket, href: "/harvests" },
  { key: "fertilizers", icon: FlaskConical, href: "/fertilizers" },
  { key: "inventory", icon: Boxes, href: "/inventory" },
  { key: "sales", icon: HandCoins, href: "/sales" },
  { key: "customers", icon: Contact, href: "/customers" },
  { key: "money", icon: LineChart, href: "/finance" },
  { key: "reports", icon: FileBarChart, href: "/reports" },
  { key: "notifications", icon: Bell, href: "/notifications" },
  { key: "account", icon: UserRound, href: "/account" },
  { key: "users", icon: Users, href: "/users", adminOnly: true },
  { key: "done", icon: PartyPopper },
];

export function guideSteps(isAdmin: boolean) {
  return GUIDE_STEPS.filter((s) => isAdmin || !s.adminOnly);
}
