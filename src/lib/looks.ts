import type { SupabaseClient } from "@supabase/supabase-js";

type Look = { id: number; name: string; image_path: string; price?: number };

/**
 * Free avatars/buddies plus the ones this person bought in Points Place.
 * Works before the Points Place SQL has run (no price column yet = all free).
 */
export async function usableLooks<T extends Look>(supabase: SupabaseClient, table: "avatars" | "buddies", columns: string, userId: string): Promise<T[]> {
  const withPrice = await supabase.from(table).select(`${columns}, price`).order("id");
  if (withPrice.error) {
    const plain = await supabase.from(table).select(columns).order("id");
    return ((plain.data ?? []) as unknown as T[]);
  }
  const rows = (withPrice.data ?? []) as unknown as T[];
  if (!rows.some((r) => (r.price ?? 0) > 0)) return rows;
  const { data: bought } = await supabase.from("point_purchases").select("shop_items (avatar_id, buddy_id)").eq("user_id", userId);
  const key = table === "avatars" ? "avatar_id" : "buddy_id";
  const owned = new Set(
    ((bought ?? []) as unknown as { shop_items: Record<string, number | null> | null }[]).flatMap((b) => (b.shop_items?.[key] ? [Number(b.shop_items[key])] : [])),
  );
  return rows.filter((r) => (r.price ?? 0) === 0 || owned.has(Number(r.id)));
}
