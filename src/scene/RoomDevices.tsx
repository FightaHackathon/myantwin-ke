import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import type {
  InferenceResult,
  PowerMode,
  RoomId,
  SmartHomeState,
  TargetDevice,
} from '../types/smartHome';

export interface RoomDevicesProps {
  state: SmartHomeState;
  lastResult: InferenceResult | null;
  isWhatIfMode: boolean;
  onDeviceClick: (room: RoomId, device: TargetDevice) => void;
}

const POWER_MODE_COLOR: Record<PowerMode, string> = {
  grid: '#38bdf8',
  inverter: '#f59e0b',
  solar_backup: '#10b981',
};

const POWER_MODE_LABEL: Record<PowerMode, string> = {
  grid: 'GRID',
  inverter: 'INVERTER',
  solar_backup: 'SOLAR',
};

function useHoverPointer() {
  const [hovered, setHovered] = useState(false);

  useEffect(() => {
    if (hovered) {
      document.body.style.cursor = 'pointer';
      return () => {
        document.body.style.cursor = 'auto';
      };
    }
    return undefined;
  }, [hovered]);

  const bind = {
    onPointerOver: (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation();
      setHovered(true);
    },
    onPointerOut: (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation();
      setHovered(false);
    },
  };

  return { hovered, bind };
}

/** Pulsing amber wireframe warning outline when a device action is BLOCKED by Prolog rules */
function BlockedWarningOutline({
  size,
  active,
  position = [0, 0, 0],
}: {
  size: [number, number, number];
  active: boolean;
  position?: [number, number, number];
}) {
  const matRef = useRef<THREE.MeshBasicMaterial>(null);
  const groupRef = useRef<THREE.Group>(null);

  useFrame(({ clock }) => {
    if (!active) return;
    const t = clock.getElapsedTime();
    const pulse = 0.5 + 0.5 * Math.sin(t * 7.5);
    if (matRef.current) {
      matRef.current.opacity = 0.35 + pulse * 0.65;
    }
    if (groupRef.current) {
      const s = 1 + pulse * 0.045;
      groupRef.current.scale.set(s, s, s);
    }
  });

  if (!active) return null;

  return (
    <group ref={groupRef} position={position}>
      <mesh>
        <boxGeometry args={size} />
        <meshBasicMaterial
          ref={matRef}
          color="#f59e0b"
          wireframe
          transparent
          opacity={0.85}
        />
      </mesh>
    </group>
  );
}

/** Animated drifting cool-cyan air ribbons emitted by an active AC unit */
function AcAirRibbons({ active }: { active: boolean }) {
  const ribbonsRef = useRef<Array<THREE.Mesh | null>>([]);
  const offsets = useMemo(() => [0, 0.25, 0.5, 0.75], []);
  const xPos = useMemo(() => [-0.42, -0.14, 0.14, 0.42], []);

  useFrame(({ clock }) => {
    if (!active) return;
    const t = clock.getElapsedTime();
    ribbonsRef.current.forEach((mesh, idx) => {
      if (!mesh) return;
      const phase = (t * 0.85 + offsets[idx]) % 1;
      mesh.position.z = 0.16 + phase * 1.15;
      mesh.position.y = -0.1 - phase * 0.48 + Math.sin(phase * Math.PI * 2) * 0.03;
      const scaleX = 0.75 + phase * 0.4;
      mesh.scale.set(scaleX, 1, 0.8 + Math.sin(phase * Math.PI) * 0.45);
      const mat = mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = Math.sin(phase * Math.PI) * 0.62;
    });
  });

  if (!active) return null;

  return (
    <group>
      {xPos.map((x, i) => (
        <mesh
          key={i}
          ref={(el) => {
            ribbonsRef.current[i] = el;
          }}
          position={[x, -0.14, 0.25]}
          rotation={[0.42, 0, 0]}
        >
          <boxGeometry args={[0.14, 0.018, 0.34]} />
          <meshBasicMaterial
            color="#38bdf8"
            transparent
            opacity={0.5}
            depthWrite={false}
          />
        </mesh>
      ))}
    </group>
  );
}

/** Wall-mounted modern split AC unit */
function SplitAcUnit({
  position,
  acOn,
  acTemp,
  blocked,
  onClick,
}: {
  position: [number, number, number];
  acOn: boolean;
  acTemp: number;
  blocked: boolean;
  onClick: () => void;
}) {
  const { hovered, bind } = useHoverPointer();
  const louverRef = useRef<THREE.Mesh>(null);

  useFrame((_, delta) => {
    if (!louverRef.current) return;
    const targetRot = acOn ? 0.55 : 0.0;
    louverRef.current.rotation.x = THREE.MathUtils.lerp(
      louverRef.current.rotation.x,
      targetRot,
      Math.min(delta * 6, 1),
    );
  });

  return (
    <group
      position={position}
      {...bind}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
    >
      {/* Main casing */}
      <mesh castShadow receiveShadow>
        <boxGeometry args={[1.38, 0.34, 0.26]} />
        <meshStandardMaterial
          color={hovered ? '#f8fafc' : '#e2e8f0'}
          roughness={0.35}
          metalness={0.12}
          emissive={blocked ? '#f59e0b' : hovered ? '#38bdf8' : '#000000'}
          emissiveIntensity={blocked ? 0.22 : hovered ? 0.14 : 0}
        />
      </mesh>

      {/* Dark recessed vent slot */}
      <mesh position={[0, -0.09, 0.125]}>
        <boxGeometry args={[1.18, 0.075, 0.02]} />
        <meshStandardMaterial color="#0f172a" roughness={0.6} />
      </mesh>

      {/* Animated louver blade */}
      <mesh ref={louverRef} position={[0, -0.12, 0.135]}>
        <boxGeometry args={[1.16, 0.025, 0.07]} />
        <meshStandardMaterial color="#cbd5e1" roughness={0.3} />
      </mesh>

      {/* Digital LED indicator strip */}
      <mesh position={[0.45, 0.05, 0.134]}>
        <boxGeometry args={[0.24, 0.055, 0.01]} />
        <meshStandardMaterial
          color={blocked ? '#f59e0b' : acOn ? '#38bdf8' : '#334155'}
          emissive={blocked ? '#f59e0b' : acOn ? '#38bdf8' : '#000000'}
          emissiveIntensity={blocked ? 1.8 : acOn ? 1.6 : 0}
        />
      </mesh>

      {/* Tiny power dot */}
      <mesh position={[-0.56, 0.05, 0.134]}>
        <sphereGeometry args={[0.022, 12, 12]} />
        <meshStandardMaterial
          color={blocked ? '#f59e0b' : acOn ? '#22d3ee' : '#475569'}
          emissive={blocked ? '#f59e0b' : acOn ? '#22d3ee' : '#000000'}
          emissiveIntensity={blocked || acOn ? 2.0 : 0}
        />
      </mesh>

      {/* Compact temperature micro-tag when ON */}
      {acOn && (
        <Html position={[0.48, 0.24, 0.16]} center distanceFactor={14}>
          <div
            style={{
              pointerEvents: 'none',
              padding: '1px 6px',
              borderRadius: '999px',
              background: 'rgba(15, 23, 42, 0.85)',
              border: '1px solid rgba(56, 189, 248, 0.65)',
              color: '#7dd3fc',
              fontSize: '10px',
              fontWeight: 700,
              fontFamily: "'Inter', system-ui, sans-serif",
              whiteSpace: 'nowrap',
            }}
          >
            {acTemp}°C
          </div>
        </Html>
      )}

      <AcAirRibbons active={acOn} />
      <BlockedWarningOutline size={[1.56, 0.5, 0.42]} active={blocked} />
    </group>
  );
}

/** Soft breathing floor ring indicating room occupancy */
function OccupancyFloorRing({
  position,
  occupied,
  radius = 0.85,
}: {
  position: [number, number, number];
  occupied: boolean;
  radius?: number;
}) {
  const matRef = useRef<THREE.MeshBasicMaterial>(null);

  useFrame(({ clock }) => {
    if (!occupied || !matRef.current) return;
    const pulse = 0.5 + 0.5 * Math.sin(clock.getElapsedTime() * 2.4);
    matRef.current.opacity = 0.18 + pulse * 0.24;
  });

  if (!occupied) return null;

  return (
    <mesh position={position} rotation={[-Math.PI / 2, 0, 0]}>
      <ringGeometry args={[radius * 0.86, radius, 40]} />
      <meshBasicMaterial
        ref={matRef}
        color="#38bdf8"
        transparent
        opacity={0.32}
        depthWrite={false}
      />
    </mesh>
  );
}

