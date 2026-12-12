import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabasePublishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

if (!supabaseUrl || !supabasePublishableKey) {
  console.error('Environment variables:', {
    VITE_SUPABASE_URL: supabaseUrl,
    VITE_SUPABASE_PUBLISHABLE_KEY: supabasePublishableKey ? 'present' : 'missing',
  });
  throw new Error('Missing Supabase environment variables. Please ensure VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY are set in your .env file and restart the dev server.');
}

export { supabasePublishableKey };
// Pinned so sessions survive the switch from the project URL to the auth.univia.help
// custom domain. supabase-js derives the default key from the URL's first host label,
// so without this every signed-in user and guest would be signed out by the switch.
const AUTH_STORAGE_KEY = 'sb-idbjyjduwsmecsuxsggj-auth-token';

export const supabase = createClient(supabaseUrl, supabasePublishableKey, {
  auth: { storageKey: AUTH_STORAGE_KEY },
});
