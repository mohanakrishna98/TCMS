const { createClient } = require('@supabase/supabase-js');
const supabaseUrl = process.env.VITE_SUPABASE_URL || 'https://ppwfcuicpicebnzozhva.supabase.co';
const supabaseKey = process.env.VITE_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBwd2ZjdWljcGljZWJuem96aHZhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODgyOTY3NzcsImV4cCI6MjEwMzg3Mjc3N30.bsZpws7TH9EdlOqoSoxrp5M768xLd2TqUymTIeiauYo';
const supabase = createClient(supabaseUrl, supabaseKey);

async function check() {
  // Try to find a real project id to see if we can trigger the FK error
  const { data: projects } = await supabase.from('projects').select('id, teamId').limit(1);
  if (projects && projects.length > 0) {
     const projId = projects[0].id;
     console.log("Found project:", projId);
     const { error } = await supabase.from('projects').delete().eq('id', projId);
     console.log("Delete error:", error);
  } else {
     console.log("No projects found to test.");
  }
}
check();
