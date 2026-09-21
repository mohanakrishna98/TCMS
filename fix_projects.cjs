const fs = require('fs');
let content = fs.readFileSync('src/pages/Projects.tsx', 'utf8');

content = content.replace(
  "    if (confirm('Are you sure you want to delete this project? All associated releases will remain but become orphaned.')) {\n      await deleteProject(id);\n    }",
  "    if (confirm('Are you sure you want to completely delete this project? All associated releases, test cases, and defects will be permanently destroyed.')) {\n      try {\n        await deleteProject(id);\n      } catch (err: any) {\n        alert('Failed to delete project: ' + err.message);\n      }\n    }"
);

content = content.replace(
  "    if (confirm('Are you sure you want to delete this release?')) {\n      await deleteRelease(id);\n    }",
  "    if (confirm('Are you sure you want to completely delete this release? All associated test cases and defects will be permanently destroyed.')) {\n      try {\n        await deleteRelease(id);\n      } catch (err: any) {\n        alert('Failed to delete release: ' + err.message);\n      }\n    }"
);

fs.writeFileSync('src/pages/Projects.tsx', content);
