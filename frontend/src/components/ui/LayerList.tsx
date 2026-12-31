import { useState } from 'react';
import { clsx } from 'clsx';
import { Eye, EyeOff, Layers, MoreVertical, Trash2, Edit2, Copy, ChevronRight } from 'lucide-react';
import { Button } from './Button';
import { Panel, CollapsibleSection } from './Panel';
import { useWorldStore } from '../../stores/worldStore';
import type { Layer, LayerType } from '../../types';

const LAYER_TYPE_ICONS: Record<LayerType, React.ReactNode> = {
  terrain: <Layers className="w-4 h-4" />,
  buildings: <Layers className="w-4 h-4" />,
  roads: <Layers className="w-4 h-4" />,
  boundaries: <Layers className="w-4 h-4" />,
  poi: <Layers className="w-4 h-4" />,
  imported: <Layers className="w-4 h-4" />,
  environmental: <Layers className="w-4 h-4" />,
  annotations: <Layers className="w-4 h-4" />,
  measurements: <Layers className="w-4 h-4" />,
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
}

function LayerItem({ layer, index, onSelect, onReorder }: LayerItemProps) {
  const { activeLayerId, updateLayerStyle, toggleLayerVisibility, removeLayer, setActiveLayer } = useWorldStore();
  const [showMenu, setShowMenu] = useState(false);
  const isActive = activeLayerId === layer.id;

  const handleOpacityChange = (value: number) => {
    updateLayerStyle(layer.id, { opacity: value });
  };

  const handleColorChange = (color: string) => {
    updateLayerStyle(layer.id, { color });
  };

  return (
    <div className={clsx('group relative', isActive && 'bg-spatial-accent-dim/20')}>
      <div className="flex items-center gap-2 px-2 py-2 rounded-md hover:bg-spatial-bg-tertiary transition-colors">
        <Button
          variant="ghost"
          size="sm"
          className="opacity-0 group-hover:opacity-100 transition-opacity"
          onClick={() => setShowMenu(true)}
          aria-label="Layer options"
        >
          <MoreVertical className="w-4 h-4" />
        </Button>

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

        <div
          className={clsx('w-6 h-6 rounded flex-shrink-0 flex items-center justify-center', 'bg-spatial-bg-tertiary border border-spatial-border')}
          style={{ backgroundColor: layer.style.color || '#22d3ee' }}
        >
          {LAYER_TYPE_ICONS[layer.type]}
        </div>

        <div className="flex-1 min-w-0" onClick={() => onSelect(layer.id)}>
          <p className="text-sm font-medium text-spatial-text truncate">{layer.name}</p>
          <p className="text-xs text-spatial-text-muted truncate">
            {LAYER_TYPE_LABELS[layer.type]} • {layer.metadata.featureCount} features
          </p>
        </div>

        <input
          type="range"
          min="0"
          max="100"
          value={Math.round(layer.style.opacity * 100)}
          onChange={(e) => handleOpacityChange(Number(e.target.value) / 100)}
          className="w-20 opacity-0 group-hover:opacity-100 transition-opacity"
          aria-label="Layer opacity"
        />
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
                <Edit2 className="w-4 h-4" /> Select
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

      {isActive && (
        <div className="mt-1 ml-8 space-y-2 pb-2 animate-slide-down">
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
                className="w-8 h-8 rounded border border-spatial-border cursor-pointer"
              />
            </div>
          )}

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

export function LayerList() {
  const { layers, activeLayerId, reorderLayers, addLayer, setActiveLayer } = useWorldStore();
  const [draggingId, setDraggingId] = useState<string | null>(null);

  const handleDragStart = (e: React.DragEvent, layerId: string) => {
    setDraggingId(layerId);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
  };

  const handleDrop = (e: React.DragEvent, targetId: string) => {
    e.preventDefault();
    if (!draggingId || draggingId === targetId) return;

    const layerIds = layers.map((l) => l.id);
    const fromIndex = layerIds.indexOf(draggingId);
    const toIndex = layerIds.indexOf(targetId);

    const newLayerIds = [...layerIds];
    const [removed] = newLayerIds.splice(fromIndex, 1);
    newLayerIds.splice(toIndex, 0, removed);

    reorderLayers(newLayerIds);
    setDraggingId(null);
  };

  const handleDragEnd = () => setDraggingId(null);

  const sortedLayers = [...layers].sort((a, b) => a.order - b.order);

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
              />
            ))}
          </div>
        )}
      </div>
      <div className="border-t border-spatial-border pt-3">
        <Button variant="secondary" size="sm" className="w-full" onClick={() => { /* add layer dialog */ }}>
          <span className="flex items-center justify-center gap-2">
            <span>+</span> Add Layer
          </span>
        </Button>
      </div>
    </Panel>
  );
}