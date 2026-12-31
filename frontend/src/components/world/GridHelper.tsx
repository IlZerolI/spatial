import { useRef, useEffect } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useWorldStore } from '../../stores/worldStore';

export function GridHelper() {
  const { camera, viewport, preferences } = useWorldStore();
  const { scene } = useThree();
  const gridRef = useRef<THREE.GridHelper | null>(null);
  const axesRef = useRef<THREE.AxesHelper | null>(null);

  useEffect(() => {
    if (!preferences.showScale) return;

    const grid = new THREE.GridHelper(100000, 10, 0x22d3ee, 0x243042);
    grid.name = 'WorldGrid';
    grid.material.opacity = 0.3;
    grid.material.transparent = true;
    grid.material.depthWrite = false;
    grid.position.y = 0;
    scene.add(grid);
    gridRef.current = grid;

    const axes = new THREE.AxesHelper(50000);
    axes.name = 'WorldAxes';
    scene.add(axes);
    axesRef.current = axes;

    return () => {
      scene.remove(grid);
      scene.remove(axes);
      grid.geometry.dispose();
      if (Array.isArray(grid.material)) {
        grid.material.forEach((m) => m.dispose());
      } else {
        grid.material.dispose();
      }
      axes.geometry.dispose();
      if (Array.isArray(axes.material)) {
        axes.material.forEach((m) => m.dispose());
      } else {
        axes.material.dispose();
      }
    };
  }, [scene, preferences.showScale]);

  useFrame(() => {
    if (gridRef.current) {
      const cam = useThree().camera;
      const gridSize = Math.max(10000, Math.pow(2, Math.floor(Math.log2(cam.position.y / 1000)))) * 10;
      gridRef.current.scale.setScalar(gridSize / 100000);
      gridRef.current.position.set(
        Math.round(cam.position.x / gridSize) * gridSize,
        0,
        Math.round(cam.position.z / gridSize) * gridSize
      );
    }
  });

  return null;
}