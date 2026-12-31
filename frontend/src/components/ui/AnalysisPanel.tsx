import { useState, useMemo, useCallback } from 'react';
import { clsx } from 'clsx';
import { 
  Mountain, Sun, Layers, Grid, Maximize2, Minimize2,
  Download, Upload, Settings, Eye, EyeOff,
  ChevronRight, ChevronLeft, RefreshCw, AlertTriangle
} from 'lucide-react';
import { Button } from './Button';
import { Panel, CollapsibleSection } from './Panel';
import { useWorldStore } from '../../stores/worldStore';

export function AnalysisPanel() {
  const { 
    terrainExaggeration, visualizationMode, preferences,
    setTerrainExaggeration, setVisualizationMode
  } = useWorldStore();
  
  const [activeTab, setActiveTab] = useState<'terrain' | 'analysis' | 'export'>('terrain');
  const [slopeVisible, setSlopeVisible] = useState(false);
  const [aspectVisible, setAspectVisible] = useState(false);
  const [hillshadeVisible, setHillshadeVisible] = useState(false);
  const [contoursVisible, setContoursVisible] = useState(false);
  const [contourInterval, setContourInterval] = useState(100); // meters
  const [slopeUnits, setSlopeUnits] = useState<'degrees' | 'percent'>('degrees');
  const [colorScheme, setColorScheme] = useState<'classic' | 'viridis' | 'plasma' | 'custom'>('classic');
  const [analysisResolution, setAnalysisResolution] = useState(256);
  const [isProcessing, setIsProcessing] = useState(false);
  const [lastAnalysis, setLastAnalysis] = useState<string | null>(null);

  const tabs = [
    { id: 'terrain', icon: Mountain, label: 'Terrain' },
    { id: 'analysis', icon: Grid, label: 'Analysis' },
    { id: 'export', icon: Download, label: 'Export' },
  ];

  const runAnalysis = useCallback(async (type: string) => {
    setIsProcessing(true);
    // Simulate analysis computation
    await new Promise(resolve => setTimeout(resolve, 1000));
    setLastAnalysis(new Date().toLocaleTimeString());
    setIsProcessing(false);
  }, []);

  return (
    <Panel title="Terrain Analysis" icon={<Mountain className="w-4 h-4" />}>
      <div className="space-y-4">
        {/* Tab bar */}
        <div className="flex border-b border-spatial-border">
          {tabs.map(tab => (
            <Button
              key={tab.id}
              variant={activeTab === tab.id ? 'primary' : 'ghost'}
              size="sm"
              className="flex-1 py-2 flex items-center justify-center gap-1"
              onClick={() => setActiveTab(tab.id as typeof activeTab)}
            >
              <tab.icon className="w-4 h-4" />
              <span className="hidden sm:inline">{tab.label}</span>
            </Button>
          ))}
        </div>

        <div className="space-y-4">
          {activeTab === 'terrain' && (
            <TerrainVisualizationPanel
              slopeVisible={slopeVisible}
              setSlopeVisible={setSlopeVisible}
              aspectVisible={aspectVisible}
              setAspectVisible={setAspectVisible}
              hillshadeVisible={hillshadeVisible}
              setHillshadeVisible={setHillshadeVisible}
              contoursVisible={contoursVisible}
              setContoursVisible={setContoursVisible}
              contourInterval={contourInterval}
              setContourInterval={setContourInterval}
              slopeUnits={slopeUnits}
              setSlopeUnits={setSlopeUnits}
              colorScheme={colorScheme}
              setColorScheme={setColorScheme}
              analysisResolution={analysisResolution}
              setAnalysisResolution={setAnalysisResolution}
              runAnalysis={runAnalysis}
              isProcessing={isProcessing}
              lastAnalysis={lastAnalysis}
            />
          )}

          {activeTab === 'analysis' && (
            <TerrainAnalysisPanel
              runAnalysis={runAnalysis}
              isProcessing={isProcessing}
              lastAnalysis={lastAnalysis}
            />
          )}

          {activeTab === 'export' && (
            <ExportPanel />
          )}
        </div>
      </div>
    </Panel>
  );
}

