import type { Locale } from "./config";
import { formatters } from "./format";
import { common } from "./messages/common";
import { nav } from "./messages/nav";

/** Every text group, in both languages. Add new groups here. */
const groups = { common, nav };

type Groups = typeof groups;
type Texts = { [K in keyof Groups]: Groups[K]["en"] };

function build(locale: Locale) {
  const texts = Object.fromEntries(Object.entries(groups).map(([k, v]) => [k, v[locale]])) as Texts;
  return { locale, fmt: formatters(locale), ...texts };
}

export const dictionaries = { en: build("en"), si: build("si") };
export type Dictionary = (typeof dictionaries)["en"];
