const { createClient } = require('@supabase/supabase-js');
const supabaseUrl = process.env.VITE_SUPABASE_URL || 'https://ppwfcuicpicebnzozhva.supabase.co';
const supabaseKey = process.env.VITE_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBwd2ZjdWljcGljZWJuem96aHZhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODgyOTY3NzcsImV4cCI6MjEwMzg3Mjc3N30.bsZpws7TH9EdlOqoSoxrp5M768xLd2TqUymTIeiauYo';
const supabase = createClient(supabaseUrl, supabaseKey);

async function check() {
  const { data, error } = await supabase.from('projects').select('*').limit(1);
  console.log("Projects:", Object.keys(data?.[0] || {}), error);

  const { data: tm, error: tmErr } = await supabase.from('team_members').select('*').limit(1);
  console.log("Team Members:", Object.keys(tm?.[0] || {}), tmErr);
}
check();
