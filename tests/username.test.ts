import { describe, expect, it } from "vitest";
import { normalizeUsername, zUsername } from "@/lib/username";

describe("usernames", () => {
  it("ignore case and surrounding spaces", () => {
    expect(normalizeUsername("  Thurya ")).toBe("thurya");
    expect(zUsername.parse(" Thurya ")).toBe("thurya");
  });

  it("allow letters, numbers, dots, dashes and underscores", () => {
    for (const ok of ["nimal", "nimal.perera", "staff_01", "a-b"]) expect(zUsername.safeParse(ok).success).toBe(true);
  });

  it("refuse spaces, other signs and wrong lengths", () => {
    for (const bad of ["ab", "nimal perera", "nimal@x", "නිමල්", "a".repeat(31)]) expect(zUsername.safeParse(bad).success).toBe(false);
  });
});
