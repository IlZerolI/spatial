import { useRef, useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useWorldStore } from '../../stores/worldStore';

interface MiniMapProps {
  size?: number;
  zoom?: number;
}

export function MiniMap({ size = 200, zoom = 8 }: MiniMapProps) {
  const { scene } = useThree();
  const { camera, viewport } = useWorldStore();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const mapSceneRef = useRef<THREE.Scene | null>(null);
  const mapCameraRef = useRef<THREE.OrthographicCamera | null>(null);
  const cameraMarkerRef = useRef<THREE.Mesh | null>(null);
  const terrainTextureRef = useRef<THREE.Texture | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
    renderer.setSize(size, size);
    renderer.setPixelRatio(1);
    rendererRef.current = renderer;

    const mapScene = new THREE.Scene();
    mapSceneRef.current = mapScene;

    const aspect = 1;
    const frustumSize = 500000 / zoom;
    const mapCamera = new THREE.OrthographicCamera(
      frustumSize * aspect / -2,
      frustumSize * aspect / 2,
      frustumSize / 2,
      frustumSize / -2,
      0.1,
      1000000
    );
    mapCamera.position.set(0, 500000, 0);
    mapCamera.lookAt(0, 0, 0);
    mapCameraRef.current = mapCamera;

    // Create a simple terrain representation
    const terrainGeo = new THREE.PlaneGeometry(1000000, 1000000, 200, 200);
    terrainGeo.rotateX(-Math.PI / 2);
    
    const terrainMat = new THREE.ShaderMaterial({
      uniforms: {
        uCameraPos: { value: new THREE.Vector3() },
      },
      vertexShader: `
        varying vec2 vUv;
        varying float vElevation;
        void main() {
          vUv = uv;
          vElevation = position.y;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec2 vUv;
        varying float vElevation;
        uniform vec3 uCameraPos;
        void main() {
          float normalized = clamp((vElevation + 100.0) / 3000.0, 0.0, 1.0);
          
          vec3 color;
          if (normalized < 0.05) {
            color = mix(vec3(0.05, 0.1, 0.2), vec3(0.1, 0.2, 0.3), normalized * 20.0);
          } else if (normalized < 0.2) {
            color = mix(vec3(0.1, 0.25, 0.15), vec3(0.2, 0.4, 0.2), (normalized - 0.05) / 0.15);
          } else if (normalized < 0.5) {
            color = mix(vec3(0.4, 0.35, 0.2), vec3(0.55, 0.5, 0.35), (normalized - 0.2) / 0.3);
          } else if (normalized < 0.8) {
            color = mix(vec3(0.5, 0.45, 0.4), vec3(0.45, 0.45, 0.45), (normalized - 0.5) / 0.3);
          } else {
            color = mix(vec3(0.5, 0.5, 0.5), vec3(0.9, 0.9, 0.9), (normalized - 0.8) / 0.2);
          }
          
          gl_FragColor = vec4(color, 1.0);
        }
      `,
    });

    const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
    terrainMesh.position.y = 0;
    mapScene.add(terrainMesh);

    // Camera marker
    const markerGeo = new THREE.ConeGeometry(2000, 5000, 4);
    const markerMat = new THREE.MeshBasicMaterial({ 
      color: 0x22d3ee,
      transparent: true,
      opacity: 1,
      depthTest: false,
    });
    const marker = new THREE.Mesh(markerGeo, markerMat);
    marker.rotation.x = -Math.PI / 2;
    marker.position.y = 1000;
    mapScene.add(marker);
    cameraMarkerRef.current = marker;

    // Grid lines
    const gridHelper = new THREE.GridHelper(1000000, 20, 0x22d3ee, 0x243042);
    gridHelper.material.opacity = 0.3;
    gridHelper.material.transparent = true;
    gridHelper.material.depthWrite = false;
    mapScene.add(gridHelper);

    // Render loop
    const animate = () => {
      if (rendererRef.current && mapSceneRef.current && mapCameraRef.current) {
        // Update camera position to follow main camera
        const mainCam = camera.position;
        mapCameraRef.current.position.x = mainCam[0];
        mapCameraRef.current.position.z = mainCam[2];
        mapCameraRef.current.lookAt(mainCam[0], 0, mainCam[2]);

        // Update camera marker
        if (cameraMarkerRef.current) {
          cameraMarkerRef.current.position.x = mainCam[0];
          cameraMarkerRef.current.position.z = mainCam[2];
          // Use bearing from viewport for rotation (convert to radians)
          cameraMarkerRef.current.rotation.y = -(viewport.bearing || 0) * Math.PI / 180;
        }

        rendererRef.current.render(mapSceneRef.current, mapCameraRef.current);
      }
      requestAnimationFrame(animate);
    };
    animate();

    return () => {
      renderer.dispose();
      terrainGeo.dispose();
      terrainMat.dispose();
      markerGeo.dispose();
      markerMat.dispose();
    };
  }, [size, zoom, camera]);

  return (
    <canvas
      ref={canvasRef}
      width={size}
      height={size}
      style={{ 
        width: size, 
        height: size, 
        borderRadius: '8px',
        border: '1px solid #243042',
        background: '#0a0e14'
      }}
    />
  );
}