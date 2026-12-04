"use server";

import { requireUser } from "@/lib/session";
import { checkPin, isPinEntity, makePinPass, pinIsSet, pinNeeded } from "@/lib/change-pin";
import { getT } from "@/i18n/server";

/** Before an edit or delete: does this user need the PIN for this record? */
export async function pinStatus(entity: string, id: string) {
  const user = await requireUser();
  if (!isPinEntity(entity) || !id) return { needed: false, ownerName: null, isSet: true };
  const [status, isSet] = await Promise.all([pinNeeded(entity, id, user.id), pinIsSet()]);
  return { ...status, isSet };
}

/** Checks the PIN; when right, returns a short-lived pass for this one record. */
export async function unlockWithPin(entity: string, id: string, pin: string): Promise<{ pass: string } | { error: string }> {
  const user = await requireUser();
  const t = (await getT()).pin;
  if (!isPinEntity(entity) || !id) return { error: t.denied };
  const result = await checkPin(user.id, pin.trim());
  if (result.ok) return { pass: makePinPass(user.id, entity, id) };
  if (result.reason === "notSet") return { error: t.notSet };
  if (result.reason === "locked") return { error: t.locked(result.minutes ?? 15) };
  return { error: t.wrong(result.triesLeft ?? 0) };
}
