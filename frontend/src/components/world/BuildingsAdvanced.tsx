// Buildings Advanced - Simplified version
import { useMemo, useEffect, useRef, useState, useCallback } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useWorldStore } from '../../stores/worldStore';
import type { BuildingData, GeoJSON } from '../../types';

const BUILDING_TILE_SIZE = 5000;
const MAX_BUILDINGS_PER_TILE = 2000;
const LOD_DISTANCES = [5000, 15000, 50000, 150000];

interface BuildingTileData {
  x: number;
  y: number;
  meshes: THREE.InstancedMesh[];
  buildings: BuildingData[];
  bounds: { minX: number; maxX: number; minY: number; maxY: number };
  loaded: boolean;
  loading: boolean;
}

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

const buildingGeometry = new THREE.BoxGeometry(1, 1, 1);
buildingGeometry.translate(0, 0.5, 0);

const lodGeometries = [
  buildingGeometry,
  createSimplifiedGeometry(0.8),
  createSimplifiedGeometry(0.5),
  createSimplifiedGeometry(0.2),
];

function createSimplifiedGeometry(scale: number): THREE.BoxGeometry {
  const geo = new THREE.BoxGeometry(scale, scale, scale);
  geo.translate(0, scale * 0.5, 0);
  return geo;
}

export function BuildingsAdvanced() {
  const { camera, layers, visualizationMode, preferences } = useWorldStore();
  const { scene } = useThree();
  const tilesRef = useRef<Map<string, BuildingTileData>>(new Map());
  const buildingsGroupRef = useRef<THREE.Group>(new THREE.Group());
  const [loadingTiles, setLoadingTiles] = useState<Set<string>>(new Set());
  const abortControllersRef = useRef<Map<string, AbortController>>(new Map());
  const [materials, setMaterials] = useState<THREE.MeshStandardMaterial[]>([]);

  const buildingsLayer = layers.find((l) => l.type === 'buildings' && l.style.visible);

  useEffect(() => {
    const mats = [
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.8,
        metalness: 0.1,
        flatShading: true,
        vertexColors: true,
      }),
      new THREE.MeshStandardMaterial({
        color: 0x8b7d6b,
        roughness: 0.85,
        metalness: 0.1,
        flatShading: true,
      }),
      new THREE.MeshStandardMaterial({
        color: 0x8b7d6b,
        roughness: 0.9,
        metalness: 0.05,
        flatShading: true,
      }),
      new THREE.MeshStandardMaterial({
        color: 0x7a6b5a,
        roughness: 0.95,
        metalness: 0.0,
        flatShading: true,
      }),
    ];
    setMaterials(mats);

    return () => mats.forEach(m => m.dispose());
  }, []);

  useEffect(() => {
    buildingsGroupRef.current.name = 'BuildingsGroupAdvanced';
    scene.add(buildingsGroupRef.current);

    return () => {
      scene.remove(buildingsGroupRef.current);
      tilesRef.current.forEach((tile) => {
        tile.meshes.forEach(mesh => {
          mesh.geometry.dispose();
          if (Array.isArray(mesh.material)) {
            mesh.material.forEach(m => m.dispose());
          } else {
            mesh.material.dispose();
          }
        });
      });
      abortControllersRef.current.forEach((controller) => controller.abort());
    };
  }, [scene]);

  const cameraTileX = useMemo(() => Math.floor(camera.position[0] / BUILDING_TILE_SIZE), [camera.position[0]]);
  const cameraTileY = useMemo(() => Math.floor(camera.position[2] / BUILDING_TILE_SIZE), [camera.position[2]]);

  const tileRange = useMemo(() => Math.max(1, Math.floor(100000 / BUILDING_TILE_SIZE)), []);

  const fetchTileBuildings = useCallback(async (tileX: number, tileY: number): Promise<BuildingData[] | null> => {
    const cacheKey = `${tileX},${tileY}`;
    
    const cached = useWorldStore.getState().getBuildingData(cacheKey);
    if (cached) return cached;

    if (loadingTiles.has(cacheKey)) return null;

    const existingController = abortControllersRef.current.get(cacheKey);
    if (existingController) existingController.abort();
    const controller = new AbortController();
    abortControllersRef.current.set(cacheKey, controller);

    setLoadingTiles(prev => new Set(prev).add(cacheKey));

    try {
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

      if (!response.ok) throw new Error(`HTTP ${response.status}`);

      const result = await response.json();
      
      if (result.buildings && result.buildings.length > 0) {
        const buildings: BuildingData[] = result.buildings.map((b: any) => ({
          id: b.id,
          geometry: b.geometry,
          height: b.height ?? 10,
          minHeight: b.minHeight,
          levels: b.levels ?? undefined,
          type: b.type ?? undefined,
          name: b.name ?? undefined,
          source: b.heightSource === 'explicit' || b.heightSource === 'levels' ? 'observed' : 'estimated',
          confidence: b.heightConfidence,
        }));
        
        useWorldStore.getState().setBuildingData(cacheKey, buildings);
        return buildings;
      }
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return null;
      console.warn(`Failed to fetch buildings for tile ${cacheKey}:`, error);
    } finally {
      setLoadingTiles(prev => { const next = new Set(prev); next.delete(cacheKey); return next; });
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
        }
      }
    }

    tilesToLoad.slice(0, 3).forEach(({ x, y }) => {
      const key = `${x},${y}`;
      if (tilesRef.current.has(key)) return;
      
      tilesRef.current.set(key, {
        x, y,
        meshes: [],
        buildings: [],
        bounds: { minX: 0, maxX: 0, minY: 0, maxY: 0 },
        loaded: false,
        loading: true,
      });
      
      fetchTileBuildings(x, y).then(buildings => {
        if (buildings && buildings.length > 0) {
          const tile = createBuildingTile(x, y, buildings, buildingsLayer.style.extrusionHeight || 1.0, materials);
          tilesRef.current.set(key, tile);
          tile.meshes.forEach(mesh => buildingsGroupRef.current.add(mesh));
        } else {
          tilesRef.current.delete(key);
        }
      });
    });

    tilesRef.current.forEach((tile, key) => {
      if (!neededTiles.has(key) && tile.loaded) {
        tile.meshes.forEach(mesh => buildingsGroupRef.current.remove(mesh));
        tile.meshes.forEach(mesh => mesh.geometry.dispose());
        tilesRef.current.delete(key);
      } else if (tile.loaded) {
        const camPos = useThree().camera.position;
        const tileCenterX = (tile.bounds.minX + tile.bounds.maxX) / 2;
        const tileCenterY = (tile.bounds.minY + tile.bounds.maxY) / 2;
        const dist = Math.sqrt(
          Math.pow(camPos.x - tileCenterX, 2) + 
          Math.pow(camPos.z - tileCenterY, 2)
        );
        
        let activeLOD = 0;
        if (dist > LOD_DISTANCES[0]) activeLOD = 1;
        if (dist > LOD_DISTANCES[1]) activeLOD = 2;
        if (dist > LOD_DISTANCES[2]) activeLOD = 3;
        
        tile.meshes.forEach((mesh, i) => {
          mesh.visible = i === activeLOD;
        });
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
  materials: THREE.MeshStandardMaterial[]
): BuildingTileData {
  const minX = tileX * BUILDING_TILE_SIZE;
  const maxX = (tileX + 1) * BUILDING_TILE_SIZE;
  const minY = tileY * BUILDING_TILE_SIZE;
  const maxY = (tileY + 1) * BUILDING_TILE_SIZE;

  const limitedBuildings = buildings.slice(0, MAX_BUILDINGS_PER_TILE);
  const meshes: THREE.InstancedMesh[] = [];

  lodGeometries.forEach((geometry, lodIndex) => {
    const count = limitedBuildings.length;
    const material = materials[lodIndex] || new THREE.MeshStandardMaterial({ color: 0x8b7d6b });
    const mesh = new THREE.InstancedMesh(geometry, material.clone(), count);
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
      const height = (building.height || 10) * (lodIndex === 0 ? extrusionScale : 1.0);

      dummy.position.set(centerX, 0, centerY);
      dummy.scale.set(width, height, depth);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);

      if (building.source === 'observed') {
        color.setHSL(0.08, 0.25, 0.45);
      } else {
        color.setHSL(0.1, 0.15, 0.4);
      }
      mesh.setColorAt(i, color);
    });

    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor!.needsUpdate = true;
    mesh.frustumCulled = true;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.visible = lodIndex === 0;
    mesh.userData = { buildingCount: count, lodLevel: lodIndex };

    meshes.push(mesh);
  });

  return {
    x: tileX,
    y: tileY,
    meshes,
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
  const mercatorMinX = tileX * BUILDING_TILE_SIZE;
  const mercatorMaxX = (tileX + 1) * BUILDING_TILE_SIZE;
  const mercatorMinY = tileY * BUILDING_TILE_SIZE;
  const mercatorMaxY = (tileY + 1) * BUILDING_TILE_SIZE;
  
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