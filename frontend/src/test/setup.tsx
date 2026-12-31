import '@testing-library/jest-dom';
import { vi } from 'vitest';

// Extend global for test utilities
declare global {
  var ResizeObserver: typeof ResizeObserver;
  var IntersectionObserver: typeof IntersectionObserver;
}

// Mock Three.js
vi.mock('three', () => {
  const actual = vi.importActual('three');
  return {
    ...actual,
    WebGLRenderer: vi.fn(() => ({
      setPixelRatio: vi.fn(),
      setSize: vi.fn(),
      render: vi.fn(),
      dispose: vi.fn(),
      info: { render: { calls: 0, triangles: 0, points: 0, lines: 0 } },
      getContext: () => ({
        getParameter: vi.fn(),
        getSupportedExtensions: () => [],
        getExtension: vi.fn(),
      }),
    })),
  };
});

// Mock @react-three/fiber
vi.mock('@react-three/fiber', () => ({
  Canvas: ({ children }: { children: React.ReactNode }) => <div data-testid="canvas">{children}</div>,
  useFrame: vi.fn(),
  useThree: () => ({
    scene: { add: vi.fn(), remove: vi.fn(), traverse: vi.fn() },
    camera: { position: new (vi.fn())(), projectionMatrix: new (vi.fn())(), matrixWorldInverse: new (vi.fn())() },
    gl: { setPixelRatio: vi.fn(), setSize: vi.fn(), info: { render: { calls: 0, triangles: 0 } } },
    raycaster: { setFromCamera: vi.fn(), ray: { intersectPlane: vi.fn() } },
  }),
  extend: vi.fn(),
}));

// Mock @react-three/drei
vi.mock('@react-three/drei', () => ({
  Environment: vi.fn(() => null),
  Sky: vi.fn(() => null),
  Html: vi.fn(({ children }: { children: React.ReactNode }) => <div>{children}</div>),
  Text: vi.fn(() => null),
  OrbitControls: vi.fn(() => null),
  TransformControls: vi.fn(() => null),
}));

// Mock zustand
vi.mock('zustand', () => ({
  create: vi.fn((fn) => {
    let state: any = {};
    const listeners = new Set<() => void>();
    const api = {
      getState: () => state,
      setState: (partial: any) => {
        state = typeof partial === 'function' ? partial(state) : { ...state, ...partial };
        listeners.forEach(l => l());
      },
      subscribe: (listener: () => void) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
      destroy: () => listeners.clear(),
    };
    return vi.fn(() => fn(api.setState, api.getState, api));
  }),
  subscribeWithSelector: vi.fn((fn) => fn),
}));

// Mock lucide-react
vi.mock('lucide-react', () => {
  const icons = ['Search', 'Layers', 'Settings', 'Minimize', 'Maximize2', 'Ruler', 'Globe', 'Menu', 'FolderOpen', 'Download', 'Plus', 'ChevronRight', 'Box', 'Mountain', 'Activity', 'Info', 'Scale', 'Monitor', 'Database', 'MapPin', 'Trash2', 'Sun', 'Edit3', 'Type', 'Monitor', 'Cpu', 'MemoryStick', 'Zap', 'RefreshCw', 'AlertTriangle', 'Palette', 'Contrast', 'Eye', 'Droplet', 'Brush', 'Save', 'RotateCcw'];
  const mockIcon = ({ children, ...props }: any) => <svg data-testid="icon" {...props}>{children}</svg>;
  const exports: any = {};
  icons.forEach(name => { exports[name] = mockIcon; });
  return exports;
});

// Mock @tanstack/react-query
vi.mock('@tanstack/react-query', () => ({
  QueryClient: vi.fn(() => ({
    getQueryCache: vi.fn(),
    getMutationCache: vi.fn(),
  })),
  QueryClientProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  useQuery: vi.fn(() => ({ data: undefined, isLoading: false, error: null })),
  useMutation: vi.fn(() => ({ mutate: vi.fn(), mutateAsync: vi.fn() })),
  useQueryClient: vi.fn(() => ({ invalidateQueries: vi.fn() })),
}));

// Mock react-hotkeys-hook
vi.mock('react-hotkeys-hook', () => ({
  useHotkeys: vi.fn(),
  HotkeysProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

// Mock clsx
vi.mock('clsx', () => ({
  clsx: (...args: any[]) => args.filter(Boolean).join(' '),
}));

// Mock @turf/turf
vi.mock('@turf/turf', () => ({
  distance: vi.fn(),
  area: vi.fn(),
  bbox: vi.fn(),
  centroid: vi.fn(),
  buffer: vi.fn(),
  intersect: vi.fn(),
  union: vi.fn(),
  difference: vi.fn(),
  simplify: vi.fn(),
}));

// Global test utilities
global.ResizeObserver = vi.fn().mockImplementation(() => ({
  observe: vi.fn(),
  unobserve: vi.fn(),
  disconnect: vi.fn(),
}));

global.IntersectionObserver = vi.fn().mockImplementation(() => ({
  observe: vi.fn(),
  unobserve: vi.fn(),
  disconnect: vi.fn(),
}));

// Suppress specific console errors in tests
const originalError = console.error;
console.error = (...args) => {
  if (args[0]?.includes?.('Warning: ReactDOM.render is no longer supported')) return;
  if (args[0]?.includes?.('act(...)')) return;
  originalError.apply(console, args);
};