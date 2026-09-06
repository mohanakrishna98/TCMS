import { createClient } from '@supabase/supabase-js';
const supabase = createClient('https://ppwfcuicpicebnzozhva.supabase.co', 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBwd2ZjdWljcGljZWJuem96aHZhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODgyOTY3NzcsImV4cCI6MjEwMzg3Mjc3N30.bsZpws7TH9EdlOqoSoxrp5M768xLd2TqUymTIeiauYo');
async function test() {
  const { data, error } = await supabase.from('testCases').insert({
    releaseId: 'test',
    suite: 'test',
    title: 'test',
    description: 'test',
    expectedResult: 'test',
    priority: 'Medium',
    status: 'Untested'
  }).select();
  console.log("Insert Data:", data);
  if (error) console.error("Insert Error:", error);
}
test();