/** Clickable Balcony Sliding Glass Door on Living Room left wall */
function BalconySlidingDoor({
  isOpen,
  blocked,
  onClick,
}: {
  isOpen: boolean;
  blocked: boolean;
  onClick: () => void;
}) {
  const { hovered, bind } = useHoverPointer();
  const slidingLeafRef = useRef<THREE.Group>(null);

  useFrame((_, delta) => {
    if (!slidingLeafRef.current) return;
    const targetZ = isOpen ? 0.46 : -0.58;
    slidingLeafRef.current.position.z = THREE.MathUtils.lerp(
      slidingLeafRef.current.position.z,
      targetZ,
      Math.min(delta * 5.5, 1),
    );
  });

  return (
    <group
      position={[-5.18, 0, 1.55]}
      {...bind}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
    >
      {/* Top & bottom aluminum track frame */}
      <mesh position={[0, 2.18, 0]} castShadow>
        <boxGeometry args={[0.18, 0.09, 2.48]} />
        <meshStandardMaterial color="#1e293b" roughness={0.4} metalness={0.5} />
      </mesh>
      <mesh position={[0, 0.04, 0]}>
        <boxGeometry args={[0.2, 0.08, 2.48]} />
        <meshStandardMaterial color="#334155" roughness={0.5} metalness={0.4} />
      </mesh>
      {/* Side jambs */}
      <mesh position={[0, 1.11, -1.2]}>
        <boxGeometry args={[0.18, 2.16, 0.08]} />
        <meshStandardMaterial color="#1e293b" roughness={0.4} metalness={0.5} />
      </mesh>
      <mesh position={[0, 1.11, 1.2]}>
        <boxGeometry args={[0.18, 2.16, 0.08]} />
        <meshStandardMaterial color="#1e293b" roughness={0.4} metalness={0.5} />
      </mesh>

      {/* Fixed glass panel (front half) */}
      <group position={[-0.03, 1.11, 0.58]}>
        <mesh>
          <boxGeometry args={[0.04, 2.02, 1.16]} />
          <meshStandardMaterial
            color="#93c5fd"
            transparent
            opacity={0.28}
            roughness={0.1}
            metalness={0.25}
          />
        </mesh>
        {/* Frame edges */}
        <mesh position={[0, 0, -0.57]}>
          <boxGeometry args={[0.06, 2.06, 0.05]} />
          <meshStandardMaterial color="#334155" metalness={0.5} roughness={0.35} />
        </mesh>
      </group>

      {/* Animated sliding glass panel */}
      <group ref={slidingLeafRef} position={[0.035, 1.11, -0.58]}>
        <mesh>
          <boxGeometry args={[0.04, 2.02, 1.16]} />
          <meshStandardMaterial
            color={hovered ? '#bae6fd' : isOpen ? '#fde68a' : '#7dd3fc'}
            transparent
            opacity={hovered ? 0.45 : 0.34}
            roughness={0.1}
            metalness={0.25}
            emissive={hovered ? '#38bdf8' : isOpen ? '#f59e0b' : '#000000'}
            emissiveIntensity={hovered ? 0.25 : isOpen ? 0.14 : 0}
          />
        </mesh>
        {/* Sliding leaf perimeter stiles */}
        <mesh position={[0, 0, 0.57]}>
          <boxGeometry args={[0.065, 2.06, 0.055]} />
          <meshStandardMaterial color="#475569" metalness={0.5} roughness={0.35} />
        </mesh>
        <mesh position={[0, 0, -0.57]}>
          <boxGeometry args={[0.065, 2.06, 0.055]} />
          <meshStandardMaterial color="#475569" metalness={0.5} roughness={0.35} />
        </mesh>
        {/* Metallic door handle */}
        <mesh position={[0.06, -0.05, 0.45]}>
          <boxGeometry args={[0.035, 0.34, 0.035]} />
          <meshStandardMaterial color="#e2e8f0" metalness={0.8} roughness={0.2} />
        </mesh>
      </group>

      {/* Open-threshold amber warning strip when balcony door is open */}
      {isOpen && (
        <mesh position={[0.08, 0.09, -0.55]}>
          <boxGeometry args={[0.08, 0.02, 1.05]} />
          <meshStandardMaterial
            color="#f59e0b"
            emissive="#f59e0b"
            emissiveIntensity={1.2}
          />
        </mesh>
      )}

      {/* Exterior small balcony deck + glass balustrade */}
      <mesh position={[-0.48, 0.02, 0]} receiveShadow>
        <boxGeometry args={[0.92, 0.08, 2.8]} />
        <meshStandardMaterial color="#334155" roughness={0.75} />
      </mesh>
      <mesh position={[-0.9, 0.52, 0]}>
        <boxGeometry args={[0.04, 0.92, 2.75]} />
        <meshStandardMaterial
          color="#94a3b8"
          transparent
          opacity={0.28}
          roughness={0.15}
          metalness={0.3}
        />
      </mesh>
      <mesh position={[-0.9, 0.98, 0]}>
        <boxGeometry args={[0.07, 0.05, 2.8]} />
        <meshStandardMaterial color="#475569" metalness={0.6} roughness={0.3} />
      </mesh>

      <BlockedWarningOutline
        size={[0.45, 2.26, 2.55]}
        position={[0, 1.13, 0]}
        active={blocked}
      />
    </group>
  );
}

/** Front Smart Lock Door on Living Room front entrance */
function FrontSmartLockDoor({
  locked,
  emergencyUnlocked,
  blocked,
  onClick,
}: {
  locked: boolean;
  emergencyUnlocked: boolean;
  blocked: boolean;
  onClick: () => void;
}) {
  const { hovered, bind } = useHoverPointer();
  const doorPivotRef = useRef<THREE.Group>(null);
  const beaconMatRef = useRef<THREE.MeshStandardMaterial>(null);

  useFrame(({ clock }, delta) => {
    if (doorPivotRef.current) {
      const targetAngle = emergencyUnlocked ? -0.78 : locked ? 0 : -0.32;
      doorPivotRef.current.rotation.y = THREE.MathUtils.lerp(
        doorPivotRef.current.rotation.y,
        targetAngle,
        Math.min(delta * 5.5, 1),
      );
    }
    if (beaconMatRef.current) {
      if (emergencyUnlocked) {
        const pulse = 0.5 + 0.5 * Math.sin(clock.getElapsedTime() * 8.0);
        beaconMatRef.current.emissiveIntensity = 1.0 + pulse * 2.2;
      } else {
        beaconMatRef.current.emissiveIntensity = 1.4;
      }
    }
  });

  const lockColor = emergencyUnlocked
    ? '#34d399'
    : locked
      ? '#10b981'
      : '#f59e0b';

  return (
    <group
      position={[-4.05, 0, 3.74]}
      {...bind}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
    >
      {/* Door frame posts & header (architectural low-profile cutaway portal) */}
      <mesh position={[-0.58, 0.92, 0]} castShadow>
        <boxGeometry args={[0.1, 1.84, 0.16]} />
        <meshStandardMaterial color="#1e293b" roughness={0.45} />
      </mesh>
      <mesh position={[0.58, 0.92, 0]} castShadow>
        <boxGeometry args={[0.1, 1.84, 0.16]} />
        <meshStandardMaterial color="#1e293b" roughness={0.45} />
      </mesh>
      <mesh position={[0, 1.86, 0]} castShadow>
        <boxGeometry args={[1.26, 0.1, 0.18]} />
        <meshStandardMaterial color="#1e293b" roughness={0.45} />
      </mesh>

      {/* Top status bar on lintel */}
      <mesh position={[0, 1.94, 0.05]}>
        <boxGeometry args={[0.56, 0.055, 0.05]} />
        <meshStandardMaterial
          ref={beaconMatRef}
          color={lockColor}
          emissive={lockColor}
          emissiveIntensity={1.5}
        />
      </mesh>

      {/* Hinged door leaf */}
      <group ref={doorPivotRef} position={[-0.52, 0, 0]}>
        <mesh position={[0.52, 0.91, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.02, 1.78, 0.075]} />
          <meshStandardMaterial
            color={hovered ? '#7c553b' : '#63412c'}
            roughness={0.62}
            metalness={0.05}
            emissive={hovered ? '#38bdf8' : '#000000'}
            emissiveIntensity={hovered ? 0.12 : 0}
          />
        </mesh>

        {/* Smart keypad lock escutcheon (both sides) */}
        <mesh position={[0.88, 0.92, 0.05]}>
          <boxGeometry args={[0.11, 0.24, 0.04]} />
          <meshStandardMaterial color="#0f172a" roughness={0.3} metalness={0.6} />
        </mesh>
        <mesh position={[0.88, 0.97, 0.075]}>
          <boxGeometry args={[0.065, 0.065, 0.012]} />
          <meshStandardMaterial
            color={lockColor}
            emissive={lockColor}
            emissiveIntensity={1.8}
          />
        </mesh>
        {/* Lever handle */}
        <mesh position={[0.83, 0.86, 0.085]}>
          <boxGeometry args={[0.14, 0.03, 0.03]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.85} roughness={0.2} />
        </mesh>
      </group>

      {emergencyUnlocked && (
        <pointLight
          position={[0, 1.9, 0.35]}
          color="#34d399"
          intensity={1.5}
          distance={3.2}
        />
      )}

      <BlockedWarningOutline
        size={[1.38, 2.02, 0.36]}
        position={[0, 1.0, 0]}
        active={blocked}
      />
    </group>
  );
}

