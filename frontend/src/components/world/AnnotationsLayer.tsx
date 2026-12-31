import { useRef, useEffect } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useWorldStore } from '../../stores/worldStore';
import type { Annotation, GeoJSON } from '../../types';

export function AnnotationsLayer() {
  const { annotations, layers } = useWorldStore();
  const { scene } = useThree();
  const annotationsGroupRef = useRef<THREE.Group>(new THREE.Group());
  const annotationMeshesRef = useRef<Map<string, THREE.Object3D>>(new Map());

  const annotationsLayer = layers.find((l) => l.type === 'annotations' && l.style.visible);

  useEffect(() => {
    annotationsGroupRef.current.name = 'AnnotationsGroup';
    scene.add(annotationsGroupRef.current);

    return () => {
      scene.remove(annotationsGroupRef.current);
      annotationMeshesRef.current.forEach((mesh) => {
        mesh.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.geometry.dispose();
            if (Array.isArray(obj.material)) {
              obj.material.forEach((m) => m.dispose());
            } else {
              obj.material.dispose();
            }
          }
        });
      });
      annotationMeshesRef.current.clear();
    };
  }, [scene]);

  useFrame(() => {
    if (!annotationsLayer) return;

    const currentIds = new Set(annotations.map((a) => a.id));

    annotationMeshesRef.current.forEach((mesh, id) => {
      if (!currentIds.has(id)) {
        annotationsGroupRef.current.remove(mesh);
        mesh.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.geometry.dispose();
            if (Array.isArray(obj.material)) {
              obj.material.forEach((m) => m.dispose());
            } else {
              obj.material.dispose();
            }
          }
        });
        annotationMeshesRef.current.delete(id);
      }
    });

    annotations.forEach((annotation) => {
      let mesh = annotationMeshesRef.current.get(annotation.id);
      if (!mesh) {
        mesh = createAnnotationMesh(annotation);
        annotationsGroupRef.current.add(mesh);
        annotationMeshesRef.current.set(annotation.id, mesh);
      }
      updateAnnotationMesh(mesh, annotation);
    });
  });

  return <group ref={annotationsGroupRef} />;
}

function isPoint(geometry: GeoJSON.Geometry): geometry is GeoJSON.Point {
  return geometry.type === 'Point';
}

function isLineString(geometry: GeoJSON.Geometry): geometry is GeoJSON.LineString {
  return geometry.type === 'LineString';
}

function isPolygon(geometry: GeoJSON.Geometry): geometry is GeoJSON.Polygon {
  return geometry.type === 'Polygon';
}

function createAnnotationMesh(annotation: Annotation): THREE.Object3D {
  const group = new THREE.Group();
  group.name = `Annotation_${annotation.id}`;

  const color = new THREE.Color(annotation.style.color || '#22d3ee');
  const material = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: annotation.style.opacity || 1,
    depthTest: false,
    depthWrite: false,
  });

  const annotationGeometry = annotation.geometry;

  if (isPoint(annotationGeometry)) {
    const pointGeom = annotationGeometry;
    const sphereGeometry = new THREE.SphereGeometry(annotation.style.pointRadius || 10, 16, 16);
    const mesh = new THREE.Mesh(sphereGeometry, material);
    mesh.position.set(
      pointGeom.coordinates[0],
      100,
      pointGeom.coordinates[1]
    );
    group.add(mesh);
  } else if (isLineString(annotationGeometry)) {
    const lineGeom = annotationGeometry;
    const coords = lineGeom.coordinates;
    const points = coords.map(([x, y]) => new THREE.Vector3(x, 100, y));
    const lineGeometry = new THREE.BufferGeometry().setFromPoints(points);
    const line = new THREE.Line(lineGeometry, new THREE.LineBasicMaterial({
      color,
      linewidth: annotation.style.lineWidth || 3,
      transparent: true,
      opacity: annotation.style.opacity || 1,
      depthTest: false,
    }));
    group.add(line);
  } else if (isPolygon(annotationGeometry)) {
    const polyGeom = annotationGeometry;
    const coords = polyGeom.coordinates[0];
    const points = coords.map(([x, y]) => new THREE.Vector3(x, 100, y));
    const shape = new THREE.Shape(points.map(p => new THREE.Vector2(p.x, p.z)));
    const shapeGeometry = new THREE.ShapeGeometry(shape);
    const mesh = new THREE.Mesh(shapeGeometry, new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: (annotation.style.fillOpacity || 0.3),
      side: THREE.DoubleSide,
      depthTest: false,
      depthWrite: false,
    }));
    mesh.rotation.x = -Math.PI / 2;
    group.add(mesh);

    const lineGeometry = new THREE.BufferGeometry().setFromPoints(points);
    const line = new THREE.LineLoop(lineGeometry, new THREE.LineBasicMaterial({
      color,
      linewidth: annotation.style.lineWidth || 2,
      transparent: true,
      opacity: annotation.style.opacity || 1,
      depthTest: false,
    }));
    group.add(line);
  }

  return group;
}

function updateAnnotationMesh(mesh: THREE.Object3D, annotation: Annotation) {
  const color = new THREE.Color(annotation.style.color || '#22d3ee');

  mesh.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.material.color.copy(color);
      obj.material.opacity = annotation.style.opacity || 1;
      if (obj.material instanceof THREE.MeshBasicMaterial) {
        obj.material.opacity = annotation.style.fillOpacity || obj.material.opacity;
      }
    } else if (obj instanceof THREE.Line) {
      obj.material.color.copy(color);
      obj.material.opacity = annotation.style.opacity || 1;
    }
  });
}