import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env ? import.meta.env.VITE_SUPABASE_URL : undefined;
const supabaseAnonKey = import.meta.env ? import.meta.env.VITE_SUPABASE_ANON_KEY : undefined;

/**
 * Validates that the provided URL is a syntactically valid HTTP/HTTPS endpoint
 * and not an unconfigured placeholder.
 */
function isValidSupabaseUrl(url: unknown): url is string {
  if (typeof url !== 'string' || !url.trim()) return false;
  if (url.includes('YOUR_SUPABASE_URL') || url.includes('your-project.supabase.co')) {
    return false;
  }
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Validates that the anon key is non-empty and not a dummy placeholder.
 */
function isValidSupabaseKey(key: unknown): key is string {
  if (typeof key !== 'string' || !key.trim()) return false;
  if (key.includes('YOUR_SUPABASE_ANON_KEY') || key.includes('your-anon-key')) {
    return false;
  }
  return key.trim().length > 15;
}

export const isSupabaseConfigured =
  isValidSupabaseUrl(supabaseUrl) && isValidSupabaseKey(supabaseAnonKey);

let client: SupabaseClient | null = null;

if (isSupabaseConfigured) {
  try {
    client = createClient(supabaseUrl as string, supabaseAnonKey as string, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
    console.info(
      `[CraftMitra] Supabase client initialized connected to: ${supabaseUrl}`,
    );
  } catch (error) {
    console.error('[CraftMitra] Error instantiating Supabase client:', error);
    client = null;
  }
} else {
  console.warn(
    '[CraftMitra] Supabase credentials (VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY) are missing or placeholder. Running in safe local prototype mode.',
  );
}

/**
 * Direct reference to the Supabase client instance (or null if unconfigured).
 */
export const supabase = client;

/**
 * Helper to get the current Supabase client with safety check.
 */
export function getSupabase(): SupabaseClient | null {
  return supabase;
}
