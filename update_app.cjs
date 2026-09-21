const fs = require('fs');
let content = fs.readFileSync('src/App.tsx', 'utf8');

// Add import
content = content.replace("import Login from './pages/Login';", "import Login from './pages/Login';\nimport UpdatePassword from './pages/UpdatePassword';");

// Add route
content = content.replace('<Route path="/login" element={<Login />} />', '<Route path="/login" element={<Login />} />\n                <Route path="/update-password" element={<UpdatePassword />} />');

fs.writeFileSync('src/App.tsx', content);
