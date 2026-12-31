import { useState, useEffect, useCallback } from 'react';
import { clsx } from 'clsx';
import { 
  Bookmark, Plus, Trash2, Navigation, MapPin, 
  ChevronRight, Eye, Home, Mountain 
} from 'lucide-react';
import { Button } from './Button';
import { Panel, CollapsibleSection } from './Panel';
import { useWorldStore } from '../../stores/worldStore';

interface CameraBookmark {
  id: string;
  name: string;
  camera: {
    position: [number, number, number];
    target: [number, number, number];
    zoom: number;
    bearing: number;
    pitch: number;
  };
  viewport: {
    center: { longitude: number; latitude: number };
    zoom: number;
    bearing: number;
    pitch: number;
  };
  createdAt: string;
}

const PRESET_BOOKMARKS: CameraBookmark[] = [
  {
    id: 'preset-sarajevo',
    name: 'Sarajevo Overview',
    camera: {
      position: [0, 100000, 0],
      target: [0, 0, 0],
      zoom: 1,
      bearing: 0,
      pitch: -90,
    },
    viewport: {
      center: { longitude: 18.4131, latitude: 43.8563 },
      zoom: 4,
      bearing: 0,
      pitch: 0,
    },
    createdAt: new Date().toISOString(),
  },
  {
    id: 'preset-bjelasnica',
    name: 'Bjelašnica Mountain',
    camera: {
      position: [205000, 15000, -10000],
      target: [205000, 2067, -10000],
      zoom: 1,
      bearing: 45,
      pitch: -45,
    },
    viewport: {
      center: { longitude: 18.2667, latitude: 43.7 },
      zoom: 7,
      bearing: 45,
      pitch: -45,
    },
    createdAt: new Date().toISOString(),
  },
  {
    id: 'preset-trebevic',
    name: 'Trebević Olympic Mountain',
    camera: {
      position: [195000, 12000, 5000],
      target: [195000, 1629, 5000],
      zoom: 1,
      bearing: -30,
      pitch: -50,
    },
    viewport: {
      center: { longitude: 18.3833, latitude: 43.8167 },
      zoom: 8,
      bearing: -30,
      pitch: -50,
    },
    createdAt: new Date().toISOString(),
  },
  {
    id: 'preset-global',
    name: 'Global View',
    camera: {
      position: [0, 1000000, 0],
      target: [0, 0, 0],
      zoom: 1,
      bearing: 0,
      pitch: -90,
    },
    viewport: {
      center: { longitude: 0, latitude: 20 },
      zoom: 1,
      bearing: 0,
      pitch: 0,
    },
    createdAt: new Date().toISOString(),
  },
];

function isBookmarkActive(bookmark: CameraBookmark, currentViewport: { center: { longitude: number; latitude: number } }): boolean {
  return Math.abs(currentViewport.center.longitude - bookmark.viewport.center.longitude) < 0.01 &&
         Math.abs(currentViewport.center.latitude - bookmark.viewport.center.latitude) < 0.01;
}

