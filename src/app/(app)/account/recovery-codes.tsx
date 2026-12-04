"use client";

import { useActionState, useState } from "react";
import { Check, Copy, Download, LifeBuoy, TriangleAlert } from "lucide-react";
import { generateRecoveryCodes, type RecoveryCodesState } from "./actions";
import { Field } from "@/components/ui/form-controls";
import { Button } from "@/components/ui/button";
import { PasswordInput } from "@/components/password-input";
import { SubmitButton } from "@/components/form-helpers";
import { useT } from "@/i18n/client";

/**
 * Recovery codes let a user reset a forgotten password without email or an
 * admin - most important for admins, as nobody else can reset their password.
 */
export function RecoveryCodes({
  remaining,
  total,
  isAdmin,
  username,
}: {
  remaining: number;
  total: number;
  isAdmin: boolean;
  username: string;
}) {
  const [state, formAction] = useActionState<RecoveryCodesState, FormData>(generateRecoveryCodes, {});
  const [copied, setCopied] = useState(false);
  const codes = state.codes;
  const t = useT();
  const r = t.account.recovery;

  const text = () =>
    [
      r.fileTitle,
      r.fileAccount(username),
      r.fileCreated(t.fmt.dateTime(new Date())),
      "",
      r.fileHowTo,
      "",
      ...(codes ?? []),
    ].join("\n");

  function download() {
    const url = URL.createObjectURL(new Blob([text()], { type: "text/plain" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: "agritrack-recovery-codes.txt" });
    a.click();
    URL.revokeObjectURL(url);
  }

  if (codes) {
    return (
      <div className="flex flex-col gap-4">
        <div className="flex items-start gap-3 rounded-xl bg-gold-50 p-3.5 text-sm text-gold-700 ring-1 ring-inset ring-gold-200">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <p>
            <strong>{r.saveNow}</strong> {r.saveNowText}
          </p>
        </div>
        <ol className="grid grid-cols-2 gap-2 font-mono text-base font-semibold tracking-wider text-green-900">
          {codes.map((c, i) => (
            <li key={c} className="rounded-lg bg-green-50 px-3 py-2 ring-1 ring-green-100">
              <span className="mr-2 text-xs text-gray-400">{i + 1}.</span>
              {c}
            </li>
          ))}
        </ol>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => navigator.clipboard?.writeText(text()).then(() => setCopied(true), () => {})}
          >
            {copied ? <Check /> : <Copy />} {copied ? t.common.actions.copied : t.common.actions.copy}
          </Button>
          <Button type="button" variant="outline" onClick={download}>
            <Download /> {t.common.actions.download}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {remaining > 0 ? (
        <p className="flex items-center gap-2 rounded-xl bg-green-50 px-3.5 py-3 text-sm text-green-800 ring-1 ring-inset ring-green-100">
          <LifeBuoy className="h-4 w-4 shrink-0" />
          {r.left(remaining, total)}
        </p>
      ) : (
        <p className="flex items-start gap-2 rounded-xl bg-gold-50 px-3.5 py-3 text-sm text-gold-700 ring-1 ring-inset ring-gold-200">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
          {isAdmin ? r.noneAdmin : r.none}
        </p>
      )}
      <p className="text-sm text-gray-600">
        {r.howTo}
      </p>
      <form action={formAction} className="flex flex-col gap-3">
        <Field label={r.currentPassword} htmlFor="recovery-password" error={state.error}>
          <PasswordInput id="recovery-password" name="password" autoComplete="current-password" required />
        </Field>
        <SubmitButton variant={remaining > 0 ? "outline" : "gold"}>
          <LifeBuoy /> {remaining > 0 ? r.createNew : r.create}
        </SubmitButton>
      </form>
    </div>
  );
}
