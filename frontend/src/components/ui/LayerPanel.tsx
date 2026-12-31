import { useState, useRef, useEffect } from 'react';
import { clsx } from 'clsx';
import { 
  Eye, EyeOff, Layers, MoreVertical, Trash2, Copy, 
  ChevronRight, ChevronDown, GripVertical, Lock, Unlock,
  Palette, Sliders, FolderOpen, Folder, MapPin, 
  Square, Map, Grid, Type, RotateCcw, Mountain
} from 'lucide-react';
import { Button } from './Button';
import { Panel, CollapsibleSection } from './Panel';
import { useWorldStore } from '../../stores/worldStore';
import type { Layer, LayerType } from '../../types';

const LAYER_TYPE_ICONS: Record<LayerType, React.ReactNode> = {
  terrain: <Mountain className="w-4 h-4" />,
  buildings: <Square className="w-4 h-4" />,
  roads: <Map className="w-4 h-4" />,
  boundaries: <MapPin className="w-4 h-4" />,
  poi: <MapPin className="w-4 h-4" />,
  imported: <FolderOpen className="w-4 h-4" />,
  environmental: <Grid className="w-4 h-4" />,
  annotations: <Type className="w-4 h-4" />,
  measurements: <RotateCcw className="w-4 h-4" />,
  custom: <Layers className="w-4 h-4" />,
};

const LAYER_TYPE_LABELS: Record<LayerType, string> = {
  terrain: 'Terrain',
  buildings: 'Buildings',
  roads: 'Roads',
  boundaries: 'Boundaries',
  poi: 'Points of Interest',
  imported: 'Imported Data',
  environmental: 'Environmental',
  annotations: 'Annotations',
  measurements: 'Measurements',
  custom: 'Custom',
};

interface LayerItemProps {
  layer: Layer;
  index: number;
  onSelect: (layerId: string) => void;
  onReorder: (layerIds: string[]) => void;
  draggingId: string | null;
  setDraggingId: (id: string | null) => void;
}