/** Living Room Tripod Floor Smart Lamp */
function LivingRoomLamp({
  lightOn,
  lightLevel,
  blocked,
  onClick,
}: {
  lightOn: boolean;
  lightLevel: number;
  blocked: boolean;
  onClick: () => void;
}) {
  const { hovered, bind } = useHoverPointer();
  const level = lightOn ? Math.max(0.15, lightLevel / 100) : 0;

  return (
    <group
      position={[-4.35, 0, 2.85]}
      {...bind}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
    >
      {/* Base */}
      <mesh position={[0, 0.03, 0]} castShadow>
        <cylinderGeometry args={[0.22, 0.24, 0.05, 20]} />
        <meshStandardMaterial color="#1e293b" metalness={0.5} roughness={0.4} />
      </mesh>
      {/* Pole */}
      <mesh position={[0, 0.78, 0]} castShadow>
        <cylinderGeometry args={[0.025, 0.03, 1.5, 12]} />
        <meshStandardMaterial color="#334155" metalness={0.7} roughness={0.25} />
      </mesh>
      {/* Lampshade */}
      <mesh position={[0, 1.54, 0]} castShadow>
        <cylinderGeometry args={[0.18, 0.28, 0.36, 24, 1, false]} />
        <meshStandardMaterial
          color={lightOn ? '#fef3c7' : hovered ? '#cbd5e1' : '#94a3b8'}
          emissive={lightOn ? '#fbbf24' : hovered ? '#38bdf8' : '#000000'}
          emissiveIntensity={lightOn ? 1.15 * level : hovered ? 0.2 : 0}
          roughness={0.6}
        />
      </mesh>

      {lightOn && (
        <pointLight
          position={[0, 1.48, 0]}
          color="#fde68a"
          intensity={2.4 * level}
          distance={6.0}
          decay={1.8}
        />
      )}

      <BlockedWarningOutline
        size={[0.68, 1.78, 0.68]}
        position={[0, 0.9, 0]}
        active={blocked}
      />
    </group>
  );
}

/** Smart TV on media console in Living Room */
function SmartTvUnit({
  tvOn,
  blocked,
  onClick,
}: {
  tvOn: boolean;
  blocked: boolean;
  onClick: () => void;
}) {
  const { hovered, bind } = useHoverPointer();
  const screenMatRef = useRef<THREE.MeshStandardMaterial>(null);

  useFrame(({ clock }) => {
    if (!tvOn || !screenMatRef.current) return;
    const flicker = 0.88 + 0.12 * Math.sin(clock.getElapsedTime() * 3.2);
    screenMatRef.current.emissiveIntensity = 1.25 * flicker;
  });

  return (
    <group
      position={[-2.5, 0, -0.14]}
      {...bind}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
    >
      {/* Low walnut media console */}
      <mesh position={[0, 0.24, 0.14]} castShadow receiveShadow>
        <boxGeometry args={[2.15, 0.44, 0.44]} />
        <meshStandardMaterial color="#4a3728" roughness={0.65} />
      </mesh>
      {/* Console dark top accents */}
      <mesh position={[0, 0.47, 0.14]}>
        <boxGeometry args={[2.18, 0.03, 0.46]} />
        <meshStandardMaterial color="#1e293b" roughness={0.4} metalness={0.2} />
      </mesh>

      {/* Wall-mounted TV bezel */}
      <mesh position={[0, 1.1, 0.02]} castShadow>
        <boxGeometry args={[1.68, 0.94, 0.06]} />
        <meshStandardMaterial
          color={hovered ? '#1e293b' : '#0f172a'}
          roughness={0.3}
          metalness={0.5}
        />
      </mesh>
      {/* TV Screen */}
      <mesh position={[0, 1.1, 0.055]}>
        <planeGeometry args={[1.56, 0.84]} />
        <meshStandardMaterial
          ref={screenMatRef}
          color={tvOn ? '#38bdf8' : '#090d16'}
          emissive={tvOn ? '#0284c7' : hovered ? '#1e3a5f' : '#000000'}
          emissiveIntensity={tvOn ? 1.25 : hovered ? 0.35 : 0}
          roughness={0.18}
          metalness={0.2}
        />
      </mesh>
      {/* Stylized abstract UI bars on screen when ON */}
      {tvOn && (
        <group position={[0, 1.1, 0.06]}>
          <mesh position={[-0.36, 0.12, 0]}>
            <planeGeometry args={[0.62, 0.28]} />
            <meshBasicMaterial color="#7dd3fc" transparent opacity={0.75} />
          </mesh>
          <mesh position={[0.36, 0.12, 0]}>
            <planeGeometry args={[0.56, 0.28]} />
            <meshBasicMaterial color="#bae6fd" transparent opacity={0.55} />
          </mesh>
          <mesh position={[0, -0.2, 0]}>
            <planeGeometry args={[1.34, 0.14]} />
            <meshBasicMaterial color="#38bdf8" transparent opacity={0.65} />
          </mesh>
        </group>
      )}
      {tvOn && (
        <pointLight
          position={[0, 1.1, 0.55]}
          color="#38bdf8"
          intensity={1.3}
          distance={3.6}
          decay={2}
        />
      )}

      <BlockedWarningOutline
        size={[1.82, 1.08, 0.25]}
        position={[0, 1.1, 0.04]}
        active={blocked}
      />
    </group>
  );
}

/** Bedroom Tilt/Slide Window on right exterior wall */
function BedroomWindow({
  isOpen,
  blocked,
  onClick,
}: {
  isOpen: boolean;
  blocked: boolean;
  onClick: () => void;
}) {
  const { hovered, bind } = useHoverPointer();
  const sashPivotRef = useRef<THREE.Group>(null);

  useFrame((_, delta) => {
    if (!sashPivotRef.current) return;
    // Smooth outward tilt-open around top hinge
    const targetRotZ = isOpen ? 0.52 : 0;
    sashPivotRef.current.rotation.z = THREE.MathUtils.lerp(
      sashPivotRef.current.rotation.z,
      targetRotZ,
      Math.min(delta * 5.5, 1),
    );
  });

  return (
    <group
      position={[5.18, 1.38, 1.65]}
      {...bind}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
    >
      {/* Window outer frame */}
      <mesh position={[0, 0.62, 0]}>
        <boxGeometry args={[0.18, 0.08, 1.78]} />
        <meshStandardMaterial color="#1e293b" roughness={0.4} metalness={0.45} />
      </mesh>
      <mesh position={[0, -0.62, 0]}>
        <boxGeometry args={[0.22, 0.08, 1.82]} />
        <meshStandardMaterial color="#334155" roughness={0.45} metalness={0.4} />
      </mesh>
      <mesh position={[0, 0, -0.86]}>
        <boxGeometry args={[0.18, 1.24, 0.08]} />
        <meshStandardMaterial color="#1e293b" roughness={0.4} metalness={0.45} />
      </mesh>
      <mesh position={[0, 0, 0.86]}>
        <boxGeometry args={[0.18, 1.24, 0.08]} />
        <meshStandardMaterial color="#1e293b" roughness={0.4} metalness={0.45} />
      </mesh>

      {/* Top-hinged glass sash that tilts outward smoothly */}
      <group ref={sashPivotRef} position={[0, 0.58, 0]}>
        <mesh position={[0, -0.58, 0]}>
          <boxGeometry args={[0.04, 1.12, 1.62]} />
          <meshStandardMaterial
            color={hovered ? '#bae6fd' : isOpen ? '#fde68a' : '#7dd3fc'}
            transparent
            opacity={hovered ? 0.48 : 0.34}
            roughness={0.12}
            metalness={0.2}
            emissive={hovered ? '#38bdf8' : isOpen ? '#f59e0b' : '#000000'}
            emissiveIntensity={hovered ? 0.25 : isOpen ? 0.16 : 0}
          />
        </mesh>
        {/* Center mullion */}
        <mesh position={[0, -0.58, 0]}>
          <boxGeometry args={[0.065, 1.14, 0.05]} />
          <meshStandardMaterial color="#475569" metalness={0.5} roughness={0.35} />
        </mesh>
        {/* Bottom sash rail & handle */}
        <mesh position={[0, -1.12, 0]}>
          <boxGeometry args={[0.07, 0.06, 1.64]} />
          <meshStandardMaterial color="#475569" metalness={0.5} roughness={0.35} />
        </mesh>
      </group>

      {isOpen && (
        <mesh position={[-0.08, -0.56, 0]}>
          <boxGeometry args={[0.06, 0.03, 1.5]} />
          <meshStandardMaterial
            color="#f59e0b"
            emissive="#f59e0b"
            emissiveIntensity={1.2}
          />
        </mesh>
      )}

      <BlockedWarningOutline size={[0.42, 1.44, 1.95]} active={blocked} />
    </group>
  );
}

/** Bedroom Nightstand + Smart Bedside Lamp */
function BedroomLamp({
  lightOn,
  lightLevel,
  blocked,
  onClick,
}: {
  lightOn: boolean;
  lightLevel: number;
  blocked: boolean;
  onClick: () => void;
}) {
  const { hovered, bind } = useHoverPointer();
  const level = lightOn ? Math.max(0.15, lightLevel / 100) : 0;

  return (
    <group
      position={[4.25, 0, 0.35]}
      {...bind}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
    >
      {/* Nightstand */}
      <mesh position={[0, 0.26, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.58, 0.52, 0.52]} />
        <meshStandardMaterial color="#4a3728" roughness={0.65} />
      </mesh>
      {/* Lamp base */}
      <mesh position={[0, 0.56, 0]} castShadow>
        <cylinderGeometry args={[0.1, 0.12, 0.08, 16]} />
        <meshStandardMaterial color="#1e293b" metalness={0.55} roughness={0.35} />
      </mesh>
      {/* Glowing glass globe */}
      <mesh position={[0, 0.74, 0]} castShadow>
        <sphereGeometry args={[0.15, 20, 20]} />
        <meshStandardMaterial
          color={lightOn ? '#fef3c7' : hovered ? '#cbd5e1' : '#94a3b8'}
          emissive={lightOn ? '#fbbf24' : hovered ? '#38bdf8' : '#000000'}
          emissiveIntensity={lightOn ? 1.35 * level : hovered ? 0.22 : 0}
          roughness={0.35}
        />
      </mesh>

      {lightOn && (
        <pointLight
          position={[0, 0.85, 0]}
          color="#fde68a"
          intensity={2.2 * level}
          distance={5.5}
          decay={1.8}
        />
      )}

      <BlockedWarningOutline
        size={[0.72, 0.95, 0.68]}
        position={[0, 0.48, 0]}
        active={blocked}
      />
    </group>
  );
}

