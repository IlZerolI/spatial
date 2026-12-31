import { useRef, useEffect, useState, useCallback } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useWorldStore } from '../../stores/worldStore';
import type { Measurement, MeasurementResults, ElevationProfilePoint, Coordinate } from '../../types';

interface MeasurementToolState {
  type: 'distance' | 'area' | 'elevation' | 'profile' | null;
  points: THREE.Vector3[];
  isActive: boolean;
  tempLine: THREE.Line | null;
  tempPoints: THREE.Mesh[];
}

export function MeasurementTools() {
  const { scene, camera, raycaster, gl } = useThree();
  const { 
    measurements, 
    addMeasurement, 
    removeMeasurement, 
    clearMeasurements,
    hoveredCoordinate,
    viewport 
  } = useWorldStore();

  const toolState = useRef<MeasurementToolState>({
    type: null,
    points: [],
    isActive: false,
    tempLine: null,
    tempPoints: [],
  });

  const [measurementId, setMeasurementId] = useState<string | null>(null);

  // Start a new measurement
  const startMeasurement = useCallback((type: 'distance' | 'area' | 'elevation' | 'profile') => {
    // Clear any existing temp objects
    clearTempObjects();
    
    toolState.current = {
      type,
      points: [],
      isActive: true,
      tempLine: null,
      tempPoints: [],
    };
    
    setMeasurementId(`measure-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`);
  }, []);

  // Clear temporary objects
  const clearTempObjects = useCallback(() => {
    if (toolState.current.tempLine) {
      scene.remove(toolState.current.tempLine);
      toolState.current.tempLine.geometry.dispose();
      (toolState.current.tempLine.material as THREE.Material).dispose();
      toolState.current.tempLine = null;
    }
    toolState.current.tempPoints.forEach(point => {
      scene.remove(point);
      point.geometry.dispose();
      (point.material as THREE.Material).dispose();
    });
    toolState.current.tempPoints = [];
  }, [scene]);

  // Handle click to add points
  const handleClick = useCallback((event: { point: THREE.Vector3 }) => {
    if (!toolState.current.isActive || !toolState.current.type) return;

    const { point } = event;
    if (!point) return;

    toolState.current.points.push(point.clone());
    
    // Create visual point marker
    const pointGeometry = new THREE.SphereGeometry(50, 8, 8);
    const pointMaterial = new THREE.MeshBasicMaterial({ 
      color: 0x22d3ee, 
      transparent: true, 
      opacity: 0.8 
    });
    const pointMesh = new THREE.Mesh(pointGeometry, pointMaterial);
    pointMesh.position.copy(point);
    scene.add(pointMesh);
    toolState.current.tempPoints.push(pointMesh);

    // Update or create line
    if (toolState.current.points.length > 1) {
      if (toolState.current.tempLine) {
        scene.remove(toolState.current.tempLine);
        toolState.current.tempLine.geometry.dispose();
      }
      
      const lineGeometry = new THREE.BufferGeometry().setFromPoints(toolState.current.points);
      const lineMaterial = new THREE.LineBasicMaterial({ 
        color: 0x22d3ee, 
        linewidth: 3,
        transparent: true,
        opacity: 0.8,
      });
      toolState.current.tempLine = new THREE.Line(lineGeometry, lineMaterial);
      scene.add(toolState.current.tempLine);
    }

    // For distance: finish after 2 points
    if (toolState.current.type === 'distance' && toolState.current.points.length >= 2) {
      finishMeasurement();
    }
    // For area: finish after 3+ points on double-click or key press
    // For profile: finish after 2 points
    if (toolState.current.type === 'profile' && toolState.current.points.length >= 2) {
      finishMeasurement();
    }
  }, [scene]);

  // Finish the current measurement
  const finishMeasurement = useCallback(() => {
    if (!toolState.current.type || toolState.current.points.length < 2) {
      cancelMeasurement();
      return;
    }

    const { type, points } = toolState.current;
    
    // Calculate results based on type
    let results: MeasurementResults = {
      units: 'metric',
      precision: 1,
    };

    if (type === 'distance') {
      const distance = points[0].distanceTo(points[1]);
      results.distance = distance;
    } else if (type === 'area') {
      // Calculate area using shoelace formula (project to 2D)
      const area = calculateArea(points);
      results.area = area;
    } else if (type === 'elevation' || type === 'profile') {
      // Generate elevation profile along the line
      const profile = generateElevationProfile(points[0], points[1]);
      results.profile = profile;
      
      if (profile.length > 0) {
        const elevations = profile.map(p => p.elevation).filter((e): e is number => e !== null);
        if (elevations.length > 0) {
          results.elevation = {
            min: Math.min(...elevations),
            max: Math.max(...elevations),
            mean: elevations.reduce((a, b) => a + b, 0) / elevations.length,
            gain: calculateElevationGain(elevations),
            loss: calculateElevationLoss(elevations),
          };
        }
      }
    }

    // Convert points to GeoJSON
    const coordinates = points.map(p => [p.x, p.y, p.z] as [number, number, number]);
    let geometry: any;
    
    if (type === 'distance' || type === 'profile') {
      geometry = { type: 'LineString', coordinates };
    } else if (type === 'area') {
      // Close the polygon
      const closedCoords = [...coordinates, coordinates[0]];
      geometry = { type: 'Polygon', coordinates: [closedCoords] };
    }

    // Create measurement object
    const measurement: Measurement = {
      id: measurementId || `measure-${Date.now()}`,
      type,
      geometry,
      results,
      style: {
        color: '#22d3ee',
        lineWidth: 3,
        showLabels: true,
        labelColor: '#ffffff',
      },
      createdAt: new Date().toISOString(),
    };

    addMeasurement(measurement);
    clearTempObjects();
    
    toolState.current = {
      type: null,
      points: [],
      isActive: false,
      tempLine: null,
      tempPoints: [],
    };
    setMeasurementId(null);
  }, [measurementId, addMeasurement, clearTempObjects]);

  // Cancel current measurement
  const cancelMeasurement = useCallback(() => {
    clearTempObjects();
    toolState.current = {
      type: null,
      points: [],
      isActive: false,
      tempLine: null,
      tempPoints: [],
    };
    setMeasurementId(null);
  }, [clearTempObjects]);

  // Handle keyboard (Escape to cancel, Enter to finish area)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!toolState.current.isActive) return;
      
      if (e.key === 'Escape') {
        cancelMeasurement();
      } else if (e.key === 'Enter' && toolState.current.type === 'area' && toolState.current.points.length >= 3) {
        finishMeasurement();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [cancelMeasurement, finishMeasurement]);

  // Handle click events
  useEffect(() => {
    if (!toolState.current.isActive) return;

    const handlePointerDown = (event: PointerEvent) => {
      if (event.button !== 0) return; // Only left click
      
      // Check if clicking on UI elements
      const target = event.target as HTMLElement;
      if (target.closest('[data-radix-popper-content-wrapper], .spatial-panel, header, [role="dialog"]')) {
        return;
      }

      // Raycast to find intersection with terrain
      const mouse = new THREE.Vector2();
      mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
      mouse.y = -(event.clientY / window.innerHeight) * 2 + 1;

      raycaster.setFromCamera(mouse, camera);
      
      // Find intersection with terrain (y=0 plane for simplicity)
      const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
      const intersection = new THREE.Vector3();
      raycaster.ray.intersectPlane(plane, intersection);
      
      if (intersection) {
        handleClick({ point: intersection } as any);
      }
    };

    window.addEventListener('pointerdown', handlePointerDown);
    return () => window.removeEventListener('pointerdown', handlePointerDown);
  }, [camera, raycaster, handleClick, clearTempObjects]);

  // Expose functions to world store - listen for custom events
  useEffect(() => {
    const handleStartMeasurement = (e: CustomEvent) => {
      const { type } = e.detail;
      startMeasurement(type as 'distance' | 'area' | 'elevation' | 'profile');
    };

    const handleCancelMeasurement = () => {
      cancelMeasurement();
    };

    window.addEventListener('spatial:startMeasurement', handleStartMeasurement as EventListener);
    window.addEventListener('spatial:cancelMeasurement', handleCancelMeasurement);

    return () => {
      window.removeEventListener('spatial:startMeasurement', handleStartMeasurement as EventListener);
      window.removeEventListener('spatial:cancelMeasurement', handleCancelMeasurement);
    };
  }, [startMeasurement, cancelMeasurement]);

  // Render persistent measurements
  useFrame(() => {
    // Measurements are rendered via the MeasurementsLayer component
  });

  return null; // This component doesn't render anything directly
}