function LayerItem({ layer, index, onSelect, onReorder, draggingId, setDraggingId }: LayerItemProps) {
  const { 
    activeLayerId, updateLayerStyle, toggleLayerVisibility, 
    removeLayer, setActiveLayer, layers 
  } = useWorldStore();
  const [showMenu, setShowMenu] = useState(false);
  const [showStyle, setShowStyle] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const isActive = activeLayerId === layer.id;
  const dragRef = useRef<HTMLDivElement>(null);

  const handleOpacityChange = (value: number) => {
    updateLayerStyle(layer.id, { opacity: value });
  };

  const handleColorChange = (color: string) => {
    updateLayerStyle(layer.id, { color });
  };

  const handleDragStart = (e: React.DragEvent) => {
    setDraggingId(layer.id);
    e.dataTransfer.effectAllowed = 'move';
    dragRef.current?.classList.add('dragging');
  };

  const handleDragEnd = () => {
    setDraggingId(null);
    dragRef.current?.classList.remove('dragging');
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    if (!draggingId || draggingId === layer.id) return;

    const layerIds = layers.map((l) => l.id);
    const fromIndex = layerIds.indexOf(draggingId);
    const toIndex = layerIds.indexOf(layer.id);

    const newLayerIds = [...layerIds];
    const [removed] = newLayerIds.splice(fromIndex, 1);
    newLayerIds.splice(toIndex, 0, removed);

    onReorder(newLayerIds);
    setDraggingId(null);
  };

  return (
    <div 
      ref={dragRef}
      className={clsx('group relative', isActive && 'bg-spatial-accent-dim/20 border-l-2 border-spatial-accent', draggingId === layer.id && 'opacity-50')}
      draggable
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
    >
      <div className="flex items-center gap-2 px-2 py-2 rounded-md hover:bg-spatial-bg-tertiary transition-colors">
        <button
          className={clsx('w-6 h-6 flex items-center justify-center rounded hover:bg-spatial-bg-tertiary transition-colors cursor-grab active:cursor-grabbing', draggingId === layer.id && 'bg-spatial-accent-dim')}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
          aria-label="Drag to reorder"
        >
          <GripVertical className="w-4 h-4 text-spatial-text-muted" />
        </button>

        <Button
          variant="ghost"
          size="sm"
          className="flex-shrink-0 p-1"
          onClick={() => toggleLayerVisibility(layer.id)}
          aria-label={layer.style.visible ? 'Hide layer' : 'Show layer'}
          aria-pressed={layer.style.visible}
        >
          {layer.style.visible ? (
            <Eye className="w-4 h-4 text-spatial-text" />
          ) : (
            <EyeOff className="w-4 h-4 text-spatial-text-muted" />
          )}
        </Button>

        <Button
          variant="ghost"
          size="sm"
          className="flex-shrink-0 p-1"
          onClick={() => { layer.style.locked ? updateLayerStyle(layer.id, { locked: false }) : updateLayerStyle(layer.id, { locked: true }) }}
          aria-label={layer.style.locked ? 'Unlock layer' : 'Lock layer'}
          aria-pressed={layer.style.locked}
        >
          {layer.style.locked ? (
            <Lock className="w-4 h-4 text-spatial-warning" />
          ) : (
            <Unlock className="w-4 h-4 text-spatial-text-muted" />
          )}
        </Button>

        <div
          className={clsx('w-8 h-8 rounded flex-shrink-0 flex items-center justify-center border', 'bg-spatial-bg-tertiary border-spatial-border')}
          style={{ backgroundColor: layer.style.color || '#22d3ee' }}
        >
          {LAYER_TYPE_ICONS[layer.type]}
        </div>

        <div className="flex-1 min-w-0" onClick={() => onSelect(layer.id)}>
          <p className="text-sm font-medium text-spatial-text truncate">{layer.name}</p>
          <p className="text-xs text-spatial-text-muted truncate flex items-center gap-1">
            <span>{LAYER_TYPE_LABELS[layer.type]}</span>
            <span className="text-spatial-border">•</span>
            <span>{layer.metadata.featureCount} features</span>
            {layer.style.locked && <span className="text-spatial-warning">🔒</span>}
          </p>
        </div>

        <input
          type="range"
          min="0"
          max="100"
          value={Math.round(layer.style.opacity * 100)}
          onChange={(e) => handleOpacityChange(Number(e.target.value) / 100)}
          className="w-24 opacity-0 group-hover:opacity-100 transition-opacity"
          aria-label="Layer opacity"
        />

        <Button
          variant="ghost"
          size="sm"
          className="opacity-0 group-hover:opacity-100 transition-opacity"
          onClick={() => setShowMenu(true)}
          aria-label="Layer options"
        >
          <MoreVertical className="w-4 h-4" />
        </Button>
      </div>

      {showMenu && (
        <>
          <div className="fixed inset-0 z-20" onClick={() => setShowMenu(false)} />
          <div className="fixed z-30 spatial-panel shadow-dropdown min-w-[180px] animate-scale-in" style={{ top: 0, left: 0 }}>
            <div className="p-1">
              <button
                className="w-full flex items-center gap-2 px-2 py-1.5 text-sm text-spatial-text hover:bg-spatial-bg-tertiary rounded"
                onClick={() => { setActiveLayer(layer.id); setShowMenu(false); }}
              >
                <MapPin className="w-4 h-4" /> Zoom to Layer
              </button>
              <button
                className="w-full flex items-center gap-2 px-2 py-1.5 text-sm text-spatial-text hover:bg-spatial-bg-tertiary rounded"
                onClick={() => { setShowStyle(true); setShowMenu(false); }}
              >
                <Palette className="w-4 h-4" /> Style
              </button>
              <button
                className="w-full flex items-center gap-2 px-2 py-1.5 text-sm text-spatial-text hover:bg-spatial-bg-tertiary rounded"
                onClick={() => { /* duplicate logic */ setShowMenu(false); }}
              >
                <Copy className="w-4 h-4" /> Duplicate
              </button>
              <hr className="my-1 border-spatial-border" />
              <button
                className="w-full flex items-center gap-2 px-2 py-1.5 text-sm text-spatial-error hover:bg-spatial-error/10 rounded"
                onClick={() => { removeLayer(layer.id); setShowMenu(false); }}
              >
                <Trash2 className="w-4 h-4" /> Delete
              </button>
            </div>
          </div>
        </>
      )}

      {expanded && (
        <div className="mt-1 ml-8 space-y-2 pb-2 animate-slide-down border-l-2 border-spatial-border pl-3">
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
              onChange={(e) => handleOpacityChange(Number(e.target.value) / 100)}
              className="w-full"
            />
          </div>

          {layer.style.color && (
            <div>
              <label className="text-xs text-spatial-text-secondary mb-1 block">Color</label>
              <input
                type="color"
                value={layer.style.color}
                onChange={(e) => handleColorChange(e.target.value)}
                className="w-10 h-10 rounded border border-spatial-border cursor-pointer"
              />
            </div>
          )}

          <label className="flex items-center gap-2 text-xs text-spatial-text-secondary">
            <input
              type="checkbox"
              checked={layer.style.visible}
              onChange={(e) => toggleLayerVisibility(layer.id)}
              className="w-4 h-4 accent-spatial-accent rounded border-spatial-border bg-spatial-bg-tertiary"
            />
            Visible
          </label>

          <label className="flex items-center gap-2 text-xs text-spatial-text-secondary">
            <input
              type="checkbox"
              checked={layer.style.locked || false}
              onChange={(e) => updateLayerStyle(layer.id, { locked: e.target.checked })}
              className="w-4 h-4 accent-spatial-accent rounded border-spatial-border bg-spatial-bg-tertiary"
            />
            Locked
          </label>

          {layer.type === 'buildings' && layer.style.extrusionHeight !== undefined && (
            <div>
              <label className="flex items-center justify-between text-xs text-spatial-text-secondary mb-1">
                <span>Extrusion</span>
                <span>{layer.style.extrusionHeight}x</span>
              </label>
              <input
                type="range"
                min="0.1"
                max="5"
                step="0.1"
                value={layer.style.extrusionHeight}
                onChange={(e) => updateLayerStyle(layer.id, { extrusionHeight: Number(e.target.value) })}
                className="w-full"
              />
            </div>
          )}

          {['annotations', 'measurements', 'imported'].includes(layer.type) && (
            <div>
              <label className="flex items-center justify-between text-xs text-spatial-text-secondary mb-1">
                <span>Point Size</span>
                <span>{layer.style.pointRadius || 10}px</span>
              </label>
              <input
                type="range"
                min="2"
                max="50"
                step="1"
                value={layer.style.pointRadius || 10}
                onChange={(e) => updateLayerStyle(layer.id, { pointRadius: Number(e.target.value) })}
                className="w-full"
              />
            </div>
          )}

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
      )}
    </div>
  );
}