/** Kitchen Electric Kettle with glowing orange coil + rising steam puffs */
function ElectricKettle({
  kettleOn,
  blocked,
  onClick,
}: {
  kettleOn: boolean;
  blocked: boolean;
  onClick: () => void;
}) {
  const { hovered, bind } = useHoverPointer();
  const steamRefs = useRef<Array<THREE.Mesh | null>>([]);
  const phases = useMemo(() => [0, 0.25, 0.5, 0.75], []);

  useFrame(({ clock }) => {
    if (!kettleOn) return;
    const t = clock.getElapsedTime();
    steamRefs.current.forEach((mesh, idx) => {
      if (!mesh) return;
      const p = (t * 0.9 + phases[idx]) % 1;
      mesh.position.y = 0.44 + p * 0.68;
      mesh.position.x = Math.sin(t * 2.5 + idx * 1.7) * 0.055 * p;
      mesh.position.z = Math.cos(t * 2.1 + idx) * 0.04 * p;
      const s = 0.55 + p * 1.25;
      mesh.scale.set(s, s, s);
      const mat = mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = Math.sin(p * Math.PI) * 0.55;
    });
  });

  return (
    <group
      position={[-2.55, 0.9, -3.26]}
      {...bind}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
    >
      {/* Power base pad */}
      <mesh position={[0, 0.025, 0]} castShadow>
        <cylinderGeometry args={[0.17, 0.18, 0.05, 20]} />
        <meshStandardMaterial color="#0f172a" roughness={0.4} metalness={0.5} />
      </mesh>
      {/* Glowing orange heating coil ring */}
      <mesh position={[0, 0.055, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.155, 0.018, 10, 24]} />
        <meshStandardMaterial
          color={kettleOn ? '#fb923c' : '#334155'}
          emissive={kettleOn ? '#f97316' : '#000000'}
          emissiveIntensity={kettleOn ? 2.4 : 0}
        />
      </mesh>
      {/* Kettle body */}
      <mesh position={[0, 0.23, 0]} castShadow>
        <cylinderGeometry args={[0.125, 0.155, 0.34, 22]} />
        <meshStandardMaterial
          color={hovered ? '#e2e8f0' : '#cbd5e1'}
          roughness={0.25}
          metalness={0.72}
          emissive={kettleOn ? '#ea580c' : hovered ? '#38bdf8' : '#000000'}
          emissiveIntensity={kettleOn ? 0.25 : hovered ? 0.15 : 0}
        />
      </mesh>
      {/* Lid */}
      <mesh position={[0, 0.41, 0]}>
        <cylinderGeometry args={[0.11, 0.125, 0.04, 20]} />
        <meshStandardMaterial color="#1e293b" roughness={0.4} />
      </mesh>
      {/* Handle */}
      <mesh position={[0.16, 0.24, 0]}>
        <boxGeometry args={[0.04, 0.22, 0.045]} />
        <meshStandardMaterial color="#1e293b" roughness={0.5} />
      </mesh>
      {/* Spout */}
      <mesh position={[-0.14, 0.32, 0]} rotation={[0, 0, 0.55]}>
        <coneGeometry args={[0.04, 0.12, 10]} />
        <meshStandardMaterial color="#cbd5e1" metalness={0.7} roughness={0.25} />
      </mesh>

      {/* Rising steam puffs */}
      {kettleOn && (
        <>
          <pointLight
            position={[0, 0.15, 0.12]}
            color="#fb923c"
            intensity={1.6}
            distance={2.4}
          />
          {phases.map((_, i) => (
            <mesh
              key={i}
              ref={(el) => {
                steamRefs.current[i] = el;
              }}
              position={[0, 0.46, 0]}
            >
              <sphereGeometry args={[0.075, 10, 10]} />
              <meshBasicMaterial
                color="#e2e8f0"
                transparent
                opacity={0.45}
                depthWrite={false}
              />
            </mesh>
          ))}
        </>
      )}

      <BlockedWarningOutline
        size={[0.48, 0.52, 0.48]}
        position={[0, 0.24, 0]}
        active={blocked}
      />
    </group>
  );
}

/** Kitchen Induction Stove with glowing red burner ring */
function InductionStove({
  stoveOn,
  blocked,
  onClick,
}: {
  stoveOn: boolean;
  blocked: boolean;
  onClick: () => void;
}) {
  const { hovered, bind } = useHoverPointer();
  const ringMatRef = useRef<THREE.MeshStandardMaterial>(null);

  useFrame(({ clock }) => {
    if (!stoveOn || !ringMatRef.current) return;
    const pulse = 0.85 + 0.15 * Math.sin(clock.getElapsedTime() * 5.0);
    ringMatRef.current.emissiveIntensity = 2.6 * pulse;
  });

  return (
    <group
      position={[0.0, 0.905, -3.26]}
      {...bind}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
    >
      {/* Black ceramic induction glass plate */}
      <mesh castShadow receiveShadow>
        <boxGeometry args={[1.18, 0.035, 0.64]} />
        <meshStandardMaterial
          color={hovered ? '#1e293b' : '#090d16'}
          roughness={0.18}
          metalness={0.45}
        />
      </mesh>

      {/* Main left burner ring (glowing red when ON) */}
      <mesh position={[-0.26, 0.022, 0.02]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.13, 0.2, 32]} />
        <meshStandardMaterial
          ref={ringMatRef}
          color={stoveOn ? '#ef4444' : '#334155'}
          emissive={stoveOn ? '#ef4444' : '#000000'}
          emissiveIntensity={stoveOn ? 2.6 : 0}
        />
      </mesh>

      {/* Secondary right burner ring */}
      <mesh position={[0.28, 0.022, 0.02]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.1, 0.15, 28]} />
        <meshStandardMaterial
          color={stoveOn ? '#f97316' : '#334155'}
          emissive={stoveOn ? '#dc2626' : '#000000'}
          emissiveIntensity={stoveOn ? 1.5 : 0}
        />
      </mesh>

      {/* Stylized cooking pot resting on main burner */}
      <mesh position={[-0.26, 0.13, 0.02]} castShadow>
        <cylinderGeometry args={[0.16, 0.15, 0.19, 22]} />
        <meshStandardMaterial
          color="#64748b"
          metalness={0.75}
          roughness={0.28}
          emissive={stoveOn ? '#991b1b' : '#000000'}
          emissiveIntensity={stoveOn ? 0.25 : 0}
        />
      </mesh>
      <mesh position={[-0.26, 0.23, 0.02]}>
        <cylinderGeometry args={[0.165, 0.165, 0.02, 22]} />
        <meshStandardMaterial color="#94a3b8" metalness={0.8} roughness={0.2} />
      </mesh>

      {stoveOn && (
        <pointLight
          position={[-0.1, 0.28, 0.08]}
          color="#ef4444"
          intensity={2.2}
          distance={3.0}
        />
      )}

      <BlockedWarningOutline
        size={[1.32, 0.36, 0.76]}
        position={[0, 0.14, 0]}
        active={blocked}
      />
    </group>
  );
}

/** Kitchen Range Ventilation Hood Fan with spinning blades */
function VentilationHoodFan({ ventFanOn }: { ventFanOn: boolean }) {
  const bladesRef = useRef<THREE.Group>(null);
  const speedRef = useRef<number>(0);

  useFrame((_, delta) => {
    const targetSpeed = ventFanOn ? 13.0 : 0.0;
    speedRef.current = THREE.MathUtils.lerp(
      speedRef.current,
      targetSpeed,
      Math.min(delta * 4, 1),
    );
    if (bladesRef.current) {
      bladesRef.current.rotation.y += speedRef.current * delta;
    }
  });

  return (
    <group position={[0.0, 2.02, -3.38]}>
      {/* Chimney duct */}
      <mesh position={[0, 0.32, -0.08]} castShadow>
        <boxGeometry args={[0.42, 0.56, 0.34]} />
        <meshStandardMaterial color="#64748b" metalness={0.72} roughness={0.28} />
      </mesh>
      {/* Hood canopy */}
      <mesh position={[0, -0.02, 0.06]} castShadow>
        <boxGeometry args={[1.28, 0.16, 0.68]} />
        <meshStandardMaterial color="#94a3b8" metalness={0.75} roughness={0.25} />
      </mesh>
      {/* Front status LED */}
      <mesh position={[0.45, -0.02, 0.405]}>
        <boxGeometry args={[0.16, 0.035, 0.01]} />
        <meshStandardMaterial
          color={ventFanOn ? '#10b981' : '#334155'}
          emissive={ventFanOn ? '#10b981' : '#000000'}
          emissiveIntensity={ventFanOn ? 2.0 : 0}
        />
      </mesh>
      {/* Spinning underside fan blades */}
      <group ref={bladesRef} position={[0, -0.115, 0.06]}>
        <mesh>
          <cylinderGeometry args={[0.06, 0.06, 0.03, 12]} />
          <meshStandardMaterial color="#1e293b" metalness={0.6} roughness={0.3} />
        </mesh>
        {[0, 1, 2, 3, 4].map((i) => {
          const angle = (i * Math.PI * 2) / 5;
          return (
            <mesh
              key={i}
              position={[Math.cos(angle) * 0.17, 0, Math.sin(angle) * 0.17]}
              rotation={[0.25, -angle, 0]}
            >
              <boxGeometry args={[0.22, 0.015, 0.075]} />
              <meshStandardMaterial
                color={ventFanOn ? '#38bdf8' : '#475569'}
                emissive={ventFanOn ? '#0284c7' : '#000000'}
                emissiveIntensity={ventFanOn ? 0.6 : 0}
                metalness={0.5}
                roughness={0.3}
              />
            </mesh>
          );
        })}
      </group>
    </group>
  );
}

