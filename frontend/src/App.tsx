import React, { useEffect, useState } from 'react';
import { WorldCanvas } from './components/world/WorldCanvas';
import { LayerList } from './components/ui/LayerList';
import { StatusBar } from './components/ui/Panel';
import { Button } from './components/ui/Button';
import { CommandPalette } from './components/ui/CommandPalette';
import { MeasurementTools, MeasurementActions } from './components/world/MeasurementTools';
import { AnnotationTools, AnnotationActions } from './components/world/AnnotationTools';
import { PerformanceMonitor } from './components/ui/PerformanceMonitor';
import { ThemeCustomizer } from './components/ui/ThemeCustomizer';
// import { CameraBookmarks } from './components/ui/CameraBookmarks';
import { TimeOfDayControl } from './components/ui/TimeOfDayControl';
import { MiniMap } from './components/ui/MiniMap';
// AnalysisPanel is imported via the AnalysisPanel component in the right sidebar
import { 
  Search, Layers, Settings, Minimize, Maximize2, Ruler, Globe, 
  Menu, FolderOpen, Download, Plus, ChevronRight, Box, Mountain, 
  Activity, Info, Scale, Monitor, Database, MapPin, Trash2, Sun,
  Edit3, Type
} from 'lucide-react';
import { useWorldStore } from './stores/worldStore';
import { clsx } from 'clsx';

type Measurement = {
  id: string;
  type: 'distance' | 'area' | 'elevation' | 'profile' | 'angle';
  geometry: any;
  results: any;
  style: any;
  createdAt: string;
};

function Terminal({ children, className }: { children?: React.ReactNode; className?: string }) {
  return <span className={className}>{children}</span>;
}

function App() {
  const { isFullscreen, setFullscreen, sidebarWidth, rightPanelWidth, bottomPanelHeight } = useWorldStore();
  const [leftCollapsed, setLeftCollapsed] = useState(false);
  const [rightCollapsed, setRightCollapsed] = useState(false);
  const [bottomCollapsed] = useState(false);
  const [activeLeftTab, setActiveLeftTab] = useState<'search' | 'layers' | 'projects' | 'datasets'>('layers');
  const [activeRightTab, setActiveRightTab] = useState<'info' | 'properties' | 'analysis' | 'environment'>('info');
  const [activeBottomTab, setActiveBottomTab] = useState<'coordinates' | 'measurements' | 'profile' | 'console' | 'annotations'>('coordinates');

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F11') {
        e.preventDefault();
        setFullscreen(!isFullscreen);
      }
      if (e.key === 'Escape' && isFullscreen) {
        setFullscreen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isFullscreen, setFullscreen]);

  // Set up measurement tool event listeners
  useEffect(() => {
    const handleStartMeasurement = (e: CustomEvent) => {
      const { type } = e.detail;
      // The MeasurementTools component will handle this via the global event
    };

    const handleCancelMeasurement = () => {
      // Cancel current measurement
    };

    window.addEventListener('spatial:startMeasurement', handleStartMeasurement as EventListener);
    window.addEventListener('spatial:cancelMeasurement', handleCancelMeasurement);

    return () => {
      window.removeEventListener('spatial:startMeasurement', handleStartMeasurement as EventListener);
      window.removeEventListener('spatial:cancelMeasurement', handleCancelMeasurement);
    };
  }, []);

  return (
    <div className="relative h-screen w-screen spatial-bg overflow-hidden">
      <div className="absolute inset-0 flex flex-col">
        <Header
          isFullscreen={isFullscreen}
          onToggleFullscreen={() => setFullscreen(!isFullscreen)}
          leftCollapsed={leftCollapsed}
          onToggleLeft={setLeftCollapsed}
          rightCollapsed={rightCollapsed}
          onToggleRight={setRightCollapsed}
        />

        <div className="flex-1 flex relative">
          <LeftSidebar
            collapsed={leftCollapsed}
            width={sidebarWidth}
            activeTab={activeLeftTab}
            onTabChange={setActiveLeftTab}
            onWidthChange={(w) => useWorldStore.getState().setSidebarWidth(w)}
          />

          <div className="relative flex-1 overflow-hidden">
            <WorldCanvas />
            <MeasurementTools />
            <AnnotationTools />

            <RightSidebar
              collapsed={rightCollapsed}
              width={rightPanelWidth}
              activeTab={activeRightTab}
              onTabChange={setActiveRightTab}
              onWidthChange={(w) => useWorldStore.getState().setRightPanelWidth(w)}
            />

            <BottomPanel
              collapsed={bottomCollapsed}
              height={bottomPanelHeight}
              activeTab={activeBottomTab}
              onTabChange={setActiveBottomTab}
              onHeightChange={(h) => useWorldStore.getState().setBottomPanelHeight(h)}
            />
          </div>
        </div>

        <StatusBar>
          <div className="flex items-center gap-4">
            <CoordinateDisplay />
            <ScaleDisplay />
            <DataSourceStatus />
            <RenderInfo />
          </div>
        </StatusBar>
      </div>

      {isFullscreen && (
        <div
          className="fixed top-4 right-4 z-50"
          onClick={() => setFullscreen(false)}
        >
          <Button variant="ghost" size="sm" aria-label="Exit fullscreen">
            <Minimize className="w-4 h-4" />
          </Button>
        </div>
      )}

      <CommandPalette />
      <PerformanceMonitor />
    </div>
  );
}

