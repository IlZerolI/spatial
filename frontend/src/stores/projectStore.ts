import { create } from 'zustand';
import { subscribeWithSelector } from 'zustand/middleware';
import type { Project, Layer, Annotation, Measurement, CameraState, ViewportState } from '../types';
import { useWorldStore } from './worldStore';

interface ProjectStoreState {
  currentProject: Project | null;
  projects: Project[];
  isDirty: boolean;
  lastSaved: number | null;
  autoSaveInterval: number;
  isLoading: boolean;
  error: string | null;
  autoSaveTimer: ReturnType<typeof setInterval> | null;

  createProject: (name: string, description?: string) => Project;
  loadProject: (projectId: string) => Promise<void>;
  saveProject: (projectId?: string) => Promise<void>;
  saveProjectAs: (name: string, description?: string) => Promise<Project>;
  deleteProject: (projectId: string) => Promise<void>;
  duplicateProject: (projectId: string) => Promise<Project>;
  exportProject: (projectId: string) => Promise<string>;
  importProject: (jsonData: string) => Promise<Project>;

  syncFromWorldStore: () => void;
  applyToWorldStore: (project: Project) => void;

  startAutoSave: () => void;
  stopAutoSave: () => void;
  markDirty: () => void;

  saveToLocalStorage: () => void;
  loadFromLocalStorage: () => void;

  saveToIndexedDB: (project: Project) => Promise<void>;
  loadFromIndexedDB: (projectId: string) => Promise<Project | null>;
  deleteFromIndexedDB: (projectId: string) => Promise<void>;
}

const STORAGE_KEY = 'spatial_projects';
const CURRENT_PROJECT_KEY = 'spatial_current_project';

const DEFAULT_PROJECT = {
  name: 'Untitled Project',
  description: '',
  cameraState: {
    position: [0, 100000, 0] as [number, number, number],
    target: [0, 0, 0] as [number, number, number],
    zoom: 1,
    bearing: 0,
    pitch: -90,
  },
  viewportState: {
    center: { longitude: 18.4131, latitude: 43.8563 },
    zoom: 4,
    bearing: 0,
    pitch: 0,
  },
  layers: [] as Layer[],
  annotations: [] as Annotation[],
  measurements: [] as Measurement[],
  metadata: {
    author: 'SPATIAL User',
    tags: [] as string[],
    extent: { minLon: -180, minLat: -90, maxLon: 180, maxLat: 90 },
    version: 1,
  },
};

function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
}

