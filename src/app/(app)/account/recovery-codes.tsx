"use client";

import { useActionState, useState } from "react";
import { Check, Copy, Download, LifeBuoy, TriangleAlert } from "lucide-react";
import { generateRecoveryCodes, type RecoveryCodesState } from "./actions";
import { Field } from "@/components/ui/form-controls";
import { Button } from "@/components/ui/button";
import { PasswordInput } from "@/components/password-input";
import { SubmitButton } from "@/components/form-helpers";

/**
 * Recovery codes let a user reset a forgotten password without email or an
 * admin - most important for admins, as nobody else can reset their password.
 */
export function RecoveryCodes({
  remaining,
  total,
  isAdmin,
  email,
}: {
  remaining: number;
  total: number;
  isAdmin: boolean;
  email: string;
}) {
  const [state, formAction] = useActionState<RecoveryCodesState, FormData>(generateRecoveryCodes, {});
  const [copied, setCopied] = useState(false);
  const codes = state.codes;

  const text = () =>
    [
      "AgriTrack recovery codes",
      `Account: ${email}`,
      `Created: ${new Date().toLocaleString()}`,
      "",
      "Each code works once. Use one at Forgot password > Enter a code.",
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
            <strong>Save these codes now.</strong> They are shown only once. Download or write them down and keep them
            somewhere safe. Earlier codes no longer work.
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
            {copied ? <Check /> : <Copy />} {copied ? "Copied" : "Copy"}
          </Button>
          <Button type="button" variant="outline" onClick={download}>
            <Download /> Download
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
          You have <strong>{remaining}</strong> of {total} recovery codes left.
        </p>
      ) : (
        <p className="flex items-start gap-2 rounded-xl bg-gold-50 px-3.5 py-3 text-sm text-gold-700 ring-1 ring-inset ring-gold-200">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
          {isAdmin
            ? "You have no recovery codes. As an admin, nobody else can reset your password - create codes and keep them safe."
            : "You have no recovery codes yet."}
        </p>
      )}
      <p className="text-sm text-gray-600">
        If you forget your password, open <strong>Forgot password → Enter a code</strong> and use one of these codes. Each
        code works once.
      </p>
      <form action={formAction} className="flex flex-col gap-3">
        <Field label="Your current password" htmlFor="recovery-password" error={state.error}>
          <PasswordInput id="recovery-password" name="password" autoComplete="current-password" required />
        </Field>
        <SubmitButton variant={remaining > 0 ? "outline" : "gold"}>
          <LifeBuoy /> {remaining > 0 ? "Create new codes" : "Create recovery codes"}
        </SubmitButton>
      </form>
    </div>
  );
}
