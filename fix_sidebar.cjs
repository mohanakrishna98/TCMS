const fs = require('fs');

let content = fs.readFileSync('src/components/Layout.tsx', 'utf8');

content = content.replace(
  "import React, { useState } from 'react';",
  "import React, { useState, useEffect, useCallback } from 'react';"
);

const stateAndHooks = `  const { user, profile, signOut } = useAuth();
  const { settings } = useSettings();
  const { teams, rlsError } = useWorkspace();

  const [sidebarWidth, setSidebarWidth] = useState(() => {
    const savedWidth = localStorage.getItem('sidebarWidth');
    return savedWidth ? parseInt(savedWidth, 10) : 256;
  });
  const [isResizing, setIsResizing] = useState(false);

  const startResizing = useCallback((e) => {
    e.preventDefault();
    setIsResizing(true);
  }, []);

  const stopResizing = useCallback(() => {
    if (isResizing) {
      setIsResizing(false);
      localStorage.setItem('sidebarWidth', sidebarWidth.toString());
    }
  }, [isResizing, sidebarWidth]);

  const resize = useCallback((e) => {
    if (isResizing) {
      const newWidth = Math.max(200, Math.min(e.clientX, 800));
      setSidebarWidth(newWidth);
    }
  }, [isResizing]);

  useEffect(() => {
    if (isResizing) {
      window.addEventListener("mousemove", resize);
      window.addEventListener("mouseup", stopResizing);
    }
    return () => {
      window.removeEventListener("mousemove", resize);
      window.removeEventListener("mouseup", stopResizing);
    };
  }, [isResizing, resize, stopResizing]);`;

content = content.replace(
  /  const \{ user, profile, signOut \} = useAuth\(\);\n  const \{ settings \} = useSettings\(\);\n  const \{ teams, rlsError \} = useWorkspace\(\);/,
  stateAndHooks
);

const asideReplacement = `    <div className="flex h-screen bg-slate-50 text-slate-800 font-sans" style={{ cursor: isResizing ? 'col-resize' : 'default', userSelect: isResizing ? 'none' : 'auto' }}>
      {/* Sidebar */}
      <aside 
        style={{ width: \`\${sidebarWidth}px\` }}
        className="bg-slate-900 flex flex-col py-6 px-4 relative flex-shrink-0 transition-none"
      >
        <div 
          className="absolute top-0 right-0 w-2 h-full cursor-col-resize hover:bg-blue-500/50 active:bg-blue-500 z-10"
          style={{ marginRight: '-1px' }}
          onMouseDown={startResizing}
        />`;

content = content.replace(
  /    <div className="flex h-screen bg-slate-50 text-slate-800 font-sans">\n      \{\/\* Sidebar \*\/}\n      <aside className="w-64 bg-slate-900 flex flex-col py-6 px-4">/,
  asideReplacement
);

fs.writeFileSync('src/components/Layout.tsx', content);
console.log("Layout.tsx updated");
