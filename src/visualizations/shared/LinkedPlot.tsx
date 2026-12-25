import { useRef, type ReactNode, type PointerEvent } from 'react';
export const ink = 'var(--math-axis-label)',
  curve = 'var(--math-curve)',
  first = 'var(--math-secant)',
  second = 'var(--math-area)',
  tangent = 'var(--math-tangent)',
  active = 'var(--math-parameter)',
  paper = 'var(--math-canvas-bg)';
export const num = (x: number) => (Math.abs(x) < 1e-10 ? 0 : Number(x.toPrecision(3)));
export const series = (n: number, point: (f: number) => number[]) =>
  Array.from({ length: n + 1 }, (_, i) => point(i / n).join(',')).join(' ');
export function Picker<T extends { id: string; label: string }>({
  models,
  current,
  choose,
}: {
  models: readonly T[];
  current: T;
  choose: (m: T) => void;
}) {
  return (
    <div className="preset-pills">
      {models.map((m) => (
        <button
          key={m.id}
          className={'btn btn-sm ' + (current.id === m.id ? 'is-selected' : '')}
          aria-pressed={current.id === m.id}
          onClick={() => choose(m)}
        >
          {m.label}
        </button>
      ))}
    </div>
  );
}
export function Slider({
  label,
  min,
  max,
  value,
  change,
  step = 'any',
}: {
  label: string;
  min: number;
  max: number;
  value: number;
  change: (v: number) => void;
  step?: number | 'any';
}) {
  return (
    <label>
      {label} ≈ {num(value)}
      <input
        type="range"
        className="range-slider"
        aria-label={label}
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => change(+e.target.value)}
      />
    </label>
  );
}
// Lock the gesture to the panel where it began, even when crossing into another view.
export function LinkedPlot({
  height,
  label,
  drag,
  children,
}: {
  height: number;
  label: string;
  drag: (x: number, y: number, startX: number, startY: number, down: boolean) => void;
  children: ReactNode;
}) {
  const start = useRef({ x: 0, y: 0 });
  function move(e: PointerEvent<SVGSVGElement>) {
    const svg = e.currentTarget;
    if (e.type === 'pointermove' && !svg.hasPointerCapture(e.pointerId)) return;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM()!.inverse());
    if (e.type === 'pointerdown') {
      svg.setPointerCapture(e.pointerId);
      start.current = p;
    }
    drag(p.x, p.y, start.current.x, start.current.y, e.type === 'pointerdown');
  }
  return (
    <div className="svg-stage-wrap">
      <svg
        role="img"
        aria-label={label}
        className="viz-svg"
        viewBox={'0 0 320 ' + height}
        fill={ink}
        fontSize={12}
        style={{
          aspectRatio: '320 / ' + height,
          maxWidth: 495,
          margin: 'auto',
          touchAction: 'none',
          cursor: 'crosshair',
        }}
        onPointerDown={move}
        onPointerMove={move}
      >
        {children}
      </svg>
    </div>
  );
}
