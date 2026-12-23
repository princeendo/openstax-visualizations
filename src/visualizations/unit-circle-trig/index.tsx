import { useEffect, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { clamp, formatNum } from '../shared/plot';
import { TAU, THETA_LIMIT, formatAngle, lapStart, snapAngle, spreadLabels, stopAtLap, threadPoint, unwrapAngle, windowStart } from './math';

// The graph starts at the circle's point (1, 0), so the thread unrolls in place and the wall x = 1 is the graph's first line.
const LEFT = 24;
const TOP = 1.75;
const QUARTER = Math.PI / 2;
const SLIDER_STEP = Math.PI / 24;

const SIN = 'var(--math-area)';
const COS = 'var(--math-secant)';
const TAN = 'var(--math-tangent)';
const THETA = 'var(--math-parameter)';
const CIRCLE = 'var(--math-curve)';
/** The leading spoke and its height, until that height becomes cos θ. */
const LEAD = 'var(--text-secondary)';
const RING = { stroke: 'var(--math-handle-ring)', strokeWidth: 2 };
// Narrower letters, to fit beside the legs of a small triangle.
const CIRCLE_TEXT = { fontFamily: 'var(--font-sans)' };
const HALO = { paintOrder: 'stroke', stroke: 'var(--math-canvas-bg)', strokeWidth: 4, strokeLinejoin: 'round' } as const;

const minus = (text: string) => text.replace('-', '−');
/** Until the thread is flat, P stops after one full turn, so the whole turn can be laid on the axis. */
const limitTheta = ({ theta, flat }: View, next: number) => (flat < 1 ? stopAtLap(theta, next) : clamp(next, -THETA_LIMIT, THETA_LIMIT));
const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

type Region = 'circle' | 'swing' | 'graph';
/** turn: P turns. up, down: the triangle swings. back, ahead: a graph drag is held at an edge. settle: the window catches up. */
type Motion = 'turn' | 'up' | 'down' | 'back' | 'ahead' | 'settle';

interface View {
  theta: number;
  /** How far the triangle has swung, from 0 to a quarter turn. */
  swing: number;
  /** 0 = thread on the rim, 1 = thread on the axis. */
  flat: number;
  waves: 'hidden' | 'traced' | 'whole';
  /** The thread activity: one whole lap in view, on a smaller circle if necessary. */
  lap: boolean;
  /** The window's first angle while a graph drag holds it still, or while it catches up. */
  held: number | null;
  motion: Motion | null;
}

const START: View = { theta: Math.PI / 3, swing: 0, flat: 1, waves: 'traced', lap: false, held: null, motion: null };

const PROMPTS: Array<{ title: string; description: string; view: Partial<View> }> = [
  {
    title: '1. Which wave starts at 1?',
    description: 'Each wave starts at its value for θ = 0. P has no height yet, and cos θ is a width. Decide which wave starts at 1, stand cos θ up, then show the waves.',
    view: { theta: 0, waves: 'hidden' },
  },
  {
    title: '2. Stand the width up',
    description: 'A gray copy of the sine wave follows the leading spoke. Now it lies on the sine wave. Swing the triangle a quarter turn. Will the copy slide left or right?',
    view: { waves: 'whole' },
  },
  {
    title: '3. How long is the rim?',
    description: 'This thread is one radius long. How many radii go once around? Guess, turn P once around, then lay the thread flat.',
    view: { theta: 1, flat: 0, lap: true },
  },
  {
    title: '4. Equal heights again',
    description: 'At π/4 the two heights are equal. Where are they next equal? Turn P to your guess, then show the waves.',
    view: { theta: Math.PI / 4, swing: QUARTER, waves: 'hidden' },
  },
  {
    title: '5. Turn the other way',
    description: 'Turn P clockwise from π/3 to −π/3. Which height keeps its value, and which changes sign?',
    view: { swing: QUARTER, waves: 'whole' },
  },
];

function explain({ theta, swing, flat, waves }: View, showTan: boolean): string {
  const sin = Math.sin(theta);
  const cos = Math.cos(theta);
  if (flat === 1 && waves === 'hidden') return 'Use the circle. Each colored height on it is one height on a hidden wave. Show the waves when you have a guess.';
  if (flat < 1) {
    const first = lapStart(theta);
    return `${first === 0 ? 'The thread' : 'The thread from this lap'} is ${formatNum(Math.abs(theta - first))} radii long and keeps that length as it unrolls. That is why angles are measured in radians: the angle is a length along the rim.`;
  }
  if (showTan) {
    if (Math.abs(cos) < 1e-6) return 'The spoke is parallel to the wall, so its line never meets it. tan θ has no value here.';
    return 'The wall is 1 unit from the center, so the spoke’s line rises to its slope there: tan θ = sin θ / cos θ. As the spoke gets steeper, the height leaves the frame.';
  }
  if (Math.abs(theta - TAU) < 1e-6 && (swing === 0 || swing === QUARTER)) return 'One full turn uses 2π ≈ 6.28 radii of thread. P is back where it started, so its height is ready to repeat.';
  if (swing === 0) return 'Turn P. A level beam carries its height to the graph and traces the sine wave. cos θ is a width, so no level beam can carry it. Stand it up to make it a height.';
  if (swing < QUARTER) return 'The gray height belongs to the leading spoke, Q. It is not cos θ yet. The cos θ leg keeps its length and becomes that height after a full quarter turn.';
  if (Math.abs(sin - cos) < 1e-6) {
    return `P and the leading spoke are at the same height, ${sin > 0 ? 'above' : 'below'} the axis, so the waves cross here.`;
  }
  if (Math.abs(sin + cos) < 1e-6) return 'The two heights have the same size but opposite signs, so the waves do not cross here.';
  if (Math.abs(cos) < 1e-6) return `P is at the ${sin > 0 ? 'top' : 'bottom'} and the leading spoke is level. That is why cos θ is 0 when sin θ is ${sin > 0 ? 1 : '−1'}.`;
  if (theta > TAU) return 'A second lap visits the same points, so both waves repeat every 2π. The thread keeps getting longer.';
  if (theta < 0) return 'Clockwise turns give negative θ. Compare θ with −θ: P is just as far across, so cos θ is the same, but sin θ changes sign.';
  return 'P stays on the circle. The sine wave is a record of its height. The leading spoke is a quarter turn ahead of P, so cos θ is the height P will have a quarter turn later.';
}

export function UnitCircleTrigViz() {
  const [view, setView] = useState(START);
  const [showTan, setShowTan] = useState(false);
  const [prompt, setPrompt] = useState('');
  const [width, setWidth] = useState(700);
  const svgRef = useRef<SVGSVGElement>(null);
  const dragging = useRef<{ region: Region; base: number } | null>(null);

  const { theta, swing, flat, waves, lap, motion } = view;
  const hidden = waves === 'hidden';
  // Every new command stops the current motion and lets the window follow θ again.
  const change = (next: Partial<View>) => setView((prev) => ({ ...prev, held: null, motion: null, ...next }));

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(240, entry.contentRect.width)));
    observer.observe(svg);
    return () => observer.disconnect();
  }, []);

  // One full turn fits when there is room. A phone shows less of the turn at the same scale.
  const fit = (width - LEFT) / (2 + TAU + 0.35);
  const full = clamp(fit, 56, 120);
  const r = lap ? Math.min(fit, 120) : full;
  const cx = LEFT + r;
  const cy = TOP * full + 4;
  const wall = cx + r;
  const bottom = cy + TOP * full;
  const height = bottom + 26;
  const visible = (width - wall) / r - 0.35;
  const lap0 = lapStart(theta);
  const follow = (angle: number) => {
    if (!lap || (flat === 1 && angle > 0)) return windowStart(angle, visible);
    return angle < 0 ? lapStart(angle) - visible - 0.2 : lapStart(angle);
  };
  const start = view.held ?? follow(theta);
  const end = start + (width - wall) / r;
  const gx = (angle: number) => wall + (angle - start) * r;

  const advance = (prev: View, dt: number): View => {
    if (prev.motion === 'turn') {
      const next = limitTheta(prev, prev.theta + dt);
      return { ...prev, theta: next, motion: next < prev.theta + dt ? null : 'turn' };
    }
    if (prev.motion === 'up' || prev.motion === 'down') {
      const next = clamp(prev.swing + (prev.motion === 'up' ? dt : -dt), 0, QUARTER);
      return { ...prev, swing: next, motion: next > 0 && next < QUARTER ? prev.motion : null };
    }
    if (prev.held === null) return prev;
    if (prev.motion === 'settle') {
      const gap = follow(prev.theta) - prev.held;
      return Math.abs(gap) < 0.01 ? { ...prev, held: null, motion: null } : { ...prev, held: prev.held + gap * Math.min(1, dt * 8) };
    }
    const next = limitTheta(prev, prev.theta + (prev.motion === 'back' ? -dt : dt) * 1.5);
    return { ...prev, theta: next, held: prev.held + next - prev.theta };
  };
  const advanceRef = useRef(advance);
  advanceRef.current = advance;
  useEffect(() => {
    if (!motion) return;
    let last: number | null = null;
    let frame = requestAnimationFrame(function tick(now) {
      const dt = last === null ? 0 : Math.min(0.05, (now - last) / 1000);
      last = now;
      if (dt > 0) setView((prev) => advanceRef.current(prev, dt));
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [motion]);

  const gy = (value: number) => cy - value * r;

  const sin = Math.sin(theta);
  const cos = Math.cos(theta);
  const tan = Math.abs(cos) < 1e-6 ? null : sin / cos;
  const lead = theta + swing;
  const leadHeight = Math.sin(lead);
  const isUp = swing === QUARTER;
  const [px, py] = [cx + cos * r, gy(sin)];
  const leadColor = isUp ? COS : LEAD;
  const leadName = isUp ? 'cos θ' : width < 480 ? 'Q' : 'height of Q';
  // The free end of the width leg. It can be dragged to swing the triangle.
  const legBase = cos < 0 ? Math.PI : 0;
  const legLength = Math.abs(cos) * r;
  const [legX, legY] = [cx + cos * Math.cos(swing) * r, gy(cos * Math.sin(swing))];
  const showLegHandle = legLength > 12 && Math.hypot(legX - px, legY - py) > 14;
  const [qx, qy] = [cx + Math.cos(lead) * r, gy(leadHeight)];
  const at = gx(theta);

  const wavePath = (f: (angle: number) => number, from: number, to: number) => {
    const n = Math.max(1, Math.ceil((to - from) * 24));
    let d = '';
    let pen = 'M';
    for (let i = 0; i <= n; i += 1) {
      const angle = from + ((to - from) * i) / n;
      const y = f(angle);
      if (Math.abs(y) > 12) pen = 'M';
      else {
        d += `${pen}${gx(angle).toFixed(2)} ${gy(y).toFixed(2)}`;
        pen = 'L';
      }
    }
    return d;
  };
  // Travelled part solid, the rest of the window faint and dashed.
  const [from, to] = [Math.max(start, Math.min(0, theta)), Math.min(end, Math.max(0, theta))];
  const wave = (f: (angle: number) => number, color: string) => (
    <g stroke={color} fill="none">
      {waves === 'whole' && <path d={wavePath(f, start, end)} strokeWidth={1.6} strokeDasharray="4 4" opacity={0.6} />}
      {to > from && <path d={wavePath(f, from, to)} strokeWidth={2.8} />}
    </g>
  );
  const range = (step: number, a: number, b: number) => {
    const first = Math.ceil(a / step - 1e-9);
    return Array.from({ length: Math.max(0, Math.floor(b / step + 1e-9) - first + 1) }, (_, i) => (first + i) * step);
  };

  // On the way to the axis the thread shows the current lap only. A clockwise lap unrolls from the far side of the graph, clear of the circle.
  const thread = (k: number, first: number, anchor: number, numbered = true) => {
    const threadAt = (s: number) => {
      const p = threadPoint(s - first, k, theta - first);
      return { x: anchor + p.x * r, y: cy - p.y * r, heading: p.heading };
    };
    const n = Math.max(1, Math.ceil(Math.abs(theta - first) * 16));
    const points = Array.from({ length: n + 1 }, (_, i) => threadAt(first + ((theta - first) * i) / n));
    // On the axis, a number gives way to a bar that hangs below it.
    const barBelow = !hidden && Math.min(sin, swing > 0 ? leadHeight : 0) < -0.05;
    const marks = range(1, Math.min(first, theta), Math.max(first, theta)).filter(
      (s) => s !== 0 && (k < 1 || (s >= start && !(barBelow && Math.abs(gx(s) - at) < 16))),
    );
    return (
      <g>
        <path clipPath={k === 1 ? 'url(#trig-graph)' : undefined} d={`M${points.map((p) => `${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join('L')}`} stroke={THETA} strokeWidth={5} fill="none" strokeLinecap="round" />
        {marks.map((s) => {
          const p = threadAt(s);
          return (
            <g key={s}>
              <circle cx={p.x} cy={p.y} r={3} fill="var(--math-canvas-bg)" stroke={THETA} strokeWidth={1.5} />
              {numbered && (
                <text x={p.x + 16 * Math.sin(p.heading)} y={p.y + 16 * Math.cos(p.heading)} fill={THETA} textAnchor="middle" dominantBaseline="central">
                  {minus(formatNum(s, 0))}
                </text>
              )}
            </g>
          );
        })}
      </g>
    );
  };

  const handlePointer = (event: React.PointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const mx = ((event.clientX - rect.left) / rect.width) * width;
    const my = ((event.clientY - rect.top) / rect.height) * height;
    if (event.type === 'pointerdown') {
      event.currentTarget.setPointerCapture(event.pointerId);
      const handles: Array<{ region: Region; base: number; away: number }> = [
        { region: 'circle', base: 0, away: Math.hypot(mx - px, my - py) },
        { region: 'swing', base: theta, away: swing > 0 ? Math.hypot(mx - qx, my - qy) : Infinity },
        { region: 'swing', base: legBase, away: showLegHandle ? Math.hypot(mx - legX, my - legY) : Infinity },
      ];
      const nearest = handles.sort((a, b) => a.away - b.away)[0];
      dragging.current = nearest.away < 22 ? nearest : { region: mx > wall ? 'graph' : 'circle', base: 0 };
      change({});
    }
    if (!dragging.current) return;
    const { region, base } = dragging.current;
    if (region === 'graph') {
      // The window stays still, so the point stays under the pointer. Holding the pointer at an edge scrolls it.
      const offset = clamp((mx - wall) / r, 0, visible);
      const edge = mx < wall ? 'back' : mx > wall + visible * r ? 'ahead' : null;
      setView((prev) => {
        const held = prev.held ?? start;
        return { ...prev, held, motion: edge, theta: limitTheta(prev, snapAngle(held + offset)) };
      });
      return;
    }
    if (Math.hypot(mx - cx, my - cy) < 8) return;
    const angle = Math.atan2(cy - my, mx - cx);
    if (region === 'circle') setView((prev) => ({ ...prev, theta: limitTheta(prev, snapAngle(unwrapAngle(prev.theta, angle))) }));
    else {
      const turned = Math.atan2(Math.sin(angle - base), Math.cos(angle - base));
      change({ swing: turned < 0.06 ? 0 : turned > QUARTER - 0.06 ? QUARTER : turned });
    }
  };
  const endDrag = () => {
    if (dragging.current?.region === 'graph') setView((prev) => ({ ...prev, motion: 'settle' }));
    dragging.current = null;
  };

  // The label sits outside the triangle when it fits between the leg and the rim.
  const inset = legLength > 0.58 * r;
  const tanOff = tan !== null && Math.abs(tan) > TOP;
  const tanY = tan === null ? cy : clamp(gy(tan), 0, bottom);
  const names = [
    { name: 'sin θ', y: gy(sin), color: SIN },
    ...(swing > 0 ? [{ name: leadName, y: gy(leadHeight), color: leadColor }] : []),
    ...(showTan && tan !== null && !tanOff ? [{ name: 'tan θ', y: tanY, color: TAN }] : []),
  ];
  const nameYs = spreadLabels(names.map((item) => item.y), cy);
  const labelRight = at + 16 + 7.3 * Math.max(...names.map((item) => item.name.length)) < width;
  const [sinY, leadY] = [gy(sin), gy(leadHeight)];
  const swingDegrees = Math.round((swing * 180) / Math.PI);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills">
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => change({ motion: motion === 'turn' ? null : 'turn', theta: limitTheta(view, theta + 1) === theta ? 0 : theta, lap: lap && flat < 1 })}
            >
              {motion === 'turn' ? 'Pause' : 'Turn P'}
            </button>
            <button
              type="button"
              className={`btn btn-sm ${isUp ? '' : 'btn-primary'}`}
              onClick={() => change({ lap: lap && flat < 1, ...(prefersReducedMotion() ? { swing: isUp ? 0 : QUARTER } : { motion: isUp ? 'down' : 'up' }) })}
            >
              {isUp ? 'Lay cos θ flat' : 'Stand cos θ up'}
            </button>
            <button
              type="button"
              className={`btn btn-sm ${waves === 'whole' ? 'is-selected' : ''}`}
              aria-pressed={hidden ? undefined : waves === 'whole'}
              onClick={() => change({ waves: waves === 'whole' ? 'traced' : 'whole' })}
            >
              {hidden ? 'Show waves' : 'Whole waves'}
            </button>
            <button
              type="button"
              className={`btn btn-sm ${showTan ? 'is-selected' : ''}`}
              aria-pressed={showTan}
              onClick={() => setShowTan(!showTan)}
            >
              tan θ
            </button>
          </div>
          <span className="mono-val">θ = {formatAngle(theta)}</span>
        </div>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            style={{ aspectRatio: `${width} / ${height}`, fontFamily: 'var(--font-mono)', fontSize: 12, fontWeight: 600 }}
            viewBox={`0 0 ${width} ${height}`}
            role="img"
            aria-label={`Unit circle with ${hidden ? 'hidden waves' : 'its waves'} on the same height scale. At θ = ${formatAngle(theta)}, sin θ = ${minus(formatNum(sin))} and cos θ = ${minus(formatNum(cos))}.`}
            onPointerDown={handlePointer}
            onPointerMove={handlePointer}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
          >
            <defs>
              <clipPath id="trig-graph">
                <rect x={wall} width={Math.max(0, width - wall)} height={bottom} />
              </clipPath>
              <clipPath id="trig-frame">
                <rect width={width} height={bottom} />
              </clipPath>
            </defs>
            <rect width={wall} height={height} fill="transparent" style={{ cursor: 'grab' }} />
            <rect x={wall} width={Math.max(0, width - wall)} height={height} fill="transparent" style={{ cursor: 'ew-resize' }} />

            <g pointerEvents="none" fill="none" strokeLinecap="round">
              <g stroke="var(--math-grid-major)">
                <path d={`M${LEFT} ${gy(1)}H${width}M${LEFT} ${gy(-1)}H${width}M${cx} ${gy(1.2)}V${gy(-1.2)}`} />
                {range(QUARTER, start, end).map((v) => (
                  <path key={v} d={`M${gx(v)} 0V${bottom}`} />
                ))}
              </g>
              <path d={`M${LEFT - 8} ${cy}H${width}M${wall} 0V${bottom}`} stroke="var(--math-axis)" strokeWidth={1.4} />
              <circle cx={cx} cy={cy} r={r} stroke={CIRCLE} strokeWidth={2} />

              {!hidden && (
                <g clipPath="url(#trig-graph)" opacity={flat < 1 ? 0.3 : 1}>
                  {range(Math.PI / 12, from, to).map((v) => (
                    <g key={v} strokeWidth={2.4} opacity={0.28}>
                      <path d={`M${gx(v) - 1.5} ${cy}V${gy(Math.sin(v))}`} stroke={SIN} strokeLinecap="butt" />
                      {isUp && <path d={`M${gx(v) + 1.5} ${cy}V${gy(Math.cos(v))}`} stroke={COS} strokeLinecap="butt" />}
                    </g>
                  ))}
                  {showTan && wave(Math.tan, TAN)}
                  {wave(Math.sin, SIN)}
                  {swing > 0 && wave((v) => Math.sin(v + swing), leadColor)}
                  {swing === 0 && waves === 'whole' && <path d={wavePath(Math.sin, start, end)} stroke={LEAD} strokeWidth={2.8} strokeDasharray="9 10" />}
                </g>
              )}

              <g style={HALO}>
                {range(QUARTER, start, end).map((v) => (
                  <text key={v} x={gx(v)} y={bottom + 16} textAnchor="middle" fill="var(--math-axis-label)">{formatAngle(v)}</text>
                ))}
                {r >= 56 && (
                  <>
                    <text x={LEFT - 4} y={gy(1)} textAnchor="end" dominantBaseline="central" fill="var(--math-axis-label)">1</text>
                    <text x={LEFT - 4} y={gy(-1)} textAnchor="end" dominantBaseline="central" fill="var(--math-axis-label)">−1</text>
                  </>
                )}
              </g>

              {/* The rim travelled, and the same thread on its way to the axis. */}
              {Math.abs(lap0) > 0 && <circle cx={cx} cy={cy} r={r} stroke={THETA} strokeWidth={5} opacity={0.4} />}
              <g style={HALO}>
                {flat === 1 ? thread(1, 0, gx(0)) : thread(flat, lap0, gx(lap0))}
                {/* In the thread activity the numbers travel with the thread. */}
                {thread(0, lap0, wall, !lap || flat === 0)}
              </g>

              {/* The triangle, and the same triangle swung ahead. Its width leg becomes a height. */}
              <path d={`M${cx} ${cy}H${px}V${py}Z`} fill={CIRCLE} opacity={0.12} />
              {swing > 0 && (
                <g transform={`rotate(${(-swing * 180) / Math.PI} ${cx} ${cy})`}>
                  <path d={`M${cx} ${cy}H${px}V${py}Z`} fill={CIRCLE} opacity={0.12} />
                  <path d={`M${px} ${cy}V${py}`} stroke="var(--text-muted)" strokeWidth={1.4} strokeDasharray="3 4" />
                  <path d={`M${cx} ${cy}H${px}`} stroke={COS} strokeWidth={5} strokeLinecap="butt" />
                  <path d={`M${cx} ${cy}L${px} ${py}`} stroke={LEAD} strokeWidth={1.6} strokeDasharray="5 4" />
                </g>
              )}
              {swing > 0 && <path d={`M${qx} ${cy}V${qy}`} stroke={leadColor} strokeWidth={isUp ? 2.5 : 4} strokeLinecap="butt" />}
              {swing === 0 && showLegHandle && !lap && (
                <g stroke={COS} strokeWidth={1.6} opacity={0.75}>
                  <path d={`M${px} ${cy}A${legLength} ${legLength} 0 0 0 ${cx} ${gy(cos)}`} strokeDasharray="3 5" />
                  <path d={`M${cx + Math.sign(cos) * 7} ${gy(cos) - 5}L${cx} ${gy(cos)}L${cx + Math.sign(cos) * 7} ${gy(cos) + 5}`} />
                </g>
              )}
              <path d={`M${cx} ${cy}H${px}`} stroke={COS} strokeWidth={swing > 0 ? 2.5 : 5} />
              <path d={`M${px} ${cy}V${py}`} stroke={SIN} strokeWidth={5} strokeLinecap="butt" />
              <path d={`M${cx} ${cy}L${px} ${py}`} stroke="var(--text-primary)" strokeWidth={2} />

              {showTan && tan !== null && (
                <g stroke={TAN} clipPath="url(#trig-frame)">
                  <path d={`M${cos < 0 ? px : cx} ${cos < 0 ? py : cy}L${wall} ${gy(tan)}`} strokeWidth={1.6} strokeDasharray="5 4" />
                  <path d={`M${wall} ${cy}V${tanY}`} strokeWidth={5} />
                  {!hidden && !tanOff && <path d={`M${wall} ${tanY}H${at}`} strokeWidth={1.6} strokeDasharray="6 4" />}
                </g>
              )}

              {!hidden && (
                <g opacity={flat < 1 ? 0.3 : 1}>
                  <path d={`M${px} ${py}H${at}`} stroke={SIN} strokeWidth={1.6} strokeDasharray="6 4" />
                  <path d={`M${at - 2} ${cy}V${sinY}`} stroke={SIN} strokeWidth={4} strokeLinecap="butt" />
                  {swing > 0 && (
                    <>
                      <path d={`M${qx} ${qy}H${at}`} stroke={leadColor} strokeWidth={1.6} strokeDasharray="6 4" />
                      <path d={`M${at + 2} ${cy}V${leadY}`} stroke={leadColor} strokeWidth={4} strokeLinecap="butt" />
                      <circle cx={at} cy={leadY} r={6} fill={leadColor} {...RING} />
                    </>
                  )}
                  <circle cx={at} cy={sinY} r={6} fill={SIN} {...RING} />
                  {showTan && tan !== null && !tanOff && <circle cx={at} cy={tanY} r={6} fill={TAN} {...RING} />}
                </g>
              )}
              {flat === 1 && <circle cx={at} cy={cy} r={6} fill={THETA} {...RING} />}
              {showLegHandle && <circle cx={legX} cy={legY} r={6} fill={COS} {...RING} />}
              {swing > 0 && (
                <>
                  <circle cx={qx} cy={qy} r={9} fill={LEAD} {...RING} />
                  <text x={qx} y={qy} textAnchor="middle" dominantBaseline="central" fontSize={11} fill="var(--math-canvas-bg)">Q</text>
                </>
              )}
              <circle cx={px} cy={py} r={9} fill="var(--math-handle-p)" {...RING} />

              <text x={px} y={py} textAnchor="middle" dominantBaseline="central" fontSize={11} fill="var(--math-handle-label)">P</text>

              <g style={HALO} dominantBaseline="central">
                {Math.abs(sin) > 0.25 && (
                  <text
                    x={px + (inset ? -1 : 1) * Math.sign(cos || 1) * 7}
                    y={cy - Math.sign(sin) * Math.max(10, Math.abs(sin) * r * 0.25)}
                    style={CIRCLE_TEXT}
                    textAnchor={inset === cos > 0 ? 'end' : 'start'}
                    fill={SIN}
                  >
                    sin θ
                  </text>
                )}
                {Math.abs(cos) > 0.4 && (
                  <text x={(cx + px) / 2} y={cy + (sin >= 0 ? 13 : -13)} textAnchor="middle" fill={COS} style={CIRCLE_TEXT}>cos θ</text>
                )}
                {isUp && Math.abs(cos) > 0.25 && (
                  <text x={cx - Math.sign(cos) * 7} y={cy - (cos * r) / 2} textAnchor={cos > 0 ? 'end' : 'start'} fill={COS} style={CIRCLE_TEXT}>cos θ</text>
                )}
                {!hidden && names.map((item, i) => (
                  <text key={item.name} x={at + (labelRight ? 12 : -12)} y={nameYs[i]} textAnchor={labelRight ? 'start' : 'end'} fill={item.color}>{item.name}</text>
                ))}
                {showTan && tan !== null && (tanOff || (hidden && Math.abs(tan) > 0.3)) && (
                  <text x={wall + 8} y={clamp(tanY - 10 * Math.sign(tan), 12, bottom - 12)} fill={TAN}>
                    tan θ{tanOff ? ` = ${minus(formatNum(tan, 1))} ${tan > 0 ? '↑' : '↓'}` : ''}
                  </text>
                )}
                {hidden && <text x={(wall + width) / 2} y={gy(1.4)} textAnchor="middle" fill="var(--text-muted)">Waves hidden</text>}
              </g>
            </g>
          </svg>
        </div>

        <div className="viz-legend">Drag P, the free end of the cos θ leg, or anywhere on the graph. The numbers on the thread count radii.</div>

        <div className="viz-controls-row">
          <label className="control-field">
            <div className="control-label-row">
              <span>Angle θ</span>
              <span className="mono-val">{formatAngle(theta)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={-96}
              max={96}
              value={Math.round(theta / SLIDER_STEP)}
              aria-valuetext={formatAngle(theta)}
              onChange={(e) => {
                change({ theta: limitTheta(view, Number(e.target.value) * SLIDER_STEP) });
              }}
            />
          </label>
          <label className="control-field">
            <div className="control-label-row">
              <span>Swing the triangle</span>
              <span className="mono-val">{swingDegrees}°</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={0}
              max={90}
              step={5}
              value={swingDegrees}
              aria-valuetext={`${swingDegrees} degrees`}
              onChange={(e) => change({ swing: (Number(e.target.value) / 90) * QUARTER, lap: lap && flat < 1 })}
            />
          </label>
          <label className="control-field">
            <div className="control-label-row">
              <span>Lay the thread flat</span>
              <span className="mono-val">{formatNum(flat * 100, 0)}%</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={0}
              max={100}
              step={5}
              value={Math.round(flat * 100)}
              onChange={(e) => {
                const next = Number(e.target.value) / 100;
                change({ flat: next, lap: true, ...(next === 1 && { held: start, motion: 'settle' }) });
              }}
            />
          </label>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">One Circle, Two Heights</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <MathTex tex={String.raw`\sin\theta`} />
            <span className="mono-val">{minus(formatNum(sin, 3))}</span>
          </div>
          <div className="readout-row">
            <MathTex tex={isUp ? String.raw`\cos\theta = \sin\!\left(\theta + \tfrac{\pi}{2}\right)` : String.raw`\cos\theta`} />
            <span className="mono-val">{minus(formatNum(cos, 3))}</span>
          </div>
        </div>

        <div className="insight-callout">{explain(view, showTan)}</div>

        <div>
          <h3 className="panel-heading" style={{ fontSize: '1rem', marginBottom: '0.55rem' }}>
            Try These
          </h3>
          <div className="prompt-list">
            {PROMPTS.map((item) => (
              <button
                key={item.title}
                type="button"
                className={`prompt-card ${prompt === item.title ? 'is-active' : ''}`}
                onClick={() => {
                  setShowTan(false);
                  setView({ ...START, ...item.view });
                  setPrompt(item.title);
                }}
              >
                <span className="prompt-title">{item.title}</span>
                <span className="prompt-desc">{item.description}</span>
              </button>
            ))}
          </div>
        </div>
      </aside>
    </div>
  );
}

export default UnitCircleTrigViz;
