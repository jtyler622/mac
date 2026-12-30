export type Tab = "seshes" | "posts" | "messages" | "lockouts" | "history";
export const TABS: { id: Tab; label: string }[] = [
  { id: "seshes", label: "Live seshes" },
  { id: "posts", label: "Posts" },
  { id: "messages", label: "Messages" },
  { id: "lockouts", label: "Locked out" },
  { id: "history", label: "Handled" },
];
