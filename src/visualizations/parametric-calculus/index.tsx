import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import { arrowHead2D } from '../shared/projection3d';
import { buildPolylinePath, clamp, createPlotTransform, formatNum } from '../shared/plot';
import {
  CURVES,
  LOOP_CROSSING_T,
  T_STEPS,
  accumulate,
  evaluate,
  formatRate,
  getCurve,
  landmarks,
  nearestT,
  sampleCurve,
  snapT,
  tangentDirection,
  tangentState,
  timeSlices,
  timeStep,
  type CurveId,
  type CurvePoint,
} from './math';

type Mode = 'slope' | 'length' | 'area';
type Rate = 'dx' | 'dy' | 'speed' | 'areaRate';

const DX = 'var(--math-secant)';
const DY = 'var(--math-area)';
const DS = 'var(--math-tangent)';
const GRAPH_PAD = 10;

interface Prompt {
  title: string;
  ask: string;
  curve: CurveId;
  t: number;
}

const MODES: Record<Mode, { label: string; use: string; tex: string; rates: Rate[]; prompts: Prompt[] }> = {
  slope: {
    label: 'Slope: divide the legs',
    use: 'Rise over run. The time cancels, leaving the slope of the curve.',
    tex: String.raw`\frac{dy}{dx} = \frac{dy/dt}{dx/dt}`,
    rates: ['dx', 'dy'],
    prompts: [
      {
        title: 'One point, two visits',
        ask: 'The path will cross itself at (1, 0). Will its slope be the same both times? Drag the point through both visits.',
        curve: 'loop',
        t: -2,
      },
      {
        title: 'Both legs vanish',
        ask: 'At t = π/2 both rates are 0. Does the tip still have a tangent? Decide, then drag there.',
        curve: 'astroid',
        t: Math.PI / 5,
      },
    ],
  },
  length: {
    label: 'Length: add up the hypotenuse',
    use: 'Pythagoras gives the speed. Speed × dt is one short hypotenuse, ds. The smaller dt is, the closer ds hugs the curve and the closer the sum gets to its length.',
    tex: String.raw`L = \int \sqrt{\left(\tfrac{dx}{dt}\right)^2 + \left(\tfrac{dy}{dt}\right)^2}\,dt`,
    rates: ['speed'],
    prompts: [
      {
        title: 'How far does the rim point go?',
        ask: 'The wheel has radius 1 and rolls forward 2π ≈ 6.28. Guess the length of the arch, then press Play.',
        curve: 'cycloid',
        t: 0,
      },
      {
        title: 'Back where you started',
        ask: 'Between its two visits to (1, 0) the point has no net change in position. Did the distance return to its old value too? Drag to the second visit and compare.',
        curve: 'loop',
        t: snapT('loop', -LOOP_CROSSING_T),
      },
    ],
  },
  area: {
    label: 'Area: multiply by the height',
    use: 'Each strip is y tall and dx = (dx/dt) · dt wide. Moving left makes dx negative, so the strip changes sign. The smaller dt is, the less each strip misses or overshoots the curve.',
    tex: String.raw`A = \int y\,\frac{dx}{dt}\,dt`,
    rates: ['areaRate'],
    prompts: [
      {
        title: 'How many wheels fill the arch?',
        ask: 'Guess how many copies of the wheel have the same total area as the arch. Then press Play.',
        curve: 'cycloid',
        t: 0,
      },
      {
        title: 'Above the axis, so positive?',
        ask: 'The top half of the astroid is above the axis. Will its area count as positive? Move t from 0 to π.',
        curve: 'astroid',
        t: 0,
      },
    ],
  },
};

const RATE_STYLE: Record<Rate, { color: string; label: string }> = {
  dx: { color: DX, label: 'dx/dt' },
  dy: { color: DY, label: 'dy/dt' },
  speed: { color: DS, label: 'speed' },
  areaRate: { color: DY, label: 'y · dx/dt' },
};

const num = (value: number) => formatNum(value).replace('-', '−');

