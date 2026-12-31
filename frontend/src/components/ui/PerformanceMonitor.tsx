import { useRef, useEffect, useState, useCallback } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { Button } from './Button';
import { 
  Monitor, Cpu, MemoryStick, Zap, RefreshCw, 
  Minimize, Maximize2, TrendingUp, AlertTriangle 
} from 'lucide-react';

interface PerformanceStats {
  fps: number;
  frameTime: number;
  renderCalls: number;
  triangles: number;
  points: number;
  lines: number;
  memory: {
    used: number;
    total: number;
    limit: number;
  };
  gpuMemory?: {
    used: number;
    total: number;
  };
}

export function PerformanceMonitor() {
  const [isOpen, setIsOpen] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [stats, setStats] = useState<PerformanceStats>({
    fps: 0,
    frameTime: 0,
    renderCalls: 0,
    triangles: 0,
    points: 0,
    lines: 0,
    memory: { used: 0, total: 0, limit: 0 },
  });

  const { gl, scene } = useThree();
  const frameTimes = useRef<number[]>([]);
  const lastTime = useRef(performance.now());
  const frameCount = useRef(0);
  const statsInterval = useRef<ReturnType<typeof setInterval>>();

  // Update stats every frame
  useFrame((state, delta) => {
    const now = performance.now();
    const frameTime = now - lastTime.current;
    lastTime.current = now;
    
    frameTimes.current.push(frameTime);
    if (frameTimes.current.length > 60) {
      frameTimes.current.shift();
    }
    
    frameCount.current++;
    
    // Calculate FPS
    const avgFrameTime = frameTimes.current.reduce((a, b) => a + b, 0) / frameTimes.current.length;
    const fps = Math.round(1000 / avgFrameTime);
    
    // Get renderer info
    const info = gl.info.render;
    const memory = (performance as any).memory;
    
    setStats({
      fps,
      frameTime: Math.round(avgFrameTime * 10) / 10,
      renderCalls: info.calls,
      triangles: info.triangles,
      points: info.points,
      lines: info.lines,
      memory: memory ? {
        used: Math.round(memory.usedJSHeapSize / 1024 / 1024),
        total: Math.round(memory.totalJSHeapSize / 1024 / 1024),
        limit: Math.round(memory.jsHeapSizeLimit / 1024 / 1024),
      } : { used: 0, total: 0, limit: 0 },
    });
  });

  // Periodic detailed stats
  useEffect(() => {
    statsInterval.current = setInterval(() => {
      // Could add more detailed GPU stats here if available
    }, 1000);
    
    return () => {
      if (statsInterval.current) clearInterval(statsInterval.current);
    };
  }, []);

  const formatBytes = (mb: number) => {
    if (mb < 1024) return `${mb} MB`;
    return `${(mb / 1024).toFixed(2)} GB`;
  };

  const getFpsColor = (fps: number) => {
    if (fps >= 55) return 'text-spatial-success';
    if (fps >= 30) return 'text-spatial-warning';
    return 'text-spatial-error';
  };

  const getMemoryColor = (used: number, limit: number) => {
    const ratio = used / limit;
    if (ratio < 0.5) return 'text-spatial-success';
    if (ratio < 0.8) return 'text-spatial-warning';
    return 'text-spatial-error';
  };

  return (
    <div className="fixed bottom-4 right-4 z-40">
      {/* Toggle Button */}
      {!isOpen && (
        <Button 
          variant="ghost" 
          size="sm" 
          onClick={() => setIsOpen(true)}
          className="bg-spatial-panel border-spatial-border shadow-lg"
        >
          <Monitor className="w-4 h-4" />
        </Button>
      )}

      {/* Panel */}
      {isOpen && (
        <div className={`bg-spatial-panel border border-spatial-border rounded-lg shadow-xl transition-all duration-200 ${isMinimized ? 'w-64' : 'w-80'}`}>
          {/* Header */}
          <div className="flex items-center justify-between p-3 border-b border-spatial-border bg-spatial-bg-tertiary/50 rounded-t-lg">
            <div className="flex items-center gap-2">
              <Monitor className="w-5 h-5 text-spatial-accent" />
              <span className="font-semibold text-spatial-text">Performance Monitor</span>
              <span className={`px-2 py-0.5 text-xs font-mono rounded ${getFpsColor(stats.fps)}`}>
                {stats.fps} FPS
              </span>
            </div>
            <div className="flex items-center gap-1">
              <Button 
                variant="ghost" 
                size="sm" 
                onClick={() => setIsMinimized(!isMinimized)}
                className="p-1"
              >
                {isMinimized ? <Maximize2 className="w-3 h-3" /> : <Minimize className="w-3 h-3" />}
              </Button>
              <Button 
                variant="ghost" 
                size="sm" 
                onClick={() => setIsOpen(false)}
                className="p-1"
              >
                <span className="w-3 h-3">×</span>
              </Button>
            </div>
          </div>

          {/* Content */}
          <div className={`p-3 space-y-3 ${isMinimized ? 'hidden' : ''}`}>
            {/* FPS & Frame Time */}
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-spatial-bg border border-spatial-border rounded p-3">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs text-spatial-text-secondary">FPS</span>
                  <Zap className="w-3 h-3 text-spatial-accent" />
                </div>
                <div className={`text-2xl font-mono font-bold ${getFpsColor(stats.fps)}`}>
                  {stats.fps}
                </div>
                <div className="text-xs text-spatial-text-muted mt-1">
                  {stats.fps >= 55 ? 'Excellent' : stats.fps >= 30 ? 'Good' : 'Poor'}
                </div>
              </div>
              
              <div className="bg-spatial-bg border border-spatial-border rounded p-3">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs text-spatial-text-secondary">Frame Time</span>
                  <Cpu className="w-3 h-3 text-spatial-accent" />
                </div>
                <div className="text-2xl font-mono font-bold text-spatial-text">
                  {stats.frameTime} ms
                </div>
                <div className="text-xs text-spatial-text-muted mt-1">
                  Target: 16.67 ms (60 FPS)
                </div>
              </div>
            </div>

            {/* Render Stats */}
            <div className="bg-spatial-bg border border-spatial-border rounded p-3">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-medium text-spatial-text-secondary uppercase tracking-wide">Render Stats</span>
                <RefreshCw className="w-4 h-4 text-spatial-accent" />
              </div>
              <div className="grid grid-cols-4 gap-2 text-center">
                <div className="bg-spatial-bg-tertiary rounded p-2">
                  <div className="text-lg font-mono font-bold text-spatial-text">{stats.renderCalls.toLocaleString()}</div>
                  <div className="text-xs text-spatial-text-muted">Draw Calls</div>
                </div>
                <div className="bg-spatial-bg-tertiary rounded p-2">
                  <div className="text-lg font-mono font-bold text-spatial-text">{stats.triangles.toLocaleString()}</div>
                  <div className="text-xs text-spatial-text-muted">Triangles</div>
                </div>
                <div className="bg-spatial-bg-tertiary rounded p-2">
                  <div className="text-lg font-mono font-bold text-spatial-text">{stats.points.toLocaleString()}</div>
                  <div className="text-xs text-spatial-text-muted">Points</div>
                </div>
                <div className="bg-spatial-bg-tertiary rounded p-2">
                  <div className="text-lg font-mono font-bold text-spatial-text">{stats.lines.toLocaleString()}</div>
                  <div className="text-xs text-spatial-text-muted">Lines</div>
                </div>
              </div>
            </div>

            {/* Memory Usage */}
            <div className="bg-spatial-bg border border-spatial-border rounded p-3">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-medium text-spatial-text-secondary uppercase tracking-wide">Memory Usage</span>
                <MemoryStick className="w-4 h-4 text-spatial-accent" />
              </div>
              <div className="space-y-2">
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-spatial-text-secondary">JS Heap</span>
                    <span className={`font-mono ${getMemoryColor(stats.memory.used, stats.memory.limit)}`}>
                      {formatBytes(stats.memory.used)} / {formatBytes(stats.memory.limit)}
                    </span>
                  </div>
                  <div className="h-2 bg-spatial-bg-tertiary rounded-full overflow-hidden">
                    <div 
                      className={`h-full rounded-full transition-all ${getMemoryColor(stats.memory.used, stats.memory.limit).replace('text-', 'bg-')}`}
                      style={{ width: `${Math.min(100, (stats.memory.used / stats.memory.limit) * 100)}%` }}
                    />
                  </div>
                </div>
                <div className="text-xs text-spatial-text-muted">
                  Total Allocated: {formatBytes(stats.memory.total)} • Limit: {formatBytes(stats.memory.limit)}
                </div>
              </div>
            </div>

            {/* Scene Stats */}
            <div className="bg-spatial-bg border border-spatial-border rounded p-3">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-medium text-spatial-text-secondary uppercase tracking-wide">Scene Graph</span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-center">
                <div className="bg-spatial-bg-tertiary rounded p-2">
                  <div className="text-lg font-mono font-bold text-spatial-text">{scene.children.length}</div>
                  <div className="text-xs text-spatial-text-muted">Root Objects</div>
                </div>
                <div className="bg-spatial-bg-tertiary rounded p-2">
                  <div className="text-lg font-mono font-bold text-spatial-text">{countObjects(scene)}</div>
                  <div className="text-xs text-spatial-text-muted">Total Objects</div>
                </div>
              </div>
            </div>

            {/* Warnings */}
            {(stats.fps < 30 || stats.memory.used / stats.memory.limit > 0.8) && (
              <div className="bg-spatial-warning/10 border border-spatial-warning/30 rounded p-3">
                <div className="flex items-center gap-2 text-sm text-spatial-warning">
                  <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                  <span>
                    {stats.fps < 30 && 'Low FPS detected - consider reducing quality settings. '}
                    {stats.memory.used / stats.memory.limit > 0.8 && 'High memory usage - consider clearing caches.'}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function countObjects(object: THREE.Object3D): number {
  let count = 1;
  object.children.forEach(child => {
    count += countObjects(child);
  });
  return count;
}

// Hook for easy access
export function usePerformanceMonitor() {
  const [stats, setStats] = useState<PerformanceStats>({
    fps: 0,
    frameTime: 0,
    renderCalls: 0,
    triangles: 0,
    points: 0,
    lines: 0,
    memory: { used: 0, total: 0, limit: 0 },
  });

  return stats;
}