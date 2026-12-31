import { useMemo, useEffect, useRef, useState, useCallback } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useWorldStore } from '../../stores/worldStore';
import type { BuildingData, GeoJSON } from '../../types';

const BUILDING_TILE_SIZE = 5000; // 5km tiles
const MAX_BUILDINGS_PER_TILE = 2000;

interface BuildingTileData {
  x: number;
  y: number;
  mesh: THREE.InstancedMesh;
  buildings: BuildingData[];
  bounds: {
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
  };
  loaded: boolean;
  loading: boolean;
}

const buildingGeometry = new THREE.BoxGeometry(1, 1, 1);
buildingGeometry.translate(0, 0.5, 0);

interface APIBuilding {
  id: string;
  geometry: GeoJSON.Polygon | GeoJSON.MultiPolygon;
  height: number | null;
  minHeight: number;
  levels: number | null;
  type: string | null;
  name: string | null;
  heightSource: string;
  heightConfidence: number;
  properties: Record<string, any>;
  dataSource: string;
  retrievalDate: string;
}

export function Buildings({ wireframe = false }: { wireframe?: boolean }) {
  const { camera, layers, visualizationMode, preferences } = useWorldStore();
  const { scene } = useThree();
  const tilesRef = useRef<Map<string, BuildingTileData>>(new Map());
  const buildingsGroupRef = useRef<THREE.Group>(new THREE.Group());
  const materialRef = useRef<THREE.MeshStandardMaterial>();
  const [loadingTiles, setLoadingTiles] = useState<Set<string>>(new Set());
  const abortControllersRef = useRef<Map<string, AbortController>>(new Map());

  const buildingsLayer = layers.find((l) => l.type === 'buildings' && l.style.visible);

  useEffect(() => {
    buildingsGroupRef.current.name = 'BuildingsGroup';
    scene.add(buildingsGroupRef.current);

    materialRef.current = new THREE.MeshStandardMaterial({
      color: 0x8b7d6b,
      roughness: 0.8,
      metalness: 0.1,
      flatShading: true,
      vertexColors: true,
    });

    return () => {
      scene.remove(buildingsGroupRef.current);
      tilesRef.current.forEach((tile) => {
        tile.mesh.geometry.dispose();
        if (Array.isArray(tile.mesh.material)) {
          tile.mesh.material.forEach((m) => m.dispose());
        } else {
          tile.mesh.material.dispose();
        }
      });
      materialRef.current?.dispose();
      abortControllersRef.current.forEach((controller) => controller.abort());
    };
  }, [scene]);

  const cameraTileX = useMemo(() => Math.floor(camera.position[0] / BUILDING_TILE_SIZE), [camera.position[0]]);
  const cameraTileY = useMemo(() => Math.floor(camera.position[2] / BUILDING_TILE_SIZE), [camera.position[2]]);

  const tileRange = useMemo(() => Math.max(1, Math.floor(100000 / BUILDING_TILE_SIZE)), []);

  // Fetch buildings for a tile
  const fetchTileBuildings = useCallback(async (tileX: number, tileY: number): Promise<BuildingData[] | null> => {
    const cacheKey = `${tileX},${tileY}`;
    
    // Check memory cache
    const cached = useWorldStore.getState().getBuildingData(cacheKey);
    if (cached) {
      return cached;
    }

    if (loadingTiles.has(cacheKey)) {
      return null;
    }

    // Abort previous request
    const existingController = abortControllersRef.current.get(cacheKey);
    if (existingController) {
      existingController.abort();
    }
    const controller = new AbortController();
    abortControllersRef.current.set(cacheKey, controller);

    setLoadingTiles(prev => new Set(prev).add(cacheKey));

    try {
      // Convert tile bounds to WGS84 for API query
      const bounds = tileToBounds(tileX, tileY);
      
      const response = await fetch('/api/v1/buildings/query', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bbox: [bounds.minLon, bounds.minLat, bounds.maxLon, bounds.maxLat],
          source: 'osm',
          use_cache: true,
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const result = await response.json();
      
      if (result.buildings && result.buildings.length > 0) {
        // Convert API response to BuildingData
        const buildings: BuildingData[] = result.buildings.map((b: APIBuilding) => ({
          id: b.id,
          geometry: b.geometry,
          height: b.height ?? 10, // Default height if null
          minHeight: b.minHeight,
          levels: b.levels ?? undefined,
          type: b.type ?? undefined,
          name: b.name ?? undefined,
          source: b.heightSource === 'explicit' || b.heightSource === 'levels' ? 'observed' : 'estimated',
          confidence: b.heightConfidence,
        }));
        
        // Cache in store
        useWorldStore.getState().setBuildingData(cacheKey, buildings);
        
        return buildings;
      }
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        return null;
      }
      console.warn(`Failed to fetch buildings for tile ${cacheKey}:`, error);
    } finally {
      setLoadingTiles(prev => {
        const next = new Set(prev);
        next.delete(cacheKey);
        return next;
      });
      abortControllersRef.current.delete(cacheKey);
    }

    return null;
  }, [loadingTiles]);

  useFrame(() => {
    if (!buildingsLayer) return;

    const currentTileX = Math.floor(useThree().camera.position.x / BUILDING_TILE_SIZE);
    const currentTileY = Math.floor(useThree().camera.position.z / BUILDING_TILE_SIZE);

    const neededTiles = new Set<string>();
    const tilesToLoad: Array<{x: number, y: number}> = [];
    
    for (let x = currentTileX - tileRange; x <= currentTileX + tileRange; x++) {
      for (let y = currentTileY - tileRange; y <= currentTileY + tileRange; y++) {
        const key = `${x},${y}`;
        neededTiles.add(key);

        const existing = tilesRef.current.get(key);
        if (!existing && !loadingTiles.has(key)) {
          tilesToLoad.push({ x, y });
        } else if (existing && !existing.loaded) {
          // Already loading, skip
        }
      }
    }

    // Load missing tiles (limit concurrent loads)
    tilesToLoad.slice(0, 3).forEach(({ x, y }) => {
      const key = `${x},${y}`;
      if (tilesRef.current.has(key)) return;
      
      // Mark as loading
      tilesRef.current.set(key, {
        x, y,
        mesh: new THREE.InstancedMesh(buildingGeometry, new THREE.MeshStandardMaterial(), 0),
        buildings: [],
        bounds: { minX: 0, maxX: 0, minY: 0, maxY: 0 },
        loaded: false,
        loading: true,
      });
      
      fetchTileBuildings(x, y).then(buildings => {
        if (buildings && buildings.length > 0) {
          const tile = createBuildingTile(x, y, buildings, buildingsLayer.style.extrusionHeight || 1.0, materialRef, wireframe);
          tilesRef.current.set(key, tile);
          buildingsGroupRef.current.add(tile.mesh);
        } else {
          // Remove loading marker
          tilesRef.current.delete(key);
        }
      });
    });

    // Unload tiles no longer needed
    tilesRef.current.forEach((tile, key) => {
      if (!neededTiles.has(key) && tile.loaded) {
        buildingsGroupRef.current.remove(tile.mesh);
        tile.mesh.geometry.dispose();
        if (Array.isArray(tile.mesh.material)) {
          tile.mesh.material.forEach((m) => m.dispose());
        } else {
          tile.mesh.material.dispose();
        }
        tilesRef.current.delete(key);
      }
    });
  });

  return <group ref={buildingsGroupRef} />;
}

