import React, { useState, useCallback, useRef } from 'react';
import WebcamController from './components/WebcamController';
import ParticleScene from './components/ParticleScene';
import { HandData, ParticleConfig, AppState } from './types';
import { Loader2, Palette, Box, Fingerprint } from 'lucide-react';

// New shapes based on requirements
const SHAPES = [
  // Original
  'heart', 'flower', 'saturn', 'fireworks', 'star', 'rainbow', 
  'moon', 'cloud', 'boat', 'castle', 'snowflake', 'diamond', 
  'hotair', 'dolphin', 'meteor', 'whirlwind', 'pearl', 'sun', 
  'butterfly', 'balloon', 'note', 'tornado', 'lake', 'cactus',
  // New Additions
  'pencil', 'umbrella', 'watch', 'chair', 'cup', 'key',
  'backpack', 'shoe', 'camera', 'bicycle', 'fan', 'piano',
  'bulb', 'toothbrush', 'suitcase', 'glasses', 'aquarium',
  'screwdriver', 'microphone', 'mouse'
] as const;

const PALETTES = [
  ['#00ffff', '#ff00ff', '#ffff00'], // CMY
  ['#ff4e50', '#fc913a', '#f9d423'], // Sunset
  ['#85d8ce', '#085f63', '#49beb7'], // Teal
  ['#a8e6cf', '#dcedc1', '#ffd3b6'], // Pastel
  ['#ef476f', '#ffd166', '#06d6a0', '#118ab2', '#073b4c'], // Vibrant
  ['#ff9a9e', '#fecfef', '#a18cd1', '#fbc2eb'], // Dreamy
  ['#232526', '#414345', '#ff0000'], // Dark Red
  ['#ffffff', '#000000', '#ff0000'], // Black White Red
  ['#7f00ff', '#e100ff', '#ff007f'], // Synthwave
];

// Helper to format shape name for display (English)
const formatShapeName = (name: string) => {
  const map: Record<string, string> = {
    heart: 'Heart', flower: 'Flower', saturn: 'Saturn', fireworks: 'Fireworks',
    star: 'Star', rainbow: 'Rainbow', moon: 'Moon', cloud: 'Cloud',
    boat: 'Boat', castle: 'Castle', snowflake: 'Snowflake', diamond: 'Diamond',
    hotair: 'Hot Air Balloon', dolphin: 'Dolphin', meteor: 'Meteor', whirlwind: 'Whirlwind',
    pearl: 'Pearl', sun: 'Sun', butterfly: 'Butterfly', balloon: 'Balloon',
    note: 'Music Note', tornado: 'Tornado', lake: 'Lake', cactus: 'Cactus',
    // New
    pencil: 'Pencil', umbrella: 'Umbrella', watch: 'Watch', chair: 'Chair',
    cup: 'Cup', key: 'Key', backpack: 'Backpack', shoe: 'Shoe',
    camera: 'Camera', bicycle: 'Bicycle', fan: 'Fan', piano: 'Piano',
    bulb: 'Light Bulb', toothbrush: 'Toothbrush', suitcase: 'Suitcase',
    glasses: 'Glasses', aquarium: 'Aquarium', screwdriver: 'Screwdriver',
    microphone: 'Microphone', mouse: 'Computer Mouse'
  };
  return map[name] || name.charAt(0).toUpperCase() + name.slice(1);
};