function Header({
  isFullscreen,
  onToggleFullscreen,
  leftCollapsed,
  onToggleLeft,
  rightCollapsed,
  onToggleRight,
}: {
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  leftCollapsed: boolean;
  onToggleLeft: (v: boolean) => void;
  rightCollapsed: boolean;
  onToggleRight: (v: boolean) => void;
}) {
  const { visualizationMode, setVisualizationMode, terrainExaggeration, setTerrainExaggeration } = useWorldStore();

  return (
    <header className="flex items-center justify-between px-4 py-2 bg-spatial-bg-tertiary/80 backdrop-blur-lg border-b border-spatial-border z-10">
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="sm" onClick={() => onToggleLeft(!leftCollapsed)} aria-label="Toggle sidebar">
          <Menu className="w-4 h-4" />
        </Button>
        <div className="flex items-center gap-2">
          <Globe className="w-6 h-6 text-spatial-accent" />
          <span className="text-lg font-semibold text-spatial-text">SPATIAL</span>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <select
          value={visualizationMode}
          onChange={(e) => setVisualizationMode(e.target.value as any)}
          className="spatial-select text-xs min-w-[140px]"
        >
          <option value="terrain">Terrain</option>
          <option value="building">Buildings</option>
          <option value="satellite">Satellite</option>
          <option value="data">Data</option>
          <option value="analysis">Analysis</option>
          <option value="wireframe">Wireframe</option>
          <option value="custom">Custom</option>
        </select>

        <div className="flex items-center gap-1 px-2 py-1 bg-spatial-bg border border-spatial-border rounded">
          <label className="text-xs text-spatial-text-secondary mr-1">Exag:</label>
          <input
            type="range"
            min="0.1"
            max="5"
            step="0.1"
            value={terrainExaggeration}
            onChange={(e) => setTerrainExaggeration(Number(e.target.value))}
            className="w-24"
          />
          <span className="text-xs text-spatial-text font-mono w-10 text-right">
            {terrainExaggeration.toFixed(1)}x
          </span>
        </div>

        <Button variant="ghost" size="sm" onClick={onToggleFullscreen} aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}>
          {isFullscreen ? <Minimize className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
        </Button>

        <Button variant="ghost" size="sm" onClick={() => onToggleRight(!rightCollapsed)} aria-label="Toggle right panel">
          <ChevronRight className="w-4 h-4" />
        </Button>
      </div>
    </header>
  );
}

function LeftSidebar({
  collapsed,
  width,
  activeTab,
  onTabChange,
  onWidthChange,
}: {
  collapsed: boolean;
  width: number;
  activeTab: 'search' | 'layers' | 'projects' | 'datasets';
  onTabChange: (tab: 'search' | 'layers' | 'projects' | 'datasets') => void;
  onWidthChange: (w: number) => void;
}) {
  if (collapsed) {
    return (
      <div
        className="fixed left-0 top-0 bottom-40 z-20 bg-spatial-panel border-r border-spatial-border transition-all duration-fast"
        style={{ width: 48 }}
      >
        <div className="flex flex-col h-full items-center px-2 py-4 gap-2">
          <Button variant="ghost" size="sm" className="w-full" onClick={() => onTabChange('search')} data-state={activeTab === 'search' ? 'active' : 'inactive'}>
            <Search className="w-4 h-4 mx-auto" />
          </Button>
          <Button variant="ghost" size="sm" className="w-full" onClick={() => onTabChange('layers')} data-state={activeTab === 'layers' ? 'active' : 'inactive'}>
            <Layers className="w-4 h-4 mx-auto" />
          </Button>
          <Button variant="ghost" size="sm" className="w-full" onClick={() => onTabChange('projects')} data-state={activeTab === 'projects' ? 'active' : 'inactive'}>
            <FolderOpen className="w-4 h-4 mx-auto" />
          </Button>
          <Button variant="ghost" size="sm" className="w-full" onClick={() => onTabChange('datasets')} data-state={activeTab === 'datasets' ? 'active' : 'inactive'}>
            <Database className="w-4 h-4 mx-auto" />
          </Button>
        </div>
        <div
          className="absolute right-0 top-1/2 -translate-y-1/2 w-1 h-8 bg-spatial-border hover:bg-spatial-accent cursor-col-resize"
          onMouseDown={(e) => {
            e.preventDefault();
            const startX = e.clientX;
            const startWidth = width;
            const onMouseMove = (e: MouseEvent) => {
              onWidthChange(startWidth - (e.clientX - startX));
            };
            const onMouseUp = () => {
              window.removeEventListener('mousemove', onMouseMove);
              window.removeEventListener('mouseup', onMouseUp);
            };
            window.addEventListener('mousemove', onMouseMove);
            window.addEventListener('mouseup', onMouseUp);
          }}
        />
      </div>
    );
  }

  return (
    <div
      className="fixed left-0 top-0 bottom-40 z-20 bg-spatial-panel border-r border-spatial-border flex flex-col transition-all duration-fast"
      style={{ width }}
    >
      <div className="flex items-center gap-1 border-b border-spatial-border px-2 py-2">
        <Button variant="ghost" size="sm" className="flex-1" onClick={() => onTabChange('search')} data-state={activeTab === 'search' ? 'active' : 'inactive'}>
          <Search className="w-4 h-4 mr-1" /> Search
        </Button>
        <Button variant="ghost" size="sm" className="flex-1" onClick={() => onTabChange('layers')} data-state={activeTab === 'layers' ? 'active' : 'inactive'}>
          <Layers className="w-4 h-4 mr-1" /> Layers
        </Button>
        <Button variant="ghost" size="sm" className="flex-1" onClick={() => onTabChange('projects')} data-state={activeTab === 'projects' ? 'active' : 'inactive'}>
          <FolderOpen className="w-4 h-4 mr-1" /> Projects
        </Button>
        <Button variant="ghost" size="sm" className="flex-1" onClick={() => onTabChange('datasets')} data-state={activeTab === 'datasets' ? 'active' : 'inactive'}>
          <Database className="w-4 h-4 mr-1" /> Data
        </Button>
      </div>

      <div className="flex-1 overflow-auto">
        {activeTab === 'search' && <SearchPanel />}
        {activeTab === 'layers' && <LayerList />}
        {activeTab === 'projects' && <ProjectsPanel />}
        {activeTab === 'datasets' && <DatasetsPanel />}
      </div>

      <div
        className="absolute right-0 top-0 bottom-0 w-1 bg-spatial-border hover:bg-spatial-accent cursor-col-resize"
        onMouseDown={(e) => {
          e.preventDefault();
          const startX = e.clientX;
          const startWidth = width;
          const onMouseMove = (e: MouseEvent) => {
            onWidthChange(startWidth + (e.clientX - startX));
          };
          const onMouseUp = () => {
            window.removeEventListener('mousemove', onMouseMove);
            window.removeEventListener('mouseup', onMouseUp);
          };
          window.addEventListener('mousemove', onMouseMove);
          window.addEventListener('mouseup', onMouseUp);
        }}
      />
    </div>
  );
}