function TerrainVisualizationPanel({
  slopeVisible, setSlopeVisible,
  aspectVisible, setAspectVisible,
  hillshadeVisible, setHillshadeVisible,
  contoursVisible, setContoursVisible,
  contourInterval, setContourInterval,
  slopeUnits, setSlopeUnits,
  colorScheme, setColorScheme,
  analysisResolution, setAnalysisResolution,
  runAnalysis, isProcessing, lastAnalysis
}: any) {
  return (
    <div className="space-y-4">
      {/* Terrain Layers */}
      <CollapsibleSection title="Terrain Layers" defaultOpen={true}>
        <div className="space-y-3 pt-1">
          <LayerToggle
            label="Slope"
            icon={<Mountain className="w-4 h-4" />}
            active={slopeVisible}
            onToggle={setSlopeVisible}
            options={
              <div className="ml-8 mt-2 space-y-2">
                <div>
                  <label className="text-xs text-spatial-text-secondary mb-1 block">Units</label>
                  <select
                    value={slopeUnits}
                    onChange={(e) => setSlopeUnits(e.target.value as 'degrees' | 'percent')}
                    className="spatial-select w-full max-w-xs"
                  >
                    <option value="degrees">Degrees</option>
                    <option value="percent">Percent</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs text-spatial-text-secondary mb-1 block">Color Scheme</label>
                  <select
                    value={colorScheme}
                    onChange={(e) => setColorScheme(e.target.value as any)}
                    className="spatial-select w-full max-w-xs"
                  >
                    <option value="classic">Classic (Green-Red)</option>
                    <option value="viridis">Viridis</option>
                    <option value="plasma">Plasma</option>
                    <option value="inferno">Inferno</option>
                  </select>
                </div>
              </div>
            }
          />
          
          <LayerToggle
            label="Aspect"
            icon={<Sun className="w-4 h-4" />}
            active={aspectVisible}
            onToggle={setAspectVisible}
            options={
              <div className="ml-8 mt-2 space-y-2">
                <div>
                  <label className="text-xs text-spatial-text-secondary mb-1 block">Color Scheme</label>
                  <select
                    value={colorScheme}
                    onChange={(e) => setColorScheme(e.target.value as any)}
                    className="spatial-select w-full max-w-xs"
                  >
                    <option value="classic">Classic (Circular)</option>
                    <option value="viridis">Viridis</option>
                    <option value="twilight">Twilight</option>
                  </select>
                </div>
              </div>
            }
          />
          
          <LayerToggle
            label="Hillshade"
            icon={<Mountain className="w-4 h-4" />}
            active={hillshadeVisible}
            onToggle={setHillshadeVisible}
            options={
              <div className="ml-8 mt-2 space-y-2">
                <div>
                  <label className="text-xs text-spatial-text-secondary mb-1 block">Azimuth</label>
                  <input type="range" min="0" max="360" step="15" value={315} className="w-full" />
                </div>
                <div>
                  <label className="text-xs text-spatial-text-secondary mb-1 block">Altitude</label>
                  <input type="range" min="10" max="90" step="5" value={45} className="w-full" />
                </div>
                <div>
                  <label className="text-xs text-spatial-text-secondary mb-1 block">Z-Factor</label>
                  <input type="range" min="0.1" max="5" step="0.1" value={1} className="w-full" />
                </div>
              </div>
            }
          />
          
          <LayerToggle
            label="Contours"
            icon={<Grid className="w-4 h-4" />}
            active={contoursVisible}
            onToggle={setContoursVisible}
            options={
              <div className="ml-8 mt-2 space-y-2">
                <div>
                  <label className="flex justify-between text-xs text-spatial-text-secondary mb-1">
                    <span>Interval</span>
                    <span className="font-mono text-spatial-text">{contourInterval}m</span>
                  </label>
                  <input
                    type="range"
                    min="10"
                    max="500"
                    step="10"
                    value={contourInterval}
                    onChange={(e) => setContourInterval(Number(e.target.value))}
                    className="w-full"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <label className="text-xs text-spatial-text-secondary">Major</label>
                  <input type="number" value={5} min="1" step="1" className="spatial-input text-xs" />
                  <label className="text-xs text-spatial-text-secondary">Minor</label>
                  <input type="number" value={1} min="1" step="1" className="spatial-input text-xs" />
                </div>
                <div>
                  <label className="text-xs text-spatial-text-secondary mb-1 block">Line Style</label>
                  <select className="spatial-select w-full max-w-xs">
                    <option>Solid</option>
                    <option>Dashed</option>
                    <option>Dotted</option>
                  </select>
                </div>
              </div>
            }
          />
        </div>
      </CollapsibleSection>

      {/* Elevation Profile Tool */}
      <CollapsibleSection title="Elevation Profile Tool" defaultOpen={false}>
        <div className="pt-1 space-y-3">
          <p className="text-sm text-spatial-text-secondary">
            Click two points on the map to generate an elevation profile between them.
          </p>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" size="sm" className="col-span-2" onClick={() => { /* activate profile tool */ }}>
              <Maximize2 className="w-4 h-4 mr-1" /> Draw Profile Line
            </Button>
          </div>
          <div className="text-xs text-spatial-text-secondary">
            Samples: <input type="number" value={100} min={10} max={1000} step={10} className="spatial-input text-xs w-16 inline-block" /> 
            Units: <select className="spatial-select text-xs w-20 inline-block ml-2"><option>Metric</option><option>Imperial</option></select>
          </div>
        </div>
      </CollapsibleSection>

      {/* Settings */}
      <CollapsibleSection title="Analysis Settings" defaultOpen={false}>
        <div className="pt-1 space-y-3">
          <div>
            <label className="flex justify-between text-xs text-spatial-text-secondary mb-1">
              <span>Analysis Resolution</span>
              <span className="font-mono text-spatial-text">{analysisResolution}×{analysisResolution}</span>
            </label>
            <input
              type="range"
              min={64}
              max={1024}
              step={64}
              value={analysisResolution}
              onChange={(e) => setAnalysisResolution(Number(e.target.value))}
              className="w-full"
            />
            <p className="text-xs text-spatial-text-muted">Higher resolution = more detail but slower processing</p>
          </div>
          
          <div>
            <label className="text-xs text-spatial-text-secondary mb-1 block">Interpolation Method</label>
            <select className="spatial-select w-full max-w-xs">
              <option>Bilinear</option>
              <option>Bicubic</option>
              <option>Nearest Neighbor</option>
              <option>Kriging (experimental)</option>
            </select>
          </div>
          
          <Button variant="secondary" size="sm" className="w-full" onClick={() => runAnalysis('full')}>
            {isProcessing ? (
              <>
                <svg className="animate-spin h-4 w-4 mr-1" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" fill="none"/><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"/></svg>
                Processing...
              </>
            ) : (
              <>
                <RefreshCw className="w-4 h-4 mr-1" /> Run Full Analysis
              </>
            )}
            {lastAnalysis && (
              <p className="text-xs text-spatial-text-muted text-center">Last run: {lastAnalysis}</p>
            )}
          </Button>
        </div>
      </CollapsibleSection>
    </div>
  );
}

