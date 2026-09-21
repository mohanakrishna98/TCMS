const fs = require('fs');
let content = fs.readFileSync('src/pages/TestCases.tsx', 'utf8');

content = content.replace(/import \{ Plus, Search, CheckCircle2, XCircle, AlertCircle, Edit2, Play, Trash2, Upload, Download, Image as ImageIcon \} from 'lucide-react';/, "import { Plus, Search, CheckCircle2, XCircle, AlertCircle, Edit2, Play, Trash2, Upload, Download, Filter, Image as ImageIcon } from 'lucide-react';");

fs.writeFileSync('src/pages/TestCases.tsx', content);
