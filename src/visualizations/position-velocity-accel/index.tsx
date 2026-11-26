import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import { buildPolylinePath, clamp, createPlotTransform, formatNum } from '../shared/plot';
import {
  MOTION_PRESETS,
  T_MAX,
  T_MIN,
  computeSpeedingUpIntervals,
  evaluateMotion,
  findTurningTimes,
  getMotionPreset,
  sampleMotionCurves,
  type MotionPresetId,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 560;

const TRACK_BOX_X = 16;
const TRACK_BOX_Y = 14;
const TRACK_BOX_W = 768;
const TRACK_BOX_H = 108;
const TRACK_LEFT = 56;
const TRACK_RIGHT = 744;
const TRACK_LINE_Y = 82;

const GRAPH_X = 16;
const GRAPH_W = 768;
const BAND_H = 128;
const S_BAND_Y = 136;
const V_BAND_Y = 278;
const A_BAND_Y = 420;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  preset: MotionPresetId;
  t: number;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'turning-point',
    title: '1. Turning point where v = 0, a ≠ 0',
    description:
      'At t ≈ 1.26 s on Double Turnaround, the particle stops instantaneously (v = 0) to reverse direction while negative acceleration (a < 0) pulls it left.',
    preset: 'turnaround',
    t: 1.261,
  },
  {
    id: 'negative-speedup',
    title: '2. Negative velocity yet speeding up!',
    description:
      'At t = 4.20 s on Ball Throw, both velocity and acceleration point left (v < 0, a < 0). Matching signs amplify speed |v|!',
    preset: 'throw-up',
    t: 4.2,
  },
  {
    id: 'ball-apex',
    title: '3. Ball at apex',
    description:
      'At t = 2.50 s, s(t) reaches its highest point, velocity crosses zero, and gravity a = −1 keeps pulling downward.',
    preset: 'throw-up',
    t: 2.5,
  },
];

