const fs = require('fs');
const content = fs.readFileSync('src/context/AuthContext.tsx', 'utf8');
let newContent = content.replace(
  "refreshProfile: () => Promise<void>;\n}",
  "refreshProfile: () => Promise<void>;\n  resetPassword: (email: string) => Promise<void>;\n  updatePassword: (password: string) => Promise<void>;\n}"
);

newContent = newContent.replace(
  "const signOut = async () => {",
  `const resetPassword = async (email: string) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: window.location.origin + '/update-password',
    });
    if (error) throw error;
  };

  const updatePassword = async (password: string) => {
    const { error } = await supabase.auth.updateUser({ password });
    if (error) throw error;
  };

  const signOut = async () => {`
);

newContent = newContent.replace(
  "refreshProfile, error }}>",
  "refreshProfile, resetPassword, updatePassword, error }}>"
);

fs.writeFileSync('src/context/AuthContext.tsx', newContent);
