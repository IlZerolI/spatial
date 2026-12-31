import fs from 'fs';

const filePath = 'src/App.tsx';
let content = fs.readFileSync(filePath, 'utf-8');

// Completely replace the AnalysisPanel function with a minimal version
const startMarker = 'function AnalysisPanel() {';
const startIndex = content.indexOf(startMarker);

if (startIndex === -1) {
  console.log('AnalysisPanel not found');
  process.exit(1);
}

// Find the end of the function
let braceCount = 1;
let endIndex = startIndex + startMarker.length;

for (let i = endIndex; i < content.length; i++) {
  if (content[i] === '{') braceCount++;
  else if (content[i] === '}') braceCount--;
  
  if (braceCount === 0) {
    endIndex = i + 1;
    break;
  }
}

if (braceCount !== 0) {
  console.log('Could not find matching brace, count:', braceCount);
  process.exit(1);
}

console.log('Replacing AnalysisPanel from', startIndex, 'to', endIndex);

const newFunction = `function AnalysisPanel() {
  const { measurements } = useWorldStore();

  return (
    <div className="p-4 space-y-4">
      <div className="flex items-center justify-between">
        <h4 className="text-sm font-semibold text-spatial-text">Analysis Tools</h4>
      </div>

      <div className="pt-4 border-t border-spatial-border">
        <h4 className="text-sm font-semibold text-spatial-text mb-2">Measurements</h4>
        {measurements.length === 0 ? (
          <div className="text-center text-spatial-text-muted py-8">
            <Activity className="w-12 h-12 mx-auto mb-3 opacity-30" />
            <p className="text-sm">No measurements</p>
            <p className="text-xs mt-1">Use the ruler tool to measure</p>
          </div>
        ) : (
          <div className="space-y-2 max-h-[300px] overflow-auto">
            {measurements.map((m) => (
              <MeasurementCard key={m.id} measurement={m} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
`;

const newContent = content.slice(0, startIndex) + newFunction + content.slice(endIndex);
fs.writeFileSync(filePath, newContent, 'utf-8');
console.log('Replaced AnalysisPanel function completely');