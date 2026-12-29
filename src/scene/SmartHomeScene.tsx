import {
  Component,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ErrorInfo,
  type ReactNode,
} from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type {
  InferenceResult,
  RoomId,
  SmartHomeState,
  TargetDevice,
} from '../types/smartHome';
import { CameraRig, type CameraPreset } from './CameraRig';
import { RoomDevices } from './RoomDevices';

export interface SmartHomeSceneProps {
  state: SmartHomeState;
  cameraPreset: CameraPreset;
  lastResult: InferenceResult | null;
  isWhatIfMode: boolean;
  onDeviceClick: (room: RoomId, device: TargetDevice) => void;
}

function detectWebGLSupport(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return false;
  }
  try {
    const canvas = document.createElement('canvas');
    const gl =
      canvas.getContext('webgl2') ||
      canvas.getContext('webgl') ||
      canvas.getContext('experimental-webgl');
    return Boolean(gl);
  } catch {
    return false;
  }
}

interface ErrorBoundaryProps {
  fallback: ReactNode;
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

class SceneErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Gracefully fall back to the non-WebGL interactive view
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

/** Smoothly shifts studio background & emergency/what-if lighting tint */
function SceneAtmosphere({
  isEmergency,
  isWhatIfMode,
}: {
  isEmergency: boolean;
  isWhatIfMode: boolean;
}) {
  const bgRef = useRef<THREE.Color>(null);
  const emergencyLightRef = useRef<THREE.DirectionalLight>(null);

  const normalBg = useMemo(() => new THREE.Color('#0b1120'), []);
  const whatIfBg = useMemo(() => new THREE.Color('#130f26'), []);
  const emergencyBg = useMemo(() => new THREE.Color('#1c0e17'), []);

  useFrame(({ clock }, delta) => {
    const targetBg = isEmergency
      ? emergencyBg
      : isWhatIfMode
        ? whatIfBg
        : normalBg;
    if (bgRef.current) {
      bgRef.current.lerp(targetBg, Math.min(delta * 4, 1));
    }
    if (emergencyLightRef.current) {
      const targetIntensity = isEmergency
        ? 0.45 + 0.35 * Math.sin(clock.getElapsedTime() * 6.5)
        : 0;
      emergencyLightRef.current.intensity = THREE.MathUtils.lerp(
        emergencyLightRef.current.intensity,
        targetIntensity,
        Math.min(delta * 6, 1),
      );
    }
  });

  return (
    <>
      <color ref={bgRef} attach="background" args={['#0b1120']} />
      <fog
        attach="fog"
        args={[
          isEmergency ? '#1c0e17' : isWhatIfMode ? '#130f26' : '#0b1120',
          19,
          36,
        ]}
      />
      <ambientLight intensity={0.48} color="#cbd5e1" />
      <hemisphereLight args={['#93c5fd', '#1e293b', 0.45]} />

      {/* Warm main architectural key light with crisp soft shadows */}
      <directionalLight
        position={[9.5, 14.5, 10.5]}
        intensity={1.35}
        color="#fff7ed"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-near={2}
        shadow-camera-far={34}
        shadow-camera-left={-8.5}
        shadow-camera-right={8.5}
        shadow-camera-top={8.5}
        shadow-camera-bottom={-8.5}
        shadow-bias={-0.0004}
      />

      {/* Cool rim light for crisp cutaway wall separation */}
      <directionalLight
        position={[-10, 8.5, -8.5]}
        intensity={0.5}
        color={isWhatIfMode ? '#c084fc' : '#38bdf8'}
      />

      {/* Subtle emergency pulse fill light */}
      <directionalLight
        ref={emergencyLightRef}
        position={[0, 10, -4]}
        intensity={0}
        color="#ef4444"
      />
    </>
  );
}

/** Error-safe 2D architectural fallback when WebGL is unavailable */
function WebGLFallback({
  state,
  onDeviceClick,
}: {
  state: SmartHomeState;
  onDeviceClick: (room: RoomId, device: TargetDevice) => void;
}) {
  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '14px',
        padding: '24px',
        background: '#0b1120',
        color: '#e2e8f0',
        textAlign: 'center',
        fontFamily:
          "'Inter', 'Noto Sans Myanmar', 'Myanmar Text', system-ui, sans-serif",
      }}
    >
      <div style={{ fontSize: '15px', fontWeight: 700, color: '#38bdf8' }}>
        3D WebGL View Unavailable — Interactive Fallback Active
      </div>
      <div style={{ fontSize: '12px', color: '#94a3b8', maxWidth: '420px' }}>
        Your browser or device currently has WebGL disabled. You can still test
        the Neuro-Symbolic Digital Twin using the quick 2D room controls below
        or the Command Console.
      </div>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
          gap: '10px',
          width: '100%',
          maxWidth: '540px',
        }}
      >
        <div
          style={{
            background: '#111827',
            border: '1px solid #1e293b',
            borderRadius: '10px',
            padding: '10px',
            display: 'flex',
            flexDirection: 'column',
            gap: '6px',
          }}
        >
          <div style={{ fontSize: '12px', fontWeight: 700 }}>
            ဧည့်ခန်း • Living
          </div>
          <button
            type="button"
            onClick={() => onDeviceClick('living_room', 'ac')}
            style={{
              fontSize: '11px',
              padding: '5px 8px',
              borderRadius: '6px',
              border: '1px solid #334155',
              background: state.livingRoom.acOn ? '#0284c7' : '#1e293b',
              color: '#f8fafc',
              cursor: 'pointer',
            }}
          >
            AC: {state.livingRoom.acOn ? `${state.livingRoom.acTemp}°C` : 'OFF'}
          </button>
          <button
            type="button"
            onClick={() => onDeviceClick('living_room', 'balcony_door')}
            style={{
              fontSize: '11px',
              padding: '5px 8px',
              borderRadius: '6px',
              border: '1px solid #334155',
              background: state.livingRoom.balconyDoorOpen
                ? '#b45309'
                : '#1e293b',
              color: '#f8fafc',
              cursor: 'pointer',
            }}
          >
            Balcony: {state.livingRoom.balconyDoorOpen ? 'OPEN' : 'CLOSED'}
          </button>
        </div>

        <div
          style={{
            background: '#111827',
            border: '1px solid #1e293b',
            borderRadius: '10px',
            padding: '10px',
            display: 'flex',
            flexDirection: 'column',
            gap: '6px',
          }}
        >
          <div style={{ fontSize: '12px', fontWeight: 700 }}>
            အိပ်ခန်း • Bedroom
          </div>
          <button
            type="button"
            onClick={() => onDeviceClick('bedroom', 'ac')}
            style={{
              fontSize: '11px',
              padding: '5px 8px',
              borderRadius: '6px',
              border: '1px solid #334155',
              background: state.bedroom.acOn ? '#0284c7' : '#1e293b',
              color: '#f8fafc',
              cursor: 'pointer',
            }}
          >
            AC: {state.bedroom.acOn ? `${state.bedroom.acTemp}°C` : 'OFF'}
          </button>
          <button
            type="button"
            onClick={() => onDeviceClick('bedroom', 'window')}
            style={{
              fontSize: '11px',
              padding: '5px 8px',
              borderRadius: '6px',
              border: '1px solid #334155',
              background: state.bedroom.windowOpen ? '#b45309' : '#1e293b',
              color: '#f8fafc',
              cursor: 'pointer',
            }}
          >
            Window: {state.bedroom.windowOpen ? 'OPEN' : 'CLOSED'}
          </button>
        </div>

        <div
          style={{
            background: '#111827',
            border: '1px solid #1e293b',
            borderRadius: '10px',
            padding: '10px',
            display: 'flex',
            flexDirection: 'column',
            gap: '6px',
          }}
        >
          <div style={{ fontSize: '12px', fontWeight: 700 }}>
            မီးဖိုချောင် • Kitchen
          </div>
          <button
            type="button"
            onClick={() => onDeviceClick('kitchen', 'kettle')}
            style={{
              fontSize: '11px',
              padding: '5px 8px',
              borderRadius: '6px',
              border: '1px solid #334155',
              background: state.kitchen.kettleOn ? '#c2410c' : '#1e293b',
              color: '#f8fafc',
              cursor: 'pointer',
            }}
          >
            Kettle: {state.kitchen.kettleOn ? 'ON' : 'OFF'}
          </button>
          <button
            type="button"
            onClick={() => onDeviceClick('kitchen', 'smoke')}
            style={{
              fontSize: '11px',
              padding: '5px 8px',
              borderRadius: '6px',
              border: '1px solid #334155',
              background: state.kitchen.smokeDetected ? '#b91c1c' : '#1e293b',
              color: '#f8fafc',
              cursor: 'pointer',
            }}
          >
            Smoke: {state.kitchen.smokeDetected ? 'ALERT' : 'CLEAR'}
          </button>
        </div>
      </div>
    </div>
  );
}

