import { createBrowserClient } from "@supabase/ssr";
import { getSupabaseEnv } from "@/lib/supabase/config";

export function createSupabaseBrowserClient() {
  const { url, publishableKey, configured } = getSupabaseEnv();
  if (!configured) {
    return null;
  }
  return createBrowserClient(url, publishableKey);
}
