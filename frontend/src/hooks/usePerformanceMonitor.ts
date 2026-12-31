import { useState, useEffect, useRef } from 'react';

export interface PerformanceMetrics {
  fps: number;
  frameTime: number;
  memoryUsed: number;
  memoryTotal: number;
  renderCalls: number;
  triangles: number;
}

export function usePerformanceMonitor(enabled: boolean = true): PerformanceMetrics {
  const [metrics, setMetrics] = useState<PerformanceMetrics>({
    fps: 0,
    frameTime: 0,
    memoryUsed: 0,
    memoryTotal: 0,
    renderCalls: 0,
    triangles: 0,
  });

  const frameTimesRef = useRef<number[]>([]);
  const lastTimeRef = useRef(performance.now());
  const frameCountRef = useRef(0);

  useEffect(() => {
    if (!enabled) return;

    const updateMetrics = () => {
      const now = performance.now();
      const frameTime = now - lastTimeRef.current;
      lastTimeRef.current = now;

      frameTimesRef.current.push(frameTime);
      if (frameTimesRef.current.length > 60) frameTimesRef.current.shift();

      frameCountRef.current++;

      const avgFrameTime = frameTimesRef.current.reduce((a, b) => a + b, 0) / frameTimesRef.current.length;
      const fps = Math.round(1000 / avgFrameTime);

      const memory = (performance as any).memory;

      setMetrics({
        fps,
        frameTime: Math.round(avgFrameTime * 10) / 10,
        memoryUsed: memory ? Math.round(memory.usedJSHeapSize / 1024 / 1024) : 0,
        memoryTotal: memory ? Math.round(memory.totalJSHeapSize / 1024 / 1024) : 0,
        renderCalls: 0,
        triangles: 0,
      });
    };

    const rafId = requestAnimationFrame(function loop() {
      updateMetrics();
      requestAnimationFrame(loop);
    });

    return () => cancelAnimationFrame(rafId);
  }, [enabled]);

  return metrics;
}

export function useThreePerformance(gl: THREE.WebGLRenderer | null): Pick<PerformanceMetrics, 'renderCalls' | 'triangles'> {
  const [stats, setStats] = useState({ renderCalls: 0, triangles: 0 });

  useEffect(() => {
    if (!gl) return;
    const interval = setInterval(() => {
      const info = gl.info.render;
      setStats({ renderCalls: info.calls, triangles: info.triangles });
    }, 500);
    return () => clearInterval(interval);
  }, [gl]);

  return stats;
}