import { useEffect, useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { clamp, formatNum } from '../shared/plot';
import {
  bendPoint,
  dragTheta,
  formatPi,
  otherNames,
  POLAR_PRESETS,
  pressTheta,
  splitBySign,
  type Point,
  type PolarPreset,
  type SignedRun,
} from './math';

const HEIGHT = 370;
const FLAT_WIDTH = 290;
const BENT_WIDTH = 440;
// Both views use the same scale, so a bar and its spoke have the same length on screen.
const PX_PER_R = 46;
const AXIS_LENGTH = 5.7;
const STEP = Math.PI / 24;
const START_BEND = 0.2;

const isNegative = (r: number) => r < -1e-9;
const signColor = (negative: boolean) => (negative ? 'var(--math-tangent)' : 'var(--math-curve)');

interface ViewProps {
  preset: PolarPreset;
  theta: number;
  bend: number;
  width: number;
  label: string;
  /** Other bars on this graph that end at the same polar point. */
  sameBars: number[];
  /** Half-turns added to the ray while the point stays put; whole numbers are new names. */
  turn?: number;
  onTheta: (theta: number) => void;
}

/** The r(θ) graph, its bars and its grid, all drawn through one bend. */
function BentGraph({ preset, theta, bend, width, label, sameBars, turn = 0, onTheta }: ViewProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  // The drag's own angle, which may run past the ends of the graph.
  const dragging = useRef<number | null>(null);
  // From the finger to the dot, so a touch slightly off the dot does not move it.
  const grip = useRef<Point>({ x: 0, y: 0 });
  // A touch on the dot drags it; a touch anywhere else scrolls the page.
  useEffect(() => {
    const svg = svgRef.current!;
    const hold = (event: TouchEvent) => {
      if ((event.target as Element).closest('[data-drag]')) event.preventDefault();
    };
    svg.addEventListener('touchstart', hold, { passive: false });
    return () => svg.removeEventListener('touchstart', hold);
  }, []);
  const { thetaMax, rLow, rHigh } = preset;
  const axisUnit = AXIS_LENGTH / thetaMax;
  const isPolar = bend === 1;

  // Keep the grid and its θ labels centered while it bends.
  const center = useMemo(() => {
    const xs: number[] = [];
    const ys: number[] = [];
    for (let i = 0; i <= 96; i++) {
      for (const r of [rLow, rHigh + 0.8]) {
        const p = bendPoint((thetaMax * i) / 96, r, bend, axisUnit);
        xs.push(p.x);
        ys.push(p.y);
      }
    }
    return {
      x: (Math.min(...xs) + Math.max(...xs)) / 2,
      y: (Math.min(...ys) + Math.max(...ys)) / 2,
    };
  }, [thetaMax, rLow, rHigh, bend, axisUnit]);

  const at = (t: number, r: number): Point => {
    const p = bendPoint(t, r, bend, axisUnit);
    return {
      x: width / 2 + (p.x - center.x) * PX_PER_R,
      y: HEIGHT / 2 - (p.y - center.y) * PX_PER_R,
    };
  };
  const pathOf = (points: { theta: number; r: number }[]) =>
    points
      .map(({ theta: t, r }, i) => {
        const p = at(t, r);
        return `${i === 0 ? 'M' : 'L'}${p.x.toFixed(2)} ${p.y.toFixed(2)}`;
      })
      .join('');
  const alongTheta = (end: number, r: (t: number) => number) =>
    pathOf(Array.from({ length: 121 }, (_, i) => ({ theta: (end * i) / 120, r: r((end * i) / 120) })));

  const line = (t: number, r0: number, r1: number) => {
    const a = at(t, r0);
    const b = at(t, r1);
    return { x1: a.x, y1: a.y, x2: b.x, y2: b.y };
  };

  const full = useMemo(() => splitBySign(preset, thetaMax), [preset, thetaMax]);
  const traced = useMemo(() => splitBySign(preset, theta), [preset, theta]);
  const curve = (runs: SignedRun[], opacity: number, strokeWidth: number) =>
    runs.map((run, i) => (
      <path
        key={i}
        d={pathOf(run.points)}
        fill="none"
        stroke={signColor(run.negative)}
        strokeWidth={strokeWidth}
        strokeOpacity={opacity}
        strokeLinejoin="round"
      />
    ));

  const barCount = Math.round(thetaMax / (Math.PI / 12));
  const tickStep = thetaMax > 7 ? Math.PI : Math.PI / 2;
  const thetaTicks = Array.from({ length: Math.round(thetaMax / tickStep) + 1 }, (_, i) => i * tickStep);
  const rTicks: number[] = [];
  for (let r = Math.ceil(rLow); r <= rHigh; r++) rTicks.push(r);

  // Angles that point the same way end up at one spot, so stack their labels there.
  const thetaLabels: { x: number; y: number; text: string }[] = [];
  for (const t of thetaTicks) {
    const p = at(t, rHigh + 0.46);
    const below = thetaLabels.filter((l) => Math.hypot(l.x - p.x, l.y - p.y) < 40).at(-1);
    thetaLabels.push({ ...(below && bend > 0.5 ? { x: p.x, y: Math.min(p.y, below.y - 15) } : p), text: formatPi(t) });
  }

  const r = preset.r(theta);
  const backward = isNegative(Math.floor(turn) % 2 === 0 ? r : -r);
  const color = signColor(backward);
  const rayTheta = theta + turn * Math.PI;
  const tip = at(theta, r);
  const pole = at(0, 0);

  const toWorld = (event: React.PointerEvent<SVGSVGElement>): Point => {
    const rect = svgRef.current!.getBoundingClientRect();
    const sx = ((event.clientX - rect.left) / rect.width) * width;
    const sy = ((event.clientY - rect.top) / rect.height) * HEIGHT;
    return {
      x: center.x + (sx - width / 2) / PX_PER_R,
      y: center.y - (sy - HEIGHT / 2) / PX_PER_R,
    };
  };
  const dragTo = (angle: number) => {
    dragging.current = angle;
    const next = clamp(angle, 0, thetaMax);
    const snapped = Math.round(next / (2 * STEP)) * 2 * STEP;
    onTheta(Math.abs(next - snapped) < 0.03 ? snapped : next);
  };

  const text = {
    fontSize: 13,
    fontFamily: 'var(--font-mono)',
    fill: 'var(--math-axis-label)',
    textAnchor: 'middle',
    stroke: 'var(--math-canvas-bg)',
    strokeWidth: 4,
    paintOrder: 'stroke',
  } as const;

  return (
    <svg
      ref={svgRef}
      className="viz-svg"
      viewBox={`0 0 ${width} ${HEIGHT}`}
      style={{ aspectRatio: `${width} / ${HEIGHT}`, cursor: 'grab', touchAction: 'pan-y' }}
      role="img"
      aria-label={label}
      onPointerDown={(event) => {
        const touch = event.pointerType === 'touch';
        if (touch && !(event.target as Element).closest('[data-drag]')) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        const p = toWorld(event);
        const dot = bendPoint(theta, r, bend, axisUnit);
        grip.current = touch ? { x: dot.x - p.x, y: dot.y - p.y } : { x: 0, y: 0 };
        dragTo(touch ? theta : pressTheta(p, preset, bend, axisUnit, theta));
      }}
      onPointerMove={(event) => {
        if (dragging.current === null) return;
        const p = toWorld(event);
        dragTo(dragTheta({ x: p.x + grip.current.x, y: p.y + grip.current.y }, bend, axisUnit, dragging.current));
      }}
      onPointerUp={() => (dragging.current = null)}
      onPointerCancel={() => (dragging.current = null)}
    >
      {/* Grid: θ-lines become rays, r-lines become circles */}
      <g fill="none" stroke="var(--math-grid-major)">
        {rTicks.map((v) => v !== 0 && <path key={`r${v}`} d={alongTheta(thetaMax, () => v)} />)}
        {thetaTicks.map((t) => (
          <line key={`t${t}`} {...line(t, rLow, rHigh)} />
        ))}
      </g>
      <path d={alongTheta(thetaMax, () => 0)} fill="none" stroke="var(--math-axis)" strokeWidth={1.8} />

      {Array.from({ length: barCount + 1 }, (_, i) => {
        const t = (thetaMax * i) / barCount;
        const v = preset.r(t);
        return (
          <line
            key={i}
            {...line(t, 0, v)}
            stroke={signColor(v < 0)}
            strokeWidth={1.6}
            strokeOpacity={t <= theta + 1e-9 ? 0.5 : 0.2}
            strokeDasharray={v < 0 ? '4 3' : undefined}
          />
        );
      })}
      {curve(full, 0.32, 1.8)}
      {curve(traced, 1, 3)}

      {/* θ so far: on the axis when flat, opening into the usual angle arc */}
      <path
        d={alongTheta(rayTheta, (t) => bend * (0.35 + 0.03 * Math.min(t, 16)))}
        fill="none"
        stroke="var(--math-parameter)"
        strokeWidth={3}
      />
      <line {...line(rayTheta, 0, rHigh)} stroke="var(--math-parameter)" strokeWidth={2} strokeDasharray="2 4" />

      {isPolar && (
        <g strokeWidth={2}>
          <line x1={pole.x} y1={pole.y} x2={tip.x} y2={pole.y} stroke="var(--math-secant)" />
          <line x1={tip.x} y1={pole.y} x2={tip.x} y2={tip.y} stroke="var(--math-area)" />
        </g>
      )}

      {thetaLabels.map((l) => (
        <text key={l.text} x={l.x} y={l.y + 4} {...text}>
          {l.text}
        </text>
      ))}
      {rTicks.map((v) => {
        const p = at(0, v);
        return (
          <text key={v} x={p.x} y={p.y + 17} {...text}>
            {v === 0 && isPolar ? '' : formatNum(v, 0)}
          </text>
        );
      })}

      {sameBars.map((t) => {
        const p = at(t, preset.r(t));
        return (
          <g key={t} fill="none" stroke={signColor(isNegative(preset.r(t)))} strokeWidth={2.4}>
            <line {...line(t, 0, preset.r(t))} />
            <circle cx={p.x} cy={p.y} r={11} />
          </g>
        );
      })}
      <line {...line(theta, 0, r)} stroke={color} strokeWidth={5} strokeDasharray={backward ? '8 4' : undefined} />
      {isPolar && Math.min(Math.abs(tip.x - pole.x), Math.abs(tip.y - pole.y)) > 14 && (
        <>
          <text x={(pole.x + tip.x) / 2} y={pole.y + (tip.y > pole.y ? -8 : 17)} {...text} fill="var(--math-secant)">
            x
          </text>
          <text x={tip.x + (tip.x < pole.x ? -10 : 10)} y={(pole.y + tip.y) / 2 + 4} {...text} fill="var(--math-area)">
            y
          </text>
        </>
      )}
      <circle cx={tip.x} cy={tip.y} r={7.5} fill={color} stroke="var(--math-handle-ring)" strokeWidth={2} />
      {/* About 24px in radius on a phone */}
      <circle data-drag cx={tip.x} cy={tip.y} r={32} fill="transparent" />
    </svg>
  );
}

const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function PolarCoordinatesViz() {
  const [preset, setPreset] = useState(() => POLAR_PRESETS[0]);
  const [theta, setTheta] = useState(preset.startTheta);
  const [bend, setBend] = useState(START_BEND);
  const [guess, setGuess] = useState<number | null>(null);
  const [motion, setMotion] = useState<'bend' | 'flatten' | 'sweep' | 'turn' | null>(null);
  // Half-turns of the ray about the fixed point: where it is, and where it is swinging to.
  const [turn, setTurn] = useState(0);
  const [turnGoal, setTurnGoal] = useState(0);

  useEffect(() => {
    if (!motion) return;
    let last = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const dt = clamp((now - last) / 1000, 0, 0.05);
      last = now;
      if (motion === 'sweep') setTheta((t) => Math.min(preset.thetaMax, t + dt * 1.2));
      else if (motion === 'turn') setTurn((k) => Math.min(turnGoal, k + dt * 0.8));
      else setBend((b) => clamp(b + (motion === 'bend' ? dt : -dt) * 0.4, 0, 1));
      frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [motion, preset, turnGoal]);

  const finished =
    (motion === 'bend' && bend === 1) ||
    (motion === 'flatten' && bend === 0) ||
    (motion === 'sweep' && theta === preset.thetaMax) ||
    (motion === 'turn' && turn === turnGoal);
  useEffect(() => {
    if (finished) setMotion(null);
  }, [finished]);

  const resetTurn = () => {
    setTurn(0);
    setTurnGoal(0);
  };

  const choosePreset = (next: PolarPreset) => {
    setMotion(null);
    setPreset(next);
    setTheta(next.startTheta);
    setBend(START_BEND);
    setGuess(null);
    resetTurn();
  };

  const chooseTheta = (next: number) => {
    setMotion((m) => (m === 'sweep' || m === 'turn' ? null : m));
    resetTurn();
    setTheta(next);
  };

  const toggleBend = () => {
    resetTurn();
    if (motion === 'bend' || motion === 'flatten') setMotion(null);
    else if (prefersReducedMotion()) setBend(bend === 1 ? 0 : 1);
    else setMotion(bend === 1 ? 'flatten' : 'bend');
  };

  const isPolar = bend === 1;
  const r = preset.r(theta);
  const atPole = Math.abs(r) < 1e-9;
  const halfTurns = Math.floor(turn);
  const sameBars = isPolar ? otherNames(preset, theta) : [];
  const nameOf = (k: number) => {
    const signed = atPole ? 0 : k % 2 === 0 ? r : -r;
    return (
      <span className="mono-val" style={{ color: signColor(isNegative(signed)) }}>
        {`(${formatNum(signed)}, ${formatPi(theta + k * Math.PI)})`}
      </span>
    );
  };

  const turnRay = () => {
    setTurnGoal(turnGoal + 1);
    if (prefersReducedMotion()) setTurn(turnGoal + 1);
    else setMotion('turn');
  };
  const bendName = bend === 0 ? 'flat' : isPolar ? 'polar' : `${Math.round(bend * 100)}%`;

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Choose r(θ)">
            {POLAR_PRESETS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`btn btn-sm ${preset === item ? 'is-selected' : ''}`}
                aria-pressed={preset === item}
                onClick={() => choosePreset(item)}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div style={{ marginBottom: '0.9rem' }}>
          <p style={{ margin: '0 0 0.6rem' }}>
            <strong>Predict:</strong> <MathTex tex={preset.formulaTex} />. {preset.question}
          </p>
          <div className="preset-pills" role="group" aria-label="Your prediction">
            {preset.options.map((option, i) => (
              <button
                key={option}
                type="button"
                className={`btn btn-sm ${guess === i ? 'is-selected' : ''}`}
                aria-pressed={guess === i}
                onClick={() => setGuess(i)}
              >
                {option}
              </button>
            ))}
          </div>
        </div>

        {/* Side by side from 500px; below that, stacked at widths that keep the two scales equal. */}
        <div
          className="svg-stage-wrap"
          style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center' }}
        >
          <div style={{ width: `max(${(100 * FLAT_WIDTH) / (FLAT_WIDTH + BENT_WIDTH)}%, min(${(100 * FLAT_WIDTH) / BENT_WIDTH}%, (500px - 100%) * 999))` }}>
            <div className="control-label-row" style={{ justifyContent: 'center', paddingTop: '0.6rem' }}>
              Graph of r(θ), on its side
            </div>
            <BentGraph
              preset={preset}
              theta={theta}
              bend={0}
              sameBars={sameBars}
              width={FLAT_WIDTH}
              label="Graph of r against θ on its side, with θ upward and r to the right"
              onTheta={chooseTheta}
            />
          </div>
          <div style={{ width: `max(${(100 * BENT_WIDTH) / (FLAT_WIDTH + BENT_WIDTH)}%, min(100%, (500px - 100%) * 999))` }}>
            <div className="control-label-row" style={{ justifyContent: 'center', paddingTop: '0.6rem' }}>
              The same bars, bent
            </div>
            <BentGraph
              preset={preset}
              theta={theta}
              bend={bend}
              sameBars={sameBars}
              turn={turn}
              width={BENT_WIDTH}
              label={`The same graph, bent toward polar form: ${bendName}`}
              onTheta={chooseTheta}
            />
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.4rem 0.8rem', marginTop: '0.75rem' }}>
          <button
            type="button"
            className="btn btn-sm"
            style={{ opacity: isPolar ? 1 : 0.5 }}
            disabled={!isPolar}
            onClick={turnRay}
          >
            Keep the point, turn the ray by π
          </button>
          <span aria-live={motion === 'sweep' ? 'off' : 'polite'}>
            {isPolar ? <>Its name: {nameOf(halfTurns)}</> : 'Finish the bend first.'}
          </span>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            <span>
              <MathTex tex="r \ge 0" />, along the ray
            </span>
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-tangent)' }} />
            <span>
              <MathTex tex="r < 0" />, backward (dashed)
            </span>
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-parameter)' }} />
            <span>
              <MathTex tex="\theta" /> and its ray
            </span>
          </span>
          {isPolar && (
            // Hidden, not removed, so the controls below do not jump during a sweep.
            <span className="legend-item" style={{ visibility: sameBars.length ? 'visible' : 'hidden' }}>
              ○ another bar with the same polar point
            </span>
          )}
        </div>

        <div
          className="viz-controls-row"
          style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))' }}
        >
          <div className="control-field">
            <label className="control-label-row" htmlFor="polar-bend">
              <span>Bend the θ-axis to a point</span>
              <span className="mono-val">{bendName}</span>
            </label>
            <input
              id="polar-bend"
              className="range-slider"
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={bend}
              aria-valuetext={bendName}
              onChange={(e) => {
                setMotion(null);
                resetTurn();
                setBend(Number(e.target.value));
              }}
            />
            <button type="button" className="btn btn-sm btn-primary" onClick={toggleBend}>
              {motion === 'bend' || motion === 'flatten' ? 'Pause' : isPolar ? 'Flatten' : 'Bend'}
            </button>
          </div>
          <div className="control-field">
            <label className="control-label-row" htmlFor="polar-theta">
              <span>Angle θ (or drag the dot)</span>
              <span className="mono-val">{formatPi(theta)}</span>
            </label>
            <input
              id="polar-theta"
              className="range-slider"
              type="range"
              min={0}
              max={Math.round(preset.thetaMax / STEP)}
              step={1}
              value={theta / STEP}
              aria-valuetext={formatPi(theta)}
              onChange={(e) => chooseTheta(Number(e.target.value) * STEP)}
            />
            <div className="preset-pills" role="group" aria-label="Angle landmarks" style={{ flexWrap: 'wrap' }}>
              {Array.from({ length: Math.round(2 * preset.thetaMax / Math.PI) + 1 }, (_, i) => {
                const angle = i * Math.PI / 2;
                const selected = Math.abs(theta - angle) < 1e-8;
                return (
                  <button
                    key={i}
                    type="button"
                    className={`btn btn-sm ${selected ? 'is-selected' : ''}`}
                    aria-pressed={selected}
                    onClick={() => chooseTheta(angle)}
                  >
                    {formatPi(angle)}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                resetTurn();
                if (motion !== 'sweep' && theta >= preset.thetaMax) setTheta(0);
                setMotion(motion === 'sweep' ? null : 'sweep');
              }}
            >
              {motion === 'sweep' ? 'Pause' : 'Sweep θ'}
            </button>
          </div>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div className="insight-callout" aria-live="polite">
          {isPolar && guess !== null && <div>You said: {preset.options[guess]}.</div>}
          {isPolar
            ? preset.answer
            : 'Bend the graph to find out. Each bar keeps its length; only its direction changes. The θ-axis shrinks to one point, the pole.'}
        </div>

        <div>
          <h2 className="panel-heading" style={{ marginBottom: '0.55rem' }}>
            {isPolar ? 'One point, many names' : 'The selected bar'}
          </h2>
          <div className="math-readout-box">
            <div className="readout-row">
              <span>(r, θ) on this graph</span>
              {nameOf(0)}
            </div>
            {isPolar && (
              <div className="readout-row">
                <span>
                  <span style={{ color: 'var(--math-secant)' }}>x = r cos θ</span>,{' '}
                  <span style={{ color: 'var(--math-area)' }}>y = r sin θ</span>
                </span>
                <span className="mono-val">
                  {`(${formatNum(r * Math.cos(theta))}, ${formatNum(r * Math.sin(theta))})`}
                </span>
              </div>
            )}
          </div>
          {isPolar && (
            <p style={{ margin: '0.75rem 0 0' }}>
              {atPole
                ? 'At the pole r = 0, so every angle names this point: (0, any θ).'
                : halfTurns < 2
                  ? 'Turn the ray by π and the dot stays still. What has to change in its name?'
                  : 'The names never run out: (r, θ + 2kπ) and (−r, θ + π + 2kπ), for every integer k, negative ones too.'}
            </p>
          )}
        </div>
      </aside>
    </div>
  );
}

export default PolarCoordinatesViz;
