import { useState, useEffect } from 'react';
import { clsx } from 'clsx';
import { Keyboard, X, Search, Command } from 'lucide-react';
import { Button } from './Button';
import { Panel } from './Panel';
import { useWorldStore } from '../../stores/worldStore';

interface Shortcut {
  key: string;
  description: string;
  category: string;
  action?: () => void;
}

const SHORTCUTS: Shortcut[] = [
  // Navigation
  { key: 'F11', description: 'Toggle Fullscreen', category: 'Navigation' },
  { key: 'R', description: 'Reset Camera', category: 'Navigation' },
  { key: 'G', description: 'Go to Coordinates', category: 'Navigation' },
  { key: 'H', description: 'Home View (Sarajevo)', category: 'Navigation' },
  
  // Visualization
  { key: '1', description: 'Terrain Mode', category: 'Visualization' },
  { key: '2', description: 'Buildings Mode', category: 'Visualization' },
  { key: '3', description: 'Satellite Mode', category: 'Visualization' },
  { key: '4', description: 'Data Mode', category: 'Visualization' },
  { key: '5', description: 'Wireframe Mode', category: 'Visualization' },
  { key: 'S', description: 'Toggle Snapping', category: 'Visualization' },
  
  // Drawing Tools
  { key: 'P', description: 'Point Tool', category: 'Drawing' },
  { key: 'L', description: 'Line Tool', category: 'Drawing' },
  { key: 'G', description: 'Polygon Tool', category: 'Drawing' },
  { key: 'C', description: 'Circle Tool', category: 'Drawing' },
  { key: 'R', description: 'Rectangle Tool', category: 'Drawing' },
  { key: 'D', description: 'Measure Distance', category: 'Drawing' },
  { key: 'A', description: 'Measure Area', category: 'Drawing' },
  { key: 'Z', description: 'Undo Last Vertex', category: 'Drawing' },
  { key: 'Escape', description: 'Cancel Drawing', category: 'Drawing' },
  
  // Camera
  { key: 'B', description: 'Save Camera Bookmark', category: 'Camera' },
  { key: 'V', description: 'Toggle Active Layer', category: 'Camera' },
  
  // UI
  { key: '⌘K', description: 'Command Palette', category: 'UI' },
  { key: '/', description: 'Open Command Palette', category: 'UI' },
  { key: 'S', description: 'Toggle Snapping', category: 'UI' },
  { key: 'Ctrl+1', description: 'Toggle Left Sidebar', category: 'UI' },
  { key: 'Ctrl+2', description: 'Toggle Right Sidebar', category: 'UI' },
  { key: 'Ctrl+3', description: 'Toggle Bottom Panel', category: 'UI' },
  
  // Time
  { key: 'T', description: 'Open Time Controls', category: 'Time' },
  { key: 'Space', description: 'Play/Pause Time', category: 'Time' },
];

export function KeyboardShortcuts() {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setIsOpen(true);
      }
      if (e.key === '/' && document.activeElement === document.body) {
        e.preventDefault();
        setIsOpen(true);
      }
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [isOpen]);

  const filtered = SHORTCUTS.filter(s => 
    s.key.toLowerCase().includes(search.toLowerCase()) ||
    s.description.toLowerCase().includes(search.toLowerCase()) ||
    s.category.toLowerCase().includes(search.toLowerCase())
  );

  const grouped = useMemo(() => {
    const groups: Record<string, Shortcut[]> = {};
    filtered.forEach(s => {
      if (!groups[s.category]) groups[s.category] = [];
      groups[s.category].push(s);
    });
    return groups;
  }, [filtered]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50" onClick={() => setIsOpen(false)}>
      <div className="absolute inset-0 bg-spatial-bg/80 backdrop-blur-sm" />
      
      <div className="relative z-10 flex items-start justify-center pt-20 px-4">
        <div className="w-full max-w-2xl spatial-panel shadow-xl animate-scale-in">
          <div className="relative">
            <div className="flex items-center gap-2 p-4 border-b border-spatial-border">
              <Keyboard className="w-5 h-5 text-spatial-accent" />
              <h3 className="text-lg font-semibold text-spatial-text">Keyboard Shortcuts</h3>
              <span className="flex-1" />
              <span className="text-xs text-spatial-text-muted">
                {SHORTCUTS.length} shortcuts
              </span>
              <Button variant="ghost" size="sm" onClick={() => setIsOpen(false)}>
                <X className="w-4 h-4" />
              </Button>
            </div>
            
            <div className="px-4">
              <div className="relative mb-4">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-spatial-text-muted" />
                <input
                  ref={inputRef}
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search shortcuts..."
                  className="w-full pl-10 pr-4 py-2 bg-spatial-bg-tertiary border border-spatial-border rounded-lg text-spatial-text placeholder-spatial-text-muted"
                />
              </div>
            </div>

            <div className="max-h-[500px] overflow-auto px-4 pb-4">
              {Object.entries(grouped).map(([category, shortcuts]) => (
                <div key={category} className="mb-4">
                  <h4 className="text-xs font-semibold text-spatial-text-secondary uppercase tracking-wider mb-2 px-2">
                    {category}
                  </h4>
                  <div className="space-y-1">
                    {shortcuts.map((shortcut) => (
                      <div key={shortcut.key} className="flex items-center justify-between px-2 py-2 rounded hover:bg-spatial-bg-tertiary transition-colors">
                        <kbd className="px-2 py-1 text-xs bg-spatial-bg-tertiary border border-spatial-border rounded font-mono text-spatial-text-secondary">
                          {shortcut.key}
                        </kbd>
                        <span className="text-sm text-spatial-text ml-3 flex-1">{shortcut.description}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <div className="px-4 py-3 border-t border-spatial-border text-xs text-spatial-text-muted text-center">
              Press <kbd className="px-1 bg-spatial-bg-tertiary border border-spatial-border rounded">Esc</kbd> to close • 
              <kbd className="px-1 bg-spatial-bg-tertiary border border-spatial-border rounded">⌘K</kbd> to reopen
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

import { useMemo, useRef } from 'react';