function SearchPanel() {
  return (
    <div className="p-4 space-y-4">
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-spatial-text-muted" />
        <input
          type="text"
          placeholder="Search places, coordinates..."
          className="spatial-input pl-10"
        />
      </div>
      <div className="space-y-2">
        <p className="text-xs text-spatial-text-secondary">Recent Locations</p>
        <div className="space-y-1">
          <button className="w-full text-left px-2 py-1.5 text-sm text-spatial-text-secondary hover:text-spatial-text hover:bg-spatial-bg-tertiary rounded transition-colors">
            Sarajevo, Bosnia and Herzegovina
          </button>
          <button className="w-full text-left px-2 py-1.5 text-sm text-spatial-text-secondary hover:text-spatial-text hover:bg-spatial-bg-tertiary rounded transition-colors">
            Mostar, Bosnia and Herzegovina
          </button>
          <button className="w-full text-left px-2 py-1.5 text-sm text-spatial-text-secondary hover:text-spatial-text hover:bg-spatial-bg-tertiary rounded transition-colors">
            Banja Luka, Bosnia and Herzegovina
          </button>
        </div>
      </div>
      <div className="pt-4 border-t border-spatial-border">
        <p className="text-xs text-spatial-text-secondary mb-2">Saved Locations</p>
        <button className="spatial-btn spatial-btn-secondary w-full text-xs">
          <Plus className="w-3 h-3" /> Add Current Location
        </button>
      </div>
    </div>
  );
}

function ProjectsPanel() {
  return (
    <div className="p-4 space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-xs text-spatial-text-secondary">Spatial Projects</p>
        <Button variant="ghost" size="sm">
          <Plus className="w-4 h-4" />
        </Button>
      </div>
      <div className="space-y-2">
        <ProjectCard name="Bosnia Terrain Analysis" updated="2 hours ago" layers={5} />
        <ProjectCard name="Urban Building Study" updated="Yesterday" layers={8} />
        <ProjectCard name="Environmental Overlay" updated="3 days ago" layers={3} />
      </div>
    </div>
  );
}

function ProjectCard({ name, updated, layers }: { name: string; updated: string; layers: number }) {
  return (
    <div className="spatial-panel p-3 hover:spatial-panel-hover transition-all">
      <p className="text-sm font-medium text-spatial-text truncate">{name}</p>
      <div className="flex items-center justify-between mt-2 text-xs text-spatial-text-muted">
        <span>{layers} layers</span>
        <span>{updated}</span>
      </div>
    </div>
  );
}

function DatasetsPanel() {
  return (
    <div className="p-4 space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-xs text-spatial-text-secondary">Available Datasets</p>
        <Button variant="ghost" size="sm">
          <Download className="w-4 h-4" />
        </Button>
      </div>
      <div className="space-y-2">
        <DatasetCard name="Copernicus DEM 30m" type="Terrain" coverage="Europe" size="2.1 GB" status="cached" />
        <DatasetCard name="OSM Buildings BiH" type="Buildings" coverage="Bosnia and Herzegovina" size="45 MB" status="cached" />
        <DatasetCard name="SRTM 30m" type="Terrain" coverage="Global" size="8.5 GB" status="available" />
        <DatasetCard name="Overture Maps" type="Buildings" coverage="Global" size="12 GB" status="available" />
        <DatasetCard name="Copernicus Land Cover" type="Environmental" coverage="Europe" size="1.2 GB" status="available" />
      </div>
    </div>
  );
}

function DatasetCard({ name, type, coverage, size, status }: { name: string; type: string; coverage: string; size: string; status: 'cached' | 'available' | 'downloading' }) {
  const statusColors = {
    cached: 'text-spatial-success',
    available: 'text-spatial-accent',
    downloading: 'text-spatial-warning',
  };

  return (
    <div className="spatial-panel p-3 hover:spatial-panel-hover transition-all">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm font-medium text-spatial-text">{name}</p>
          <p className="text-xs text-spatial-text-secondary">{type} • {coverage}</p>
        </div>
        <span className={clsx('text-xs font-medium', statusColors[status] ?? '')}>
          {status === 'cached' ? '✓ Cached' : status === 'available' ? '↓ Available' : '⟳ Downloading'}
        </span>
      </div>
      <p className="text-xs text-spatial-text-muted mt-1">{size}</p>
    </div>
  );
}