export const useProjectStore = create<ProjectStoreState>()(
  subscribeWithSelector((set, get) => ({
    currentProject: null,
    projects: [],
    isDirty: false,
    lastSaved: null,
    autoSaveInterval: 30000,
    isLoading: false,
    error: null,
    autoSaveTimer: null,

    createProject: (name: string, description = '') => {
      const project: Project = {
        ...DEFAULT_PROJECT,
        id: generateId(),
        name,
        description,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      set((state: ProjectStoreState) => ({
        currentProject: project,
        projects: [...state.projects, project],
        isDirty: true,
      }));

      get().saveToLocalStorage();
      get().saveToIndexedDB(project);

      return project;
    },

    loadProject: async (projectId: string) => {
      set({ isLoading: true, error: null });
      try {
        let project = await get().loadFromIndexedDB(projectId);
        
        if (!project) {
          const projects = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
          project = projects.find((p: Project) => p.id === projectId) || null;
        }

        if (!project) {
          throw new Error('Project not found');
        }

        get().applyToWorldStore(project);
        set({ currentProject: project, isLoading: false, isDirty: false, lastSaved: Date.now() });
        localStorage.setItem(CURRENT_PROJECT_KEY, projectId);
      } catch (error) {
        set({ isLoading: false, error: error instanceof Error ? error.message : 'Failed to load project' });
      }
    },

    saveProject: async (projectId?: string) => {
      const { currentProject } = get();
      if (!currentProject) return;

      const projectToSave = projectId 
        ? get().projects.find(p => p.id === projectId) || currentProject
        : currentProject;

      if (!projectToSave) return;

      const updatedProject: Project = {
        ...projectToSave,
        updatedAt: new Date().toISOString(),
      };

      get().syncFromWorldStore();

      try {
        await get().saveToIndexedDB(updatedProject);
        get().saveToLocalStorage();
        
        set((state: ProjectStoreState) => ({
          projects: state.projects.map(p => p.id === updatedProject.id ? updatedProject : p),
          currentProject: state.currentProject?.id === updatedProject.id ? updatedProject : state.currentProject,
          isDirty: false,
          lastSaved: Date.now(),
        }));
      } catch (error) {
        set({ error: error instanceof Error ? error.message : 'Failed to save project' });
      }
    },

    saveProjectAs: async (name: string, description = '') => {
      const { currentProject } = get();
      if (!currentProject) throw new Error('No current project');

      const newProject: Project = {
        ...currentProject,
        id: generateId(),
        name,
        description,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      set((state: ProjectStoreState) => ({
        projects: [...state.projects, newProject],
        currentProject: newProject,
        isDirty: true,
      }));

      await get().saveToIndexedDB(newProject);
      get().saveToLocalStorage();

      return newProject;
    },

    deleteProject: async (projectId: string) => {
      await get().deleteFromIndexedDB(projectId);
      
      set((state: ProjectStoreState) => {
        const newProjects = state.projects.filter(p => p.id !== projectId);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(newProjects));
        
        return {
          projects: newProjects,
          currentProject: state.currentProject?.id === projectId ? null : state.currentProject,
        };
      });

      get().saveToLocalStorage();
    },

    duplicateProject: async (projectId: string) => {
      const project = get().projects.find(p => p.id === projectId);
      if (!project) throw new Error('Project not found');

      const duplicated: Project = {
        ...project,
        id: generateId(),
        name: `${project.name} (Copy)`,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      set((state: ProjectStoreState) => ({
        projects: [...state.projects, duplicated],
      }));

      await get().saveToIndexedDB(duplicated);
      get().saveToLocalStorage();

      return duplicated;
    },

    exportProject: async (projectId: string) => {
      const project = get().projects.find(p => p.id === projectId) || get().currentProject;
      if (!project) throw new Error('Project not found');

      const exportData = {
        version: '1.0',
        exportedAt: new Date().toISOString(),
        project: {
          ...project,
          layers: project.layers.map(l => ({
            ...l,
            source: {
              ...l.source,
              coverage: l.source.coverage || { minLon: -180, minLat: -90, maxLon: 180, maxLat: 90 },
            },
          })),
        },
      };

      return JSON.stringify(exportData, null, 2);
    },

    importProject: async (jsonData: string) => {
      try {
        const data = JSON.parse(jsonData);
        
        if (!data.project) {
          throw new Error('Invalid project file format');
        }

        const project: Project = {
          ...data.project,
          id: generateId(),
          name: `${data.project.name} (Imported)`,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };

        set((state: ProjectStoreState) => ({
          projects: [...state.projects, project],
          currentProject: project,
          isDirty: true,
        }));

        await get().saveToIndexedDB(project);
        get().saveToLocalStorage();

        return project;
      } catch (error) {
        throw new Error(`Failed to import project: ${error instanceof Error ? error.message : 'Unknown error'}`);
      }
    },

    syncFromWorldStore: () => {
      const { currentProject } = get();
      if (!currentProject) return;

      const {
        camera,
        viewport,
        layers,
        annotations,
        measurements,
      } = useWorldStore.getState();

      const updatedProject: Project = {
        ...currentProject,
        cameraState: camera,
        viewportState: viewport,
        layers: layers.map(l => ({ ...l })),
        annotations: annotations.map(a => ({ ...a })),
        measurements: measurements.map(m => ({ ...m })),
        updatedAt: new Date().toISOString(),
      };

      set((state: ProjectStoreState) => ({
        currentProject: updatedProject,
        projects: state.projects.map(p => p.id === currentProject.id ? updatedProject : p),
        isDirty: true,
      }));
    },

    applyToWorldStore: (project: Project) => {
      const { 
        setCamera, setViewport, 
        addLayer, addAnnotation, addMeasurement,
      } = useWorldStore.getState();

      setCamera(project.cameraState);
      setViewport(project.viewportState);
      
      project.layers.forEach((l: Layer) => addLayer(l));
      project.annotations.forEach((a: Annotation) => addAnnotation(a));
      project.measurements.forEach((m: Measurement) => addMeasurement(m));
    },

    markDirty: () => set({ isDirty: true }),

    startAutoSave: () => {
      const state = get();
      if (state.autoSaveTimer) return;
      
      const timer = setInterval(() => {
        const currentState = get();
        if (currentState.isDirty && currentState.currentProject) {
          currentState.saveProject();
        }
      }, state.autoSaveInterval);

      set({ autoSaveTimer: timer });
    },

    stopAutoSave: () => {
      const state = get();
      if (state.autoSaveTimer) {
        clearInterval(state.autoSaveTimer);
        set({ autoSaveTimer: null });
      }
    },

    saveToLocalStorage: () => {
      const { projects, currentProject } = get();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(projects));
      if (currentProject) {
        localStorage.setItem(CURRENT_PROJECT_KEY, currentProject.id);
      }
    },

    loadFromLocalStorage: () => {
      const projects = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
      const currentProjectId = localStorage.getItem(CURRENT_PROJECT_KEY);
      
      set({ projects });
      
      if (currentProjectId) {
        const project = projects.find((p: Project) => p.id === currentProjectId);
        if (project) {
          get().applyToWorldStore(project);
          set({ currentProject: project, isDirty: false });
        }
      }
    },

    saveToIndexedDB: async (project: Project) => {
      return new Promise<void>((resolve, reject) => {
        const request = indexedDB.open('SPATIAL_Projects', 1);
        
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const db = request.result;
          const transaction = db.transaction('projects', 'readwrite');
          const store = transaction.objectStore('projects');
          
          const putRequest = store.put(project);
          putRequest.onsuccess = () => resolve();
          putRequest.onerror = () => reject(putRequest.error);
        };
        
        request.onupgradeneeded = (event) => {
          const db = (event.target as IDBOpenDBRequest).result;
          if (!db.objectStoreNames.contains('projects')) {
            db.createObjectStore('projects', { keyPath: 'id' });
          }
        };
      });
    },

    loadFromIndexedDB: async (projectId: string): Promise<Project | null> => {
      return new Promise<Project | null>((resolve, reject) => {
        const request = indexedDB.open('SPATIAL_Projects', 1);
        
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const db = request.result;
          const transaction = db.transaction('projects', 'readonly');
          const store = transaction.objectStore('projects');
          
          const getRequest = store.get(projectId);
          getRequest.onsuccess = () => resolve(getRequest.result || null);
          getRequest.onerror = () => reject(getRequest.error);
        };
      });
    },

    deleteFromIndexedDB: async (projectId: string) => {
      return new Promise<void>((resolve, reject) => {
        const request = indexedDB.open('SPATIAL_Projects', 1);
        
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const db = request.result;
          const transaction = db.transaction('projects', 'readwrite');
          const store = transaction.objectStore('projects');
          
          const deleteRequest = store.delete(projectId);
          deleteRequest.onsuccess = () => resolve();
          deleteRequest.onerror = () => reject(deleteRequest.error);
        };
      });
    },
  }))
);