/** What the current state shows, in one or two sentences. */
function describe(curve: CurveId, mode: Mode, p: CurvePoint): string {
  const { tMin, tMax } = getCurve(curve);
  const state = tangentState(p);
  const atEnd = p.t > tMax - 1e-6;
  const secondVisit = curve === 'loop' && Math.abs(p.t - LOOP_CROSSING_T) < 0.02;

  if (mode === 'slope') {
    if (state === 'stopped') {
      const vertical = tangentDirection(curve, p).y !== 0;
      return `Both rates are 0: the point stops for an instant and 0/0 gives no slope. The slopes just beside this tip ${vertical ? 'get steeper without limit, so its tangent is vertical' : 'approach 0, so its tangent is horizontal'}.`;
    }
    if (state === 'vertical') return 'dx/dt = 0, so only the vertical leg is left. The tangent is vertical and dy/dx is undefined.';
    if (state === 'horizontal') return 'dy/dt = 0, so only the horizontal leg is left. The tangent is horizontal and dy/dx = 0.';
    if (secondVisit) return 'Same point, different legs. dy/dt is the same as on the first visit, but dx/dt has changed sign. The two slopes are opposite.';
    const heading = `${p.dy > 0 ? 'up' : 'down'} and to the ${p.dx > 0 ? 'right' : 'left'}`;
    return p.dx * p.dy > 0
      ? `The point is moving ${heading}. The rates have the same sign, so the slope is positive.`
      : `The point is moving ${heading}. The rates have opposite signs, so the slope is negative.`;
  }

  if (mode === 'length') {
    if (p.t < tMin + 1e-6) return 'No distance yet. Move t to start adding bands.';
    if (atEnd && curve === 'cycloid') return 'The arch is exactly 8 long: four wheel diameters laid end to end, with no π in it.';
    if (atEnd) return 'The path is finished. Its length is the whole area under the speed graph.';
    if (secondVisit) {
      const first = num(accumulate(curve, 'speed', snapT(curve, -LOOP_CROSSING_T)));
      return `On the way around, dx and dy were each positive for a while and negative for a while, so x and y came back. Speed is never negative, so the distance only grew: ${first} at the first visit, ${num(accumulate(curve, 'speed', p.t))} now.`;
    }
    if (state === 'stopped') return 'The speed is 0 here. The graph touches the axis, and the bands on the curve shrink toward this point.';
    return 'The dashed column is speed tall and dt wide, so its area is ds: the hypotenuse of the next small step. The faster the point moves, the longer that step.';
  }

  if (p.t < tMin + 1e-6) return 'Nothing is swept yet. Move t to start adding strips.';
  if (atEnd && curve === 'cycloid') return 'The arch has exactly the area of three wheels: 3π.';
  if (atEnd && curve === 'astroid') return 'The size, 3π/2, is the enclosed area. It is negative because this path runs counterclockwise.';
  if (atEnd) return 'The path is finished. The striped strips subtracted more than the plain ones added, so the total is negative.';
  if (curve === 'astroid' && Math.abs(p.t - Math.PI) < 1e-6) {
    return 'The whole top half counted as negative. y was positive, but the point moved left, so every dx was negative. Going left to right over the same half would give +2.36.';
  }
  if (Math.abs(p.areaRate) < 1e-6) return 'y · dx/dt = 0 here, so no area is being added at this instant.';
  return `The point is ${p.y > 0 ? 'above' : 'below'} the axis and moving ${p.dx > 0 ? 'right' : 'left'}, so y · dx is ${p.areaRate > 0 ? 'positive: this strip adds' : 'negative: this strip subtracts'}.`;
}

