export interface HandData {
  position: { x: number; y: number; z: number };
  rotation: number; // in radians
  isOpen: boolean;
  isClosed: boolean;
  pinchDistance: number;
  scale: number; // Approximate distance from camera
}

export interface ParticleConfig {
  colorPalette: string[];
  textureUrl: string | null;
  shapeType: string;
}

export enum AppState {
  IDLE,
  LOADING_MODEL,
  TRACKING,
  GENERATING_ASSETS,
  ERROR
}