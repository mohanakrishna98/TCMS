const { createClient } = require('@supabase/supabase-js');
const supabaseUrl = process.env.VITE_SUPABASE_URL || 'https://ppwfcuicpicebnzozhva.supabase.co';
const supabaseKey = process.env.VITE_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBwd2ZjdWljcGljZWJuem96aHZhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODgyOTY3NzcsImV4cCI6MjEwMzg3Mjc3N30.bsZpws7TH9EdlOqoSoxrp5M768xLd2TqUymTIeiauYo';
const supabase = createClient(supabaseUrl, supabaseKey);

async function runDiagnostics() {
  console.log("--- STARTING RPC DIAGNOSTICS ---");

  // 1. Get a real team ID
  const { data: teams, error: teamErr } = await supabase.from('teams').select('id, name').limit(1);
  if (teamErr) {
    console.error("Failed to fetch teams:", teamErr);
    return;
  }
  
  const testId = (teams && teams.length > 0) ? teams[0].id : '123e4567-e89b-12d3-a456-426614174000';
  console.log("Testing with Team ID:", testId, teams && teams.length > 0 ? teams[0].name : "DUMMY");

  // 2. Test Workspace RPC
  console.log("\\nCalling delete_workspace_force...");
  const { data: res1, error: err1 } = await supabase.rpc('delete_workspace_force', { workspace_id: testId });
  console.log("Workspace RPC Result:", res1, "Error:", err1);

  // 3. Test Project RPC
  console.log("\\nCalling delete_project_force...");
  const { data: res2, error: err2 } = await supabase.rpc('delete_project_force', { project_id_to_delete: testId });
  console.log("Project RPC Result:", res2, "Error:", err2);

}

runDiagnostics();
