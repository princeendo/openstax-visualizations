import { useEffect, useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { arrowHead2D } from '../shared/projection3d';
import { buildPolylinePath, clamp, createPlotTransform, formatNum } from '../shared/plot';
import {
  DAMPER_C_MAX,
  DAMPER_C_MIN,
  MASS_MAX,
  MASS_MIN,
  SPRING_K_MAX,
  SPRING_K_MIN,
  T_PHASE_MAX,
  T_TIME_MAX,
  X0_MAX,
  X0_MIN,
  buildSpringCoilPath,
  computePhaseBounds,
  computeTimeBounds,
  evaluateOscillatorState,
  sampleOscillatorTrajectory,
  summarizeOscillator,
  type OscillatorParams,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;

const RIG_X = 20;
const RIG_Y = 55;
const RIG_W = 220;
const RIG_H = 450;
const RIG_EQ_Y = 200;
const RIG_PX_PER_UNIT = 40;

const TIME_X = 265;
const TIME_Y = 55;
const TIME_W = 515;
const TIME_H = 220;

const PHASE_X = 265;
const PHASE_Y = 295;
const PHASE_W = 515;
const PHASE_H = 210;

const PHASE_CAPTIONS = {
  undamped: 'Closed energy orbit',
  underdamped: 'Inward energy-decay spiral',
  critical: 'Nonoscillatory return (critical damping)',
  overdamped: 'Nonoscillatory return (overdamped)',
} as const;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  params: OscillatorParams;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'closed-orbit',
    title: '1. Zero damping traces a closed energy-conserving orbit',
    description:
      'Set c = 0 (m = 1.0, k = 4.0, x₀ = 1.5). Kinetic and potential energy swap back and forth endlessly, so (x, v) repeats the exact same ellipse forever.',
    params: { m: 1.0, k: 4.0, c: 0.0, x0: 1.5 },
  },
  {
    id: 'stiffer-spring',
    title: '2. Stiffer spring k speeds up ω₀ = √(k/m)',
    description:
      'Raise k = 7.5 with m = 0.8 and c = 0.15. Higher stiffness tightens the oscillation period and stretches the phase loop vertically along velocity v.',
    params: { m: 0.8, k: 7.5, c: 0.15, x0: 1.3 },
  },
  {
    id: 'inward-spiral',
    title: '3. Underdamping drains energy along an inward spiral',
    description:
      'Set c = 0.65 with m = 1.2, k = 4.5. Friction opposes velocity at every instant, pulling the (x, v) trajectory smoothly inward toward the equilibrium origin (0, 0).',
    params: { m: 1.2, k: 4.5, c: 0.65, x0: 1.6 },
  },
  {
    id: 'overdamped-return',
    title: '4. Overdamping gives a nonoscillatory return',
    description: 'Set m = k = 1 and c = 3. Follow the phase point as it approaches (0, 0) without winding around it.',
    params: { m: 1, k: 1, c: 3, x0: 1.6 },
  },
];

