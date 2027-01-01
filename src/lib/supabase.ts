import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || 'https://ppwfcuicpicebnzozhva.supabase.co';
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBwd2ZjdWljcGljZWJuem96aHZhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODgyOTY3NzcsImV4cCI6MjEwMzg3Mjc3N30.bsZpws7TH9EdlOqoSoxrp5M768xLd2TqUymTIeiauYo';

export const supabase = createClient(supabaseUrl, supabaseKey);

/**
 * Checks a password without touching the current sign-in. Signing in again would
 * undo the two-step code, and the person would have to enter a new one.
 */
export async function checkPassword(email: string, password: string) {
  const client = createClient(supabaseUrl, supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'password-check' }
  });
  const result = await client.auth.signInWithPassword({ email, password });
  if (result.data.session) await client.auth.signOut({ scope: 'local' });
  return result;
}
