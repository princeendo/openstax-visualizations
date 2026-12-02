import { useCallback, useRef, useState, type PointerEvent } from 'react';
import { clamp } from './plot';

export interface OrbitAngles {
  yaw: number;
  pitch: number;
}

export function useOrbitCamera(initial?: Partial<OrbitAngles>) {
  const defaultYaw = initial?.yaw ?? 0.65;
  const defaultPitch = initial?.pitch ?? 0.45;

  const [yaw, setYaw] = useState(defaultYaw);
  const [pitch, setPitch] = useState(defaultPitch);
  const [isOrbiting, setIsOrbiting] = useState(false);

  const dragRef = useRef<{
    pointerId: number;
    lastX: number;
    lastY: number;
  } | null>(null);

  const resetView = useCallback(() => {
    setYaw(defaultYaw);
    setPitch(defaultPitch);
  }, [defaultPitch, defaultYaw]);

  const onPointerDown = useCallback((event: PointerEvent<Element>) => {
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      pointerId: event.pointerId,
      lastX: event.clientX,
      lastY: event.clientY,
    };
    setIsOrbiting(true);
  }, []);

  const onPointerMove = useCallback((event: PointerEvent<Element>) => {
    const state = dragRef.current;
    if (!state || state.pointerId !== event.pointerId) return;
    const dx = event.clientX - state.lastX;
    const dy = event.clientY - state.lastY;
    state.lastX = event.clientX;
    state.lastY = event.clientY;
    setYaw((prev) => prev - dx * 0.0085);
    setPitch((prev) => clamp(prev + dy * 0.0075, -1.3, 1.3));
  }, []);

  const endOrbit = useCallback((event: PointerEvent<Element>) => {
    const state = dragRef.current;
    if (!state || state.pointerId !== event.pointerId) return;
    dragRef.current = null;
    setIsOrbiting(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }, []);

  return {
    yaw,
    pitch,
    setYaw,
    setPitch,
    resetView,
    isOrbiting,
    orbitHandlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp: endOrbit,
      onPointerCancel: endOrbit,
    },
  };
}
