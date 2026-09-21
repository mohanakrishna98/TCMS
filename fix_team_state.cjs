const fs = require('fs');
let content = fs.readFileSync('src/pages/Team.tsx', 'utf8');

const targetStr = `  const [inviteError, setInviteError] = useState('');`;
const replaceStr = `  const [inviteError, setInviteError] = useState('');
  const [confirmModal, setConfirmModal] = useState(false);`;

content = content.replace(targetStr, replaceStr);

content = content.replace(
  `  const { projects, releases } = useQA();\n  const { settings, updateSettings } = useSettings();\n  \n  const [confirmModal, setConfirmModal] = useState(false);`,
  `  const { projects, releases } = useQA();\n  const { settings, updateSettings } = useSettings();`
);

fs.writeFileSync('src/pages/Team.tsx', content);
