const { createClient } = require('@supabase/supabase-js');
const supabaseUrl = process.env.VITE_SUPABASE_URL || 'https://ppwfcuicpicebnzozhva.supabase.co';
const supabaseKey = process.env.VITE_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBwd2ZjdWljcGljZWJuem96aHZhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODgyOTY3NzcsImV4cCI6MjEwMzg3Mjc3N30.bsZpws7TH9EdlOqoSoxrp5M768xLd2TqUymTIeiauYo';

const supabase = createClient(supabaseUrl, supabaseKey);

async function checkCols() {
  let errs = [];
  errs.push((await supabase.from('defects').select('id, releaseId').limit(1)).error);
  errs.push((await supabase.from('testCases').select('id, releaseId').limit(1)).error);
  errs.push((await supabase.from('releases').select('id, projectId').limit(1)).error);
  errs.push((await supabase.from('projects').select('id, teamId').limit(1)).error);
  errs.push((await supabase.from('team_members').select('id, teamId').limit(1)).error);
  errs.push((await supabase.from('teams').select('id').limit(1)).error);
  console.log(errs);
}

checkCols();
