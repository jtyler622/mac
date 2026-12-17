export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";

/** False until the Supabase project values are added to the environment. */
export const supabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_KEY);
