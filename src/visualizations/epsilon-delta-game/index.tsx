import { useLayoutEffect, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import { clamp, createPlotTransform, formatNum } from '../shared/plot';
import {
  A,
  CURVES,
  DELTA,
  EPSILON,
  escapingInput,
  L_START,
  largestDelta,
  reach,
  SIDES,
  wins,
  type Curve,
  type Side,
} from './math';

type Handle = 'epsilon' | 'delta' | 'delta-left' | 'L' | 'dot';

// Room in px for the shadow beside the y-axis and for the distances under the x-axis.
const LEFT = 56;
const BOTTOM = 66;
const Y_MAX = 3.6;
const LANE = 10;

const AREA = 'var(--math-area)';
const SECANT = 'var(--math-secant)';
const CURVE = 'var(--math-curve)';
const ESCAPE = 'var(--math-tangent)';

// Enough places for a halved ε, such as 0.1125, to print exactly.
const num = (value: number) => String(Number(formatNum(value, 6)));
// Rounds down, so a printed distance is never too large to use as δ.
const distance = (value: number) => num(Math.floor(value * 1000 + 1e-6) / 1000);
const snap = (value: number, step: number) => Number((Math.round(value / step) * step).toFixed(4));
const laneX = (side: Side) => LEFT - (side < 0 ? 2 : 1) * (LANE + 3);

export function EpsilonDeltaGameViz() {
  const [curve, setCurve] = useState(CURVES[0]);
  const [epsilon, setEpsilon] = useState(curve.start.epsilon);
  const [delta, setDelta] = useState(curve.start.delta);
  const [L, setL] = useState(L_START);
  const [dotY, setDotY] = useState(L_START);
  // The shadow stays hidden until the student commits to an answer for this ε.
  const [answer, setAnswer] = useState<'delta' | 'none' | null>(null);
  const [traced, setTraced] = useState(false);
  const [boxes, setBoxes] = useState<Array<{ epsilon: number; delta: number }>>([]);
  const [width, setWidth] = useState(700);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const drag = useRef<{ handle: Handle; grip: number } | null>(null);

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

  const isJump = curve.id === 'jump';
  const best = largestDelta(curve, L, epsilon);
  const fits = wins(curve, L, epsilon, delta);
  // A δ wins only when it is offered: the claim that none works is judged on its own.
  const won = answer === 'delta' && fits;
  const canHalve = epsilon / 2 >= EPSILON.min;

  const choose = (next: Curve) => {
    setCurve(next);
    setEpsilon(next.start.epsilon);
    setDelta(next.start.delta);
    setL(L_START);
    setDotY(L_START);
    setAnswer(null);
    setTraced(false);
    setBoxes([]);
  };
  // A new ε is a new round. A box that won stays as an outline.
  const nameEpsilon = (value: number) => {
    const next = clamp(value, EPSILON.min, EPSILON.max);
    if (next === epsilon) return;
    if (won) setBoxes((all) => [...all.filter((b) => b.epsilon > epsilon), { epsilon, delta }]);
    setEpsilon(next);
    setAnswer(null);
    setTraced(false);
  };
  const moveDelta = (value: number) => {
    const next = clamp(snap(value, 0.01), DELTA.min, DELTA.max);
    setDelta(next);
    if (answer && wins(curve, L, epsilon, next)) {
      setAnswer('delta');
      setTraced(true);
    }
  };
  const moveL = (value: number) => {
    setL(clamp(snap(value, 0.05), 1.4, 2.6));
    setBoxes([]);
  };
  const moveDot = (value: number) => setDotY(clamp(snap(value, 0.05), 0.2, 3.4));
  const check = () => {
    setAnswer('delta');
    if (fits) setTraced(true);
  };
  const sayNone = () => {
    setAnswer('none');
    setTraced(true);
  };

  const xMax = width < 500 ? 3.3 : 4;
  const unit = (width - LEFT) / xMax;
  const height = Y_MAX * unit + BOTTOM;
  const plot = createPlotTransform(
    { xMin: -LEFT / unit, xMax, yMin: -BOTTOM / unit, yMax: Y_MAX },
    width,
    height,
  );
  const { toScreenX: sx, toScreenY: sy } = plot;
  const originY = sy(0);
  const ax = sx(A);
  const top = sy(L + epsilon);
  const bottom = sy(L - epsilon);

  const path = (from: number, to: number, side: Side) =>
    Array.from({ length: 41 }, (_, i) => {
      const x = from + ((to - from) * i) / 40;
      return `${i ? 'L' : 'M'}${sx(x).toFixed(1)} ${sy(curve.f(x, side)).toFixed(1)}`;
    }).join('');

  const sides = SIDES.map((side) => {
    const room = reach(curve, L, epsilon, side);
    // Inputs closer to a than this stay in the band; the rest of the window escapes.
    const inside = clamp(room, 0, delta);
    return { side, room, inside, escapes: delta > inside + 1e-9 };
  });
  const escaping = sides
    .filter((s) => s.escapes)
    .sort((p, q) => q.side * curve.f(A + q.side * delta, q.side) - q.side * L - (p.side * curve.f(A + p.side * delta, p.side) - p.side * L))[0];
  const example = escaping && escapingInput(curve, L, epsilon, delta, escaping.side);

  // On a phone, a wide window leaves no room between its edge and the x label.
  const deltaFits = sx(A + delta) + 80 < width;

  const pointer = (event: React.PointerEvent) => {
    const rect = svgRef.current!.getBoundingClientRect();
    return { x: plot.toWorldX(event.clientX - rect.left), y: plot.toWorldY(event.clientY - rect.top) };
  };
  const handles: Record<Handle, { value: number; read: (p: { x: number; y: number }) => number; move: (v: number) => void }> = {
    epsilon: { value: epsilon, read: (p) => p.y - L, move: (v) => nameEpsilon(snap(v, 0.01)) },
    delta: { value: delta, read: (p) => p.x - A, move: moveDelta },
    'delta-left': { value: delta, read: (p) => A - p.x, move: moveDelta },
    L: { value: L, read: (p) => p.y, move: moveL },
    dot: { value: dotY, read: (p) => p.y, move: moveDot },
  };
  const sliderProps = (handle: Handle, name: string, step: number, min: number, max: number) => ({
    'data-drag': handle,
    role: 'slider',
    tabIndex: 0,
    'aria-label': name,
    'aria-orientation': handle === 'delta' ? ('horizontal' as const) : ('vertical' as const),
    'aria-valuemin': min,
    'aria-valuemax': max,
    'aria-valuenow': handles[handle].value,
    style: { cursor: handle === 'delta' ? 'ew-resize' : 'ns-resize' },
    onKeyDown: (event: React.KeyboardEvent) => {
      const by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[event.key];
      if (!by) return;
      event.preventDefault();
      handles[handle].move(handles[handle].value + by * step);
    },
  });

  const label = {
    fontSize: 12,
    fontWeight: 700,
    fontFamily: 'var(--font-mono)',
    stroke: 'var(--math-canvas-bg)',
    strokeWidth: 4,
    paintOrder: 'stroke',
  } as const;

  const shownBest = traced && best !== null;
  const status = !answer
    ? `The other player names ε = ${num(epsilon)}. Will δ = ${num(delta)} keep every output inside the band?`
    : won
      ? `You win. Every x closer than ${num(delta)} to 1.5, other than 1.5 itself, lands inside the band.`
      : answer === 'none'
        ? best === null
          ? `Right. With L = ${num(L)}, no δ wins at ε = ${num(epsilon)}.`
          : `“No δ works” is wrong for L = ${num(L)} and ε = ${num(epsilon)}. ${
              fits
                ? `Your own δ = ${num(delta)} already keeps every output inside the band.`
                : 'The band edges show how large δ can be.'
            }`
        : traced
          ? `δ = ${num(delta)} fails: part of the shadow is outside the band.${shownBest ? ' Try a smaller δ.' : ''}`
          : `δ = ${num(delta)} fails: x = ${num(example!.x)} is in the window, but its output escapes. Try a smaller δ, or say that none works.`;

  const dotOut = Math.abs(dotY - L) >= epsilon - 1e-9;
  const drawnBoxes = boxes.filter((b) => b.epsilon > epsilon);
  const lastBox = boxes[boxes.length - 1];
  const reaches = sides.map((s) => distance(s.room));
  const why = (() => {
    if (!answer) {
      if (lastBox?.delta === delta && epsilon < lastBox.epsilon)
        return 'The window is the one that won before, but the band is now narrower. Decide whether it still wins before you check.';
      if (lastBox?.delta === delta && epsilon > lastBox.epsilon)
        return 'The window is the one that won before, and the band is now wider. Can the old window fail? Decide before you check.';
      return 'The band holds the outputs that are allowed. The window holds the inputs you accept. Set δ, decide whether it wins, then check.';
    }
    if (best === null && traced)
      return epsilon <= 0.6 + 1e-9
        ? `Close to 1.5, the left side stays near 1.4 and the right side near 2.6. They are 1.2 apart, and this band is ${
            epsilon === 0.6 ? '1.2 tall, but its edges do not count as inside' : `only ${num(2 * epsilon)} tall`
          }. Move L: no height lets the band hold both. One ε with no answer is enough, so there is no limit.`
        : `With L = ${num(L)}, one side of the jump starts outside the band, so no window is small enough. Move L.`;
    if (!traced)
      return 'The bars on the y-axis are the shadow of your window: every output it gives. You win when the whole shadow is inside the band. Now drag δ and watch the shadow.';
    if (isJump)
      return `Any δ up to ${distance(best!)} answers this one ε. That does not show that the limit is ${num(L)}, because the other player can name any ε. What happens when ε is halved?`;
    const source =
      curve.id === 'line'
        ? `Follow each band edge to the line and down. The line rises 1.6 for every 1 across, so a rise of ε takes a run of ε ÷ 1.6 ${Math.abs(Number(distance(best!)) - best!) < 1e-9 ? '=' : '≈'} ${distance(best!)}. That is the largest δ. It is less than ε because the line is steeper than 1.`
        : `Follow each band edge to the curve and down. They land ${reaches[0]} to the left and ${reaches[1]} to the right. The window reaches equally far both ways, so the shorter distance is the largest δ. The curve is steeper on that side.`;
    return `${source} Any smaller δ also wins.`;
  })();

  const primary = !answer || (answer === 'none' && fits)
    ? { text: 'Check δ', run: check }
    : won && canHalve
      ? { text: 'Next round: halve ε', run: () => nameEpsilon(epsilon / 2) }
      : !won && !traced
        ? { text: 'Follow the band edges', run: () => setTraced(true) }
        : !won && best !== null
          ? { text: 'Use the largest δ', run: () => moveDelta(Math.floor(best * 100 + 1e-6) / 100) }
          : { text: 'Start again', run: () => choose(curve) };
  const noneOff = won || shownBest || answer === 'none';

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Choose a curve">
            {CURVES.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`btn btn-sm ${curve === item ? 'is-selected' : ''}`}
                aria-pressed={curve === item}
                onClick={() => choose(item)}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <p aria-live="polite" style={{ margin: '0 0 0.6rem', minHeight: width < 500 ? '4.8em' : '3.2em' }}>
          {status}
        </p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.75rem' }}>
          <button type="button" className="btn btn-sm btn-primary" onClick={primary.run}>
            {primary.text}
          </button>
          <button
            type="button"
            className="btn btn-sm"
            aria-disabled={noneOff}
            style={{ opacity: noneOff ? 0.45 : 1 }}
            onClick={() => !noneOff && sayNone()}
          >
            No δ works
          </button>
        </div>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            viewBox={`0 0 ${width} ${height}`}
            style={{ aspectRatio: `${width} / ${height}`, touchAction: 'pan-y' }}
            role="group"
            aria-label={`${curve.label} with a band of half-height ${num(epsilon)} around ${num(L)} and a window of half-width ${num(delta)} around 1.5`}
            onPointerDown={(event) => {
              const handle = (event.target as Element).closest('[data-drag]')?.getAttribute('data-drag') as Handle | null;
              if (!handle) return;
              event.currentTarget.setPointerCapture(event.pointerId);
              drag.current = { handle, grip: handles[handle].value - handles[handle].read(pointer(event)) };
            }}
            onPointerMove={(event) => {
              if (!drag.current) return;
              const { handle, grip } = drag.current;
              handles[handle].move(handles[handle].read(pointer(event)) + grip);
            }}
            onPointerUp={() => (drag.current = null)}
            onPointerCancel={() => (drag.current = null)}
          >
            <defs>
              <pattern id="ed-right" width={5} height={5} patternUnits="userSpaceOnUse">
                <rect width={5} height={3} fill={AREA} />
              </pattern>
              <pattern id="ed-escape" width={5} height={5} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <rect width={2.5} height={5} fill={ESCAPE} />
              </pattern>
            </defs>
            <PlotGrid transform={plot} xLabel="x" yLabel="y" />

            {/* The band the other player allows, and the window the student chooses */}
            <rect x={0} y={top} width={width} height={bottom - top} fill={AREA} opacity={0.14} />
            <rect x={sx(A - delta)} y={0} width={sx(A + delta) - sx(A - delta)} height={originY} fill={SECANT} opacity={0.13} />
            {[top, bottom].map((y) => (
              <line key={y} x1={0} y1={y} x2={width} y2={y} stroke={AREA} strokeWidth={1.6} />
            ))}
            {SIDES.map((side) => (
              <line key={side} x1={sx(A + side * delta)} y1={0} x2={sx(A + side * delta)} y2={originY} stroke={SECANT} strokeWidth={1.6} />
            ))}
            <line x1={0} y1={sy(L)} x2={width} y2={sy(L)} stroke={AREA} strokeDasharray="2 5" />
            <line x1={ax} y1={0} x2={ax} y2={originY} stroke="var(--math-canvas-bg)" strokeWidth={4} />
            <line x1={ax} y1={0} x2={ax} y2={originY} stroke={SECANT} strokeDasharray="2 5" />

            {/* Winning boxes from earlier rounds */}
            {drawnBoxes.map((b) => (
              <rect
                key={b.epsilon}
                x={sx(A - b.delta)}
                y={sy(L + b.epsilon)}
                width={sx(A + b.delta) - sx(A - b.delta)}
                height={sy(L - b.epsilon) - sy(L + b.epsilon)}
                fill="none"
                stroke="var(--math-axis)"
                strokeWidth={1.5}
                opacity={0.6}
              />
            ))}

            {/* Every output of the window, carried across to the y-axis */}
            {answer &&
              sides.map(({ side, inside, escapes }) => {
                const y = (d: number) => sy(curve.f(A + side * d, side));
                const bar = (from: number, to: number, fill: string) => (
                  <rect
                    x={laneX(side)}
                    y={Math.min(y(from), y(to))}
                    width={LANE}
                    height={Math.abs(y(from) - y(to))}
                    fill={fill}
                    stroke={fill === 'url(#ed-escape)' ? ESCAPE : AREA}
                  />
                );
                return (
                  <g key={side}>
                    {Array.from({ length: 7 }, (_, i) => {
                      const d = (delta * (i + 1)) / 7;
                      return (
                        <line
                          key={i}
                          x1={sx(A + side * d)}
                          y1={y(d)}
                          x2={laneX(side) + LANE}
                          y2={y(d)}
                          stroke={d > inside + 1e-9 ? ESCAPE : AREA}
                          opacity={0.4}
                        />
                      );
                    })}
                    {inside > 0 && bar(0, inside, side < 0 ? AREA : 'url(#ed-right)')}
                    {escapes && bar(inside, delta, 'url(#ed-escape)')}
                    {escapes && (
                      <text
                        transform={`translate(${laneX(-1) - 6} ${Math.max(28, (y(inside) + y(delta)) / 2)}) rotate(-90)`}
                        textAnchor="middle"
                        {...label}
                        fontSize={11}
                        fill={ESCAPE}
                      >
                        escapes
                      </text>
                    )}
                  </g>
                );
              })}

            <path
              d={path(plot.bounds.xMin, A, -1) + path(A, xMax, 1)}
              fill="none"
              stroke={CURVE}
              strokeWidth="var(--math-curve-width)"
            />
            {answer &&
              sides.map(({ side, inside, escapes }) => (
                <g key={side} fill="none" strokeWidth={5}>
                  <path d={path(A, A + side * inside, side)} stroke={CURVE} />
                  {escapes && <path d={path(A + side * inside, A + side * delta, side)} stroke={ESCAPE} />}
                </g>
              ))}

            {won && (
              <rect
                x={sx(A - delta)}
                y={top}
                width={sx(A + delta) - sx(A - delta)}
                height={bottom - top}
                fill="none"
                stroke={AREA}
                strokeWidth={3}
              />
            )}

            {/* The band edges, read backward: across to the curve, then down to an input */}
            {traced &&
              sides.map(({ side, room }) => {
                const y = side > 0 ? top : bottom;
                const x = sx(A + side * Math.max(room, 0));
                if (room <= 1e-9)
                  // On the side of a that the other branch leaves empty, clear of the ε and L labels.
                  return (
                    <text key={side} x={ax - side * 10} y={y + (side > 0 ? -8 : 17)} textAnchor={side > 0 ? 'end' : 'start'} {...label} fill={AREA}>
                      no curve
                    </text>
                  );
                if (best === null) return null;
                const shorter = room < best + 1e-9;
                return (
                  <g key={side}>
                    <line x1={LEFT} y1={y} x2={x} y2={y} stroke={AREA} strokeWidth={3} strokeDasharray="7 4" />
                    <line x1={x} y1={y} x2={x} y2={originY + 44} stroke={SECANT} strokeWidth={2.5} strokeDasharray="7 4" />
                    <circle cx={x} cy={y} r={4.5} fill={CURVE} />
                    <line x1={ax} y1={originY + 44} x2={x} y2={originY + 44} stroke={SECANT} strokeWidth={shorter ? 6 : 2} />
                    <text x={x + side * 6} y={originY + 48} textAnchor={side > 0 ? 'start' : 'end'} {...label} fill={SECANT}>
                      {distance(room)}
                    </text>
                  </g>
                );
              })}

            {/* One input that escapes, followed up and across */}
            {answer && !traced && example && (
              <g>
                <path
                  d={`M${sx(example.x)} ${originY}V${sy(example.y)}H${LEFT}`}
                  fill="none"
                  stroke={ESCAPE}
                  strokeWidth={2}
                  strokeDasharray="5 4"
                />
                <circle cx={sx(example.x)} cy={sy(example.y)} r={5} fill={ESCAPE} />
                <text
                  x={sx(example.x) - escaping.side * 8}
                  y={sy(example.y) + (escaping.side > 0 ? -9 : 18)}
                  textAnchor={escaping.side > 0 ? 'end' : 'start'}
                  {...label}
                  fill={ESCAPE}
                >
                  f({num(example.x)}) = {num(example.y)}
                </text>
              </g>
            )}

            {/* The value at a is not part of the window */}
            {SIDES.map((side) => (
              <circle key={side} cx={ax} cy={sy(curve.f(A, side))} r={5.5} fill="var(--math-canvas-bg)" stroke={CURVE} strokeWidth={2.4} />
            ))}
            <g {...sliderProps('dot', 'Value of f at 1.5', 0.05, 0.2, 3.4)}>
              <circle cx={ax} cy={sy(dotY)} r={20} fill="transparent" />
              <circle cx={ax} cy={sy(dotY)} r={7} fill={CURVE} stroke="var(--math-handle-ring)" strokeWidth={2} />
            </g>

            {/* δ: either edge moves both */}
            {SIDES.map((side) => (
              <line key={side} x1={ax + side * 5} y1={originY} x2={sx(A + side * delta)} y2={originY} stroke={SECANT} strokeWidth={5} />
            ))}
            <circle cx={ax} cy={originY} r={4.5} fill="var(--math-canvas-bg)" stroke={SECANT} strokeWidth={2} />
            {SIDES.map((side) => (
              <g
                key={side}
                transform={`translate(${sx(A + side * delta)} ${originY})`}
                {...(side > 0
                  ? sliderProps('delta', 'Window half-width δ', 0.01, DELTA.min, DELTA.max)
                  : { 'data-drag': 'delta-left', style: { cursor: 'ew-resize' } })}
              >
                <rect x={side > 0 ? -8 : -36} y={-12} width={44} height={44} fill="transparent" />
                <path d="M0 4L9 20H-9Z" fill={SECANT} stroke="var(--math-handle-ring)" strokeWidth={1.5} />
              </g>
            ))}
            <text x={sx(A + delta) + (deltaFits ? 14 : -14)} y={originY + 19} textAnchor={deltaFits ? 'start' : 'end'} {...label} fill={SECANT} pointerEvents="none">
              δ = {num(delta)}
            </text>

            <text x={width - (isJump ? 78 : 40)} y={sy(L) + 4} textAnchor="end" {...label} fill={AREA}>
              L = {num(L)}
            </text>
            {isJump && (
              <g {...sliderProps('L', 'Proposed limit L', 0.05, 1.4, 2.6)}>
                <rect x={width - 76} y={sy(L) - 22} width={36} height={44} fill="transparent" />
                <path d="M0 -13L7 -3H-7ZM0 13L7 3H-7Z" transform={`translate(${width - 58} ${sy(L)})`} fill={AREA} />
              </g>
            )}
            <text x={width - 36} y={top < 20 ? top + 17 : top - 7} textAnchor="end" {...label} fill={AREA}>
              ε = {num(epsilon)}
            </text>
            <g {...sliderProps('epsilon', 'Band half-height ε', 0.01, EPSILON.min, EPSILON.max)}>
              <rect x={width - 40} y={top - 22} width={40} height={44} fill="transparent" />
              <path d="M0 -13L7 -3H-7ZM0 13L7 3H-7Z" transform={`translate(${width - 18} ${top})`} fill={AREA} />
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: CURVE }} />
            <MathTex tex={curve.tex} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: AREA }} />
            outputs: solid from the left, striped from the right
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: SECANT }} />
            inputs
          </span>
          <span className="legend-item">
            <span style={{ color: CURVE }}>●</span> f(1.5): drag it
          </span>
        </div>

        <div className="viz-controls-row" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', columnGap: '2rem' }}>
          <label className="control-field">
            <div className="control-label-row">
              <span>Band ε (starts a new round)</span>
              <span className="mono-val">{num(epsilon)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              aria-label="Band ε"
              min={EPSILON.min}
              max={EPSILON.max}
              step={0.005}
              value={epsilon}
              onChange={(e) => nameEpsilon(Number(e.target.value))}
            />
          </label>
          <label className="control-field">
            <div className="control-label-row">
              <span>Your window δ</span>
              <span className="mono-val">{num(delta)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              aria-label="Your window δ"
              min={DELTA.min}
              max={DELTA.max}
              step={0.01}
              value={delta}
              onChange={(e) => moveDelta(Number(e.target.value))}
            />
          </label>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <h2 className="panel-heading">They name ε. You answer with δ.</h2>
        <div className="insight-callout" aria-live="polite">
          <div>{why}</div>
          {won && dotOut && (
            <div style={{ marginTop: '0.6rem' }}>
              f(1.5) = {num(dotY)} is outside the band, and you still win. The window leaves out 1.5 itself.
            </div>
          )}
          {won && !dotOut && boxes.length === 0 && (
            <div style={{ marginTop: '0.6rem' }}>Can you spoil this win by dragging the dot at x = 1.5?</div>
          )}
          {won && !isJump && (drawnBoxes.length > 0 || !canHalve) && (
            <div style={{ marginTop: '0.6rem' }}>
              {drawnBoxes.length > 0 && 'The outlines are your earlier wins. '}
              Winning rounds alone do not prove that the limit is 2.{' '}
              {curve.id === 'line'
                ? 'The rule does: whatever ε is named, δ = ε ÷ 1.6 answers it, so there is no need to play every round.'
                : 'This does: however thin the band is, both edges still meet the curve, one on each side of 1.5. The shorter distance is always more than 0, so it is always an answer. On Jump, the edges of a thin band miss the curve.'}
            </div>
          )}
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span style={{ color: AREA }}>For every ε &gt; 0</span>
            <span>the other player’s band</span>
          </div>
          <div className="readout-row">
            <span style={{ color: SECANT }}>there is a δ &gt; 0</span>
            <span>your window</span>
          </div>
          <div className="readout-row">
            <span>so each x with</span>
            <span style={{ color: SECANT }}>
              <MathTex tex={`0 < |x - 1.5| < ${num(delta)}`} />
            </span>
          </div>
          <div className="readout-row">
            <span>must give</span>
            <span style={{ color: AREA }}>
              <MathTex tex={`|f(x) - ${num(L)}| < ${num(epsilon)}`} />
            </span>
          </div>
        </div>
      </aside>
    </div>
  );
}

export default EpsilonDeltaGameViz;
