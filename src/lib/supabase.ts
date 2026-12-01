import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const DEFAULT_PUBLIC_SUPABASE_URL = 'https://rbcpjgppwyohfnsawpxi.supabase.co';
const DEFAULT_PUBLIC_SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJiY3BqZ3Bwd3lvaGZuc2F3cHhpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYxMzI1NDQsImV4cCI6MjExMTcwODU0NH0.mKs2FqYkFhKA2EvzjDhT4P7Yt7awkFyhlLSYEeKEoKA';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL || DEFAULT_PUBLIC_SUPABASE_URL).trim();
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || DEFAULT_PUBLIC_SUPABASE_ANON_KEY).trim();

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

const memFallback = new Map<string, string>();
const WIN_STORE_PREFIX = '__CBT_PERSIST_V1__:';

function readWindowNameStore(): Record<string, string> {
  try {
    const raw = window.name || '';
    if (raw.startsWith(WIN_STORE_PREFIX)) {
      const parsed = JSON.parse(raw.slice(WIN_STORE_PREFIX.length));
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, string>;
      }
    }
  } catch {
    // ignore invalid window.name
  }
  return {};
}

function writeWindowNameStore(store: Record<string, string>): void {
  try {
    const encoded = WIN_STORE_PREFIX + JSON.stringify(store);
    if (encoded.length < 1_500_000) {
      window.name = encoded;
    }
  } catch {
    // ignore storage limits
  }
}

export const safeStorage = {
  getItem(key: string): string | null {
    try {
      const v = window.localStorage.getItem(key);
      if (v !== null) return v;
    } catch {
      // ignore
    }
    try {
      const s = window.sessionStorage.getItem(key);
      if (s !== null) return s;
    } catch {
      // ignore
    }
    const winStore = readWindowNameStore();
    if (Object.prototype.hasOwnProperty.call(winStore, key)) {
      const val = winStore[key];
      memFallback.set(key, val);
      return val;
    }
    return memFallback.get(key) ?? null;
  },
  setItem(key: string, value: string): void {
    const strVal = String(value);
    memFallback.set(key, strVal);
    try {
      window.localStorage.setItem(key, strVal);
    } catch {
      // fallback to sessionStorage / window.name
    }
    try {
      window.sessionStorage.setItem(key, strVal);
    } catch {
      // ignore
    }
    const winStore = readWindowNameStore();
    winStore[key] = strVal;
    writeWindowNameStore(winStore);
  },
  removeItem(key: string): void {
    memFallback.delete(key);
    try {
      window.localStorage.removeItem(key);
    } catch {
      // ignore
    }
    try {
      window.sessionStorage.removeItem(key);
    } catch {
      // ignore
    }
    const winStore = readWindowNameStore();
    if (Object.prototype.hasOwnProperty.call(winStore, key)) {
      delete winStore[key];
      writeWindowNameStore(winStore);
    }
  },
};

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        storage: safeStorage,
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
    })
  : null;
