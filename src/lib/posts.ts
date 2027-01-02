import { SUPABASE_URL } from "@/lib/supabase/config";

/** Posts (the page JT's 420 Hub wireframe called "Blog"). Shapes returned by the posts_* database functions. */
export type Post = {
  id: number;
  title: string;
  body: string | null;
  topic: string;
  topic_slug_out: string;
  about: string | null;
  about_place: string | null;
  media_kind: "photo" | "video" | null;
  media_path: string | null;
  poster_path: string | null;
  alt_text: string | null;
  created_at: string;
  username: string;
  avatar_path: string | null;
  likes: number;
  dislikes: number;
  comments: number;
  my_vote: number;
  mine: boolean;
  saved: boolean;
  hidden: boolean;
  /** The viewer's own buddy liked it (counted in likes). Everyone else sees an ordinary like. Missing until supabase-m23 has run. */
  dougy?: boolean;
};
export type PostTopic = { id: number; slug: string; name: string; detail: string | null; kind: "topic" | "brand" | "dispensary"; posts: number; following: string[]; subtopics: string[] };
export type PostComment = { id: number; body: string; created_at: string; username: string; avatar_path: string | null; mine: boolean };
export type PostFilter = { topic: string | null; about: string | null; sort: "new" | "popular"; show: "all" | "mine" | "saved"; search: string | null };

export const POSTS_PER_PAGE = 18;
export const POST_BUCKET = "post-media";

/** The six reasons from JT's 2021 layout doc, the same ones Sesh Room bans use. */
export const REPORT_REASONS = [
  { value: "violent", label: "Violent/Aggressive/Inappropriate Language or Behavior" },
  { value: "racist", label: "Racist/Discriminatory Language or Behavior" },
  { value: "spam", label: "Spamming" },
  { value: "illegal_sale", label: "Promoting Illegal Sale of Cannabis" },
  { value: "jerk", label: "Being a Jerk" },
  { value: "other", label: "Other" },
];

export const mediaUrl = (path: string) => `${SUPABASE_URL}/storage/v1/object/public/${POST_BUCKET}/${path}`;

/** The address of the Posts page with these filters on. */
export function postsHref({ topic, about, sort, show, search }: Partial<PostFilter>) {
  const q = new URLSearchParams();
  if (show && show !== "all" && !topic) q.set("view", show);
  if (topic) q.set("topic", topic);
  if (topic && about) q.set("about", about);
  if (sort === "popular") q.set("sort", "popular");
  if (search) q.set("q", search);
  const s = q.toString();
  return s ? `/posts?${s}` : "/posts";
}

/** "5m", "3h", "2d", then a date. */
export function timeAgo(iso: string) {
  const mins = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60_000));
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  if (mins < 60 * 24) return `${Math.floor(mins / 60)}h ago`;
  if (mins < 60 * 24 * 7) return `${Math.floor(mins / (60 * 24))}d ago`;
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/New_York" });
}

/** Our database functions raise sentences meant for people; anything technical gets the fallback in front. */
export function postError(message: string | undefined, fallback: string) {
  const m = (message ?? "").trim();
  if (!m) return fallback;
  return /violates|syntax|function|permission denied|column|relation|fetch/i.test(m) ? `${fallback} (${m})` : m;
}

/** Accounts run by the Let's Sesh team (supabase/team-posts.sql). They're tagged so nobody takes them for customers. */
const TEAM = new Set(["tratra", "bucky", "jake_the_snake", "smokinsid", "eaglegolfer", "coolguy"]);
/** A team account an admin can post or comment as. The list (bot_accounts) is empty for everyone else. */
export type TeamAccount = { id: string; username: string };
export const isTeam = (username: string) => TEAM.has(username.toLowerCase());
