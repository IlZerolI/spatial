import { useRef, useEffect } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useWorldStore } from '../../stores/worldStore';

export function Lighting({ visualizationMode }: { visualizationMode: string }) {
  const { scene } = useThree();
  const lightsRef = useRef<THREE.Group>(new THREE.Group());

  useEffect(() => {
    lightsRef.current.name = 'LightingGroup';
    scene.add(lightsRef.current);

    // Ambient light
    const ambient = new THREE.AmbientLight(0x404060, 0.3);
    lightsRef.current.add(ambient);

    // Main sun light
    const sunLight = new THREE.DirectionalLight(0xffffee, 1.5);
    sunLight.position.set(100000, 200000, -50000);
    sunLight.castShadow = visualizationMode !== 'wireframe' && visualizationMode !== 'data';
    sunLight.shadow.mapSize.width = 2048;
    sunLight.shadow.mapSize.height = 2048;
    sunLight.shadow.camera.near = 1000;
    sunLight.shadow.camera.far = 500000;
    sunLight.shadow.camera.left = -100000;
    sunLight.shadow.camera.right = 100000;
    sunLight.shadow.camera.top = 100000;
    sunLight.shadow.camera.bottom = -100000;
    sunLight.shadow.bias = -0.0001;
    sunLight.shadow.normalBias = 10;
    lightsRef.current.add(sunLight);

    // Fill light
    const fillLight = new THREE.DirectionalLight(0x88aaff, 0.3);
    fillLight.position.set(-50000, 50000, 50000);
    lightsRef.current.add(fillLight);

    // Rim light
    const rimLight = new THREE.DirectionalLight(0xffddaa, 0.2);
    rimLight.position.set(0, -50000, 0);
    lightsRef.current.add(rimLight);

    // Hemisphere light for natural outdoor lighting
    const hemiLight = new THREE.HemisphereLight(0x88ccff, 0x332211, 0.4);
    lightsRef.current.add(hemiLight);

    return () => {
      scene.remove(lightsRef.current);
      lightsRef.current.traverse((obj) => {
        if (obj instanceof THREE.Light) {
          obj.dispose();
        }
      });
    };
  }, [scene, visualizationMode]);

  useFrame(() => {
    const { camera } = useThree();
    if (lightsRef.current) {
      lightsRef.current.children.forEach((light) => {
        if (light instanceof THREE.DirectionalLight && light.castShadow) {
          light.shadow.camera.position.copy(camera.position);
          light.shadow.camera.lookAt(camera.position.x, 0, camera.position.z);
        }
      });
    }
  });

  return null;
}