import { createClient, type SupabaseClient } from '@supabase/supabase-js';

function normalizeSupabaseUrl(raw: string): string {
  return raw
    .trim()
    .replace(/\/rest\/v1\/?$/i, '')
    .replace(/\/+$/, '');
}

let cachedClient: SupabaseClient | null = null;
let resolvedUrl = normalizeSupabaseUrl(import.meta.env.VITE_SUPABASE_URL || '');
let resolvedAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();
let configLoaded = Boolean(resolvedUrl && resolvedAnonKey);

export function isSupabaseConfigured(): boolean {
  return Boolean(resolvedUrl && resolvedAnonKey);
}

export function getSupabaseClient(): SupabaseClient | null {
  if (!resolvedUrl || !resolvedAnonKey) {
    return null;
  }
  if (!cachedClient) {
    cachedClient = createClient(resolvedUrl, resolvedAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
      realtime: {
        params: {
          eventsPerSecond: 10,
        },
      },
    });
  }
  return cachedClient;
}

export async function initializeSupabase(): Promise<{
  configured: boolean;
  client: SupabaseClient | null;
}> {
  if (!configLoaded) {
    try {
      const res = await fetch('/api/config');
      if (res.ok) {
        const data = (await res.json()) as {
          supabaseUrl?: string;
          supabaseAnonKey?: string;
        };
        if (data.supabaseUrl && data.supabaseAnonKey) {
          resolvedUrl = normalizeSupabaseUrl(data.supabaseUrl);
          resolvedAnonKey = data.supabaseAnonKey.trim();
        }
      }
    } catch {
      // Ignore network fetch error when running static/offline
    } finally {
      configLoaded = true;
    }
  }

  const client = getSupabaseClient();
  return {
    configured: Boolean(client),
    client,
  };
}
