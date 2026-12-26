// Match the coordinate conventions used by project3D. Front shows x,z,
// side shows y,z and top shows x,y with the second coordinate pointing up.
export const cameraViews = {
  Front: { yaw: -Math.PI / 2, pitch: 0 },
  Side: { yaw: 0, pitch: 0 },
  Top: { yaw: -Math.PI / 2, pitch: Math.PI / 2 },
};
