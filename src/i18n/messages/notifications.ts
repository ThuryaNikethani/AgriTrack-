import { messages } from "../define";

/** Alert texts. Names and numbers come from the alert's saved data. */
export const notifications = messages({
  title: "Notifications",
  description: "Reorder reminders for fertilizer and supplies, upcoming harvests and overdue harvests.",
  refresh: "Refresh",
  markAll: "Mark all as read",
  markRead: "Mark read",
  allClear: "All clear - no alerts right now.",
  new: "New",
  takeAction: "Take action",
  types: {
    LOW_STOCK: "Low stock",
    OUT_OF_STOCK: "Out of stock",
    HARVEST_DUE: "Harvest reminder",
    HARVEST_OVERDUE: "Harvest overdue",
  },
  lowTitle: (name: string) => `${name} is running low`,
  outTitle: (name: string) => `${name} is out of stock`,
  lowFertilizer: (qty: string, unit: string, reorder: string) =>
    `Only ${qty} ${unit} left (reorder level ${reorder} ${unit}). Please reorder.`,
  lowItem: (qty: string, unit: string, reorder: string) => `Only ${qty} ${unit} left (reorder level ${reorder} ${unit}).`,
  outFertilizer: (name: string) => `No ${name} left. Please purchase more fertilizer.`,
  outItem: (name: string) => `No ${name} left in inventory.`,
  overdueTitle: (crop: string) => `${crop} harvest is overdue`,
  overdueMessage: (crop: string, bed: string | null, date: string, days: number) =>
    `${crop}${bed ? ` (${bed})` : ""} was scheduled for ${date} - ${days} day(s) late.`,
  dueTitle: (crop: string, days: number) =>
    days === 0 ? `${crop} harvest is due today` : `${crop} harvest due in ${days} day(s)`,
  dueMessage: (crop: string, bed: string | null, date: string) =>
    `${crop}${bed ? ` (${bed})` : ""} is scheduled for harvest on ${date}.`,
  summaryTitle: (n: number) => `AgriTrack: ${n} new alerts`,
  andMore: (n: number) => ` and ${n} more`,
})({
  title: "දැනුම්දීම්",
  description: "පොහොර සහ සැපයුම් ද්‍රව්‍ය නැවත ඇණවුම් කිරීම, ළඟ එන අස්වනු සහ ප්‍රමාද වූ අස්වනු පිළිබඳ සිහිකැඳවීම්.",
  refresh: "යාවත්කාලීන කරන්න",
  markAll: "සියල්ල කියවූ ලෙස සලකුණු කරන්න",
  markRead: "කියවූ ලෙස සලකුණු කරන්න",
  allClear: "සියල්ල හොඳින් - දැනට දැනුම්දීම් නැත.",
  new: "නව",
  takeAction: "ක්‍රියා කරන්න",
  types: {
    LOW_STOCK: "තොගය අඩුයි",
    OUT_OF_STOCK: "තොගය අවසන්",
    HARVEST_DUE: "අස්වනු සිහිකැඳවීම",
    HARVEST_OVERDUE: "අස්වැන්න ප්‍රමාදයි",
  },
  lowTitle: (name: string) => `${name} තොගය අඩු වෙමින් පවතී`,
  outTitle: (name: string) => `${name} තොගය අවසන්`,
  lowFertilizer: (qty: string, unit: string, reorder: string) =>
    `ඉතිරිව ඇත්තේ ${qty} ${unit} පමණි (නැවත ඇණවුම් මට්ටම ${reorder} ${unit}). කරුණාකර නැවත ඇණවුම් කරන්න.`,
  lowItem: (qty: string, unit: string, reorder: string) =>
    `ඉතිරිව ඇත්තේ ${qty} ${unit} පමණි (නැවත ඇණවුම් මට්ටම ${reorder} ${unit}).`,
  outFertilizer: (name: string) => `${name} ඉතිරිව නැත. කරුණාකර තවත් පොහොර මිලදී ගන්න.`,
  outItem: (name: string) => `${name} තොගයේ ඉතිරිව නැත.`,
  overdueTitle: (crop: string) => `${crop} අස්වැන්න ප්‍රමාදයි`,
  overdueMessage: (crop: string, bed: string | null, date: string, days: number) =>
    `${crop}${bed ? ` (${bed})` : ""} නෙළීමට නියමිතව තිබුණේ ${date} - දින ${days}ක් ප්‍රමාදයි.`,
  dueTitle: (crop: string, days: number) =>
    days === 0 ? `${crop} අස්වැන්න අද නෙළිය යුතුයි` : `${crop} අස්වැන්න දින ${days}කින් නෙළිය යුතුයි`,
  dueMessage: (crop: string, bed: string | null, date: string) =>
    `${crop}${bed ? ` (${bed})` : ""} නෙළීමට නියමිත දිනය ${date}.`,
  summaryTitle: (n: number) => `AgriTrack: නව දැනුම්දීම් ${n}ක්`,
  andMore: (n: number) => ` සහ තවත් ${n}ක්`,
});
