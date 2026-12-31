import fs from 'fs';

const filePath = 'src/App.tsx';
let content = fs.readFileSync(filePath, 'utf-8');

// Remove the comment that might be causing issues
content = content.replace(/\{\/\* Conditional render \*\/\\}/g, '');

// Also remove the CameraBookmarks comment
content = content.replace(/\{\/\* <CameraBookmarks \/> \*\/\\}/g, '');

// Fix the map function closing - ensure it's )} not ))}
content = content.replace(/\)\}\)/g, ')}');

fs.writeFileSync(filePath, content, 'utf-8');
console.log('Fixed comments and map closing');