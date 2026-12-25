import type { Point2D } from './projection3d';

/** Keep the tip at the projected endpoint, even for very short arrows. */
export function ScreenArrow({
  from,
  to,
  color,
  dashed = false,
  width = 2.5,
}: {
  from: Point2D;
  to: Point2D;
  color: string;
  dashed?: boolean;
  width?: number;
}) {
  const dx = to.x - from.x,
    dy = to.y - from.y;
  const length = Math.hypot(dx, dy);
  const h = Math.min(10, length * 0.55);
  if (length < 1e-6) return null;
  return (
    <g transform={`translate(${from.x} ${from.y}) rotate(${(Math.atan2(dy, dx) * 180) / Math.PI})`}>
      <line
        x2={length - h * 0.75}
        stroke={color}
        strokeWidth={width}
        strokeDasharray={dashed ? '5 4' : undefined}
      />
      <path d={`M${length} 0 l${-h} ${h * 0.45} v${-h * 0.9} Z`} fill={color} />
    </g>
  );
}
