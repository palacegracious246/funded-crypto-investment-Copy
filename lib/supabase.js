import { createClient } from "@supabase/supabase-js";

// Create the client only when application code actually uses it.
// This prevents Next.js from failing during static prerender merely because
// a page imports the Supabase module. Runtime use still requires both public
// environment variables to be configured for the deployment environment.
let client;

function getSupabaseClient() {
  if (client) return client;

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseKey) {
    throw new Error(
      "Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY for this deployment."
    );
  }

  client = createClient(supabaseUrl, supabaseKey);
  return client;
}

export const supabase = new Proxy(Object.create(null), {
  get(_target, property) {
    const instance = getSupabaseClient();
    const value = instance[property];
    return typeof value === "function" ? value.bind(instance) : value;
  },
});
