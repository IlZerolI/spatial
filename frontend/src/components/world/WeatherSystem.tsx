import { useRef, useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useWorldStore } from '../../stores/worldStore';

type WeatherType = 'clear' | 'cloudy' | 'rain' | 'snow' | 'fog' | 'storm';

interface WeatherSystemProps {
  type?: WeatherType;
  intensity?: number;
  autoUpdate?: boolean;
}

interface Particle {
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  size: number;
  opacity: number;
  lifetime: number;
  maxLifetime: number;
}

export function WeatherSystem({ type = 'clear', intensity = 1.0, autoUpdate = false }: WeatherSystemProps) {
  const { scene, camera } = useThree();
  const { timeOfDay } = useWorldStore();
  const particlesRef = useRef<Particle[]>([]);
  const geometryRef = useRef<THREE.BufferGeometry | null>(null);
  const materialRef = useRef<THREE.PointsMaterial | null>(null);
  const meshRef = useRef<THREE.Points | null>(null);
  const timeRef = useRef(0);
  const weatherTypeRef = useRef<WeatherType>(type);

  // Update weather type
  useEffect(() => {
    weatherTypeRef.current = type;
    if (meshRef.current) {
      updateParticleSystem();
    }
  }, [type, intensity]);

  const particleCount = useMemo(() => {
    switch (weatherTypeRef.current) {
      case 'rain': return Math.floor(8000 * intensity);
      case 'snow': return Math.floor(4000 * intensity);
      case 'fog': return Math.floor(2000 * intensity);
      case 'storm': return Math.floor(12000 * intensity);
      default: return 0;
    }
  }, [intensity]);

  const updateParticleSystem = () => {
    if (meshRef.current) {
      scene.remove(meshRef.current);
      geometryRef.current?.dispose();
      materialRef.current?.dispose();
    }

    if (particleCount === 0) {
      meshRef.current = null;
      return;
    }

    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(particleCount * 3);
    const velocities = new Float32Array(particleCount * 3);
    const sizes = new Float32Array(particleCount);
    const opacities = new Float32Array(particleCount);
    const lifetimes = new Float32Array(particleCount);
    const maxLifetimes = new Float32Array(particleCount);

    const particles: Particle[] = [];

    const frustumSize = 100000;
    const camPos = camera.position;

    for (let i = 0; i < particleCount; i++) {
      const particle = createParticle(camPos, frustumSize, weatherTypeRef.current, intensity);
      particles.push(particle);

      positions[i * 3] = particle.position.x;
      positions[i * 3 + 1] = particle.position.y;
      positions[i * 3 + 2] = particle.position.z;
      velocities[i * 3] = particle.velocity.x;
      velocities[i * 3 + 1] = particle.velocity.y;
      velocities[i * 3 + 2] = particle.velocity.z;
      sizes[i] = particle.size;
      opacities[i] = particle.opacity;
      lifetimes[i] = particle.lifetime;
      maxLifetimes[i] = particle.maxLifetime;
    }

    particlesRef.current = particles;

    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('velocity', new THREE.BufferAttribute(velocities, 3));
    geometry.setAttribute('size', new THREE.BufferAttribute(sizes, 1));
    geometry.setAttribute('opacity', new THREE.BufferAttribute(opacities, 1));
    geometry.setAttribute('lifetime', new THREE.BufferAttribute(lifetimes, 1));
    geometry.setAttribute('maxLifetime', new THREE.BufferAttribute(maxLifetimes, 1));

    const material = createWeatherMaterial(weatherTypeRef.current);

    const mesh = new THREE.Points(geometry, material);
    mesh.name = `Weather_${weatherTypeRef.current}`;
    mesh.frustumCulled = false;
    scene.add(mesh);

    geometryRef.current = geometry;
    materialRef.current = material;
    meshRef.current = mesh;
  };

  const createParticle = (camPos: THREE.Vector3, frustumSize: number, weatherType: WeatherType, intensity: number): Particle => {
    const spread = frustumSize * 1.5;
    
    let position: THREE.Vector3;
    let velocity: THREE.Vector3;
    let size: number;
    let opacity: number;
    let lifetime: number;
    let maxLifetime: number;

    switch (weatherType) {
      case 'rain':
        position = new THREE.Vector3(
          camPos.x + (Math.random() - 0.5) * spread,
          camPos.y + Math.random() * 5000 + 2000,
          camPos.z + (Math.random() - 0.5) * spread
        );
        velocity = new THREE.Vector3(
          (Math.random() - 0.5) * 5 * intensity,
          -50 - Math.random() * 30 * intensity,
          (Math.random() - 0.5) * 5 * intensity
        );
        size = 0.5 + Math.random() * 0.5;
        opacity = 0.3 + Math.random() * 0.4;
        lifetime = 0;
        maxLifetime = 2 + Math.random() * 1;
        break;

      case 'snow':
        position = new THREE.Vector3(
          camPos.x + (Math.random() - 0.5) * spread,
          camPos.y + Math.random() * 3000 + 1000,
          camPos.z + (Math.random() - 0.5) * spread
        );
        velocity = new THREE.Vector3(
          (Math.random() - 0.5) * 2 * intensity,
          -1 - Math.random() * 3 * intensity,
          (Math.random() - 0.5) * 2 * intensity
        );
        size = 1 + Math.random() * 2;
        opacity = 0.5 + Math.random() * 0.5;
        lifetime = 0;
        maxLifetime = 5 + Math.random() * 5;
        break;

      case 'fog':
        position = new THREE.Vector3(
          camPos.x + (Math.random() - 0.5) * spread * 0.5,
          camPos.y + Math.random() * 500,
          camPos.z + (Math.random() - 0.5) * spread * 0.5
        );
        velocity = new THREE.Vector3(
          (Math.random() - 0.5) * 0.5,
          (Math.random() - 0.5) * 0.2,
          (Math.random() - 0.5) * 0.5
        );
        size = 50 + Math.random() * 100;
        opacity = 0.02 + Math.random() * 0.05;
        lifetime = 0;
        maxLifetime = 20 + Math.random() * 10;
        break;

      case 'storm':
        position = new THREE.Vector3(
          camPos.x + (Math.random() - 0.5) * spread,
          camPos.y + Math.random() * 8000 + 3000,
          camPos.z + (Math.random() - 0.5) * spread
        );
        velocity = new THREE.Vector3(
          (Math.random() - 0.5) * 10 * intensity,
          -80 - Math.random() * 50 * intensity,
          (Math.random() - 0.5) * 10 * intensity
        );
        size = 0.5 + Math.random() * 1;
        opacity = 0.4 + Math.random() * 0.4;
        lifetime = 0;
        maxLifetime = 1.5 + Math.random() * 1;
        break;

      default:
        position = new THREE.Vector3(0, 0, 0);
        velocity = new THREE.Vector3(0, 0, 0);
        size = 1;
        opacity = 0;
        lifetime = 0;
        maxLifetime = 1;
    }

    return { position, velocity, size, opacity, lifetime, maxLifetime };
  };

  const createWeatherMaterial = (weatherType: WeatherType): THREE.PointsMaterial => {
    switch (weatherType) {
      case 'rain':
        return new THREE.PointsMaterial({
          color: 0xaaaaaa,
          size: 1,
          transparent: true,
          opacity: 0.6,
          depthWrite: false,
          depthTest: true,
          sizeAttenuation: true,
          vertexColors: false,
        });

      case 'snow':
        return new THREE.PointsMaterial({
          color: 0xffffff,
          size: 2,
          transparent: true,
          opacity: 0.8,
          depthWrite: false,
          depthTest: true,
          sizeAttenuation: true,
        });

      case 'fog':
        return new THREE.PointsMaterial({
          color: 0xcccccc,
          size: 50,
          transparent: true,
          opacity: 0.05,
          depthWrite: false,
          depthTest: false,
          sizeAttenuation: true,
        });

      case 'storm':
        return new THREE.PointsMaterial({
          color: 0x8888aa,
          size: 1.5,
          transparent: true,
          opacity: 0.7,
          depthWrite: false,
          depthTest: true,
          sizeAttenuation: true,
        });

      default:
        return new THREE.PointsMaterial({ opacity: 0 });
    }
  };

  useEffect(() => {
    updateParticleSystem();

    return () => {
      if (meshRef.current) {
        scene.remove(meshRef.current);
        geometryRef.current?.dispose();
        materialRef.current?.dispose();
      }
    };
  }, [type, intensity, particleCount]);

  useFrame((_, delta) => {
    timeRef.current += delta;

    if (!meshRef.current || !geometryRef.current || particleCount === 0) return;

    const positions = geometryRef.current.getAttribute('position');
    const velocities = geometryRef.current.getAttribute('velocity');
    const sizes = geometryRef.current.getAttribute('size');
    const opacities = geometryRef.current.getAttribute('opacity');
    const lifetimes = geometryRef.current.getAttribute('lifetime');
    const maxLifetimes = geometryRef.current.getAttribute('maxLifetime');

    if (!positions || !velocities || !lifetimes || !maxLifetimes) return;

    const particles = particlesRef.current;
    const camPos = camera.position;
    const spread = 150000;

    for (let i = 0; i < particleCount; i++) {
      // Update lifetime
      lifetimes.array[i] += delta;
      
      // Respawn if lifetime exceeded
      if (lifetimes.array[i] >= maxLifetimes.array[i]) {
        const newParticle = createParticle(camPos, 150000, weatherTypeRef.current, intensity);
        particles[i] = newParticle;
        
        positions.setXYZ(i, newParticle.position.x, newParticle.position.y, newParticle.position.z);
        velocities.setXYZ(i, newParticle.velocity.x, newParticle.velocity.y, newParticle.velocity.z);
        sizes.array[i] = newParticle.size;
        opacities.array[i] = newParticle.opacity;
        lifetimes.array[i] = 0;
        maxLifetimes.array[i] = newParticle.maxLifetime;
        continue;
      }

      // Update position
      const px = positions.array[i * 3];
      const py = positions.array[i * 3 + 1];
      const pz = positions.array[i * 3 + 2];
      const vx = velocities.array[i * 3];
      const vy = velocities.array[i * 3 + 1];
      const vz = velocities.array[i * 3 + 2];

      positions.setXYZ(i, px + vx * delta, py + vy * delta, pz + vz * delta);

      // Add wind variation
      if (weatherTypeRef.current === 'rain' || weatherTypeRef.current === 'storm') {
        velocities.array[i * 3] += (Math.random() - 0.5) * 0.5 * delta;
        velocities.array[i * 3 + 2] += (Math.random() - 0.5) * 0.5 * delta;
      } else if (weatherTypeRef.current === 'snow') {
        velocities.array[i * 3] += Math.sin(timeRef.current * 2 + i) * 0.1 * delta;
        velocities.array[i * 3 + 2] += Math.cos(timeRef.current * 2 + i) * 0.1 * delta;
      } else if (weatherTypeRef.current === 'fog') {
        velocities.array[i * 3] += (Math.random() - 0.5) * 0.1 * delta;
        velocities.array[i * 3 + 1] += (Math.random() - 0.5) * 0.05 * delta;
        velocities.array[i * 3 + 2] += (Math.random() - 0.5) * 0.1 * delta;
      }

      // Fade opacity based on lifetime
      const lifeRatio = lifetimes.array[i] / maxLifetimes.array[i];
      opacities.array[i] = particles[i].opacity * (1 - lifeRatio * 0.3);
    }

    positions.needsUpdate = true;
    velocities.needsUpdate = true;
    opacities.needsUpdate = true;
    lifetimes.needsUpdate = true;
    sizes.needsUpdate = true;
  });

  return null;
}