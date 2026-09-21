const fs = require('fs');

let content = fs.readFileSync('src/pages/Projects.tsx', 'utf8');

// Add import
content = content.replace(
  "import { useSettings } from '../context/SettingsContext';",
  "import { useSettings } from '../context/SettingsContext';\nimport ConfirmModal from '../components/ConfirmModal';"
);

// Add state
const stateReplacement = `  const { activeTeam } = useWorkspace();
  const { settings } = useSettings();

  const [confirmModal, setConfirmModal] = useState<{isOpen: boolean, type: 'project' | 'release' | null, id: string | null, title: string, message: string}>({
    isOpen: false, type: null, id: null, title: '', message: ''
  });`;

content = content.replace(
  "  const { activeTeam } = useWorkspace();\n  const { settings } = useSettings();",
  stateReplacement
);

// Replace delete handlers
const handlersReplacement = `  const handleDeleteProject = (id: string) => {
    setConfirmModal({
      isOpen: true,
      type: 'project',
      id: id,
      title: 'Delete Project',
      message: 'Are you sure you want to completely delete this project? All associated releases, test cases, and defects will be permanently destroyed.'
    });
  };

  const handleDeleteRelease = (id: string) => {
    setConfirmModal({
      isOpen: true,
      type: 'release',
      id: id,
      title: 'Delete Release',
      message: 'Are you sure you want to completely delete this release? All associated test cases and defects will be permanently destroyed.'
    });
  };

  const confirmDelete = async () => {
    if (!confirmModal.id) return;
    try {
      if (confirmModal.type === 'project') {
        await deleteProject(confirmModal.id);
      } else if (confirmModal.type === 'release') {
        await deleteRelease(confirmModal.id);
      }
      setConfirmModal({ isOpen: false, type: null, id: null, title: '', message: '' });
    } catch (err: any) {
      alert('Failed to delete: ' + err.message);
      setConfirmModal({ isOpen: false, type: null, id: null, title: '', message: '' });
    }
  };`;

content = content.replace(
  /  const handleDeleteProject = async \(id: string\) => \{[\s\S]*?\}\n  \};\n\n  const handleDeleteRelease = async \(id: string\) => \{[\s\S]*?\}\n  \};/,
  handlersReplacement
);

// Add the modal to the bottom of the return statement
content = content.replace(
  /    <\/div>\n  \);\n\}/,
  `      <ConfirmModal 
        isOpen={confirmModal.isOpen}
        title={confirmModal.title}
        message={confirmModal.message}
        confirmText="Delete Permanently"
        onConfirm={confirmDelete}
        onCancel={() => setConfirmModal({ isOpen: false, type: null, id: null, title: '', message: '' })}
      />
    </div>
  );
}`
);

fs.writeFileSync('src/pages/Projects.tsx', content);
