/**
 * Sets the 4-digit change PIN: the PIN needed to change or delete a record
 * that someone else entered. It cannot be changed from the app.
 *
 *   npm run pin:set                 make a random PIN (only if none is set yet)
 *   npm run pin:set -- --replace    make a new random PIN in place of the old one
 *
 * The PIN is shown once here; only its hash is kept in the database.
 */
import { randomInt } from "node:crypto";
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";
import { PIN_SETTING_KEY } from "@/lib/change-pin";

/** Easy-to-guess PINs: all one digit (1111), or a run (1234, 9876). */
function easyToGuess(pin: string) {
  const d = [...pin].map(Number);
  const steps = new Set(d.slice(1).map((x, i) => x - d[i]));
  return steps.size === 1 && [0, 1, -1].includes([...steps][0]);
}

async function main() {
  const replace = process.argv.includes("--replace");
  const prisma = new PrismaClient();
  try {
    const existing = await prisma.appSetting.findUnique({ where: { key: PIN_SETTING_KEY } });
    if (existing && !replace) {
      console.log("A change PIN is already set. To make a new one in its place, run: npm run pin:set -- --replace");
      process.exitCode = 1;
      return;
    }
    let pin: string;
    do pin = String(randomInt(0, 10_000)).padStart(4, "0");
    while (easyToGuess(pin));
    const value = await bcrypt.hash(pin, 12);
    await prisma.appSetting.upsert({ where: { key: PIN_SETTING_KEY }, create: { key: PIN_SETTING_KEY, value }, update: { value } });
    // Wrong tries made against the old PIN no longer count.
    await prisma.user.updateMany({ data: { pinFailedAttempts: 0, pinLockedUntil: null } });
    console.log(`Change PIN ${existing ? "replaced" : "set"}: ${pin}`);
    console.log("Keep it safe. It is not shown again and is not stored anywhere in plain text.");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
