const fs = require('fs');
let content = fs.readFileSync('src/pages/Settings.tsx', 'utf8');

// Add import
content = content.replace(
  "import { AppRole } from '../types';",
  "import { AppRole } from '../types';\nimport ConfirmModal from '../components/ConfirmModal';"
);

// Add state
const stateReplacement = `  // User Management State
  const [platformUsers, setPlatformUsers] = useState<any[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [userToDelete, setUserToDelete] = useState<string | null>(null);`;

content = content.replace(
  /  \/\/ User Management State\n  const \[platformUsers, setPlatformUsers\] = useState<any\[\]>\(\[\]\);\n  const \[loadingUsers, setLoadingUsers\] = useState\(false\);/,
  stateReplacement
);

// Replace handleDeleteUser
const handleDelReplacement = `  const handleDeleteUser = (userId: string) => {
    if (userId === profile?.uid) {
      alert("You cannot delete your own account from this view.");
      return;
    }
    setUserToDelete(userId);
  };

  const confirmDeleteUser = async () => {
    if (!userToDelete) return;
    try {
      const { error } = await supabase.rpc('delete_user_completely', { user_id_to_delete: userToDelete });
      if (error) {
         console.warn("RPC failed, falling back to public.users delete", error);
         const { error: fallbackError } = await supabase.from('users').delete().eq('id', userToDelete);
         if (fallbackError) throw fallbackError;
      }
      setPlatformUsers(prev => prev.filter(u => u.id !== userToDelete));
      setUserToDelete(null);
    } catch (err: any) {
      alert("Failed to delete user: " + err.message);
      setUserToDelete(null);
    }
  };`;

content = content.replace(
  /  const handleDeleteUser = async \(userId: string\) => \{[\s\S]*?\}\n  \};/,
  handleDelReplacement
);

// Add modal at bottom
const modalJSX = `      </div>

      <ConfirmModal 
        isOpen={!!userToDelete}
        title="Permanently Remove User"
        message="Are you sure you want to permanently remove this user from the platform? This will revoke all their access globally."
        confirmText="Remove User"
        onConfirm={confirmDeleteUser}
        onCancel={() => setUserToDelete(null)}
      />
    </div>
  );
}`;

content = content.replace(
  /      <\/div>\n    <\/div>\n  \);\n\}/,
  modalJSX
);

fs.writeFileSync('src/pages/Settings.tsx', content);
