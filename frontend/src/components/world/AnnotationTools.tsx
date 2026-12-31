import { useRef, useEffect, useState, useCallback } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useWorldStore } from '../../stores/worldStore';
import type { Annotation, AnnotationProperties, AnnotationStyle } from '../../types';

interface AnnotationToolState {
  type: 'point' | 'line' | 'polygon' | 'text' | null;
  points: THREE.Vector3[];
  isActive: boolean;
  tempLine: THREE.Line | null;
  tempPoints: THREE.Mesh[];
  tempLabel: THREE.Sprite | null;
}

export function AnnotationTools() {
  const { scene, camera, raycaster } = useThree();
  const { 
    annotations, 
    addAnnotation, 
    removeAnnotation, 
    clearAnnotations,
    hoveredCoordinate 
  } = useWorldStore();

  const toolState = useRef<AnnotationToolState>({
    type: null,
    points: [],
    isActive: false,
    tempLine: null,
    tempPoints: [],
    tempLabel: null,
  });

  const [annotationId, setAnnotationId] = useState<string | null>(null);

  // Start a new annotation
  const startAnnotation = useCallback((type: 'point' | 'line' | 'polygon' | 'text') => {
    clearTempObjects();
    
    toolState.current = {
      type,
      points: [],
      isActive: true,
      tempLine: null,
      tempPoints: [],
      tempLabel: null,
    };
    
    setAnnotationId(`annotation-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`);
  }, []);

  // Clear temporary objects
  const clearTempObjects = useCallback(() => {
    if (toolState.current.tempLine) {
      scene.remove(toolState.current.tempLine);
      toolState.current.tempLine.geometry.dispose();
      (toolState.current.tempLine.material as THREE.Material).dispose();
      toolState.current.tempLine = null;
    }
    if (toolState.current.tempLabel) {
      scene.remove(toolState.current.tempLabel);
      toolState.current.tempLabel.material.dispose();
      (toolState.current.tempLabel.material as THREE.SpriteMaterial).map?.dispose();
      toolState.current.tempLabel = null;
    }
    toolState.current.tempPoints.forEach(point => {
      scene.remove(point);
      point.geometry.dispose();
      (point.material as THREE.Material).dispose();
    });
    toolState.current.tempPoints = [];
  }, [scene]);

  // Handle click to add points
  const handleClick = useCallback((point: THREE.Vector3) => {
    if (!toolState.current.isActive || !toolState.current.type) return;

    toolState.current.points.push(point.clone());
    
    // Create visual point marker
    const pointGeometry = new THREE.SphereGeometry(30, 8, 8);
    const pointMaterial = new THREE.MeshBasicMaterial({ 
      color: 0xf59e0b, 
      transparent: true, 
      opacity: 0.9 
    });
    const pointMesh = new THREE.Mesh(pointGeometry, pointMaterial);
    pointMesh.position.copy(point);
    scene.add(pointMesh);
    toolState.current.tempPoints.push(pointMesh);

    // Update or create line for line/polygon
    if ((toolState.current.type === 'line' || toolState.current.type === 'polygon') && toolState.current.points.length > 1) {
      if (toolState.current.tempLine) {
        scene.remove(toolState.current.tempLine);
        toolState.current.tempLine.geometry.dispose();
      }
      
      const lineGeometry = new THREE.BufferGeometry().setFromPoints(toolState.current.points);
      const lineMaterial = new THREE.LineBasicMaterial({ 
        color: 0xf59e0b, 
        linewidth: 2,
        transparent: true,
        opacity: 0.8,
      });
      toolState.current.tempLine = new THREE.Line(lineGeometry, lineMaterial);
      scene.add(toolState.current.tempLine);
    }

    // For point and text: finish after 1 point
    if ((toolState.current.type === 'point' || toolState.current.type === 'text') && toolState.current.points.length >= 1) {
      finishAnnotation();
    }
    // For line: finish after 2 points
    if (toolState.current.type === 'line' && toolState.current.points.length >= 2) {
      finishAnnotation();
    }
    // For polygon: finish after 3+ points on Enter
  }, [scene]);

  // Create label sprite for text annotations
  const createLabelSprite = (text: string, position: THREE.Vector3): THREE.Sprite => {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d')!;
    canvas.width = 256;
    canvas.height = 64;
    context.font = 'bold 24px Arial';
    context.fillStyle = 'rgba(0, 0, 0, 0.7)';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = '#f59e0b';
    context.fillText(text, 16, 40);
    
    const texture = new THREE.CanvasTexture(canvas);
    texture.needsUpdate = true;
    
    const material = new THREE.SpriteMaterial({ 
      map: texture, 
      transparent: true,
      depthTest: false,
    });
    const sprite = new THREE.Sprite(material);
    sprite.position.copy(position);
    sprite.position.y += 100;
    sprite.scale.set(200, 50, 1);
    
    return sprite;
  };

  // Finish the current annotation
  const finishAnnotation = useCallback(() => {
    if (!toolState.current.type || toolState.current.points.length === 0) {
      cancelAnnotation();
      return;
    }

    const { type, points } = toolState.current;
    
    // Convert points to GeoJSON coordinates
    const coordinates = points.map(p => [p.x, p.y, p.z] as [number, number, number]);
    let geometry: any;
    
    if (type === 'point' || type === 'text') {
      geometry = { type: 'Point', coordinates: coordinates[0] };
    } else if (type === 'line') {
      geometry = { type: 'LineString', coordinates };
    } else if (type === 'polygon') {
      // Close the polygon
      const closedCoords = [...coordinates, coordinates[0]];
      geometry = { type: 'Polygon', coordinates: [closedCoords] };
    }

    const properties: AnnotationProperties = {
      name: type === 'text' ? 'Text Annotation' : `${type.charAt(0).toUpperCase() + type.slice(1)} Annotation`,
      description: '',
      category: type,
      tags: [],
    };

    const style: AnnotationStyle = {
      color: '#f59e0b',
      opacity: 0.9,
      lineWidth: 2,
      pointRadius: 8,
      fontSize: 14,
      fontColor: '#ffffff',
    };

    const annotation: Annotation = {
      id: annotationId || `annotation-${Date.now()}`,
      type,
      geometry,
      properties,
      style,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    addAnnotation(annotation);
    clearTempObjects();
    
    toolState.current = {
      type: null,
      points: [],
      isActive: false,
      tempLine: null,
      tempPoints: [],
      tempLabel: null,
    };
    setAnnotationId(null);
  }, [annotationId, addAnnotation, clearTempObjects]);

  // Cancel current annotation
  const cancelAnnotation = useCallback(() => {
    clearTempObjects();
    toolState.current = {
      type: null,
      points: [],
      isActive: false,
      tempLine: null,
      tempPoints: [],
      tempLabel: null,
    };
    setAnnotationId(null);
  }, [clearTempObjects]);

  // Handle keyboard (Escape to cancel, Enter to finish polygon)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!toolState.current.isActive) return;
      
      if (e.key === 'Escape') {
        cancelAnnotation();
      } else if (e.key === 'Enter' && toolState.current.type === 'polygon' && toolState.current.points.length >= 3) {
        finishAnnotation();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [cancelAnnotation, finishAnnotation]);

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
        handleClick(intersection);
      }
    };

    window.addEventListener('pointerdown', handlePointerDown);
    return () => window.removeEventListener('pointerdown', handlePointerDown);
  }, [camera, raycaster, handleClick, clearTempObjects]);

  // Listen for custom events from UI
  useEffect(() => {
    const handleStartAnnotation = (e: CustomEvent) => {
      const { type } = e.detail;
      startAnnotation(type as 'point' | 'line' | 'polygon' | 'text');
    };

    const handleCancelAnnotation = () => {
      cancelAnnotation();
    };

    window.addEventListener('spatial:startAnnotation', handleStartAnnotation as EventListener);
    window.addEventListener('spatial:cancelAnnotation', handleCancelAnnotation);

    return () => {
      window.removeEventListener('spatial:startAnnotation', handleStartAnnotation as EventListener);
      window.removeEventListener('spatial:cancelAnnotation', handleCancelAnnotation);
    };
  }, [startAnnotation, cancelAnnotation]);

  return null; // This component doesn't render anything directly
}

// Export actions for UI buttons
export const AnnotationActions = {
  startPoint: () => {
    window.dispatchEvent(new CustomEvent('spatial:startAnnotation', { detail: { type: 'point' } }));
  },
  startLine: () => {
    window.dispatchEvent(new CustomEvent('spatial:startAnnotation', { detail: { type: 'line' } }));
  },
  startPolygon: () => {
    window.dispatchEvent(new CustomEvent('spatial:startAnnotation', { detail: { type: 'polygon' } }));
  },
  startText: () => {
    window.dispatchEvent(new CustomEvent('spatial:startAnnotation', { detail: { type: 'text' } }));
  },
  cancel: () => {
    window.dispatchEvent(new CustomEvent('spatial:cancelAnnotation'));
  },
};