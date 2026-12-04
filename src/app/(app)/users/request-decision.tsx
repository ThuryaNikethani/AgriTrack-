"use client";

import { Check, X } from "lucide-react";
import { approveAccountRequest, rejectAccountRequest } from "./actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form-controls";
import { useT } from "@/i18n/client";

/** Note box with Approve / Decline buttons for one account request. */
export function RequestDecision({ id, name, type }: { id: string; name: string; type: "DISABLE" | "DELETE" }) {
  const r = useT().requests;
  return (
    <form
      action={rejectAccountRequest}
      onSubmit={(e) => {
        const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
        if (submitter?.value !== "approve") return;
        const text = type === "DELETE" ? r.confirmApproveDelete(name) : r.confirmApproveDisable(name);
        if (!confirm(text)) e.preventDefault();
      }}
      className="flex flex-wrap items-center gap-2"
    >
      <input type="hidden" name="id" value={id} />
      <Input name="note" placeholder={r.note} maxLength={500} className="min-w-52 flex-1" aria-label={r.note} />
      <Button type="submit" value="approve" formAction={approveAccountRequest} variant={type === "DELETE" ? "destructive" : "default"} size="sm">
        <Check /> {r.approve}
      </Button>
      <Button type="submit" value="reject" variant="outline" size="sm">
        <X /> {r.reject}
      </Button>
    </form>
  );
}