function RightSidebar({
  collapsed,
  width,
  activeTab,
  onTabChange,
  onWidthChange,
}: {
  collapsed: boolean;
  width: number;
  activeTab: 'info' | 'properties' | 'analysis' | 'environment';
  onTabChange: (tab: 'info' | 'properties' | 'analysis' | 'environment') => void;
  onWidthChange: (w: number) => void;
}) {
  if (collapsed) {
    return (
      <div
        className="fixed right-0 top-0 bottom-40 z-20 bg-spatial-panel border-l border-spatial-border transition-all duration-fast"
        style={{ width: 48 }}
      >
        <div className="flex flex-col h-full items-center px-2 py-4 gap-2">
          <Button variant="ghost" size="sm" className="w-full" onClick={() => onTabChange('info')} data-state={activeTab === 'info' ? 'active' : 'inactive'}>
            <Info className="w-4 h-4 mx-auto" />
          </Button>
          <Button variant="ghost" size="sm" className="w-full" onClick={() => onTabChange('properties')} data-state={activeTab === 'properties' ? 'active' : 'inactive'}>
            <Settings className="w-4 h-4 mx-auto" />
          </Button>
          <Button variant="ghost" size="sm" className="w-full" onClick={() => onTabChange('analysis')} data-state={activeTab === 'analysis' ? 'active' : 'inactive'}>
            <Activity className="w-4 h-4 mx-auto" />
          </Button>
          <Button variant="ghost" size="sm" className="w-full" onClick={() => onTabChange('environment')} data-state={activeTab === 'environment' ? 'active' : 'inactive'}>
            <Sun className="w-4 h-4 mx-auto" />
          </Button>
        </div>
        <div
          className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-8 bg-spatial-border hover:bg-spatial-accent cursor-col-resize"
          onMouseDown={(e) => {
            e.preventDefault();
            const startX = e.clientX;
            const startWidth = width;
            const onMouseMove = (e: MouseEvent) => {
              onWidthChange(startWidth + (e.clientX - startX));
            };
            const onMouseUp = () => {
              window.removeEventListener('mousemove', onMouseMove);
              window.removeEventListener('mouseup', onMouseUp);
            };
            window.addEventListener('mousemove', onMouseMove);
            window.addEventListener('mouseup', onMouseUp);
          }}
        />
      </div>
    );
  }

  return (
    <div
      className="fixed right-0 top-0 bottom-40 z-20 bg-spatial-panel border-l border-spatial-border flex flex-col transition-all duration-fast"
      style={{ width }}
    >
      <div className="flex items-center gap-1 border-b border-spatial-border px-2 py-2">
        <Button variant="ghost" size="sm" className="flex-1" onClick={() => onTabChange('info')} data-state={activeTab === 'info' ? 'active' : 'inactive'}>
          <Info className="w-4 h-4 mr-1" /> Info
        </Button>
        <Button variant="ghost" size="sm" className="flex-1" onClick={() => onTabChange('properties')} data-state={activeTab === 'properties' ? 'active' : 'inactive'}>
          <Settings className="w-4 h-4 mr-1" /> Properties
        </Button>
        <Button variant="ghost" size="sm" className="flex-1" onClick={() => onTabChange('analysis')} data-state={activeTab === 'analysis' ? 'active' : 'inactive'}>
          <Activity className="w-4 h-4 mr-1" /> Analysis
        </Button>
        <Button variant="ghost" size="sm" className="flex-1" onClick={() => onTabChange('environment')} data-state={activeTab === 'environment' ? 'active' : 'inactive'}>
          <Sun className="w-4 h-4 mr-1" /> Environment
        </Button>
      </div>

      <div className="flex-1 overflow-auto">
        {activeTab === 'info' && <InfoPanel />}
        {activeTab === 'properties' && <PropertiesPanel />}
        {activeTab === 'analysis' && <div className="p-4 text-center text-spatial-text-muted"><Activity className="w-12 h-12 mx-auto mb-3 opacity-30" /><p className="text-sm">Analysis panel coming soon</p></div>}
        {activeTab === 'environment' && (
          <div className="p-4 space-y-4">
            <TimeOfDayControl />
            <ThemeCustomizer />
          </div>
        )}
      </div>

      <div
        className="absolute left-0 top-0 bottom-0 w-1 bg-spatial-border hover:bg-spatial-accent cursor-col-resize"
        onMouseDown={(e) => {
          e.preventDefault();
          const startX = e.clientX;
          const startWidth = width;
          const onMouseMove = (e: MouseEvent) => {
            onWidthChange(startWidth - (e.clientX - startX));
          };
          const onMouseUp = () => {
            window.removeEventListener('mousemove', onMouseMove);
            window.removeEventListener('mouseup', onMouseUp);
          };
          window.addEventListener('mousemove', onMouseMove);
          window.addEventListener('mouseup', onMouseUp);
        }}
      />
    </div>
  );
}