export function CameraBookmarks() {
  const { 
    camera, viewport, 
    setCamera, setViewport,
    resetCamera 
  } = useWorldStore();
  const [bookmarks, setBookmarks] = useState<CameraBookmark[]>(() => {
    const saved = localStorage.getItem('spatial-camera-bookmarks');
    if (saved) {
      try {
        return JSON.parse(saved) as CameraBookmark[];
      } catch {
        return PRESET_BOOKMARKS;
      }
    }
    return PRESET_BOOKMARKS;
  });
  const [showPresets, setShowPresets] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');

  // Save to localStorage whenever bookmarks change
  useEffect(() => {
    localStorage.setItem('spatial-camera-bookmarks', JSON.stringify(bookmarks));
  }, [bookmarks]);

  const applyBookmark = useCallback((bookmark: CameraBookmark) => {
    setCamera(bookmark.camera);
    setViewport(bookmark.viewport);
  }, [setCamera, setViewport]);

  const saveCurrentView = useCallback(() => {
    const newBookmark: CameraBookmark = {
      id: `bookmark-${Date.now()}`,
      name: `View ${bookmarks.length + 1}`,
      camera: { ...camera },
      viewport: { ...viewport },
      createdAt: new Date().toISOString(),
    };
    setBookmarks(prev => [...prev, newBookmark]);
    setEditingId(newBookmark.id);
    setEditName(newBookmark.name);
  }, [camera, viewport, bookmarks.length, setBookmarks]);

  const deleteBookmark = useCallback((id: string) => {
    setBookmarks(prev => prev.filter(b => b.id !== id));
  }, [setBookmarks]);

  const startEditing = useCallback((bookmark: CameraBookmark) => {
    setEditingId(bookmark.id);
    setEditName(bookmark.name);
  }, []);

  const saveEdit = useCallback((id: string) => {
    setBookmarks(prev => prev.map(b => 
      b.id === id ? { ...b, name: editName } : b
    ));
    setEditingId(null);
  }, [editName, setBookmarks]);

  const isPreset = (id: string) => PRESET_BOOKMARKS.some(p => p.id === id);
  const isActive = (bookmark: CameraBookmark) => isBookmarkActive(bookmark, viewport);

  const userBookmarks = bookmarks.filter(b => !isPreset(b.id));
  const presets = PRESET_BOOKMARKS;

  return (
    <Panel title="Camera Bookmarks" icon={<Navigation className="w-4 h-4" />}>
      <div className="space-y-3">
        {/* Current view info */}
        <div className="spatial-panel p-3 text-xs">
          <div className="flex items-center gap-2 text-spatial-text-secondary mb-2">
            <MapPin className="w-3 h-3" />
            <span>Current Position</span>
          </div>
          <div className="grid grid-cols-2 gap-2 text-spatial-text font-mono">
            <div>
              <span className="text-spatial-text-secondary block">Lon</span>
              {viewport.center.longitude.toFixed(6)}°
            </div>
            <div>
              <span className="text-spatial-text-secondary block">Lat</span>
              {viewport.center.latitude.toFixed(6)}°
            </div>
            <div>
              <span className="text-spatial-text-secondary block">Alt</span>
              {camera.position[1].toFixed(0)} m
            </div>
            <div>
              <span className="text-spatial-text-secondary block">Zoom</span>
              {viewport.zoom.toFixed(1)}
            </div>
          </div>
        </div>

        {/* Save current view button */}
        <Button variant="primary" size="sm" className="w-full" onClick={saveCurrentView}>
          <Plus className="w-3 h-3 mr-1" /> Save Current View
        </Button>

        {/* Presets */}
        <CollapsibleSection title="Presets" defaultOpen={showPresets} onToggle={setShowPresets}>
          <div className="space-y-1 pt-1">
            {presets.map((bookmark) => (
              <BookmarkItem
                key={bookmark.id}
                bookmark={bookmark}
                isPreset={true}
                isActive={isActive(bookmark)}
                onApply={() => applyBookmark(bookmark)}
              />
            ))}
          </div>
        </CollapsibleSection>

        {/* User bookmarks */}
        {userBookmarks.length > 0 && (
          <CollapsibleSection title="Saved Views" defaultOpen={true}>
            <div className="space-y-1 pt-1">
              {userBookmarks.map((bookmark) => (
                <BookmarkItem
                  key={bookmark.id}
                  bookmark={bookmark}
                  isPreset={false}
                  isActive={isActive(bookmark)}
                  onApply={() => applyBookmark(bookmark)}
                  onDelete={() => deleteBookmark(bookmark.id)}
                  onEdit={() => startEditing(bookmark)}
                  editing={editingId === bookmark.id}
                  editName={editName}
                  onEditNameChange={setEditName}
                  onSaveEdit={() => saveEdit(bookmark.id)}
                />
              ))}
            </div>
          </CollapsibleSection>
        )}

        {userBookmarks.length === 0 && (
          <div className="text-center text-spatial-text-muted py-4 text-sm">
            <Bookmark className="w-8 h-8 mx-auto mb-2 opacity-30" />
            <p>No saved views yet</p>
            <p className="text-xs mt-1">Click "Save Current View" to bookmark</p>
          </div>
        )}

        {/* Reset button */}
        <Button variant="ghost" size="sm" className="w-full" onClick={resetCamera}>
          <Home className="w-3 h-3 mr-1" /> Reset to Default
        </Button>
      </div>
    </Panel>
  );
}

interface BookmarkItemProps {
  bookmark: CameraBookmark;
  isPreset: boolean;
  isActive: boolean;
  onApply: () => void;
  onDelete?: () => void;
  onEdit?: () => void;
  editing?: boolean;
  editName?: string;
  onEditNameChange?: (name: string) => void;
  onSaveEdit?: () => void;
}

function BookmarkItem({ 
  bookmark, isPreset, isActive, onApply, onDelete, onEdit, 
  editing, editName, onEditNameChange, onSaveEdit 
}: BookmarkItemProps) {
  return (
    <div className={clsx('group relative spatial-panel p-2 transition-colors', isActive && 'bg-spatial-accent-dim/20 border-spatial-accent/50')}>
      {editing ? (
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={editName}
            onChange={(e) => onEditNameChange?.(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && onSaveEdit?.()}
            onBlur={onSaveEdit}
            className="flex-1 spatial-input text-xs py-1 px-2"
            autoFocus
          />
          <Button variant="ghost" size="sm" onClick={onSaveEdit}>
            <ChevronRight className="w-3 h-3" />
          </Button>
        </div>
      ) : (
        <div className="flex items-center justify-between">
          <button
            onClick={onApply}
            className="flex items-center gap-2 w-full text-left px-2 py-1.5 rounded hover:bg-spatial-bg-tertiary transition-colors"
          >
            <span className={clsx('w-5 h-5 flex items-center justify-center rounded', isPreset ? 'bg-spatial-accent-dim text-spatial-accent' : 'bg-spatial-bg-tertiary text-spatial-text')}>
              {isPreset ? <Mountain className="w-3 h-3" /> : <Bookmark className="w-3 h-3" />}
            </span>
            <span className={clsx('text-sm font-medium truncate flex-1', isActive ? 'text-spatial-accent' : 'text-spatial-text')}>
              {bookmark.name}
            </span>
            {isActive && <span className="text-xs text-spatial-accent">●</span>}
          </button>
          <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
            {!isPreset && onEdit && (
              <Button variant="ghost" size="sm" className="p-1" onClick={onEdit}>
                <ChevronRight className="w-3 h-3" />
              </Button>
            )}
            {onDelete && (
              <Button variant="ghost" size="sm" className="p-1 text-spatial-error hover:text-spatial-error" onClick={onDelete}>
                <Trash2 className="w-3 h-3" />
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}