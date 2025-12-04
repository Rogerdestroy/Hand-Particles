import React, { useEffect, useRef } from 'react';
import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import { HandData, AppState } from '../types';
import { Camera, CameraOff, Video, VideoOff } from 'lucide-react';

interface WebcamControllerProps {
  onHandUpdate: (data: HandData) => void;
  setAppState: (state: AppState) => void;
  isVisible: boolean;
  onToggle: () => void;
}

// Linear Interpolation helper for smoothing
const lerp = (start: number, end: number, factor: number) => start + (end - start) * factor;

const WebcamController: React.FC<WebcamControllerProps> = ({ onHandUpdate, setAppState, isVisible, onToggle }) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const landmarkerRef = useRef<HandLandmarker | null>(null);
  const requestRef = useRef<number>(0);

  // Store previous smoothed values
  const smoothRef = useRef({
    x: 0,
    y: 0,
    rotation: 0,
    scale: 1
  });

  useEffect(() => {
    const initHandLandmarker = async () => {
      setAppState(AppState.LOADING_MODEL);
      try {
        const vision = await FilesetResolver.forVisionTasks(
          "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.0/wasm"
        );
        landmarkerRef.current = await HandLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: `https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task`,
            delegate: "GPU"
          },
          runningMode: "VIDEO",
          numHands: 1
        });
        startWebcam();
      } catch (e) {
        console.error("Failed to load MediaPipe", e);
        setAppState(AppState.ERROR);
      }
    };

    initHandLandmarker();

    return () => {
      if (videoRef.current && videoRef.current.srcObject) {
        (videoRef.current.srcObject as MediaStream).getTracks().forEach(t => t.stop());
      }
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const startWebcam = async () => {
    if (!navigator.mediaDevices?.getUserMedia) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 640, height: 480 }
      });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.addEventListener("loadeddata", predictWebcam);
        setAppState(AppState.TRACKING);
      }
    } catch (e) {
      console.error(e);
      setAppState(AppState.ERROR);
    }
  };

  const predictWebcam = () => {
    const video = videoRef.current;
    const landmarker = landmarkerRef.current;
    
    if (video && landmarker && video.readyState >= 2) {
       const startTimeMs = performance.now();
       const result = landmarker.detectForVideo(video, startTimeMs);

       if (result.landmarks && result.landmarks.length > 0) {
         const landmarks = result.landmarks[0];
         
         const wrist = landmarks[0];
         const middleMCP = landmarks[9];
         const centerX = (wrist.x + middleMCP.x) / 2;
         const centerY = (wrist.y + middleMCP.y) / 2;
         const rawX = (1 - centerX) * 2 - 1; 
         const rawY = -(centerY * 2 - 1); 

         const dx = middleMCP.x - wrist.x;
         const dy = middleMCP.y - wrist.y;
         const rawRotation = Math.atan2(dy, dx) + Math.PI / 2; 

         const indexTip = landmarks[8];
         const middleTip = landmarks[12];
         const ringTip = landmarks[16];
         const pinkyTip = landmarks[20];

         const tipToWrist = (tip: any) => Math.sqrt(Math.pow(tip.x - wrist.x, 2) + Math.pow(tip.y - wrist.y, 2));
         const avgDist = (tipToWrist(indexTip) + tipToWrist(middleTip) + tipToWrist(ringTip) + tipToWrist(pinkyTip)) / 4;
         const wristToMiddleBase = Math.sqrt(Math.pow(middleMCP.x - wrist.x, 2) + Math.pow(middleMCP.y - wrist.y, 2));

         const extensionRatio = avgDist / wristToMiddleBase;
         
         const isClosed = extensionRatio < 1.1;
         const isOpen = extensionRatio > 1.6;

         const handSize = wristToMiddleBase; 
         const rawScale = Math.min(Math.max(handSize * 10, 0.5), 8);

         // Apply Smoothing (Low Pass Filter)
         const smoothingFactor = 0.2; // 0.0 = no change, 1.0 = instant update
         
         smoothRef.current.x = lerp(smoothRef.current.x, rawX, smoothingFactor);
         smoothRef.current.y = lerp(smoothRef.current.y, rawY, smoothingFactor);
         smoothRef.current.rotation = lerp(smoothRef.current.rotation, rawRotation, smoothingFactor);
         smoothRef.current.scale = lerp(smoothRef.current.scale, rawScale, smoothingFactor);

         onHandUpdate({
           position: { x: smoothRef.current.x, y: smoothRef.current.y, z: 0 },
           rotation: smoothRef.current.rotation,
           isOpen,
           isClosed,
           pinchDistance: 0, 
           scale: smoothRef.current.scale
         });
       }
    }
    requestRef.current = requestAnimationFrame(predictWebcam);
  };

  return (
    <div className="absolute bottom-4 right-4 z-50 flex items-end">
      
      {/* Video Container */}
      <div 
        className={`
          relative bg-gray-900 rounded-xl overflow-hidden border border-gray-700 shadow-2xl
          transition-all duration-500 ease-in-out origin-bottom-right
          ${isVisible ? 'w-48 h-36 opacity-100' : 'w-12 h-12 opacity-80 rounded-full'}
        `}
      >
        {/* Video Element */}
        <video
          ref={videoRef}
          className={`w-full h-full object-cover transform scale-x-[-1] transition-opacity duration-300 ${isVisible ? 'opacity-100' : 'opacity-0'}`}
          autoPlay
          playsInline
          muted
        />

        {/* Live Indicator (Only when visible) */}
        {isVisible && (
          <div className="absolute top-2 left-2 flex items-center gap-1.5 px-2 py-1 bg-red-500/80 rounded-full backdrop-blur-sm">
             <div className="w-1.5 h-1.5 bg-white rounded-full animate-pulse" />
             <span className="text-[10px] font-bold text-white uppercase tracking-wider">LIVE</span>
          </div>
        )}

        {/* Toggle Button (Inside Container) */}
        <button 
          onClick={onToggle}
          className={`
            absolute bottom-2 right-2 p-1.5 rounded-full text-white backdrop-blur-md transition-colors z-10
            ${isVisible ? 'bg-black/40 hover:bg-black/60' : 'top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 w-full h-full flex items-center justify-center hover:bg-gray-800'}
          `}
          title={isVisible ? "Hide Camera" : "Show Camera"}
        >
          {isVisible ? <Video size={16} /> : <VideoOff size={20} />}
        </button>

      </div>
    </div>
  );
};

export default WebcamController;