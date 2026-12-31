import { useRef, useEffect } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useWorldStore } from '../../stores/worldStore';
import type { Measurement, GeoJSON } from '../../types';

export function MeasurementsLayer() {
  const { measurements, layers } = useWorldStore();
  const { scene } = useThree();
  const measurementsGroupRef = useRef<THREE.Group>(new THREE.Group());
  const measurementMeshesRef = useRef<Map<string, THREE.Object3D>>(new Map());

  const measurementsLayer = layers.find((l) => l.type === 'measurements' && l.style.visible);

  useEffect(() => {
    measurementsGroupRef.current.name = 'MeasurementsGroup';
    scene.add(measurementsGroupRef.current);

    return () => {
      scene.remove(measurementsGroupRef.current);
      measurementMeshesRef.current.forEach((mesh) => {
        mesh.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.geometry.dispose();
            if (Array.isArray(obj.material)) {
              obj.material.forEach((m) => m.dispose());
            } else {
              obj.material.dispose();
            }
          } else if (obj instanceof THREE.Line) {
            obj.geometry.dispose();
            obj.material.dispose();
          }
        });
      });
      measurementMeshesRef.current.clear();
    };
  }, [scene]);

  useFrame(() => {
    if (!measurementsLayer) return;

    const currentIds = new Set(measurements.map((m) => m.id));

    measurementMeshesRef.current.forEach((mesh, id) => {
      if (!currentIds.has(id)) {
        measurementsGroupRef.current.remove(mesh);
        mesh.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.geometry.dispose();
            if (Array.isArray(obj.material)) {
              obj.material.forEach((m) => m.dispose());
            } else {
              obj.material.dispose();
            }
          } else if (obj instanceof THREE.Line) {
            obj.geometry.dispose();
            obj.material.dispose();
          }
        });
        measurementMeshesRef.current.delete(id);
      }
    });

    measurements.forEach((measurement) => {
      let mesh = measurementMeshesRef.current.get(measurement.id);
      if (!mesh) {
        mesh = createMeasurementMesh(measurement);
        measurementsGroupRef.current.add(mesh);
        measurementMeshesRef.current.set(measurement.id, mesh);
      }
      updateMeasurementMesh(mesh, measurement);
    });
  });

  return <group ref={measurementsGroupRef} />;
}

function isLineString(geometry: GeoJSON.Geometry): geometry is GeoJSON.LineString {
  return geometry.type === 'LineString';
}

function isPolygon(geometry: GeoJSON.Geometry): geometry is GeoJSON.Polygon {
  return geometry.type === 'Polygon';
}

function isPoint(geometry: GeoJSON.Geometry): geometry is GeoJSON.Point {
  return geometry.type === 'Point';
}

function createMeasurementMesh(measurement: Measurement): THREE.Object3D {
  const group = new THREE.Group();
  group.name = `Measurement_${measurement.id}`;

  const color = new THREE.Color(measurement.style.color || '#f472b6');
  let material: THREE.Material;
  
  if (measurement.style.dashArray) {
    material = new THREE.LineDashedMaterial({
      color,
      linewidth: measurement.style.lineWidth || 3,
      transparent: true,
      opacity: 1,
      depthTest: false,
      dashSize: measurement.style.dashArray[0],
      gapSize: measurement.style.dashArray[1],
    });
  } else {
    material = new THREE.LineBasicMaterial({
      color,
      linewidth: measurement.style.lineWidth || 3,
      transparent: true,
      opacity: 1,
      depthTest: false,
    });
  }

  const measurementGeometry = measurement.geometry;

  if (isLineString(measurementGeometry)) {
    // Distance or profile measurement
    const coords = measurementGeometry.coordinates;
    const points = coords.map(([x, y]) => new THREE.Vector3(x, 100, y));
    const geometry = new THREE.BufferGeometry().setFromPoints(points);
    const line = new THREE.Line(geometry, material);
    group.add(line);

    coords.forEach(([x, y]) => {
      const sphereGeometry = new THREE.SphereGeometry(5, 8, 8);
      const sphere = new THREE.Mesh(sphereGeometry, new THREE.MeshBasicMaterial({
        color,
        depthTest: false,
      }));
      sphere.position.set(x, 100, y);
      group.add(sphere);
    });
  } else if (isPolygon(measurementGeometry)) {
    // Area measurement
    const coords = measurementGeometry.coordinates[0];
    const points = coords.map(([x, y]) => new THREE.Vector3(x, 100, y));
    const geometry = new THREE.BufferGeometry().setFromPoints(points);
    const line = new THREE.LineLoop(geometry, material);
    group.add(line);

    const shape = new THREE.Shape(points.map(p => new THREE.Vector2(p.x, p.z)));
    const fillGeometry = new THREE.ShapeGeometry(shape);
    const fillMaterial = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.15,
      side: THREE.DoubleSide,
      depthTest: false,
    });
    const fill = new THREE.Mesh(fillGeometry, fillMaterial);
    fill.rotation.x = -Math.PI / 2;
    group.add(fill);
  } else if (isPoint(measurementGeometry)) {
    // Elevation point measurement
    const pointGeom = measurementGeometry;
    const [x, y] = pointGeom.coordinates;
    const sphereGeometry = new THREE.SphereGeometry(8, 12, 12);
    const sphere = new THREE.Mesh(sphereGeometry, new THREE.MeshBasicMaterial({
      color,
      depthTest: false,
    }));
    sphere.position.set(x, 100, y);
    group.add(sphere);
  }

  return group;
}

function updateMeasurementMesh(mesh: THREE.Object3D, measurement: Measurement) {
  const color = new THREE.Color(measurement.style.color || '#f472b6');

  mesh.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.material.color.copy(color);
    } else if (obj instanceof THREE.Line) {
      obj.material.color.copy(color);
    }
  });
}