export function HarmonicOscillatorAppsViz() {
  const [m, setM] = useState<number>(1.0);
  const [k, setK] = useState<number>(4.0);
  const [c, setC] = useState<number>(0.35);
  const [x0, setX0] = useState<number>(1.5);
  const [t, setT] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [draggingMass, setDraggingMass] = useState<boolean>(false);
  const [scrubbingTime, setScrubbingTime] = useState<boolean>(false);
  const [activePromptId, setActivePromptId] = useState<string>('');

  const rigRef = useRef<SVGSVGElement | null>(null);
  const timeRef = useRef<SVGSVGElement | null>(null);

  const params: OscillatorParams = useMemo(() => ({ m, k, c, x0 }), [m, k, c, x0]);
  const summary = useMemo(() => summarizeOscillator(params), [params]);
  const state = useMemo(() => evaluateOscillatorState(t, params), [t, params]);

  useEffect(() => {
    if (!isPlaying) return;
    let rafId = 0;
    let lastTime = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      setT((prev) => (prev + dt) % T_TIME_MAX);
      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [isPlaying]);

  const timeBounds = useMemo(() => computeTimeBounds(params), [params]);
  const phaseBounds = useMemo(() => computePhaseBounds(params), [params]);

  const timeTransform = useMemo(
    () => createPlotTransform(timeBounds, TIME_W, TIME_H),
    [timeBounds],
  );
  const phaseTransform = useMemo(
    () => createPlotTransform(phaseBounds, PHASE_W, PHASE_H),
    [phaseBounds],
  );

  const timeSamples = useMemo(
    () => sampleOscillatorTrajectory(params, T_TIME_MAX, 260),
    [params],
  );
  const phaseSamples = useMemo(
    () => sampleOscillatorTrajectory(params, T_PHASE_MAX, 360),
    [params],
  );

  const xTimePath = useMemo(
    () => buildPolylinePath(timeSamples.map((s) => ({ x: s.t, y: s.x })), timeTransform),
    [timeSamples, timeTransform],
  );
  const vTimePath = useMemo(
    () => buildPolylinePath(timeSamples.map((s) => ({ x: s.t, y: s.v })), timeTransform),
    [timeSamples, timeTransform],
  );
  const phasePath = useMemo(
    () => buildPolylinePath(phaseSamples.map((s) => ({ x: s.x, y: s.v })), phaseTransform),
    [phaseSamples, phaseTransform],
  );

  const phaseArrows = useMemo(() => {
    const indices = [35, 95, 165];
    return indices
      .map((idx) => {
        if (idx + 1 >= phaseSamples.length) return null;
        const p1 = phaseSamples[idx];
        const p2 = phaseSamples[idx + 1];
        const s1 = { x: phaseTransform.toScreenX(p1.x), y: phaseTransform.toScreenY(p1.v) };
        const s2 = { x: phaseTransform.toScreenX(p2.x), y: phaseTransform.toScreenY(p2.v) };
        const len = Math.hypot(s2.x - s1.x, s2.y - s1.y);
        if (len < 0.5) return null;
        return arrowHead2D(s1, s2, 7.5);
      })
      .filter((d): d is string => Boolean(d));
  }, [phaseSamples, phaseTransform]);

  // Mechanical Rig geometry
  const blockW = 76 + m * 12;
  const blockH = 42 + m * 6;
  const massCenterY = RIG_EQ_Y + state.x * RIG_PX_PER_UNIT;
  const massTopY = massCenterY - blockH / 2;
  const massLeftX = RIG_W / 2 - blockW / 2;
  const springTopY = 24;
  const springX = RIG_W / 2 - 28;
  const damperX = RIG_W / 2 + 28;

  const springPath = buildSpringCoilPath(springX, springTopY, massTopY, 10, 14);

  const updateX0FromRigPointer = (clientY: number) => {
    const rig = rigRef.current;
    if (!rig) return;
    const rect = rig.getBoundingClientRect();
    const localY = ((clientY - rect.top) / rect.height) * RIG_H;
    const nextX0 = clamp((localY - RIG_EQ_Y) / RIG_PX_PER_UNIT, X0_MIN, X0_MAX);
    setIsPlaying(false);
    setT(0);
    setX0(Number(nextX0.toFixed(2)));
    setActivePromptId('');
  };

  const handleRigPointerDown = (event: React.PointerEvent<SVGSVGElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    setDraggingMass(true);
    updateX0FromRigPointer(event.clientY);
  };

  const handleRigPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!draggingMass) return;
    updateX0FromRigPointer(event.clientY);
  };

  const handleRigPointerUp = (event: React.PointerEvent<SVGSVGElement>) => {
    if (draggingMass && event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    setDraggingMass(false);
  };

  const updateTFromTimePointer = (clientX: number) => {
    const pane = timeRef.current;
    if (!pane) return;
    const rect = pane.getBoundingClientRect();
    const sx = clamp(((clientX - rect.left) / rect.width) * TIME_W, 0, TIME_W);
    const nextT = clamp(timeTransform.toWorldX(sx), 0, T_TIME_MAX);
    setIsPlaying(false);
    setT(nextT);
  };

  const handleTimePointerDown = (event: React.PointerEvent<SVGSVGElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    setScrubbingTime(true);
    updateTFromTimePointer(event.clientX);
  };

  const handleTimePointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!scrubbingTime) return;
    updateTFromTimePointer(event.clientX);
  };

  const handleTimePointerUp = (event: React.PointerEvent<SVGSVGElement>) => {
    if (scrubbingTime && event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    setScrubbingTime(false);
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setM(prompt.params.m);
    setK(prompt.params.k);
    setC(prompt.params.c);
    setX0(prompt.params.x0);
    setT(0);
    setIsPlaying(true);
    setActivePromptId(prompt.id);
  };

  const cursorTimeX = timeTransform.toScreenX(t);
  const cursorXDotY = timeTransform.toScreenY(state.x);
  const cursorVDotY = timeTransform.toScreenY(state.v);

  const phaseDotX = phaseTransform.toScreenX(state.x);
  const phaseDotY = phaseTransform.toScreenY(state.v);

  const insightCopy = useMemo(() => {
    if (summary.regime === 'undamped') {
      return `Undamped (c = 0): total energy E = ${formatNum(state.totalEnergy, 2)} J stays constant, locking (x, v) onto a closed ellipse with frequency ω₀ = ${formatNum(summary.omega0, 2)} rad/s.`;
    }
    if (summary.regime === 'underdamped') {
      return `Underdamped (c = ${formatNum(c, 2)} < c_crit = ${formatNum(summary.criticalC, 2)}): the dashpot steadily bleeds mechanical energy, spiraling (x, v) inward toward (0, 0).`;
    }
    if (summary.regime === 'critical') {
      return `Critically damped (c = ${formatNum(summary.criticalC, 2)}): the phase point approaches equilibrium without oscillating.`;
    }
    return `Overdamped (c = ${formatNum(c, 2)} > c_crit = ${formatNum(summary.criticalC, 2)}): the phase point approaches equilibrium without oscillating.`;
  }, [summary, state.totalEnergy, c]);

  const timeTicks = [0, 2, 4, 6, 8, 10, 12];

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Oscillator playback and presets">
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={() => setIsPlaying((p) => !p)}
            >
              {isPlaying ? 'Pause' : 'Play'}
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                setT(0);
                setIsPlaying(false);
              }}
            >
              Reset t = 0
            </button>
          </div>

          <div className="preset-pills">
            <button
              type="button"
              className={`btn btn-sm preset-chip ${c === 0 ? 'is-selected is-active' : ''}`}
              onClick={() => {
                setM(1.0);
                setK(4.0);
                setC(0);
                setX0(1.5);
                setT(0);
                setIsPlaying(true);
                setActivePromptId('');
              }}
            >
              Undamped Orbit
            </button>
            <button
              type="button"
              className={`btn btn-sm preset-chip ${Math.abs(c - 0.5) < 0.05 ? 'is-selected is-active' : ''}`}
              onClick={() => {
                setM(1.2);
                setK(4.5);
                setC(0.5);
                setX0(1.6);
                setT(0);
                setIsPlaying(true);
                setActivePromptId('');
              }}
            >
              Inward Spiral
            </button>
          </div>
        </div>

        <div className="svg-stage-wrap">
          <svg
            className="viz-svg"
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
            aria-label="Spring-mass-damper mechanical rig synchronized with displacement/velocity time graph and phase portrait"
          >
            <rect
              x={0}
              y={0}
              width={SVG_WIDTH}
              height={SVG_HEIGHT}
              fill="var(--math-canvas-bg)"
            />

            {/* Pane headers */}
            <text
              x={RIG_X}
              y={34}
              fill="var(--text-primary)"
              fontSize={13.5}
              fontWeight={700}
              fontFamily="var(--font-sans)"
            >
              Mechanical Rig
            </text>
            <text
              x={RIG_X}
              y={48}
              fill="var(--text-muted)"
              fontSize={10.5}
              fontFamily="var(--font-mono)"
            >
              Drag mass block to set x₀
            </text>

            <text
              x={TIME_X}
              y={34}
              fill="var(--text-primary)"
              fontSize={13.5}
              fontWeight={700}
              fontFamily="var(--font-sans)"
            >
              Displacement x(t) &amp; Velocity v(t)
            </text>
            <text
              x={TIME_X}
              y={48}
              fill="var(--text-muted)"
              fontSize={10.5}
              fontFamily="var(--font-mono)"
            >
              Drag horizontally to scrub time t = {formatNum(t, 2)} s
            </text>

            {/* Left Mechanical Rig Pane */}
            <svg
              ref={rigRef}
              x={RIG_X}
              y={RIG_Y}
              width={RIG_W}
              height={RIG_H}
              viewBox={`0 0 ${RIG_W} ${RIG_H}`}
              style={{ cursor: draggingMass ? 'grabbing' : 'ns-resize' }}
              onPointerDown={handleRigPointerDown}
              onPointerMove={handleRigPointerMove}
              onPointerUp={handleRigPointerUp}
              onPointerCancel={handleRigPointerUp}
            >
              <rect
                x={0}
                y={0}
                width={RIG_W}
                height={RIG_H}
                rx={8}
                fill="var(--math-canvas-bg)"
                stroke="var(--math-grid-major)"
                strokeWidth={1.2}
              />

              {/* Ceiling anchor */}
              <rect
                x={24}
                y={12}
                width={RIG_W - 48}
                height={12}
                rx={3}
                fill="var(--math-axis)"
              />

              {/* Equilibrium reference line */}
              <line
                x1={16}
                y1={RIG_EQ_Y}
                x2={RIG_W - 16}
                y2={RIG_EQ_Y}
                stroke="var(--math-grid-major)"
                strokeWidth={1.2}
                strokeDasharray="4 4"
              />
              <text
                x={14}
                y={RIG_EQ_Y - 5}
                fill="var(--math-axis-label)"
                fontSize={10}
                fontFamily="var(--font-mono)"
              >
                x=0
              </text>

              {/* Vertical scale ruler on left */}
              <line
                x1={26}
                y1={RIG_EQ_Y - 72}
                x2={26}
                y2={RIG_EQ_Y + 72}
                stroke="var(--math-axis)"
                strokeWidth={1}
                strokeOpacity={0.5}
              />
              <text
                x={14}
                y={RIG_EQ_Y - 68}
                fill="var(--text-muted)"
                fontSize={10}
                fontFamily="var(--font-mono)"
              >
                -
              </text>
              <text
                x={14}
                y={RIG_EQ_Y + 75}
                fill="var(--text-muted)"
                fontSize={10}
                fontFamily="var(--font-mono)"
              >
                +
              </text>

              {/* Coiled SVG Spring */}
              <path
                d={springPath}
                fill="none"
                stroke="var(--math-curve)"
                strokeWidth={2.4}
                strokeLinejoin="round"
                strokeLinecap="round"
              />

              {/* Dashpot Damper */}
              <g opacity={c > 0.01 ? 1 : 0.32}>
                {/* Piston stem from ceiling */}
                <line
                  x1={damperX}
                  y1={24}
                  x2={damperX}
                  y2={116}
                  stroke="var(--math-secant)"
                  strokeWidth={2.5}
                />
                {/* Damper cylinder body attached to ceiling */}
                <rect
                  x={damperX - 13}
                  y={76}
                  width={26}
                  height={66}
                  rx={3}
                  fill="var(--math-secant)"
                  fillOpacity={0.08 + 0.3 * (c / DAMPER_C_MAX)}
                  stroke="var(--math-secant)"
                  strokeWidth={1.8}
                />
                {/* Moving piston rod attached to mass */}
                <line
                  x1={damperX}
                  y1={Math.min(132, massTopY - 6)}
                  x2={damperX}
                  y2={massTopY}
                  stroke="var(--math-secant)"
                  strokeWidth={2.6}
                />
                {/* Piston head inside cylinder */}
                <line
                  x1={damperX - 9}
                  y1={clamp(massTopY - 40, 84, 134)}
                  x2={damperX + 9}
                  y2={clamp(massTopY - 40, 84, 134)}
                  stroke="var(--math-secant)"
                  strokeWidth={3.2}
                />
                <line
                  x1={damperX}
                  y1={clamp(massTopY - 40, 84, 134)}
                  x2={damperX}
                  y2={massTopY}
                  stroke="var(--math-secant)"
                  strokeWidth={2.2}
                />
              </g>

              {/* Draggable Mass Block */}
              <g style={{ filter: 'var(--math-glow)' }}>
                <rect
                  x={massLeftX}
                  y={massTopY}
                  width={blockW}
                  height={blockH}
                  rx={8}
                  fill="var(--math-handle-p)"
                  fillOpacity={0.88}
                  stroke="var(--math-handle-ring)"
                  strokeWidth={2}
                />
                <text
                  x={RIG_W / 2}
                  y={massCenterY + 4}
                  textAnchor="middle"
                  fill="var(--math-handle-label)"
                  fontSize={12.5}
                  fontWeight={700}
                  fontFamily="var(--font-mono)"
                >
                  m = {formatNum(m, 1)}
                </text>
              </g>

              {/* Live x(t) pill */}
              <rect
                x={14}
                y={334}
                width={RIG_W - 28}
                height={28}
                rx={6}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={RIG_W / 2}
                y={352}
                textAnchor="middle"
                fill="var(--text-primary)"
                fontSize={11}
                fontWeight={600}
                fontFamily="var(--font-mono)"
              >
                x = {formatNum(state.x, 2)} | v = {formatNum(state.v, 2)}
              </text>

              {/* RLC Circuit Analogy Pill */}
              <rect
                x={14}
                y={372}
                width={RIG_W - 28}
                height={64}
                rx={8}
                fill="var(--math-callout-bg)"
                stroke="var(--math-area)"
                strokeWidth={1.3}
              />
              <text
                x={RIG_W / 2}
                y={390}
                textAnchor="middle"
                fill="var(--math-area)"
                fontSize={11}
                fontWeight={700}
                fontFamily="var(--font-sans)"
              >
                RLC Circuit Analogy
              </text>
              <text
                x={RIG_W / 2}
                y={408}
                textAnchor="middle"
                fill="var(--text-secondary)"
                fontSize={10.5}
                fontFamily="var(--font-mono)"
              >
                m ↔ L   c ↔ R   k ↔ 1/C
              </text>
              <text
                x={RIG_W / 2}
                y={425}
                textAnchor="middle"
                fill="var(--text-muted)"
                fontSize={10}
                fontFamily="var(--font-mono)"
              >
                L q&apos;&apos; + R q&apos; + (1/C) q = 0
              </text>
            </svg>

            {/* Right Top Pane: Time Series x(t) & v(t) */}
            <svg
              ref={timeRef}
              x={TIME_X}
              y={TIME_Y}
              width={TIME_W}
              height={TIME_H}
              viewBox={`0 0 ${TIME_W} ${TIME_H}`}
              style={{ cursor: scrubbingTime ? 'grabbing' : 'ew-resize' }}
              onPointerDown={handleTimePointerDown}
              onPointerMove={handleTimePointerMove}
              onPointerUp={handleTimePointerUp}
              onPointerCancel={handleTimePointerUp}
            >
              <rect
                x={0}
                y={0}
                width={TIME_W}
                height={TIME_H}
                rx={8}
                fill="var(--math-canvas-bg)"
                stroke="var(--math-grid-major)"
                strokeWidth={1.2}
              />

              {/* Minimal grid & axes */}
              {timeTicks.map((tick) => {
                const sx = timeTransform.toScreenX(tick);
                return (
                  <g key={`tt-${tick}`}>
                    <line
                      x1={sx}
                      y1={0}
                      x2={sx}
                      y2={TIME_H}
                      stroke="var(--math-grid-minor)"
                      strokeWidth={1}
                    />
                    {tick > 0 && tick < 12 && (
                      <text
                        x={sx}
                        y={timeTransform.toScreenY(0) + 14}
                        textAnchor="middle"
                        fill="var(--math-axis-label)"
                        fontSize={10}
                        fontFamily="var(--font-mono)"
                      >
                        {tick}
                      </text>
                    )}
                  </g>
                );
              })}

              <line
                x1={0}
                y1={timeTransform.toScreenY(0)}
                x2={TIME_W}
                y2={timeTransform.toScreenY(0)}
                stroke="var(--math-axis)"
                strokeWidth={1.4}
              />
              <rect
                x={TIME_W - 44}
                y={timeTransform.toScreenY(0) + 3}
                width={38}
                height={15}
                rx={3}
                fill="var(--math-callout-bg)"
              />
              <text
                x={TIME_W - 8}
                y={timeTransform.toScreenY(0) + 14}
                textAnchor="end"
                fill="var(--math-axis-label)"
                fontSize={11}
                fontWeight={600}
                fontFamily="var(--font-mono)"
              >
                t (s)
              </text>

              {/* Velocity v(t) */}
              <path
                d={vTimePath}
                fill="none"
                stroke="var(--math-secant)"
                strokeWidth={1.9}
                strokeDasharray="5 4"
                strokeOpacity={0.88}
              />

              {/* Displacement x(t) */}
              <path
                d={xTimePath}
                fill="none"
                stroke="var(--math-curve)"
                strokeWidth="var(--math-curve-width)"
                strokeLinecap="round"
                style={{ filter: 'var(--math-glow)' }}
              />

              {/* Moving time cursor */}
              <line
                x1={cursorTimeX}
                y1={6}
                x2={cursorTimeX}
                y2={TIME_H - 6}
                stroke="var(--math-tangent)"
                strokeWidth={1.6}
                strokeDasharray="3 3"
              />
              <circle
                cx={cursorTimeX}
                cy={cursorVDotY}
                r={4.5}
                fill="var(--math-secant)"
                stroke="var(--math-handle-ring)"
                strokeWidth={1.5}
              />
              <circle
                cx={cursorTimeX}
                cy={cursorXDotY}
                r={5.5}
                fill="var(--math-curve)"
                stroke="var(--math-handle-ring)"
                strokeWidth={1.8}
              />
            </svg>

            {/* Right Bottom Header */}
            <text
              x={PHASE_X}
              y={289}
              fill="var(--text-primary)"
              fontSize={13.5}
              fontWeight={700}
              fontFamily="var(--font-sans)"
            >
              Phase Portrait (x, v)
            </text>
            <text
              x={PHASE_X + PHASE_W}
              y={289}
              textAnchor="end"
              fill="var(--text-muted)"
              fontSize={10.5}
              fontFamily="var(--font-mono)"
            >
              {PHASE_CAPTIONS[summary.regime]}
            </text>

            {/* Right Bottom Pane: Phase Portrait (x, v) */}
            <svg
              x={PHASE_X}
              y={PHASE_Y}
              width={PHASE_W}
              height={PHASE_H}
              viewBox={`0 0 ${PHASE_W} ${PHASE_H}`}
            >
              <rect
                x={0}
                y={0}
                width={PHASE_W}
                height={PHASE_H}
                rx={8}
                fill="var(--math-canvas-bg)"
                stroke="var(--math-grid-major)"
                strokeWidth={1.2}
              />

              {/* Minimal crosshairs at (0, 0) */}
              <line
                x1={0}
                y1={phaseTransform.toScreenY(0)}
                x2={PHASE_W}
                y2={phaseTransform.toScreenY(0)}
                stroke="var(--math-axis)"
                strokeWidth={1.4}
              />
              <line
                x1={phaseTransform.toScreenX(0)}
                y1={0}
                x2={phaseTransform.toScreenX(0)}
                y2={PHASE_H}
                stroke="var(--math-axis)"
                strokeWidth={1.4}
              />

              <text
                x={PHASE_W - 10}
                y={phaseTransform.toScreenY(0) - 6}
                textAnchor="end"
                fill="var(--math-axis-label)"
                fontSize={11}
                fontWeight={600}
                fontFamily="var(--font-mono)"
              >
                x
              </text>
              <text
                x={phaseTransform.toScreenX(0) + 8}
                y={16}
                fill="var(--math-axis-label)"
                fontSize={11}
                fontWeight={600}
                fontFamily="var(--font-mono)"
              >
                v = x&apos;
              </text>

              {/* Phase trajectory */}
              <path
                d={phasePath}
                fill="none"
                stroke="var(--math-area)"
                strokeWidth={2.2}
                strokeLinecap="round"
              />

              {/* Flow arrowheads */}
              {phaseArrows.map((pts, idx) => (
                <polygon key={`pa-${idx}`} points={pts} fill="var(--math-area)" />
              ))}

              {/* Initial state dot */}
              <circle
                cx={phaseTransform.toScreenX(x0)}
                cy={phaseTransform.toScreenY(0)}
                r={4}
                fill="var(--math-handle-q)"
                stroke="var(--math-handle-ring)"
                strokeWidth={1.5}
              />

              {/* Live phase state (x(t), v(t)) */}
              <g style={{ filter: 'var(--math-glow)' }}>
                <circle
                  cx={phaseDotX}
                  cy={phaseDotY}
                  r={11}
                  fill="var(--math-tangent)"
                  fillOpacity={0.22}
                />
                <circle
                  cx={phaseDotX}
                  cy={phaseDotY}
                  r={6}
                  fill="var(--math-tangent)"
                  stroke="var(--math-handle-ring)"
                  strokeWidth={2}
                />
              </g>
            </svg>

            <text
              x={RIG_X}
              y={530}
              fill="var(--text-muted)"
              fontSize={11}
              fontFamily="var(--font-sans)"
            >
              Energy: PE = {formatNum(state.potentialEnergy, 2)} J | KE = {formatNum(state.kineticEnergy, 2)} J | Total E = {formatNum(state.totalEnergy, 2)} J
            </text>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            Displacement <MathTex tex="x(t)" />
          </span>
          <span className="legend-item">
            <span
              className="legend-swatch"
              style={{
                background: 'transparent',
                borderTop: '2px dashed var(--math-secant)',
                height: 0,
              }}
            />
            Velocity <MathTex tex="v(t)" />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-area)' }} />
            Phase trajectory <MathTex tex="(x, v)" />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-tangent)' }} />
            Live state <MathTex tex="(x(t), v(t))" />
          </span>
        </div>

        <div className="viz-controls-row" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
          <div className="control-field">
            <div className="control-label-row">
              <span>
                Mass <MathTex tex="m" />
              </span>
              <span className="mono-val">{formatNum(m, 2)} kg</span>
            </div>
            <input
              type="range"
              className="range-slider"
              aria-label="Mass m"
              min={MASS_MIN}
              max={MASS_MAX}
              step={0.1}
              value={m}
              onChange={(e) => {
                setM(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </div>

          <div className="control-field">
            <div className="control-label-row">
              <span>
                Spring Stiffness <MathTex tex="k" />
              </span>
              <span className="mono-val">{formatNum(k, 2)} N/m</span>
            </div>
            <input
              type="range"
              className="range-slider"
              aria-label="Spring stiffness k"
              min={SPRING_K_MIN}
              max={SPRING_K_MAX}
              step={0.1}
              value={k}
              onChange={(e) => {
                setK(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </div>

          <div className="control-field">
            <div className="control-label-row">
              <span>
                Dashpot Damping <MathTex tex="c" />
              </span>
              <span className="mono-val">{formatNum(c, 2)} N·s/m</span>
            </div>
            <input
              type="range"
              className="range-slider"
              aria-label="Dashpot damping c"
              min={DAMPER_C_MIN}
              max={DAMPER_C_MAX}
              step={0.05}
              value={c}
              onChange={(e) => {
                setC(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </div>

          <div className="control-field">
            <div className="control-label-row">
              <span>
                Initial Displacement <MathTex tex="x_0" />
              </span>
              <span className="mono-val">{formatNum(x0, 2)} m</span>
            </div>
            <input
              type="range"
              className="range-slider"
              aria-label="Initial displacement x0"
              min={X0_MIN}
              max={X0_MAX}
              step={0.05}
              value={x0}
              onChange={(e) => {
                setX0(Number(e.target.value));
                setT(0);
                setActivePromptId('');
              }}
            />
          </div>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore -&gt; Notice -&gt; Connect</span>
          <h2 className="panel-heading">Spring-Mass-Damper &amp; Phase</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Equation</span>
            <MathTex
              tex={String.raw`${formatNum(m, 1)}x'' + ${formatNum(c, 2)}x' + ${formatNum(k, 1)}x = 0`}
            />
          </div>
          <div className="readout-row">
            <span>Frequency</span>
            <MathTex tex={String.raw`\omega_0 = \sqrt{k/m} = ${formatNum(summary.omega0, 2)}`} />
          </div>
          <div className="readout-row">
            <span>Damping Ratio</span>
            <MathTex tex={String.raw`\zeta = ${formatNum(summary.zeta, 2)}`} />
          </div>
          <div className="readout-row">
            <span>Total Energy</span>
            <span className="mono-val">{formatNum(state.totalEnergy, 2)} J</span>
          </div>
        </div>

        <div className="insight-callout">{insightCopy}</div>

        <div className="prompt-list">
          {DISCOVERY_PROMPTS.map((prompt) => {
            const active = activePromptId === prompt.id;
            return (
              <button
                key={prompt.id}
                type="button"
                className={`prompt-card ${active ? 'is-active' : ''}`}
                onClick={() => applyPrompt(prompt)}
              >
                <span className="prompt-title">{prompt.title}</span>
                <span className="prompt-desc">{prompt.description}</span>
              </button>
            );
          })}
        </div>
      </aside>
    </div>
  );
}

export default HarmonicOscillatorAppsViz;
