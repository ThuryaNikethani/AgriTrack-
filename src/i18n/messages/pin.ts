import { messages } from "../define";

/** The change PIN asked for before changing or deleting someone else's record. */
export const pin = messages({
  title: "Enter the change PIN",
  enteredBy: (name: string) => `This record was entered by ${name}. Only ${name} can change or delete it without the PIN.`,
  enteredByUnknown: "This record was entered before the activity log began, so the PIN is needed to change or delete it.",
  ask: "Give the 4-digit change PIN, or ask the person who entered it to do this.",
  label: "Change PIN",
  unlock: "Continue",
  cancel: "Cancel",
  checking: "Checking...",
  wrong: (left: number) => `Wrong PIN. ${left} ${left === 1 ? "try" : "tries"} left.`,
  locked: (minutes: number) => `Too many wrong PINs. Try again in ${minutes} minutes.`,
  notSet: "The change PIN has not been set up yet. Ask the person who entered this record to change it.",
  denied: "Only the person who entered this record, or someone with the change PIN, can change it.",
})({
  title: "වෙනස් කිරීමේ PIN අංකය ඇතුළත් කරන්න",
  enteredBy: (name: string) => `මෙම වාර්තාව ඇතුළත් කළේ ${name}. PIN අංකය නොමැතිව එය වෙනස් කිරීමට හෝ මැකීමට හැක්කේ ${name}ට පමණි.`,
  enteredByUnknown: "මෙම වාර්තාව ක්‍රියාකාරකම් ලොගය ආරම්භ වීමට පෙර ඇතුළත් කළ නිසා, එය වෙනස් කිරීමට හෝ මැකීමට PIN අංකය අවශ්‍යයි.",
  ask: "ඉලක්කම් 4ක වෙනස් කිරීමේ PIN අංකය දෙන්න, නැත්නම් මෙය ඇතුළත් කළ කෙනාට මෙය කරන්න කියන්න.",
  label: "වෙනස් කිරීමේ PIN අංකය",
  unlock: "ඉදිරියට",
  cancel: "අවලංගු කරන්න",
  checking: "පරීක්ෂා කරමින්...",
  wrong: (left: number) => `PIN අංකය වැරදියි. තව උත්සාහ ${left}ක් ඉතිරියි.`,
  locked: (minutes: number) => `වැරදි PIN අංක වැඩියි. මිනිත්තු ${minutes}කින් නැවත උත්සාහ කරන්න.`,
  notSet: "වෙනස් කිරීමේ PIN අංකය තවම සකසා නැත. මෙම වාර්තාව ඇතුළත් කළ කෙනාට එය වෙනස් කරන්න කියන්න.",
  denied: "මෙම වාර්තාව වෙනස් කළ හැක්කේ එය ඇතුළත් කළ කෙනාට හෝ වෙනස් කිරීමේ PIN අංකය ඇති කෙනෙකුට පමණි.",
});
