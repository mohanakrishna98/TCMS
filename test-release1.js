import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.VITE_SUPABASE_URL,
  process.env.VITE_SUPABASE_ANON_KEY
);

async function run() {
  console.log("Fetching releases...");
  const { data: releases, error: relError } = await supabase.from('releases').select('*');
  if (relError) {
    console.error("Error fetching releases:", relError);
    return;
  }
  
  console.log("Releases found:", releases.map(r => r.name));
  
  // Find a release, maybe "Release 1"
  const release1 = releases.find(r => r.name.toLowerCase().includes('release 1')) || releases[0];
  if (!release1) {
    console.log("No releases found.");
    return;
  }
  
  console.log(`Using release: ${release1.name} (${release1.id})`);
  
  const { data: testCases, error: tcError } = await supabase
    .from('testCases')
    .select('id, title')
    .eq('releaseId', release1.id)
    .limit(3);
    
  if (tcError) {
    console.error("Error fetching test cases:", tcError);
    return;
  }
  
  console.log(`Found ${testCases.length} test cases in this release.`);
  
  if (testCases.length > 0) {
    const idToDelete = testCases[0].id;
    console.log(`Attempting to delete test case: ${idToDelete} - ${testCases[0].title}`);
    
    const { error, count } = await supabase
      .from('testCases')
      .delete()
      .eq('id', idToDelete)
      .count({ count: 'exact' });
      
    console.log("Delete result - Error:", error?.message || "None", "| Count:", count);
  } else {
    console.log("No test cases to delete. I will create a dummy one and then delete it.");
    
    // Create dummy
    const { data: inserted, error: insErr } = await supabase.from('testCases').insert({
      releaseId: release1.id,
      suite: 'Test Suite',
      title: 'Automated Test Case for Deletion',
      description: 'Test',
      expectedResult: 'Test',
      priority: 'Low',
      status: 'Untested',
      updatedAt: new Date().toISOString()
    }).select().single();
    
    if (insErr) {
      console.log("Failed to insert dummy testcase:", insErr.message);
      return;
    }
    
    console.log("Inserted dummy test case with ID:", inserted.id);
    
    const { error: delErr, count: delCount } = await supabase
      .from('testCases')
      .delete()
      .eq('id', inserted.id)
      .count({ count: 'exact' });
      
    console.log("Delete dummy result - Error:", delErr?.message || "None", "| Count:", delCount);
  }
}

run();
