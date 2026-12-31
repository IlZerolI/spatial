import fs from 'fs';

const filePath = 'src/App.tsx';
let content = fs.readFileSync(filePath, 'utf-8');

// Remove all commented AnalysisPanel functions and duplicate functions
// Keep only one clean AnalysisPanel function

// First, remove all commented blocks related to AnalysisPanel
content = content.replace(/\/\/ \}\s*\n/g, '');
content = content.replace(/\/\/ function AnalysisPanel\(\) \{[\s\S]*?\/\/ \}\s*\n/g, '');

// Remove duplicate AnalysisPanel functions - keep only the first complete one
const firstAnalysisPanel = content.indexOf('function AnalysisPanel() {');
if (firstAnalysisPanel === -1) {
  console.log('No AnalysisPanel found');
  process.exit(1);
}

// Find the second AnalysisPanel
const secondAnalysisPanel = content.indexOf('function AnalysisPanel() {', firstAnalysisPanel + 1);
if (secondAnalysisPanel !== -1) {
  // Find the end of the first AnalysisPanel function
  let braceCount = 1;
  let firstEnd = firstAnalysisPanel + 25; // past "function AnalysisPanel() {"
  
  for (let i = firstEnd; i < content.length; i++) {
    if (content[i] === '{') braceCount++;
    else if (content[i] === '}') braceCount--;
    
    if (braceCount === 0) {
      firstEnd = i + 1;
      break;
    }
  }
  
  if (braceCount === 0) {
    // Remove everything from firstEnd to secondAnalysisPanel
    content = content.slice(0, firstEnd) + '\n\n' + content.slice(secondAnalysisPanel);
    console.log('Removed duplicate AnalysisPanel');
  }
}

// Also remove any remaining commented blocks
content = content.replace(/\/\/ \}\s*\n/g, '');
content = content.replace(/\/\/ function AnalysisPanel\(\) \{/g, '');

fs.writeFileSync(filePath, content, 'utf-8');
console.log('Cleaned up AnalysisPanel duplicates');