import { createClient } from '@supabase/supabase-js';
const supabase = createClient(
  process.env.VITE_SUPABASE_URL,
  process.env.VITE_SUPABASE_ANON_KEY
);
async function test() {
  const { data: inserted } = await supabase.from('testCases').insert({
    releaseId: '1e19484b-01ed-44ec-b850-2f96996bd391', // just hardcoding random uuid or valid
    suite: 'Test',
    title: 'Test',
    description: 'Test',
    expectedResult: 'Test',
    priority: 'Low',
    status: 'Untested',
    updatedAt: new Date().toISOString()
  }).select().single();
  
  if (inserted) {
    const res = await supabase.from('testCases').delete({ count: 'exact' }).eq('id', inserted.id);
    console.log("Delete result on owned row:", res);
  } else {
     const res2 = await supabase.from('testCases').delete({ count: 'exact' }).eq('id', '99999999-9999-9999-9999-999999999999');
     console.log("Delete result on non-existent row:", res2);
  }
}
test();