function createBuildingTile(
  tileX: number, 
  tileY: number, 
  buildings: BuildingData[], 
  extrusionScale: number,
  materialRef: React.MutableRefObject<THREE.MeshStandardMaterial | undefined>,
  useWireframe: boolean
): BuildingTileData {
  const minX = tileX * BUILDING_TILE_SIZE;
  const maxX = (tileX + 1) * BUILDING_TILE_SIZE;
  const minY = tileY * BUILDING_TILE_SIZE;
  const maxY = (tileY + 1) * BUILDING_TILE_SIZE;

  // Limit buildings per tile for performance
  const limitedBuildings = buildings.slice(0, MAX_BUILDINGS_PER_TILE);
  const count = limitedBuildings.length;

  // Create instanced mesh with vertex colors for height source differentiation
  const baseMaterial = materialRef.current!.clone();
  baseMaterial.wireframe = useWireframe;
  baseMaterial.transparent = useWireframe;
  baseMaterial.opacity = useWireframe ? 0.4 : 1.0;
  baseMaterial.depthWrite = !useWireframe;

  const mesh = new THREE.InstancedMesh(
    buildingGeometry, 
    baseMaterial, 
    count
  );
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3);

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  limitedBuildings.forEach((building, i) => {
    const bounds = geometryBounds(building.geometry);
    const centerX = (bounds.minX + bounds.maxX) / 2;
    const centerY = (bounds.minY + bounds.maxY) / 2;
    const width = bounds.maxX - bounds.minX;
    const depth = bounds.maxY - bounds.minY;
    const height = (building.height || 10) * extrusionScale;

    dummy.position.set(centerX, 0, centerY);
    dummy.scale.set(width, height, depth);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);

    // Color by height source: observed = warmer, estimated = cooler
    if (building.source === 'observed') {
      color.setHSL(0.08, 0.25, 0.45); // Warmer brown
    } else {
      color.setHSL(0.1, 0.15, 0.4);   // Cooler gray-brown
    }
    mesh.setColorAt(i, color);
  });

  mesh.instanceMatrix.needsUpdate = true;
  mesh.instanceColor!.needsUpdate = true;
  mesh.frustumCulled = true;
  mesh.castShadow = !useWireframe;
  mesh.receiveShadow = !useWireframe;
  mesh.userData = { buildingCount: count };

  return {
    x: tileX,
    y: tileY,
    mesh,
    buildings: limitedBuildings,
    bounds: { minX, maxX, minY, maxY },
    loaded: true,
    loading: false,
  };
}

