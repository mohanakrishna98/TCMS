const fs = require('fs');
let content = fs.readFileSync('src/pages/Team.tsx', 'utf8');

// Add import
content = content.replace(
  "import { supabase } from '../lib/supabase';",
  "import { supabase } from '../lib/supabase';\nimport ConfirmModal from '../components/ConfirmModal';"
);

// Add state
const stateReplacement = `  const { projects, releases } = useQA();
  const { settings, updateSettings } = useSettings();
  
  const [confirmModal, setConfirmModal] = useState(false);`;

content = content.replace(
  "  const { projects, releases } = useQA();\n  const { settings, updateSettings } = useSettings();",
  stateReplacement
);

// Replace button onClick
const oldButton = `                    <button 
                      onClick={() => {
                        if (window.confirm('Are you sure you want to permanently delete this workspace and ALL its projects, releases, and defects? This action cannot be undone.')) {
                          deleteTeam(activeTeam.id).catch(err => alert(err.message));
                        }
                      }}
                      className="flex items-center px-3 py-1.5 border border-red-200 rounded-md shadow-sm text-xs font-medium text-red-600 bg-red-50 hover:bg-red-100 transition-colors"
                    >
                      <Trash2 size={14} className="mr-1.5" />
                      Delete Workspace
                    </button>`;

const newButton = `                    <button 
                      onClick={() => setConfirmModal(true)}
                      className="flex items-center px-3 py-1.5 border border-red-200 rounded-md shadow-sm text-xs font-medium text-red-600 bg-red-50 hover:bg-red-100 transition-colors"
                    >
                      <Trash2 size={14} className="mr-1.5" />
                      Delete Workspace
                    </button>`;

content = content.replace(oldButton, newButton);

// Add modal at bottom
const modalJSX = `      </div>
      
      <ConfirmModal 
        isOpen={confirmModal}
        title="Delete Workspace"
        message="Are you sure you want to permanently delete this workspace and ALL its projects, releases, and defects? This action cannot be undone."
        confirmText="Delete Workspace"
        onConfirm={() => {
          setConfirmModal(false);
          deleteTeam(activeTeam.id).catch(err => alert(err.message));
        }}
        onCancel={() => setConfirmModal(false)}
      />
    </div>
  );
}`;

content = content.replace(
  /      <\/div>\n    <\/div>\n  \);\n\}/,
  modalJSX
);

fs.writeFileSync('src/pages/Team.tsx', content);
