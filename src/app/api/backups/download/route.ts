import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { buildBackupFile } from "@/lib/backup";
import { backupDownloadUrl, isBackupId } from "@/lib/cloudinary";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Admins only. ?id=<saved backup> sends a short-lived link to that file;
 * without an id, a fresh backup is made and downloaded straight away.
 */
export async function GET(request: Request) {
  const session = await auth();
  if (session?.user?.role !== "ADMIN") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const id = new URL(request.url).searchParams.get("id");
  if (id) {
    if (!isBackupId(id)) return NextResponse.json({ error: "Unknown backup" }, { status: 404 });
    return NextResponse.redirect(backupDownloadUrl(id));
  }

  const file = await buildBackupFile();
  return new NextResponse(new Uint8Array(file.data), {
    headers: {
      "Content-Type": "application/gzip",
      "Content-Disposition": `attachment; filename="${file.name}.json.gz"`,
      "Cache-Control": "no-store",
    },
  });
}
