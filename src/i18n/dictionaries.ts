import type { Locale } from "./config";
import { formatters } from "./format";
import { common } from "./messages/common";
import { nav } from "./messages/nav";
import { customers } from "./messages/customers";
import { singlish } from "./messages/singlish";
import { reports } from "./messages/reports";
import { notifications } from "./messages/notifications";
import { account, auth, users } from "./messages/account";
import { expenses, filter, finance, sales } from "./messages/business";
import { dashboard } from "./messages/dashboard";
import { crops } from "./messages/crops";
import { batches } from "./messages/batches";
import { harvests } from "./messages/harvests";
import { fertilizers } from "./messages/fertilizers";
import { inventory } from "./messages/inventory";
import { guide } from "./messages/guide";
import { activity } from "./messages/activity";
import { backups } from "./messages/backups";
import { requests } from "./messages/requests";
import { pin } from "./messages/pin";

/** Every text group, in both languages. Add new groups here. */
const groups = { common, nav, dashboard, crops, batches, harvests, fertilizers, inventory, filter, sales, expenses, finance, auth, account, users, notifications, reports, singlish, customers, guide, activity, backups, requests, pin };

type Groups = typeof groups;
type Texts = { [K in keyof Groups]: Groups[K]["en"] };

function build(locale: Locale) {
  const texts = Object.fromEntries(Object.entries(groups).map(([k, v]) => [k, v[locale]])) as Texts;
  return { locale, fmt: formatters(locale), ...texts };
}

export const dictionaries = { en: build("en"), si: build("si") };
export type Dictionary = (typeof dictionaries)["en"];
