import { cameraViews } from './cameraViews';
import type { useOrbitCamera } from './useOrbitCamera';

export function OrbitViews({ camera }: { camera: ReturnType<typeof useOrbitCamera> }) {
  return (
    <div className="preset-pills" role="group" aria-label="Camera">
      {Object.entries(cameraViews).map(([name, { yaw, pitch }]) => {
        const selected = camera.yaw === yaw && camera.pitch === pitch;
        return (
          <button
            type="button"
            key={name}
            className={`btn btn-sm ${selected ? 'is-selected' : ''}`}
            aria-pressed={selected}
            onClick={() => {
              camera.setYaw(yaw);
              camera.setPitch(pitch);
            }}
          >
            {name}
          </button>
        );
      })}
      <button type="button" className="btn btn-sm" onClick={camera.resetView}>
        Reset view
      </button>
    </div>
  );
}
