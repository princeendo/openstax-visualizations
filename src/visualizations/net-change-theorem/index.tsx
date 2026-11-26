import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import { buildPolylinePath, clamp, createPlotTransform, formatNum } from '../shared/plot';
import {
  NCT_T_MAX,
  NCT_T_MIN,
  NET_CHANGE_PRESETS,
  computeNetChangeSummary,
  evaluateVelocity,
  getNetChangePreset,
  sampleVelocityCurves,
  type NetChangePresetId,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 560;

const TRACK_BOX_X = 16;
const TRACK_BOX_Y = 14;
const TRACK_BOX_W = 768;
const TRACK_BOX_H = 114;
const TRACK_LEFT = 56;
const TRACK_RIGHT = 744;
const TRACK_LINE_Y = 74;

const GRAPH_X = 16;
const GRAPH_Y = 142;
const GRAPH_W = 768;
const GRAPH_H = 402;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  preset: NetChangePresetId;
  T: number;
  foldAbs: boolean;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'return-origin',
    title: '1. Return to origin (0 displacement, big distance!)',
    description:
      'At T = 5.33 s on Round Trip, the positive triangle (+3.20) and negative triangle (−3.20) cancel completely: net s(T) = 0, yet the odometer reads 6.40!',
    preset: 'round-trip',
    T: 16 / 3,
    foldAbs: true,
  },
  {
    id: 'fold-odometer',
    title: '2. Fold |v(t)| to separate odometer from displacement',
    description:
      'On Cruise & Reverse at T = 4.61 s, the particle reverses for over 3 seconds. Toggling Fold |v(t)| upward flips the negative lobe positive to show total distance.',
    preset: 'cruise-brake',
    T: 3 + Math.sqrt(2.6),
    foldAbs: true,
  },
  {
    id: 'sine-back-forth',
    title: '3. Sine wave back-and-forth',
    description:
      'Over one full period of 2.2 sin(1.15t) (T ≈ 5.46 s), forward and backward arches balance to zero net displacement while the particle travels 7.65 units total.',
    preset: 'sine-osc',
    T: (2 * Math.PI) / 1.15,
    foldAbs: false,
  },
];

