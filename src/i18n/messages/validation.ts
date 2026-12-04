/**
 * Sinhala for the validation and result messages written in English in the
 * server actions (zod schemas). parseForm and translateMessage use this map
 * when the app is in Sinhala; English stays as written.
 */
export const VALIDATION_SI: Record<string, string> = {
  "Please correct the highlighted fields.": "කරුණාකර රතු පාටින් පෙන්වන කොටස් නිවැරදි කරන්න.",
  "At least 8 characters": "අවම වශයෙන් අකුරු 8ක් අවශ්‍යයි",
  "Name is required": "නම අවශ්‍යයි",
  "Enter a valid email": "වලංගු ඊමේල් ලිපිනයක් ඇතුළත් කරන්න",
  "Select a crop": "බෝගයක් තෝරන්න",
  "Enter a new password": "නව මුරපදයක් ඇතුළත් කරන්න",
  "Confirm the new password": "නව මුරපදය නැවත ඇතුළත් කරන්න",
  "Passwords do not match": "මුරපද දෙක සමාන නැත",
  "Enter a number": "අංකයක් ඇතුළත් කරන්න",
  "Password is required": "මුරපදය අවශ්‍යයි",
  "Must be greater than 0": "0ට වඩා වැඩි විය යුතුයි",
  "Cannot be negative": "සෘණ අගයක් විය නොහැක",
  "Whole number": "පූර්ණ සංඛ්‍යාවක් ඇතුළත් කරන්න",
  "Vegetable name is required": "එළවළුවේ නම අවශ්‍යයි",
  "Unit is required": "ඒකකය අවශ්‍යයි",
  "Select an item": "අයිතමයක් තෝරන්න",
  "Enter your current password": "ඔබේ වත්මන් මුරපදය ඇතුළත් කරන්න",
  "Enter the code": "කේතය ඇතුළත් කරන්න",
  "Enter the full code": "සම්පූර්ණ කේතය ඇතුළත් කරන්න",
  "Username is required": "පරිශීලක නාමය අවශ්‍යයි",
  "Use 3-30 letters, numbers, dots, dashes or underscores (no spaces)": "ඉංග්‍රීසි අකුරු, ඉලක්කම්, තිත්, ඉරි හෝ යටි ඉරි 3-30ක් භාවිත කරන්න (හිස්තැන් නැතිව)",
  "Description is required": "විස්තරය අවශ්‍යයි",
  "Season end must be on or after the first harvest": "වගා වාරය අවසන් වන දිනය පළමු අස්වැන්නට පසු විය යුතුයි",
  "Harvest date must be after the planting date": "අස්වනු දිනය පැළ හිටවූ දිනයට පසු විය යුතුයි",
  "Enter when the season ends": "වගා වාරය අවසන් වන දිනය ඇතුළත් කරන්න",
  "Enter how often it is harvested": "අස්වැන්න නෙළන්නේ දින කීයකට වරක්ද යන්න ඇතුළත් කරන්න",
  "Enter both the harvest date and quantity, or leave both empty":
    "අස්වනු දිනය සහ ප්‍රමාණය යන දෙකම ඇතුළත් කරන්න, නැතහොත් දෙකම හිස්ව තබන්න",
  "Enter a valid date": "වලංගු දිනයක් ඇතුළත් කරන්න",
  "End date must be after the start date": "අවසන් දිනය ආරම්භක දිනයට පසු විය යුතුයි",
  "Choose a password different from the current one": "වත්මන් මුරපදයට වෙනස් මුරපදයක් තෝරන්න",
  "At least 1 day": "අවම වශයෙන් දින 1ක්",
  "Not enough stock": "ප්‍රමාණවත් තොගයක් නැත",
  "Check the code": "කේතය පරීක්ෂා කරන්න",
  "Select a vegetable": "එළවළුවක් තෝරන්න",
  "Select a fertilizer": "පොහොරක් තෝරන්න",
  "Select a category": "වර්ගයක් තෝරන්න",
  "Select a customer": "පාරිභෝගිකයෙක් තෝරන්න",
};

/** Sinhala for zod's own default messages. */
export function translateZodDefault(message: string): string | null {
  if (message === "Required") return "මෙය අවශ්‍යයි";
  if (message.startsWith("Expected number")) return "අංකයක් ඇතුළත් කරන්න";
  if (message.startsWith("Invalid enum value")) return "වලංගු අගයක් තෝරන්න";
  if (message === "Invalid date") return "වලංගු දිනයක් ඇතුළත් කරන්න";
  if (message === "Invalid email") return "වලංගු ඊමේල් ලිපිනයක් ඇතුළත් කරන්න";
  const max = message.match(/at most (\d+) character/);
  if (max) return `අකුරු ${max[1]}කට වඩා වැඩි විය නොහැක`;
  const min = message.match(/at least (\d+) character/);
  if (min) return `අවම වශයෙන් අකුරු ${min[1]}ක් අවශ්‍යයි`;
  if (message.startsWith("Number must be greater than 0")) return "0ට වඩා වැඩි විය යුතුයි";
  if (message.startsWith("Number must be greater than or equal to 0")) return "සෘණ අගයක් විය නොහැක";
  return null;
}
