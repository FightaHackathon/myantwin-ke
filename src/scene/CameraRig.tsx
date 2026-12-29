import { useEffect, useRef, type ComponentRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';

export type CameraPreset = 'overview' | 'living_room' | 'bedroom' | 'kitchen';

interface PresetPose {
  position: [number, number, number];
  target: [number, number, number];
}

const CAMERA_PRESETS: Record<CameraPreset, PresetPose> = {
  overview: {
    position: [8.6, 9.0, 10.4],
    target: [0.0, 0.55, 0.15],
  },
  living_room: {
    position: [-5.4, 5.0, 7.6],
    target: [-2.45, 0.85, 1.35],
  },
  bedroom: {
    position: [6.2, 4.9, 7.3],
    target: [2.7, 0.85, 1.35],
  },
  kitchen: {
    position: [0.5, 5.3, 4.2],
    target: [0.0, 0.95, -2.35],
  },
};

export interface CameraRigProps {
  preset: CameraPreset;
}

export function CameraRig({ preset }: CameraRigProps) {
  const { camera } = useThree();
  const controlsRef = useRef<ComponentRef<typeof OrbitControls>>(null);

  const isTransitioning = useRef<boolean>(true);
  const desiredPos = useRef<THREE.Vector3>(
    new THREE.Vector3(...CAMERA_PRESETS[preset].position),
  );
  const desiredTarget = useRef<THREE.Vector3>(
    new THREE.Vector3(...CAMERA_PRESETS[preset].target),
  );
  const hasInitialized = useRef<boolean>(false);

  useEffect(() => {
    const pose = CAMERA_PRESETS[preset] ?? CAMERA_PRESETS.overview;
    desiredPos.current.set(...pose.position);
    desiredTarget.current.set(...pose.target);

    if (!hasInitialized.current) {
      hasInitialized.current = true;
      camera.position.set(...pose.position);
      if (controlsRef.current) {
        controlsRef.current.target.set(...pose.target);
        controlsRef.current.update();
      }
      isTransitioning.current = false;
      return;
    }

    isTransitioning.current = true;
  }, [preset, camera]);

  useFrame((_, delta) => {
    const controls = controlsRef.current;
    if (!controls || !isTransitioning.current) return;

    const alpha = 1 - Math.exp(-5.5 * Math.min(delta, 0.1));
    camera.position.lerp(desiredPos.current, alpha);
    controls.target.lerp(desiredTarget.current, alpha);
    controls.update();

    const posDist = camera.position.distanceTo(desiredPos.current);
    const tgtDist = controls.target.distanceTo(desiredTarget.current);
    if (posDist < 0.025 && tgtDist < 0.025) {
      camera.position.copy(desiredPos.current);
      controls.target.copy(desiredTarget.current);
      controls.update();
      isTransitioning.current = false;
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.075}
      rotateSpeed={0.75}
      zoomSpeed={0.85}
      panSpeed={0.65}
      minDistance={4.2}
      maxDistance={23}
      minPolarAngle={0.2}
      maxPolarAngle={Math.PI / 2.12}
      onStart={() => {
        isTransitioning.current = false;
      }}
    />
  );
}
