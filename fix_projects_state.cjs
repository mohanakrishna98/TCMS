const fs = require('fs');

let content = fs.readFileSync('src/pages/Projects.tsx', 'utf8');

const targetStr = `  const [expandedProjects, setExpandedProjects] = useState<Set<string>>(new Set());`;
const replaceStr = `  const [expandedProjects, setExpandedProjects] = useState<Set<string>>(new Set());
  const [confirmModal, setConfirmModal] = useState<{isOpen: boolean, type: 'project' | 'release' | null, id: string | null, title: string, message: string}>({
    isOpen: false, type: null, id: null, title: '', message: ''
  });`;

content = content.replace(targetStr, replaceStr);

// Let's also check if we need to remove the broken one we injected earlier
content = content.replace(
  `  const { activeTeam } = useWorkspace();\n  const { settings } = useSettings();\n\n  const [confirmModal, setConfirmModal] = useState<{isOpen: boolean, type: 'project' | 'release' | null, id: string | null, title: string, message: string}>({\n    isOpen: false, type: null, id: null, title: '', message: ''\n  });`,
  `  const { activeTeam } = useWorkspace();\n  const { settings } = useSettings();`
);

fs.writeFileSync('src/pages/Projects.tsx', content);