/** Kitchen Suspended Linear LED Light */
function KitchenLightFixture({
  lightOn,
  lightLevel,
  blocked,
  onClick,
}: {
  lightOn: boolean;
  lightLevel: number;
  blocked: boolean;
  onClick: () => void;
}) {
  const { hovered, bind } = useHoverPointer();
  const level = lightOn ? Math.max(0.15, lightLevel / 100) : 0;

  return (
    <group
      position={[0.0, 2.38, -2.05]}
      {...bind}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
    >
      {/* Housing */}
      <mesh>
        <boxGeometry args={[2.1, 0.07, 0.16]} />
        <meshStandardMaterial
          color={hovered ? '#334155' : '#1e293b'}
          metalness={0.5}
          roughness={0.35}
        />
      </mesh>
      {/* LED diffuser bar */}
      <mesh position={[0, -0.04, 0]}>
        <boxGeometry args={[1.98, 0.025, 0.12]} />
        <meshStandardMaterial
          color={lightOn ? '#f8fafc' : '#475569'}
          emissive={lightOn ? '#fef3c7' : hovered ? '#38bdf8' : '#000000'}
          emissiveIntensity={lightOn ? 1.6 * level : hovered ? 0.25 : 0}
        />
      </mesh>

      {lightOn && (
        <pointLight
          position={[0, -0.22, 0]}
          color="#fffbeb"
          intensity={2.6 * level}
          distance={7.0}
          decay={1.8}
        />
      )}

      <BlockedWarningOutline size={[2.25, 0.24, 0.3]} active={blocked} />
    </group>
  );
}

/** Kitchen Smoke Sensor with pulsing red beacon + animated rising gray smoke particles */
function SmokeSensor({
  smokeDetected,
  onClick,
}: {
  smokeDetected: boolean;
  onClick: () => void;
}) {
  const { hovered, bind } = useHoverPointer();
  const beaconMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const beaconLightRef = useRef<THREE.PointLight>(null);
  const smokeRefs = useRef<Array<THREE.Mesh | null>>([]);
  const seeds = useMemo(
    () =>
      Array.from({ length: 12 }, (_, i) => ({
        phase: i / 12,
        xOff: ((i % 4) - 1.5) * 0.28,
        zOff: (Math.floor(i / 4) - 1) * 0.22,
        speed: 0.42 + (i % 3) * 0.12,
      })),
    [],
  );

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (beaconMatRef.current) {
      if (smokeDetected) {
        const pulse = 0.5 + 0.5 * Math.sin(t * 9.5);
        beaconMatRef.current.emissiveIntensity = 0.8 + pulse * 3.0;
      } else {
        beaconMatRef.current.emissiveIntensity = 0.9;
      }
    }
    if (beaconLightRef.current) {
      beaconLightRef.current.intensity = smokeDetected
        ? 1.2 + 2.2 * (0.5 + 0.5 * Math.sin(t * 9.5))
        : 0;
    }
    if (smokeDetected) {
      smokeRefs.current.forEach((mesh, idx) => {
        if (!mesh) return;
        const s = seeds[idx];
        const p = (t * s.speed + s.phase) % 1;
        mesh.position.y = -1.1 + p * 2.1;
        mesh.position.x = 1.2 + s.xOff + Math.sin(t * 1.6 + idx) * 0.22 * p;
        mesh.position.z = 0.42 + s.zOff + Math.cos(t * 1.3 + idx) * 0.18 * p;
        const scale = 0.5 + p * 1.65;
        mesh.scale.set(scale, scale * 0.85, scale);
        const mat = mesh.material as THREE.MeshBasicMaterial;
        mat.opacity = Math.sin(p * Math.PI) * 0.52;
      });
    }
  });

  return (
    <group
      position={[-1.4, 2.22, -3.66]}
      {...bind}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
    >
      {/* Sensor puck mounted on high back wall */}
      <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[0.16, 0.18, 0.08, 22]} />
        <meshStandardMaterial
          color={hovered ? '#f8fafc' : '#e2e8f0'}
          roughness={0.35}
          emissive={smokeDetected ? '#ef4444' : hovered ? '#38bdf8' : '#000000'}
          emissiveIntensity={smokeDetected ? 0.35 : hovered ? 0.18 : 0}
        />
      </mesh>
      {/* Status / alarm beacon ring */}
      <mesh position={[0, 0, 0.048]}>
        <torusGeometry args={[0.095, 0.022, 10, 24]} />
        <meshStandardMaterial
          ref={beaconMatRef}
          color={smokeDetected ? '#ef4444' : '#10b981'}
          emissive={smokeDetected ? '#ef4444' : '#10b981'}
          emissiveIntensity={smokeDetected ? 2.5 : 0.9}
        />
      </mesh>

      <pointLight
        ref={beaconLightRef}
        position={[0, 0, 0.25]}
        color="#ef4444"
        intensity={0}
        distance={5.5}
      />

      {/* Animated rising gray smoke particles above stove/kitchen */}
      {smokeDetected &&
        seeds.map((_, i) => (
          <mesh
            key={i}
            ref={(el) => {
              smokeRefs.current[i] = el;
            }}
            position={[1.2, -0.5, 0.4]}
          >
            <dodecahedronGeometry args={[0.18, 0]} />
            <meshBasicMaterial
              color="#94a3b8"
              transparent
              opacity={0.42}
              depthWrite={false}
            />
          </mesh>
        ))}
    </group>
  );
}

/** Kitchen Water-Leak Sensor with pulsing cyan/red floor puddle ripple */
function WaterLeakSensor({
  waterLeakDetected,
  onClick,
}: {
  waterLeakDetected: boolean;
  onClick: () => void;
}) {
  const { hovered, bind } = useHoverPointer();
  const rippleRefs = useRef<Array<THREE.Mesh | null>>([]);
  const ledMatRef = useRef<THREE.MeshStandardMaterial>(null);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (ledMatRef.current) {
      if (waterLeakDetected) {
        const pulse = 0.5 + 0.5 * Math.sin(t * 8.5);
        ledMatRef.current.emissiveIntensity = 1.0 + pulse * 2.5;
      } else {
        ledMatRef.current.emissiveIntensity = 0.9;
      }
    }
    if (waterLeakDetected) {
      rippleRefs.current.forEach((mesh, idx) => {
        if (!mesh) return;
        const p = (t * 0.72 + idx * 0.33) % 1;
        const s = 0.35 + p * 1.45;
        mesh.scale.set(s, s, 1);
        const mat = mesh.material as THREE.MeshBasicMaterial;
        mat.opacity = (1 - p) * 0.72;
      });
    }
  });

  return (
    <group
      position={[2.45, 0.02, -2.5]}
      {...bind}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
    >
      {/* Floor water-leak sensor puck */}
      <mesh position={[0, 0.035, 0]} castShadow>
        <cylinderGeometry args={[0.14, 0.16, 0.07, 20]} />
        <meshStandardMaterial
          color={hovered ? '#f8fafc' : '#cbd5e1'}
          roughness={0.35}
          metalness={0.2}
        />
      </mesh>
      {/* Top alarm LED */}
      <mesh position={[0, 0.075, 0]}>
        <cylinderGeometry args={[0.06, 0.06, 0.015, 16]} />
        <meshStandardMaterial
          ref={ledMatRef}
          color={waterLeakDetected ? '#ef4444' : '#38bdf8'}
          emissive={waterLeakDetected ? '#ef4444' : '#38bdf8'}
          emissiveIntensity={waterLeakDetected ? 2.5 : 0.9}
        />
      </mesh>

      {/* Puddle & expanding cyan/red ripples when leak is active */}
      {waterLeakDetected && (
        <>
          <mesh position={[0, 0.008, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[0.72, 32]} />
            <meshStandardMaterial
              color="#06b6d4"
              emissive="#0891b2"
              emissiveIntensity={0.65}
              transparent
              opacity={0.55}
              roughness={0.08}
              metalness={0.2}
            />
          </mesh>
          {[0, 1, 2].map((i) => (
            <mesh
              key={i}
              ref={(el) => {
                rippleRefs.current[i] = el;
              }}
              position={[0, 0.014, 0]}
              rotation={[-Math.PI / 2, 0, 0]}
            >
              <ringGeometry args={[0.55, 0.65, 36]} />
              <meshBasicMaterial
                color={i === 1 ? '#ef4444' : '#22d3ee'}
                transparent
                opacity={0.65}
                depthWrite={false}
              />
            </mesh>
          ))}
          <pointLight
            position={[0, 0.35, 0]}
            color="#22d3ee"
            intensity={1.6}
            distance={3.5}
          />
        </>
      )}
    </group>
  );
}