const App: React.FC = () => {
  const [appState, setAppState] = useState<AppState>(AppState.IDLE);
  const [isCameraVisible, setIsCameraVisible] = useState(true);
  
  const initialHandData: HandData = {
    position: { x: 0, y: 0, z: 0 },
    rotation: 0,
    isOpen: true,
    isClosed: false,
    pinchDistance: 0,
    scale: 1,
  };

  // UI State (causes re-renders)
  const [handData, setHandData] = useState<HandData>(initialHandData);

  // Physics State (ref, does not cause re-renders)
  // Passed to ParticleScene to allow smooth 60fps updates without resetting Camera
  const handDataRef = useRef<HandData>(initialHandData);

  const [particleConfig, setParticleConfig] = useState<ParticleConfig>({
    colorPalette: PALETTES[0],
    textureUrl: null,
    shapeType: 'star',
  });

  // State to track if the closed action has already fired for the current gesture
  const wasClosedRef = useRef(false);

  // Hand Update Logic
  const handleHandUpdate = useCallback((data: HandData) => {
    // 1. Update Ref for Physics
    handDataRef.current = data;

    // 2. Update State for UI
    setHandData(data);
    
    // Gesture Logic
    if (data.isClosed) {
      // Only trigger once per closure
      if (!wasClosedRef.current) {
        // Change Shape
        const nextShape = SHAPES[Math.floor(Math.random() * SHAPES.length)];
        
        // Change Color
        const nextPalette = PALETTES[Math.floor(Math.random() * PALETTES.length)];
        
        setParticleConfig(prev => ({
          ...prev,
          shapeType: nextShape,
          colorPalette: nextPalette,
          textureUrl: null
        }));
        
        wasClosedRef.current = true;
      }
    } else {
      // Reset lock when hand opens
      wasClosedRef.current = false;
    }
  }, []);

  return (
    <div className="relative w-full h-full bg-black text-white font-sans overflow-hidden">
      {/* 3D Background - Passed ref instead of state to prevent re-renders */}
      <ParticleScene handDataRef={handDataRef} config={particleConfig} />

      {/* Camera Controller (Corner Display) */}
      <WebcamController 
        onHandUpdate={handleHandUpdate} 
        setAppState={setAppState} 
        isVisible={isCameraVisible}
        onToggle={() => setIsCameraVisible(!isCameraVisible)}
      />

      {/* Modern Center Bottom Status Display */}
      <div className="absolute bottom-8 left-1/2 transform -translate-x-1/2 flex flex-col items-center pointer-events-none">
        <div className="flex items-center gap-6 bg-black/40 backdrop-blur-xl border border-white/10 px-8 py-4 rounded-2xl shadow-2xl transition-all">
          
          {/* Shape Status */}
          <div className="flex flex-col items-center min-w-[100px]">
            <div className="flex items-center gap-2 mb-1">
              <Box size={14} className="text-blue-400" />
              <span className="text-[10px] uppercase tracking-widest text-blue-400 font-bold">CURRENT SHAPE</span>
            </div>
            <span className="text-lg font-medium text-white">
              {formatShapeName(particleConfig.shapeType)}
            </span>
          </div>

          <div className="w-px h-8 bg-white/20"></div>

          {/* Gesture Status */}
          <div className="flex flex-col items-center min-w-[100px]">
             <div className="flex items-center gap-2 mb-1">
              <Fingerprint size={14} className={handData.isClosed ? 'text-purple-400' : 'text-green-400'} />
              <span className={`text-[10px] uppercase tracking-widest font-bold ${handData.isClosed ? 'text-purple-400' : 'text-green-400'}`}>
                HAND TRACKING
              </span>
            </div>
            <span className="text-lg font-medium text-white transition-all duration-300">
              {handData.isClosed ? 'Fist (Morph)' : handData.isOpen ? 'Open (Scatter)' : 'Tracking...'}
            </span>
          </div>

          <div className="w-px h-8 bg-white/20"></div>

          {/* Color Status */}
           <div className="flex flex-col items-center min-w-[100px]">
            <div className="flex items-center gap-2 mb-1">
              <Palette size={14} className="text-orange-400" />
              <span className="text-[10px] uppercase tracking-widest text-orange-400 font-bold">COLOR</span>
            </div>
            <div className="flex gap-1 mt-1">
              {particleConfig.colorPalette.slice(0,3).map((c, i) => (
                <div key={i} className="w-4 h-4 rounded-full border border-white/20" style={{ backgroundColor: c }} />
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Loading Overlay */}
      {appState === AppState.LOADING_MODEL && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/90 z-[60]">
          <div className="flex flex-col items-center">
            <Loader2 className="animate-spin text-white mb-4 opacity-80" size={48} />
            <p className="text-white/60 font-mono text-sm tracking-wider">Starting Vision Engine...</p>
          </div>
        </div>
      )}
    </div>
  );
};

export default App;