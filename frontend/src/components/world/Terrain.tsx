import { useMemo, useEffect, useRef, useState, useCallback } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useWorldStore } from '../../stores/worldStore';

const TILE_SIZE = 10000; // 10km tiles in Web Mercator meters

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

export function Terrain({ exaggeration = 1.0, wireframe = false }: { exaggeration: number; wireframe?: boolean }) {
  const { camera, terrainCache, preferences } = useWorldStore();
  const { scene } = useThree();
  const tilesRef = useRef<Map<string, TerrainTileData>>(new Map());
  const terrainGroupRef = useRef<THREE.Group>(new THREE.Group());
  const materialRef = useRef<THREE.MeshStandardMaterial>();
  const [loadingTiles, setLoadingTiles] = useState<Set<string>>(new Set());
  const abortControllersRef = useRef<Map<string, AbortController>>(new Map());

  // Quality-based tile resolution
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
    terrainGroupRef.current.name = 'TerrainGroup';
    scene.add(terrainGroupRef.current);

    // Create base material - will be updated per tile based on wireframe
    const createMaterial = (useWireframe: boolean) => new THREE.MeshStandardMaterial({
      color: 0x3a4a3a,
      roughness: 0.9,
      metalness: 0.0,
      flatShading: true,
      side: THREE.DoubleSide,
      vertexColors: false,
      wireframe: useWireframe,
      wireframeLinewidth: useWireframe ? 1 : 1,
      transparent: useWireframe,
      opacity: useWireframe ? 0.3 : 1.0,
    });

    materialRef.current = createMaterial(wireframe);

    return () => {
      scene.remove(terrainGroupRef.current);
      tilesRef.current.forEach((tile) => {
        tile.geometry.dispose();
      });
      materialRef.current?.dispose();
      // Abort any pending requests
      abortControllersRef.current.forEach((controller) => controller.abort());
    };
  }, [scene]);

  const cameraTileX = useMemo(() => Math.floor(camera.position[0] / TILE_SIZE), [camera.position[0]]);
  const cameraTileY = useMemo(() => Math.floor(camera.position[2] / TILE_SIZE), [camera.position[2]]);

  const tileRange = useMemo(() => {
    const range = Math.max(1, Math.floor(500000 / TILE_SIZE));
    return range;
  }, []);

  // Fetch elevation data for a tile
  const fetchTileElevation = useCallback(async (tileX: number, tileY: number): Promise<ElevationGrid | null> => {
    const cacheKey = `${tileX},${tileY}`;
    
    // Check memory cache first
    const cached = terrainCache.get(cacheKey);
    if (cached && cached.data) {
      // Convert flat Float32Array to 2D array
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

    // Check if already loading
    if (loadingTiles.has(cacheKey)) {
      return null;
    }

    // Abort previous request for this tile
    const existingController = abortControllersRef.current.get(cacheKey);
    if (existingController) {
      existingController.abort();
    }
    const controller = new AbortController();
    abortControllersRef.current.set(cacheKey, controller);

    setLoadingTiles(prev => new Set(prev).add(cacheKey));

    try {
      // Determine zoom level based on camera distance
      const cameraHeight = camera.position[1];
      let zoom = 10;
      if (cameraHeight > 200000) zoom = 8;
      else if (cameraHeight > 100000) zoom = 9;
      else if (cameraHeight > 50000) zoom = 10;
      else if (cameraHeight > 25000) zoom = 11;
      else if (cameraHeight > 10000) zoom = 12;
      else zoom = 13;

      // Convert tile XY to Web Mercator XYZ
      // Our tiles are 10km in Web Mercator
      const mercatorTileSize = 10000;
      const tilesPerEdge = 20037508.34 * 2 / mercatorTileSize; // ~4007 at equator
      
      // Convert local tile coords to XYZ
      const x = Math.floor((camera.position[0] / mercatorTileSize) + tileX);
      const y = Math.floor((camera.position[2] / mercatorTileSize) + tileY);
      
      // For now, use a simpler approach: request tile-data from backend
      // using a zoom level and tile coordinates that cover our area
      const response = await fetch(`/api/v1/terrain/tile-data/${zoom}/${x}/${y}`, {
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
        
        // Cache in store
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

    // Load missing tiles (limit concurrent loads)
    tilesToLoad.slice(0, 4).forEach(({ x, y }) => {
      fetchTileElevation(x, y).then(grid => {
        if (grid && !tilesRef.current.has(`${x},${y}`)) {
          const tile = createTerrainTileFromGrid(x, y, grid, wireframe);
          tilesRef.current.set(`${x},${y}`, tile);
          terrainGroupRef.current.add(tile.mesh);
        }
      });
    });

    // Unload tiles no longer needed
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
      {/* Loading indicator */}
      {loadingTiles.size > 0 && (
        <LoadingIndicator count={loadingTiles.size} />
      )}
    </group>
  );
}

function createTerrainTileFromGrid(tileX: number, tileY: number, grid: ElevationGrid, useWireframe: boolean): TerrainTileData {
  const minX = tileX * TILE_SIZE;
  const maxX = (tileX + 1) * TILE_SIZE;
  const minY = tileY * TILE_SIZE;
  const maxY = (tileY + 1) * TILE_SIZE;

  // Use grid resolution or default
  const resolution = grid.width - 1;
  const geometry = new THREE.PlaneGeometry(TILE_SIZE, TILE_SIZE, resolution, resolution);
  geometry.rotateX(-Math.PI / 2);

  const position = geometry.attributes.position;
  const count = position.count;

  // Apply elevation data
  const scaleX = TILE_SIZE / (grid.width - 1);
  const scaleY = TILE_SIZE / (grid.height - 1);

  // Add vertex colors for elevation visualization
  const colors = new Float32Array(count * 3);

  for (let i = 0; i < count; i++) {
    const x = position.getX(i);
    const y = position.getY(i);
    
    // Map to grid coordinates
    const gx = Math.round((x + TILE_SIZE / 2) / scaleX);
    const gy = Math.round((y + TILE_SIZE / 2) / scaleY);
    
    let elevation = 0;
    if (gx >= 0 && gx < grid.width && gy >= 0 && gy < grid.height) {
      elevation = grid.data[gy][gx];
      if (elevation > -32767) {
        position.setZ(i, elevation);
      }
    }

    // Color by elevation (only for non-wireframe)
    if (!useWireframe && elevation > -32767) {
      const normalized = Math.min(1, Math.max(0, (elevation - grid.minElevation) / Math.max(1, grid.maxElevation - grid.minElevation)));
      const color = elevationToColor(normalized);
      colors[i * 3] = color.r;
      colors[i * 3 + 1] = color.g;
      colors[i * 3 + 2] = color.b;
    } else {
      colors[i * 3] = 0.23;
      colors[i * 3 + 1] = 0.29;
      colors[i * 3 + 2] = 0.23;
    }
  }

  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  geometry.computeBoundingBox();

  // Add vertex colors as attribute
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.9,
    metalness: 0.0,
    flatShading: true,
    side: THREE.DoubleSide,
    vertexColors: !useWireframe,
    wireframe: useWireframe,
    wireframeLinewidth: 1,
    transparent: useWireframe,
    opacity: useWireframe ? 0.4 : 1.0,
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

function elevationToColor(normalized: number): THREE.Color {
  const color = new THREE.Color();
  // Elevation color ramp: deep blue -> green -> brown -> white
  if (normalized < 0.1) {
    // Water/deep areas
    color.lerpColors(new THREE.Color(0x0d1b3a), new THREE.Color(0x1a3a5c), normalized * 10);
  } else if (normalized < 0.3) {
    // Lowlands - green
    color.lerpColors(new THREE.Color(0x1a5c2a), new THREE.Color(0x2d8a3e), (normalized - 0.1) / 0.2);
  } else if (normalized < 0.5) {
    // Hills - yellow-green to tan
    color.lerpColors(new THREE.Color(0x6a8a3e), new THREE.Color(0xa8965e), (normalized - 0.3) / 0.2);
  } else if (normalized < 0.7) {
    // Mountains - brown
    color.lerpColors(new THREE.Color(0x8b7355), new THREE.Color(0x6b5b45), (normalized - 0.5) / 0.2);
  } else if (normalized < 0.9) {
    // High mountains - gray
    color.lerpColors(new THREE.Color(0x7a7a7a), new THREE.Color(0x9a9a9a), (normalized - 0.7) / 0.2);
  } else {
    // Peaks - white
    color.lerpColors(new THREE.Color(0xbbbbbb), new THREE.Color(0xffffff), (normalized - 0.9) / 0.1);
  }
  return color;
}

function LoadingIndicator({ count }: { count: number }) {
  return null; // Could add a subtle loading overlay
}

function sampleElevation(worldX: number, worldY: number): number {
  // Procedural fallback - only used when real data unavailable
  const lon = worldX / 111320;
  const lat = worldY / 111320;

  const baseElevation = 0;
  const hills = Math.sin(lon * 0.001) * Math.cos(lat * 0.001) * 500;
  const mountains = Math.sin(lon * 0.0001) * Math.cos(lat * 0.0001) * 2000;
  const noise = (Math.sin(lon * 10) * Math.cos(lat * 10) +
                 Math.sin(lon * 20) * Math.cos(lat * 20) * 0.5 +
                 Math.sin(lon * 40) * Math.cos(lat * 40) * 0.25) * 100;

  return baseElevation + hills + mountains + noise;
}