import { useState, useEffect, useRef, useCallback } from 'react';
import { useWorldStore } from '../../stores/worldStore';
import { useProjectStore } from '../../stores/projectStore';
import { useHistoryStore } from '../../stores/historyStore';
import * as THREE from 'three';

interface Command {
  id: string;
  label: string;
  description: string;
  category: string;
  shortcut?: string;
  action: () => void;
  keywords: string[];
  disabled?: boolean;
}

export function CommandPalette() {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const { 
    visualizationMode, 
    setVisualizationMode, 
    terrainExaggeration, 
    setTerrainExaggeration,
    preferences,
    updatePreferences,
    layers,
    camera,
    resetCamera
  } = useWorldStore();

  const { currentProject, createProject, saveProject, loadProject } = useProjectStore();
  const { undo, redo, canUndo, canRedo } = useHistoryStore();

  const commands = useCallback((): Command[] => [
    // View commands
    { id: 'view.terrain', label: 'Terrain View', description: 'Switch to terrain visualization', category: 'View', shortcut: '1', action: () => setVisualizationMode('terrain'), keywords: ['terrain', 'view', 'map', '3d'] },
    { id: 'view.buildings', label: 'Buildings View', description: 'Focus on buildings', category: 'View', shortcut: '2', action: () => setVisualizationMode('building'), keywords: ['buildings', 'view', '3d', 'city'] },
    { id: 'view.wireframe', label: 'Wireframe View', description: 'Show wireframe mode', category: 'View', shortcut: '3', action: () => setVisualizationMode('wireframe'), keywords: ['wireframe', 'debug', 'view'] },
    { id: 'view.data', label: 'Data View', description: 'Show raw data visualization', category: 'View', shortcut: '4', action: () => setVisualizationMode('data'), keywords: ['data', 'analysis', 'view'] },
    { id: 'view.custom', label: 'Custom View', description: 'Custom visualization mode', category: 'View', shortcut: '5', action: () => setVisualizationMode('custom'), keywords: ['custom', 'view'] },
    { id: 'view.reset', label: 'Reset Camera', description: 'Reset camera to default position', category: 'View', shortcut: 'R', action: resetCamera, keywords: ['reset', 'camera', 'home', 'default'] },
    { id: 'view.toggleAtmosphere', label: 'Toggle Atmosphere', description: 'Show/hide atmospheric effects', category: 'View', action: () => { /* TODO: add atmosphere toggle */ }, keywords: ['atmosphere', 'sky', 'fog', 'toggle'] },
    { id: 'view.toggleClouds', label: 'Toggle Clouds', description: 'Show/hide volumetric clouds', category: 'View', action: () => { /* TODO: add clouds toggle */ }, keywords: ['clouds', 'weather', 'sky', 'toggle'] },
    
    // Terrain commands
    { id: 'terrain.exaggeration.up', label: 'Increase Terrain Exaggeration', description: 'Increase vertical exaggeration', category: 'Terrain', shortcut: '↑', action: () => setTerrainExaggeration(Math.min(10, terrainExaggeration + 0.5)), keywords: ['terrain', 'exaggeration', 'height', 'increase', 'vertical'] },
    { id: 'terrain.exaggeration.down', label: 'Decrease Terrain Exaggeration', description: 'Decrease vertical exaggeration', category: 'Terrain', shortcut: '↓', action: () => setTerrainExaggeration(Math.max(0.1, terrainExaggeration - 0.5)), keywords: ['terrain', 'exaggeration', 'height', 'decrease', 'vertical'] },
    { id: 'terrain.exaggeration.reset', label: 'Reset Terrain Exaggeration', description: 'Reset to 1.0', category: 'Terrain', action: () => setTerrainExaggeration(1.0), keywords: ['terrain', 'exaggeration', 'reset', 'default'] },
    
    // Quality commands
    { id: 'quality.low', label: 'Low Quality', description: 'Set render quality to low', category: 'Quality', action: () => updatePreferences({ quality: 'low' }), keywords: ['quality', 'low', 'performance', 'fps'] },
    { id: 'quality.medium', label: 'Medium Quality', description: 'Set render quality to medium', category: 'Quality', action: () => updatePreferences({ quality: 'medium' }), keywords: ['quality', 'medium', 'balanced'] },
    { id: 'quality.high', label: 'High Quality', description: 'Set render quality to high', category: 'Quality', action: () => updatePreferences({ quality: 'high' }), keywords: ['quality', 'high', 'visual'] },
    { id: 'quality.ultra', label: 'Ultra Quality', description: 'Set render quality to ultra', category: 'Quality', action: () => updatePreferences({ quality: 'ultra' }), keywords: ['quality', 'ultra', 'maximum', 'best'] },
    
    // Project commands
    { id: 'project.new', label: 'New Project', description: 'Create a new project', category: 'Project', shortcut: 'Ctrl+N', action: () => createProject('Untitled Project'), keywords: ['new', 'project', 'create', 'file'] },
    { id: 'project.save', label: 'Save Project', description: 'Save current project', category: 'Project', shortcut: 'Ctrl+S', action: () => saveProject(), keywords: ['save', 'project', 'file'] },
    { id: 'project.load', label: 'Load Project', description: 'Load existing project', category: 'Project', shortcut: 'Ctrl+O', action: () => { /* trigger file dialog */ }, keywords: ['load', 'open', 'project', 'file'] },
    { id: 'project.export', label: 'Export Project', description: 'Export project as JSON', category: 'Project', action: async () => { if (currentProject) { const json = await useProjectStore.getState().exportProject(currentProject.id); navigator.clipboard.writeText(json); } }, keywords: ['export', 'project', 'json', 'backup'] },
    
    // History commands
    { id: 'history.undo', label: 'Undo', description: 'Undo last action', category: 'History', shortcut: 'Ctrl+Z', action: undo, disabled: !canUndo(), keywords: ['undo', 'back', 'reverse'] },
    { id: 'history.redo', label: 'Redo', description: 'Redo last undone action', category: 'History', shortcut: 'Ctrl+Shift+Z', action: redo, disabled: !canRedo(), keywords: ['redo', 'forward', 'repeat'] },
    { id: 'history.clear', label: 'Clear History', description: 'Clear all history', category: 'History', action: () => useHistoryStore.getState().clearHistory(), keywords: ['clear', 'history', 'reset'] },
    
    // Layer commands
    { id: 'layer.add', label: 'Add Layer', description: 'Add new data layer', category: 'Layers', shortcut: 'Ctrl+L', action: () => { /* open layer dialog */ }, keywords: ['layer', 'add', 'new', 'data'] },
    { id: 'layer.toggle', label: 'Toggle Active Layer', description: 'Toggle visibility of active layer', category: 'Layers', shortcut: 'Space', action: () => { const active = layers.find(l => l.id === useWorldStore.getState().activeLayerId); if (active) useWorldStore.getState().toggleLayerVisibility(active.id); }, keywords: ['layer', 'toggle', 'visibility', 'hide', 'show'] },
    { id: 'layer.remove', label: 'Remove Active Layer', description: 'Remove the active layer', category: 'Layers', shortcut: 'Delete', action: () => { const activeId = useWorldStore.getState().activeLayerId; if (activeId) useWorldStore.getState().removeLayer(activeId); }, keywords: ['layer', 'remove', 'delete'] },
    
    // Tools commands
    { id: 'tool.measure.distance', label: 'Measure Distance', description: 'Measure distance between points', category: 'Tools', shortcut: 'M', action: () => { /* activate measure tool */ }, keywords: ['measure', 'distance', 'length', 'tool'] },
    { id: 'tool.measure.area', label: 'Measure Area', description: 'Measure area of polygon', category: 'Tools', action: () => { /* activate area tool */ }, keywords: ['measure', 'area', 'polygon', 'tool'] },
    { id: 'tool.measure.elevation', label: 'Elevation Profile', description: 'Show elevation profile along line', category: 'Tools', action: () => { /* activate elevation tool */ }, keywords: ['elevation', 'profile', 'height', 'tool'] },
    { id: 'tool.annotation.point', label: 'Add Point Annotation', description: 'Add a point annotation', category: 'Tools', action: () => { /* activate point annotation */ }, keywords: ['annotation', 'point', 'marker', 'note'] },
    { id: 'tool.annotation.line', label: 'Add Line Annotation', description: 'Add a line annotation', category: 'Tools', action: () => { /* activate line annotation */ }, keywords: ['annotation', 'line', 'path', 'note'] },
    { id: 'tool.annotation.polygon', label: 'Add Polygon Annotation', description: 'Add a polygon annotation', category: 'Tools', action: () => { /* activate polygon annotation */ }, keywords: ['annotation', 'polygon', 'area', 'note'] },
    
    // Navigation commands
    { id: 'nav.north', label: 'North Up', description: 'Reset bearing to north', category: 'Navigation', shortcut: 'N', action: () => useWorldStore.getState().setCamera({ bearing: 0 }), keywords: ['north', 'bearing', 'reset', 'compass'] },
    { id: 'nav.topdown', label: 'Top Down View', description: 'Set pitch to -90 (top down)', category: 'Navigation', shortcut: 'T', action: () => useWorldStore.getState().setCamera({ pitch: -90 }), keywords: ['top', 'down', 'plan', 'view', 'pitch'] },
    { id: 'nav.perspective', label: 'Perspective View', description: 'Set pitch to -45', category: 'Navigation', shortcut: 'P', action: () => useWorldStore.getState().setCamera({ pitch: -45 }), keywords: ['perspective', '3d', 'view', 'pitch'] },
    { id: 'nav.zoomIn', label: 'Zoom In', description: 'Zoom in', category: 'Navigation', shortcut: '+', action: () => useWorldStore.getState().setCamera({ zoom: camera.zoom + 1 }), keywords: ['zoom', 'in', 'closer'] },
    { id: 'nav.zoomOut', label: 'Zoom Out', description: 'Zoom out', category: 'Navigation', shortcut: '-', action: () => useWorldStore.getState().setCamera({ zoom: Math.max(1, camera.zoom - 1) }), keywords: ['zoom', 'out', 'farther'] },
    
    // Display commands
    { id: 'display.coordinates', label: 'Toggle Coordinates', description: 'Show/hide coordinate display', category: 'Display', action: () => updatePreferences({ showCoordinates: !preferences.showCoordinates }), keywords: ['coordinates', 'lat', 'lon', 'position', 'toggle'] },
    { id: 'display.scale', label: 'Toggle Scale Bar', description: 'Show/hide scale bar', category: 'Display', action: () => updatePreferences({ showScale: !preferences.showScale }), keywords: ['scale', 'bar', 'distance', 'toggle'] },
    { id: 'display.compass', label: 'Toggle Compass', description: 'Show/hide compass', category: 'Display', action: () => updatePreferences({ showCompass: !preferences.showCompass }), keywords: ['compass', 'north', 'direction', 'toggle'] },
    { id: 'display.grid', label: 'Toggle Grid', description: 'Show/hide coordinate grid', category: 'Display', action: () => { /* toggle grid */ }, keywords: ['grid', 'lines', 'coordinates', 'toggle'] },
    { id: 'display.fullscreen', label: 'Toggle Fullscreen', description: 'Enter/exit fullscreen', category: 'Display', shortcut: 'F11', action: () => useWorldStore.getState().setFullscreen(!useWorldStore.getState().isFullscreen), keywords: ['fullscreen', 'full', 'screen', 'toggle'] },
    
    // Settings commands
    { id: 'settings.units.metric', label: 'Metric Units', description: 'Use metric units', category: 'Settings', action: () => updatePreferences({ units: 'metric' }), keywords: ['units', 'metric', 'meters', 'kilometers'] },
    { id: 'settings.units.imperial', label: 'Imperial Units', description: 'Use imperial units', category: 'Settings', action: () => updatePreferences({ units: 'imperial' }), keywords: ['units', 'imperial', 'feet', 'miles'] },
    { id: 'settings.theme.dark', label: 'Dark Theme', description: 'Switch to dark theme', category: 'Settings', action: () => updatePreferences({ theme: 'dark' }), keywords: ['theme', 'dark', 'night'] },
    { id: 'settings.theme.light', label: 'Light Theme', description: 'Switch to light theme', category: 'Settings', action: () => updatePreferences({ theme: 'light' }), keywords: ['theme', 'light', 'day'] },
    { id: 'settings.coords.decimal', label: 'Decimal Degrees', description: 'Show coordinates in decimal degrees', category: 'Settings', action: () => updatePreferences({ coordinateFormat: 'decimal' }), keywords: ['coordinates', 'format', 'decimal', 'degrees'] },
    { id: 'settings.coords.dms', label: 'Degrees Minutes Seconds', description: 'Show coordinates in DMS', category: 'Settings', action: () => updatePreferences({ coordinateFormat: 'dms' }), keywords: ['coordinates', 'format', 'dms', 'degrees', 'minutes', 'seconds'] },
  ], [
    visualizationMode, setVisualizationMode, terrainExaggeration, setTerrainExaggeration,
    preferences, updatePreferences, layers, camera, resetCamera,
    currentProject, createProject, saveProject, loadProject,
    undo, redo, canUndo, canRedo
  ]);

  // Filter commands based on query
  const filteredCommands = commands().filter(cmd => {
    const search = query.toLowerCase();
    return cmd.label.toLowerCase().includes(search) ||
           cmd.description.toLowerCase().includes(search) ||
           cmd.category.toLowerCase().includes(search) ||
           cmd.keywords.some(k => k.toLowerCase().includes(search)) ||
           cmd.shortcut?.toLowerCase().includes(search);
  });

  // Group by category
  const groupedCommands = filteredCommands.reduce((acc, cmd) => {
    if (!acc[cmd.category]) acc[cmd.category] = [];
    acc[cmd.category].push(cmd);
    return acc;
  }, {} as Record<string, Command[]>);

  // Handle keyboard
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setIsOpen(true);
        setQuery('');
        setSelectedIndex(0);
      }
      
      if (isOpen) {
        if (e.key === 'Escape') {
          setIsOpen(false);
        } else if (e.key === 'ArrowDown') {
          e.preventDefault();
          setSelectedIndex(prev => Math.min(prev + 1, filteredCommands.length - 1));
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          setSelectedIndex(prev => Math.max(prev - 1, 0));
        } else if (e.key === 'Enter') {
          e.preventDefault();
          const cmd = filteredCommands[selectedIndex];
          if (cmd && !cmd.disabled) {
            cmd.action();
            setIsOpen(false);
            setQuery('');
          }
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, filteredCommands, selectedIndex]);

  // Focus input when opened
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [isOpen]);

  // Scroll selected into view
  useEffect(() => {
    const selected = listRef.current?.querySelector('[data-selected="true"]');
    selected?.scrollIntoView({ block: 'nearest' });
  }, [selectedIndex]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-16 px-4">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setIsOpen(false)} />
      
      <div className="relative w-full max-w-2xl bg-spatial-panel border border-spatial-border rounded-xl shadow-2xl overflow-hidden animate-slide-down">
        {/* Search Input */}
        <div className="p-4 border-b border-spatial-border">
          <div className="relative">
            <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-spatial-text-muted" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={e => { setQuery(e.target.value); setSelectedIndex(0); }}
              placeholder="Type a command or search... (⌘K to open)"
              className="w-full pl-10 pr-4 py-3 bg-spatial-bg border border-spatial-border rounded-lg text-spatial-text focus:outline-none focus:ring-2 focus:ring-spatial-accent focus:border-transparent"
              autoComplete="off"
              spellCheck={false}
            />
            <kbd className="absolute right-3 top-1/2 -translate-y-1/2 px-2 py-1 text-xs bg-spatial-bg border border-spatial-border rounded text-spatial-text-muted">⌘K</kbd>
          </div>
        </div>

        {/* Results */}
        <div ref={listRef} className="max-h-96 overflow-y-auto">
          {Object.entries(groupedCommands).map(([category, cmds]) => (
            <div key={category} className="py-2">
              <div className="px-4 py-1 text-xs font-semibold text-spatial-text-muted uppercase tracking-wider border-b border-spatial-border/50">
                {category}
              </div>
              {cmds.map((cmd, idx) => {
                const globalIndex = filteredCommands.indexOf(cmd);
                const isSelected = globalIndex === selectedIndex;
                return (
                  <button
                    key={cmd.id}
                    data-selected={isSelected}
                    onClick={() => { if (!cmd.disabled) { cmd.action(); setIsOpen(false); setQuery(''); } }}
                    onMouseEnter={() => setSelectedIndex(globalIndex)}
                    className={`w-full px-4 py-3 text-left transition-colors ${
                      isSelected 
                        ? 'bg-spatial-accent/10 text-spatial-text' 
                        : 'hover:bg-spatial-bg/50 text-spatial-text-secondary'
                    } ${cmd.disabled ? 'opacity-50 cursor-not-allowed' : ''}`}
                  >
                    <div className="flex items-center justify-between gap-4">
                      <div className="flex-1 min-w-0">
                        <div className="font-medium truncate">{cmd.label}</div>
                        <div className="text-sm text-spatial-text-muted truncate">{cmd.description}</div>
                      </div>
                      {cmd.shortcut && (
                        <kbd className="px-2 py-0.5 text-xs bg-spatial-bg border border-spatial-border rounded font-mono text-spatial-text-muted whitespace-nowrap">
                          {cmd.shortcut}
                        </kbd>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          ))}
          
          {filteredCommands.length === 0 && (
            <div className="px-4 py-8 text-center text-spatial-text-muted">
              No commands found for "{query}"
            </div>
          )}
        </div>

        {/* Hint */}
        <div className="px-4 py-3 border-t border-spatial-border bg-spatial-bg/50">
          <div className="flex items-center justify-center gap-4 text-xs text-spatial-text-muted">
            <span>↑↓ Navigate</span>
            <span>↵ Execute</span>
            <span>Esc Close</span>
            <span>⌘K Toggle</span>
          </div>
        </div>
      </div>
    </div>
  );
}