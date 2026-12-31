import { useRef, useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';

export function VolumetricClouds() {
  const { scene, camera } = useThree();
  const cloudsRef = useRef<THREE.Mesh | null>(null);
  const timeRef = useRef(0);

  const noiseTexture = useMemo(() => {
    const size = 256;
    const data = new Uint8Array(size * size * size);
    for (let z = 0; z < size; z++) {
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const nx = x / size - 0.5;
          const ny = y / size - 0.5;
          const nz = z / size - 0.5;
          
          let value = 0;
          value += Math.sin(nx * 20) * Math.cos(ny * 20) * Math.sin(nz * 20);
          value += 0.5 * Math.sin(nx * 40) * Math.cos(ny * 40) * Math.sin(nz * 40);
          value += 0.25 * Math.sin(nx * 80) * Math.cos(ny * 80) * Math.sin(nz * 80);
          
          value = Math.max(0, value);
          data[z * size * size + y * size + x] = Math.min(255, value * 255);
        }
      }
    }
    
    const texture = new THREE.Data3DTexture(data, size, size, size);
    texture.format = THREE.RedFormat;
    texture.type = THREE.UnsignedByteType;
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.wrapR = THREE.RepeatWrapping;
    texture.needsUpdate = true;
    return texture;
  }, []);

  useEffect(() => {
    const geometry = new THREE.BoxGeometry(2000000, 500000, 2000000);
    const material = new THREE.ShaderMaterial({
      uniforms: {
        uNoise: { value: noiseTexture },
        uTime: { value: 0 },
        uCameraPos: { value: new THREE.Vector3() },
        uSunDirection: { value: new THREE.Vector3(0.3, 0.8, -0.5).normalize() },
        uCloudBase: { value: 2000 },
        uCloudTop: { value: 12000 },
        uCoverage: { value: 0.4 },
        uDensity: { value: 0.15 },
      },
      vertexShader: `
        varying vec3 vWorldPos;
        varying vec3 vNormal;
        void main() {
          vWorldPos = (modelMatrix * vec4(position, 1.0)).xyz;
          vNormal = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec3 vWorldPos;
        varying vec3 vNormal;
        uniform sampler3D uNoise;
        uniform float uTime;
        uniform vec3 uCameraPos;
        uniform vec3 uSunDirection;
        uniform float uCloudBase;
        uniform float uCloudTop;
        uniform float uCoverage;
        uniform float uDensity;
        
        float cloudDensity(vec3 pos) {
          float alt = pos.y;
          if (alt < uCloudBase || alt > uCloudTop) return 0.0;
          
          float altitudeFactor = smoothstep(uCloudBase, uCloudTop, alt);
          altitudeFactor = 1.0 - abs(altitudeFactor - 0.5) * 2.0;
          
          vec3 noisePos = pos * 0.00001 + uTime * 0.0001;
          float noise = texture(uNoise, noisePos).r;
          noise += texture(uNoise, noisePos * 2.0 + 100.0).r * 0.5;
          noise += texture(uNoise, noisePos * 4.0 + 200.0).r * 0.25;
          
          float coverage = smoothstep(uCoverage - 0.1, uCoverage + 0.1, noise);
          return coverage * altitudeFactor * uDensity;
        }
        
        vec3 henyeyGreenstein(float g, float cosTheta) {
          float denom = 1.0 + g * g - 2.0 * g * cosTheta;
          return (1.0 - g * g) / (denom * sqrt(denom));
        }
        
        void main() {
          vec3 viewDir = normalize(uCameraPos - vWorldPos);
          float density = cloudDensity(vWorldPos);
          
          if (density < 0.001) discard;
          
          // Single scattering
          float cosTheta = dot(viewDir, uSunDirection);
          float phase = henyeyGreenstein(0.85, cosTheta);
          
          // Silver lining
          float silverLining = pow(max(0.0, 1.0 + cosTheta), 16.0) * 0.3;
          
          // Cloud color
          vec3 cloudColor = mix(
            vec3(0.95, 0.95, 0.98),  // Lit
            vec3(0.4, 0.4, 0.5),      // Shadow
            smoothstep(-0.5, 0.5, cosTheta)
          );
          
          // Sunset colors
          float sunHeight = uSunDirection.y;
          if (sunHeight < 0.3) {
            float sunsetFactor = 1.0 - smoothstep(-0.2, 0.3, sunHeight);
            cloudColor = mix(cloudColor, vec3(1.0, 0.6, 0.3), sunsetFactor * 0.5);
            cloudColor = mix(cloudColor, vec3(1.0, 0.3, 0.1), sunsetFactor * 0.3);
          }
          
          vec3 color = cloudColor * (phase * 0.3 + silverLining) * density;
          
          // Add atmospheric perspective
          float dist = length(vWorldPos - uCameraPos);
          color *= exp(-dist * 0.000001);
          
          gl_FragColor = vec4(color, density * 0.6);
        }
      `,
      transparent: true,
      side: THREE.BackSide,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });

    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.y = 6000;
    mesh.name = 'VolumetricClouds';
    mesh.frustumCulled = false;
    scene.add(mesh);
    cloudsRef.current = mesh;

    return () => {
      scene.remove(mesh);
      geometry.dispose();
      material.dispose();
      noiseTexture.dispose();
    };
  }, [scene, noiseTexture]);

  useFrame((_, delta) => {
    timeRef.current += delta * 0.5;
    if (cloudsRef.current) {
      const material = cloudsRef.current.material as THREE.ShaderMaterial;
      material.uniforms.uTime.value = timeRef.current;
      material.uniforms.uCameraPos.value.copy(camera.position);
      
      // Move clouds with camera horizontally
      cloudsRef.current.position.x = camera.position.x;
      cloudsRef.current.position.z = camera.position.z;
    }
  });

  return null;
}