const fs = require('fs');
let content = fs.readFileSync('src/context/SettingsContext.tsx', 'utf8');

content = content.replace(
  /try \{\s*await supabase\.from\('settings'\)\.upsert\(\{ type: 'global', data: newSettings \}, \{ onConflict: 'type' \}\);\s*\} catch \(err\) \{/g,
  `try {
      const { error } = await supabase.from('settings').upsert({ type: 'global', data: newSettings }, { onConflict: 'type' });
      if (error) {
         console.error("Supabase error updating settings:", error);
         alert("Failed to update settings in database: " + error.message + "\\n\\nPlease make sure the 'settings' table exists and has RLS policies allowing updates.");
      }
    } catch (err) {`
);

fs.writeFileSync('src/context/SettingsContext.tsx', content);
console.log("Fixed settings error handling");
