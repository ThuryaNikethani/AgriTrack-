import { NextResponse } from "next/server";
import { saveBackup } from "@/lib/backup";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Weekly database backup (see vercel.json), saved on Cloudinary.
 * Vercel Cron sends "Authorization: Bearer <CRON_SECRET>".
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    return NextResponse.json(await saveBackup());
  } catch (error) {
    console.error("Backup failed", error);
    return NextResponse.json({ error: "Backup failed" }, { status: 500 });
  }
}
