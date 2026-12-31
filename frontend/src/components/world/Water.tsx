import { useRef, useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useWorldStore } from '../../stores/worldStore';

export function Water() {
  const { visualizationMode } = useWorldStore();
  const { scene, camera } = useThree();
  const waterRef = useRef<THREE.Mesh | null>(null);
  const timeRef = useRef(0);

  const waterGeometry = useMemo(() => {
    const geometry = new THREE.PlaneGeometry(4000000, 4000000, 256, 256);
    geometry.rotateX(-Math.PI / 2);
    return geometry;
  }, []);

  const waterMaterial = useMemo(() => {
    const material = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uCameraPos: { value: new THREE.Vector3() },
        uSunDirection: { value: new THREE.Vector3(0.3, 0.8, -0.5).normalize() },
        uSunColor: { value: new THREE.Color(0xffffee) },
        uWaterColor: { value: new THREE.Color(0x0d1b3a) },
        uWaterDeepColor: { value: new THREE.Color(0x051020) },
        uFoamColor: { value: new THREE.Color(0xffffff) },
        uFoamTexture: { value: null },
        uNormalMap: { value: null },
      },
      vertexShader: `
        varying vec3 vWorldPos;
        varying vec2 vUv;
        varying vec3 vNormal;
        
        uniform float uTime;
        
        // Gerstner waves
        vec3 gerstnerWave(vec2 pos, vec2 dir, float amplitude, float wavelength, float speed, float time) {
          float k = 2.0 * 3.14159 / wavelength;
          float c = sqrt(9.8 / k);
          float f = k * dot(dir, pos) - speed * time;
          float a = amplitude / (k * 1.0);
          
          float cosF = cos(f);
          float sinF = sin(f);
          
          vec3 offset = vec3(dir * a * cosF, a * sinF);
          return offset;
        }
        
        void main() {
          vUv = uv;
          vNormal = normal;
          
          vec3 pos = position;
          
          // Multiple wave layers
          pos += gerstnerWave(pos.xz, normalize(vec2(0.8, 0.6)), 15.0, 200.0, 1.0, uTime);
          pos += gerstnerWave(pos.xz, normalize(vec2(-0.3, 0.9)), 8.0, 100.0, 1.5, uTime);
          pos += gerstnerWave(pos.xz, normalize(vec2(0.5, -0.5)), 3.0, 50.0, 2.0, uTime);
          pos += gerstnerWave(pos.xz, normalize(vec2(-0.7, -0.7)), 1.0, 20.0, 3.0, uTime);
          
          vWorldPos = (modelMatrix * vec4(pos, 1.0)).xyz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
        }
      `,
      fragmentShader: `
        varying vec3 vWorldPos;
        varying vec2 vUv;
        varying vec3 vNormal;
        
        uniform vec3 uCameraPos;
        uniform vec3 uSunDirection;
        uniform vec3 uSunColor;
        uniform vec3 uWaterColor;
        uniform vec3 uWaterDeepColor;
        uniform vec3 uFoamColor;
        
        float fresnel(vec3 viewDir, vec3 normal, float n1, float n2) {
          float cosTheta = dot(viewDir, normal);
          float r0 = pow((n1 - n2) / (n1 + n2), 2.0);
          return r0 + (1.0 - r0) * pow(1.0 - cosTheta, 5.0);
        }
        
        void main() {
          vec3 viewDir = normalize(uCameraPos - vWorldPos);
          vec3 normal = normalize(vNormal);
          
          // Depth-based color
          float depth = max(0.0, -vWorldPos.y) / 100.0;
          vec3 baseColor = mix(uWaterColor, uWaterDeepColor, smoothstep(0.0, 1.0, depth));
          
          // Reflection
          vec3 reflectDir = reflect(-viewDir, normal);
          float sunReflection = pow(max(0.0, dot(reflectDir, uSunDirection)), 128.0);
          
          // Fresnel
          float F = fresnel(viewDir, normal, 1.0, 1.33);
          
          // Specular highlights
          float specular = pow(max(0.0, dot(reflectDir, uSunDirection)), 64.0) * F * 2.0;
          
          // Foam at wave crests
          float foam = smoothstep(0.7, 1.0, sin(vWorldPos.x * 0.01 + vWorldPos.z * 0.01) * 0.5 + 0.5);
          foam *= smoothstep(-5.0, 5.0, vWorldPos.y);
          
          // Caustics approximation
          float caustics = sin(vWorldPos.x * 0.05 + vWorldPos.z * 0.05 + uTime) * 0.5 + 0.5;
          caustics *= smoothstep(0.0, 50.0, -vWorldPos.y);
          
          vec3 color = baseColor * (1.0 - F) + uSunColor * (F * 0.5 + sunReflection);
          color += uSunColor * specular;
          color += uFoamColor * foam * 0.5;
          color += vec3(0.1, 0.2, 0.3) * caustics * 0.1;
          
          // Atmospheric fog
          float dist = length(vWorldPos - uCameraPos);
          float fog = smoothstep(100000.0, 500000.0, dist);
          color = mix(color, vec3(0.1, 0.2, 0.3), fog * 0.5);
          
          gl_FragColor = vec4(color, 1.0 - F * 0.5 + foam * 0.3);
        }
      `,
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    return material;
  }, []);

  useEffect(() => {
    const mesh = new THREE.Mesh(waterGeometry, waterMaterial);
    mesh.position.y = 0;
    mesh.name = 'Water';
    mesh.frustumCulled = false;
    scene.add(mesh);
    waterRef.current = mesh;

    return () => {
      scene.remove(mesh);
      waterGeometry.dispose();
      waterMaterial.dispose();
    };
  }, [scene, waterGeometry, waterMaterial]);

  useFrame((_, delta) => {
    timeRef.current += delta;
    if (waterRef.current) {
      const material = waterRef.current.material as THREE.ShaderMaterial;
      material.uniforms.uTime.value = timeRef.current;
      material.uniforms.uCameraPos.value.copy(camera.position);
    }
  });

  return null;
}