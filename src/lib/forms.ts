import { z } from "zod";
import type { ActionState } from "@/components/form-helpers";
import { getLocale, translateMessage } from "@/i18n/server";

/** Converts FormData into a plain object, treating empty strings as undefined. */
export function formDataToObject(formData: FormData): Record<string, string | undefined> {
  const obj: Record<string, string | undefined> = {};
  for (const [key, value] of formData.entries()) {
    if (typeof value !== "string") continue;
    const trimmed = value.trim();
    obj[key] = trimmed === "" ? undefined : trimmed;
  }
  return obj;
}

type ParseResult<T> = { success: true; data: T } | { success: false; state: ActionState };

/** Validates a form. Error messages are returned in the user's language. */
export async function parseForm<S extends z.ZodTypeAny>(schema: S, formData: FormData): Promise<ParseResult<z.infer<S>>> {
  const result = schema.safeParse(formDataToObject(formData));
  if (result.success) return { success: true, data: result.data };
  const locale = await getLocale();
  const fieldErrors = result.error.flatten().fieldErrors as Record<string, string[]>;
  return {
    success: false,
    state: {
      ok: false,
      message: translateMessage("Please correct the highlighted fields.", locale),
      errors: Object.fromEntries(
        Object.entries(fieldErrors).map(([k, list]) => [k, list.map((m) => translateMessage(m, locale))]),
      ),
    },
  };
}

/** Translates a fixed English result message (see i18n/messages/validation.ts) for the user. */
export async function tr(message: string): Promise<string> {
  return translateMessage(message, await getLocale());
}

// Reusable field schemas -----------------------------------------------------

export const zDate = z.coerce.date({ errorMap: () => ({ message: "Enter a valid date" }) });
export const zOptionalDate = z.coerce.date().optional();
export const zPositive = z.coerce.number({ invalid_type_error: "Enter a number" }).positive("Must be greater than 0");
export const zNonNegative = z.coerce.number({ invalid_type_error: "Enter a number" }).min(0, "Cannot be negative");
export const zOptionalText = z.string().max(500).optional();