function InfoPanel() {
  const { selectedFeature, hoveredFeature } = useWorldStore();

  const feature = selectedFeature || hoveredFeature;

  if (!feature) {
    return (
      <div className="p-4 text-center text-spatial-text-muted">
        <Info className="w-12 h-12 mx-auto mb-3 opacity-30" />
        <p className="text-sm">No feature selected</p>
        <p className="text-xs mt-1">Click on a feature to inspect</p>
      </div>
    );
  }

  return (
    <div className="p-4 space-y-4">
      <div>
        <h4 className="text-sm font-semibold text-spatial-text mb-2">Feature Information</h4>
        <dl className="space-y-2 text-sm">
          {Object.entries(feature.properties || {}).map(([key, value]) => (
            <div key={key} className="flex justify-between">
              <dt className="text-spatial-text-secondary capitalize">{key.replace(/_/g, ' ')}</dt>
              <dd className="text-spatial-text font-mono text-xs">{String(value)}</dd>
            </div>
          ))}
        </dl>
      </div>

      {feature.geometry && (
        <div className="pt-4 border-t border-spatial-border">
          <h4 className="text-sm font-semibold text-spatial-text mb-2">Geometry</h4>
          <p className="text-xs text-spatial-text-secondary font-mono">
            Type: {feature.geometry.type}
          </p>
          {feature.geometry.type === 'Point' && (
            <p className="text-xs text-spatial-text-secondary font-mono mt-1">
              Coords: [{feature.geometry.coordinates[0].toFixed(6)}, {feature.geometry.coordinates[1].toFixed(6)}]
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function PropertiesPanel() {
  const { activeLayerId, layers, updateLayerStyle } = useWorldStore();
  const layer = layers.find((l) => l.id === activeLayerId);

  if (!layer) {
    return (
      <div className="p-4 text-center text-spatial-text-muted">
        <Settings className="w-12 h-12 mx-auto mb-3 opacity-30" />
        <p className="text-sm">No layer selected</p>
        <p className="text-xs mt-1">Select a layer from the Layers panel</p>
      </div>
    );
  }

  return (
    <div className="p-4 space-y-4">
      <div>
        <h4 className="text-sm font-semibold text-spatial-text mb-2">Layer Properties</h4>
        <dl className="space-y-2 text-sm">
          <div className="flex justify-between">
            <dt className="text-spatial-text-secondary">Name</dt>
            <dd className="text-spatial-text font-mono text-xs truncate max-w-[140px]">{layer.name}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-spatial-text-secondary">Type</dt>
            <dd className="text-spatial-text font-mono text-xs">{layer.type}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-spatial-text-secondary">Features</dt>
            <dd className="text-spatial-text font-mono text-xs">{layer.metadata.featureCount}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-spatial-text-secondary">CRS</dt>
            <dd className="text-spatial-text font-mono text-xs">{layer.metadata.crs}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-spatial-text-secondary">Source</dt>
            <dd className="text-spatial-text font-mono text-xs truncate max-w-[140px]">{layer.source.name}</dd>
          </div>
        </dl>
      </div>

      <div className="pt-4 border-t border-spatial-border">
        <h4 className="text-sm font-semibold text-spatial-text mb-2">Style</h4>
        <div className="space-y-3">
          <div>
            <label className="flex items-center justify-between text-xs text-spatial-text-secondary mb-1">
              <span>Opacity</span>
              <span>{Math.round(layer.style.opacity * 100)}%</span>
            </label>
            <input
              type="range"
              min="0"
              max="100"
              value={Math.round(layer.style.opacity * 100)}
              onChange={(e) => updateLayerStyle(layer.id, { opacity: Number(e.target.value) / 100 })}
              className="w-full"
            />
          </div>

          {layer.style.color && (
            <div>
              <label className="text-xs text-spatial-text-secondary mb-1 block">Color</label>
              <input
                type="color"
                value={layer.style.color}
                onChange={(e) => updateLayerStyle(layer.id, { color: e.target.value })}
                className="w-10 h-10 rounded border border-spatial-border cursor-pointer"
              />
            </div>
          )}

          <label className="flex items-center gap-2 text-xs text-spatial-text-secondary">
            <input
              type="checkbox"
              checked={layer.style.visible}
              onChange={(e) => updateLayerStyle(layer.id, { visible: e.target.checked })}
              className="w-4 h-4 accent-spatial-accent rounded border-spatial-border bg-spatial-bg-tertiary"
            />
            Visible
          </label>

          <label className="flex items-center gap-2 text-xs text-spatial-text-secondary">
            <input
              type="checkbox"
              checked={layer.style.wireframe || false}
              onChange={(e) => updateLayerStyle(layer.id, { wireframe: e.target.checked })}
              className="w-4 h-4 accent-spatial-accent rounded border-spatial-border bg-spatial-bg-tertiary"
            />
            Wireframe
          </label>
        </div>
      </div>
    </div>
  );
}


function AnalysisPanel() {
  const { measurements } = useWorldStore();

  return (
    <div className="p-4 space-y-4">
      <div className="flex items-center justify-between">
        <h4 className="text-sm font-semibold text-spatial-text">Analysis Tools</h4>
      </div>

      <div className="pt-4 border-t border-spatial-border">
        <h4 className="text-sm font-semibold text-spatial-text mb-2">Measurements</h4>
        <div className="text-center text-spatial-text-muted py-8">
          <Activity className="w-12 h-12 mx-auto mb-3 opacity-30" />
          <p className="text-sm">No measurements</p>
          <p className="text-xs mt-1">Use the ruler tool to measure</p>
        </div>
      </div>
    </div>
  );
}



function MeasurementCard({ measurement, onRemove }: { measurement: Measurement; onRemove?: () => void }) {
  const { results } = measurement;

  return (
    <div className="spatial-panel p-3 hover:spatial-panel-hover transition-all">
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs font-medium text-spatial-text capitalize">{measurement.type}</span>
        <div className="flex items-center gap-2">
          <span className="text-xs text-spatial-text-muted font-mono">
            {results.distance ? `${results.distance.toFixed(1)} ${results.units === 'metric' ? 'km' : 'mi'}` : ''}
            {results.area ? `${results.area.toFixed(2)} ${results.units === 'metric' ? 'km²' : 'mi²'}` : ''}
          </span>
          {onRemove && (
            <button 
              onClick={onRemove}
              className="spatial-icon-btn p-1 opacity-0 group-hover:opacity-100 transition-opacity"
              aria-label="Remove measurement"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>
      {results.elevation && (
        <div className="text-xs text-spatial-text-secondary space-y-1">
          <div>Min: {results.elevation.min.toFixed(1)}m</div>
          <div>Max: {results.elevation.max.toFixed(1)}m</div>
          <div>Gain: {results.elevation.gain.toFixed(1)}m</div>
          <div>Loss: {results.elevation.loss.toFixed(1)}m</div>
        </div>
      )}
    </div>
  );
}

function BottomPanel({
  collapsed,
  height,
  activeTab,
  onTabChange,
  onHeightChange,
}: {
  collapsed: boolean;
  height: number;
  activeTab: 'coordinates' | 'measurements' | 'profile' | 'console' | 'annotations';
  onTabChange: (tab: 'coordinates' | 'measurements' | 'profile' | 'console' | 'annotations') => void;
  onHeightChange: (h: number) => void;
}) {
  if (collapsed) {
    return (
      <div
        className="fixed left-0 right-0 bottom-0 z-20 bg-spatial-panel border-t border-spatial-border transition-all duration-fast"
        style={{ height: 40 }}
      >
        <div className="flex items-center justify-center h-full gap-4">
          <Button variant="ghost" size="sm" onClick={() => onTabChange('coordinates')} data-state={activeTab === 'coordinates' ? 'active' : 'inactive'}>
            <MapPin className="w-4 h-4" />
          </Button>
          <Button variant="ghost" size="sm" onClick={() => onTabChange('measurements')} data-state={activeTab === 'measurements' ? 'active' : 'inactive'}>
            <Ruler className="w-4 h-4" />
          </Button>
          <Button variant="ghost" size="sm" onClick={() => onTabChange('profile')} data-state={activeTab === 'profile' ? 'active' : 'inactive'}>
            <Activity className="w-4 h-4" />
          </Button>
          <Button variant="ghost" size="sm" onClick={() => onTabChange('annotations')} data-state={activeTab === 'annotations' ? 'active' : 'inactive'}>
            <Edit3 className="w-4 h-4" />
          </Button>
          <Button variant="ghost" size="sm" onClick={() => onTabChange('console')} data-state={activeTab === 'console' ? 'active' : 'inactive'}>
            <Terminal className="w-4 h-4" />
          </Button>
        </div>
        <div
          className="absolute left-1/2 -translate-x-1/2 top-0 w-8 h-1 bg-spatial-border hover:bg-spatial-accent cursor-row-resize"
          onMouseDown={(e) => {
            e.preventDefault();
            const startY = e.clientY;
            const startHeight = height;
            const onMouseMove = (e: MouseEvent) => {
              onHeightChange(startHeight - (e.clientY - startY));
            };
            const onMouseUp = () => {
              window.removeEventListener('mousemove', onMouseMove);
              window.removeEventListener('mouseup', onMouseUp);
            };
            window.addEventListener('mousemove', onMouseMove);
            window.addEventListener('mouseup', onMouseUp);
          }}
        />
      </div>
    );
  }

  return (
    <div
      className="fixed left-0 right-0 bottom-0 z-20 bg-spatial-panel border-t border-spatial-border flex flex-col transition-all duration-fast"
      style={{ height }}
    >
      <div className="flex items-center gap-1 border-b border-spatial-border px-2 py-1">
        <Button variant="ghost" size="sm" className="flex-1" onClick={() => onTabChange('coordinates')} data-state={activeTab === 'coordinates' ? 'active' : 'inactive'}>
          <MapPin className="w-4 h-4 mr-1" /> Coordinates
        </Button>
        <Button variant="ghost" size="sm" className="flex-1" onClick={() => onTabChange('measurements')} data-state={activeTab === 'measurements' ? 'active' : 'inactive'}>
          <Ruler className="w-4 h-4 mr-1" /> Measure
        </Button>
        <Button variant="ghost" size="sm" className="flex-1" onClick={() => onTabChange('profile')} data-state={activeTab === 'profile' ? 'active' : 'inactive'}>
          <Activity className="w-4 h-4 mr-1" /> Profile
        </Button>
        <Button variant="ghost" size="sm" className="flex-1" onClick={() => onTabChange('annotations')} data-state={activeTab === 'annotations' ? 'active' : 'inactive'}>
          <Edit3 className="w-4 h-4 mr-1" /> Annotate
        </Button>
        <Button variant="ghost" size="sm" className="flex-1" onClick={() => onTabChange('console')} data-state={activeTab === 'console' ? 'active' : 'inactive'}>
          <Terminal className="w-4 h-4 mr-1" /> Console
        </Button>
      </div>

      <div className="flex-1 overflow-auto">
        {activeTab === 'coordinates' && <CoordinatesPanel />}
        {activeTab === 'measurements' && <MeasurementsPanel />}
        {activeTab === 'profile' && <ElevationProfilePanel />}
        {activeTab === 'annotations' && <AnnotationsPanel />}
        {activeTab === 'console' && <ConsolePanel />}
      </div>

      <div
        className="absolute left-1/2 -translate-x-1/2 top-0 w-8 h-1 bg-spatial-border hover:bg-spatial-accent cursor-row-resize"
        onMouseDown={(e) => {
          e.preventDefault();
          const startY = e.clientY;
          const startHeight = height;
          const onMouseMove = (e: MouseEvent) => {
            onHeightChange(startHeight + (e.clientY - startY));
          };
          const onMouseUp = () => {
            window.removeEventListener('mousemove', onMouseMove);
            window.removeEventListener('mouseup', onMouseUp);
          };
          window.addEventListener('mousemove', onMouseMove);
          window.addEventListener('mouseup', onMouseUp);
        }}
      />
    </div>
  );
}
 
function CoordinatesPanel() {
  const { viewport, camera, preferences, hoveredCoordinate, hoveredElevation } = useWorldStore();

  const formatCoordinate = (val: number, isLat: boolean) => {
    switch (preferences.coordinateFormat) {
      case 'dms':
        const deg = Math.floor(Math.abs(val));
        const min = Math.floor((Math.abs(val) - deg) * 60);
        const sec = ((Math.abs(val) - deg - min / 60) * 3600).toFixed(2);
        const dir = isLat ? (val >= 0 ? 'N' : 'S') : (val >= 0 ? 'E' : 'W');
        return `${deg}°${min}'${sec}"${dir}`;
      case 'utm':
        return `${val.toFixed(6)}`;
      case 'mgrs':
        return `MGRS: ${val.toFixed(6)}`;
      default:
        return val.toFixed(6);
    }
  };

  const displayElevation = hoveredElevation !== null 
    ? `${hoveredElevation.toFixed(1)} m` 
    : `${camera.position[1].toFixed(1)} m (camera)`;

  return (
    <div className="p-4 space-y-3 font-mono text-sm">
      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2">
          <label className="text-xs text-spatial-text-secondary mb-2 block">Overview Map</label>
          <MiniMap size={280} zoom={6} />
        </div>
        <div>
          <label className="text-xs text-spatial-text-secondary">Longitude</label>
          <p className="text-spatial-text">{formatCoordinate(viewport.center.longitude, false)}</p>
        </div>
        <div>
          <label className="text-xs text-spatial-text-secondary">Latitude</label>
          <p className="text-spatial-text">{formatCoordinate(viewport.center.latitude, true)}</p>
        </div>
        <div>
          <label className="text-xs text-spatial-text-secondary">Elevation</label>
          <p className="text-spatial-text">{displayElevation}</p>
        </div>
        <div>
          <label className="text-xs text-spatial-text-secondary">Zoom</label>
          <p className="text-spatial-text">{viewport.zoom.toFixed(2)}</p>
        </div>
        <div className="col-span-2">
          <label className="text-xs text-spatial-text-secondary">Camera Position</label>
          <p className="text-spatial-text text-xs">
            [{camera.position[0].toFixed(1)}, {camera.position[1].toFixed(1)}, {camera.position[2].toFixed(1)}]
          </p>
        </div>
        <div className="col-span-2">
          <label className="text-xs text-spatial-text-secondary">Camera Target</label>
          <p className="text-spatial-text text-xs">
            [{camera.target[0].toFixed(1)}, {camera.target[1].toFixed(1)}, {camera.target[2].toFixed(1)}]
          </p>
        </div>
        <div className="col-span-2">
          <label className="text-xs text-spatial-text-secondary">Bearing / Pitch</label>
          <p className="text-spatial-text text-xs">
            {camera.bearing.toFixed(1)}° / {camera.pitch.toFixed(1)}°
          </p>
        </div>
      </div>
    </div>
  );
}

function MeasurementsPanel() {
  const { measurements, removeMeasurement, clearMeasurements } = useWorldStore();

  return (
    <div className="p-4 space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <Button variant="secondary" size="sm" className="col-span-2" onClick={() => MeasurementActions.startDistance()}>
          <Ruler className="w-4 h-4 mr-1" /> Measure Distance
        </Button>
        <Button variant="secondary" size="sm" onClick={() => MeasurementActions.startArea()}>
          <Box className="w-4 h-4 mr-1" /> Measure Area
        </Button>
        <Button variant="secondary" size="sm" onClick={() => MeasurementActions.startProfile()}>
          <Mountain className="w-4 h-4 mr-1" /> Elevation Profile
        </Button>
        <Button variant="secondary" size="sm" onClick={() => MeasurementActions.cancel()}>
          <Activity className="w-4 h-4 mr-1" /> Cancel
        </Button>
      </div>

      {measurements.length > 0 && (
        <div className="pt-4 border-t border-spatial-border space-y-2">
          <h4 className="text-xs font-semibold text-spatial-text-secondary uppercase tracking-wide">Active Measurements</h4>
          {measurements.map((m) => (
            <MeasurementCard key={m.id} measurement={m} onRemove={() => removeMeasurement(m.id)} />
          ))}
          <Button variant="ghost" size="sm" className="w-full" onClick={clearMeasurements}>
            <Trash2 className="w-3 h-3 mr-1" /> Clear All
          </Button>
        </div>
      )}
    </div>
  );
}

function AnnotationsPanel() {
  const { annotations, addAnnotation, removeAnnotation, clearAnnotations } = useWorldStore();

  return (
    <div className="p-4 space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <Button variant="secondary" size="sm" className="col-span-2" onClick={() => AnnotationActions.startPoint()}>
          <MapPin className="w-4 h-4 mr-1" /> Add Point
        </Button>
        <Button variant="secondary" size="sm" onClick={() => AnnotationActions.startLine()}>
          <Minimize className="w-4 h-4 mr-1" /> Add Line
        </Button>
        <Button variant="secondary" size="sm" onClick={() => AnnotationActions.startPolygon()}>
          <Box className="w-4 h-4 mr-1" /> Add Polygon
        </Button>
        <Button variant="secondary" size="sm" onClick={() => AnnotationActions.startText()}>
          <Type className="w-4 h-4 mr-1" /> Add Text
        </Button>
      </div>

      {annotations.length > 0 && (
        <div className="pt-4 border-t border-spatial-border space-y-2">
          <h4 className="text-xs font-semibold text-spatial-text-secondary uppercase tracking-wide">Active Annotations</h4>
          {annotations.map((a) => (
            <AnnotationCard key={a.id} annotation={a} onRemove={() => removeAnnotation(a.id)} />
          ))}
          <Button variant="ghost" size="sm" className="w-full" onClick={clearAnnotations}>
            <Trash2 className="w-3 h-3 mr-1" /> Clear All
          </Button>
        </div>
      )}
    </div>
  );
}

function AnnotationCard({ annotation, onRemove }: { annotation: any; onRemove?: () => void }) {
  return (
    <div className="spatial-panel p-3 hover:spatial-panel-hover transition-all">
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs font-medium text-spatial-text capitalize">{annotation.type}</span>
        <div className="flex items-center gap-2">
          <span className="text-xs text-spatial-text-muted font-mono truncate max-w-[120px]">
            {annotation.properties.name}
          </span>
          {onRemove && (
            <button 
              onClick={onRemove}
              className="spatial-icon-btn p-1 opacity-0 group-hover:opacity-100 transition-opacity"
              aria-label="Remove annotation"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>
      <p className="text-xs text-spatial-text-secondary truncate">
        {annotation.properties.description || 'No description'}
      </p>
    </div>
  );
}

function ConsolePanel() {
  return (
    <div className="p-4 font-mono text-xs bg-spatial-bg h-full">
      <div className="space-y-1 text-spatial-text-muted">
        <div>&gt; SPATIAL v0.1.0 initialized</div>
        <div>&gt; Three.js r162 loaded</div>
        <div>&gt; React Three Fiber 8.15 ready</div>
        <div>&gt; Terrain engine: procedural (demo)</div>
        <div>&gt; Building engine: procedural (demo)</div>
        <div className="text-spatial-success">&gt; All systems nominal</div>
      </div>
    </div>
  );
}

function ElevationProfilePanel() {
  const { measurements } = useWorldStore();
  const profileMeasurement = measurements.find(m => m.type === 'profile');

  if (!profileMeasurement) {
    return (
      <div className="p-4 text-center text-spatial-text-muted">
        <Activity className="w-12 h-12 mx-auto mb-3 opacity-30" />
        <p className="text-sm">No elevation profile</p>
        <p className="text-xs mt-1">Create a profile measurement to view elevation profile</p>
      </div>
    );
  }

  const { results } = profileMeasurement;
  const profile = results.profile || [];
  
  if (profile.length === 0) {
    return (
      <div className="p-4 text-center text-spatial-text-muted">
        <Activity className="w-12 h-12 mx-auto mb-3 opacity-30" />
        <p className="text-sm">No profile data</p>
      </div>
    );
  }

  // Find min/max elevation for scaling
  const elevations = profile.map(p => p.elevation).filter((e): e is number => e !== null && e !== undefined);
  const minElev = elevations.length > 0 ? Math.min(...elevations) : 0;
  const maxElev = elevations.length > 0 ? Math.max(...elevations) : 1000;
  const elevRange = maxElev - minElev || 100;
  const maxDistance = profile[profile.length - 1]?.distance || 1000;

  return (
    <div className="p-4 h-full">
      <div className="mb-4">
        <h4 className="text-sm font-semibold text-spatial-text mb-2">Elevation Profile</h4>
        <div className="grid grid-cols-3 gap-2 text-xs">
          <div>
            <span className="text-spatial-text-secondary">Min Elevation</span>
            <p className="text-spatial-text font-mono">{minElev.toFixed(0)} m</p>
          </div>
          <div>
            <span className="text-spatial-text-secondary">Max Elevation</span>
            <p className="text-spatial-text font-mono">{maxElev.toFixed(0)} m</p>
          </div>
          <div>
            <span className="text-spatial-text-secondary">Distance</span>
            <p className="text-spatial-text font-mono">{(maxDistance / 1000).toFixed(2)} km</p>
          </div>
        </div>
      </div>

      <div className="h-[200px] relative">
        <svg className="w-full h-full" viewBox={`0 0 ${maxDistance} ${elevRange}`} preserveAspectRatio="none">
          <defs>
            <linearGradient id="elevationGradient" x1="0%" y1="100%" x2="0%" y2="0%">
              <stop offset="0%" stopColor="#1a3a5c" />
              <stop offset="30%" stopColor="#2d8a3e" />
              <stop offset="50%" stopColor="#a8965e" />
              <stop offset="70%" stopColor="#8b7355" />
              <stop offset="90%" stopColor="#9a9a9a" />
              <stop offset="100%" stopColor="#ffffff" />
            </linearGradient>
          </defs>
          
          {/* Grid lines */}
          <g stroke="#243042" strokeWidth="1" strokeDasharray="5,5">
            {Array.from({length: 5}).map((_, i) => (
              <line key={i} x1="0" y1={elevRange * i / 4} x2={maxDistance} y2={elevRange * i / 4} />
            ))}
            {Array.from({length: 5}).map((_, i) => (
              <line key={i} x1={maxDistance * i / 4} y1={0} x2={maxDistance * i / 4} y2={elevRange} />
            ))}
          </g>

          {/* Elevation area */}
          <path
            d={[
              `M 0 ${elevRange}`,
              ...profile.map((p, i) => 
                `L ${p.distance} ${elevRange - (p.elevation - minElev)}`
              ),
              `L ${maxDistance} ${elevRange}`,
              'Z'
            ].join(' ')}
            fill="url(#elevationGradient)"
            opacity="0.6"
          />

          {/* Elevation line */}
          <path
            d={[
              `M 0 ${elevRange - (profile[0]?.elevation - minElev || 0)}`,
              ...profile.slice(1).map(p => 
                `L ${p.distance} ${elevRange - (p.elevation - minElev)}`
              )
            ].join(' ')}
            stroke="#22d3ee"
            strokeWidth={2}
            fill="none"
            filter="drop-shadow(0 0 4px #22d3ee)"
          />

          {/* Profile points */}
          {profile.filter((_, i) => i % Math.max(1, Math.floor(profile.length / 20)) === 0).map((p, i) => (
            <circle
              key={i}
              cx={p.distance}
              cy={elevRange - (p.elevation - minElev)}
              r={3}
              fill="#22d3ee"
              stroke="#0a0e14"
              strokeWidth={2}
            />
          ))}
        </svg>
      </div>

      <div className="mt-4 text-xs text-spatial-text-secondary">
        <p>Hover over the profile to see elevation at each point</p>
      </div>
    </div>
  );
}

function CoordinateDisplay() {
  const { viewport, hoveredElevation } = useWorldStore();

  return (
    <div className="flex items-center gap-2 text-xs font-mono text-spatial-text-secondary">
      <MapPin className="w-3 h-3" />
      <span>{viewport.center.longitude.toFixed(6)}°, {viewport.center.latitude.toFixed(6)}°</span>
      <span className="text-spatial-border mx-1">|</span>
      {hoveredElevation !== null && (
        <>
          <span className="text-spatial-accent">{hoveredElevation.toFixed(1)} m</span>
          <span className="text-spatial-border mx-1">|</span>
        </>
      )}
      <span>Zoom: {viewport.zoom.toFixed(1)}</span>
    </div>
  );
}

function ScaleDisplay() {
  const { viewport } = useWorldStore();
  const scaleKm = Math.max(0.1, Math.round(40075 / Math.pow(2, viewport.zoom) / 1000 * 10) / 10);

  return (
    <div className="flex items-center gap-2 text-xs text-spatial-text-secondary">
      <Scale className="w-3 h-3" />
      <span>≈ {scaleKm} km</span>
    </div>
  );
}

function DataSourceStatus() {
  return (
    <div className="flex items-center gap-2 text-xs text-spatial-text-secondary">
      <Database className="w-3 h-3 text-spatial-success" />
      <span>2/5 sources active</span>
    </div>
  );
}

function RenderInfo() {
  const { preferences } = useWorldStore();

  return (
    <div className="flex items-center gap-2 text-xs text-spatial-text-secondary">
      <Monitor className="w-3 h-3" />
      <span>Quality: {preferences.quality}</span>
      <span className="text-spatial-border mx-1">|</span>
      <span>FPS: 60</span>
    </div>
  );
}

export default App;