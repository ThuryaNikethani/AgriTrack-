import { messages } from "../define";

type Step = { title: string; points: string[] };

/** User guide: the first-time tour and the Guide page. */
export const guide = messages({
  title: "User guide",
  description: "How to use AgriTrack, step by step. Read it whenever you need.",
  startTour: "Start the step-by-step tour",
  openPage: "Open this page",
  adminOnly: "Admins only",
  skip: "Skip",
  back: "Back",
  next: "Next",
  finish: "Finish",
  close: "Close the guide",
  stepOf: (i: number, n: number) => `Step ${i} of ${n}`,
  accountTitle: "User guide",
  accountText: "Forgot how something works? Read the step-by-step guide again.",
  steps: {
    welcome: {
      title: "Welcome to AgriTrack",
      points: [
        "AgriTrack keeps the records of the Kurunduwatta polytunnel in one place: crops, harvests, fertilizer, stock, sales and money.",
        "This short guide shows what each part does. Press Next to continue, or Skip to close it.",
        "You can read this guide again at any time from \"Guide\" in the menu.",
      ],
    },
    language: {
      title: "Language and typing",
      points: [
        "Switch between English and Sinhala with the EN / සිං buttons at the top. The whole system, including reports, changes language.",
        "You can type in Sinhala, English or Singlish (Sinhala words written in English letters). If you type Singlish, the system asks whether to save it in Sinhala letters or in English letters.",
        "After you type two or three letters, matching words are suggested. Pick one to fill it in.",
      ],
    },
    dashboard: {
      title: "Dashboard",
      points: [
        "The first page gives a quick summary: crops growing now, harvests coming up, stock that is running low, and money in and out.",
        "Use the menu on the left to move between pages. On a phone, open it with the ☰ button.",
      ],
    },
    batches: {
      title: "Batches",
      points: [
        "A batch groups crops that were planted together, for example one season of the polytunnel.",
        "Batches are optional. Create one, then choose it when you add crops.",
      ],
    },
    crops: {
      title: "Crops",
      points: [
        "Add each crop with its vegetable, bed, planting date, expected harvest date, number of plants and expected yield.",
        "Choose a single harvest, or repeated harvests every few days (for example tomato or chilli). The next harvest is planned automatically until the season ends.",
        "When a crop is finished, start a new season for it. Its earlier records are kept.",
      ],
    },
    harvests: {
      title: "Harvests",
      points: [
        "Harvests that are due soon or late are marked, so nothing is missed.",
        "After picking, open the harvest and press Record harvest. Enter the date, the kg picked and any notes, and add up to 6 photos.",
        "The kg you record becomes stock that can be sold.",
      ],
    },
    fertilizers: {
      title: "Fertilizer",
      points: [
        "Record the fertilizer you buy and the fertilizer used on each crop. The stock left is worked out automatically.",
        "Set a reorder level. When the stock falls to it, you get an alert.",
      ],
    },
    inventory: {
      title: "Inventory",
      points: [
        "Keep track of seeds, tools and other supplies, and how many are left.",
        "As with fertilizer, items that run low or run out show an alert.",
      ],
    },
    sales: {
      title: "Sales",
      points: [
        "Record each sale: the customer, the crop and harvest it came from, the kg, the price per kg and how much was paid now.",
        "The kg left from that harvest updates automatically. For example, if you sell 4 kg of a 6 kg harvest, 2 kg is shown as left.",
        "If a sale was entered wrongly, fix it with Edit sale on that sale's page.",
      ],
    },
    customers: {
      title: "Customers and payments",
      points: [
        "Each customer has a page showing what they bought, what they paid and what they still owe.",
        "Record a payment on the sale's page or on the customer's page. A payment on the customer's page is put against their oldest unpaid sales first.",
        "If a sale is still not paid 14 days later, you get an alert.",
      ],
    },
    money: {
      title: "Expenses and finance",
      points: [
        "Record every expense under a category such as seeds, labour or maintenance.",
        "The Finance page shows income, expenses, money received and profit for any period.",
      ],
    },
    reports: {
      title: "Reports",
      points: [
        "Choose a report and a date range to see crops, harvests, stock, sales, customers, payments or money.",
        "Print a report, or download it as a PDF in Sinhala or English.",
      ],
    },
    notifications: {
      title: "Notifications",
      points: [
        "The bell at the top shows alerts: stock that is low or finished, harvests that are due or late, and unpaid sales.",
        "Turn on phone notifications on the Notifications page to get alerts even when the app is closed.",
      ],
    },
    account: {
      title: "Your account",
      points: [
        "To change your password, press your name at the top right and choose My account.",
        "Create recovery codes there and keep them safe. If you forget your password, press \"Forgot password?\" on the sign-in page and use one of these codes, or ask an admin for a code.",
        "If you no longer need your account, ask an admin to disable or delete it from My account, with the reason.",
        "A record can be changed or deleted only by the person who entered it. Anyone else is asked for the 4-digit change PIN.",
      ],
    },
    users: {
      title: "Users",
      points: [
        "Create accounts for staff and choose who is an admin.",
        "Each account has a username. Everyone signs in with their username and password; an email address is optional.",
        "If someone forgets their password, create a code for them here.",
        "Requests from staff to disable or delete their account appear at the top of this page. Approve or decline them.",
      ],
    },
    done: {
      title: "You're ready",
      points: [
        "That's everything. Start by adding your crops, then record harvests and sales as they happen.",
        "You can read this guide again at any time from \"Guide\" in the menu.",
      ],
    },
  } satisfies Record<string, Step>,
})({
  title: "පරිශීලක මාර්ගෝපදේශය",
  description: "AgriTrack භාවිත කරන ආකාරය පියවරෙන් පියවර. අවශ්‍ය ඕනෑම වේලාවක කියවන්න.",
  startTour: "පියවරෙන් පියවර මඟපෙන්වීම අරඹන්න",
  openPage: "මෙම පිටුව විවෘත කරන්න",
  adminOnly: "පරිපාලකයින්ට පමණි",
  skip: "මඟ හරින්න",
  back: "ආපසු",
  next: "ඊළඟ",
  finish: "අවසන්",
  close: "මාර්ගෝපදේශය වසන්න",
  stepOf: (i: number, n: number) => `පියවර ${i} / ${n}`,
  accountTitle: "පරිශීලක මාර්ගෝපදේශය",
  accountText: "යමක් කරන ආකාරය අමතක වුණාද? පියවරෙන් පියවර මාර්ගෝපදේශය නැවත කියවන්න.",
  steps: {
    welcome: {
      title: "AgriTrack වෙත සාදරයෙන් පිළිගනිමු",
      points: [
        "කුරුඳුවත්ත පොලිටනලයේ බෝග, අස්වනු, පොහොර, තොග, විකුණුම් සහ මුදල් පිළිබඳ වාර්තා AgriTrack තුළ එකම තැනක තබා ගත හැක.",
        "එක් එක් කොටසින් කරන්නේ කුමක්දැයි මෙම කෙටි මාර්ගෝපදේශය පෙන්වයි. ඉදිරියට යාමට \"ඊළඟ\" ද, වසා දැමීමට \"මඟ හරින්න\" ද ඔබන්න.",
        "මෙනුවේ ඇති \"මාර්ගෝපදේශය\" මඟින් ඕනෑම වේලාවක මෙය නැවත කියවිය හැක.",
      ],
    },
    language: {
      title: "භාෂාව සහ ටයිප් කිරීම",
      points: [
        "ඉහළින් ඇති EN / සිං බොත්තම් මඟින් ඉංග්‍රීසි සහ සිංහල අතර මාරු වන්න. වාර්තා ද ඇතුළුව මුළු පද්ධතියම එම භාෂාවට මාරු වේ.",
        "සිංහලෙන්, ඉංග්‍රීසියෙන් හෝ සිංග්ලිෂ් (ඉංග්‍රීසි අකුරින් ලියූ සිංහල වචන) වලින් ටයිප් කළ හැක. සිංග්ලිෂ් වලින් ටයිප් කළොත්, එය සිංහල අකුරින් සුරකින්නද ඉංග්‍රීසි අකුරින් සුරකින්නද කියා පද්ධතිය අසයි.",
        "අකුරු දෙක තුනක් ටයිප් කළ විට ගැළපෙන වචන යෝජනා වේ. අවශ්‍ය එක තෝරා ගන්න.",
      ],
    },
    dashboard: {
      title: "මුල් පිටුව",
      points: [
        "දැනට වැවෙන බෝග, ළඟ එන අස්වනු, අඩු වෙමින් පවතින තොග සහ ලැබුණු හා වියදම් වූ මුදල් පිළිබඳ කෙටි සාරාංශයක් මුල් පිටුවේ පෙන්වයි.",
        "පිටු අතර යාමට වම් පස ඇති මෙනුව භාවිත කරන්න. දුරකථනයේ නම් ☰ බොත්තම ඔබා එය විවෘත කරන්න.",
      ],
    },
    batches: {
      title: "වගා කාණ්ඩ",
      points: [
        "එකට සිටුවූ බෝග එක් කාණ්ඩයකට එකතු කිරීමට වගා කාණ්ඩ භාවිත වේ. උදාහරණයක් ලෙස පොලිටනලයේ එක් වගා වාරයක්.",
        "වගා කාණ්ඩ අනිවාර්ය නොවේ. කාණ්ඩයක් සාදා, බෝග එකතු කරන විට එය තෝරන්න.",
      ],
    },
    crops: {
      title: "බෝග",
      points: [
        "එළවළු වර්ගය, පාත්තිය, සිටුවූ දිනය, අපේක්ෂිත අස්වනු දිනය, පැළ ගණන සහ අපේක්ෂිත අස්වැන්න සමඟ එක් එක් බෝගය එකතු කරන්න.",
        "එක් වරක් පමණක් නෙළන බෝගයක්ද, දින කිහිපයකට වරක් නැවත නැවත නෙළන බෝගයක්ද (උදා: තක්කාලි, මිරිස්) යන්න තෝරන්න. වගා වාරය අවසන් වන තෙක් ඊළඟ අස්වැන්න ස්වයංක්‍රීයව සැලසුම් වේ.",
        "බෝගයක් අවසන් වූ පසු, ඒ සඳහා නව වගා වාරයක් අරඹන්න. එහි පැරණි වාර්තා එලෙසම රැඳේ.",
      ],
    },
    harvests: {
      title: "අස්වනු",
      points: [
        "ළඟදීම නෙළිය යුතු සහ ප්‍රමාද වූ අස්වනු සලකුණු කර ඇති නිසා කිසිවක් මඟ හැරෙන්නේ නැත.",
        "නෙළූ පසු අස්වැන්න විවෘත කර \"අස්වැන්න සටහන් කරන්න\" ඔබන්න. දිනය, නෙළූ kg ප්‍රමාණය සහ සටහන් ඇතුළත් කර, ඡායාරූප 6ක් දක්වා එකතු කරන්න.",
        "ඔබ සටහන් කරන kg ප්‍රමාණය විකිණීමට ඇති තොගයට එකතු වේ.",
      ],
    },
    fertilizers: {
      title: "පොහොර",
      points: [
        "මිලදී ගන්නා පොහොර සහ එක් එක් බෝගයට යොදන පොහොර සටහන් කරන්න. ඉතිරි තොගය ස්වයංක්‍රීයව ගණනය වේ.",
        "නැවත ඇණවුම් මට්ටමක් දෙන්න. තොගය එම මට්ටමට අඩු වූ විට ඔබට දැනුම්දීමක් ලැබේ.",
      ],
    },
    inventory: {
      title: "තොග",
      points: [
        "බීජ, උපකරණ සහ වෙනත් සැපයුම් ද්‍රව්‍ය සහ ඒවා කොපමණ ඉතිරිව ඇත්දැයි සටහන් කර තබා ගන්න.",
        "පොහොර මෙන්ම, අඩු වන හෝ අවසන් වන ද්‍රව්‍ය සඳහාද දැනුම්දීම් ලැබේ.",
      ],
    },
    sales: {
      title: "විකුණුම්",
      points: [
        "එක් එක් විකුණුම සටහන් කරන්න: පාරිභෝගිකයා, බෝගය සහ අස්වැන්න, kg ප්‍රමාණය, kg එකක මිල සහ දැන් ගෙවූ මුදල.",
        "එම අස්වැන්නේ ඉතිරි kg ප්‍රමාණය ස්වයංක්‍රීයව යාවත්කාලීන වේ. උදාහරණයක් ලෙස kg 6ක අස්වැන්නකින් kg 4ක් විකුණූ විට, kg 2ක් ඉතිරි ලෙස පෙන්වයි.",
        "විකුණුමක් වැරදියට ඇතුළත් කළා නම්, එම විකුණුමේ පිටුවේ ඇති \"විකුණුම සංස්කරණය කරන්න\" මඟින් එය හදන්න.",
      ],
    },
    customers: {
      title: "පාරිභෝගිකයින් සහ ගෙවීම්",
      points: [
        "එක් එක් පාරිභෝගිකයා මිලදී ගත් දේ, ගෙවූ මුදල සහ තවත් ගෙවිය යුතු මුදල ඔවුන්ගේ පිටුවේ පෙන්වයි.",
        "ගෙවීමක් විකුණුමේ පිටුවේ හෝ පාරිභෝගිකයාගේ පිටුවේ සටහන් කරන්න. පාරිභෝගිකයාගේ පිටුවේ සටහන් කරන ගෙවීමක් මුලින්ම ඔවුන්ගේ පැරණිතම නොගෙවූ විකුණුම්වලට යෙදේ.",
        "විකුණා දින 14කට පසුවත් මුදල් ගෙවා නැත්නම්, ඔබට දැනුම්දීමක් ලැබේ.",
      ],
    },
    money: {
      title: "වියදම් සහ මූල්‍ය",
      points: [
        "බීජ, කම්කරු ගාස්තු, නඩත්තු වැනි කාණ්ඩයක් යටතේ සෑම වියදමක්ම සටහන් කරන්න.",
        "ඕනෑම කාල සීමාවක ආදායම, වියදම්, ලැබුණු මුදල් සහ ලාභය මූල්‍ය පිටුවේ පෙන්වයි.",
      ],
    },
    reports: {
      title: "වාර්තා",
      points: [
        "බෝග, අස්වනු, තොග, විකුණුම්, පාරිභෝගිකයින්, ගෙවීම් හෝ මුදල් පිළිබඳ බැලීමට වාර්තාවක් සහ දින පරාසයක් තෝරන්න.",
        "වාර්තාව මුද්‍රණය කරන්න, නැතහොත් සිංහලෙන් හෝ ඉංග්‍රීසියෙන් PDF ලෙස බාගත කරන්න.",
      ],
    },
    notifications: {
      title: "දැනුම්දීම්",
      points: [
        "ඉහළ ඇති සීනුව මඟින් දැනුම්දීම් පෙන්වයි: අඩු වූ හෝ අවසන් වූ තොග, නෙළිය යුතු හෝ ප්‍රමාද වූ අස්වනු සහ මුදල් නොගෙවූ විකුණුම්.",
        "යෙදුම වසා ඇති විටත් දැනුම්දීම් ලබා ගැනීමට, දැනුම්දීම් පිටුවේ දුරකථන දැනුම්දීම් සක්‍රිය කරන්න.",
      ],
    },
    account: {
      title: "ඔබේ ගිණුම",
      points: [
        "මුරපදය වෙනස් කිරීමට, ඉහළ දකුණු කෙළවරේ ඇති ඔබේ නම ඔබා \"මගේ ගිණුම\" තෝරන්න.",
        "එහිදී ප්‍රතිසාධන කේත සාදා ඒවා ආරක්ෂිතව තබා ගන්න. මුරපදය අමතක වුවහොත්, පිවිසුම් පිටුවේ \"මුරපදය අමතකද?\" ඔබා එම කේතයක් භාවිත කරන්න, නැතහොත් පරිපාලකගෙන් කේතයක් ලබා ගන්න.",
        "ඔබට තවදුරටත් ගිණුම අවශ්‍ය නැත්නම්, \"මගේ ගිණුම\" තුළින් හේතුව සමඟ එය අක්‍රිය කිරීමට හෝ මැකීමට පරිපාලකගෙන් ඉල්ලන්න.",
        "වාර්තාවක් වෙනස් කිරීමට හෝ මැකීමට හැක්කේ එය ඇතුළත් කළ කෙනාට පමණි. වෙනත් අයෙකුගෙන් ඉලක්කම් 4ක වෙනස් කිරීමේ PIN අංකය ඉල්ලයි.",
      ],
    },
    users: {
      title: "පරිශීලකයින්",
      points: [
        "කාර්ය මණ්ඩලය සඳහා ගිණුම් සාදා, පරිපාලකයින් කවුදැයි තෝරන්න.",
        "සෑම ගිණුමකටම පරිශීලක නාමයක් ඇත. හැමෝම පිවිසෙන්නේ තම පරිශීලක නාමය සහ මුරපදයෙනි; ඊමේල් ලිපිනය අවශ්‍ය නම් පමණි.",
        "යමෙකුට මුරපදය අමතක වුවහොත්, මෙතැනින් ඔවුන්ට කේතයක් සාදා දෙන්න.",
        "කාර්ය මණ්ඩලය තම ගිණුම අක්‍රිය කිරීමට හෝ මැකීමට එවන ඉල්ලීම් මෙම පිටුවේ ඉහළින් පෙන්වයි. ඒවා අනුමත හෝ ප්‍රතික්ෂේප කරන්න.",
      ],
    },
    done: {
      title: "ඔබ සූදානම්",
      points: [
        "එපමණයි. මුලින්ම ඔබේ බෝග එකතු කරන්න, ඉන්පසු අස්වනු සහ විකුණුම් සිදු වන විටම සටහන් කරන්න.",
        "මෙනුවේ ඇති \"මාර්ගෝපදේශය\" මඟින් ඕනෑම වේලාවක මෙය නැවත කියවිය හැක.",
      ],
    },
  },
});