/** Smart Power Meter Box mounted on exterior Kitchen right wall */
function SmartPowerMeterBox({
  powerMode,
  onClick,
}: {
  powerMode: PowerMode;
  onClick: () => void;
}) {
  const { hovered, bind } = useHoverPointer();
  const accentColor = POWER_MODE_COLOR[powerMode];
  const pulseMatRef = useRef<THREE.MeshStandardMaterial>(null);

  useFrame(({ clock }) => {
    if (!pulseMatRef.current) return;
    const pulse = 0.65 + 0.35 * Math.sin(clock.getElapsedTime() * 3.8);
    pulseMatRef.current.emissiveIntensity = 1.4 * pulse;
  });

  return (
    <group
      position={[5.34, 1.45, -2.1]}
      {...bind}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
    >
      {/* Vertical electrical conduit pipes */}
      <mesh position={[0, -0.78, -0.14]}>
        <cylinderGeometry args={[0.028, 0.028, 1.2, 10]} />
        <meshStandardMaterial color="#475569" metalness={0.65} roughness={0.35} />
      </mesh>
      <mesh position={[0, -0.78, 0.14]}>
        <cylinderGeometry args={[0.028, 0.028, 1.2, 10]} />
        <meshStandardMaterial color="#475569" metalness={0.65} roughness={0.35} />
      </mesh>

      {/* Main NEMA meter enclosure */}
      <mesh castShadow receiveShadow>
        <boxGeometry args={[0.24, 0.72, 0.56]} />
        <meshStandardMaterial
          color={hovered ? '#334155' : '#1e293b'}
          roughness={0.35}
          metalness={0.5}
        />
      </mesh>

      {/* Color-coded glowing status bezel */}
      <mesh position={[0.125, 0.06, 0]}>
        <boxGeometry args={[0.02, 0.44, 0.44]} />
        <meshStandardMaterial
          ref={pulseMatRef}
          color={accentColor}
          emissive={accentColor}
          emissiveIntensity={1.4}
          roughness={0.2}
        />
      </mesh>

      {/* Recessed digital screen */}
      <mesh position={[0.138, 0.08, 0]}>
        <boxGeometry args={[0.015, 0.28, 0.34]} />
        <meshStandardMaterial color="#090d16" roughness={0.2} />
      </mesh>

      {/* Glowing telemetry bar inside screen */}
      <mesh position={[0.148, 0.08, 0]}>
        <boxGeometry args={[0.01, 0.07, 0.24]} />
        <meshStandardMaterial
          color={accentColor}
          emissive={accentColor}
          emissiveIntensity={2.1}
        />
      </mesh>

      {/* External glowing micro-badge */}
      <Html position={[0.22, 0.52, 0]} center distanceFactor={15}>
        <div
          style={{
            pointerEvents: 'none',
            padding: '2px 7px',
            borderRadius: '6px',
            background: 'rgba(15, 23, 42, 0.88)',
            border: `1px solid ${accentColor}`,
            color: accentColor,
            fontSize: '9px',
            fontWeight: 700,
            letterSpacing: '0.06em',
            fontFamily: "'Inter', system-ui, sans-serif",
            whiteSpace: 'nowrap',
            boxShadow: `0 0 10px ${accentColor}44`,
          }}
        >
          ⚡ {POWER_MODE_LABEL[powerMode]}
        </div>
      </Html>

      <pointLight
        position={[0.45, 0.08, 0]}
        color={accentColor}
        intensity={1.1}
        distance={2.6}
      />
    </group>
  );
}

/** Floating Bilingual Room Badge */
function RoomBadge({
  position,
  labelMy,
  labelEn,
  accentColor,
}: {
  position: [number, number, number];
  labelMy: string;
  labelEn: string;
  accentColor: string;
}) {
  return (
    <Html position={position} center distanceFactor={15}>
      <div
        style={{
          pointerEvents: 'none',
          display: 'inline-flex',
          alignItems: 'center',
          gap: '6px',
          padding: '4px 10px',
          borderRadius: '999px',
          background: 'rgba(11, 17, 32, 0.84)',
          border: `1px solid ${accentColor}66`,
          backdropFilter: 'blur(6px)',
          color: '#f1f5f9',
          fontSize: '11px',
          fontWeight: 600,
          fontFamily:
            "'Inter', 'Noto Sans Myanmar', 'Myanmar Text', system-ui, sans-serif",
          whiteSpace: 'nowrap',
          boxShadow: '0 4px 14px rgba(0,0,0,0.45)',
        }}
      >
        <span
          style={{
            width: '7px',
            height: '7px',
            borderRadius: '50%',
            background: accentColor,
            boxShadow: `0 0 8px ${accentColor}`,
            display: 'inline-block',
          }}
        />
        <span>{labelMy}</span>
        <span style={{ opacity: 0.45 }}>•</span>
        <span style={{ color: '#cbd5e1' }}>{labelEn}</span>
      </div>
    </Html>
  );
}

