import { createClient } from '@supabase/supabase-js';
const supabaseUrl = 'https://ppwfcuicpicebnzozhva.supabase.co';
const supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBwd2ZjdWljcGljZWJuem96aHZhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODgyOTY3NzcsImV4cCI6MjEwMzg3Mjc3N30.bsZpws7TH9EdlOqoSoxrp5M768xLd2TqUymTIeiauYo';
const supabase = createClient(supabaseUrl, supabaseKey);

async function test() {
  const { data, error } = await supabase.from('testCases').select('id, displayId').limit(5);
  console.log("data length:", data ? data.length : 0);
  if (data && data.length > 0) {
    const idToDelete = data[0].id;
    console.log("Attempting to delete:", idToDelete);
    const { data: delData, error: delError } = await supabase.from('testCases').delete().eq('id', idToDelete);
    console.log("Delete result:", delData, delError);
  }
}
test();
