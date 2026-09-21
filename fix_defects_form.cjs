const fs = require('fs');
let content = fs.readFileSync('src/pages/Defects.tsx', 'utf8');

const formPayloadTarget = `                const payload = {
                  title: formData.get('title') as string,
                  description: formData.get('description') as string,
                  severity: formData.get('severity') as DefectSeverity,
                  priority: formData.get('priority') as any,
                  status: formData.get('status') as DefectStatus,
                  testCaseId: testCaseIdVal ? testCaseIdVal : null,
                  releaseId: releaseId || '', // Default to current release
                  imageUrls: modalImages,`;

const formPayloadReplacement = `                const payload = {
                  title: formData.get('title') as string,
                  functionality: formData.get('functionality') as string || '',
                  assignedTo: formData.get('assignedTo') as string || null,
                  description: formData.get('description') as string,
                  severity: formData.get('severity') as DefectSeverity,
                  priority: formData.get('priority') as any,
                  status: formData.get('status') as DefectStatus,
                  testCaseId: testCaseIdVal ? testCaseIdVal : null,
                  releaseId: releaseId || '', // Default to current release
                  imageUrls: modalImages,`;

content = content.replace(formPayloadTarget, formPayloadReplacement);

// Make sure inputs actually have names
content = content.replace(/onChange=\{\(e\) => setEditingDefect\(editingDefect \? \{ \.\.\.editingDefect, functionality: e.target.value \} : null\)\}/g, 'name="functionality" onChange={(e) => setEditingDefect(editingDefect ? { ...editingDefect, functionality: e.target.value } : null)}');
content = content.replace(/onChange=\{\(e\) => setEditingDefect\(editingDefect \? \{ \.\.\.editingDefect, assignedTo: e.target.value \} : null\)\}/g, 'name="assignedTo" onChange={(e) => setEditingDefect(editingDefect ? { ...editingDefect, assignedTo: e.target.value } : null)}');


fs.writeFileSync('src/pages/Defects.tsx', content);