export function SmartHomeScene({
  state,
  cameraPreset,
  lastResult,
  isWhatIfMode,
  onDeviceClick,
}: SmartHomeSceneProps) {
  const [webglAvailable, setWebglAvailable] = useState<boolean>(true);

  useEffect(() => {
    setWebglAvailable(detectWebGLSupport());
  }, []);

  const isEmergency =
    state.kitchen.smokeDetected || state.kitchen.waterLeakDetected;

  const fallback = (
    <WebGLFallback state={state} onDeviceClick={onDeviceClick} />
  );

  const frameBoxShadow = isEmergency
    ? 'inset 0 0 0 2px rgba(239, 68, 68, 0.72), inset 0 0 36px rgba(239, 68, 68, 0.2)'
    : isWhatIfMode
      ? 'inset 0 0 0 2px rgba(168, 85, 247, 0.75), inset 0 0 36px rgba(139, 92, 246, 0.22)'
      : 'none';

  return (
    <div
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        minHeight: '360px',
        background: '#0b1120',
        overflow: 'hidden',
      }}
    >
      {webglAvailable ? (
        <SceneErrorBoundary fallback={fallback}>
          <Canvas
            shadows
            dpr={[1, 2]}
            camera={{ position: [8.6, 9.0, 10.4], fov: 40, near: 0.1, far: 80 }}
            gl={{ antialias: true, powerPreference: 'high-performance' }}
          >
            <SceneAtmosphere
              isEmergency={isEmergency}
              isWhatIfMode={isWhatIfMode}
            />
            <CameraRig preset={cameraPreset} />
            <RoomDevices
              state={state}
              lastResult={lastResult}
              isWhatIfMode={isWhatIfMode}
              onDeviceClick={onDeviceClick}
            />
          </Canvas>
        </SceneErrorBoundary>
      ) : (
        fallback
      )}

      {/* Subtle violet What-If or red Emergency viewport border cue */}
      {(isWhatIfMode || isEmergency) && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            pointerEvents: 'none',
            boxShadow: frameBoxShadow,
            transition: 'box-shadow 0.3s ease',
          }}
        />
      )}
    </div>
  );
}
