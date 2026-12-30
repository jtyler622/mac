// Pages that need an account. src/proxy.ts sends visitors away from these, and JoinPrompt shows
// "Hey there!" when a visitor clicks a link to one. Everything else is open to look at (JT, 2026-12-30).
const MEMBERS_ONLY = [
  "/reset-password", "/onboarding", "/profile", "/journal", "/log/", "/try", "/friends", "/u/", "/points", "/contact",
  "/rooms/", "/posts/new", "/posts/reports",
];

export const isMembersOnly = (path: string) => MEMBERS_ONLY.some((p) => path.startsWith(p));
