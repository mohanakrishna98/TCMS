const { createClient } = require('@supabase/supabase-js');
const supabaseUrl = process.env.VITE_SUPABASE_URL || 'https://ppwfcuicpicebnzozhva.supabase.co';
const supabaseKey = process.env.VITE_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBwd2ZjdWljcGljZWJuem96aHZhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODgyOTY3NzcsImV4cCI6MjEwMzg3Mjc3N30.bsZpws7TH9EdlOqoSoxrp5M768xLd2TqUymTIeiauYo';

const supabase = createClient(supabaseUrl, supabaseKey);

async function checkColumns() {
  let { data, error } = await supabase.from('projects').select('id, name, isArchived').limit(1);
  console.log("Projects table error:", error);
  let r = await supabase.from('releases').select('id, name, isArchived').limit(1);
  console.log("Releases table error:", r.error);
}

checkColumns();
