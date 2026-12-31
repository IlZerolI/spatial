import fs from 'fs';

const filePath = 'src/App.tsx';
let content = fs.readFileSync(filePath, 'utf-8');

// Find the second "function AnalysisPanel() {" 
const firstPanel = content.indexOf('function AnalysisPanel() {');
const secondPanel = content.indexOf('function AnalysisPanel() {', firstPanel + 1);

console.log('First panel at:', firstPanel);
console.log('Second panel at:', secondPanel);

if (secondPanel !== -1) {
  // Find the end of the second panel function
  let braceCount = 1;
  let secondEnd = secondPanel + 25;
  
  for (let i = secondEnd; i < content.length; i++) {
    if (content[i] === '{') braceCount++;
    else if (content[i] === '}') braceCount--;
    
    if (braceCount === 0) {
      secondEnd = i + 1;
      break;
    }
  }
  
  console.log('Second panel ends at:', secondEnd);
  
  if (braceCount === 0) {
    // Remove the second panel
    content = content.slice(0, secondPanel) + content.slice(secondEnd);
    console.log('Removed second AnalysisPanel');
  } else {
    console.log('Could not find end of second panel, braceCount:', braceCount);
  }
}

// Also clean up any remaining commented lines
content = content.replace(/\/\/ \}\s*\n/g, '');
content = content.replace(/\/\/ function AnalysisPanel\(\) \{/g, '');

// Remove any empty function declarations that might be left
content = content.replace(/function AnalysisPanel\(\) \{\s*\}\s*\n/g, '');

fs.writeFileSync(filePath, content, 'utf-8');
console.log('Done');