function geometryBounds(geometry: GeoJSON.Polygon | GeoJSON.MultiPolygon): { minX: number, maxX: number, minY: number, maxY: number } {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  
  const coords = geometry.type === 'MultiPolygon' 
    ? geometry.coordinates.flat(2) 
    : geometry.coordinates.flat();
  
  for (const coord of coords) {
    if (Array.isArray(coord) && coord.length >= 2) {
      minX = Math.min(minX, coord[0]);
      maxX = Math.max(maxX, coord[0]);
      minY = Math.min(minY, coord[1]);
      maxY = Math.max(maxY, coord[1]);
    }
  }
  
  return { minX, maxX, minY, maxY };
}

function tileToBounds(tileX: number, tileY: number): { minLon: number, minLat: number, maxLon: number, maxLat: number } {
  // Convert Web Mercator tile coordinates back to WGS84
  // Our tiles are in Web Mercator meters (EPSG:3857)
  const mercatorMinX = tileX * BUILDING_TILE_SIZE;
  const mercatorMaxX = (tileX + 1) * BUILDING_TILE_SIZE;
  const mercatorMinY = tileY * BUILDING_TILE_SIZE;
  const mercatorMaxY = (tileY + 1) * BUILDING_TILE_SIZE;
  
  // Convert from Web Mercator to WGS84
  const minLon = mercatorXToLon(mercatorMinX);
  const maxLon = mercatorXToLon(mercatorMaxX);
  const minLat = mercatorYToLat(mercatorMinY);
  const maxLat = mercatorYToLat(mercatorMaxY);
  
  return { minLon, minLat, maxLon, maxLat };
}

function mercatorXToLon(x: number): number {
  return (x / 20037508.34) * 180;
}

function mercatorYToLat(y: number): number {
  const latRad = Math.atan(Math.exp(y / 20037508.34 * Math.PI)) * 2 - Math.PI / 2;
  return latRad * 180 / Math.PI;
}