function LayerToggle({ label, icon, active, onToggle, options }: any) {
  return (
    <div className="border border-spatial-border rounded-lg overflow-hidden">
      <button
        onClick={() => onToggle(!active)}
        className="w-full flex items-center gap-3 p-3 hover:bg-spatial-bg-tertiary transition-colors"
      >
        <span className={clsx('w-8 h-8 flex items-center justify-center rounded', active ? 'bg-spatial-accent-dim text-spatial-accent' : 'bg-spatial-bg-tertiary text-spatial-text')}>
          {icon}
        </span>
        <span className="flex-1 text-left font-medium text-spatial-text">{label}</span>
        <input
          type="checkbox"
          checked={active}
          onChange={(e) => onToggle(e.target.checked)}
          className="w-5 h-5 accent-spatial-accent rounded border-spatial-border bg-spatial-bg-tertiary"
        />
      </button>
      {active && (
        <div className="border-t border-spatial-border bg-spatial-bg-tertiary/50 p-3 animate-slide-down">
          {options}
        </div>
      )}
    </div>
  );
}

function TerrainAnalysisPanel({ runAnalysis, isProcessing, lastAnalysis }: any) {
  return (
    <div className="space-y-4">
      <CollapsibleSection title="Slope Analysis" defaultOpen={true}>
        <div className="pt-1 space-y-3">
          <Button variant="secondary" size="sm" className="w-full" onClick={() => runAnalysis('slope')}>
            {isProcessing ? 'Computing...' : 'Compute Slope Map'}
          </Button>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="p-2 bg-spatial-bg-tertiary rounded">
              <p className="font-medium text-spatial-text-secondary">Min Slope</p>
              <p className="font-mono text-spatial-text">0°</p>
            </div>
            <div className="p-2 bg-spatial-bg-tertiary rounded">
              <p className="font-medium text-spatial-text-secondary">Max Slope</p>
              <p className="font-mono text-spatial-text">45°</p>
            </div>
            <div className="p-2 bg-spatial-bg-tertiary rounded">
              <p className="font-medium text-spatial-text-secondary">Mean Slope</p>
              <p className="font-mono text-spatial-text">12.3°</p>
            </div>
            <div className="p-2 bg-spatial-bg-tertiary rounded">
              <p className="font-medium text-spatial-text-secondary">Std Dev</p>
              <p className="font-mono text-spatial-text">8.7°</p>
            </div>
          </div>
          <div className="p-2 bg-spatial-warning/10 border border-spatial-warning/30 rounded">
            <p className="text-xs text-spatial-warning flex items-center gap-1">
              <AlertTriangle className="w-3 h-3" /> Steep slopes (&gt;30°) cover 12% of area
            </p>
          </div>
        </div>
      </CollapsibleSection>

      <CollapsibleSection title="Aspect Analysis" defaultOpen={false}>
        <div className="pt-1 space-y-3">
          <Button variant="secondary" size="sm" className="w-full" onClick={() => runAnalysis('aspect')}>
            Compute Aspect Map
          </Button>
          <div className="p-2 bg-spatial-bg-tertiary rounded">
            <p className="text-xs text-spatial-text-secondary mb-2">Aspect Distribution</p>
            <div className="grid grid-cols-4 gap-1">
              {['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'].map((dir, i) => (
                <div key={dir} className="text-center p-1 bg-spatial-bg rounded">
                  <p className="text-xs text-spatial-text-secondary">{dir}</p>
                  <p className="font-mono text-spatial-text">{Math.floor(Math.random() * 20)}%</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </CollapsibleSection>

      <CollapsibleSection title="Visibility Analysis" defaultOpen={false}>
        <div className="pt-1 space-y-3">
          <Button variant="secondary" size="sm" className="w-full" onClick={() => runAnalysis('viewshed')}>
            Compute Viewshed
          </Button>
          <div className="space-y-2">
            <label className="text-xs text-spatial-text-secondary">Observer Height</label>
            <input type="number" value={1.7} step={0.1} className="spatial-input w-full max-w-xs" />
            <label className="text-xs text-spatial-text-secondary">Target Height</label>
            <input type="number" value={0} step={0.1} className="spatial-input w-full max-w-xs" />
            <label className="text-xs text-spatial-text-secondary">Max Distance</label>
            <input type="number" value={10000} step={100} className="spatial-input w-full max-w-xs" />
          </div>
        </div>
      </CollapsibleSection>

      <CollapsibleSection title="Watershed Delineation" defaultOpen={false}>
        <div className="pt-1 space-y-3">
          <Button variant="secondary" size="sm" className="w-full" onClick={() => runAnalysis('watershed')}>
            Compute Watersheds
          </Button>
          <div className="space-y-2">
            <label className="text-xs text-spatial-text-secondary">Threshold Area</label>
            <input type="number" value={1000000} step={10000} className="spatial-input w-full max-w-xs" />
            <label className="text-xs text-spatial-text-secondary">Snap Distance</label>
            <input type="number" value={10} step={1} className="spatial-input w-full max-w-xs" />
          </div>
        </div>
      </CollapsibleSection>
    </div>
  );
}

function ExportPanel() {
  const [exportFormat, setExportFormat] = useState<'geotiff' | 'png' | 'geojson' | 'csv'>('geotiff');
  const [exportBounds, setExportBounds] = useState<'viewport' | 'custom'>('viewport');
  const [includeMetadata, setIncludeMetadata] = useState(true);
  const [compression, setCompression] = useState<'none' | 'lzw' | 'deflate'>('lzw');

  return (
    <div className="space-y-4">
      <CollapsibleSection title="Export Layers" defaultOpen={true}>
        <div className="pt-1 space-y-3">
          <div>
            <label className="text-xs text-spatial-text-secondary mb-1 block">Format</label>
            <select value={exportFormat} onChange={(e) => setExportFormat(e.target.value as any)} className="spatial-select w-full max-w-xs">
              <option value="geotiff">GeoTIFF (Raster)</option>
              <option value="png">PNG (Image)</option>
              <option value="geojson">GeoJSON (Vector)</option>
              <option value="csv">CSV (Data)</option>
            </select>
          </div>
          
          <div>
            <label className="text-xs text-spatial-text-secondary mb-1 block">Extent</label>
            <select value={exportBounds} onChange={(e) => setExportBounds(e.target.value as any)} className="spatial-select w-full max-w-xs">
              <option value="viewport">Current Viewport</option>
              <option value="custom">Custom Bounds</option>
            </select>
          </div>
          
          {exportBounds === 'custom' && (
            <div className="grid grid-cols-2 gap-2 text-xs">
              <input type="number" placeholder="Min Lon" className="spatial-input" />
              <input type="number" placeholder="Max Lon" className="spatial-input" />
              <input type="number" placeholder="Min Lat" className="spatial-input" />
              <input type="number" placeholder="Max Lat" className="spatial-input" />
            </div>
          )}
          
          {exportFormat === 'geotiff' && (
            <div>
              <label className="text-xs text-spatial-text-secondary mb-1 block">Compression</label>
              <select value={compression} onChange={(e) => setCompression(e.target.value as any)} className="spatial-select w-full max-w-xs">
                <option value="none">None</option>
                <option value="lzw">LZW</option>
                <option value="deflate">Deflate</option>
              </select>
            </div>
          )}
          
          <label className="flex items-center gap-2 text-sm text-spatial-text-secondary cursor-pointer">
            <input
              type="checkbox"
              checked={includeMetadata}
              onChange={(e) => setIncludeMetadata(e.target.checked)}
              className="w-4 h-4 accent-spatial-accent rounded border-spatial-border bg-spatial-bg-tertiary"
            />
            <span>Include metadata (projection, statistics, source info)</span>
          </label>
        </div>
      </CollapsibleSection>

      <Button variant="primary" size="sm" className="w-full">
        <Download className="w-4 h-4 mr-1" /> Export Data
      </Button>

      <CollapsibleSection title="Batch Export" defaultOpen={false}>
        <div className="pt-1 space-y-3 text-sm text-spatial-text-secondary">
          <p>Export multiple layers or time-series data.</p>
          <Button variant="ghost" size="sm" className="w-full">
            Configure Batch Export
          </Button>
        </div>
      </CollapsibleSection>
    </div>
  );
}