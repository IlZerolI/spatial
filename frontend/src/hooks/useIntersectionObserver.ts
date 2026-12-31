import { useRef, useEffect, useState } from 'react';

interface Options extends IntersectionObserverInit {
  onIntersect?: (entry: IntersectionObserverEntry) => void;
}

export function useIntersectionObserver(
  options: Options = {}
): [React.RefObject<HTMLElement>, boolean] {
  const { onIntersect, ...observerOptions } = options;
  const ref = useRef<HTMLElement>(null);
  const [isIntersecting, setIsIntersecting] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const [entry] = entries;
        setIsIntersecting(entry.isIntersecting);
        onIntersect?.(entry);
      },
      observerOptions
    );

    observer.observe(element);
    return () => observer.disconnect();
  }, [onIntersect, observerOptions]);

  return [ref, isIntersecting];
}