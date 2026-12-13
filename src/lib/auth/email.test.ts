import { expect, it } from "vitest";
import { parseCode, parseEmail, parseTokenHash } from "./email";

it("normalizes addresses and refuses anything else", () => {
  expect(parseEmail(" Ana@Example.test ")).toBe("ana@example.test");
  for (const bad of ["ana", "a@b", "a b@c.d", "", null, `${"a".repeat(250)}@b.co`]) expect(parseEmail(bad)).toBeNull();
});
it("accepts six digits, however they are spaced", () => {
  expect(parseCode("123 456")).toBe("123456");
  for (const bad of ["12345", "1234567", "abcdef", null]) expect(parseCode(bad)).toBeNull();
});
it("accepts only token characters", () => {
  expect(parseTokenHash(`pkce_${"a1".repeat(20)}`)).not.toBeNull();
  for (const bad of ["short", `${"a".repeat(30)}&x=1`, null]) expect(parseTokenHash(bad)).toBeNull();
});
