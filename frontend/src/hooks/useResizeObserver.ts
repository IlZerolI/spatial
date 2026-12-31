import { useRef, useEffect, useState } from 'react';

export function useResizeObserver<T extends HTMLElement = HTMLElement>(
  callback?: (entry: ResizeObserverEntry) => void
) {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });

  useEffect(() => {
    if (!ref.current) return;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setSize({ width: entry.contentRect.width, height: entry.contentRect.height });
        callback?.(entry);
      }
    });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [callback]);

  return [ref, size] as const;
}