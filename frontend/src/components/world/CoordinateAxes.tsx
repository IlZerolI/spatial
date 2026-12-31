import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useWorldStore } from '../../stores/worldStore';

export function CoordinateAxes() {
  const { preferences } = useWorldStore();
  const { scene } = useThree();
  const compassRef = useRef<THREE.Group | null>(null);

  useEffect(() => {
    if (!preferences.showCompass) return;

    const group = new THREE.Group();
    group.name = 'Compass';

    const ringGeometry = new THREE.RingGeometry(80, 100, 64);
    const ringMaterial = new THREE.MeshBasicMaterial({
      color: 0x243042,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.8,
      depthTest: false,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(ringGeometry, ringMaterial);
    ring.rotation.x = -Math.PI / 2;
    group.add(ring);

    const cardinalDirections = ['N', 'E', 'S', 'W'];
    cardinalDirections.forEach((dir, i) => {
      const angle = (i * Math.PI / 2) - Math.PI / 2;
      const x = Math.cos(angle) * 90;
      const z = Math.sin(angle) * 90;

      const sprite = createTextSprite(dir, 0x22d3ee, 32);
      sprite.position.set(x, 5, z);
      sprite.rotation.x = -Math.PI / 2;
      group.add(sprite);
    });

    const needleGeometry = new THREE.ConeGeometry(5, 20, 4);
    const needleMaterial = new THREE.MeshBasicMaterial({
      color: 0xf87171,
      depthTest: false,
      depthWrite: false,
    });
    const needle = new THREE.Mesh(needleGeometry, needleMaterial);
    needle.rotation.x = -Math.PI / 2;
    needle.rotation.z = Math.PI;
    needle.position.y = 3;
    group.add(needle);

    group.position.set(-200, 10, -200);
    group.scale.setScalar(0.5);
    scene.add(group);
    compassRef.current = group;

    return () => {
      scene.remove(group);
      group.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          obj.material.dispose();
        } else if (obj instanceof THREE.Sprite) {
          obj.material.dispose();
        }
      });
    };
  }, [scene, preferences.showCompass]);

  useFrame(() => {
    if (compassRef.current) {
      const cam = useThree().camera;
      compassRef.current.rotation.y = -cam.rotation.y;
    }
  });

  return null;
}

function createTextSprite(text: string, color: number, size: number): THREE.Sprite {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;
  canvas.width = 128;
  canvas.height = 128;

  ctx.font = `bold ${size}px Inter, sans-serif`;
  ctx.fillStyle = `#${color.toString(16).padStart(6, '0')}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 64, 64);

  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;

  const material = new THREE.SpriteMaterial({
    map: texture,
    depthTest: false,
    depthWrite: false,
    transparent: true,
  });

  const sprite = new THREE.Sprite(material);
  sprite.scale.set(40, 40, 1);

  return sprite;
}