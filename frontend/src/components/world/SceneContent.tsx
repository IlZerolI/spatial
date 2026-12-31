import { Suspense, useRef } from 'react';
import { Environment, Sky } from '@react-three/drei';
import { Atmosphere } from './Atmosphere';
import { VolumetricClouds } from './VolumetricClouds';
import { DayNightCycle } from './DayNightCycle';
import { Lighting } from './Lighting';
import { Terrain } from './Terrain';
import { Water } from './Water';
import { Buildings } from './Buildings';
import { AnnotationsLayer } from './AnnotationsLayer';
import { MeasurementsLayer } from './MeasurementsLayer';
import { GridHelper } from './GridHelper';
import { CoordinateAxes } from './CoordinateAxes';
import { CameraController } from './CameraController';
import { CursorTracker } from './CursorTracker';

interface SceneContentProps {
  terrainExaggeration: number;
  visualizationMode: string;
}

export function SceneContent({ terrainExaggeration, visualizationMode }: SceneContentProps) {
  const showAtmosphere = visualizationMode !== 'wireframe' && visualizationMode !== 'data';
  const showBuildings = visualizationMode === 'building' || visualizationMode === 'terrain' || visualizationMode === 'custom';
  const showTerrain = visualizationMode !== 'building' && visualizationMode !== 'data';
  const showGrid = visualizationMode === 'wireframe' || visualizationMode === 'analysis';
  const showWireframe = visualizationMode === 'wireframe';

  return (
    <>
      {showAtmosphere && (
        <>
          <Atmosphere />
          <Sky
            sunPosition={[0.3, 0.8, -0.5]}
            turbidity={3}
            rayleigh={1.5}
            mieCoefficient={0.005}
            mieDirectionalG={0.8}
          />
        </>
      )}
      {!showAtmosphere && (
        <Environment
          preset={visualizationMode === 'wireframe' ? 'studio' : 'warehouse'}
          background={false}
          ground={false}
        />
      )}
      <DayNightCycle visualizationMode={visualizationMode} />
      <Atmosphere />
      <VolumetricClouds />
      <Lighting visualizationMode={visualizationMode} />
      {showTerrain && <Terrain exaggeration={terrainExaggeration} wireframe={showWireframe} />}
      <Water />
      {showBuildings && <Buildings wireframe={showWireframe} />}
      <AnnotationsLayer />
      <MeasurementsLayer />
      {showGrid && <GridHelper />}
      <CoordinateAxes />
      <CameraController />
      <CursorTracker />
    </>
  );
}