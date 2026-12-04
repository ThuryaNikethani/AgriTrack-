"use client";

import { useActionState } from "react";
import { CloudUpload } from "lucide-react";
import { FormMessage, SubmitButton, initialActionState } from "@/components/form-helpers";
import { useT } from "@/i18n/client";
import { backupNow } from "./actions";

export function BackupNowButton() {
  const [state, formAction] = useActionState(backupNow, initialActionState);
  const t = useT();
  return (
    <form action={formAction} className="grid gap-3">
      <FormMessage state={state} />
      <div>
        <SubmitButton variant="gold">
          <CloudUpload /> {t.backups.now}
        </SubmitButton>
      </div>
    </form>
  );
}
