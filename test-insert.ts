import { createClient } from '@supabase/supabase-js';
const supabase = createClient('https://ppwfcuicpicebnzozhva.supabase.co', 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBwd2ZjdWljcGljZWJuem96aHZhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODgyOTY3NzcsImV4cCI6MjEwMzg3Mjc3N30.bsZpws7TH9EdlOqoSoxrp5M768xLd2TqUymTIeiauYo');
async function test() {
  const { data, error } = await supabase.from('testCases').select('*').limit(1);
  console.log("Existing Data:", data);
  if (error) console.error("Select Error:", error);
  
  const { error: insertError } = await supabase.from('testCases').update({ functionality: 'Test Func' }).eq('id', data?.[0]?.id || '');
  console.log("Update Error:", insertError);
}
test();