export function LayerPanel() {
  const { layers, activeLayerId, reorderLayers, addLayer, setActiveLayer, toggleLayerVisibility, removeLayer } = useWorldStore();
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [showAddDialog, setShowAddDialog] = useState(false);
  const [newLayerName, setNewLayerName] = useState('');
  const [newLayerType, setNewLayerType] = useState<LayerType>('imported');

  const sortedLayers = [...layers].sort((a, b) => a.order - b.order);

  const handleAddLayer = () => {
    const newLayer: Layer = {
      id: `layer-${Date.now()}`,
      name: newLayerName || `${LAYER_TYPE_LABELS[newLayerType]} ${layers.length + 1}`,
      type: newLayerType,
      style: {
        visible: true,
        opacity: 1,
        color: '#22d3ee',
        lineWidth: 2,
        fillOpacity: 0.3,
        pointRadius: 10,
        extrusionHeight: 1,
        wireframe: false,
      },
      source: {
        id: `source-${Date.now()}`,
        name: newLayerName || `${LAYER_TYPE_LABELS[newLayerType]}`,
        provider: 'user',
        license: 'User created',
        attribution: 'User created data',
        coverage: { minLon: -180, minLat: -90, maxLon: 180, maxLat: 90 },
        retrievalDate: new Date().toISOString(),
        limitations: [],
      },
      metadata: {
        featureCount: 0,
        geometryTypes: [],
        properties: {},
        bbox: { minLon: -180, minLat: -90, maxLon: 180, maxLat: 90 },
        crs: 'EPSG:4326',
      },
      order: layers.length,
      enabled: true,
    };
    addLayer(newLayer);
    setActiveLayer(newLayer.id);
    setShowAddDialog(false);
    setNewLayerName('');
  };

  return (
    <Panel title="Layers" icon={<Layers className="w-4 h-4" />}>
      <div className="flex-1 overflow-auto">
        {sortedLayers.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-spatial-text-muted py-8">
            <Layers className="w-12 h-12 mb-3 opacity-30" />
            <p className="text-sm">No layers added</p>
            <p className="text-xs mt-1">Click + to add a layer</p>
          </div>
        ) : (
          <div className="space-y-1">
            {sortedLayers.map((layer, index) => (
              <LayerItem
                key={layer.id}
                layer={layer}
                index={index}
                onSelect={setActiveLayer}
                onReorder={reorderLayers}
                draggingId={draggingId}
                setDraggingId={setDraggingId}
              />
            ))}
          </div>
        )}
      </div>
      <div className="border-t border-spatial-border pt-3 space-y-2">
        <Button variant="secondary" size="sm" className="w-full" onClick={() => setShowAddDialog(true)}>
          <span className="flex items-center justify-center gap-2">
            <span>+</span> Add Layer
          </span>
        </Button>
        <Button variant="ghost" size="sm" className="w-full" onClick={() => { /* import file */ }}>
          <span className="flex items-center justify-center gap-2">
            <FolderOpen className="w-4 h-4" /> Import File
          </span>
        </Button>
      </div>

      {showAddDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-spatial-bg/80 backdrop-blur-sm">
          <div className="spatial-panel w-full max-w-md animate-scale-in">
            <div className="p-4 space-y-4">
              <h3 className="text-lg font-semibold text-spatial-text">Add New Layer</h3>
              <div>
                <label className="block text-xs font-medium text-spatial-text-secondary mb-1">Name</label>
                <input
                  type="text"
                  value={newLayerName}
                  onChange={(e) => setNewLayerName(e.target.value)}
                  placeholder="Layer name"
                  className="spatial-input"
                  autoFocus
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-spatial-text-secondary mb-1">Type</label>
                <select
                  value={newLayerType}
                  onChange={(e) => setNewLayerType(e.target.value as LayerType)}
                  className="spatial-select w-full"
                >
                  {Object.entries(LAYER_TYPE_LABELS).map(([key, label]) => (
                    <option key={key} value={key}>{label}</option>
                  ))}
                </select>
              </div>
              <div className="flex gap-2 pt-2">
                <Button variant="secondary" size="sm" className="flex-1" onClick={() => setShowAddDialog(false)}>
                  Cancel
                </Button>
                <Button variant="primary" size="sm" className="flex-1" onClick={handleAddLayer}>
                  Add Layer
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </Panel>
  );
}