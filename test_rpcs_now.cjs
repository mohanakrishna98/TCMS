const { createClient } = require('@supabase/supabase-js');
const supabaseUrl = process.env.VITE_SUPABASE_URL || 'https://ppwfcuicpicebnzozhva.supabase.co';
const supabaseKey = process.env.VITE_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBwd2ZjdWljcGljZWJuem96aHZhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODgyOTY3NzcsImV4cCI6MjEwMzg3Mjc3N30.bsZpws7TH9EdlOqoSoxrp5M768xLd2TqUymTIeiauYo';
const supabase = createClient(supabaseUrl, supabaseKey);

async function test() {
  const dummyId = '00000000-0000-0000-0000-000000000000';
  const { error: e1 } = await supabase.rpc('delete_workspace_force', { workspace_id: dummyId });
  console.log("Workspace:", e1);
  const { error: e2 } = await supabase.rpc('delete_project_force', { project_id_to_delete: dummyId });
  console.log("Project:", e2);
  const { error: e3 } = await supabase.rpc('delete_release_force', { release_id_to_delete: dummyId });
  console.log("Release:", e3);
}
test();
