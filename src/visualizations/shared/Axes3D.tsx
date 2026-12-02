import { arrowHead2D, project3D, type Camera3D } from './projection3d';

interface Axes3DProps {
  camera: Camera3D;
  range?: number;
  xRange?: [number, number];
  yRange?: [number, number];
  zRange?: [number, number];
  showFloorGrid?: boolean;
  labels?: {
    x?: string;
    y?: string;
    z?: string;
  };
}

export function Axes3D({
  camera,
  range = 3,
  xRange,
  yRange,
  zRange,
  showFloorGrid = true,
  labels,
}: Axes3DProps) {
  const [xMin, xMax] = xRange ?? [-range, range];
  const [yMin, yMax] = yRange ?? [-range, range];
  const [zMin, zMax] = zRange ?? [-range, range];

  const origin = project3D({ x: 0, y: 0, z: 0 }, camera);
  const xNeg = project3D({ x: xMin, y: 0, z: 0 }, camera);
  const xPos = project3D({ x: xMax, y: 0, z: 0 }, camera);
  const yNeg = project3D({ x: 0, y: yMin, z: 0 }, camera);
  const yPos = project3D({ x: 0, y: yMax, z: 0 }, camera);
  const zNeg = project3D({ x: 0, y: 0, z: zMin }, camera);
  const zPos = project3D({ x: 0, y: 0, z: zMax }, camera);

  const xLabelPos = project3D({ x: xMax * 1.09, y: 0, z: 0 }, camera);
  const yLabelPos = project3D({ x: 0, y: yMax * 1.09, z: 0 }, camera);
  const zLabelPos = project3D({ x: 0, y: 0, z: zMax * 1.09 }, camera);

  const xArrow = arrowHead2D(origin, xPos, 8);
  const yArrow = arrowHead2D(origin, yPos, 8);
  const zArrow = arrowHead2D(origin, zPos, 8);

  const floorLines: Array<{ key: string; x1: number; y1: number; x2: number; y2: number }> = [];
  if (showFloorGrid) {
    const xStart = Math.ceil(xMin);
    const xEnd = Math.floor(xMax);
    for (let gx = xStart; gx <= xEnd; gx += 1) {
      if (gx === 0) continue;
      const p1 = project3D({ x: gx, y: yMin, z: 0 }, camera);
      const p2 = project3D({ x: gx, y: yMax, z: 0 }, camera);
      floorLines.push({ key: `fx-${gx}`, x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y });
    }
    const yStart = Math.ceil(yMin);
    const yEnd = Math.floor(yMax);
    for (let gy = yStart; gy <= yEnd; gy += 1) {
      if (gy === 0) continue;
      const p1 = project3D({ x: xMin, y: gy, z: 0 }, camera);
      const p2 = project3D({ x: xMax, y: gy, z: 0 }, camera);
      floorLines.push({ key: `fy-${gy}`, x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y });
    }
  }

  return (
    <g aria-label="3D coordinate axes">
      {floorLines.map((line) => (
        <line
          key={line.key}
          x1={line.x1}
          y1={line.y1}
          x2={line.x2}
          y2={line.y2}
          stroke="var(--math-grid-major)"
          strokeWidth={0.85}
          opacity={0.55}
        />
      ))}

      {xMin < 0 && (
        <line
          x1={origin.x}
          y1={origin.y}
          x2={xNeg.x}
          y2={xNeg.y}
          stroke="var(--math-axis)"
          strokeWidth={1.15}
          strokeDasharray="4 4"
          opacity={0.55}
        />
      )}
      {yMin < 0 && (
        <line
          x1={origin.x}
          y1={origin.y}
          x2={yNeg.x}
          y2={yNeg.y}
          stroke="var(--math-axis)"
          strokeWidth={1.15}
          strokeDasharray="4 4"
          opacity={0.55}
        />
      )}
      {zMin < 0 && (
        <line
          x1={origin.x}
          y1={origin.y}
          x2={zNeg.x}
          y2={zNeg.y}
          stroke="var(--math-axis)"
          strokeWidth={1.15}
          strokeDasharray="4 4"
          opacity={0.55}
        />
      )}

      <line
        x1={origin.x}
        y1={origin.y}
        x2={xPos.x}
        y2={xPos.y}
        stroke="var(--math-axis)"
        strokeWidth={1.6}
      />
      <line
        x1={origin.x}
        y1={origin.y}
        x2={yPos.x}
        y2={yPos.y}
        stroke="var(--math-axis)"
        strokeWidth={1.6}
      />
      <line
        x1={origin.x}
        y1={origin.y}
        x2={zPos.x}
        y2={zPos.y}
        stroke="var(--math-axis)"
        strokeWidth={1.6}
      />

      {xArrow && <polygon points={xArrow} fill="var(--math-axis)" />}
      {yArrow && <polygon points={yArrow} fill="var(--math-axis)" />}
      {zArrow && <polygon points={zArrow} fill="var(--math-axis)" />}

      <text
        x={xLabelPos.x}
        y={xLabelPos.y + 4}
        textAnchor="middle"
        fill="var(--math-axis-label)"
        fontSize="12"
        fontWeight="600"
        fontFamily="var(--font-mono)"
      >
        {labels?.x ?? 'x'}
      </text>
      <text
        x={yLabelPos.x}
        y={yLabelPos.y + 4}
        textAnchor="middle"
        fill="var(--math-axis-label)"
        fontSize="12"
        fontWeight="600"
        fontFamily="var(--font-mono)"
      >
        {labels?.y ?? 'y'}
      </text>
      <text
        x={zLabelPos.x}
        y={zLabelPos.y + 4}
        textAnchor="middle"
        fill="var(--math-axis-label)"
        fontSize="12"
        fontWeight="600"
        fontFamily="var(--font-mono)"
      >
        {labels?.z ?? 'z'}
      </text>
    </g>
  );
}
