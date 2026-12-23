import { useLayoutEffect, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { clamp, formatNum } from '../shared/plot';
import {
  CURVES,
  SIMPLE,
  nearestTheta,
  sampleCurve,
  snapAngle,
  snapTheta,
  takeStep,
  tangentAngle,
  type CurveId,
} from './math';

const RUN = 'var(--math-secant)';
const RISE = 'var(--math-area)';
const CURVE = 'var(--math-curve)';
const SLOPE = 'var(--math-tangent)';
const MUTED = 'var(--math-axis-label)';

// World units. The y² square stands to the right of the plane and the x² square hangs below it.
const HALF = 2.55;
const MARGIN = 2.65;
const SPAN = 2 * HALF + 0.1 + HALF;
const ROW = 42;
const DEGREE = Math.PI / 180;

const label = {
  fontSize: 12,
  fontWeight: 700,
  fontFamily: 'var(--font-mono)',
  stroke: 'var(--math-canvas-bg)',
  strokeWidth: 4,
  paintOrder: 'stroke',
} as const;

/** Hatching in the color of the quantity that is lost. */
const HATCH: Record<string, string> = { [RUN]: 'implicit-hatch-x', [RISE]: 'implicit-hatch-y', [MUTED]: 'implicit-hatch-rest' };
const fillFor = (change: number, color: string) => (change < 0 ? { fill: `url(#${HATCH[color]})` } : { fill: color, fillOpacity: 0.55 });

const minus = (text: string) => text.replace('-', '−');
const num = (v: number, digits = 2) => minus(formatNum(v, digits));
const signed = (v: number) => `${Number(formatNum(v, 3)) > 0 ? '+' : ''}${num(v, 3)}`;

/** Names and colors of the bars, half the width of their scale, and the same balance in symbols. */
const LEDGER: Record<CurveId, { names: string[]; colors: string[]; reach: number; rows: Array<[string, string]> }> = {
  circle: {
    names: ['2x·dx', '2y·dy', 'corners'],
    colors: [RUN, RISE, MUTED],
    reach: 4.6,
    rows: [
      ['Fixed total', 'x^2 + y^2 = 4'],
      ['Strips cancel', String.raw`2x\,dx + 2y\,dy = 0`],
      ['Divide by dx', String.raw`2x + 2y\,\tfrac{dy}{dx} = 0`],
      ['Slope', String.raw`\tfrac{dy}{dx} = -\tfrac{x}{y}`],
    ],
  },
  tilted: {
    names: ['2x·dx', '−y·dx', '2y·dy', '−x·dy', 'the rest'],
    colors: [RUN, RUN, RISE, RISE, MUTED],
    reach: 5,
    rows: [
      ['Fixed total', 'x^2 - xy + y^2 = 3'],
      ['Parts cancel', String.raw`2x\,dx - (y\,dx + x\,dy) + 2y\,dy = 0`],
      ['Grouped', String.raw`(2x - y)\,dx + (2y - x)\,dy = 0`],
      ['Slope', String.raw`\tfrac{dy}{dx} = -\tfrac{2x - y}{2y - x}`],
    ],
  },
  folium: {
    names: ['(3x² − 3y)·dx', '(3y² − 3x)·dy', 'the rest'],
    colors: [RUN, RISE, MUTED],
    reach: 7.5,
    rows: [
      ['Fixed total', 'x^3 + y^3 - 3xy = 0'],
      ['Parts cancel', String.raw`3x^2\,dx + 3y^2\,dy - 3(y\,dx + x\,dy) = 0`],
      ['Grouped', String.raw`(3x^2 - 3y)\,dx + (3y^2 - 3x)\,dy = 0`],
      ['Slope', String.raw`\tfrac{dy}{dx} = -\tfrac{x^2 - y}{y^2 - x}`],
    ],
  },
};

interface Task {
  title: string;
  hint: string;
  curve: CurveId;
  theta: number;
  angle: number;
  question: string;
  options: string[];
  right: string;
  test: string;
  explain: string;
  length?: number;
  /** Set when one balanced step is not enough. */
  goal?: 'level' | 'both';
}

const TASKS: Task[] = [
  {
    title: 'Pay for a step',
    hint: 'x² has grown. What must y² do?',
    curve: 'circle',
    theta: SIMPLE,
    angle: 0,
    question: 'This step moves right and leaves y alone. x² gains two strips, so the total is above 4. y² must lose two strips of the same area. How thick are they?',
    options: ['Thinner than dx', 'As thick as dx', 'Thicker than dx'],
    right: 'Thinner than dx',
    test: 'Turn the arrow until the first two bars end back on the line.',
    explain: 'y² has the longer side, so thinner strips give the same area: dy/dx = −1.2/1.6 = −0.75. Only the corners are left, and they melt as the step gets shorter. Leave out 2y·dy and y² never pays: that was the first step.',
  },
  {
    title: 'The lower half',
    hint: 'Same x, other side of the circle.',
    curve: 'circle',
    theta: 2 * Math.PI - SIMPLE,
    angle: Math.atan(-0.75),
    question: 'P is now at (1.20, −1.60). x is the same as before. What is the slope here?',
    options: ['Still −0.75', '+0.75'],
    right: '+0.75',
    test: 'The arrow still has slope −0.75. Turn it until the first two bars end back on the line.',
    explain: 'y is negative, so y² loses area when P goes up. The slope is −1.2/(−1.6) = +0.75. One balance works on both halves. Solving for y would need two square roots.',
  },
  {
    title: 'A square with no side',
    hint: 'At (2, 0), what can pay for dx?',
    curve: 'circle',
    theta: 0,
    angle: 0,
    question: 'At (2, 0) the y² square has no side, so it has no strips to give. Which steps balance?',
    options: ['No step', 'Only straight up or down', 'Every step'],
    right: 'Only straight up or down',
    test: 'Turn the arrow and look for a direction that leaves the first two bars at the line.',
    explain: 'Nothing can pay for dx, so dx must be 0. The tangent is vertical, and dy/dx has no value here.',
  },
  {
    title: 'Where is it level?',
    hint: 'Move P under a level arrow.',
    curve: 'tilted',
    theta: (5 * Math.PI) / 3,
    angle: 0,
    question: 'Now the total is x² − xy + y² = 3. On the circle, a level step balances at x = 0. Is this curve also level at x = 0?',
    options: ['Yes', 'No'],
    right: 'No',
    test: 'Keep the arrow level and drag P until the level step balances.',
    explain: 'A level step has dy = 0, so 2x·dx and −y·dx must cancel. That needs y = 2x: the points (1, 2) and (−1, −2). On the circle nothing opposed 2x·dx, so x had to be 0.',
    goal: 'level',
  },
  {
    title: 'Two ways through',
    hint: 'At the origin both parts are zero.',
    curve: 'folium',
    theta: 0,
    angle: Math.PI / 4,
    length: 0.1,
    question: 'P is at the origin of x³ + y³ − 3xy = 0. Both parts are 0 for every step. Which way does the curve go?',
    options: ['Level', 'Straight up', 'Both'],
    right: 'Both',
    test: 'Only the third bar can decide now. It is divided by length², so in most directions it keeps its size when the step gets shorter. Turn the arrow and change the step length. Find a direction whose bar melts.',
    explain: 'Here the rest is −3·dx·dy plus cubes, so it melts only when dy or dx is 0. The curve crosses itself: it has two tangents and no single dy/dx.',
    goal: 'both',
  },
];

type Target = 'p' | 'arrow' | 'xs' | 'ys';

export function ImplicitCurvesViz() {
  const [curve, setCurve] = useState<CurveId>('circle');
  const [theta, setTheta] = useState(SIMPLE);
  const [angle, setAngle] = useState(0);
  const [length, setLength] = useState(0.4);
  const [task, setTask] = useState<number | null>(0);
  const [guess, setGuess] = useState<string | null>(null);
  const [locked, setLocked] = useState(false);
  /** The symbols and the lock appear after the student has balanced a step. */
  const [found, setFound] = useState(false);
  /** Directions already found where the curve crosses itself. */
  const [ways, setWays] = useState({ level: false, upright: false });
  const [width, setWidth] = useState(700);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const drag = useRef<{ target: Target; dx: number; dy: number; lower: boolean; left: boolean } | null>(null);

  // Draw at the real size, so labels stay readable on a phone.
  useLayoutEffect(() => {
    const svg = svgRef.current!;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(240, entry.contentRect.width)));
    observer.observe(svg);
    // A touch on a handle drags it; a touch anywhere else scrolls the page.
    const hold = (event: TouchEvent) => {
      if ((event.target as Element).closest('[data-drag]')) event.preventDefault();
    };
    svg.addEventListener('touchstart', hold, { passive: false });
    return () => {
      observer.disconnect();
      svg.removeEventListener('touchstart', hold);
    };
  }, []);

  const step = takeStep(curve, theta, angle, length);
  const { p, q, dx, dy, parts, onTangent, crossing, slope } = step;
  const cut = step.length < length;
  const ledger = LEDGER[curve];
  const current = task === null ? null : TASKS[task];
  const level = Math.abs(dy) < 1e-6;
  const upright = Math.abs(dx) < 1e-6;
  const seen = { level: ways.level || level, upright: ways.upright || upright };
  const both = seen.level && seen.upright;
  const solved = current !== null && (current.goal === 'both' ? both : onTangent && (!current.goal || level));

  const start = (index: number) => {
    const next = TASKS[index];
    setTask(index);
    setCurve(next.curve);
    setTheta(next.theta);
    setAngle(next.angle);
    setGuess(null);
    setLocked(false);
    setLength(next.length ?? 0.4);
    setWays({ level: false, upright: false });
  };
  const moveP = (next: number) => {
    const t = snapTheta(curve, next);
    setTheta(t);
    if (locked) setAngle(tangentAngle(curve, t, angle));
    if (takeStep(curve, t, angle, length).onTangent) setFound(true);
    if (current?.goal !== 'level') setTask(null);
  };
  const turn = (next: number) => {
    const a = snapAngle(curve, theta, next);
    setAngle(a);
    setLocked(false);
    if (!takeStep(curve, theta, a, length).onTangent) return;
    setFound(true);
    if (crossing) setWays({ level: ways.level || Math.abs(Math.sin(a)) < 1e-6, upright: ways.upright || Math.abs(Math.cos(a)) < 1e-6 });
  };

  const phone = width < 520;
  const squares = curve === 'circle';
  // Room above and left of the plane for the arrow when the scale is small.
  const pad = phone ? 24 : 0;
  const u = (width - pad) / (squares || !phone ? SPAN : 2 * HALF);
  const plane = 2 * HALF * u;
  const figure = squares ? width - pad : plane;
  const ledgerH = 50 + ROW * ledger.names.length;
  const height = pad + figure + (phone ? ledgerH : 0);
  const sx = (x: number) => (x + HALF) * u;
  const sy = (y: number) => (HALF - y) * u;

  const pointer = (event: React.PointerEvent) => {
    const rect = svgRef.current!.getBoundingClientRect();
    return { x: (event.clientX - rect.left - pad) / u - HALF, y: HALF - (event.clientY - rect.top - pad) / u };
  };
  // Beyond the step, but not outside the drawing: the distance along the arrow to each edge.
  const room = (at: number, direction: number, size: number) =>
    Math.abs(direction) < 1e-6 ? Infinity : ((direction > 0 ? size - 12 : 12 - pad) - at) / direction;
  const reach = Math.min(Math.max(step.length * u + 24, 62), room(sx(p.x), Math.cos(angle), figure), room(sy(p.y), -Math.sin(angle), figure));
  const knobReach = Math.max(reach, 26) / u;
  const knob = { x: p.x + knobReach * Math.cos(angle), y: p.y + knobReach * Math.sin(angle) };

  const dragTo = (event: React.PointerEvent) => {
    if (!drag.current) return;
    const at = pointer(event);
    const { target, lower, left } = drag.current;
    const x = at.x + drag.current.dx;
    const y = at.y + drag.current.dy;
    if (target === 'p') moveP(nearestTheta(curve, { x, y }));
    else if (target === 'arrow') turn(Math.atan2(y - p.y, x - p.x));
    else if (target === 'xs') moveP(Math.acos(clamp(x / 2, -1, 1)) * (lower ? -1 : 1));
    else moveP(left ? Math.PI - Math.asin(clamp(y / 2, -1, 1)) : Math.asin(clamp(y / 2, -1, 1)));
  };

  const message = () => {
    if (current && !solved && !guess)
      return (
        <>
          <p style={{ margin: '0 0 0.5rem' }}>
            <strong>Predict:</strong> {current.question}
          </p>
          <span style={{ display: 'inline-flex', flexWrap: 'wrap', gap: '0.4rem' }}>
            {current.options.map((option) => (
              <button key={option} type="button" className="btn btn-sm" onClick={() => setGuess(option)}>
                {option}
              </button>
            ))}
          </span>
        </>
      );
    if (current && !solved)
      return (
        <p style={{ margin: 0 }}>
          You said: {guess!.toLowerCase()}.{' '}
          {current.goal === 'both' && (seen.level || seen.upright)
            ? `${seen.level ? 'A level' : 'An upright'} step follows the curve: shorten it and its bar melts. Is it the only direction?`
            : current.test}
          {current.goal === 'level' && onTangent && ' This step balances, but it is not level.'}
          {crossing && !onTangent && Math.abs(leftover) < 0.12 && ' This bar is small only at this length. Shorten the step and it grows.'}
        </p>
      );
    if (current)
      return (
        <>
          <p style={{ margin: '0 0 0.5rem' }}>
            {guess && <strong>{guess === current.right ? 'Right. ' : 'Not this time. '}</strong>}
            {current.explain}
          </p>
          {task! < TASKS.length - 1 && (
            <button type="button" className="btn btn-sm" onClick={() => start(task! + 1)}>
              Next: {TASKS[task! + 1].title}
            </button>
          )}
        </>
      );
    const text = crossing
      ? `At the origin both parts are 0 for every step, so the balance does not choose a direction.${both ? ' The curve crosses itself here, once level and once upright.' : ' Look for steps whose third bar melts when they get shorter.'}`
      : !onTangent
        ? `The first ${parts.length === 4 ? 'four' : 'two'} bars do not end on the line, so this step leaves the curve${level || upright ? '. Only one part is changing' : ''}. Turn the arrow until they cancel.`
        : slope === null
          ? 'What dy adds is 0 here, so nothing can pay for dx. Only an upright step balances: the tangent is vertical.'
          : `The parts cancel, so this step follows the tangent. The slope is ${num(slope)}.${cut ? ' The step is cut short here, so that it does not use up a whole side.' : locked && squares ? ' Drag P toward the x-axis: the side of y² gets short, so its strips must be thicker.' : ''}`;
    return <p style={{ margin: 0 }}>{text}</p>;
  };

  const box = (x0: number, y0: number, x1: number, y1: number) => ({
    x: Math.min(sx(x0), sx(x1)),
    y: Math.min(sy(y0), sy(y1)),
    width: Math.abs(x1 - x0) * u,
    height: Math.abs(y1 - y0) * u,
  });

  /**
   * A square on side v, with the strips that a change dv adds or removes. Each strip has area |v|·|dv|,
   * so two removed strips overlap in the corner. `place` maps (along, out) to the plane.
   */
  const square = (v: number, dv: number, color: string, place: (a0: number, o0: number, a1: number, o1: number) => ReturnType<typeof box>) => {
    const side = Math.abs(v);
    const next = Math.abs(v + dv);
    const sign = Math.sign(v) || Math.sign(dv) || 1;
    const grows = next > side;
    return (
      <g pointerEvents="none">
        <rect {...place(0, 0, sign * side, side)} fill={color} fillOpacity={0.16} stroke={color} strokeWidth={1.6} />
        {Math.abs(dv) > 1e-6 && (
          <g stroke={color}>
            {side > 1e-6 && <rect {...place(sign * side, 0, sign * next, side)} {...fillFor(next - side, color)} />}
            {side > 1e-6 && <rect {...place(0, side, sign * side, next)} {...fillFor(next - side, color)} />}
            <rect {...place(sign * side, side, sign * next, next)} fill={grows ? color : `url(#${HATCH[color]}-twice)`} fillOpacity={grows ? 0.2 : 1} strokeDasharray="3 2" />
          </g>
        )}
      </g>
    );
  };

  /** The product xy as a box between P and the axes. Its strips are filled like their bars, because the total subtracts xy. Their names stand across the axes. */
  const productBox = () => (
    <g pointerEvents="none">
      <rect {...box(0, 0, p.x, p.y)} fill={MUTED} fillOpacity={0.1} stroke={MUTED} />
      {Math.abs(dx) > 1e-6 && <rect {...box(p.x, 0, q.x, p.y)} {...fillFor(parts[1], RUN)} stroke={RUN} />}
      {Math.abs(dy) > 1e-6 && <rect {...box(0, p.y, p.x, q.y)} {...fillFor(parts[3], RISE)} stroke={RISE} />}
      <rect {...box(p.x, p.y, q.x, q.y)} fill={p.x * dx < 0 && p.y * dy < 0 ? `url(#${HATCH[RUN]}-twice)` : 'none'} stroke={MUTED} strokeDasharray="3 2" />
      {Math.min(Math.abs(p.x), Math.abs(p.y)) * u > 34 && (
        <text x={sx((p.x * dx < 0 ? q.x : p.x) / 2)} y={sy((p.y * dy < 0 ? q.y : p.y) / 2) + 4} textAnchor="middle" {...label} fill={MUTED}>
          xy
        </text>
      )}
      {Math.abs(dx) * u > 6 && Math.abs(p.y) * u > 34 && (
        <text x={sx(p.x + dx / 2)} y={sy(0) + (p.y > 0 ? 30 : -8)} textAnchor="middle" {...label} fill={RUN}>
          −y·dx
        </text>
      )}
      {Math.abs(dy) * u > 6 && Math.abs(p.x) * u > 34 && (
        <text x={sx(0) + (p.x > 0 ? -8 : 8)} y={sy(p.y + dy / 2) + 4} textAnchor={p.x > 0 ? 'end' : 'start'} {...label} fill={RISE}>
          −x·dy
        </text>
      )}
    </g>
  );

  const ledgerBox = phone
    ? { x: -pad, y: figure, w: width }
    : { x: plane + 0.1 * u, y: squares ? plane + 0.1 * u : (plane - ledgerH) / 2, w: width - plane - 0.1 * u };
  const zero = ledgerBox.x + ledgerBox.w / 2;
  const unit = (ledgerBox.w / 2 - 8) / ledger.reach / step.length;
  // At the crossing only the rest can choose a direction, so it is shown per length². Its reach is then 2.
  const leftover = crossing ? step.rest / step.length ** 2 : step.rest;
  const changes = [...parts, leftover];
  const names = crossing ? [...ledger.names.slice(0, -1), 'the rest ÷ length²'] : ledger.names;
  const barWidths = changes.map((change, i) => change * (crossing && i === parts.length ? (ledgerBox.w / 2 - 8) / 2 : unit));
  const starts = barWidths.map((_, i) => zero + barWidths.slice(0, i).reduce((a, b) => a + b, 0));

  const line = (x1: number, y1: number, x2: number, y2: number, stroke: string, strokeWidth: number, dash?: string) => (
    <line x1={sx(x1)} y1={sy(y1)} x2={sx(x2)} y2={sy(y2)} stroke={stroke} strokeWidth={strokeWidth} strokeDasharray={dash} strokeLinecap="round" />
  );
  const slopeLine = (a: number) => line(p.x - 8 * Math.cos(a), p.y - 8 * Math.sin(a), p.x + 8 * Math.cos(a), p.y + 8 * Math.sin(a), SLOPE, 2.4);
  const keys = (by: number, act: (delta: number) => void) => (event: React.KeyboardEvent) => {
    const direction = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[event.key];
    if (!direction) return;
    event.preventDefault();
    act(direction * by);
  };
  const where = `(${num(p.x)}, ${num(p.y)})`;
  const slopeText = crossing ? (both ? 'two tangents' : seen.level ? 'level' : 'vertical') : slope === null ? 'vertical' : `slope ${num(slope)}`;

  return (
    // The text font turns "2x" into "2×" with contextual alternates.
    <div className="viz-workspace" style={{ fontFeatureSettings: '"calt" 0' }}>
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Choose a curve">
            {(Object.keys(CURVES) as CurveId[]).map((id) => (
              <button
                key={id}
                type="button"
                className={`btn btn-sm ${curve === id ? 'is-selected' : ''}`}
                aria-pressed={curve === id}
                onClick={() => start(TASKS.findIndex((item) => item.curve === id))}
              >
                {CURVES[id].label}
              </button>
            ))}
          </div>
        </div>

        {/* Room for the longest message, so the plot stays still while a drag changes the text */}
        <div style={{ margin: '0 0 0.75rem', minHeight: phone ? '12.1rem' : '7.4rem' }} aria-live="polite">
          {message()}
        </div>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            viewBox={`${-pad} ${-pad} ${width} ${height}`}
            style={{ aspectRatio: `${width} / ${height}`, touchAction: 'pan-y' }}
            role="group"
            aria-label={`${CURVES[curve].label} with a step from P = ${where}. ${names.map((name, i) => `${name}: ${signed(changes[i])}`).join(', ')}. ${onTangent ? 'The step follows the tangent.' : 'The step leaves the curve.'}`}
            onPointerDown={(event) => {
              const target = (event.target as Element).closest('[data-drag]')?.getAttribute('data-drag') as Target | null;
              if (!target) return;
              event.currentTarget.setPointerCapture(event.pointerId);
              const at = pointer(event);
              const from = target === 'arrow' ? knob : p;
              drag.current = { target, dx: from.x - at.x, dy: from.y - at.y, lower: p.y < 0, left: p.x < 0 };
            }}
            onPointerMove={dragTo}
            onPointerUp={() => (drag.current = null)}
            onPointerCancel={() => (drag.current = null)}
          >
            <defs>
              <clipPath id="implicit-plane">
                <rect width={plane} height={plane} />
              </clipPath>
              {Object.entries(HATCH).map(([color, id]) => (
                <pattern key={id} id={id} width={5} height={5} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                  <rect width={5} height={5} fill="var(--math-canvas-bg)" />
                  <rect width={2} height={5} fill={color} />
                </pattern>
              ))}
              {[RUN, RISE].map((color) => (
                <pattern key={color} id={`${HATCH[color]}-twice`} width={5} height={5} patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
                  <rect width={2} height={5} fill={color} />
                </pattern>
              ))}
            </defs>

            <g clipPath="url(#implicit-plane)">
              {[-2, -1, 1, 2].map((k) => (
                <g key={k} fontSize={11} fontFamily="var(--font-mono)" fill={MUTED}>
                  {line(k, -HALF, k, HALF, 'var(--math-grid-major)', 1)}
                  {line(-HALF, k, HALF, k, 'var(--math-grid-major)', 1)}
                  <text x={sx(k) + 4} y={sy(0) + 14}>
                    {minus(String(k))}
                  </text>
                  <text x={sx(0) - 4} y={sy(k) - 4} textAnchor="end">
                    {minus(String(k))}
                  </text>
                </g>
              ))}
              {line(-HALF, 0, HALF, 0, 'var(--math-axis)', 1.4)}
              {line(0, -HALF, 0, HALF, 'var(--math-axis)', 1.4)}
              <path
                d={sampleCurve(curve, CURVES[curve].drawn, 240)
                  .map(({ x, y }, i) => `${i ? 'L' : 'M'}${sx(x).toFixed(1)} ${sy(y).toFixed(1)}`)
                  .join('')}
                fill="none"
                stroke={CURVE}
                strokeWidth="var(--math-curve-width)"
                style={{ filter: 'var(--math-glow)' }}
              />
              {curve === 'tilted' && productBox()}
              {crossing ? (
                <>
                  {seen.level && slopeLine(0)}
                  {seen.upright && slopeLine(Math.PI / 2)}
                </>
              ) : (
                onTangent && slopeLine(angle)
              )}
            </g>
            <text x={plane - 6} y={sy(0) - 7} textAnchor="end" {...label} fill={MUTED}>
              x
            </text>
            <text x={sx(0) + 12} y={13} {...label} fill={MUTED}>
              y
            </text>

            {/* The corners of the plane are free on every curve */}
            <text x={8 - pad} y={16 - pad} {...label} fill={CURVE}>
              P {where}
            </text>
            {(crossing ? seen.level || seen.upright : onTangent) && (
              <text x={8 - pad} y={plane - 8} {...label} fill={SLOPE}>
                {slopeText}
              </text>
            )}

            {squares && (
              <>
                {/* Pythagoras: the legs of this triangle are the sides of the two squares */}
                {line(0, 0, p.x, p.y, CURVE, 1.6)}
                {line(0, 0, p.x, 0, RUN, 4)}
                {line(p.x, 0, p.x, p.y, RISE, 4)}
                <g opacity={0.75}>
                  {line(p.x, Math.min(0, p.y), p.x, -MARGIN, RUN, 1.2, '2 4')}
                  {line(q.x, q.y, q.x, -MARGIN, RUN, 1.2, '2 4')}
                  {line(p.x, p.y, MARGIN, p.y, RISE, 1.2, '2 4')}
                  {line(q.x, q.y, MARGIN, q.y, RISE, 1.2, '2 4')}
                  {line(0, -HALF, 0, -MARGIN, RUN, 1.2)}
                </g>
                {square(p.x, dx, RUN, (a0, o0, a1, o1) => box(a0, -MARGIN - o0, a1, -MARGIN - o1))}
                {square(p.y, dy, RISE, (a0, o0, a1, o1) => box(MARGIN + o0, a0, MARGIN + o1, a1))}
                <rect data-drag="xs" {...box(0, -MARGIN, p.x, -MARGIN - Math.abs(p.x))} fill="transparent" style={{ cursor: 'ew-resize' }} />
                <rect data-drag="ys" {...box(MARGIN, 0, MARGIN + Math.abs(p.y), p.y)} fill="transparent" style={{ cursor: 'ns-resize' }} />
                <g pointerEvents="none">
                  {Math.abs(p.x) * u > 34 ? (
                    <text x={sx(p.x / 2)} y={sy(-MARGIN - Math.abs(p.x) / 2)} textAnchor="middle" {...label} fill={RUN}>
                      x²
                      <tspan x={sx(p.x / 2)} dy={15}>
                        {num(p.x * p.x)}
                      </tspan>
                    </text>
                  ) : (
                    <text x={sx(0) - Math.max(0, -p.x, -q.x) * u - 8} y={sy(-MARGIN) + 14} textAnchor="end" {...label} fill={RUN}>
                      x² = {num(p.x * p.x)}
                    </text>
                  )}
                  {Math.abs(p.y) * u > 34 ? (
                    <text x={sx(MARGIN + Math.abs(p.y) / 2)} y={sy(p.y / 2) - 3} textAnchor="middle" {...label} fill={RISE}>
                      y²
                      <tspan x={sx(MARGIN + Math.abs(p.y) / 2)} dy={15}>
                        {num(p.y * p.y)}
                      </tspan>
                    </text>
                  ) : (
                    <text x={sx(MARGIN)} y={sy(Math.min(0, p.y, q.y)) + 18} {...label} fill={RISE}>
                      y² = {num(p.y * p.y)}
                    </text>
                  )}
                  {p.x * dx < -1e-6 && (
                    <text x={sx(p.x)} y={sy(-MARGIN - Math.abs(p.x)) + 15} textAnchor={p.x > 0 && p.x * u > 84 ? 'end' : 'start'} {...label} fill={RUN}>
                      taken twice
                    </text>
                  )}
                  {p.y * dy < -1e-6 && (
                    <text x={sx(MARGIN + (Math.abs(p.y) * u > 84 ? Math.abs(p.y) : 0))} textAnchor={Math.abs(p.y) * u > 84 ? 'end' : 'start'} y={sy(p.y) + (p.y > 0 ? -7 : Math.abs(p.y) * u > 34 ? 15 : 34)} {...label} fill={RISE}>
                      taken twice
                    </text>
                  )}
                </g>
              </>
            )}

            {/* The step */}
            {!onTangent && line(p.x, p.y, knob.x, knob.y, 'var(--math-axis)', 2, '5 5')}
            {line(p.x, p.y, q.x, p.y, RUN, 3.4)}
            {line(q.x, p.y, q.x, q.y, RISE, 3.4)}
            <g pointerEvents="none">
              {Math.abs(dx) * u > 16 && (
                <text x={sx(p.x + dx / 2)} y={sy(p.y) + (dy > 1e-6 ? 15 : -7)} textAnchor="middle" {...label} fill={RUN}>
                  dx
                </text>
              )}
              {Math.abs(dy) * u > 16 && (
                <text x={sx(q.x) + (dx < 0 ? -6 : 6)} y={sy(p.y + dy / 2) + 4} textAnchor={dx < 0 ? 'end' : 'start'} {...label} fill={RISE}>
                  dy
                </text>
              )}
              <circle cx={sx(q.x)} cy={sy(q.y)} r={4} fill="var(--math-canvas-bg)" stroke={onTangent ? SLOPE : 'var(--math-axis)'} strokeWidth={2} />
            </g>

            <g
              data-drag="p"
              role="slider"
              tabIndex={0}
              aria-label="Point P on the curve"
              aria-valuemin={Math.round(CURVES[curve].range[0] / DEGREE)}
              aria-valuemax={Math.round(CURVES[curve].range[1] / DEGREE)}
              aria-valuenow={Math.round(theta / DEGREE)}
              aria-valuetext={where}
              style={{ cursor: 'grab' }}
              onKeyDown={keys(0.05, (by) => moveP(theta + by))}
            >
              <circle cx={sx(p.x)} cy={sy(p.y)} r={20} fill="transparent" />
              <circle cx={sx(p.x)} cy={sy(p.y)} r={8} fill={CURVE} stroke="var(--math-handle-ring)" strokeWidth={2} />
              <text x={sx(p.x) + 21 * Math.cos(angle + 2.4)} y={sy(p.y) - 21 * Math.sin(angle + 2.4) + 4} textAnchor="middle" {...label} fill={CURVE}>
                P
              </text>
            </g>
            <g
              data-drag="arrow"
              role="slider"
              tabIndex={0}
              aria-label="Direction of the step"
              aria-valuemin={-180}
              aria-valuemax={180}
              aria-valuenow={Math.round(Math.atan2(dy, dx) / DEGREE)}
              aria-valuetext={`${Math.round(Math.atan2(dy, dx) / DEGREE)} degrees, ${onTangent ? 'on the tangent' : 'not on the tangent'}`}
              style={{ cursor: 'grab' }}
              onKeyDown={keys(3 * DEGREE, (by) => turn(angle + by))}
            >
              <circle cx={sx(knob.x)} cy={sy(knob.y)} r={22} fill="transparent" />
              <path
                d="M11 0L-7 -9L-3 0L-7 9Z"
                transform={`translate(${sx(knob.x)} ${sy(knob.y)}) rotate(${-angle / DEGREE})`}
                fill="var(--math-parameter)"
                stroke="var(--math-handle-ring)"
                strokeWidth={1.5}
              />
            </g>

            {/* The balance: each bar starts where the last one ended */}
            <g pointerEvents="none">
              <text x={ledgerBox.x + 8} y={ledgerBox.y + 16} {...label} fill={MUTED} fontSize={11}>
                Change, enlarged ×{Number((1 / step.length).toFixed(1))}
              </text>
              <text x={zero} y={ledgerBox.y + 34} textAnchor="middle" {...label} fill={CURVE}>
                total {CURVES[curve].total}
              </text>
              <line x1={zero} y1={ledgerBox.y + 39} x2={zero} y2={ledgerBox.y + ledgerH - 6} stroke={CURVE} strokeWidth={2} />
              {ledger.colors.map((color, i) => {
                const x0 = starts[i];
                const x1 = x0 + barWidths[i];
                const top = ledgerBox.y + 58 + i * ROW;
                return (
                  <g key={names[i]}>
                    <text x={ledgerBox.x + 8} y={top - 5} {...label} fontSize={11} fill={color}>
                      {names[i]}
                    </text>
                    <text x={ledgerBox.x + ledgerBox.w - 8} y={top - 5} textAnchor="end" {...label} fontSize={11} fill={color}>
                      {signed(changes[i])}
                    </text>
                    <rect
                      x={Math.min(x0, x1)}
                      y={top}
                      width={Math.max(Math.abs(x1 - x0), 1)}
                      height={16}
                      {...fillFor(changes[i], color)}
                      stroke={color}
                      strokeDasharray={i === parts.length ? '3 2' : undefined}
                    />
                    {i < parts.length && <line x1={x1} y1={top + 16} x2={x1} y2={top + ROW} stroke={i === parts.length - 1 && onTangent ? SLOPE : color} strokeWidth={1.6} strokeDasharray="2 3" />}
                  </g>
                );
              })}
            </g>
          </svg>
        </div>

        <div className="viz-controls-row" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
          <label className="control-field">
            <div className="control-label-row">
              <span>Step length</span>
              <span className="mono-val">
                {formatNum(length, 2)}
                {cut && `, cut to ${formatNum(step.length, 2)} near an axis`}
              </span>
            </div>
            <input className="range-slider" type="range" min={0.04} max={0.5} step={0.01} value={length} onChange={(event) => setLength(Number(event.target.value))} />
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', opacity: found ? 1 : 0.6 }}>
            <input
              type="checkbox"
              checked={locked}
              disabled={!found}
              onChange={(event) => {
                setLocked(event.target.checked);
                if (!event.target.checked) return;
                setTask(null);
                setAngle(tangentAngle(curve, theta, angle));
              }}
            />
            {found ? 'Keep the step balanced while P moves' : 'Balance a step to unlock automatic balance'}
          </label>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Every step must keep the total</h2>
        </div>
        <p style={{ margin: 0 }}>
          {squares
            ? 'The legs of the triangle are the sides of the two squares. By Pythagoras, their areas add to 4 wherever P is on the circle. Drag P, or drag a square.'
            : curve === 'tilted'
              ? 'The box between P and the axes has area xy. A step changes it by two strips, y·dx and x·dy, as in the product rule. The total subtracts xy, so a strip that makes xy larger makes the total smaller.'
              : 'The term 3·xy changes by three pairs of strips, 3(y·dx + x·dy), as on the tilted ellipse. Each bar collects everything that dx changes, or everything that dy changes.'}
        </p>
        <div className="math-readout-box">
          {(found ? ledger.rows : ledger.rows.slice(0, 1)).map(([name, tex]) => (
            <div key={name} className="readout-row" style={{ flexWrap: 'wrap' }}>
              <span>{name}</span>
              <MathTex tex={tex} />
            </div>
          ))}
        </div>
        <p style={{ margin: 0 }}>
          Solid means the total gains. Hatched means it loses.
          {squares && ' When a square shrinks, its two strips overlap. That corner is taken twice, so one is given back.'}
        </p>
        <div className="prompt-list">
          {TASKS.map((item, i) => (
            <button key={item.title} type="button" className={`prompt-card ${task === i ? 'is-active' : ''}`} onClick={() => start(i)}>
              <span className="prompt-title">
                {i + 1}. {item.title}
              </span>
              <span className="prompt-desc">{item.hint}</span>
            </button>
          ))}
        </div>
      </aside>
    </div>
  );
}

export default ImplicitCurvesViz;