export function RoomDevices({
  state,
  lastResult,
  isWhatIfMode,
  onDeviceClick,
}: RoomDevicesProps) {
  const isBlocked = lastResult?.decision === 'BLOCKED';
  const blockedDevice: TargetDevice | null = isBlocked
    ? lastResult.intent.device
    : null;
  const blockedRoom: RoomId | null = isBlocked ? lastResult.intent.room : null;

  const isDeviceBlocked = (room: RoomId, device: TargetDevice): boolean => {
    if (!isBlocked || blockedDevice !== device) return false;
    return blockedRoom === null || blockedRoom === room;
  };

  const plinthAccentColor =
    state.kitchen.smokeDetected || state.kitchen.waterLeakDetected
      ? '#ef4444'
      : isWhatIfMode
        ? '#a855f7'
        : POWER_MODE_COLOR[state.powerMode];

  const emergencyDoorUnlocked =
    !state.frontDoorLocked && state.kitchen.smokeDetected;

  const wallColor = '#1e293b';
  const innerWallColor = '#334155';

  return (
    <group>
      {/* ===================== SLEEK ARCHITECTURAL PLINTH ===================== */}
      <group>
        {/* Main dark plinth slab */}
        <mesh position={[0, -0.22, 0]} receiveShadow castShadow>
          <boxGeometry args={[11.7, 0.44, 8.9]} />
          <meshStandardMaterial color="#0f172a" roughness={0.6} metalness={0.25} />
        </mesh>
        {/* Recessed glowing perimeter accent trim */}
        <mesh position={[0, -0.04, 0]}>
          <boxGeometry args={[11.76, 0.045, 8.96]} />
          <meshStandardMaterial
            color={plinthAccentColor}
            emissive={plinthAccentColor}
            emissiveIntensity={0.9}
            roughness={0.2}
          />
        </mesh>
        {/* Subtle studio shadow floor underneath plinth */}
        <mesh position={[0, -0.46, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[34, 34]} />
          <meshStandardMaterial color="#090f1d" roughness={0.95} metalness={0.05} />
        </mesh>
      </group>

      {/* ===================== FLOOR SURFACES ===================== */}
      {/* Living Room (Left Front): Warm Oak Wood Floor */}
      <group>
        <mesh position={[-2.5, 0.015, 1.7]} receiveShadow>
          <boxGeometry args={[5.4, 0.03, 4.2]} />
          <meshStandardMaterial color="#9a6b43" roughness={0.72} metalness={0.04} />
        </mesh>
        {/* Subtle oak plank seam lines */}
        {[-1.8, -0.9, 0.0, 0.9, 1.8].map((zOff, i) => (
          <mesh key={i} position={[-2.5, 0.031, 1.7 + zOff]}>
            <boxGeometry args={[5.38, 0.004, 0.015]} />
            <meshStandardMaterial color="#734c2c" roughness={0.85} />
          </mesh>
        ))}
      </group>

      {/* Bedroom (Right Front): Warm Walnut Wood Floor + Soft Woven Carpet */}
      <group>
        <mesh position={[2.7, 0.015, 1.7]} receiveShadow>
          <boxGeometry args={[5.0, 0.03, 4.2]} />
          <meshStandardMaterial color="#7c563a" roughness={0.76} metalness={0.04} />
        </mesh>
        {/* Soft muted bedroom carpet */}
        <mesh position={[2.75, 0.034, 1.5]} receiveShadow>
          <boxGeometry args={[3.4, 0.018, 2.75]} />
          <meshStandardMaterial color="#475569" roughness={0.95} />
        </mesh>
      </group>

      {/* Kitchen (Back Span): Clean Slate-Tile Floor */}
      <group>
        <mesh position={[0.0, 0.015, -2.1]} receiveShadow>
          <boxGeometry args={[10.4, 0.03, 3.4]} />
          <meshStandardMaterial color="#334155" roughness={0.55} metalness={0.12} />
        </mesh>
        {/* Slate tile grid grout lines */}
        {[-4.0, -2.8, -1.6, -0.4, 0.8, 2.0, 3.2, 4.4].map((x, i) => (
          <mesh key={`kx-${i}`} position={[x, 0.031, -2.1]}>
            <boxGeometry args={[0.016, 0.004, 3.38]} />
            <meshStandardMaterial color="#1e293b" roughness={0.8} />
          </mesh>
        ))}
        {[-3.0, -2.1, -1.2].map((z, i) => (
          <mesh key={`kz-${i}`} position={[0.0, 0.031, z]}>
            <boxGeometry args={[10.38, 0.004, 0.016]} />
            <meshStandardMaterial color="#1e293b" roughness={0.8} />
          </mesh>
        ))}
      </group>

      {/* ===================== ARCHITECTURAL CUTAWAY WALLS ===================== */}
      <group>
        {/* Kitchen Full Back Wall (z = -3.8) */}
        <mesh position={[0, 1.28, -3.8]} castShadow receiveShadow>
          <boxGeometry args={[10.56, 2.56, 0.16]} />
          <meshStandardMaterial color={wallColor} roughness={0.65} />
        </mesh>

        {/* Left Exterior Wall (x = -5.2) split around Balcony Door (z = 0.35..2.75) */}
        <mesh position={[-5.2, 1.28, -1.72]} castShadow receiveShadow>
          <boxGeometry args={[0.16, 2.56, 4.18]} />
          <meshStandardMaterial color={wallColor} roughness={0.65} />
        </mesh>
        {/* Left wall front corner pier */}
        <mesh position={[-5.2, 1.12, 3.28]} castShadow receiveShadow>
          <boxGeometry args={[0.16, 2.24, 1.06]} />
          <meshStandardMaterial color={wallColor} roughness={0.65} />
        </mesh>
        {/* Left wall lintel above balcony door */}
        <mesh position={[-5.2, 2.38, 1.55]} castShadow>
          <boxGeometry args={[0.16, 0.36, 2.48]} />
          <meshStandardMaterial color={wallColor} roughness={0.65} />
        </mesh>

        {/* Right Exterior Wall (x = +5.2) split around Bedroom Window (z = 0.78..2.52, y = 0.75..2.0) */}
        <mesh position={[5.2, 1.28, -1.52]} castShadow receiveShadow>
          <boxGeometry args={[0.16, 2.56, 4.62]} />
          <meshStandardMaterial color={wallColor} roughness={0.65} />
        </mesh>
        {/* Below bedroom window */}
        <mesh position={[5.2, 0.38, 1.65]} castShadow receiveShadow>
          <boxGeometry args={[0.16, 0.76, 1.76]} />
          <meshStandardMaterial color={wallColor} roughness={0.65} />
        </mesh>
        {/* Above bedroom window */}
        <mesh position={[5.2, 2.28, 1.65]} castShadow>
          <boxGeometry args={[0.16, 0.56, 1.76]} />
          <meshStandardMaterial color={wallColor} roughness={0.65} />
        </mesh>
        {/* Right wall front corner pier */}
        <mesh position={[5.2, 1.12, 3.16]} castShadow receiveShadow>
          <boxGeometry args={[0.16, 2.24, 1.28]} />
          <meshStandardMaterial color={wallColor} roughness={0.65} />
        </mesh>

        {/* Interior Partition Wall between Kitchen and Living/Bedroom (z = -0.4) with 2 open passages */}
        {/* Living Room TV/AC wall span (x = -4.2 to -0.75) */}
        <mesh position={[-2.48, 1.22, -0.4]} castShadow receiveShadow>
          <boxGeometry args={[3.46, 2.44, 0.14]} />
          <meshStandardMaterial color={innerWallColor} roughness={0.6} />
        </mesh>
        {/* Bedroom Headboard/AC wall span (x = +1.1 to +4.4) */}
        <mesh position={[2.75, 1.22, -0.4]} castShadow receiveShadow>
          <boxGeometry args={[3.3, 2.44, 0.14]} />
          <meshStandardMaterial color={innerWallColor} roughness={0.6} />
        </mesh>

        {/* Interior Divider Wall between Living Room and Bedroom (x = +0.2) */}
        <mesh position={[0.2, 0.96, 1.55]} castShadow receiveShadow>
          <boxGeometry args={[0.14, 1.92, 3.9]} />
          <meshStandardMaterial color={innerWallColor} roughness={0.6} />
        </mesh>

        {/* Front Cutaway Low Curbs (z = +3.8) so isometric view stays completely unobstructed */}
        <mesh position={[-4.92, 0.18, 3.8]} receiveShadow>
          <boxGeometry args={[0.62, 0.36, 0.14]} />
          <meshStandardMaterial color={wallColor} roughness={0.65} />
        </mesh>
        <mesh position={[-1.6, 0.18, 3.8]} receiveShadow>
          <boxGeometry args={[3.68, 0.36, 0.14]} />
          <meshStandardMaterial color={wallColor} roughness={0.65} />
        </mesh>
        <mesh position={[2.7, 0.18, 3.8]} receiveShadow>
          <boxGeometry args={[5.05, 0.36, 0.14]} />
          <meshStandardMaterial color={wallColor} roughness={0.65} />
        </mesh>
      </group>

      {/* ===================== LIVING ROOM FURNITURE & DEVICES ===================== */}
      <group>
        {/* Woven cream rug */}
        <mesh position={[-2.5, 0.036, 1.45]} receiveShadow>
          <boxGeometry args={[3.1, 0.018, 2.3]} />
          <meshStandardMaterial color="#cbd5e1" roughness={0.95} />
        </mesh>

        {/* Modern 3-Seat Sofa facing TV */}
        <group position={[-2.5, 0, 2.42]}>
          {/* Sofa base */}
          <mesh position={[0, 0.22, 0]} castShadow receiveShadow>
            <boxGeometry args={[2.45, 0.36, 0.88]} />
            <meshStandardMaterial color="#334155" roughness={0.85} />
          </mesh>
          {/* Backrest */}
          <mesh position={[0, 0.56, 0.34]} castShadow receiveShadow>
            <boxGeometry args={[2.45, 0.44, 0.2]} />
            <meshStandardMaterial color="#334155" roughness={0.85} />
          </mesh>
          {/* Left & Right armrests */}
          <mesh position={[-1.14, 0.44, 0]} castShadow>
            <boxGeometry args={[0.18, 0.32, 0.88]} />
            <meshStandardMaterial color="#1e293b" roughness={0.8} />
          </mesh>
          <mesh position={[1.14, 0.44, 0]} castShadow>
            <boxGeometry args={[0.18, 0.32, 0.88]} />
            <meshStandardMaterial color="#1e293b" roughness={0.8} />
          </mesh>
          {/* Accent throw pillows */}
          <mesh position={[-0.78, 0.52, 0.14]} rotation={[0.15, 0.2, 0.1]} castShadow>
            <boxGeometry args={[0.34, 0.28, 0.12]} />
            <meshStandardMaterial color="#38bdf8" roughness={0.9} />
          </mesh>
          <mesh position={[0.78, 0.52, 0.14]} rotation={[0.15, -0.2, -0.1]} castShadow>
            <boxGeometry args={[0.34, 0.28, 0.12]} />
            <meshStandardMaterial color="#f59e0b" roughness={0.9} />
          </mesh>
        </group>

        {/* Walnut & Glass Coffee Table */}
        <group position={[-2.5, 0, 1.18]}>
          <mesh position={[0, 0.3, 0]} castShadow receiveShadow>
            <boxGeometry args={[1.28, 0.05, 0.66]} />
            <meshStandardMaterial color="#5c4028" roughness={0.5} />
          </mesh>
          {[
            [-0.56, 0.15, -0.26],
            [0.56, 0.15, -0.26],
            [-0.56, 0.15, 0.26],
            [0.56, 0.15, 0.26],
          ].map((pos, idx) => (
            <mesh key={idx} position={pos as [number, number, number]}>
              <cylinderGeometry args={[0.025, 0.025, 0.3, 8]} />
              <meshStandardMaterial color="#1e293b" metalness={0.6} roughness={0.35} />
            </mesh>
          ))}
        </group>

        {/* Living Room Occupancy Soft Floor Ring */}
        <OccupancyFloorRing
          position={[-2.5, 0.048, 1.18]}
          occupied={state.livingRoom.occupied && !state.awayMode}
          radius={0.92}
        />

        {/* Interactive Front Smart Lock Door */}
        <FrontSmartLockDoor
          locked={state.frontDoorLocked}
          emergencyUnlocked={emergencyDoorUnlocked}
          blocked={isDeviceBlocked('living_room', 'door_lock')}
          onClick={() => onDeviceClick('living_room', 'door_lock')}
        />

        {/* Interactive Balcony Sliding Glass Door */}
        <BalconySlidingDoor
          isOpen={state.livingRoom.balconyDoorOpen}
          blocked={isDeviceBlocked('living_room', 'balcony_door')}
          onClick={() => onDeviceClick('living_room', 'balcony_door')}
        />

        {/* Interactive Living Room Wall-Mounted AC */}
        <SplitAcUnit
          position={[-2.5, 2.04, -0.2]}
          acOn={state.livingRoom.acOn}
          acTemp={state.livingRoom.acTemp}
          blocked={isDeviceBlocked('living_room', 'ac')}
          onClick={() => onDeviceClick('living_room', 'ac')}
        />

        {/* Interactive Smart TV */}
        <SmartTvUnit
          tvOn={state.livingRoom.tvOn}
          blocked={isDeviceBlocked('living_room', 'tv')}
          onClick={() => onDeviceClick('living_room', 'tv')}
        />

        {/* Interactive Living Room Smart Lamp */}
        <LivingRoomLamp
          lightOn={state.livingRoom.lightOn}
          lightLevel={state.livingRoom.lightLevel}
          blocked={isDeviceBlocked('living_room', 'light')}
          onClick={() => onDeviceClick('living_room', 'light')}
        />

        <RoomBadge
          position={[-2.5, 2.75, 1.5]}
          labelMy="ဧည့်ခန်း"
          labelEn="Living"
          accentColor={
            isDeviceBlocked('living_room', 'ac')
              ? '#f59e0b'
              : state.livingRoom.acOn
                ? '#38bdf8'
                : '#10b981'
          }
        />
      </group>

      {/* ===================== BEDROOM FURNITURE & DEVICES ===================== */}
      <group>
        {/* Modern Platform Bed with Headboard & Pillows */}
        <group position={[2.65, 0, 1.05]}>
          {/* Platform base */}
          <mesh position={[0, 0.16, 0]} castShadow receiveShadow>
            <boxGeometry args={[2.05, 0.28, 2.28]} />
            <meshStandardMaterial color="#4a3728" roughness={0.65} />
          </mesh>
          {/* Upholstered Headboard */}
          <mesh position={[0, 0.62, -1.08]} castShadow receiveShadow>
            <boxGeometry args={[2.12, 0.96, 0.16]} />
            <meshStandardMaterial color="#334155" roughness={0.85} />
          </mesh>
          {/* Mattress */}
          <mesh position={[0, 0.38, 0.04]} castShadow receiveShadow>
            <boxGeometry args={[1.9, 0.22, 2.08]} />
            <meshStandardMaterial color="#e2e8f0" roughness={0.85} />
          </mesh>
          {/* Folded Duvet / Blanket */}
          <mesh position={[0, 0.42, 0.35]} castShadow receiveShadow>
            <boxGeometry args={[1.94, 0.19, 1.46]} />
            <meshStandardMaterial color="#3b526b" roughness={0.9} />
          </mesh>
          {/* Two Pillows */}
          <mesh position={[-0.48, 0.56, -0.74]} rotation={[0.18, 0, 0]} castShadow>
            <boxGeometry args={[0.68, 0.16, 0.42]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.85} />
          </mesh>
          <mesh position={[0.48, 0.56, -0.74]} rotation={[0.18, 0, 0]} castShadow>
            <boxGeometry args={[0.68, 0.16, 0.42]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.85} />
          </mesh>
        </group>

        {/* Bedroom Occupancy Soft Floor Ring */}
        <OccupancyFloorRing
          position={[2.65, 0.048, 2.85]}
          occupied={state.bedroom.occupied && !state.awayMode}
          radius={0.72}
        />

        {/* Interactive Bedroom Window */}
        <BedroomWindow
          isOpen={state.bedroom.windowOpen}
          blocked={isDeviceBlocked('bedroom', 'window')}
          onClick={() => onDeviceClick('bedroom', 'window')}
        />

        {/* Interactive Bedroom Wall-Mounted AC */}
        <SplitAcUnit
          position={[2.75, 2.04, -0.2]}
          acOn={state.bedroom.acOn}
          acTemp={state.bedroom.acTemp}
          blocked={isDeviceBlocked('bedroom', 'ac')}
          onClick={() => onDeviceClick('bedroom', 'ac')}
        />

        {/* Interactive Bedroom Smart Lamp */}
        <BedroomLamp
          lightOn={state.bedroom.lightOn}
          lightLevel={state.bedroom.lightLevel}
          blocked={isDeviceBlocked('bedroom', 'light')}
          onClick={() => onDeviceClick('bedroom', 'light')}
        />

        <RoomBadge
          position={[2.7, 2.75, 1.5]}
          labelMy="အိပ်ခန်း"
          labelEn="Bedroom"
          accentColor={
            isDeviceBlocked('bedroom', 'ac')
              ? '#f59e0b'
              : state.bedroom.acOn
                ? '#38bdf8'
                : '#10b981'
          }
        />
      </group>

      {/* ===================== KITCHEN CABINETS & DEVICES ===================== */}
      <group>
        {/* Main Lower Kitchen Counter & Cabinets */}
        <mesh position={[-0.2, 0.44, -3.28]} castShadow receiveShadow>
          <boxGeometry args={[7.8, 0.84, 0.82]} />
          <meshStandardMaterial color="#1e293b" roughness={0.55} metalness={0.18} />
        </mesh>
        {/* Pale Quartz Countertop */}
        <mesh position={[-0.2, 0.88, -3.26]} castShadow receiveShadow>
          <boxGeometry args={[7.92, 0.055, 0.88]} />
          <meshStandardMaterial color="#cbd5e1" roughness={0.3} metalness={0.08} />
        </mesh>
        {/* Upper Cabinets (left and right flanks around range hood) */}
        <mesh position={[-2.75, 2.0, -3.48]} castShadow>
          <boxGeometry args={[2.5, 0.68, 0.44]} />
          <meshStandardMaterial color="#273549" roughness={0.5} metalness={0.15} />
        </mesh>
        <mesh position={[2.45, 2.0, -3.48]} castShadow>
          <boxGeometry args={[2.35, 0.68, 0.44]} />
          <meshStandardMaterial color="#273549" roughness={0.5} metalness={0.15} />
        </mesh>

        {/* Stainless Refrigerator on far-right kitchen corner */}
        <group position={[4.38, 0, -3.24]}>
          <mesh position={[0, 1.02, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.92, 2.02, 0.82]} />
            <meshStandardMaterial color="#64748b" metalness={0.68} roughness={0.28} />
          </mesh>
          <mesh position={[0, 1.08, 0.415]}>
            <boxGeometry args={[0.88, 0.025, 0.015]} />
            <meshStandardMaterial color="#1e293b" />
          </mesh>
        </group>

        {/* Kitchen Sink Basin & Faucet (near water-leak sensor) */}
        <group position={[2.45, 0.91, -3.24]}>
          <mesh>
            <boxGeometry args={[0.78, 0.03, 0.52]} />
            <meshStandardMaterial color="#475569" metalness={0.8} roughness={0.22} />
          </mesh>
          {/* Gooseneck faucet */}
          <mesh position={[0, 0.16, -0.2]}>
            <cylinderGeometry args={[0.02, 0.02, 0.32, 10]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.85} roughness={0.18} />
          </mesh>
          <mesh position={[0, 0.31, -0.11]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.018, 0.018, 0.18, 10]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.85} roughness={0.18} />
          </mesh>
        </group>

        {/* Kitchen Occupancy Soft Floor Ring */}
        <OccupancyFloorRing
          position={[0.0, 0.042, -1.95]}
          occupied={state.kitchen.occupied && !state.awayMode}
          radius={0.78}
        />

        {/* Interactive Electric Kettle */}
        <ElectricKettle
          kettleOn={state.kitchen.kettleOn}
          blocked={isDeviceBlocked('kitchen', 'kettle')}
          onClick={() => onDeviceClick('kitchen', 'kettle')}
        />

        {/* Interactive Induction Stove */}
        <InductionStove
          stoveOn={state.kitchen.stoveOn}
          blocked={isDeviceBlocked('kitchen', 'stove')}
          onClick={() => onDeviceClick('kitchen', 'stove')}
        />

        {/* Ventilation Hood Fan */}
        <VentilationHoodFan ventFanOn={state.kitchen.ventFanOn} />

        {/* Interactive Kitchen Light */}
        <KitchenLightFixture
          lightOn={state.kitchen.lightOn}
          lightLevel={state.kitchen.lightLevel}
          blocked={isDeviceBlocked('kitchen', 'light')}
          onClick={() => onDeviceClick('kitchen', 'light')}
        />

        {/* Interactive Smoke Sensor */}
        <SmokeSensor
          smokeDetected={state.kitchen.smokeDetected}
          onClick={() => onDeviceClick('kitchen', 'smoke')}
        />

        {/* Interactive Water-Leak Sensor */}
        <WaterLeakSensor
          waterLeakDetected={state.kitchen.waterLeakDetected}
          onClick={() => onDeviceClick('kitchen', 'water_leak')}
        />

        {/* Interactive Exterior Smart Power Meter Box */}
        <SmartPowerMeterBox
          powerMode={state.powerMode}
          onClick={() => onDeviceClick('kitchen', 'power_mode')}
        />

        <RoomBadge
          position={[0.0, 2.9, -2.05]}
          labelMy="မီးဖိုချောင်"
          labelEn="Kitchen"
          accentColor={
            state.kitchen.smokeDetected || state.kitchen.waterLeakDetected
              ? '#ef4444'
              : state.kitchen.kettleOn || state.kitchen.stoveOn
                ? '#f59e0b'
                : '#10b981'
          }
        />
      </group>
    </group>
  );
}
