/** Remembers, for one hour and only for /auth, which address a code was sent to. */
export const EMAIL_COOKIE = "growth-garden-email";
export const emailCookie = (config: { appOrigin: string }) => ({
  path: "/auth",
  httpOnly: true,
  secure: config.appOrigin.startsWith("https:"),
  sameSite: "lax" as const,
  maxAge: 3600,
});

export function parseEmail(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}
export const parseCode = (value: unknown) => (typeof value === "string" && /^\d{6}$/.test(value.replace(/\s/g, "")) ? value.replace(/\s/g, "") : null);
export const parseTokenHash = (value: unknown) => (typeof value === "string" && /^[A-Za-z0-9_-]{20,200}$/.test(value) ? value : null);
