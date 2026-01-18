
import { createClient } from '@supabase/supabase-js';

// Fungsi pendukung untuk mendapatkan environment variables di berbagai lingkungan (Vite/Vercel/Node)
const getEnv = (key: string): string | undefined => {
  // Cek Vite Environment (VITE_ prefix)
  // @ts-ignore
  if (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env[key]) {
    // @ts-ignore
    return import.meta.env[key];
  }
  // Cek Node/Process Environment
  if (typeof process !== 'undefined' && process.env && process.env[key]) {
    return process.env[key];
  }
  return undefined;
};

// URL dan Key default jika tidak ada di env (fallback ke project yang sudah dibuat)
const DEFAULT_URL = 'https://gyagoulumwbgzxsqsutt.supabase.co';
const DEFAULT_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imd5YWdvdWx1bXdiZ3p4c3FzdXR0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3Njg3NTE1MjcsImV4cCI6MjA4NDMyNzUyN30.raa8w8BYnjzd0vhMiZiEHWfCKea0c6eN2Ny4IP4sAmA';

const finalUrl = getEnv('VITE_SUPABASE_URL') || getEnv('SUPABASE_URL') || DEFAULT_URL;
const finalKey = getEnv('VITE_SUPABASE_ANON_KEY') || getEnv('SUPABASE_ANON_KEY') || DEFAULT_KEY;

export const supabase = createClient(finalUrl, finalKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true
  }
});
