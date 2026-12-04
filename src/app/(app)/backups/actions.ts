"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/session";
import { saveBackup } from "@/lib/backup";
import type { ActionState } from "@/components/form-helpers";
import { getT } from "@/i18n/server";

/** "Back up now" on the Backups page. */
export async function backupNow(): Promise<ActionState> {
  await requireAdmin();
  const t = await getT();
  try {
    const saved = await saveBackup();
    revalidatePath("/backups");
    return { ok: true, message: t.backups.saved(t.fmt.number(saved.rows, 0)) };
  } catch (error) {
    console.error("Backup failed", error);
    return { ok: false, message: t.backups.failed };
  }
}
