import { cache } from "react";
import { cookies } from "next/headers";
import { DEFAULT_LOCALE, LOCALE_COOKIE, isLocale, type Locale } from "./config";
import { dictionaries, type Dictionary } from "./dictionaries";
import { VALIDATION_SI, translateZodDefault } from "./messages/validation";

/** Language chosen on this device (cookie), English by default. */
export const getLocale = cache(async (): Promise<Locale> => {
  const value = (await cookies()).get(LOCALE_COOKIE)?.value;
  return isLocale(value) ? value : DEFAULT_LOCALE;
});

/** Texts and formatters for the current request's language (server components and actions). */
export async function getT(): Promise<Dictionary> {
  return dictionaries[await getLocale()];
}

export function getDictionary(locale: Locale): Dictionary {
  return dictionaries[locale];
}

/** Translates an English validation / result message for Sinhala users. */
export function translateMessage(message: string, locale: Locale): string {
  if (locale === "en") return message;
  return VALIDATION_SI[message] ?? translateZodDefault(message) ?? message;
}
