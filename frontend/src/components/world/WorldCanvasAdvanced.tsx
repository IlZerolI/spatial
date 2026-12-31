import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { EffectComposer, RenderPass, EffectPass, SMAAEffect, BloomEffect, ToneMappingEffect, ToneMappingMode } from 'postprocessing';
import { Environment, Sky } from '@react-three/drei';
import { Suspense, useRef, useEffect } from 'react';
import * as THREE from 'three';
import { useWorldStore } from '../../stores/worldStore';
import { TerrainAdvanced } from './TerrainAdvanced';
import { BuildingsAdvanced } from './BuildingsAdvanced';
import { AnnotationsLayer } from './AnnotationsLayer';
import { MeasurementsLayer } from './MeasurementsLayer';
import { GridHelper } from './GridHelper';
import { CoordinateAxes } from './CoordinateAxes';
import { VolumetricClouds } from './VolumetricClouds';
import { Water } from './Water';
import { DayNightCycle } from './DayNightCycle';
import { Atmosphere } from './Atmosphere';
import { CursorTracker } from './CursorTracker';
import { Lighting } from './Lighting';
import { PostProcessingAdvanced } from './PostProcessingAdvanced';
import { CameraController } from './CameraController';
import { PointCloud } from './PointCloud';

const INITIAL_CAMERA_POSITION = new THREE.Vector3(0, 100000, 0);

export function WorldCanvasAdvanced() {
  const { 
    terrainExaggeration, 
    preferences, 
    visualizationMode 
  } = useWorldStore();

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
      onCreated={({ gl }) => {
        gl.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        gl.shadowMap.enabled = preferences.quality === 'high' || preferences.quality === 'ultra';
        gl.shadowMap.type = THREE.PCFSoftShadowMap;
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.0;
        (gl as any).physicallyCorrectLights = true;
      }}
    >
      <Suspense fallback={<LoadingFallback />}>
        <SceneContentAdvanced
          terrainExaggeration={terrainExaggeration}
          visualizationMode={visualizationMode}
        />
      </Suspense>

      <PostProcessingAdvanced quality={preferences.quality} />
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

function SceneContentAdvanced({ terrainExaggeration, visualizationMode }: { terrainExaggeration: number; visualizationMode: string }) {
  const showAtmosphere = visualizationMode !== 'wireframe' && visualizationMode !== 'data';
  const showBuildings = visualizationMode === 'building' || visualizationMode === 'terrain' || visualizationMode === 'custom';
  const showTerrain = visualizationMode !== 'building' && visualizationMode !== 'data';
  const showGrid = visualizationMode === 'wireframe' || visualizationMode === 'analysis';
  const showWireframe = visualizationMode === 'wireframe';
  const showWeather = visualizationMode !== 'wireframe' && visualizationMode !== 'data';

  return (
    <>
      <Atmosphere />
      <VolumetricClouds />
      <Lighting visualizationMode={visualizationMode} />
      <TerrainAdvanced />
      <BuildingsAdvanced />
      <AnnotationsLayer />
      <MeasurementsLayer />
      <GridHelper />
      <CoordinateAxes />
      <CameraController />
      <CursorTracker />
      <PointCloud />
    </>
  );
}

export default WorldCanvasAdvanced;