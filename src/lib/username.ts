import { z } from "zod";

/** Usernames: 3-30 lower-case letters, numbers, dots, dashes or underscores. Typed case does not matter. */
export const USERNAME_PATTERN = /^[a-z0-9._-]{3,30}$/;

export const normalizeUsername = (value: string) => value.trim().toLowerCase();

export const zUsername = z
  .string({ required_error: "Username is required" })
  .trim()
  .toLowerCase()
  .regex(USERNAME_PATTERN, "Use 3-30 letters, numbers, dots, dashes or underscores (no spaces)");
