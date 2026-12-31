import { useRef, useEffect } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useWorldStore } from '../../stores/worldStore';

export function Atmosphere() {
  const { scene } = useThree();
  const atmosphereRef = useRef<THREE.Mesh | null>(null);

  useEffect(() => {
    // Create atmospheric scattering sphere
    const geometry = new THREE.SphereGeometry(6371000 * 1.1, 64, 64); // Earth radius + atmosphere
    const material = new THREE.ShaderMaterial({
      vertexShader: `
        varying vec3 vWorldPosition;
        varying vec3 vNormal;
        void main() {
          vWorldPosition = (modelMatrix * vec4(position, 1.0)).xyz;
          vNormal = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec3 vWorldPosition;
        varying vec3 vNormal;
        uniform vec3 uCameraPosition;
        uniform vec3 uSunDirection;
        
        void main() {
          vec3 viewDir = normalize(uCameraPosition - vWorldPosition);
          vec3 sunDir = normalize(uSunDirection);
          
          // Rayleigh scattering (blue sky)
          float rayleigh = pow(1.0 - max(0.0, dot(viewDir, vNormal)), 2.0);
          
          // Mie scattering (haze/horizon glow)
          float mie = pow(max(0.0, dot(viewDir, sunDir)), 16.0);
          
          // Atmosphere color
          vec3 rayleighColor = vec3(0.3, 0.5, 1.0) * rayleigh * 0.15;
          vec3 mieColor = vec3(1.0, 0.8, 0.5) * mie * 0.08;
          
          // Density falloff
          float altitude = length(vWorldPosition) - 6371000.0;
          float density = exp(-altitude / 8000.0);
          
          vec3 color = (rayleighColor + mieColor) * density;
          float alpha = (rayleigh + mie * 0.5) * density * 0.3;
          
          gl_FragColor = vec4(color, alpha);
        }
      `,
      uniforms: {
        uCameraPosition: { value: new THREE.Vector3() },
        uSunDirection: { value: new THREE.Vector3(0.3, 0.8, -0.5).normalize() },
      },
      transparent: true,
      side: THREE.BackSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = 'Atmosphere';
    mesh.frustumCulled = false;
    scene.add(mesh);
    atmosphereRef.current = mesh;

    return () => {
      scene.remove(mesh);
      geometry.dispose();
      material.dispose();
    };
  }, [scene]);

  useFrame(() => {
    if (atmosphereRef.current) {
      const { camera } = useThree();
      (atmosphereRef.current.material as THREE.ShaderMaterial).uniforms.uCameraPosition.value.copy(camera.position);
    }
  });

  return null;
}