export function PositionVelocityAccelViz() {
  const uid = useId().replace(/:/g, '');
  const sClipId = `pva-s-${uid}`;
  const vClipId = `pva-v-${uid}`;
  const aClipId = `pva-a-${uid}`;

  const [preset, setPreset] = useState<MotionPresetId>('throw-up');
  const [t, setT] = useState<number>(1.35);
  const [showSpeedZones, setShowSpeedZones] = useState<boolean>(true);
  const [activePromptId, setActivePromptId] = useState<string>('');
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isDragging, setIsDragging] = useState<boolean>(false);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const animRef = useRef<number | null>(null);
  const tRef = useRef<number>(t);
  tRef.current = t;

  const presetMeta = getMotionPreset(preset);
  const evalNow = evaluateMotion(preset, t);
  const turningTimes = useMemo(() => findTurningTimes(preset), [preset]);
  const speedingIntervals = useMemo(() => computeSpeedingUpIntervals(preset), [preset]);

  const sTransform = useMemo(
    () => createPlotTransform(presetMeta.sBounds, GRAPH_W, BAND_H),
    [presetMeta.sBounds],
  );
  const vTransform = useMemo(
    () => createPlotTransform(presetMeta.vBounds, GRAPH_W, BAND_H),
    [presetMeta.vBounds],
  );
  const aTransform = useMemo(
    () => createPlotTransform(presetMeta.aBounds, GRAPH_W, BAND_H),
    [presetMeta.aBounds],
  );

  const curves = useMemo(() => sampleMotionCurves(preset, T_MIN, T_MAX, 240), [preset]);
  const sPath = useMemo(() => buildPolylinePath(curves.sPoints, sTransform), [curves.sPoints, sTransform]);
  const vPath = useMemo(() => buildPolylinePath(curves.vPoints, vTransform), [curves.vPoints, vTransform]);
  const aPath = useMemo(() => buildPolylinePath(curves.aPoints, aTransform), [curves.aPoints, aTransform]);

  useEffect(() => {
    return () => {
      if (animRef.current !== null) {
        cancelAnimationFrame(animRef.current);
      }
    };
  }, []);

  const stopPlay = () => {
    if (animRef.current !== null) {
      cancelAnimationFrame(animRef.current);
      animRef.current = null;
    }
    setIsPlaying(false);
  };

  const togglePlay = () => {
    if (isPlaying) {
      stopPlay();
      return;
    }
    stopPlay();
    const startT = tRef.current >= T_MAX - 0.04 ? T_MIN : tRef.current;
    setT(startT);
    setIsPlaying(true);

    let lastNow = performance.now();
    let currentT = startT;

    const tick = (now: number) => {
      const dtSec = Math.min(0.05, (now - lastNow) / 1000);
      lastNow = now;
      currentT += dtSec * 1.1;
      if (currentT >= T_MAX) {
        setT(T_MAX);
        animRef.current = null;
        setIsPlaying(false);
        return;
      }
      setT(currentT);
      animRef.current = requestAnimationFrame(tick);
    };

    animRef.current = requestAnimationFrame(tick);
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    stopPlay();
    setPreset(prompt.preset);
    setT(prompt.t);
    setActivePromptId(prompt.id);
  };

  const clientToTime = (clientX: number): number => {
    const svg = svgRef.current;
    if (!svg) return t;
    const rect = svg.getBoundingClientRect();
    const svgX = ((clientX - rect.left) / rect.width) * SVG_WIDTH;
    const localX = clamp(svgX - GRAPH_X, 0, GRAPH_W);
    return clamp(sTransform.toWorldX(localX), T_MIN, T_MAX);
  };

  const handleGraphPointerDown = (event: React.PointerEvent<SVGSVGElement>) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const svgY = ((event.clientY - rect.top) / rect.height) * SVG_HEIGHT;
    // Allow scrubbing directly from the graphs area (or anywhere on the SVG except toolbar)
    if (svgY >= TRACK_BOX_Y) {
      stopPlay();
      event.currentTarget.setPointerCapture(event.pointerId);
      setIsDragging(true);
      setT(clientToTime(event.clientX));
    }
  };

  const handleSvgPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!isDragging) return;
    setT(clientToTime(event.clientX));
  };

  const handleSvgPointerUp = () => {
    setIsDragging(false);
  };

  // Track mapping s -> [TRACK_LEFT, TRACK_RIGHT]
  const trackToX = (sVal: number) => {
    const frac = (sVal - presetMeta.sMin) / Math.max(1e-6, presetMeta.sMax - presetMeta.sMin);
    return TRACK_LEFT + clamp(frac, 0, 1) * (TRACK_RIGHT - TRACK_LEFT);
  };

  const trackTicks = useMemo(() => {
    const span = presetMeta.sMax - presetMeta.sMin;
    const step = span > 6 ? 1 : 1;
    const list: number[] = [];
    for (let v = Math.ceil(presetMeta.sMin / step) * step; v <= presetMeta.sMax + 1e-6; v += step) {
      list.push(Number(v.toFixed(1)));
    }
    return list;
  }, [presetMeta.sMin, presetMeta.sMax]);

  // Recent trail positions for motion sense
  const trailPositions = useMemo(() => {
    const pts: Array<{ sx: number; opacity: number }> = [];
    const count = 7;
    const windowSec = 0.9;
    for (let i = 1; i <= count; i += 1) {
      const sampleT = Math.max(T_MIN, t - (windowSec * i) / count);
      const sVal = evaluateMotion(preset, sampleT).s;
      pts.push({
        sx: trackToX(sVal),
        opacity: 0.42 * (1 - i / (count + 1)),
      });
    }
    return pts;
  }, [preset, t, presetMeta.sMin, presetMeta.sMax]);

  const particleSx = trackToX(evalNow.s);
  const cursorX = GRAPH_X + sTransform.toScreenX(t);

  // Vector arrow helper geometry on 1D track
  const maxVScale = Math.max(Math.abs(presetMeta.vBounds.yMin), Math.abs(presetMeta.vBounds.yMax));
  const maxAScale = Math.max(Math.abs(presetMeta.aBounds.yMin), Math.abs(presetMeta.aBounds.yMax));

  const buildArrow = (val: number, maxVal: number, yPos: number) => {
    if (Math.abs(val) < 0.04) return null;
    const dir = val >= 0 ? 1 : -1;
    const rawLen = clamp((Math.abs(val) / Math.max(1e-6, maxVal)) * 108, 18, 108);
    const tipX = clamp(particleSx + dir * rawLen, TRACK_LEFT - 14, TRACK_RIGHT + 14);
    const actualLen = Math.abs(tipX - particleSx);
    if (actualLen < 8) return null;
    const shaftEnd = tipX - dir * 7;
    return {
      x1: particleSx,
      x2: tipX,
      shaftEnd,
      y: yPos,
      dir,
      headPoints: `${tipX},${yPos} ${tipX - dir * 9},${yPos - 4.5} ${tipX - dir * 9},${yPos + 4.5}`,
    };
  };

  const vArrow = buildArrow(evalNow.v, maxVScale, TRACK_LINE_Y - 18);
  const aArrow = buildArrow(evalNow.a, maxAScale, TRACK_LINE_Y + 20);

  const statusBadge = useMemo(() => {
    switch (evalNow.state) {
      case 'speeding-up':
        return {
          text: 'Speeding up (v and a same sign)',
          color: 'var(--math-area)',
          bg: 'var(--status-interactive-bg)',
        };
      case 'slowing-down':
        return {
          text: 'Slowing down (v and a opposite signs)',
          color: 'var(--math-tangent)',
          bg: 'var(--math-delta-fill)',
        };
      case 'at-rest':
        return {
          text: 'Momentarily at rest (v = 0)',
          color: 'var(--math-secant)',
          bg: 'var(--status-stub-bg)',
        };
      case 'constant-speed':
        return {
          text: 'Instantaneous cruise (a ≈ 0)',
          color: 'var(--math-curve)',
          bg: 'var(--bg-accent-soft)',
        };
    }
  }, [evalNow.state]);

  const insightMessage = useMemo(() => {
    if (evalNow.state === 'at-rest') {
      return `At t = ${formatNum(t, 2)} s, velocity is momentarily 0, yet acceleration is a = ${formatNum(evalNow.a, 2)}. Non-zero acceleration means it immediately reverses!`;
    }
    if (evalNow.state === 'speeding-up') {
      const dirWord = evalNow.v > 0 ? 'right (+)' : 'left (−)';
      return `Speeding up! Both v and a point ${dirWord}, so speed |v| = ${formatNum(evalNow.speed, 2)} is growing.`;
    }
    if (evalNow.state === 'slowing-down') {
      return `Slowing down: velocity (${formatNum(evalNow.v, 2)}) and acceleration (${formatNum(evalNow.a, 2)}) pull in opposite directions, shrinking speed |v|.`;
    }
    return `At t = ${formatNum(t, 2)} s, acceleration passes through zero while the particle moves at speed ${formatNum(evalNow.speed, 2)}.`;
  }, [evalNow, t]);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Choose motion scenario">
            {MOTION_PRESETS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`btn btn-sm ${preset === item.id ? 'is-selected' : ''}`}
                onClick={() => {
                  stopPlay();
                  setPreset(item.id);
                  setT(1.35);
                  setActivePromptId('');
                }}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-sm btn-primary" onClick={togglePlay}>
              {isPlaying ? 'Pause' : 'Play Motion'}
            </button>
            <button
              type="button"
              className={`btn btn-sm ${showSpeedZones ? 'is-selected' : ''}`}
              onClick={() => setShowSpeedZones((prev) => !prev)}
            >
              {showSpeedZones ? 'Speed-Up Zones: On' : 'Speed-Up Zones: Off'}
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                stopPlay();
                setT(0);
              }}
            >
              t = 0
            </button>
          </div>
        </div>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            style={{ aspectRatio: `${SVG_WIDTH} / ${SVG_HEIGHT}`, cursor: isDragging ? 'grabbing' : 'ew-resize' }}
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
            onPointerDown={handleGraphPointerDown}
            onPointerMove={handleSvgPointerMove}
            onPointerUp={handleSvgPointerUp}
            onPointerCancel={handleSvgPointerUp}
            aria-label="1D particle track and synchronized s(t), v(t), a(t) graphs"
          >
            <defs>
              <clipPath id={sClipId}>
                <rect x={0} y={0} width={GRAPH_W} height={BAND_H} rx={6} />
              </clipPath>
              <clipPath id={vClipId}>
                <rect x={0} y={0} width={GRAPH_W} height={BAND_H} rx={6} />
              </clipPath>
              <clipPath id={aClipId}>
                <rect x={0} y={0} width={GRAPH_W} height={BAND_H} rx={6} />
              </clipPath>
            </defs>

            {/* Top 1D Particle Track Panel */}
            <g>
              <rect
                x={TRACK_BOX_X}
                y={TRACK_BOX_Y}
                width={TRACK_BOX_W}
                height={TRACK_BOX_H}
                rx={8}
                fill="var(--bg-subtle)"
                stroke="var(--math-grid-major)"
                strokeWidth={1.2}
              />

              <text
                x={TRACK_BOX_X + 14}
                y={TRACK_BOX_Y + 22}
                fontSize="12"
                fontWeight="700"
                fill="var(--text-primary)"
              >
                1D Track — Position s(t) = {formatNum(evalNow.s, 2)}
              </text>

              {/* Live Motion State Badge */}
              <g transform={`translate(${TRACK_BOX_X + TRACK_BOX_W - 296}, ${TRACK_BOX_Y + 8})`}>
                <rect
                  width={284}
                  height={23}
                  rx={11.5}
                  fill="var(--math-callout-bg)"
                  stroke={statusBadge.color}
                  strokeWidth={1.4}
                />
                <circle cx={14} cy={11.5} r={4} fill={statusBadge.color} />
                <text
                  x={24}
                  y={15.5}
                  fontSize="11.5"
                  fontWeight="700"
                  fill={statusBadge.color}
                >
                  {statusBadge.text}
                </text>
              </g>

              {/* Number line */}
              <line
                x1={TRACK_LEFT}
                y1={TRACK_LINE_Y}
                x2={TRACK_RIGHT}
                y2={TRACK_LINE_Y}
                stroke="var(--math-axis)"
                strokeWidth={2}
              />

              {trackTicks.map((tick) => {
                const tx = trackToX(tick);
                const isZero = Math.abs(tick) < 1e-6;
                return (
                  <g key={`track-${tick}`}>
                    <line
                      x1={tx}
                      y1={TRACK_LINE_Y - (isZero ? 7 : 4)}
                      x2={tx}
                      y2={TRACK_LINE_Y + (isZero ? 7 : 4)}
                      stroke={isZero ? 'var(--text-primary)' : 'var(--math-axis)'}
                      strokeWidth={isZero ? 2 : 1.2}
                    />
                    <text
                      x={tx}
                      y={TRACK_LINE_Y + 18}
                      textAnchor="middle"
                      fontSize="10.5"
                      fontWeight={isZero ? '700' : '400'}
                      fontFamily="var(--font-mono)"
                      fill="var(--math-axis-label)"
                    >
                      {formatNum(tick, 0)}
                    </text>
                  </g>
                );
              })}

              {/* Recent trail dots */}
              {trailPositions.map((pt, idx) => (
                <circle
                  key={`trail-${idx}`}
                  cx={pt.sx}
                  cy={TRACK_LINE_Y}
                  r={4.5}
                  fill="var(--math-curve)"
                  opacity={pt.opacity}
                />
              ))}

              {/* Velocity vector arrow v(t) */}
              {vArrow && (
                <g>
                  <line
                    x1={vArrow.x1}
                    y1={vArrow.y}
                    x2={vArrow.shaftEnd}
                    y2={vArrow.y}
                    stroke="var(--math-area)"
                    strokeWidth={3.2}
                    strokeLinecap="round"
                  />
                  <polygon points={vArrow.headPoints} fill="var(--math-area)" />
                  <text
                    x={vArrow.x2 + vArrow.dir * 6}
                    y={vArrow.y + 4}
                    textAnchor={vArrow.dir >= 0 ? 'start' : 'end'}
                    fontSize="11"
                    fontWeight="700"
                    fontFamily="var(--font-mono)"
                    fill="var(--math-area)"
                  >
                    v={formatNum(evalNow.v, 2)}
                  </text>
                </g>
              )}

              {/* Acceleration vector arrow a(t) */}
              {aArrow && (
                <g>
                  <line
                    x1={aArrow.x1}
                    y1={aArrow.y}
                    x2={aArrow.shaftEnd}
                    y2={aArrow.y}
                    stroke="var(--math-tangent)"
                    strokeWidth={2.8}
                    strokeLinecap="round"
                  />
                  <polygon points={aArrow.headPoints} fill="var(--math-tangent)" />
                  <text
                    x={aArrow.x2 + aArrow.dir * 6}
                    y={aArrow.y + 4}
                    textAnchor={aArrow.dir >= 0 ? 'start' : 'end'}
                    fontSize="11"
                    fontWeight="700"
                    fontFamily="var(--font-mono)"
                    fill="var(--math-tangent)"
                  >
                    a={formatNum(evalNow.a, 2)}
                  </text>
                </g>
              )}

              {/* Particle dot */}
              <circle
                cx={particleSx}
                cy={TRACK_LINE_Y}
                r={9}
                fill="var(--math-handle-p)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2.6}
              />
            </g>

            {/* Band 1: Position s(t) */}
            <g transform={`translate(${GRAPH_X}, ${S_BAND_Y})`}>
              <rect
                x={0}
                y={0}
                width={GRAPH_W}
                height={BAND_H}
                rx={6}
                fill="var(--math-canvas-bg)"
                stroke="var(--math-grid-major)"
                strokeWidth={1.2}
              />
              <g clipPath={`url(#${sClipId})`}>
                <PlotGrid transform={sTransform} yLabel="s(t)" />
                <path
                  d={sPath}
                  fill="none"
                  stroke="var(--math-curve)"
                  strokeWidth="var(--math-curve-width)"
                  strokeLinecap="round"
                  style={{ filter: 'var(--math-glow)' }}
                />
                {turningTimes.map((tt) => (
                  <circle
                    key={`s-turn-${tt}`}
                    cx={sTransform.toScreenX(tt)}
                    cy={sTransform.toScreenY(evaluateMotion(preset, tt).s)}
                    r={4}
                    fill="var(--math-canvas-bg)"
                    stroke="var(--math-handle-q)"
                    strokeWidth={2}
                  />
                ))}
              </g>
            </g>

            {/* Band 2: Velocity v(t) */}
            <g transform={`translate(${GRAPH_X}, ${V_BAND_Y})`}>
              <rect
                x={0}
                y={0}
                width={GRAPH_W}
                height={BAND_H}
                rx={6}
                fill="var(--math-canvas-bg)"
                stroke="var(--math-grid-major)"
                strokeWidth={1.2}
              />
              <g clipPath={`url(#${vClipId})`}>
                {showSpeedZones &&
                  speedingIntervals.map((iv, idx) => {
                    const x1 = vTransform.toScreenX(iv.start);
                    const x2 = vTransform.toScreenX(iv.end);
                    return (
                      <rect
                        key={`v-zone-${idx}`}
                        x={x1}
                        y={0}
                        width={Math.max(0, x2 - x1)}
                        height={BAND_H}
                        fill="var(--math-area)"
                        opacity={0.1}
                      />
                    );
                  })}
                <PlotGrid transform={vTransform} yLabel="v(t)" />
                <path
                  d={vPath}
                  fill="none"
                  stroke="var(--math-area)"
                  strokeWidth={2.6}
                  strokeLinecap="round"
                />
                {turningTimes.map((tt) => (
                  <circle
                    key={`v-turn-${tt}`}
                    cx={vTransform.toScreenX(tt)}
                    cy={vTransform.toScreenY(0)}
                    r={4.5}
                    fill="var(--math-handle-q)"
                    stroke="var(--math-handle-ring)"
                    strokeWidth={1.8}
                  />
                ))}
              </g>
            </g>

            {/* Band 3: Acceleration a(t) */}
            <g transform={`translate(${GRAPH_X}, ${A_BAND_Y})`}>
              <rect
                x={0}
                y={0}
                width={GRAPH_W}
                height={BAND_H}
                rx={6}
                fill="var(--math-canvas-bg)"
                stroke="var(--math-grid-major)"
                strokeWidth={1.2}
              />
              <g clipPath={`url(#${aClipId})`}>
                {showSpeedZones &&
                  speedingIntervals.map((iv, idx) => {
                    const x1 = aTransform.toScreenX(iv.start);
                    const x2 = aTransform.toScreenX(iv.end);
                    return (
                      <rect
                        key={`a-zone-${idx}`}
                        x={x1}
                        y={0}
                        width={Math.max(0, x2 - x1)}
                        height={BAND_H}
                        fill="var(--math-area)"
                        opacity={0.1}
                      />
                    );
                  })}
                <PlotGrid transform={aTransform} xLabel="t (s)" yLabel="a(t)" />
                <path
                  d={aPath}
                  fill="none"
                  stroke="var(--math-tangent)"
                  strokeWidth={2.6}
                  strokeLinecap="round"
                />
              </g>
            </g>

            {/* Vertical alignment dashed lines at turning points (v = 0) */}
            {turningTimes.map((tt) => {
              const gx = GRAPH_X + sTransform.toScreenX(tt);
              return (
                <line
                  key={`turn-guide-${tt}`}
                  x1={gx}
                  y1={S_BAND_Y}
                  x2={gx}
                  y2={V_BAND_Y + BAND_H}
                  stroke="var(--math-delta-stroke)"
                  strokeWidth={1.1}
                  strokeDasharray="3 4"
                  opacity={0.75}
                />
              );
            })}

            {/* Synchronized vertical time cursor across all 3 bands */}
            <g>
              <line
                x1={cursorX}
                y1={S_BAND_Y - 4}
                x2={cursorX}
                y2={A_BAND_Y + BAND_H}
                stroke="var(--text-primary)"
                strokeWidth={1.8}
                strokeDasharray="5 3"
                opacity={0.75}
              />

              {/* Live dots on s(t), v(t), a(t) */}
              <circle
                cx={cursorX}
                cy={S_BAND_Y + sTransform.toScreenY(evalNow.s)}
                r={6.5}
                fill="var(--math-curve)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2.2}
              />
              <circle
                cx={cursorX}
                cy={V_BAND_Y + vTransform.toScreenY(evalNow.v)}
                r={6.5}
                fill="var(--math-area)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2.2}
              />
              <circle
                cx={cursorX}
                cy={A_BAND_Y + aTransform.toScreenY(evalNow.a)}
                r={6.5}
                fill="var(--math-tangent)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2.2}
              />

              {/* Draggable time pill at top of cursor */}
              <rect
                x={clamp(cursorX - 36, GRAPH_X + 4, SVG_WIDTH - 80)}
                y={S_BAND_Y - 12}
                width={72}
                height={20}
                rx={5}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1.2}
              />
              <text
                x={clamp(cursorX - 36, GRAPH_X + 4, SVG_WIDTH - 80) + 36}
                y={S_BAND_Y + 2}
                textAnchor="middle"
                fontSize="11"
                fontWeight="700"
                fontFamily="var(--font-mono)"
                fill="var(--text-primary)"
              >
                t = {formatNum(t, 2)}s
              </text>
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            <MathTex tex={presetMeta.sTex} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-area)' }} />
            <MathTex tex={presetMeta.vTex} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-tangent)' }} />
            <MathTex tex={presetMeta.aTex} />
          </span>
        </div>

        <div className="viz-controls-row" style={{ gridTemplateColumns: '2fr 1fr' }}>
          <label className="control-field">
            <div className="control-label-row">
              <span>Time t (seconds)</span>
              <span className="mono-val">{formatNum(t, 2)} s</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={T_MIN}
              max={T_MAX}
              step={0.02}
              value={t}
              onChange={(e) => {
                stopPlay();
                setT(Number(e.target.value));
              }}
            />
          </label>

          <div className="control-field">
            <div className="control-label-row">
              <span>Speed |v(t)|</span>
              <span className="mono-val">{formatNum(evalNow.speed, 2)}</span>
            </div>
            <div className="zoom-presets">
              {turningTimes.slice(0, 2).map((tt, idx) => (
                <button
                  key={`jump-${tt}`}
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    stopPlay();
                    setT(tt);
                  }}
                >
                  Turn {idx + 1} (t={formatNum(tt, 2)})
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Speeding Up vs. Slowing Down</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Position</span>
            <MathTex tex={String.raw`s(${formatNum(t, 2)}) = ${formatNum(evalNow.s, 3)}`} />
          </div>
          <div className="readout-row">
            <span>Velocity</span>
            <MathTex tex={String.raw`v(${formatNum(t, 2)}) = ${formatNum(evalNow.v, 3)}`} />
          </div>
          <div className="readout-row">
            <span>Acceleration</span>
            <MathTex tex={String.raw`a(${formatNum(t, 2)}) = ${formatNum(evalNow.a, 3)}`} />
          </div>
          <div className="readout-row">
            <span>Sign product v·a</span>
            <span className="mono-val">
              {formatNum(evalNow.v * evalNow.a, 2)}{' '}
              {evalNow.state === 'at-rest'
                ? '(v = 0)'
                : evalNow.v * evalNow.a > 0
                  ? '(same sign)'
                  : '(opposite)'}
            </span>
          </div>
        </div>

        <div className="insight-callout">{insightMessage}</div>

        <div>
          <h3 className="panel-heading" style={{ fontSize: '1rem', marginBottom: '0.55rem' }}>
            Try These Discoveries
          </h3>
          <div className="prompt-list">
            {DISCOVERY_PROMPTS.map((prompt) => (
              <button
                key={prompt.id}
                type="button"
                className={`prompt-card ${activePromptId === prompt.id ? 'is-active' : ''}`}
                onClick={() => applyPrompt(prompt)}
              >
                <span className="prompt-title">{prompt.title}</span>
                <span className="prompt-desc">{prompt.description}</span>
              </button>
            ))}
          </div>
        </div>
      </aside>
    </div>
  );
}

export default PositionVelocityAccelViz;
