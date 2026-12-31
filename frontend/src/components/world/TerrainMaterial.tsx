import { useMemo } from 'react';
import * as THREE from 'three';

interface TerrainMaterialOptions {
  colorScheme: 'classic' | 'viridis' | 'plasma' | 'inferno' | 'custom';
  wireframe: boolean;
  showSlope: boolean;
  showAspect: boolean;
  slopeUnits: 'degrees' | 'percent';
  colorStops?: Array<{ elevation: number; color: THREE.Color }>;
}

export function createTerrainMaterial(options: TerrainMaterialOptions): THREE.ShaderMaterial {
  const { colorScheme, wireframe, showSlope, showAspect, slopeUnits, colorStops } = options;

  // Generate color ramp texture
  const colorRampTexture = createColorRampTexture(colorScheme, colorStops);

  return new THREE.ShaderMaterial({
    vertexShader: `
      varying vec3 vWorldPosition;
      varying vec3 vNormal;
      varying vec2 vUv;
      varying float vElevation;
      varying float vSlope;
      varying vec2 vAspect;
      
      uniform float uExaggeration;
      
      void main() {
        vUv = uv;
        vWorldPosition = (modelMatrix * vec4(position, 1.0)).xyz;
        vNormal = normalize(normalMatrix * normal);
        vElevation = position.z * uExaggeration;
        
        // Calculate slope from normal
        float slope = acos(max(0.0, min(1.0, vNormal.y)));
        vSlope = slope;
        
        // Calculate aspect (direction of slope)
        vAspect = normalize(vNormal.xz);
        
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vWorldPosition;
      varying vec3 vNormal;
      varying vec2 vUv;
      varying float vElevation;
      varying float vSlope;
      varying vec2 vAspect;
      
      uniform sampler2D uColorRamp;
      uniform bool uWireframe;
      uniform bool uShowSlope;
      uniform bool uShowAspect;
      uniform float uSlopeScale;
      uniform vec3 uSunDirection;
      
      vec3 getElevationColor(float elevation) {
        float normalized = clamp(elevation / 5000.0, 0.0, 1.0);
        return texture2D(uColorRamp, vec2(normalized, 0.5)).rgb;
      }
      
      vec3 getSlopeColor(float slope) {
        float degrees = slope * 57.29578; // rad to deg
        float normalized = clamp(degrees / 45.0, 0.0, 1.0);
        return texture2D(uColorRamp, vec2(normalized, 0.5)).rgb;
      }
      
      vec3 getAspectColor(vec2 aspect) {
        float angle = atan(aspect.y, aspect.x) + 3.14159;
        float normalized = angle / (2.0 * 3.14159);
        return texture2D(uColorRamp, vec2(normalized, 0.5)).rgb;
      }
      
      float wireframeFactor(vec3 bary) {
        if (!uWireframe) return 1.0;
        float edge = min(min(bary.x, bary.y), bary.z);
        float width = fwidth(edge);
        return smoothstep(0.0, width * 2.0, edge);
      }
      
      void main() {
        // Base elevation color
        vec3 color = getElevationColor(vElevation);
        
        // Lighting
        float NdotL = max(0.0, dot(vNormal, normalize(uSunDirection)));
        vec3 ambient = vec3(0.3);
        vec3 diffuse = vec3(0.7) * NdotL;
        color = color * (ambient + diffuse);
        
        // Slope overlay
        if (uShowSlope) {
          vec3 slopeColor = getSlopeColor(vSlope);
          color = mix(color, slopeColor, 0.7);
        }
        
        // Aspect overlay
        if (uShowAspect) {
          vec3 aspectColor = getAspectColor(vAspect);
          color = mix(color, aspectColor, 0.5);
        }
        
        // Wireframe
        float wire = wireframeFactor(gl_BarycentricCoord);
        if (wire < 0.5) {
          color = vec3(0.1);
        }
        
        gl_FragColor = vec4(color, 1.0);
      }
    `,
    uniforms: {
      uColorRamp: { value: colorRampTexture },
      uWireframe: { value: wireframe },
      uShowSlope: { value: showSlope },
      uShowAspect: { value: showAspect },
      uSlopeScale: { value: slopeUnits === 'percent' ? 100.0 : 57.29578 },
      uSunDirection: { value: new THREE.Vector3(0.3, 0.8, -0.5).normalize() },
    },
    wireframe: wireframe,
  });
}

