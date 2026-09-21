const { createClient } = require('@supabase/supabase-js');
const supabaseUrl = process.env.VITE_SUPABASE_URL || 'https://ppwfcuicpicebnzozhva.supabase.co';
const supabaseKey = process.env.VITE_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBwd2ZjdWljcGljZWJuem96aHZhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODgyOTY3NzcsImV4cCI6MjEwMzg3Mjc3N30.bsZpws7TH9EdlOqoSoxrp5M768xLd2TqUymTIeiauYo';
const supabase = createClient(supabaseUrl, supabaseKey);

async function test() {
  const { data: user } = await supabase.from('users').select('*').limit(1);
  console.log("Found user?", user);

  // Note: we can't fully authenticate as the user without their access token,
  // so any RPC call we make here is as an ANONYMOUS user.
  // The user in the browser will be authenticated.
}
test();
