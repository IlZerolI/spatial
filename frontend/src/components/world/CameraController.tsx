import { useRef, useEffect } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useWorldStore } from '../../stores/worldStore';

export function CameraController() {
  const { preferences, viewport } = useWorldStore();
  const { camera: threeCamera, controls } = useThree();
  const prevViewport = useRef({ zoom: 1, center: { longitude: 0, latitude: 0 } });

  // Type the controls as OrbitControls
  const orbitControls = controls as any;

  useFrame(() => {
    if (orbitControls) {
      const position = threeCamera.position.toArray() as [number, number, number];
      const target = orbitControls.target.toArray() as [number, number, number];

      useWorldStore.getState().setCamera({
        position,
        target,
        zoom: threeCamera.zoom,
        bearing: THREE.MathUtils.radToDeg(Math.atan2(position[0] - target[0], position[2] - target[2])),
        pitch: THREE.MathUtils.radToDeg(Math.atan2(position[1] - target[1], Math.hypot(position[0] - target[0], position[2] - target[2]))) - 90,
      });
    }
  });

  useEffect(() => {
    if (!orbitControls) return;

    orbitControls.enableDamping = preferences.cameraInertia;
    orbitControls.dampingFactor = 0.05;
    orbitControls.enablePan = true;
    orbitControls.enableZoom = true;
    orbitControls.enableRotate = true;
    orbitControls.minDistance = 10;
    orbitControls.maxDistance = 5000000;
    orbitControls.minPolarAngle = 0;
    orbitControls.maxPolarAngle = Math.PI / 2 - 0.01;
    orbitControls.minAzimuthAngle = -Infinity;
    orbitControls.maxAzimuthAngle = Infinity;
  }, [orbitControls, preferences.cameraInertia]);

  // Sync camera to viewport changes
  useEffect(() => {
    if (!orbitControls) return;
    // Camera sync is handled by the store
  }, [viewport.center, viewport.zoom, viewport.bearing, viewport.pitch]);

  return null;
}