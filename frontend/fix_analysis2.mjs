import fs from 'fs';

const filePath = 'src/App.tsx';
let content = fs.readFileSync(filePath, 'utf-8');

const lines = content.split('\n');

// Find the first AnalysisPanel function end
let firstEnd = -1;
let braceCount = 0;
let inFirstFunction = false;

for (let i = 0; i < lines.length; i++) {
  const line = lines[i];
  if (line.includes('function AnalysisPanel() {')) {
    if (!inFirstFunction) {
      inFirstFunction = true;
    } else if (firstEnd === -1) {
      // This is the second function, we found it
      break;
    }
  }
  
  if (inFirstFunction) {
    for (const char of line) {
      if (char === '{') braceCount++;
      else if (char === '}') braceCount--;
    }
    
    if (braceCount === 0 && inFirstFunction && firstEnd === -1) {
      firstEnd = i;
    }
}

console.log('First AnalysisPanel ends at line:', firstEnd + 1);

// Now find the second function start
let secondStart = -1;
let foundFirst = false;

for (let i = 0; i < lines.length; i++) {
  if (lines[i].includes('function AnalysisPanel() {')) {
    if (!foundFirst) {
      foundFirst = true;
    } else {
      secondStart = i;
      break;
    }
  }
}

console.log('Second AnalysisPanel starts at line:', secondStart + 1);

if (secondStart !== -1 && firstEnd !== -1) {
  // Remove lines from secondStart to the end of that function
  let secondBraceCount = 1;
  let secondEnd = secondStart;
  
  for (let i = secondStart + 1; i < lines.length; i++) {
    for (const char of lines[i]) {
      if (char === '{') secondBraceCount++;
      else if (char === '}') secondBraceCount--;
    }
    
    if (secondBraceCount === 0) {
      secondEnd = i;
      break;
    }
  }
  
  console.log('Second AnalysisPanel ends at line:', secondEnd + 1);
  
  // Remove the duplicate
  lines.splice(secondStart, secondEnd - secondStart + 1);
  
  const newContent = lines.join('\n');
  fs.writeFileSync(filePath, newContent, 'utf-8');
  console.log('Removed duplicate AnalysisPanel');
} else {
  console.log('Could not find duplicate');
}