import { useRef, useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useWorldStore } from '../../stores/worldStore';

export function DayNightCycle({ visualizationMode }: { visualizationMode: string }) {
  const { scene, camera } = useThree();
  const { terrainExaggeration } = useWorldStore();
  const sunRef = useRef<THREE.DirectionalLight | null>(null);
  const moonRef = useRef<THREE.DirectionalLight | null>(null);
  const skySphereRef = useRef<THREE.Mesh | null>(null);
  const starsRef = useRef<THREE.Points | null>(null);
  const timeOfDayRef = useRef(0.3); // 0-1, 0.5 = noon
  const cycleSpeedRef = useRef(0.00001); // Very slow by default
  const isPlayingRef = useRef(false);

  const starGeometry = useMemo(() => {
    const geometry = new THREE.BufferGeometry();
    const count = 8000;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const sizes = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const radius = 2000000;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      
      positions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = radius * Math.sin(phi) * Math.sin(theta);
      positions[i * 3 + 2] = radius * Math.cos(phi);

      const temp = Math.random();
      colors[i * 3] = temp > 0.7 ? 1.0 : (temp > 0.4 ? 1.0 : 0.8);
      colors[i * 3 + 1] = temp > 0.7 ? 0.9 : (temp > 0.4 ? 0.9 : 0.8);
      colors[i * 3 + 2] = temp > 0.7 ? 0.7 : (temp > 0.4 ? 1.0 : 1.0);

      sizes[i] = Math.random() * 2.0 + 0.5;
    }

    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geometry.setAttribute('size', new THREE.BufferAttribute(sizes, 1));
    return geometry;
  }, []);

  const starMaterial = useMemo(() => new THREE.PointsMaterial({
    size: 3,
    vertexColors: true,
    transparent: true,
    opacity: 0,
    sizeAttenuation: false,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  }), []);

  useEffect(() => {
    // Create sun
    const sunLight = new THREE.DirectionalLight(0xffffee, 1.5);
    sunLight.position.set(100000, 200000, -50000);
    sunLight.castShadow = visualizationMode !== 'wireframe' && visualizationMode !== 'data';
    sunLight.shadow.mapSize.width = 4096;
    sunLight.shadow.mapSize.height = 4096;
    sunLight.shadow.camera.near = 1000;
    sunLight.shadow.camera.far = 500000;
    sunLight.shadow.camera.left = -200000;
    sunLight.shadow.camera.right = 200000;
    sunLight.shadow.camera.top = 200000;
    sunLight.shadow.camera.bottom = -200000;
    sunLight.shadow.bias = -0.0001;
    sunLight.shadow.normalBias = 10;
    scene.add(sunLight);
    sunRef.current = sunLight;

    // Create moon
    const moonLight = new THREE.DirectionalLight(0x88aaff, 0.05);
    moonLight.position.set(-100000, -50000, 50000);
    scene.add(moonLight);
    moonRef.current = moonLight;

    // Create stars
    const stars = new THREE.Points(starGeometry, starMaterial);
    stars.name = 'Stars';
    scene.add(stars);
    starsRef.current = stars;

    // Create sky sphere for gradient
    const skyGeo = new THREE.SphereGeometry(3000000, 64, 64);
    const skyMat = new THREE.ShaderMaterial({
      uniforms: {
        uSunDirection: { value: new THREE.Vector3(0.3, 0.8, -0.5).normalize() },
        uSunColor: { value: new THREE.Color(0xffffee) },
        uHorizonColor: { value: new THREE.Color(0xff8844) },
        uZenithColor: { value: new THREE.Color(0x002244) },
        uNightColor: { value: new THREE.Color(0x000011) },
        uTimeOfDay: { value: 0.3 },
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
        uniform vec3 uSunDirection;
        uniform vec3 uSunColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uZenithColor;
        uniform vec3 uNightColor;
        uniform float uTimeOfDay;
        
        void main() {
          vec3 viewDir = normalize(vWorldPos);
          float sunDot = max(0.0, dot(viewDir, uSunDirection));
          float horizon = 1.0 - abs(viewDir.y);
          
          float sunHeight = uSunDirection.y;
          float nightFactor = smoothstep(0.05, 0.15, -sunHeight);
          float dayFactor = 1.0 - nightFactor;
          
          vec3 daySky = mix(uHorizonColor, uZenithColor, pow(max(0.0, viewDir.y), 0.5));
          daySky += uSunColor * pow(sunDot, 256.0) * 0.5;
          daySky += uHorizonColor * pow(horizon, 2.0) * 0.3;
          
          vec3 nightSky = uNightColor;
          nightSky += vec3(0.0001) * (1.0 + sin(vWorldPos.x * 0.00001) * sin(vWorldPos.z * 0.00001));
          
          vec3 color = mix(nightSky, daySky, dayFactor);
          
          // Sun disk
          color += uSunColor * pow(sunDot, 512.0) * 2.0;
          
          gl_FragColor = vec4(color, 1.0);
        }
      `,
      side: THREE.BackSide,
      depthWrite: false,
    });

    const skySphere = new THREE.Mesh(skyGeo, skyMat);
    skySphere.name = 'SkySphere';
    scene.add(skySphere);
    skySphereRef.current = skySphere;

    return () => {
      scene.remove(sunLight);
      scene.remove(moonLight);
      scene.remove(stars);
      scene.remove(skySphere);
      sunLight.dispose();
      moonLight.dispose();
      stars.geometry.dispose();
      stars.material.dispose();
      skySphere.geometry.dispose();
      skySphere.material.dispose();
    };
  }, [scene, visualizationMode, starGeometry, starMaterial]);

  useFrame((_, delta) => {
    if (isPlayingRef.current) {
      timeOfDayRef.current += delta * cycleSpeedRef.current;
      if (timeOfDayRef.current > 1) timeOfDayRef.current -= 1;
    }

    const timeOfDay = timeOfDayRef.current;
    const sunAngle = (timeOfDay - 0.25) * Math.PI * 2;
    const sunHeight = Math.sin(sunAngle);
    const sunAzimuth = Math.cos(sunAngle);
    const distance = 500000;

    // Update sun
    if (sunRef.current) {
      const distance = 500000;
      sunRef.current.position.set(
        sunAzimuth * distance * 0.8,
        sunHeight * distance,
        -distance * 0.6
      );
      
      const intensity = Math.max(0, sunHeight) * 1.5;
      sunRef.current.intensity = intensity;
      sunRef.current.color.setHSL(0.1, 0.3, 0.5 + sunHeight * 0.5);
      
      if (sunRef.current.castShadow) {
        sunRef.current.shadow.camera.position.copy(sunRef.current.position);
        sunRef.current.shadow.camera.lookAt(0, 0, 0);
      }
    }

    // Update moon (opposite of sun)
    if (moonRef.current) {
      moonRef.current.position.set(
        -sunAzimuth * distance * 0.8,
        -sunHeight * distance,
        distance * 0.6
      );
      moonRef.current.intensity = Math.max(0, -sunHeight) * 0.1;
      moonRef.current.color.setHSL(0.55, 0.3, 0.3 + (-sunHeight) * 0.3);
    }

    // Update sky sphere
    if (skySphereRef.current) {
      const material = skySphereRef.current.material as THREE.ShaderMaterial;
      material.uniforms.uSunDirection.value.set(
        sunAzimuth * 0.8, sunHeight, -0.6
      ).normalize();
      material.uniforms.uTimeOfDay.value = timeOfDay;
    }

    // Update stars
    if (starsRef.current) {
      const starOpacity = Math.max(0, -sunHeight) * 0.8;
      (starsRef.current.material as THREE.PointsMaterial).opacity = starOpacity;
    }

    // Update atmosphere if exists
    const atmosphere = scene.getObjectByName('Atmosphere');
    if (atmosphere && atmosphere instanceof THREE.Mesh) {
      const material = atmosphere.material as THREE.ShaderMaterial;
      material.uniforms.uSunDirection.value.set(
        sunAzimuth * 0.8, sunHeight, -0.6
      ).normalize();
    }

    // Update clouds if exist
    const clouds = scene.getObjectByName('VolumetricClouds');
    if (clouds && clouds instanceof THREE.Mesh) {
      const material = clouds.material as THREE.ShaderMaterial;
      material.uniforms.uSunDirection.value.set(
        sunAzimuth * 0.8, sunHeight, -0.6
      ).normalize();
    }
  });

  // Expose controls to store
  useEffect(() => {
    useWorldStore.setState({
      timeOfDay: timeOfDayRef.current,
      setTimeOfDay: (t: number) => { timeOfDayRef.current = t; },
      setCycleSpeed: (s: number) => { cycleSpeedRef.current = s; },
      setCyclePlaying: (p: boolean) => { isPlayingRef.current = p; },
    });
  }, []);

  return null;
}