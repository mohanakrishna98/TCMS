const fs = require('fs');

let content = fs.readFileSync('src/components/Layout.tsx', 'utf8');
content = content.replace(
  /const startResizing = useCallback\(\(e\) => \{/,
  "const startResizing = useCallback((e: React.MouseEvent) => {"
);
content = content.replace(
  /const resize = useCallback\(\(e\) => \{/,
  "const resize = useCallback((e: MouseEvent) => {"
);
fs.writeFileSync('src/components/Layout.tsx', content);
