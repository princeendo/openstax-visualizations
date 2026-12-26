import { useState, useMemo, useEffect } from 'react';
import { MathTex } from '../../components/MathTex';
import {
  LinkedPlot,
  Slider,
  ink,
  first,
  second,
  curve,
  active,
  paper,
  tangent,
  num,
} from '../shared/LinkedPlot';
import { clamp } from '../shared/plot';
import {
  buildSpringCoilPath,
  evaluateOscillatorState,
  phaseCaption,
  sampleOscillatorTrajectory,
  summarizeOscillator,
  T_TIME_MAX,
  type OscillatorParams,
} from './math';

const T = T_TIME_MAX;
const Y = (x: number) => 143 + 39 * x;
const X = (t: number) => 74 + (115 * t) / T;
const presets = [0, 0.35, 2, 3];
export function HarmonicOscillatorAppsViz() {
  const [params, P] = useState<OscillatorParams>({ m: 1, k: 1, c: 0.35, x0: 1.5 });
  const [t, set] = useState(0),
    [playing, play] = useState(false);
  const { m, k, c, x0 } = params;
  const states = useMemo(() => sampleOscillatorTrajectory(params, T, 480), [params]);
  const e = evaluateOscillatorState(t, params),
    info = summarizeOscillator(params);
  const limit = Math.max(2, Math.ceil(Math.abs(x0) * info.omega0));
  const V = (v: number) => 258 + (49 * v) / limit;
  const vy = (v: number) => 302 - (29 * v) / limit;
  const initial = 0.5 * k * x0 * x0;
  const bar = initial ? 210 / initial : 0;
  const y = Y(e.x);
  const paths = useMemo(
    () => ({
      time: states.map((s) => X(s.t) + ',' + Y(s.x)).join(' '),
      phase: states.map((s) => V(s.v) + ',' + Y(s.x)).join(' '),
      velocity: states.map((s) => X(s.t) + ',' + vy(s.v)).join(' '),
    }),
    [states, limit],
  );
  useEffect(() => {
    if (!playing) return;
    let frame = 0,
      last = performance.now();
    function tick(now: number) {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      set((prev) => Math.min(T, prev + dt));
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing]);
  useEffect(() => {
    if (t >= T) play(false);
  }, [t]);
  function seek(v: number) {
    play(false);
    set(v);
  }
  function adjust(p: Partial<OscillatorParams>) {
    P({ ...params, ...p });
    seek(0);
  }
  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <p>
          Will the mass cross equilibrium? Will its phase path loop? Try increasing c with m = k =
          1.
        </p>
        <div className="preset-pills">
          {presets.map((v) => (
            <button
              key={v}
              className={'btn btn-sm ' + (m === 1 && k === 1 && c === v ? 'is-selected' : '')}
              aria-pressed={m === 1 && k === 1 && c === v}
              onClick={() => adjust({ m: 1, k: 1, c: v })}
            >
              c = {v}
            </button>
          ))}
        </div>
        <div className="preset-pills">
          <button
            className="btn btn-primary btn-sm"
            onClick={() => {
              if (t === T) set(0);
              play(!playing);
            }}
          >
            {playing ? 'Pause' : t === T ? 'Replay' : 'Play'}
          </button>
          <button className="btn btn-sm" onClick={() => seek(0)}>
            Reset t = 0
          </button>
          <button
            className="btn btn-sm"
            onClick={() => adjust({ k: Math.min(8, k * 2) })}
            disabled={k >= 8}
          >
            Stiffer spring
          </button>
        </div>
        <LinkedPlot
          height={445}
          label="Drag the mass to set displacement. Scrub time or trace the phase path. A horizontal guide links the same displacement across all views."
          drag={(u, v, sx, sy) => {
            if (sy > 342) return;
            if (sx < 65 && sy < 247)
              adjust({ x0: clamp(Math.round(((v - 143) / 39) * 20) / 20, -1.8, 1.8) });
            else if (sx > 199 && sy < 247) {
              const distance = (s: typeof e) => (V(s.v) - u) ** 2 + (Y(s.x) - v) ** 2;
              seek(states.reduce((best, s) => (distance(s) < distance(best) ? s : best)).t);
            } else seek(T * clamp((u - 74) / 115, 0, 1));
          }}
        >
          <text x={8} y={16}>
            Mass
          </text>
          <text x={77} y={16} fill={curve}>
            Position x(t)
          </text>
          <text x={208} y={16} fill={second}>
            Phase (v, x)
          </text>
          <path d="M6 31H58" stroke={ink} strokeWidth={5} />
          <path
            d={buildSpringCoilPath(20, 32, y - 12, 8, 9)}
            stroke={curve}
            strokeWidth={2}
            fill="none"
          />
          {c > 0 && (
            <g stroke={first} strokeWidth={2} fill="none">
              <path d="M46 33V40M39 55V40H53V55" />
              <path d={`M41 48H51 M46 48V${y - 12}`} />
            </g>
          )}
          <path d="M6 143H313 M74 61V222 M258 61V222" stroke={ink} opacity=".7" />
          <text x={8} y={246}>
            Positive x ↓
          </text>
          <text x={92} y={246}>
            0 → 12 s
          </text>
          <text x={209} y={246}>
            v → ±{limit} m/s
          </text>
          <path d={`M30 ${y}H${V(e.v)} M${X(t)} 52V338`} stroke={active} strokeDasharray="4 3" />
          <polyline points={paths.time} fill="none" stroke={curve} strokeWidth={2} />
          <polyline points={paths.phase} fill="none" stroke={second} strokeWidth={2} />
          <circle cx={258} cy={Y(x0)} r={5} stroke={second} strokeWidth={2} fill={paper} />
          <rect x={8} width={49} y={y - 12} height={24} rx={4} fill={curve} />
          <text x={32} y={y + 4} fill={paper} textAnchor="middle" fontWeight="bold">
            m
          </text>
          <circle cx={V(e.v)} cy={y} r={4} fill={active} />
          <circle cx={X(t)} cy={y} r={4} fill={active} />
          <text x={160} y={40} textAnchor="middle">
            x ≈ {num(e.x)} m · v ≈ {num(e.v)} m/s
          </text>
          <path d="M74 302H189" stroke={ink} />
          <text x={65} y={282} textAnchor="end" fill={first}>
            v(t)
          </text>
          <text x={65} y={306} textAnchor="end">
            0
          </text>
          <polyline points={paths.velocity} stroke={first} strokeWidth={1.7} fill="none" />
          <circle cx={X(t)} cy={vy(e.v)} r={4} fill={active} />
          <text x={207} y={285}>
            Time (s)
          </text>
          <text x={207} y={310} fill={active} fontSize={17}>
            {t.toFixed(2)}
          </text>
          <text x={160} y={353} textAnchor="middle" fill={second} fontWeight="bold">
            {phaseCaption(params)}
          </text>
          <text x={10} y={381}>
            Spring
          </text>
          <text x={110} y={381}>
            Kinetic
          </text>
          <text x={220} y={381}>
            Dissipated
          </text>
          <path d="M10 396H220" stroke={ink} opacity=".2" strokeWidth={12} />
          <path d={`M10 396h${bar * e.potentialEnergy}`} stroke={curve} strokeWidth={12} />
          <path
            d={`M${10 + bar * e.potentialEnergy} 396h${bar * e.kineticEnergy}`}
            stroke={first}
            strokeWidth={12}
          />
          <path
            d={`M${10 + bar * e.totalEnergy} 396H220`}
            stroke={tangent}
            strokeDasharray="2 3"
            strokeWidth={12}
            opacity={initial && c > 0 ? 1 : 0}
          />
          <text x={231} y={400}>
            Joules
          </text>
          <text x={10} y={423} fill={curve}>
            {num(e.potentialEnergy)}
          </text>
          <text x={110} y={423} fill={first}>
            {num(e.kineticEnergy)}
          </text>
          <text x={220} y={423} fill={tangent}>
            {num(Math.max(0, initial - e.totalEnergy))}
          </text>
        </LinkedPlot>
        <Slider label="Time (s)" min={0} max={T} value={t} change={seek} />
        <Slider
          label="Initial x (m)"
          min={-1.8}
          max={1.8}
          step={0.05}
          value={x0}
          change={(x0) => adjust({ x0 })}
        />
        <Slider
          label="Mass m (kg)"
          min={0.5}
          max={3}
          step={0.1}
          value={m}
          change={(m) => adjust({ m })}
        />
        <Slider
          label="Stiffness k (N/m)"
          min={1}
          max={8}
          step={0.1}
          value={k}
          change={(k) => adjust({ k })}
        />
        <Slider
          label="Damping c (N·s/m)"
          min={0}
          max={3}
          step={0.05}
          value={c}
          change={(c) => adjust({ c })}
        />
      </div>
      <aside className="surface-card viz-guide-panel">
        <h2 className="panel-heading">One mass, three views</h2>
        <p>
          Pull the block down and press Play. The horizontal line through the dots shows the same
          displacement in all three views. Drag either graph to inspect the motion.
        </p>
        <p>
          On the right, velocity runs horizontally. At a turning point, where should the phase dot
          lie? The open ring marks the release from rest. The horizontal center line marks
          equilibrium.
        </p>
        <MathTex tex="mx''+cx'+kx=0" />
        <div>Natural frequency ≈ {num(info.omega0)} rad/s</div>
        <div>
          Critical damping ≈ {num(info.criticalC)} N·s/m · ζ ≈ {num(info.zeta)}
        </div>
        <p>
          Mechanical energy ≈ {num(e.totalEnergy)} J. The bar spans the release energy. Try c = 0
          and watch energy shift between spring and motion.
        </p>
        <MathTex tex="E=\tfrac12 kx^2+\tfrac12 mv^2" />
        <p>
          In a series RLC circuit the same equation describes charge. Inductance replaces mass,
          resistance replaces damping and inverse capacitance replaces stiffness.
        </p>
      </aside>
    </div>
  );
}
export default HarmonicOscillatorAppsViz;
