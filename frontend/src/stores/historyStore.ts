import { create } from 'zustand';
import { subscribeWithSelector } from 'zustand/middleware';
import type { Layer, Annotation, Measurement, CameraState, ViewportState } from '../types';

interface HistoryState {
  past: HistoryEntry[];
  future: HistoryEntry[];
  maxHistorySize: number;
}

interface HistoryEntry {
  type: 'layer' | 'annotation' | 'measurement' | 'camera' | 'viewport' | 'layerStyle' | 'layerOrder' | 'project';
  action: 'add' | 'update' | 'delete' | 'reorder';
  timestamp: number;
  data: unknown;
  inverseData: unknown;
  description: string;
}

interface HistoryStore extends HistoryState {
  pushToHistory: (entry: Omit<HistoryEntry, 'timestamp'>) => void;
  pushLayerAdd: (layer: Layer) => void;
  pushLayerUpdate: (layerId: string, oldLayer: Layer, newLayer: Layer) => void;
  pushLayerDelete: (layer: Layer) => void;
  pushLayerReorder: (oldOrder: string[], newOrder: string[]) => void;
  pushLayerStyleUpdate: (layerId: string, oldStyle: unknown, newStyle: unknown) => void;
  pushAnnotationAdd: (annotation: Annotation) => void;
  pushAnnotationUpdate: (annotationId: string, oldAnnotation: Annotation, newAnnotation: Annotation) => void;
  pushAnnotationDelete: (annotation: Annotation) => void;
  pushMeasurementAdd: (measurement: Measurement) => void;
  pushMeasurementUpdate: (measurementId: string, oldMeasurement: Measurement, newMeasurement: Measurement) => void;
  pushMeasurementDelete: (measurement: Measurement) => void;
  pushCameraUpdate: (oldCamera: CameraState, newCamera: CameraState) => void;
  pushViewportUpdate: (oldViewport: ViewportState, newViewport: ViewportState) => void;
  pushProjectUpdate: (oldProject: unknown, newProject: unknown) => void;
  undo: () => HistoryEntry | null;
  redo: () => HistoryEntry | null;
  canUndo: () => boolean;
  canRedo: () => boolean;
  clearHistory: () => void;
  setMaxHistorySize: (size: number) => void;
}

const MAX_HISTORY_SIZE = 100;

export const useHistoryStore = create<HistoryStore>()(
  subscribeWithSelector((set, get) => ({
    past: [],
    future: [],
    maxHistorySize: 100,

    pushToHistory: (entry: Omit<HistoryEntry, 'timestamp'>) => {
      const newEntry: HistoryEntry = {
        ...entry,
        timestamp: Date.now(),
      };

      set((state: HistoryState) => {
        const newPast = [...state.past, newEntry];
        if (newPast.length > state.maxHistorySize) {
          newPast.shift();
        }
        return {
          past: newPast,
          future: [],
        };
      });
    },

    pushLayerAdd: (layer: Layer) => {
      get().pushToHistory({
        type: 'layer',
        action: 'add',
        data: layer,
        inverseData: { layerId: layer.id },
        description: `Add layer "${layer.name}"`,
      });
    },

    pushLayerUpdate: (layerId: string, oldLayer: Layer, newLayer: Layer) => {
      get().pushToHistory({
        type: 'layer',
        action: 'update',
        data: { layerId, newLayer },
        inverseData: { layerId, oldLayer },
        description: `Update layer "${newLayer.name}"`,
      });
    },

    pushLayerDelete: (layer: Layer) => {
      get().pushToHistory({
        type: 'layer',
        action: 'delete',
        data: { layerId: layer.id },
        inverseData: { layer },
        description: `Delete layer "${layer.name}"`,
      });
    },

    pushLayerReorder: (oldOrder: string[], newOrder: string[]) => {
      get().pushToHistory({
        type: 'layer',
        action: 'reorder',
        data: { newOrder },
        inverseData: { oldOrder },
        description: 'Reorder layers',
      });
    },

    pushLayerStyleUpdate: (layerId: string, oldStyle: unknown, newStyle: unknown) => {
      get().pushToHistory({
        type: 'layerStyle',
        action: 'update',
        data: { layerId, newStyle },
        inverseData: { layerId, oldStyle },
        description: 'Update layer style',
      });
    },

    pushAnnotationAdd: (annotation: Annotation) => {
      get().pushToHistory({
        type: 'annotation',
        action: 'add',
        data: annotation,
        inverseData: { annotationId: annotation.id },
        description: `Add annotation "${annotation.properties.name}"`,
      });
    },

    pushAnnotationUpdate: (annotationId: string, oldAnnotation: Annotation, newAnnotation: Annotation) => {
      get().pushToHistory({
        type: 'annotation',
        action: 'update',
        data: { annotationId, newAnnotation },
        inverseData: { annotationId, oldAnnotation },
        description: `Update annotation "${newAnnotation.properties.name}"`,
      });
    },

    pushAnnotationDelete: (annotation: Annotation) => {
      get().pushToHistory({
        type: 'annotation',
        action: 'delete',
        data: { annotationId: annotation.id },
        inverseData: { annotation },
        description: `Delete annotation "${annotation.properties.name}"`,
      });
    },

    pushMeasurementAdd: (measurement: Measurement) => {
      get().pushToHistory({
        type: 'measurement',
        action: 'add',
        data: measurement,
        inverseData: { measurementId: measurement.id },
        description: `Add ${measurement.type} measurement`,
      });
    },

    pushMeasurementUpdate: (measurementId: string, oldMeasurement: Measurement, newMeasurement: Measurement) => {
      get().pushToHistory({
        type: 'measurement',
        action: 'update',
        data: { measurementId, newMeasurement },
        inverseData: { measurementId, oldMeasurement },
        description: 'Update measurement',
      });
    },

    pushMeasurementDelete: (measurement: Measurement) => {
      get().pushToHistory({
        type: 'measurement',
        action: 'delete',
        data: { measurementId: measurement.id },
        inverseData: { measurement },
        description: 'Delete measurement',
      });
    },

    pushCameraUpdate: (oldCamera: CameraState, newCamera: CameraState) => {
      get().pushToHistory({
        type: 'camera',
        action: 'update',
        data: { newCamera },
        inverseData: { oldCamera },
        description: 'Update camera',
      });
    },

    pushViewportUpdate: (oldViewport: ViewportState, newViewport: ViewportState) => {
      get().pushToHistory({
        type: 'viewport',
        action: 'update',
        data: { newViewport },
        inverseData: { oldViewport },
        description: 'Update viewport',
      });
    },

    pushProjectUpdate: (oldProject: unknown, newProject: unknown) => {
      get().pushToHistory({
        type: 'project',
        action: 'update',
        data: { newProject },
        inverseData: { oldProject },
        description: 'Update project',
      });
    },

    undo: () => {
      const { past, future } = get();
      if (past.length === 0) return null;

      const entry = past[past.length - 1];
      set((state: HistoryState) => ({
        past: state.past.slice(0, -1),
        future: [entry, ...state.future],
      }));

      return entry;
    },

    redo: () => {
      const { future } = get();
      if (future.length === 0) return null;

      const entry = future[0];
      set((state: HistoryState) => ({
        past: [...state.past, entry],
        future: state.future.slice(1),
      }));

      return entry;
    },

    canUndo: () => get().past.length > 0,
    canRedo: () => get().future.length > 0,
    clearHistory: () => set({ past: [], future: [] }),
    setMaxHistorySize: (size: number) => set({ maxHistorySize: size }),
  }))
);