import React, { useRef, useMemo, useEffect } from 'react';
import { Canvas, useFrame, ThreeElements, useThree } from '@react-three/fiber';
import { PerspectiveCamera, Text, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { HandData, ParticleConfig } from '../types';

// Properly augment global JSX to include Three.js elements
declare global {
  namespace React {
    namespace JSX {
      interface IntrinsicElements extends ThreeElements {}
    }
  }
}

// Map shape names to Emojis to use as point cloud targets
const SHAPE_ICONS: Record<string, string> = {
  'heart': '❤️', 'flower': '🌸', 'saturn': '🪐', 'fireworks': '🎆',
  'star': '⭐', 'rainbow': '🌈', 'moon': '🌙', 'cloud': '☁️',
  'boat': '⛵', 'castle': '🏰', 'snowflake': '❄️', 'diamond': '💎',
  'hotair': '🎈', 'dolphin': '🐬', 'meteor': '☄️', 'whirlwind': '🌀',
  'pearl': '⚪', 'sun': '☀️', 'butterfly': '🦋', 'balloon': '🎈',
  'note': '🎵', 'tornado': '🌪️', 'lake': '💧', 'cactus': '🌵',
  'circle': '●', 'triangle': '▲',
  // New Additions
  'pencil': '✏️', 'umbrella': '☂️', 'watch': '⌚', 'chair': '🪑',
  'cup': '☕', 'key': '🔑', 'backpack': '🎒', 'shoe': '👟',
  'camera': '📷', 'bicycle': '🚲', 'fan': '🪭', 'piano': '🎹',
  'bulb': '💡', 'toothbrush': '🪥', 'suitcase': '🧳', 'glasses': '👓',
  'aquarium': '🐠', 'screwdriver': '🪛', 'microphone': '🎤', 'mouse': '🖱️'
};

// Sampling Function: Draws emoji to canvas and extracts pixel positions
const samplePointsFromShape = (shapeType: string, pointCount: number): Float32Array => {
  const canvas = document.createElement('canvas');
  const size = 256; // High resolution for sampling
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const positions = new Float32Array(pointCount * 3);

  if (!ctx) return positions;

  ctx.clearRect(0, 0, size, size);
  const icon = SHAPE_ICONS[shapeType] || SHAPE_ICONS['star'];
  
  // Font setup
  // Reduced font size to 0.30x to strictly prevent any clipping of large emojis
  ctx.font = `${size * 0.30}px Arial, "Segoe UI Emoji", "Apple Color Emoji"`; 
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'white';
  
  // Draw text centered
  ctx.fillText(icon, size / 2, size / 2 + size * 0.05);

  const imageData = ctx.getImageData(0, 0, size, size);
  const data = imageData.data;
  const validPixels: {x: number, y: number}[] = [];

  for (let y = 0; y < size; y += 2) {
    for (let x = 0; x < size; x += 2) {
      const alpha = data[(y * size + x) * 4 + 3];
      // Threshold
      if (alpha > 50) {
        validPixels.push({
          x: (x / size - 0.5) * 14, // Scale to world units
          y: ((size - y) / size - 0.5) * 14 // Flip Y
        });
      }
    }
  }

  // If no pixels found (fallback), return random sphere
  if (validPixels.length === 0) {
    for (let i = 0; i < pointCount; i++) {
       const theta = Math.random() * Math.PI * 2;
       const phi = Math.acos((Math.random() * 2) - 1);
       const r = 5;
       positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
       positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
       positions[i * 3 + 2] = r * Math.cos(phi);
    }
    return positions;
  }

  // Assign valid pixels to particles
  for (let i = 0; i < pointCount; i++) {
    const pixel = validPixels[i % validPixels.length];
    
    // Volumetric 3D Depth
    // Set to 8.0: Enough to be visible from side, but keeps front view recognizable
    const zDepth = (Math.random() - 0.5) * 8.0; 
    
    positions[i * 3] = pixel.x + (Math.random() - 0.5) * 0.2;
    positions[i * 3 + 1] = pixel.y + (Math.random() - 0.5) * 0.2;
    positions[i * 3 + 2] = zDepth;
  }

  return positions;
};

interface ParticlesProps {
  handDataRef: React.MutableRefObject<HandData>;
  config: ParticleConfig;
}

const Particles: React.FC<ParticlesProps> = ({ handDataRef, config }) => {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const count = 1500;
  const dummy = useMemo(() => new THREE.Object3D(), []);

  // Targets
  const targetPositions = useRef<Float32Array>(new Float32Array(count * 3));
  
  // Current State (for physics interpolation)
  const particles = useMemo(() => {
    const data = [];
    for (let i = 0; i < count; i++) {
      data.push({
        x: (Math.random() - 0.5) * 20,
        y: (Math.random() - 0.5) * 20,
        z: (Math.random() - 0.5) * 20,
        vx: 0, vy: 0, vz: 0 // velocity
      });
    }
    return data;
  }, [count]);

  // Update target positions when shape changes
  useEffect(() => {
    targetPositions.current = samplePointsFromShape(config.shapeType, count);
  }, [config.shapeType]);

  // Smooth Hand State
  const smoothScale = useRef(1);
  
  // Rotation States
  const smoothRotZ = useRef(0); // Roll (Hand Rotation)
  const smoothRotX = useRef(0); // Pitch (Hand Y Position)
  const smoothRotY = useRef(0); // Yaw (Hand X Position)

  useFrame((state, delta) => {
    if (!meshRef.current) return;
    const handData = handDataRef.current;

    // 1. Interpolate Hand Inputs
    smoothScale.current = THREE.MathUtils.lerp(smoothScale.current, handData.scale, 0.1);
    
    // Z-Axis Rotation logic (Spin)
    // POSITIVE hand rotation maps to POSITIVE Z rotation (Inverted from previous negative state)
    let dRot = (handData.rotation) - smoothRotZ.current;
    
    // Shortest path interpolation for rotation
    while (dRot > Math.PI) dRot -= Math.PI * 2;
    while (dRot < -Math.PI) dRot += Math.PI * 2;
    smoothRotZ.current += dRot * 0.1;

    // Tilt Logic (X and Y Axis Rotation)
    // handData.position.x and y are normalized (-1 to 1)
    
    // AMPLIFIED ROTATION SENSITIVITY
    // Map X position to Y-axis rotation (Turning left/right)
    const targetTiltY = handData.position.x * 2.0;
    
    // Map Y position to X-axis rotation (Tilting up/down)
    const targetTiltX = -handData.position.y * 1.0;

    smoothRotX.current = THREE.MathUtils.lerp(smoothRotX.current, targetTiltX, 0.1);
    smoothRotY.current = THREE.MathUtils.lerp(smoothRotY.current, targetTiltY, 0.1);

    // Apply global rotation to mesh
    meshRef.current.rotation.set(smoothRotX.current, smoothRotY.current, smoothRotZ.current);
    
    // 2. Physics Simulation
    const targets = targetPositions.current;
    const time = state.clock.elapsedTime;

    // Determine physics mode
    const isScattering = handData.isOpen;
    
    particles.forEach((p, i) => {
      // Get Target for this particle
      const tx = targets[i * 3];
      const ty = targets[i * 3 + 1];
      const tz = targets[i * 3 + 2];

      let destX, destY, destZ;

      if (isScattering) {
        // SCATTER MODE: Push particles away from center
        // Range: 2.0 + noise (Keeps it on screen)
        const scatterPulse = Math.sin(time * 3 + i * 0.1) * 0.5 + 2.0;
        
        // Add directional noise based on particle index to spread them organically
        const noiseDirX = Math.sin(i * 12.3) * 5;
        const noiseDirY = Math.cos(i * 45.6) * 5;

        destX = tx * scatterPulse + noiseDirX;
        destY = ty * scatterPulse + noiseDirY;
        destZ = tz * scatterPulse + (Math.random() - 0.5) * 5;
      } else {
        // FORM MODE: Attract to shape
        // Add "Breathing" / Floating noise to target
        const noiseX = Math.sin(time * 2 + i) * 0.2;
        const noiseY = Math.cos(time * 1.5 + i) * 0.2;
        
        // Pivot is (0,0,0), scale applied here
        destX = tx * smoothScale.current + noiseX;
        destY = ty * smoothScale.current + noiseY;
        destZ = tz * smoothScale.current;
      }

      // Spring Physics (Move towards target)
      // Looser spring when scattering for organic feel
      const spring = isScattering ? 0.05 : 0.08;
      
      p.vx += (destX - p.x) * spring;
      p.vy += (destY - p.y) * spring;
      p.vz += (destZ - p.z) * spring;

      const friction = isScattering ? 0.90 : 0.85;
      p.vx *= friction; 
      p.vy *= friction;
      p.vz *= friction;

      p.x += p.vx;
      p.y += p.vy;
      p.z += p.vz;

      // Apply to Instance
      dummy.position.set(p.x, p.y, p.z);
      
      // Scale particle based on state
      const pScale = isScattering ? 0.2 : 0.3;
      dummy.scale.set(pScale, pScale, pScale);
      
      dummy.rotation.set(0, 0, 0); 
      
      dummy.updateMatrix();
      meshRef.current!.setMatrixAt(i, dummy.matrix);

      // Color Update
      if (config.colorPalette.length > 0) {
        const colorHex = config.colorPalette[i % config.colorPalette.length];
        const color = new THREE.Color(colorHex);
        meshRef.current!.setColorAt(i, color);
      }
    });

    meshRef.current.instanceMatrix.needsUpdate = true;
    if (meshRef.current.instanceColor) meshRef.current.instanceColor.needsUpdate = true;
  });

  return (
    <>
      <instancedMesh ref={meshRef} args={[undefined, undefined, count]}>
        {/* Switched to Icosahedron for 3D "solid" particles */}
        <icosahedronGeometry args={[0.5, 0]} />
        {/* VIVID MATERIAL SETTINGS: Low roughness, toneMapped=false for neon colors */}
        <meshStandardMaterial 
          roughness={0.2} 
          metalness={0.6} 
          emissive="#222"
          emissiveIntensity={0.5}
          flatShading
          toneMapped={false}
        />
      </instancedMesh>
    </>
  );
};

// Use React.memo to prevent re-renders when parent state updates
// This ensures OrbitControls and Camera don't reset when HandData changes in App.tsx
const ParticleScene = React.memo(({ handDataRef, config }: { handDataRef: React.MutableRefObject<HandData>; config: ParticleConfig }) => {
  return (
    <div className="w-full h-full absolute top-0 left-0 z-0 bg-black">
      <Canvas dpr={[1, 2]}>
        <PerspectiveCamera makeDefault position={[0, 0, 40]} fov={45} />
        
        {/* VIVID LIGHTING: High intensity ambient and point lights */}
        <ambientLight intensity={1.5} />
        <pointLight position={[10, 10, 10]} intensity={5.0} color="#ffffff" />
        <pointLight position={[-10, -10, -10]} intensity={3.0} color="#8888ff" />

        <Particles handDataRef={handDataRef} config={config} />
        
        {/* Mouse Control: Rotate view and enabled Zoom */}
        <OrbitControls enableZoom={true} enablePan={false} />
      </Canvas>
    </div>
  );
});

export default ParticleScene;