export function NetChangeTheoremViz() {
  const uid = useId().replace(/:/g, '');
  const graphClipId = `nct-graph-${uid}`;

  const [preset, setPreset] = useState<NetChangePresetId>('round-trip');
  const [T, setT] = useState<number>(16 / 3);
  const [foldAbs, setFoldAbs] = useState<boolean>(true);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [activePromptId, setActivePromptId] = useState<string>('return-origin');

  const svgRef = useRef<SVGSVGElement | null>(null);
  const animRef = useRef<number | null>(null);

  const presetMeta = getNetChangePreset(preset);
  const vTransform = useMemo(
    () => createPlotTransform(presetMeta.vBounds, GRAPH_W, GRAPH_H),
    [presetMeta.vBounds],
  );

  const summary = useMemo(
    () => computeNetChangeSummary(preset, T),
    [preset, T],
  );

  const { vPoints, absPoints } = useMemo(
    () => sampleVelocityCurves(preset, 240),
    [preset],
  );
  const vPath = useMemo(
    () => buildPolylinePath(vPoints, vTransform),
    [vPoints, vTransform],
  );
  const absPath = useMemo(
    () => buildPolylinePath(absPoints, vTransform),
    [absPoints, vTransform],
  );

  // Build shaded area polygons over [0, T]
  const areaPolygons = useMemo(() => {
    if (T <= 1e-4) {
      return { posPoints: '', negPoints: '', foldedNegPoints: '' };
    }
    const steps = 140;
    const yZero = vTransform.toScreenY(0);
    const sxStart = vTransform.toScreenX(0);
    const sxEnd = vTransform.toScreenX(T);

    const pos: string[] = [`${sxStart.toFixed(2)},${yZero.toFixed(2)}`];
    const neg: string[] = [`${sxStart.toFixed(2)},${yZero.toFixed(2)}`];
    const folded: string[] = [`${sxStart.toFixed(2)},${yZero.toFixed(2)}`];

    for (let i = 0; i <= steps; i += 1) {
      const t = (i / steps) * T;
      const v = evaluateVelocity(preset, t);
      const sx = vTransform.toScreenX(t).toFixed(2);
      pos.push(`${sx},${vTransform.toScreenY(Math.max(0, v)).toFixed(2)}`);
      neg.push(`${sx},${vTransform.toScreenY(Math.min(0, v)).toFixed(2)}`);
      const foldedHeight = v < 0 ? -v : 0;
      folded.push(`${sx},${vTransform.toScreenY(foldedHeight).toFixed(2)}`);
    }

    pos.push(`${sxEnd.toFixed(2)},${yZero.toFixed(2)}`);
    neg.push(`${sxEnd.toFixed(2)},${yZero.toFixed(2)}`);
    folded.push(`${sxEnd.toFixed(2)},${yZero.toFixed(2)}`);

    return {
      posPoints: pos.join(' '),
      negPoints: neg.join(' '),
      foldedNegPoints: folded.join(' '),
    };
  }, [preset, T, vTransform]);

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
    const startT = T >= NCT_T_MAX - 0.08 ? NCT_T_MIN : T;
    const span = Math.max(0.2, NCT_T_MAX - startT);
    const durationMs = Math.max(600, (span / NCT_T_MAX) * 4800);
    const startTime = performance.now();
    setIsPlaying(true);

    const step = (now: number) => {
      const frac = clamp((now - startTime) / durationMs, 0, 1);
      setT(clamp(startT + span * frac, NCT_T_MIN, NCT_T_MAX));
      if (frac < 1) {
        animRef.current = requestAnimationFrame(step);
      } else {
        animRef.current = null;
        setIsPlaying(false);
      }
    };

    animRef.current = requestAnimationFrame(step);
  };

  const clientToTime = (clientX: number): number => {
    const svg = svgRef.current;
    if (!svg) return T;
    const rect = svg.getBoundingClientRect();
    const svgX = ((clientX - rect.left) / rect.width) * SVG_WIDTH;
    const localX = clamp(svgX - GRAPH_X, 0, GRAPH_W);
    return clamp(vTransform.toWorldX(localX), NCT_T_MIN, NCT_T_MAX);
  };

  const handleSvgPointerDown = (event: React.PointerEvent<SVGSVGElement>) => {
    stopPlay();
    event.currentTarget.setPointerCapture(event.pointerId);
    setIsDragging(true);
    setActivePromptId('');
    setT(clientToTime(event.clientX));
  };

  const handleSvgPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!isDragging) return;
    setT(clientToTime(event.clientX));
  };

  const handleSvgPointerUp = () => {
    setIsDragging(false);
  };

  const selectPreset = (nextId: NetChangePresetId) => {
    stopPlay();
    const meta = getNetChangePreset(nextId);
    setPreset(nextId);
    setT(meta.defaultT);
    setActivePromptId('');
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    stopPlay();
    setPreset(prompt.preset);
    setT(prompt.T);
    setFoldAbs(prompt.foldAbs);
    setActivePromptId(prompt.id);
  };

  // Map 1D track position s -> screen X inside track box
  const [trackMin, trackMax] = presetMeta.trackRange;
  const trackToScreenX = (s: number): number => {
    const frac = (s - trackMin) / Math.max(1e-6, trackMax - trackMin);
    return TRACK_LEFT + clamp(frac, 0, 1) * (TRACK_RIGHT - TRACK_LEFT);
  };

  const trackTicks = useMemo(() => {
    const ticks: number[] = [];
    const start = Math.ceil(trackMin);
    const end = Math.floor(trackMax);
    for (let s = start; s <= end; s += 1) {
      ticks.push(s);
    }
    return ticks;
  }, [trackMin, trackMax]);

  const originTrackX = trackToScreenX(0);
  const particleTrackX = trackToScreenX(summary.netDisplacement);

  const localTSx = vTransform.toScreenX(T);
  const localVSy = vTransform.toScreenY(summary.velocityNow);
  const localZeroSy = vTransform.toScreenY(0);

  const insightMessage = useMemo(() => {
    if (T < 0.08) {
      return 'At t = 0, the particle starts at origin s(0) = 0. Drag T rightward or press Sweep T to accumulate displacement and odometer distance.';
    }
    if (Math.abs(summary.netDisplacement) < 0.08 && summary.totalDistance > 0.5) {
      return `Right back at s(T) ≈ 0! Positive and negative velocity areas cancelled out, yet the odometer logged ${formatNum(summary.totalDistance, 2)} units of travel.`;
    }
    if (summary.backwardDistance > 0.05) {
      return foldAbs
        ? `Folded |v(t)| turns the backward leg (${formatNum(summary.backwardDistance, 2)}) upward in amber so total distance sums both lobes (${formatNum(summary.totalDistance, 2)}), while net displacement subtracts them (${formatNum(summary.netDisplacement, 2)}).`
        : `Because v(t) dipped negative, the particle reversed by ${formatNum(summary.backwardDistance, 2)}. Toggle "Fold |v(t)| upward" to visualize odometer distance!`;
    }
    return `While v(t) stays non-negative, the particle never reverses—so net displacement and total odometer distance are identical (${formatNum(summary.totalDistance, 2)}).`;
  }, [T, summary, foldAbs]);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Choose velocity profile">
            {NET_CHANGE_PRESETS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`btn btn-sm ${preset === item.id ? 'is-selected' : ''}`}
                onClick={() => selectPreset(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={togglePlay}
            >
              {isPlaying ? 'Pause Sweep' : 'Sweep T'}
            </button>
            <button
              type="button"
              className={`btn btn-sm ${foldAbs ? 'is-selected' : ''}`}
              onClick={() => {
                setFoldAbs((prev) => !prev);
                setActivePromptId('');
              }}
            >
              Fold |v(t)| upward
            </button>
          </div>
        </div>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            style={{
              aspectRatio: `${SVG_WIDTH} / ${SVG_HEIGHT}`,
              cursor: isDragging ? 'grabbing' : 'ew-resize',
            }}
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
            onPointerDown={handleSvgPointerDown}
            onPointerMove={handleSvgPointerMove}
            onPointerUp={handleSvgPointerUp}
            onPointerCancel={handleSvgPointerUp}
            aria-label="1D particle motion track and velocity area graph comparing net displacement and total distance"
          >
            <defs>
              <clipPath id={graphClipId}>
                <rect x={0} y={0} width={GRAPH_W} height={GRAPH_H} rx={6} />
              </clipPath>
            </defs>

            {/* Top Strip: 1D Particle Motion Track */}
            <g transform={`translate(${TRACK_BOX_X}, ${TRACK_BOX_Y})`}>
              <rect
                x={0}
                y={0}
                width={TRACK_BOX_W}
                height={TRACK_BOX_H}
                rx={6}
                fill="var(--math-canvas-bg)"
                stroke="var(--math-grid-major)"
                strokeWidth={1.2}
              />

              <text
                x={14}
                y={22}
                fontSize="11.5"
                fontWeight="700"
                fontFamily="var(--font-mono)"
                fill="var(--text-secondary)"
              >
                1D Motion Track: position s(t) from origin s(0) = 0
              </text>

              {/* Track comparison pills */}
              <g transform={`translate(${TRACK_BOX_W - 296}, 8)`}>
                <rect
                  width={136}
                  height={22}
                  rx={5}
                  fill="var(--math-callout-bg)"
                  stroke="var(--math-area)"
                  strokeWidth={1}
                />
                <text
                  x={68}
                  y={15}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="700"
                  fontFamily="var(--font-mono)"
                  fill="var(--math-area)"
                >
                  Net s = {formatNum(summary.netDisplacement, 2)}
                </text>
              </g>
              <g transform={`translate(${TRACK_BOX_W - 150}, 8)`}>
                <rect
                  width={138}
                  height={22}
                  rx={5}
                  fill="var(--math-callout-bg)"
                  stroke="var(--math-secant)"
                  strokeWidth={1}
                />
                <text
                  x={69}
                  y={15}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="700"
                  fontFamily="var(--font-mono)"
                  fill="var(--math-secant)"
                >
                  Odom = {formatNum(summary.totalDistance, 2)}
                </text>
              </g>

              {/* Base track line */}
              <line
                x1={TRACK_LEFT - 14}
                y1={TRACK_LINE_Y}
                x2={TRACK_RIGHT + 14}
                y2={TRACK_LINE_Y}
                stroke="var(--math-axis)"
                strokeWidth={2}
              />

              {/* Track ticks */}
              {trackTicks.map((tick) => {
                const tx = trackToScreenX(tick) - TRACK_BOX_X;
                const isOrigin = tick === 0;
                return (
                  <g key={`tk-${tick}`}>
                    <line
                      x1={tx}
                      y1={TRACK_LINE_Y - (isOrigin ? 9 : 5)}
                      x2={tx}
                      y2={TRACK_LINE_Y + (isOrigin ? 9 : 5)}
                      stroke={isOrigin ? 'var(--text-primary)' : 'var(--math-axis)'}
                      strokeWidth={isOrigin ? 2 : 1.2}
                    />
                    <text
                      x={tx}
                      y={TRACK_LINE_Y + 23}
                      textAnchor="middle"
                      fontSize="10.5"
                      fontWeight={isOrigin ? '700' : '500'}
                      fontFamily="var(--font-mono)"
                      fill="var(--math-axis-label)"
                    >
                      {isOrigin ? '0' : tick}
                    </text>
                  </g>
                );
              })}

              {/* Path legs traced by particle */}
              {summary.segments.map((seg, idx) => {
                const x1 = trackToScreenX(seg.sStart) - TRACK_BOX_X;
                const x2 = trackToScreenX(seg.sEnd) - TRACK_BOX_X;
                if (Math.abs(x2 - x1) < 1.5) return null;
                const yOffset = seg.forward ? -12 - Math.floor(idx / 2) * 5 : 10 + Math.floor(idx / 2) * 5;
                const laneY = TRACK_LINE_Y + yOffset;
                const color = seg.forward ? 'var(--math-area)' : 'var(--math-tangent)';
                return (
                  <g key={`leg-${idx}`} opacity={0.9}>
                    <line
                      x1={x1}
                      y1={laneY}
                      x2={x2}
                      y2={laneY}
                      stroke={color}
                      strokeWidth={3}
                      strokeLinecap="round"
                    />
                    <polygon
                      points={
                        seg.forward
                          ? `${x2},${laneY} ${x2 - 7},${laneY - 3.5} ${x2 - 7},${laneY + 3.5}`
                          : `${x2},${laneY} ${x2 + 7},${laneY - 3.5} ${x2 + 7},${laneY + 3.5}`
                      }
                      fill={color}
                    />
                  </g>
                );
              })}

              {/* Origin dashed reference */}
              <circle
                cx={originTrackX - TRACK_BOX_X}
                cy={TRACK_LINE_Y}
                r={4}
                fill="var(--bg-surface)"
                stroke="var(--text-primary)"
                strokeWidth={2}
              />

              {/* Particle at s(T) */}
              <g>
                <circle
                  cx={particleTrackX - TRACK_BOX_X}
                  cy={TRACK_LINE_Y}
                  r={8}
                  fill="var(--math-handle-p)"
                  stroke="var(--math-handle-ring)"
                  strokeWidth={2.5}
                />
                <rect
                  x={clamp(particleTrackX - TRACK_BOX_X - 42, 6, TRACK_BOX_W - 92)}
                  y={TRACK_LINE_Y - 34}
                  width={84}
                  height={19}
                  rx={5}
                  fill="var(--math-callout-bg)"
                  stroke="var(--math-handle-p)"
                  strokeWidth={1.1}
                />
                <text
                  x={clamp(particleTrackX - TRACK_BOX_X - 42, 6, TRACK_BOX_W - 92) + 42}
                  y={TRACK_LINE_Y - 21}
                  textAnchor="middle"
                  fontSize="10.5"
                  fontWeight="700"
                  fontFamily="var(--font-mono)"
                  fill="var(--math-curve)"
                >
                  s={formatNum(summary.netDisplacement, 2)}
                </text>
              </g>
            </g>

            {/* Main Graph: Velocity v(t) & Folded |v(t)| */}
            <g transform={`translate(${GRAPH_X}, ${GRAPH_Y})`}>
              <rect
                x={0}
                y={0}
                width={GRAPH_W}
                height={GRAPH_H}
                rx={6}
                fill="var(--math-canvas-bg)"
                stroke="var(--math-grid-major)"
                strokeWidth={1.2}
              />

              <g clipPath={`url(#${graphClipId})`}>
                <PlotGrid transform={vTransform} xLabel="t (s)" yLabel="v(t)" />

                {/* Signed area up to T */}
                {areaPolygons.posPoints && (
                  <polygon
                    points={areaPolygons.posPoints}
                    fill="var(--math-area)"
                    fillOpacity={0.26}
                  />
                )}
                {areaPolygons.negPoints && (
                  <polygon
                    points={areaPolygons.negPoints}
                    fill="var(--math-tangent)"
                    fillOpacity={foldAbs ? 0.12 : 0.23}
                  />
                )}

                {/* Folded |v(t)| area and dashed curve */}
                {foldAbs && areaPolygons.foldedNegPoints && (
                  <polygon
                    points={areaPolygons.foldedNegPoints}
                    fill="var(--math-delta-fill)"
                    stroke="var(--math-secant)"
                    strokeWidth={1.2}
                    strokeDasharray="4 3"
                  />
                )}
                {foldAbs && (
                  <path
                    d={absPath}
                    fill="none"
                    stroke="var(--math-secant)"
                    strokeWidth={2.3}
                    strokeDasharray="6 4"
                    strokeLinecap="round"
                  />
                )}

                {/* Main velocity curve v(t) */}
                <path
                  d={vPath}
                  fill="none"
                  stroke="var(--math-curve)"
                  strokeWidth="var(--math-curve-width)"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  style={{ filter: 'var(--math-glow)' }}
                />

                {/* Vertical guide at time T */}
                <line
                  x1={localTSx}
                  y1={0}
                  x2={localTSx}
                  y2={GRAPH_H}
                  stroke="var(--math-axis)"
                  strokeWidth={1.3}
                  strokeDasharray="4 4"
                  opacity={0.65}
                />

                {/* Point (T, v(T)) */}
                <circle
                  cx={localTSx}
                  cy={localVSy}
                  r={6}
                  fill="var(--math-curve)"
                  stroke="var(--math-handle-ring)"
                  strokeWidth={2}
                />

                {/* Point (T, |v(T)|) when folded and negative */}
                {foldAbs && summary.velocityNow < -0.05 && (
                  <circle
                    cx={localTSx}
                    cy={vTransform.toScreenY(Math.abs(summary.velocityNow))}
                    r={5.5}
                    fill="var(--math-secant)"
                    stroke="var(--math-handle-ring)"
                    strokeWidth={2}
                  />
                )}

                {/* Draggable time handle T on t-axis */}
                <g
                  role="slider"
                  aria-label="Drag current time T"
                  aria-valuenow={Number(T.toFixed(2))}
                  style={{ cursor: isDragging ? 'grabbing' : 'ew-resize' }}
                >
                  <circle cx={localTSx} cy={localZeroSy} r={22} fill="transparent" />
                  <circle
                    cx={localTSx}
                    cy={localZeroSy}
                    r={8.5}
                    fill="var(--math-handle-p)"
                    stroke="var(--math-handle-ring)"
                    strokeWidth={2.5}
                  />
                  <rect
                    x={clamp(localTSx - 40, 6, GRAPH_W - 86)}
                    y={clamp(localZeroSy + 14, 6, GRAPH_H - 28)}
                    width={80}
                    height={21}
                    rx={5}
                    fill="var(--math-callout-bg)"
                    stroke="var(--math-callout-border)"
                    strokeWidth={1}
                  />
                  <text
                    x={clamp(localTSx - 40, 6, GRAPH_W - 86) + 40}
                    y={clamp(localZeroSy + 14, 6, GRAPH_H - 28) + 14}
                    textAnchor="middle"
                    fontSize="11"
                    fontWeight="700"
                    fontFamily="var(--font-mono)"
                    fill="var(--math-curve)"
                  >
                    T={formatNum(T, 2)}s
                  </text>
                </g>
              </g>
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            <MathTex tex={presetMeta.formulaTex} />
          </span>
          <span className="legend-item">
            <span
              className="legend-swatch"
              style={{ height: 10, background: 'var(--math-area)', opacity: 0.55 }}
            />
            Forward (<MathTex tex={String.raw`v > 0`} />)
          </span>
          <span className="legend-item">
            <span
              className="legend-swatch"
              style={{ height: 10, background: 'var(--math-tangent)', opacity: 0.45 }}
            />
            Backward (<MathTex tex={String.raw`v < 0`} />)
          </span>
          {foldAbs && (
            <span className="legend-item">
              <span
                className="legend-swatch"
                style={{
                  borderTop: '2px dashed var(--math-secant)',
                  height: 0,
                  background: 'transparent',
                }}
              />
              Folded <MathTex tex={String.raw`|v(t)|`} /> (odometer)
            </span>
          )}
        </div>

        <div className="viz-controls-row">
          <label className="control-field">
            <div className="control-label-row">
              <span>End time T</span>
              <span className="mono-val">T = {formatNum(T, 2)} s</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={NCT_T_MIN}
              max={NCT_T_MAX}
              step={0.02}
              value={T}
              onChange={(e) => {
                stopPlay();
                setT(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </label>

          <div className="control-field">
            <div className="control-label-row">
              <span>Current velocity</span>
              <span className="mono-val">v(T) = {formatNum(summary.velocityNow, 2)}</span>
            </div>
            <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
              {summary.velocityNow > 0.03
                ? 'Moving forward (rightward)'
                : summary.velocityNow < -0.03
                  ? 'Reversing (leftward)'
                  : 'Momentarily stopped (turning point)'}
            </span>
          </div>

          <div className="control-field">
            <div className="control-label-row">
              <span>Quick reset</span>
              <span className="mono-val">t ∈ [0, 6]</span>
            </div>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                stopPlay();
                setT(0);
                setActivePromptId('');
              }}
            >
              Reset to T = 0
            </button>
          </div>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Net Displacement vs. Distance</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <MathTex tex={String.raw`\text{Displacement }\int_0^{${formatNum(T, 2)}} v(t)\,dt`} />
            <strong className="mono-val" style={{ color: 'var(--math-area)' }}>
              {formatNum(summary.netDisplacement, 3)}
            </strong>
          </div>
          <div className="readout-row">
            <MathTex tex={String.raw`\text{Distance }\int_0^{${formatNum(T, 2)}} |v(t)|\,dt`} />
            <strong className="mono-val" style={{ color: 'var(--math-secant)' }}>
              {formatNum(summary.totalDistance, 3)}
            </strong>
          </div>
          <div className="readout-row">
            <span style={{ color: 'var(--math-area)' }}>Forward leg (+)</span>
            <span className="mono-val" style={{ color: 'var(--math-area)' }}>
              +{formatNum(summary.forwardDistance, 3)}
            </span>
          </div>
          <div className="readout-row">
            <span style={{ color: 'var(--math-tangent)' }}>Backward leg (−)</span>
            <span className="mono-val" style={{ color: 'var(--math-tangent)' }}>
              −{formatNum(summary.backwardDistance, 3)}
            </span>
          </div>
        </div>

        <div className="insight-callout">{insightMessage}</div>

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
      </aside>
    </div>
  );
}

export default NetChangeTheoremViz;
