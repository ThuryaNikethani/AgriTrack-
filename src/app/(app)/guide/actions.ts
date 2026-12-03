"use server";

import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";

/** Remembers that the user has seen (or skipped) the welcome guide, so it does not open by itself again. */
export async function markGuideSeen() {
  const user = await requireUser();
  await prisma.user.update({ where: { id: user.id }, data: { guideSeenAt: new Date() } });
}
