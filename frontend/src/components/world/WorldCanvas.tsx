import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Suspense, useRef, useEffect, lazy, useState } from 'react';
import { useWorldStore } from '../../stores/worldStore';

// Lazy-load heavy Three.js components
const SceneContent = lazy(() => import('./SceneContent').then(m => ({ default: m.SceneContent })));
const PostProcessing = lazy(() => import('./PostProcessing').then(m => ({ default: m.PostProcessing })));

// Lazy-load Three.js only when needed
let THREE: typeof import('three') | null = null;
async function getTHREE() {
  if (!THREE) {
    THREE = await import('three');
  }
  return THREE;
}

const INITIAL_CAMERA_POSITION = [0, 100000, 0] as const;

export function WorldCanvas() {
  const { terrainExaggeration, preferences, visualizationMode } = useWorldStore();
  const [threeReady, setThreeReady] = useState(false);

  // Preload Three.js on mount
  useEffect(() => {
    getTHREE().then(() => setThreeReady(true));
  }, []);

  return (
    <Canvas
      camera={{ position: INITIAL_CAMERA_POSITION, fov: 50, near: 0.1, far: 5000000 }}
      gl={{
        antialias: true,
        alpha: true,
        preserveDrawingBuffer: true,
        powerPreference: 'high-performance',
        stencil: false,
        depth: true,
        logarithmicDepthBuffer: true,
      }}
      shadows={preferences.quality === 'high' || preferences.quality === 'ultra'}
      onCreated={async ({ gl }) => {
        const THREE = await getTHREE();
        gl.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        gl.shadowMap.enabled = preferences.quality === 'high' || preferences.quality === 'ultra';
        gl.shadowMap.type = THREE.PCFSoftShadowMap;
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.0;
        (gl as any).physicallyCorrectLights = true;
      }}
    >
      <Suspense fallback={<LoadingFallback />}>
        <SceneContent
          terrainExaggeration={terrainExaggeration}
          visualizationMode={visualizationMode}
        />
      </Suspense>

      {threeReady && (
        <Suspense fallback={null}>
          <PostProcessing quality={preferences.quality} />
        </Suspense>
      )}
    </Canvas>
  );
}

function LoadingFallback() {
  return (
    <div className="fixed inset-0 flex items-center justify-center bg-spatial-bg z-50">
      <div className="text-center">
        <div className="w-16 h-16 border-4 border-spatial-accent/30 border-t-spatial-accent rounded-full animate-spin mx-auto mb-4" />
        <p className="text-spatial-text-secondary text-sm">Loading spatial data...</p>
        <div className="mt-4 flex items-center justify-center gap-2 text-xs text-spatial-text-muted">
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-spatial-accent animate-pulse" />
            <span>Terrain</span>
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-spatial-warning animate-pulse" />
            <span>Buildings</span>
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-spatial-success animate-pulse" />
            <span>Atmosphere</span>
          </span>
        </div>
      </div>
    </div>
  );
}

export { getTHREE };