export function ParametricCalculusViz() {
  const [curve, setCurve] = useState<CurveId>('loop');
  const [mode, setMode] = useState<Mode>('slope');
  const [t, setT] = useState(getCurve('loop').defaultT);
  const [isPlaying, setIsPlaying] = useState(false);
  const [drag, setDrag] = useState<'point' | 'time' | null>(null);
  const [activePrompt, setActivePrompt] = useState('');
  const [width, setWidth] = useState(680);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const meta = getCurve(curve);
  const { tMin, tMax, frame } = meta;
  const { rates, prompts, use, tex } = MODES[mode];
  const p = useMemo(() => evaluate(curve, t), [curve, t]);

  // One SVG unit is one CSS pixel, so text stays readable at every width.
  useLayoutEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(240, entry.contentRect.width)));
    observer.observe(svg);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!isPlaying) return;
    let last: number | null = null;
    let raf = requestAnimationFrame(function tick(now) {
      const elapsed = last === null ? 0 : Math.min(0.05, (now - last) / 1000);
      last = now;
      setT((prev) => Math.min(tMax, prev + (elapsed * (tMax - tMin)) / 7));
      raf = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(raf);
  }, [isPlaying, tMin, tMax]);

  // Stop at the end so the finished total stays on screen.
  useEffect(() => {
    if (t >= tMax) setIsPlaying(false);
  }, [t, tMax]);

  const moveTo = (nextT: number) => {
    setIsPlaying(false);
    setT(nextT);
  };

  // Plane: equal scales on both axes.
  const planeH = clamp(width * 0.55, 230, 420);
  const cy = curve === 'cycloid' && mode === 'area' ? -0.05 : frame.cy; // room for the wheels
  const unit = Math.min(width / frame.width, planeH / frame.height);
  const plane = useMemo(
    () =>
      createPlotTransform(
        {
          xMin: frame.cx - width / unit / 2,
          xMax: frame.cx + width / unit / 2,
          yMin: cy - planeH / unit / 2,
          yMax: cy + planeH / unit / 2,
        },
        width,
        planeH,
      ),
    [frame, cy, width, planeH, unit],
  );
  const X = plane.toScreenX;
  const Y = plane.toScreenY;

  // Graph against t. In slope mode, rates use the arrow's pixels per unit, so bar and leg lengths match.
  const samples = useMemo(() => sampleCurve(curve, tMin, tMax), [curve, tMin, tMax]);
  const arrowScale = (0.26 * planeH) / Math.max(...samples.map((s) => s.speed));
  const graphH = planeH * 0.47;
  const graphTop = planeH + (mode === 'slope' ? 30 : 48);
  const svgH = graphTop + graphH + 24;
  const values = samples.flatMap((s) => rates.map((r) => s[r]));
  const low = Math.min(0, ...values);
  const high = Math.max(0, ...values);
  const rateScale = mode === 'slope' ? arrowScale : (graphH - 8) / (high - low);
  const zeroY = graphTop + graphH + low * rateScale;
  const gx = (time: number) => GRAPH_PAD + ((time - tMin) / (tMax - tMin)) * (width - 2 * GRAPH_PAD);
  const gy = (value: number) => zeroY - value * rateScale;

  const slices = useMemo(() => (mode === 'slope' ? [] : timeSlices(curve, t)), [curve, mode, t]);
  const total = useMemo(
    () => (mode === 'slope' ? 0 : accumulate(curve, mode === 'length' ? 'speed' : 'areaRate', t)),
    [curve, mode, t],
  );
  const wheels = total / Math.PI;

  const toLocal = (event: React.PointerEvent) => {
    const rect = svgRef.current!.getBoundingClientRect();
    return {
      sx: ((event.clientX - rect.left) * width) / rect.width,
      sy: ((event.clientY - rect.top) * svgH) / rect.height,
    };
  };
  const timeAt = (sx: number) =>
    snapT(curve, tMin + ((sx - GRAPH_PAD) / (width - 2 * GRAPH_PAD)) * (tMax - tMin));

  const startDrag = (kind: 'point' | 'time') => (event: React.PointerEvent<SVGElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    setDrag(kind);
    moveTo(kind === 'time' ? timeAt(toLocal(event).sx) : t);
  };
  const onPointerMove = (event: React.PointerEvent) => {
    if (!drag) return;
    const { sx, sy } = toLocal(event);
    moveTo(
      drag === 'time' ? timeAt(sx) : nearestT(curve, plane.toWorldX(sx), plane.toWorldY(sy), t, 10 / unit),
    );
  };

  const px = X(p.x);
  const py = Y(p.y);
  // Slope shows the rates themselves. Length and area show them times dt, at the plane's own scale.
  const dt = timeStep(curve, t);
  const legScale = mode === 'slope' ? arrowScale : unit * dt;
  const tipX = px + p.dx * legScale;
  const tipY = py - p.dy * legScale;
  const legSuffix = mode === 'slope' ? '/dt' : '';
  // Below the leg when the triangle is above it. At a horizontal tangent, away from the landmark label.
  const dxLabelBelow = mode === 'area' ? p.y < 0 : Math.abs(p.dy) < 1e-6 ? p.y < 0 : p.dy > 0;
  // Beside the vertical leg, or past its tip where the plane's edge would cut the text.
  const dyLabel = `dy${legSuffix}`;
  const dyLabelW = dyLabel.length * 7.4;
  const dyLabelCut = p.dx >= 0 ? tipX + 10 + dyLabelW > width : tipX - 10 - dyLabelW < 0;
  const head = arrowHead2D({ x: px, y: py }, { x: tipX, y: tipY }, 11);

  const tangentLine = (at: CurvePoint, reach: number) => {
    const u = tangentDirection(curve, at);
    return {
      x1: X(at.x) - u.x * reach,
      y1: Y(at.y) + u.y * reach,
      x2: X(at.x) + u.x * reach,
      y2: Y(at.y) - u.y * reach,
    };
  };
  const visits = curve === 'loop' ? [-LOOP_CROSSING_T, LOOP_CROSSING_T].filter((v) => t >= v - 0.02) : [];
  const passed = landmarks(curve).filter((l) => l.t <= t + 1e-6);

  /** One slice as a closed region between a line and its axis. */
  const region = (from: number, to: number, sx: (s: CurvePoint) => number, sy: (s: CurvePoint) => number, base: number) => {
    const pts = sampleCurve(curve, from, to, 16);
    return `M${sx(pts[0])},${base} ${pts.map((s) => `L${sx(s)},${sy(s)}`).join(' ')} L${sx(pts[16])},${base}Z`;
  };
  const shade = (index: number, isCurrent: boolean) => (isCurrent ? 0.75 : index % 2 ? 0.22 : 0.42);

  const text = { fontFamily: 'var(--font-mono)', fontSize: 12, fontWeight: 700 } as const;
  const halo = {
    ...text,
    stroke: 'var(--math-canvas-bg)',
    strokeWidth: 4,
    paintOrder: 'stroke',
    pointerEvents: 'none',
  } as const;

  const state = tangentState(p);
  const loneLeg = 11; // The hypotenuse lies on top of a lone leg, so the leg must show on both sides.
  const slopeText =
    state === 'stopped' ? 'no value' : state === 'vertical' ? 'undefined' : formatRate(p.dy / p.dx);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="What to build from the velocity">
            {(Object.keys(MODES) as Mode[]).map((m) => (
              <button
                key={m}
                type="button"
                className={`btn btn-sm ${mode === m ? 'is-selected' : ''}`}
                aria-pressed={mode === m}
                onClick={() => {
                  setMode(m);
                  setActivePrompt('');
                }}
              >
                {MODES[m].label}
              </button>
            ))}
          </div>
        </div>
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Curve">
            {CURVES.map((c) => (
              <button
                key={c.id}
                type="button"
                className={`btn btn-sm ${curve === c.id ? 'is-selected' : ''}`}
                aria-pressed={curve === c.id}
                onClick={() => {
                  setCurve(c.id);
                  moveTo(c.defaultT);
                  setActivePrompt('');
                }}
              >
                {c.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            className={`btn btn-sm ${isPlaying ? 'btn-primary' : ''}`}
            onClick={() => {
              if (!isPlaying && t >= tMax) setT(tMin);
              setIsPlaying(!isPlaying);
            }}
          >
            {isPlaying ? 'Pause' : 'Play'}
          </button>
        </div>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            viewBox={`0 0 ${width} ${svgH}`}
            style={{ aspectRatio: `${width} / ${svgH}`, touchAction: 'pan-y' }}
            role="img"
            aria-label={`${meta.label} with its velocity at t = ${num(p.t)}, above a graph of ${rates.map((r) => RATE_STYLE[r].label).join(' and ')} against time`}
            onPointerMove={onPointerMove}
            onPointerUp={() => setDrag(null)}
            onPointerCancel={() => setDrag(null)}
          >
            <defs>
              <clipPath id="pcalc-plane">
                <rect width={width} height={planeH} />
              </clipPath>
              <pattern id="pcalc-minus" width={7} height={7} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <line x1={0} y1={0} x2={0} y2={7} stroke="var(--text-primary)" strokeWidth={2} />
              </pattern>
            </defs>

            <g clipPath="url(#pcalc-plane)">
              <PlotGrid transform={plane} xLabel="x" yLabel="y" />

              {mode === 'area' &&
                slices.map((s, i) => {
                  const d = region(s.from, s.to, (q) => X(q.x), (q) => Y(q.y), Y(0));
                  return (
                    <g key={s.from}>
                      <path d={d} fill={DY} opacity={shade(s.index, i === slices.length - 1)} />
                      {s.negative && <path d={d} fill="url(#pcalc-minus)" opacity={0.45} />}
                    </g>
                  );
                })}

              {curve === 'cycloid' && (
                <g stroke="var(--math-axis)" fill="none" strokeWidth={1.4}>
                  <circle cx={X(t)} cy={Y(1)} r={unit} />
                  <line x1={X(t)} y1={Y(1)} x2={px} y2={py} />
                </g>
              )}

              {/* Swept area poured into copies of the wheel; each appears when the last is full. */}
              {mode === 'area' &&
                curve === 'cycloid' &&
                [0, 1, 2].map((k) => {
                  const fill = clamp(wheels - k, 0, 1);
                  return (
                    fill > 1e-6 && (
                      <g key={k} transform={`translate(${X(Math.PI + (k - 1) * 2.1)}, ${Y(-1.25)}) rotate(-90)`}>
                        <circle r={unit} fill="var(--math-canvas-bg)" stroke="var(--math-axis)" strokeWidth={1.4} />
                        <circle
                          r={unit / 2}
                          fill="none"
                          stroke={DY}
                          strokeWidth={unit}
                          strokeDasharray={`${fill * Math.PI * unit} ${Math.PI * unit * 2}`}
                          opacity={0.42}
                        />
                      </g>
                    )
                  );
                })}

              <path
                d={buildPolylinePath(samples, plane)}
                fill="none"
                stroke="var(--math-curve)"
                strokeWidth="var(--math-curve-width)"
                style={{ filter: 'var(--math-glow)' }}
              />

              {mode === 'length' &&
                slices.map((s, i) => (
                  <path
                    key={s.from}
                    d={buildPolylinePath(sampleCurve(curve, s.from, s.to, 16), plane)}
                    fill="none"
                    stroke={DS}
                    strokeWidth={13}
                    opacity={shade(s.index, i === slices.length - 1) + 0.1}
                  />
                ))}

              {/* The travelled arch pulled straight, with a mark at each full wheel diameter. */}
              {mode === 'length' && curve === 'cycloid' && (
                <g transform={`translate(${X(Math.PI - 4)}, ${Y(-0.95)})`}>
                  <rect y={-10} width={total * unit} height={20} fill="var(--math-canvas-bg)" />
                  {slices.map((s, i) => (
                    <line
                      key={s.from}
                      x1={accumulate(curve, 'speed', s.from) * unit}
                      x2={accumulate(curve, 'speed', s.to) * unit}
                      stroke={DS}
                      strokeWidth={13}
                      opacity={shade(s.index, i === slices.length - 1) + 0.1}
                    />
                  ))}
                  {[1, 2, 3, 4].map(
                    (k) =>
                      total > 2 * k - 1e-3 && (
                        <g key={k}>
                          <line x1={2 * k * unit} x2={2 * k * unit} y1={-10} y2={10} stroke="var(--text-primary)" strokeWidth={2} />
                          <text {...halo} x={(2 * k - 1) * unit} y={-11} textAnchor="middle" fill="var(--text-primary)">
                            {2 * unit < 90 ? 'diam.' : 'diameter'}
                          </text>
                        </g>
                      ),
                  )}
                </g>
              )}

              {mode === 'slope' && (
                <>
                  <line {...tangentLine(p, 2 * width)} stroke={DS} strokeWidth={1.8} strokeDasharray="8 5" />
                  {visits.map((v) => {
                    const at = evaluate('loop', v);
                    const line = tangentLine(at, unit * 0.62);
                    return (
                      <g key={v}>
                        <line {...line} stroke={DS} strokeWidth={3} />
                        <text {...halo} x={X(at.x) - unit * 0.45} y={Y(0) + Math.sign(v) * (unit * 0.4 + 14) + 4} fill="var(--text-primary)">
                          t = {num(v)}
                        </text>
                      </g>
                    );
                  })}
                  {state === 'stopped' && <line {...tangentLine(p, unit * 0.62)} stroke={DS} strokeWidth={3} />}
                  {passed.map((l) => {
                    const kind = tangentState(l);
                    const label = kind === 'stopped' ? 'both 0' : kind === 'vertical' ? 'dx/dt = 0' : 'dy/dt = 0';
                    const middle = kind === 'horizontal';
                    // Left of the point where the axis numbers, the curve or the plane's edge are on the right.
                    const flip =
                      (kind === 'stopped' && (l.x < -1 || Math.abs(l.y) > 1)) || X(l.x) + 10 + label.length * 7.4 > width;
                    return (
                      <g key={l.t}>
                        <circle
                          cx={X(l.x)}
                          cy={Y(l.y)}
                          r={5}
                          fill="var(--math-canvas-bg)"
                          stroke={kind === 'stopped' ? DS : kind === 'vertical' ? DX : DY}
                          strokeWidth={2.4}
                        />
                        <text
                          {...halo}
                          x={X(l.x) + (middle ? 0 : flip ? -10 : 10)}
                          y={Y(l.y) + (kind === 'vertical' ? -15 : l.y < -1e-6 || (curve === 'astroid' && l.x > 1) ? -12 : 20)}
                          textAnchor={middle ? 'middle' : flip ? 'end' : 'start'}
                          fill="var(--text-primary)"
                        >
                          {label}
                        </text>
                      </g>
                    );
                  })}
                </>
              )}

              {/* The velocity triangle; in length and area modes, shrunk to one time step. */}
              {mode === 'area' && (
                <path d={`M${px},${Y(0)}H${tipX}V${py}H${px}Z`} fill="none" stroke={DY} strokeWidth={1.8} strokeDasharray="5 3" />
              )}
              {mode === 'area' && <line x1={px} y1={Y(0)} x2={px} y2={py} stroke={DY} strokeWidth={3} />}
              <line x1={px} y1={py} x2={tipX} y2={py} stroke={DX} strokeWidth={state === 'horizontal' ? loneLeg : 3.5} />
              {mode !== 'area' && (
                <>
                  <line x1={tipX} y1={py} x2={tipX} y2={tipY} stroke={DY} strokeWidth={state === 'vertical' ? loneLeg : 3.5} />
                  <line x1={px} y1={py} x2={tipX} y2={tipY} stroke={DS} strokeWidth={3} />
                  {mode === 'slope' && head && <polygon points={head} fill={DS} />}
                </>
              )}
              {Math.abs(tipX - px) > 16 && (
                <text {...halo} x={(px + tipX) / 2} y={py + (dxLabelBelow ? 18 : -9)} textAnchor="middle" fill={DX}>
                  dx{legSuffix}
                </text>
              )}
              {mode !== 'area' && Math.abs(tipY - py) > 16 && (
                <text
                  {...halo}
                  x={dyLabelCut ? clamp(tipX, 4 + dyLabelW / 2, width - 4 - dyLabelW / 2) : tipX + (p.dx >= 0 ? 8 : -8)}
                  y={dyLabelCut ? tipY + (p.dy < 0 ? 18 : -9) : (py + tipY) / 2 + 4}
                  textAnchor={dyLabelCut ? 'middle' : p.dx >= 0 ? 'start' : 'end'}
                  fill={DY}
                >
                  {dyLabel}
                </text>
              )}
              {mode === 'length' && p.speed * legScale > 24 && (
                <text
                  {...halo}
                  x={(px + tipX) / 2 - (Math.sign(p.dx) * Math.abs(p.dy) * 15) / p.speed}
                  y={(py + tipY) / 2 + ((dxLabelBelow ? -1 : 1) * Math.abs(p.dx) * 15) / p.speed + 4}
                  textAnchor="middle"
                  fill={DS}
                >
                  ds
                </text>
              )}
              {mode === 'area' && Math.abs(py - Y(0)) > 26 && (
                <text {...halo} x={px + (p.dx >= 0 ? 8 : -8)} y={(py + Y(0)) / 2 + 4} textAnchor={p.dx >= 0 ? 'start' : 'end'} fill={DY}>
                  y
                </text>
              )}
            </g>

            <g onPointerDown={startDrag('point')} style={{ cursor: 'grab', touchAction: 'none' }}>
              <circle cx={px} cy={py} r={24} fill="transparent" />
              <circle cx={px} cy={py} r={8.5} fill="var(--math-handle-p)" stroke="var(--math-handle-ring)" strokeWidth={2.5} />
            </g>

            {/* Rates against time */}
            <line x1={0} y1={planeH} x2={width} y2={planeH} stroke="var(--border-color)" />
            <text {...text} x={GRAPH_PAD} y={planeH + 20} fill="var(--text-primary)">
              {mode === 'slope' ? (
                <>
                  dy/dx = <tspan fill={DY}>{formatRate(p.dy)}</tspan> / <tspan fill={DX}>{formatRate(p.dx)}</tspan>
                  {state === 'oblique' || state === 'horizontal' ? ' = ' : ': '}
                  {slopeText}
                </>
              ) : mode === 'length' ? (
                <>distance so far = {num(total)}</>
              ) : (
                <>
                  signed area so far = {num(total)}
                  {curve === 'cycloid' && ` = ${num(wheels)} wheels`}
                </>
              )}
            </text>

            {mode !== 'slope' && dt > 0 && (
              <text {...text} x={GRAPH_PAD} y={planeH + 38} fill={RATE_STYLE[rates[0]].color}>
                {mode === 'length' ? 'ds = speed · dt' : 'y dx = rate · dt'} = {num(p[rates[0]])} × {formatNum(dt, 3)} ={' '}
                {num(p[rates[0]] * dt)}
              </text>
            )}

            {slices.map((s, i) => {
              const d = region(s.from, s.to, (q) => gx(q.t), (q) => gy(q[rates[0]]), zeroY);
              return (
                <g key={s.from}>
                  <path d={d} fill={RATE_STYLE[rates[0]].color} opacity={shade(s.index, i === slices.length - 1)} />
                  {mode === 'area' && s.negative && <path d={d} fill="url(#pcalc-minus)" opacity={0.45} />}
                </g>
              );
            })}
            <line x1={GRAPH_PAD} y1={zeroY} x2={width - GRAPH_PAD} y2={zeroY} stroke="var(--math-axis)" strokeWidth={1.4} />
            {rates.map((r) => (
              <path
                key={r}
                d={samples.map((s, i) => `${i ? 'L' : 'M'}${gx(s.t).toFixed(1)},${gy(s[r]).toFixed(1)}`).join('')}
                fill="none"
                stroke={RATE_STYLE[r].color}
                strokeWidth={2.2}
              />
            ))}
            {/* The next step as a Riemann column: its area is the piece drawn at the point. */}
            {mode !== 'slope' && (
              <path
                d={`M${gx(t)},${zeroY}V${gy(p[rates[0]])}H${gx(t + dt)}V${zeroY}Z`}
                fill="none"
                stroke={RATE_STYLE[rates[0]].color}
                strokeWidth={1.8}
                strokeDasharray="5 3"
              />
            )}
            {mode === 'slope' &&
              (['dx', 'dy'] as const).map((r) => {
                const at = evaluate(curve, meta.labelT[r]);
                return (
                  <text key={r} {...halo} x={gx(at.t)} y={gy(at[r]) + (at[r] > 0 ? 20 : -12)} textAnchor="middle" fill={RATE_STYLE[r].color}>
                    {RATE_STYLE[r].label}
                  </text>
                );
              })}
            {mode === 'slope' &&
              passed.map((l) => {
                const kind = tangentState(l);
                return (
                  <circle
                    key={l.t}
                    cx={gx(l.t)}
                    cy={zeroY}
                    r={5}
                    fill="var(--math-canvas-bg)"
                    stroke={kind === 'stopped' ? DS : kind === 'vertical' ? DX : DY}
                    strokeWidth={2.4}
                  />
                );
              })}
            {meta.tTicks.map((tick) => (
              <text
                key={tick.t}
                {...text}
                fontWeight={500}
                fontSize={11}
                x={gx(tick.t)}
                y={svgH - 7}
                textAnchor={tick.t === tMin ? 'start' : tick.t === tMax ? 'end' : 'middle'}
                fill="var(--math-axis-label)"
              >
                {tick.t === tMin ? `t = ${tick.label}` : tick.label}
              </text>
            ))}

            <line x1={gx(t)} y1={graphTop} x2={gx(t)} y2={graphTop + graphH} stroke="var(--math-parameter)" strokeWidth={1.4} strokeDasharray="3 3" />
            {rates.map((r, i) => {
              const bx = gx(t) + (rates.length > 1 ? (i ? 3 : -3) : 0);
              return <line key={r} x1={bx} y1={zeroY} x2={bx} y2={gy(p[r])} stroke={RATE_STYLE[r].color} strokeWidth={5} />;
            })}
            {mode !== 'slope' && gx(t + dt) - gx(t) > 14 && (
              <text {...halo} x={(gx(t) + gx(t + dt)) / 2 + 3} y={zeroY + (p[rates[0]] < 0 ? 15 : -7)} textAnchor="middle" fill="var(--text-primary)">
                dt
              </text>
            )}
            <circle cx={gx(t)} cy={zeroY} r={6.5} fill="var(--math-parameter)" stroke="var(--math-handle-ring)" strokeWidth={2} />
            <rect
              x={0}
              y={planeH}
              width={width}
              height={svgH - planeH}
              fill="transparent"
              style={{ cursor: 'ew-resize' }}
              onPointerDown={startDrag('time')}
            />
          </svg>
        </div>

        <div className="viz-legend">
          {rates.map((r) => (
            <span key={r} className="legend-item">
              <span className="legend-swatch" style={{ background: RATE_STYLE[r].color }} />
              {RATE_STYLE[r].label}
              {mode === 'slope' && (r === 'dx' ? ' (horizontal leg)' : ' (vertical leg)')}
              {mode === 'area' && ' (the rate)'}
            </span>
          ))}
          {mode !== 'slope' && dt > 0 && <span className="legend-item">Dashed: the next step, one dt</span>}
          {mode !== 'slope' && <span className="legend-item">Each shade: one equal step of time</span>}
          {mode === 'length' && curve === 'cycloid' && <span className="legend-item">Strip below the arch: the same path, pulled straight</span>}
          {mode === 'area' && <span className="legend-item">Stripes: subtracts</span>}
        </div>

        <div className="viz-controls-row" style={{ gridTemplateColumns: '1fr' }}>
          <label className="control-field">
            <div className="control-label-row">
              <span>Time t (or drag the point, or the graph)</span>
              <span className="mono-val">{num(p.t)}</span>
            </div>
            <input
              className="range-slider"
              style={{ accentColor: 'var(--math-parameter)' }}
              type="range"
              min={tMin}
              max={tMax}
              step={(tMax - tMin) / T_STEPS}
              value={t}
              onChange={(e) => moveTo(snapT(curve, Number(e.target.value)))}
            />
          </label>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">One triangle, three questions</h2>
        </div>

        <div className="math-readout-box">
          <MathTex tex={meta.formulaTex} />
          <MathTex tex={tex} />
          <span style={{ fontSize: '0.88rem' }}>{use}</span>
        </div>

        <div className="insight-callout">{describe(curve, mode, p)}</div>

        <div>
          <h3 className="panel-heading" style={{ fontSize: '1rem', marginBottom: '0.55rem' }}>
            Predict, then check
          </h3>
          <div className="prompt-list">
            {prompts.map((prompt) => (
              <button
                key={prompt.title}
                type="button"
                className={`prompt-card ${activePrompt === prompt.title ? 'is-active' : ''}`}
                onClick={() => {
                  setCurve(prompt.curve);
                  moveTo(prompt.t);
                  setActivePrompt(prompt.title);
                }}
              >
                <span className="prompt-title">{prompt.title}</span>
                <span className="prompt-desc">{prompt.ask}</span>
              </button>
            ))}
          </div>
        </div>
      </aside>
    </div>
  );
}

export default ParametricCalculusViz;
