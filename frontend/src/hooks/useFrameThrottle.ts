import { useRef, useCallback } from 'react';
import { useFrame } from '@react-three/fiber';

export function useFrameThrottle(
  callback: (delta: number, time: number) => void,
  fps: number = 60
) {
  const intervalRef = useRef(1000 / fps);
  const lastTimeRef = useRef(0);
  const callbackRef = useRef(callback);

  callbackRef.current = callback;

  useFrame((_, delta, time) => {
    const now = performance.now();
    if (now - lastTimeRef.current >= intervalRef.current) {
      lastTimeRef.current = now;
      callbackRef.current(delta, time);
    }
  });
}

export function useFrameOnInterval(
  callback: (delta: number, time: number) => void,
  intervalMs: number
) {
  const lastTimeRef = useRef(0);
  const callbackRef = useRef(callback);

  callbackRef.current = callback;

  useFrame((_, delta, time) => {
    const now = performance.now();
    if (now - lastTimeRef.current >= intervalMs) {
      lastTimeRef.current = now;
      callbackRef.current(delta, time);
    }
  });
}