// Helper functions
function calculateArea(points: THREE.Vector3[]): number {
  // Project to 2D (XZ plane) and use shoelace formula
  const coords = points.map(p => ({ x: p.x, z: p.z }));
  let area = 0;
  for (let i = 0; i < coords.length; i++) {
    const j = (i + 1) % coords.length;
    area += coords[i].x * coords[j].z;
    area -= coords[j].x * coords[i].z;
  }
  return Math.abs(area / 2) / 1000000; // Convert to km²
}

function generateElevationProfile(start: THREE.Vector3, end: THREE.Vector3): ElevationProfilePoint[] {
  const profile: ElevationProfilePoint[] = [];
  const steps = 100;
  const distance = start.distanceTo(end);
  
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const point = new THREE.Vector3().lerpVectors(start, end, t);
    const distAlong = distance * t;
    
    // In a real implementation, this would query the terrain elevation
    // For now, we'll use a placeholder
    const elevation = getElevationAt(point.x, point.z);
    
    profile.push({
      distance: distAlong,
      elevation,
      coordinate: { longitude: point.x, latitude: point.z, altitude: elevation },
    });
  }
  
  return profile;
}

function getElevationAt(x: number, z: number): number {
  // Placeholder - in real implementation, query terrain data
  // This would use the terrain cache or a height query
  return Math.sin(x / 1000) * 100 + Math.cos(z / 1000) * 50;
}

function calculateElevationGain(elevations: number[]): number {
  let gain = 0;
  for (let i = 1; i < elevations.length; i++) {
    const diff = elevations[i] - elevations[i - 1];
    if (diff > 0) gain += diff;
  }
  return gain;
}

function calculateElevationLoss(elevations: number[]): number {
  let loss = 0;
  for (let i = 1; i < elevations.length; i++) {
    const diff = elevations[i] - elevations[i - 1];
    if (diff < 0) loss += Math.abs(diff);
  }
  return loss;
}

// Export the start function for UI buttons
export const MeasurementActions = {
  startDistance: () => {
    // This will be called from UI
    window.dispatchEvent(new CustomEvent('spatial:startMeasurement', { detail: { type: 'distance' } }));
  },
  startArea: () => {
    window.dispatchEvent(new CustomEvent('spatial:startMeasurement', { detail: { type: 'area' } }));
  },
  startProfile: () => {
    window.dispatchEvent(new CustomEvent('spatial:startMeasurement', { detail: { type: 'profile' } }));
  },
  cancel: () => {
    window.dispatchEvent(new CustomEvent('spatial:cancelMeasurement'));
  },
};