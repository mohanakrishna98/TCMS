import { createClient } from '@supabase/supabase-js';
const supabase = createClient(
  process.env.VITE_SUPABASE_URL,
  process.env.VITE_SUPABASE_ANON_KEY
);
async function test() {
  try {
    const res = await supabase
      .from('testCases')
      .delete({ count: 'exact' })
      .eq('id', '123');
    console.log("Result:", res);
  } catch(e) {
    console.error("Exception:", e.message);
  }
}
test();
