import { useMemo, useEffect, useRef, useState, useCallback } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useWorldStore } from '../../stores/worldStore';

const TILE_SIZE = 10000;

interface TerrainTileData {
  x: number;
  y: number;
  z: number;
  geometry: THREE.BufferGeometry;
  mesh: THREE.Mesh;
  bounds: {
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
  };
  source: string;
  hasRealData: boolean;
}

interface ElevationGrid {
  width: number;
  height: number;
  data: number[][];
  minElevation: number;
  maxElevation: number;
  source: string;
}

// Cross-section state (module-level for UI access)
const crossSectionState = { 
  start: new THREE.Vector3(), 
  end: new THREE.Vector3(), 
  enabled: false 
};

function createClippingPlane(): THREE.Plane {
  const { start, end } = crossSectionState;
  const direction = new THREE.Vector3().subVectors(end, start).normalize();
  const normal = new THREE.Vector3(-direction.z, 0, direction.x);
  const center = new THREE.Vector3().addVectors(start, end).multiplyScalar(0.5);
  return new THREE.Plane().setFromNormalAndCoplanarPoint(normal, center);
}

export function TerrainAdvanced() {
  const { camera, terrainCache, preferences, visualizationMode, terrainExaggeration } = useWorldStore();
  const { scene } = useThree();
  const tilesRef = useRef<Map<string, TerrainTileData>>(new Map());
  const terrainGroupRef = useRef<THREE.Group>(new THREE.Group());
  const waterGroupRef = useRef<THREE.Group>(new THREE.Group());
  const [material, setMaterial] = useState<THREE.MeshStandardMaterial | null>(null);
  const [waterMaterial, setWaterMaterial] = useState<THREE.MeshStandardMaterial | null>(null);
  const [loadingTiles, setLoadingTiles] = useState<Set<string>>(new Set());
  const abortControllersRef = useRef<Map<string, AbortController>>(new Map());

  const tileResolution = useMemo(() => {
    switch (preferences.quality) {
      case 'low': return 64;
      case 'medium': return 128;
      case 'high': return 256;
      case 'ultra': return 512;
      default: return 256;
    }
  }, [preferences.quality]);

  useEffect(() => {
    terrainGroupRef.current.name = 'TerrainGroupAdvanced';
    waterGroupRef.current.name = 'WaterGroupAdvanced';
    scene.add(terrainGroupRef.current);
    scene.add(waterGroupRef.current);

    const newMaterial = new THREE.MeshStandardMaterial({
      color: 0x3a4a3a,
      roughness: 0.9,
      metalness: 0.0,
      flatShading: true,
      side: THREE.DoubleSide,
      vertexColors: false,
      clippingPlanes: crossSectionState.enabled ? [createClippingPlane()] : [],
      clipShadows: true,
    });
    setMaterial(newMaterial);

    const newWaterMaterial = new THREE.MeshStandardMaterial({
      color: 0x006994,
      roughness: 0.1,
      metalness: 0.8,
      transparent: true,
      opacity: 0.7,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    setWaterMaterial(newWaterMaterial);

    return () => {
      scene.remove(terrainGroupRef.current);
      scene.remove(waterGroupRef.current);
      tilesRef.current.forEach((tile) => {
        tile.geometry.dispose();
      });
      newMaterial?.dispose();
      newWaterMaterial?.dispose();
      abortControllersRef.current.forEach((controller) => controller.abort());
    };
  }, [scene]);

  const cameraTileX = useMemo(() => Math.floor(camera.position[0] / TILE_SIZE), [camera.position[0]]);
  const cameraTileY = useMemo(() => Math.floor(camera.position[2] / TILE_SIZE), [camera.position[2]]);

  const tileRange = useMemo(() => {
    const range = Math.max(1, Math.floor(500000 / TILE_SIZE));
    return range;
  }, []);

  const fetchTileElevation = useCallback(async (tileX: number, tileY: number): Promise<ElevationGrid | null> => {
    const cacheKey = `${tileX},${tileY}`;
    
    const cached = terrainCache.get(cacheKey);
    if (cached && cached.data) {
      const flatData = Array.from(cached.data);
      const data: number[][] = [];
      for (let i = 0; i < cached.height; i++) {
        data.push(flatData.slice(i * cached.width, (i + 1) * cached.width));
      }
      return {
        width: cached.width,
        height: cached.height,
        data,
        minElevation: cached.minElevation,
        maxElevation: cached.maxElevation,
        source: cached.source || 'unknown',
      };
    }

    if (loadingTiles.has(cacheKey)) {
      return null;
    }

    const existingController = abortControllersRef.current.get(cacheKey);
    if (existingController) {
      existingController.abort();
    }
    const controller = new AbortController();
    abortControllersRef.current.set(cacheKey, controller);

    setLoadingTiles(prev => new Set(prev).add(cacheKey));

    try {
      const cameraHeight = camera.position[1];
      let zoom = 10;
      if (cameraHeight > 200000) zoom = 8;
      else if (cameraHeight > 100000) zoom = 9;
      else if (cameraHeight > 50000) zoom = 10;
      else if (cameraHeight > 25000) zoom = 11;
      else if (cameraHeight > 10000) zoom = 12;
      else zoom = 13;

      const response = await fetch(`/api/v1/terrain/tile-data/${zoom}/${tileX}/${tileY}`, {
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const tileData = await response.json();
      
      if (tileData.data) {
        const grid: ElevationGrid = {
          width: tileData.width,
          height: tileData.height,
          data: tileData.data,
          minElevation: tileData.minElevation,
          maxElevation: tileData.maxElevation,
          source: tileData.source || 'unknown',
        };
        
        const terrainTile = {
          x: tileData.x,
          y: tileData.y,
          z: tileData.z,
          data: new Float32Array(tileData.data.flat()),
          width: tileData.width,
          height: tileData.height,
          minElevation: tileData.minElevation,
          maxElevation: tileData.maxElevation,
          noDataValue: tileData.noDataValue || -32768,
          source: tileData.source,
          retrievalDate: tileData.retrievalDate,
        };
        useWorldStore.getState().setTerrainTile(cacheKey, terrainTile);
        
        return grid;
      }
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        return null;
      }
      console.warn(`Failed to fetch terrain tile ${cacheKey}:`, error);
    } finally {
      setLoadingTiles(prev => {
        const next = new Set(prev);
        next.delete(cacheKey);
        return next;
      });
      abortControllersRef.current.delete(cacheKey);
    }

    return null;
  }, [camera.position, terrainCache, loadingTiles, preferences.quality]);

  useFrame(() => {
    // Update clipping plane for cross-section
    if (material && crossSectionState.enabled) {
      material.clippingPlanes = [createClippingPlane()];
      material.needsUpdate = true;
    } else if (material) {
      material.clippingPlanes = [];
      material.needsUpdate = true;
    }

    const currentTileX = Math.floor(useThree().camera.position.x / TILE_SIZE);
    const currentTileY = Math.floor(useThree().camera.position.z / TILE_SIZE);

    const neededTiles = new Set<string>();
    const tilesToLoad: Array<{x: number, y: number}> = [];
    
    for (let x = currentTileX - tileRange; x <= currentTileX + tileRange; x++) {
      for (let y = currentTileY - tileRange; y <= currentTileY + tileRange; y++) {
        const key = `${x},${y}`;
        neededTiles.add(key);

        if (!tilesRef.current.has(key) && !loadingTiles.has(key)) {
          tilesToLoad.push({ x, y });
        }
      }
    }

    tilesToLoad.slice(0, 4).forEach(({ x, y }) => {
      fetchTileElevation(x, y).then(grid => {
        if (grid && !tilesRef.current.has(`${x},${y}`)) {
          const tile = createTerrainTileFromGrid(x, y, grid);
          tilesRef.current.set(`${x},${y}`, tile);
          terrainGroupRef.current.add(tile.mesh);
          
          // Add water bodies for low elevation areas
          const waterMesh = createWaterMesh(x, y, grid);
          if (waterMesh) {
            waterGroupRef.current.add(waterMesh);
          }
        }
      });
    });

    tilesRef.current.forEach((tile, key) => {
      if (!neededTiles.has(key)) {
        terrainGroupRef.current.remove(tile.mesh);
        tile.geometry.dispose();
        tilesRef.current.delete(key);
      }
    });
  });

  return (
    <group ref={terrainGroupRef}>
      <group ref={waterGroupRef} />
      {loadingTiles.size > 0 && (
        <LoadingIndicator count={loadingTiles.size} />
      )}
    </group>
  );
}

function LoadingIndicator({ count }: { count: number }) {
  return null;
}

// Export cross-section controls for UI
export const CrossSectionControls = {
  enable: (start: THREE.Vector3, end: THREE.Vector3) => {
    crossSectionState.start.copy(start);
    crossSectionState.end.copy(end);
    crossSectionState.enabled = true;
  },
  disable: () => {
    crossSectionState.enabled = false;
  },
  isEnabled: () => crossSectionState.enabled,
};

function createTerrainTileFromGrid(tileX: number, tileY: number, grid: ElevationGrid): TerrainTileData {
  const minX = tileX * TILE_SIZE;
  const maxX = (tileX + 1) * TILE_SIZE;
  const minY = tileY * TILE_SIZE;
  const maxY = (tileY + 1) * TILE_SIZE;

  const resolution = grid.width - 1;
  const geometry = new THREE.PlaneGeometry(TILE_SIZE, TILE_SIZE, resolution, resolution);
  geometry.rotateX(-Math.PI / 2);

  const position = geometry.attributes.position;
  const count = position.count;

  const scaleX = TILE_SIZE / (grid.width - 1);
  const scaleY = TILE_SIZE / (grid.height - 1);

  for (let i = 0; i < count; i++) {
    const x = position.getX(i);
    const y = position.getY(i);
    
    const gx = Math.round((x + TILE_SIZE / 2) / scaleX);
    const gy = Math.round((y + TILE_SIZE / 2) / scaleY);
    
    if (gx >= 0 && gx < grid.width && gy >= 0 && gy < grid.height) {
      const elevation = grid.data[gy][gx];
      if (elevation > -32767) {
        position.setZ(i, elevation);
      }
    }
  }

  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  geometry.computeBoundingBox();

  const material = new THREE.MeshStandardMaterial({
    color: 0x3a4a3a,
    roughness: 0.9,
    metalness: 0.0,
    flatShading: true,
    side: THREE.DoubleSide,
    vertexColors: false,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  mesh.frustumCulled = true;
  mesh.userData = { source: grid.source, hasRealData: grid.source !== 'procedural_fallback' };

  return {
    x: tileX,
    y: tileY,
    z: 0,
    geometry,
    mesh,
    bounds: { minX, maxX, minY, maxY },
    source: grid.source,
    hasRealData: grid.source !== 'procedural_fallback',
  };
}

function createWaterMesh(tileX: number, tileY: number, grid: ElevationGrid): THREE.Mesh | null {
  // Create water for areas below sea level (elevation < 0)
  const waterThreshold = 0;

  const hasWater = grid.data.some(row => 
    row.some(elev => elev > -32767 && elev < waterThreshold)
  );
  
  if (!hasWater) return null;

  const resolution = grid.width - 1;
  const geometry = new THREE.PlaneGeometry(TILE_SIZE, TILE_SIZE, resolution, resolution);
  geometry.rotateX(-Math.PI / 2);

  const position = geometry.attributes.position;
  const count = position.count;

  const scaleX = TILE_SIZE / (grid.width - 1);
  const scaleY = TILE_SIZE / (grid.height - 1);

  for (let i = 0; i < count; i++) {
    const x = position.getX(i);
    const y = position.getY(i);
    
    const gx = Math.round((x + TILE_SIZE / 2) / scaleX);
    const gy = Math.round((y + TILE_SIZE / 2) / scaleY);
    
    if (gx >= 0 && gx < grid.width && gy >= 0 && gy < grid.height) {
      const elevation = grid.data[gy][gx];
      if (elevation > -32767 && elevation < waterThreshold) {
        position.setZ(i, waterThreshold + 1); // Slightly above terrain
      } else {
        position.setZ(i, -1000); // Hide non-water vertices
      }
    }
  }

  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  geometry.computeBoundingBox();

  const material = new THREE.MeshStandardMaterial({
    color: 0x006994,
    roughness: 0.1,
    metalness: 0.8,
    transparent: true,
    opacity: 0.7,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  mesh.frustumCulled = true;
  mesh.userData = { isWater: true };

  return mesh;
}