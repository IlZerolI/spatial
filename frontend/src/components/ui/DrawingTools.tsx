import { useState, useRef, useEffect, useCallback } from 'react';
import { clsx } from 'clsx';
import { 
  MapPin, Edit2, Trash2, RotateCcw, 
  Minus, Plus, Maximize2, Minimize2,
  HelpCircle, AlertTriangle, Check, X
} from 'lucide-react';
import { Button } from './Button';
import { Panel, CollapsibleSection } from './Panel';
import { useWorldStore } from '../../stores/worldStore';
import * as THREE from 'three';

export type DrawMode = 'none' | 'point' | 'line' | 'polygon' | 'circle' | 'rectangle' | 'measure-distance' | 'measure-area';

interface DrawingToolsProps {
  onClose?: () => void;
}

export function DrawingTools({ onClose }: DrawingToolsProps) {
  const { 
    annotations, addAnnotation, updateAnnotation, removeAnnotation,
    measurements, addMeasurement, removeMeasurement,
    setHoveredCoordinate, hoveredCoordinate 
  } = useWorldStore();
  const [mode, setMode] = useState<DrawMode>('none');
  const [snapping, setSnapping] = useState(true);
  const [snapDistance, setSnapDistance] = useState(50); // meters
  const [showHelp, setShowHelp] = useState(false);
  const [drawing, setDrawing] = useState(false);
  const [currentGeometry, setCurrentGeometry] = useState<any>(null);
  const [vertices, setVertices] = useState<THREE.Vector3[]>([]);
  const previewVertex = useRef<THREE.Vector3 | null>(null);

  const tools = [
    { id: 'point', icon: MapPin, label: 'Point', shortcut: 'P', description: 'Click to place a point' },
    { id: 'line', icon: Minus, label: 'Line', shortcut: 'L', description: 'Click to add vertices, double-click to finish' },
    { id: 'polygon', icon: Edit2, label: 'Polygon', shortcut: 'G', description: 'Click to add vertices, double-click to close' },
    { id: 'circle', icon: Plus, label: 'Circle', shortcut: 'C', description: 'Click center, drag for radius' },
    { id: 'rectangle', icon: Maximize2, label: 'Rectangle', shortcut: 'R', description: 'Click two corners' },
    { id: 'measure-distance', icon: Maximize2, label: 'Measure Distance', shortcut: 'D', description: 'Click points to measure path' },
    { id: 'measure-area', icon: Minimize2, label: 'Measure Area', shortcut: 'A', description: 'Click vertices to measure polygon area' },
  ];

  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    
    const shortcuts: Record<string, DrawMode> = {
      'p': 'point',
      'l': 'line',
      'g': 'polygon',
      'c': 'circle',
      'r': 'rectangle',
      'd': 'measure-distance',
      'a': 'measure-area',
      'Escape': 'none',
    };
    
    const key = e.key.toLowerCase();
    if (shortcuts[key]) {
      e.preventDefault();
      setMode(shortcuts[key]);
    }
    
    if (key === 's') {
      e.preventDefault();
      setSnapping(!snapping);
    }
  }, [snapping]);

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);

  const activateMode = (newMode: DrawMode) => {
    if (mode === newMode) {
      setMode('none');
      setDrawing(false);
      setVertices([]);
      setCurrentGeometry(null);
    } else {
      setMode(newMode);
      setDrawing(true);
      setVertices([]);
      setCurrentGeometry(null);
    }
  };

  const handleVertexAdd = (point: THREE.Vector3) => {
    if (!drawing) return;
    
    const newVertices = [...vertices, point];
    setVertices(newVertices);
    
    if (mode === 'point') {
      // Create point annotation immediately
      createPointAnnotation(point);
      deactivateMode();
    } else if (mode === 'circle' && vertices.length === 1) {
      // Second click for circle radius
      createCircleAnnotation(vertices[0], point);
      deactivateMode();
    } else if (mode === 'rectangle' && vertices.length === 1) {
      // Second click for rectangle corner
      createRectangleAnnotation(vertices[0], point);
      deactivateMode();
    } else if (mode === 'measure-distance' && vertices.length >= 1) {
      // Update measurement
      updateDistanceMeasurement(newVertices);
    } else if (mode === 'measure-area' && vertices.length >= 2) {
      // Update area measurement
      updateAreaMeasurement(newVertices);
    }
  };

  const deactivateMode = () => {
    setMode('none');
    setDrawing(false);
    setVertices([]);
    setCurrentGeometry(null);
  };

  const toLonLat = (x: number, z: number): [number, number] => {
    const lon = (x / 20037508.34) * 180;
    const latRad = Math.atan(Math.sinh(-z / 20037508.34 * Math.PI)) * 2;
    const lat = latRad * 180 / Math.PI;
    return [lon, lat];
  };

  const createPointAnnotation = (point: THREE.Vector3) => {
    const [lon, lat] = toLonLat(point.x, point.z);
    
    addAnnotation({
      id: `annotation-${Date.now()}`,
      type: 'point',
      geometry: { type: 'Point', coordinates: [lon, lat] as [number, number] },
      properties: { name: 'Point', description: '', category: 'user', tags: [] },
      style: { color: '#22d3ee', opacity: 1, pointRadius: 12, lineWidth: 2 },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
  };

  const createCircleAnnotation = (center: THREE.Vector3, edge: THREE.Vector3) => {
    const radius = center.distanceTo(edge);
    const segments = 32;
    const coords: [number, number][] = [];
    
    for (let i = 0; i <= segments; i++) {
      const angle = (i / segments) * Math.PI * 2;
      const x = center.x + Math.cos(angle) * radius;
      const z = center.z + Math.sin(angle) * radius;
      coords.push(toLonLat(x, z));
    }
    
    addAnnotation({
      id: `annotation-${Date.now()}`,
      type: 'polygon',
      geometry: { type: 'Polygon', coordinates: [coords] },
      properties: { name: 'Circle', description: '', category: 'user', tags: [] },
      style: { color: '#22d3ee', opacity: 1, fillOpacity: 0.2, lineWidth: 2 },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
  };

  const createRectangleAnnotation = (corner1: THREE.Vector3, corner2: THREE.Vector3) => {
    const minX = Math.min(corner1.x, corner2.x);
    const maxX = Math.max(corner1.x, corner2.x);
    const minZ = Math.min(corner1.z, corner2.z);
    const maxZ = Math.max(corner1.z, corner2.z);
    
    const coords: [number, number][] = [
      toLonLat(minX, minZ),
      toLonLat(maxX, minZ),
      toLonLat(maxX, maxZ),
      toLonLat(minX, maxZ),
      toLonLat(minX, minZ)
    ];
    
    addAnnotation({
      id: `annotation-${Date.now()}`,
      type: 'polygon',
      geometry: { type: 'Polygon', coordinates: [coords] },
      properties: { name: 'Rectangle', description: '', category: 'user', tags: [] },
      style: { color: '#22d3ee', opacity: 1, fillOpacity: 0.2, lineWidth: 2 },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
  };

  const updateDistanceMeasurement = (verts: THREE.Vector3[]) => {
    // Would update or create distance measurement
  };

  const updateAreaMeasurement = (verts: THREE.Vector3[]) => {
    // Would update or create area measurement
  };

  const finishPolygon = () => {
    if (vertices.length < 3) return;
    
    if (mode === 'polygon') {
      const coords = vertices.map(v => toLonLat(v.x, v.z));
      // Close the ring
      coords.push(coords[0]);
      
      addAnnotation({
        id: `annotation-${Date.now()}`,
        type: 'polygon',
        geometry: { type: 'Polygon', coordinates: [coords] },
        properties: { name: 'Polygon', description: '', category: 'user', tags: [] },
        style: { color: '#22d3ee', opacity: 1, fillOpacity: 0.2, lineWidth: 2 },
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
    } else if (mode === 'measure-area') {
      // Create area measurement
    }
    
    deactivateMode();
  };

  const handleUndo = () => {
    if (vertices.length > 0) {
      setVertices(vertices.slice(0, -1));
    }
  };

  const handleCancel = () => {
    deactivateMode();
  };

  return (
    <Panel title="Drawing Tools" icon={<Edit2 className="w-4 h-4" />} onClose={onClose}>
      <div className="space-y-4">
        {/* Mode indicator */}
        <div className={clsx('p-3 rounded-lg text-center transition-colors', 
          mode !== 'none' ? 'bg-spatial-accent-dim/30 border border-spatial-accent/50' : 'bg-spatial-bg-tertiary'
        )}>
          <div className="flex items-center justify-center gap-2 mb-2">
            {mode !== 'none' && (
              <span className="px-2 py-0.5 text-xs bg-spatial-accent text-spatial-bg rounded-full">
                {tools.find(t => t.id === mode)?.label}
              </span>
            )}
            <span className="text-sm font-medium text-spatial-text">
              {mode === 'none' ? 'Select a tool to start drawing' : `Drawing: ${tools.find(t => t.id === mode)?.label}`}
            </span>
          </div>
          
          {drawing && vertices.length > 0 && (
            <div className="flex items-center justify-center gap-2 text-xs text-spatial-text-secondary">
              <span>Vertices: {vertices.length}</span>
              {mode === 'polygon' || mode === 'measure-area' ? (
                <Button variant="ghost" size="sm" onClick={finishPolygon}>
                  <Check className="w-3 h-3 mr-1" /> Finish
                </Button>
              ) : null}
              <Button variant="ghost" size="sm" onClick={handleUndo}>
                <RotateCcw className="w-3 h-3 mr-1" /> Undo
              </Button>
              <Button variant="ghost" size="sm" onClick={handleCancel} className="text-spatial-error">
                <X className="w-3 h-3 mr-1" /> Cancel
              </Button>
            </div>
          )}
        </div>

        {/* Tool grid */}
        <div className="grid grid-cols-4 gap-2">
          {tools.map(tool => (
            <Button
              key={tool.id}
              variant={mode === tool.id ? 'primary' : 'secondary'}
              size="sm"
              className="h-auto py-3 flex flex-col items-center gap-1"
              onClick={() => activateMode(tool.id as DrawMode)}
            >
              <tool.icon className="w-5 h-5" />
              <span className="text-xs font-medium">{tool.label}</span>
              <span className="text-[10px] text-spatial-text-muted">{tool.shortcut}</span>
            </Button>
          ))}
        </div>

        {/* Options */}
        <CollapsibleSection title="Options" defaultOpen={true}>
          <div className="space-y-3 pt-1">
            <label className="flex items-center gap-2 text-sm text-spatial-text-secondary cursor-pointer">
              <input
                type="checkbox"
                checked={snapping}
                onChange={(e) => setSnapping(e.target.checked)}
                className="w-4 h-4 accent-spatial-accent rounded border-spatial-border bg-spatial-bg-tertiary"
              />
              <span>Snap to vertices/edges</span>
            </label>
            
            <div>
              <label className="flex justify-between text-xs text-spatial-text-secondary mb-1">
                <span>Snap Distance</span>
                <span className="font-mono text-spatial-text">{snapDistance}m</span>
              </label>
              <input
                type="range"
                min="10"
                max="200"
                step="10"
                value={snapDistance}
                onChange={(e) => setSnapDistance(Number(e.target.value))}
                className="w-full"
              />
            </div>

            <label className="flex items-center gap-2 text-sm text-spatial-text-secondary cursor-pointer">
              <input
                type="checkbox"
                checked={showHelp}
                onChange={(e) => setShowHelp(e.target.checked)}
                className="w-4 h-4 accent-spatial-accent rounded border-spatial-border bg-spatial-bg-tertiary"
              />
              <span>Show help tooltips</span>
            </label>
          </div>
        </CollapsibleSection>

        {/* Help */}
        {showHelp && (
          <CollapsibleSection title="Help" defaultOpen={true}>
            <div className="space-y-2 pt-1 text-xs text-spatial-text-secondary">
              <div className="p-2 bg-spatial-bg-tertiary rounded">
                <p className="font-medium text-spatial-text mb-1">Keyboard Shortcuts</p>
                <div className="space-y-1 font-mono">
                  <div><kbd className="px-1 bg-spatial-bg rounded">P</kbd> Point tool</div>
                  <div><kbd className="px-1 bg-spatial-bg rounded">L</kbd> Line tool</div>
                  <div><kbd className="px-1 bg-spatial-bg rounded">G</kbd> Polygon tool</div>
                  <div><kbd className="px-1 bg-spatial-bg rounded">C</kbd> Circle tool</div>
                  <div><kbd className="px-1 bg-spatial-bg rounded">R</kbd> Rectangle tool</div>
                  <div><kbd className="px-1 bg-spatial-bg rounded">D</kbd> Measure distance</div>
                  <div><kbd className="px-1 bg-spatial-bg rounded">A</kbd> Measure area</div>
                  <div><kbd className="px-1 bg-spatial-bg rounded">S</kbd> Toggle snapping</div>
                  <div><kbd className="px-1 bg-spatial-bg rounded">Esc</kbd> Cancel/Exit</div>
                </div>
              </div>
              <div className="p-2 bg-spatial-bg-tertiary rounded">
                <p className="font-medium text-spatial-text mb-1">Drawing Tips</p>
                <ul className="list-disc list-inside space-y-1">
                  <li>Click to add vertices</li>
                  <li>Double-click to finish polygon/line</li>
                  <li>Hold Shift to constrain angles (coming soon)</li>
                  <li>Hover near existing vertices to snap</li>
                  <li>Press Z to undo last vertex</li>
                </ul>
              </div>
              <div className="p-2 bg-spatial-warning/10 border border-spatial-warning/30 rounded">
                <p className="font-medium text-spatial-warning mb-1 flex items-center gap-1">
                  <AlertTriangle className="w-3 h-3" /> Snapping
                </p>
                <p>Snap distance is in world meters. At high zoom levels, reduce distance for precision.</p>
              </div>
            </div>
          </CollapsibleSection>
        )}

        {/* Active drawings list */}
        {annotations.length > 0 && (
          <CollapsibleSection title={`Annotations (${annotations.length})`} defaultOpen={false}>
            <div className="space-y-1 pt-1 max-h-[200px] overflow-auto">
              {annotations.slice(-10).reverse().map((ann) => (
                <div key={ann.id} className="flex items-center justify-between p-2 bg-spatial-bg-tertiary rounded hover:bg-spatial-panel-hover transition-colors">
                  <div className="flex items-center gap-2">
                    <div className="w-6 h-6 rounded flex items-center justify-center" style={{ backgroundColor: ann.style.color }}>
                      {ann.type === 'point' && <MapPin className="w-3 h-3 text-white" />}
                      {ann.type === 'line' && <Minus className="w-3 h-3 text-white" />}
                      {ann.type === 'polygon' && <Edit2 className="w-3 h-3 text-white" />}
                    </div>
                    <span className="text-sm text-spatial-text truncate max-w-[150px]">{ann.properties.name}</span>
                  </div>
                  <Button variant="ghost" size="sm" onClick={() => removeAnnotation(ann.id)}>
                    <Trash2 className="w-3 h-3" />
                  </Button>
                </div>
              ))}
            </div>
          </CollapsibleSection>
        )}

        {/* Clear all */}
        {(annotations.length > 0 || measurements.length > 0) && (
          <Button variant="danger" size="sm" className="w-full" onClick={() => { /* clear all */ }}>
            <Trash2 className="w-4 h-4 mr-1" /> Clear All Drawings
          </Button>
        )}
      </div>
    </Panel>
  );
}

// Export a hook for the 3D viewport to use
export function useDrawingMode() {
  const [state, setState] = useState({ mode: 'none' as DrawMode, drawing: false, vertices: [] as THREE.Vector3[] });
  
  // This would be connected to the actual drawing state
  return { ...state, setState };
}