import { useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useWorldStore } from '../../stores/worldStore';

export function CursorTracker() {
  const { gl, scene, camera, pointer } = useThree();
  const { setHoveredCoordinate } = useWorldStore();
  const raycaster = useRef(new THREE.Raycaster());
  const terrainMeshes = useRef<THREE.Mesh[]>([]);

  useFrame(() => {
    if (!pointer || pointer.x === 0 && pointer.y === 0) {
      setHoveredCoordinate(null, null);
      return;
    }

    // Collect terrain meshes for raycasting
    terrainMeshes.current = [];
    scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.userData?.hasRealData !== false) {
        terrainMeshes.current.push(obj);
      }
    });

    if (terrainMeshes.current.length === 0) {
      setHoveredCoordinate(null, null);
      return;
    }

    raycaster.current.setFromCamera(pointer, camera);
    const intersects = raycaster.current.intersectObjects(terrainMeshes.current, true);

    if (intersects.length > 0) {
      const point = intersects[0].point;
      // Convert world position to lat/lon (Web Mercator inverse)
      const lon = (point.x / 20037508.34) * 180;
      const latRad = Math.atan(Math.sinh(-point.z / 20037508.34 * Math.PI)) * 2;
      const lat = latRad * 180 / Math.PI;
      
      setHoveredCoordinate({ longitude: lon, latitude: lat, altitude: point.y }, point.y);
    } else {
      setHoveredCoordinate(null, null);
    }
  });

  return null;
}