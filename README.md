# AgriTrack 🌱

## 📋 Project Overview

**AgriTrack** is a smart polytunnel and agricultural management system built for **Kurunduwatta Villa & Cottages** (Athukorala Group (Pvt) Ltd). The polytunnel grows fresh vegetables for villa guests and visitors to the Athukorala Tea Factory.

AgriTrack keeps crops, batches, harvests, fertilizer, inventory, sales, expenses and profit in one place. It flags late or below-target harvests and low stock, and can alert the team on their phones.

## ✨ Live Demo

[View Live Website](https://agritrack-ivory.vercel.app)

> Sign-in is required. Accounts are created by the administrator.

## 🎨 Features

- **Dashboard** – Active crops, harvests that are due or overdue, reorder reminders, and monthly income, expenses and profit, with charts
- **Batches** – Groups crops planted in the same round (e.g. *Batch 1 - Sep 2026*), shows each batch's harvests and profit, and compares batches
- **Crop Management** – Tracks each crop cycle: vegetable, bed, planting date, number of plants and expected yield
- **Repeated Harvests** – Crops picked again and again (spring onion, tomato, beans and others) are harvested every N days until the season ends. The next harvest is scheduled automatically
- **New Seasons & Crop Rotation** – *Start new season* replants a bed with the same or a different vegetable and keeps the previous cycle as history
- **Harvest Tracking** – Compares scheduled and actual harvest dates and quantities, highlights overdue, late or below-target harvests, and keeps up to 6 photos of each harvest
- **Fertilizer & Inventory** – Records usage per crop, restocking (saved as an expense automatically), stock levels and reorder alerts
- **Sales, Customers & Payments** – Each sale records the customer, how much they took and from which harvest. Payments can be made in parts (cash, bank transfer, cheque), and each customer shows what they bought, paid and still owe
- **Expenses** – Costs by category and crop
- **Financial Analytics** – Daily, monthly and annual profit or loss, revenue by customer, and profit per crop
- **Reports** – 16 reports, including Batch Summary, Customer Balances and Payments Received, with quick periods (Today … Last year) and filters by batch and crop. Print them on the company letterhead or download as **PDF** or **Excel**
- **Notifications** – In-app alerts, **phone push notifications** (also on a locked phone) and optional email
- **Installable App** – Can be added to the home screen on Android and iPhone
- **Activity Log & Backups** – Admins see who added, changed or deleted each record and what changed. The whole database is backed up to Cloudinary every week, and a backup can be downloaded at any time
- **Secure Access** – Sign in with a username and password (email optional), admin and staff roles, change password, and password reset without email: a code sent to the phone, a one-time code from the admin, or printed recovery codes
- **Sinhala & English** – The whole system, reports and phone alerts work in Sinhala or English (switch with සිං | EN). Text typed in Singlish can be saved in Sinhala letters, and fields suggest matching values as you type in English, Sinhala or Singlish
- **Modern Green & Gold Design** – Fully responsive on desktop, tablet and mobile

## 🛠️ Technologies Used

- **Next.js 15 & React 19** – App Router, server actions and API routes
- **TypeScript** – Type-safe code throughout
- **Tailwind CSS 4** – Custom green & gold theme with shadcn-style components
- **PostgreSQL (Neon) & Prisma** – Database and ORM
- **Auth.js (NextAuth v5)** – Sign-in with role-based access
- **Zod** – Form validation
- **Recharts** – Charts and analytics
- **@react-pdf/renderer & ExcelJS** – PDF and Excel reports
- **Web Push & Nodemailer** – Phone and email notifications
- **Vercel** – Deployment, hosting and the daily scheduled alert job

## 📁 Project Structure

```
AgriTrack/
├── prisma/
│   ├── schema.prisma        # Database models
│   ├── migrations/          # Database migrations
│   └── seed.ts              # Starting data (crops of Batch 1)
├── public/
│   ├── crops/               # Crop photos
│   ├── icons/               # App icons
│   └── sw.js                # Service worker (push notifications)
├── src/
│   ├── app/
│   │   ├── (app)/           # Dashboard, batches, crops, harvests, sales, reports, ...
│   │   ├── api/             # Report downloads, scheduled job, sign-in
│   │   └── login/           # Sign-in page (plus forgot / reset password)
│   ├── components/          # UI components, charts, layout
│   └── lib/                 # Business logic (harvests, batches, finance, reports, alerts)
├── vercel.json              # Daily scheduled alert job
└── README.md
```

## ⚙️ Getting Started

```bash
git clone https://github.com/ThuryaNikethani/AgriTrack-.git
cd AgriTrack-
npm install
cp .env.example .env        # add the database URL and secrets
npx prisma migrate deploy   # create the tables
npm run db:seed             # starting data
npm run dev                 # http://localhost:3000
```

**Restoring a backup** (a `.json.gz` file from the Backups page):

```bash
npm run db:restore -- agritrack-backup-XXXX.json.gz         # checks the file, changes nothing
npm run db:restore -- agritrack-backup-XXXX.json.gz --yes   # replaces all data in DATABASE_URL
```

**Change PIN** – a record can be changed or deleted only by the person who entered it, or by someone who gives the 4-digit change PIN. The PIN is set once from the command line and cannot be changed in the app; only its hash is stored:

```bash
npm run pin:set                 # makes a random PIN and shows it once
npm run pin:set -- --replace    # makes a new PIN in place of the old one
```

## 🚀 What I Learned

- Building a full-stack web application with Next.js, TypeScript and PostgreSQL
- Turning real farm processes (batches, crop rotation, repeated harvests) into a clear data model
- Implementing secure authentication with role-based access
- Generating professional PDF and Excel reports with a company letterhead
- Sending push notifications to phones and building an installable web app
- Deploying to Vercel with a cloud database and scheduled jobs

## 📌 Project Context

AgriTrack was developed by the **Research & Development Unit of Athukorala Group (Pvt) Ltd** to manage the polytunnel at Kurunduwatta Villa & Cottages. It replaces manual records with one system that shows what was planted, harvested, sold and earned in each batch. It shows my ability to understand a real business need and deliver a complete, production-ready web application.

## 🖼️ Image Credits

- Crop photos come from the Kurunduwatta Plant Identification cards, except:


## 📚 Credits

- Sinhala font: [Noto Sans Sinhala](https://github.com/notofonts/sinhala) by the Noto Project Authors, [SIL Open Font License 1.1](src/assets/fonts/OFL.txt)
- English word list used to recognise Singlish: [wordfreq](https://github.com/rspeer/wordfreq) by Robyn Speer, data [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)

## 👤 Author

**[Thurya Nikethani (Thinu)](https://github.com/ThuryaNikethani)**

Developed at the Research & Development Unit of Athukorala Group (Pvt) Ltd 🌱

*Made with 💚 & Care for Fresh, Healthy Harvests*