function createColorRampTexture(
  scheme: 'classic' | 'viridis' | 'plasma' | 'inferno' | 'custom',
  customStops?: Array<{ elevation: number; color: THREE.Color }>
): THREE.DataTexture {
  const width = 256;
  const height = 1;
  const data = new Uint8Array(width * height * 4);

  const stops = customStops || getDefaultStops(scheme);

  for (let i = 0; i < width; i++) {
    const t = i / (width - 1);
    const color = interpolateColor(t, stops);
    data[i * 4] = Math.round(color.r * 255);
    data[i * 4 + 1] = Math.round(color.g * 255);
    data[i * 4 + 2] = Math.round(color.b * 255);
    data[i * 4 + 3] = 255;
  }

  const texture = new THREE.DataTexture(data, width, height, THREE.RGBAFormat);
  texture.needsUpdate = true;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  return texture;
}

function getDefaultStops(scheme: string) {
  switch (scheme) {
    case 'viridis':
      return [
        { elevation: 0, color: new THREE.Color(0x440154) },
        { elevation: 0.25, color: new THREE.Color(0x3b528b) },
        { elevation: 0.5, color: new THREE.Color(0x21918c) },
        { elevation: 0.75, color: new THREE.Color(0x5ec962) },
        { elevation: 1, color: new THREE.Color(0xfde725) },
      ];
    case 'plasma':
      return [
        { elevation: 0, color: new THREE.Color(0x0d0887) },
        { elevation: 0.25, color: new THREE.Color(0x7e03a8) },
        { elevation: 0.5, color: new THREE.Color(0xcc4778) },
        { elevation: 0.75, color: new THREE.Color(0xf89441) },
        { elevation: 1, color: new THREE.Color(0xf0f921) },
      ];
    case 'inferno':
      return [
        { elevation: 0, color: new THREE.Color(0x000004) },
        { elevation: 0.25, color: new THREE.Color(0x51127c) },
        { elevation: 0.5, color: new THREE.Color(0xb63679) },
        { elevation: 0.75, color: new THREE.Color(0xfb8861) },
        { elevation: 1, color: new THREE.Color(0xfcffa4) },
      ];
    case 'classic':
    default:
      return [
        { elevation: -100, color: new THREE.Color(0x0d1b3a) },    // Deep water
        { elevation: 0, color: new THREE.Color(0x1a3a5c) },       // Water
        { elevation: 10, color: new THREE.Color(0x2d8a3e) },      // Lowland
        { elevation: 200, color: new THREE.Color(0x6a8a3e) },     // Hills
        { elevation: 500, color: new THREE.Color(0xa8965e) },     // Mountains
        { elevation: 1500, color: new THREE.Color(0x8b7355) },    // High mountains
        { elevation: 3000, color: new THREE.Color(0x7a7a7a) },    // Alpine
        { elevation: 5000, color: new THREE.Color(0xbbbbbb) },    // Peaks
        { elevation: 8000, color: new THREE.Color(0xffffff) },    // Snow caps
      ];
  }
}

function interpolateColor(t: number, stops: Array<{ elevation: number; color: THREE.Color }>): THREE.Color {
  // Normalize t to elevation range
  const minElev = stops[0].elevation;
  const maxElev = stops[stops.length - 1].elevation;
  const elev = minElev + t * (maxElev - minElev);

  for (let i = 0; i < stops.length - 1; i++) {
    if (elev >= stops[i].elevation && elev <= stops[i + 1].elevation) {
      const localT = (elev - stops[i].elevation) / (stops[i + 1].elevation - stops[i].elevation);
      return stops[i].color.clone().lerp(stops[i + 1].color, localT);
    }
  }
  return stops[stops.length - 1].color.clone();
}