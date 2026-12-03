import type { Locale } from "./config";

/** Dates are shown in Sri Lanka time, whatever the server's time zone is. */
export const TIME_ZONE = "Asia/Colombo";

const SI_MONTHS = [
  "ජනවාරි",
  "පෙබරවාරි",
  "මාර්තු",
  "අප්‍රේල්",
  "මැයි",
  "ජූනි",
  "ජූලි",
  "අගෝස්තු",
  "සැප්තැම්බර්",
  "ඔක්තෝබර්",
  "නොවැම්බර්",
  "දෙසැම්බර්",
];
const SI_DAYS = ["ඉරිදා", "සඳුදා", "අඟහරුවාදා", "බදාදා", "බ්‍රහස්පතින්දා", "සිකුරාදා", "සෙනසුරාදා"];
const EN_MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const EN_MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

type DateInput = Date | string | number | null | undefined;

/** Year, month (0-11), day, weekday and time of a date in Sri Lanka time. */
export function colomboParts(value: Date | string | number) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: TIME_ZONE,
      year: "numeric",
      month: "numeric",
      day: "numeric",
      weekday: "short",
      hour: "numeric",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(new Date(value))
      .map((p) => [p.type, p.value]),
  );
  const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  return {
    year: Number(parts.year),
    month: Number(parts.month) - 1,
    day: Number(parts.day),
    weekday: weekdays.indexOf(parts.weekday),
    hour: Number(parts.hour),
    minute: Number(parts.minute),
  };
}

const pad = (n: number) => String(n).padStart(2, "0");

function time(hour: number, minute: number, locale: Locale) {
  const h12 = hour % 12 || 12;
  if (locale === "si") return `${hour < 12 ? "පෙ.ව." : "ප.ව."} ${h12}:${pad(minute)}`;
  return `${h12}:${pad(minute)} ${hour < 12 ? "AM" : "PM"}`;
}

const numberFormat = (digits: number) => new Intl.NumberFormat("en-LK", { maximumFractionDigits: digits });
const currencyFormat = new Intl.NumberFormat("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function toNum(value: unknown): number {
  if (value === null || value === undefined || value === "") return 0;
  return typeof value === "number" ? value : Number(String(value));
}

/** Date, number and money formats for one language. */
export function formatters(locale: Locale) {
  const si = locale === "si";
  const date = (value: DateInput) => {
    if (value === null || value === undefined || value === "") return "-";
    const p = colomboParts(value);
    return si ? `${p.year} ${SI_MONTHS[p.month]} ${pad(p.day)}` : `${pad(p.day)} ${EN_MONTHS_SHORT[p.month]} ${p.year}`;
  };
  return {
    /** 03 Dec 2026 / 2026 දෙසැම්බර් 03 */
    date,
    /** Wednesday, 3 December 2026 / 2026 දෙසැම්බර් 03, බදාදා */
    dateLong: (value: DateInput) => {
      if (!value) return "-";
      const p = colomboParts(value);
      const en = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
      return si
        ? `${p.year} ${SI_MONTHS[p.month]} ${pad(p.day)}, ${SI_DAYS[p.weekday]}`
        : `${en[p.weekday]}, ${p.day} ${EN_MONTHS[p.month]} ${p.year}`;
    },
    /** 03 Dec 2026 · 2:36 PM */
    dateTime: (value: DateInput) => {
      if (!value) return "-";
      const p = colomboParts(value);
      return `${date(value)} · ${time(p.hour, p.minute, locale)}`;
    },
    /** December 2026 / 2026 දෙසැම්බර් */
    monthYear: (value: DateInput) => {
      if (!value) return "-";
      const p = colomboParts(value);
      return si ? `${p.year} ${SI_MONTHS[p.month]}` : `${EN_MONTHS[p.month]} ${p.year}`;
    },
    /** Dec / දෙසැම්බර් (chart axes) */
    monthShort: (monthIndex: number) => (si ? SI_MONTHS[monthIndex] : EN_MONTHS_SHORT[monthIndex]),
    monthName: (monthIndex: number) => (si ? SI_MONTHS[monthIndex] : EN_MONTHS[monthIndex]),
    number: (value: unknown, digits = 2) => numberFormat(digits).format(toNum(value)),
    kg: (value: unknown) => `${numberFormat(2).format(toNum(value))} kg`,
    /** LKR 1,234.00 (same in both languages) */
    currency: (value: unknown) => {
      const n = toNum(value);
      return `${n < 0 ? "-" : ""}LKR ${currencyFormat.format(Math.abs(n))}`;
    },
    percent: (value: number, digits = 0) => `${value.toFixed(digits)}%`,
  };
}

export type Formatters = ReturnType<typeof formatters>;
