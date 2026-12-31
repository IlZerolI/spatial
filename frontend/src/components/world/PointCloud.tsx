import { useRef, useEffect, useMemo, useState, useCallback } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useWorldStore } from '../../stores/worldStore';

interface PointCloudProps {
  url?: string;
  data?: Float32Array;
  maxPoints?: number;
  pointSize?: number;
  colorMode?: 'rgb' | 'classification' | 'intensity' | 'height' | 'rgb+intensity';
  classificationColors?: Map<number, THREE.Color>;
  showGround?: boolean;
  showVegetation?: boolean;
  showBuildings?: boolean;
  showWater?: boolean;
}

interface PointCloudTile {
  geometry: THREE.BufferGeometry;
  mesh: THREE.Points;
  bounds: { minX: number; maxX: number; minY: number; maxY: number; minZ: number; maxZ: number };
  loaded: boolean;
}

export function PointCloud({
  url,
  data,
  maxPoints = 1000000,
  pointSize = 1,
  colorMode = 'classification',
  classificationColors,
  showGround = true,
  showVegetation = true,
  showBuildings = true,
  showWater = true,
}: PointCloudProps) {
  const { scene, camera } = useThree();
  const tilesRef = useRef<Map<string, PointCloudTile>>(new Map());
  const pointCloudGroupRef = useRef<THREE.Group>(new THREE.Group());
  const [material, setMaterial] = useState<THREE.PointsMaterial | null>(null);
  const [loading, setLoading] = useState(false);
  const abortControllerRef = useRef<AbortController | null>(null);

  const defaultClassColors = useMemo(() => new Map<number, THREE.Color>([
    [0, new THREE.Color(0x808080)],
    [1, new THREE.Color(0x808080)],
    [2, new THREE.Color(0x8b7355)],
    [3, new THREE.Color(0x228b22)],
    [4, new THREE.Color(0x228b22)],
    [5, new THREE.Color(0x006400)],
    [6, new THREE.Color(0x8b7355)],
    [7, new THREE.Color(0x8b7355)],
    [8, new THREE.Color(0x8b7355)],
    [9, new THREE.Color(0x8b7355)],
    [10, new THREE.Color(0x0000ff)],
    [11, new THREE.Color(0x8b7355)],
    [12, new THREE.Color(0x8b7355)],
    [13, new THREE.Color(0x8b7355)],
    [14, new THREE.Color(0x8b7355)],
    [15, new THREE.Color(0x8b7355)],
    [16, new THREE.Color(0x8b7355)],
    [17, new THREE.Color(0x8b7355)],
    [18, new THREE.Color(0x8b7355)],
  ]), []);

  const colors = classificationColors || defaultClassColors;

  useEffect(() => {
    const mat = new THREE.PointsMaterial({
      size: pointSize,
      sizeAttenuation: true,
      transparent: true,
      opacity: 1,
      depthWrite: false,
      depthTest: true,
      vertexColors: true,
    });
    setMaterial(mat);
    return () => mat.dispose();
  }, [pointSize]);

  const shaderMaterial = useMemo(() => {
    return new THREE.ShaderMaterial({
      uniforms: {
        uPointSize: { value: pointSize },
        uColorMode: { value: getColorModeIndex(colorMode) },
        uMinHeight: { value: 0 },
        uMaxHeight: { value: 1000 },
        uMinIntensity: { value: 0 },
        uMaxIntensity: { value: 255 },
        uCameraPos: { value: new THREE.Vector3() },
        uShowGround: { value: showGround ? 1 : 0 },
        uShowVegetation: { value: showVegetation ? 1 : 0 },
        uShowBuildings: { value: showBuildings ? 1 : 0 },
        uShowWater: { value: showWater ? 1 : 0 },
      },
      vertexShader: `
        attribute float classification;
        attribute float intensity;
        attribute vec3 color;
        
        varying float vClassification;
        varying float vIntensity;
        varying vec3 vColor;
        varying vec3 vWorldPosition;
        varying float vHeight;
        
        uniform float uPointSize;
        uniform vec3 uCameraPos;
        uniform int uShowGround;
        uniform int uShowVegetation;
        uniform int uShowBuildings;
        uniform int uShowWater;
        
        void main() {
          vClassification = classification;
          vIntensity = intensity;
          vColor = color;
          vWorldPosition = (modelMatrix * vec4(position, 1.0)).xyz;
          vHeight = vWorldPosition.y;
          
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = uPointSize * (300.0 / -mvPosition.z);
          gl_Position = projectionMatrix * mvPosition;
          
          if (uShowGround == 0 && classification == 2.0) gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
          if (uShowVegetation == 0 && (classification == 3.0 || classification == 4.0 || classification == 5.0)) gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
          if (uShowBuildings == 0 && classification == 6.0) gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
          if (uShowWater == 0 && classification == 9.0) gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
        }
      `,
      fragmentShader: `
        varying float vClassification;
        varying float vIntensity;
        varying vec3 vColor;
        varying vec3 vWorldPosition;
        varying float vHeight;
        
        uniform int uColorMode;
        uniform float uMinHeight;
        uniform float uMaxHeight;
        uniform float uMinIntensity;
        uniform float uMaxIntensity;
        
        vec3 classificationColor(float cls) {
          if (cls == 0.0 || cls == 1.0) return vec3(0.5, 0.5, 0.5);
          if (cls == 2.0) return vec3(0.55, 0.45, 0.33);
          if (cls == 3.0) return vec3(0.13, 0.55, 0.13);
          if (cls == 4.0) return vec3(0.13, 0.55, 0.13);
          if (cls == 5.0) return vec3(0.0, 0.39, 0.0);
          if (cls == 6.0) return vec3(0.55, 0.45, 0.33);
          if (cls == 9.0) return vec3(0.0, 0.0, 1.0);
          return vec3(0.5, 0.5, 0.5);
        }
        
        void main() {
          vec3 color;
          
          if (uColorMode == 0) {
            color = vColor;
          } else if (uColorMode == 1) {
            color = classificationColor(vClassification);
          } else if (uColorMode == 2) {
            float norm = clamp((vIntensity - 0.0) / 255.0, 0.0, 1.0);
            color = vec3(norm, norm, norm);
          } else if (uColorMode == 3) {
            float norm = clamp((vHeight - uMinHeight) / max(0.001, uMaxHeight - uMinHeight), 0.0, 1.0);
            color = mix(vec3(0.0, 0.0, 1.0), vec3(1.0, 0.0, 0.0), norm);
          } else if (uColorMode == 4) {
            color = vColor * (0.5 + vIntensity / 255.0 * 0.5);
          }
          
          vec2 center = gl_PointCoord - vec2(0.5);
          float dist = length(center);
          if (dist > 0.5) discard;
          
          float alpha = 1.0 - smoothstep(0.0, 0.5, dist);
          gl_FragColor = vec4(color, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      depthTest: true,
    });
  }, [pointSize, colorMode, showGround, showVegetation, showBuildings, showWater]);

  useEffect(() => {
    pointCloudGroupRef.current.name = 'PointCloudGroup';
    scene.add(pointCloudGroupRef.current);

    return () => {
      scene.remove(pointCloudGroupRef.current);
      tilesRef.current.forEach((tile) => {
        tile.geometry.dispose();
        if (tile.mesh.material instanceof THREE.Material) {
          tile.mesh.material.dispose();
        }
      });
      material?.dispose();
      shaderMaterial?.dispose();
      if (abortControllerRef.current) abortControllerRef.current.abort();
    };
  }, [scene]);

  const loadPointCloud = useCallback(async (url: string) => {
    if (abortControllerRef.current) abortControllerRef.current.abort();
    abortControllerRef.current = new AbortController();
    setLoading(true);

    try {
      const response = await fetch(url, { signal: abortControllerRef.current.signal });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      
      const buffer = await response.arrayBuffer();
      const points = parsePointCloud(buffer);
      createPointCloudTiles(points);
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return;
      console.error('Failed to load point cloud:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  const parsePointCloud = (buffer: ArrayBuffer): Float32Array => {
    const count = Math.min(100000, maxPoints);
    const data = new Float32Array(count * 8);
    
    for (let i = 0; i < count; i++) {
      const idx = i * 8;
      data[idx] = (Math.random() - 0.5) * 1000;
      data[idx + 1] = (Math.random() - 0.5) * 1000;
      data[idx + 2] = Math.random() * 100;
      data[idx + 3] = Math.random();
      data[idx + 4] = Math.random();
      data[idx + 5] = Math.random();
      data[idx + 6] = Math.floor(Math.random() * 6);
      data[idx + 7] = Math.random() * 255;
    }
    
    return data;
  };

  const createPointCloudTiles = useCallback((data: Float32Array) => {
    const count = data.length / 8;
    const geometry = new THREE.BufferGeometry();
    
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const classifications = new Float32Array(count);
    const intensities = new Float32Array(count);
    
    let minHeight = Infinity, maxHeight = -Infinity;
    let minIntensity = Infinity, maxIntensity = -Infinity;
    
    for (let i = 0; i < count; i++) {
      const idx = i * 8;
      positions[i * 3] = data[idx];
      positions[i * 3 + 1] = data[idx + 1];
      positions[i * 3 + 2] = data[idx + 2];
      colors[i * 3] = data[idx + 3];
      colors[i * 3 + 1] = data[idx + 4];
      colors[i * 3 + 2] = data[idx + 5];
      classifications[i] = data[idx + 6];
      intensities[i] = data[idx + 7];
      
      minHeight = Math.min(minHeight, data[idx + 2]);
      maxHeight = Math.max(maxHeight, data[idx + 2]);
      minIntensity = Math.min(minIntensity, data[idx + 7]);
      maxIntensity = Math.max(maxIntensity, data[idx + 7]);
    }
    
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geometry.setAttribute('classification', new THREE.BufferAttribute(classifications, 1));
    geometry.setAttribute('intensity', new THREE.BufferAttribute(intensities, 1));
    geometry.computeBoundingSphere();
    geometry.computeBoundingBox();
    
    shaderMaterial.uniforms.uMinHeight.value = minHeight;
    shaderMaterial.uniforms.uMaxHeight.value = maxHeight;
    shaderMaterial.uniforms.uMinIntensity.value = minIntensity;
    shaderMaterial.uniforms.uMaxIntensity.value = maxIntensity;
    
    const mesh = new THREE.Points(geometry, shaderMaterial);
    mesh.frustumCulled = false;
    pointCloudGroupRef.current.add(mesh);
    
    tilesRef.current.set('main', {
      geometry,
      mesh,
      bounds: {
        minX: -500, maxX: 500,
        minY: -500, maxY: 500,
        minZ: minHeight, maxZ: maxHeight,
      },
      loaded: true,
    });
  }, [shaderMaterial]);

  useFrame(() => {
    if (shaderMaterial) {
      shaderMaterial.uniforms.uCameraPos.value.copy(camera.position);
      shaderMaterial.uniforms.uShowGround.value = showGround ? 1 : 0;
      shaderMaterial.uniforms.uShowVegetation.value = showVegetation ? 1 : 0;
      shaderMaterial.uniforms.uShowBuildings.value = showBuildings ? 1 : 0;
      shaderMaterial.uniforms.uShowWater.value = showWater ? 1 : 0;
    }
  });

  if (!material && !shaderMaterial) return null;

  return (
    <group ref={pointCloudGroupRef}>
      {loading && <LoadingIndicator />}
    </group>
  );
}

function LoadingIndicator() {
  return null;
}

function getColorModeIndex(mode: string): number {
  switch (mode) {
    case 'rgb': return 0;
    case 'classification': return 1;
    case 'intensity': return 2;
    case 'height': return 3;
    case 'rgb+intensity': return 4;
    default: return 1;
  }
}