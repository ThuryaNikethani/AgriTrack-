import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { photoUrl } from "@/lib/cloudinary";

export const runtime = "nodejs";

/** Harvest photo for signed-in users. ?size=thumb returns the small version. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const thumb = new URL(request.url).searchParams.get("size") === "thumb";
  const photo = await prisma.harvestPhoto.findUnique({
    where: { id },
    select: { data: !thumb, thumb, contentType: true, storageKey: true },
  });
  // Photos on Cloudinary: send the browser to a signed (private) link.
  if (photo?.storageKey) {
    return NextResponse.redirect(photoUrl(photo.storageKey, thumb), {
      headers: { "Cache-Control": "private, max-age=86400" },
    });
  }
  const bytes = thumb ? (photo?.thumb ?? null) : (photo?.data ?? null);
  if (!photo || !bytes) return NextResponse.json({ error: "Not found" }, { status: 404 });

  return new NextResponse(new Uint8Array(bytes), {
    headers: {
      "Content-Type": photo.contentType,
      // A photo never changes (a new upload gets a new id), so browsers may keep it.
      "Cache-Control": "private, max-age=31536000, immutable",
    },
  });
}
