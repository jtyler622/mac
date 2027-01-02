import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { setupDone } from "@/lib/setup";
import { SUPABASE_KEY, SUPABASE_URL, supabaseConfigured } from "./config";

/**
 * Refreshes the visitor's Supabase session cookie on every request and reports
 * whether they are signed in. Used by src/proxy.ts.
 */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  if (!supabaseConfigured) return { response, userId: null as string | null, needsProfile: false, needsSetup: false };

  const supabase = createServerClient(SUPABASE_URL, SUPABASE_KEY, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  const { data } = await supabase.auth.getClaims();
  const userId = (data?.claims?.sub as string | undefined) ?? null;
  // Email sign-ups carry a birthday from the start; a Google sign-up gets one on /welcome.
  const meta = (data?.claims?.user_metadata ?? {}) as Record<string, unknown>;
  const needsProfile = Boolean(userId) && !meta.birthday;
  const needsSetup = Boolean(userId) && !setupDone(meta);
  return { response, userId, needsProfile, needsSetup };
}
