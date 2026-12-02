import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import { buildPolylinePath, clamp, createPlotTransform, formatNum } from '../shared/plot';
import { arrowHead2D } from '../shared/projection3d';
import {
  CHAIN_RULE_PRESETS,
  DOMAIN_BOUNDS,
  T_MAX,
  buildMarchingSquaresContours,
  computeCompositeZBounds,
  computeMaxBarMagnitude,
  evaluateChainRule,
  findNearestTOnPath,
  getChainRulePreset,
  samplePathPoints,
  type ChainRulePresetId,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;

const LEFT_X = 20;
const LEFT_Y = 65;
const LEFT_SIZE = 420;

const TOP_RIGHT_X = 470;
const TOP_RIGHT_Y = 65;
const TOP_RIGHT_W = 310;
const TOP_RIGHT_H = 210;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  preset: ChainRulePresetId;
  t: number;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'contour-cancellation',
    title: '1. Contour ride: huge terms cancel to zero',
    description:
      'On Level-Contour Ride at t = π/4, f_x dx/dt = −1.60 and f_y dy/dt = +1.60 cancel out completely so dz/dt = 0 along the circle.',
    preset: 'level-contour-ride',
    t: Math.PI / 4,
  },
  {
    id: 'steep-crossings',
    title: '2. Steep crossings: both channels push together',
    description:
      'On Across a Saddle at t = π/4, both the x-channel and y-channel pull height downward together, creating a rapid drop dz/dt = −2.08.',
    preset: 'across-saddle',
    t: Math.PI / 4,
  },
  {
    id: 'aligned-climb',
    title: '3. Aligning velocity with ∇f boosts climb rate',
    description:
      'At t = 3π/4 on Across a Saddle, velocity r′(t) aligns closely with ∇f, turning both partial contributions positive for peak ascent.',
    preset: 'across-saddle',
    t: (3 * Math.PI) / 4,
  },
];

export function MultivariableChainRuleViz() {
  const initialPreset = getChainRulePreset('spiral-bowl');
  const [preset, setPreset] = useState<ChainRulePresetId>('spiral-bowl');
  const [t, setT] = useState<number>(initialPreset.defaultT);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [dragTarget, setDragTarget] = useState<'path' | 'chart' | null>(null);
  const [activePromptId, setActivePromptId] = useState<string>('');

  const svgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    if (!isPlaying) return;
    let rafId = 0;
    let lastTime = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      setT((prev) => {
        const next = prev + dt * 0.85;
        return next > T_MAX ? next - T_MAX : next;
      });
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying]);

  const ev = useMemo(() => evaluateChainRule(preset, t), [preset, t]);

  const leftTransform = useMemo(
    () => createPlotTransform(DOMAIN_BOUNDS, LEFT_SIZE, LEFT_SIZE),
    [],
  );

  const contours = useMemo(
    () =>
      buildMarchingSquaresContours(
        ev.preset.fn,
        ev.preset.contourLevels,
        DOMAIN_BOUNDS,
        leftTransform,
        46,
      ),
    [ev.preset, leftTransform],
  );

  const activeContour = useMemo(
    () =>
      buildMarchingSquaresContours(
        ev.preset.fn,
        [ev.z],
        DOMAIN_BOUNDS,
        leftTransform,
        46,
      )[0],
    [ev.preset, ev.z, leftTransform],
  );

  const pathSamples = useMemo(() => samplePathPoints(preset, 220), [preset]);

  const curvePath2D = useMemo(
    () => buildPolylinePath(pathSamples, leftTransform),
    [pathSamples, leftTransform],
  );

  const zBounds = useMemo(() => computeCompositeZBounds(preset), [preset]);
  const maxBarMag = useMemo(() => computeMaxBarMagnitude(preset), [preset]);

  const topChartTransform = useMemo(
    () =>
      createPlotTransform(
        {
          xMin: -0.25,
          xMax: T_MAX + 0.25,
          yMin: zBounds.zMin,
          yMax: zBounds.zMax,
        },
        TOP_RIGHT_W,
        TOP_RIGHT_H,
      ),
    [zBounds],
  );

  const compositePath = useMemo(() => {
    const pts = pathSamples.map((pt) => ({ x: pt.t, y: pt.z }));
    return buildPolylinePath(pts, topChartTransform);
  }, [pathSamples, topChartTransform]);

  // Point P(t) and vectors in left pane coordinates (0..420)
  const pSx = leftTransform.toScreenX(ev.x);
  const pSy = leftTransform.toScreenY(ev.y);

  const vecScale = 0.42;
  const vTipX = leftTransform.toScreenX(ev.x + ev.dxdt * vecScale);
  const vTipY = leftTransform.toScreenY(ev.y + ev.dydt * vecScale);
  const gTipX = leftTransform.toScreenX(ev.x + ev.fx * vecScale);
  const gTipY = leftTransform.toScreenY(ev.y + ev.fy * vecScale);

  const vArrow = arrowHead2D({ x: pSx, y: pSy }, { x: vTipX, y: vTipY }, 8.5);
  const gArrow = arrowHead2D({ x: pSx, y: pSy }, { x: gTipX, y: gTipY }, 8.5);

  // Tangent segment on composite z(t) chart
  const chartCursorX = topChartTransform.toScreenX(ev.t);
  const chartCursorY = topChartTransform.toScreenY(ev.z);
  const tSegHalf = 0.55;
  const tanT1 = ev.t - tSegHalf;
  const tanT2 = ev.t + tSegHalf;
  const tanZ1 = ev.z - ev.dzdt * tSegHalf;
  const tanZ2 = ev.z + ev.dzdt * tSegHalf;

  const selectPreset = (nextId: ChainRulePresetId) => {
    const meta = getChainRulePreset(nextId);
    setPreset(nextId);
    setT(meta.defaultT);
    setIsPlaying(false);
    setActivePromptId('');
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setPreset(prompt.preset);
    setT(prompt.t);
    setIsPlaying(false);
    setActivePromptId(prompt.id);
  };

  const getSvgCoords = (event: PointerEvent<Element>) => {
    const svg = svgRef.current;
    if (!svg) return { sx: 0, sy: 0 };
    const rect = svg.getBoundingClientRect();
    return {
      sx: ((event.clientX - rect.left) / rect.width) * SVG_WIDTH,
      sy: ((event.clientY - rect.top) / rect.height) * SVG_HEIGHT,
    };
  };

  const updateFromPointer = (
    target: 'path' | 'chart',
    sx: number,
    sy: number,
  ) => {
    if (target === 'path') {
      const wx = leftTransform.toWorldX(sx - LEFT_X);
      const wy = leftTransform.toWorldY(sy - LEFT_Y);
      setT(findNearestTOnPath(preset, wx, wy));
    } else {
      const nextT = topChartTransform.toWorldX(sx - TOP_RIGHT_X);
      setT(clamp(nextT, 0, T_MAX));
    }
  };

  const handleLeftPointerDown = (event: PointerEvent<SVGSVGElement>) => {
    setIsPlaying(false);
    setActivePromptId('');
    setDragTarget('path');
    event.currentTarget.setPointerCapture(event.pointerId);
    const { sx, sy } = getSvgCoords(event);
    updateFromPointer('path', sx, sy);
  };

  const handleChartPointerDown = (event: PointerEvent<SVGSVGElement>) => {
    setIsPlaying(false);
    setActivePromptId('');
    setDragTarget('chart');
    event.currentTarget.setPointerCapture(event.pointerId);
    const { sx, sy } = getSvgCoords(event);
    updateFromPointer('chart', sx, sy);
  };

  const handlePanePointerMove = (event: PointerEvent<SVGSVGElement>) => {
    if (!dragTarget) return;
    const { sx, sy } = getSvgCoords(event);
    updateFromPointer(dragTarget, sx, sy);
  };

  const handlePanePointerUp = (event: PointerEvent<SVGSVGElement>) => {
    if (!dragTarget) return;
    setDragTarget(null);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const barZeroX = 640;
  const barMaxReach = 78;
  const barRows = [
    {
      label: 'fx dx/dt',
      value: ev.xTerm,
      color: 'var(--math-curve)',
      y: 350,
    },
    {
      label: 'fy dy/dt',
      value: ev.yTerm,
      color: 'var(--math-area)',
      y: 396,
    },
    {
      label: 'dz/dt',
      value: ev.dzdt,
      color: 'var(--math-tangent)',
      y: 444,
    },
  ];

  const insightMessage = useMemo(() => {
    if (Math.abs(ev.dzdt) < 0.05 && ev.speed > 0.2) {
      return `Right now v ⊥ ∇f: the two channel terms f_x dx/dt = ${formatNum(ev.xTerm, 2)} and f_y dy/dt = ${formatNum(ev.yTerm, 2)} cancel out, so you ride along a level contour at constant height z = ${formatNum(ev.z, 2)}.`;
    }
    if (ev.xTerm * ev.yTerm > 0.15) {
      return `Both channels have the same sign (${ev.xTerm > 0 ? 'positive' : 'negative'}), reinforcing each other to drive a steep rate dz/dt = ${formatNum(ev.dzdt, 2)}.`;
    }
    if (ev.alignmentCos > 0.8) {
      return `Velocity v points closely along ∇f (cos θ = ${formatNum(ev.alignmentCos, 2)}), giving strong ascent dz/dt = ${formatNum(ev.dzdt, 2)}.`;
    }
    return `As P(t) crosses contours, the net rate dz/dt = ${formatNum(ev.dzdt, 2)} equals the x-channel (${formatNum(ev.xTerm, 2)}) plus the y-channel (${formatNum(ev.yTerm, 2)}).`;
  }, [ev]);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Choose chain rule preset">
            {CHAIN_RULE_PRESETS.map((item) => {
              const active = preset === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`btn btn-sm preset-chip ${active ? 'is-selected is-active' : ''}`}
                  onClick={() => selectPreset(item.id)}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <div className="preset-pills">
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={() => {
                setIsPlaying((p) => !p);
                setActivePromptId('');
              }}
            >
              {isPlaying ? 'Pause' : 'Play'}
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => selectPreset(preset)}
            >
              Reset
            </button>
          </div>
        </div>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
            aria-label="Interactive multivariable chain rule contour map and channel breakdown"
          >
            <rect
              x={0}
              y={0}
              width={SVG_WIDTH}
              height={SVG_HEIGHT}
              fill="var(--math-canvas-bg)"
            />

            {/* Left pane header */}
            <text
              x={LEFT_X}
              y={45}
              fill="var(--text-primary)"
              fontSize={13}
              fontWeight={700}
              fontFamily="var(--font-sans)"
            >
              Domain Contours & Parametric Path r(t)
            </text>

            {/* Left pane 2D contour plot (420x420 nested svg auto-clips cleanly) */}
            <svg
              x={LEFT_X}
              y={LEFT_Y}
              width={LEFT_SIZE}
              height={LEFT_SIZE}
              viewBox={`0 0 ${LEFT_SIZE} ${LEFT_SIZE}`}
              style={{ cursor: 'pointer' }}
              onPointerDown={handleLeftPointerDown}
              onPointerMove={handlePanePointerMove}
              onPointerUp={handlePanePointerUp}
              onPointerCancel={handlePanePointerUp}
            >
              <rect
                x={0}
                y={0}
                width={LEFT_SIZE}
                height={LEFT_SIZE}
                fill="var(--math-canvas-bg)"
              />

              <PlotGrid transform={leftTransform} xLabel="x" yLabel="y" />

              {/* Contour lines */}
              {contours.map((c) => (
                <path
                  key={`c-${c.level}`}
                  d={c.path}
                  fill="none"
                  stroke="var(--math-area)"
                  strokeWidth={1.35}
                  strokeOpacity={0.48}
                  strokeDasharray={c.level < 0 ? '4 3' : undefined}
                />
              ))}

              {/* Active contour through P(t) */}
              {activeContour && activeContour.path && (
                <path
                  d={activeContour.path}
                  fill="none"
                  stroke="var(--math-area)"
                  strokeWidth={2.2}
                  strokeOpacity={0.85}
                />
              )}

              {/* Parametric curve r(t) */}
              <path
                d={curvePath2D}
                fill="none"
                stroke="var(--math-curve)"
                strokeWidth={2.6}
                strokeLinecap="round"
                style={{ filter: 'var(--math-glow)' }}
              />

              {/* Velocity vector v = r'(t) */}
              <line
                x1={pSx}
                y1={pSy}
                x2={vTipX}
                y2={vTipY}
                stroke="var(--math-secant)"
                strokeWidth={2.6}
                strokeLinecap="round"
              />
              {vArrow && <polygon points={vArrow} fill="var(--math-secant)" />}

              {/* Gradient vector grad f */}
              <line
                x1={pSx}
                y1={pSy}
                x2={gTipX}
                y2={gTipY}
                stroke="var(--math-tangent)"
                strokeWidth={2.6}
                strokeLinecap="round"
              />
              {gArrow && <polygon points={gArrow} fill="var(--math-tangent)" />}

              {/* Vector labels with backing pills */}
              {ev.speed > 0.2 && (
                <g transform={`translate(${clamp(vTipX + 8, 8, LEFT_SIZE - 34)}, ${clamp(vTipY - 12, 8, LEFT_SIZE - 24)})`}>
                  <rect
                    x={0}
                    y={0}
                    width={24}
                    height={18}
                    rx={4}
                    fill="var(--math-callout-bg)"
                    stroke="var(--math-secant)"
                    strokeWidth={1}
                  />
                  <text
                    x={12}
                    y={13}
                    textAnchor="middle"
                    fill="var(--math-secant)"
                    fontSize={11}
                    fontWeight={700}
                    fontFamily="var(--font-mono)"
                  >
                    v
                  </text>
                </g>
              )}

              {ev.gradNorm > 0.2 && (
                <g transform={`translate(${clamp(gTipX + 8, 8, LEFT_SIZE - 58)}, ${clamp(gTipY - 12, 8, LEFT_SIZE - 24)})`}>
                  <rect
                    x={0}
                    y={0}
                    width={52}
                    height={18}
                    rx={4}
                    fill="var(--math-callout-bg)"
                    stroke="var(--math-tangent)"
                    strokeWidth={1}
                  />
                  <text
                    x={26}
                    y={13}
                    textAnchor="middle"
                    fill="var(--math-tangent)"
                    fontSize={10.5}
                    fontWeight={700}
                    fontFamily="var(--font-mono)"
                  >
                    grad f
                  </text>
                </g>
              )}

              {/* Tracer point P(t) */}
              <circle
                cx={pSx}
                cy={pSy}
                r={7}
                fill="var(--math-handle-p)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2.4}
              />
            </svg>

            <rect
              x={LEFT_X}
              y={LEFT_Y}
              width={LEFT_SIZE}
              height={LEFT_SIZE}
              rx={6}
              fill="none"
              stroke="var(--border-strong)"
              strokeWidth={1}
              pointerEvents="none"
            />

            {/* Right top chart header */}
            <text
              x={TOP_RIGHT_X}
              y={45}
              fill="var(--text-primary)"
              fontSize={13}
              fontWeight={700}
              fontFamily="var(--font-sans)"
            >
              Composite Height z(t) = f(x(t), y(t))
            </text>

            {/* Right top chart (310x210 nested svg, minimal clean axes) */}
            <svg
              x={TOP_RIGHT_X}
              y={TOP_RIGHT_Y}
              width={TOP_RIGHT_W}
              height={TOP_RIGHT_H}
              viewBox={`0 0 ${TOP_RIGHT_W} ${TOP_RIGHT_H}`}
              style={{ cursor: 'ew-resize' }}
              onPointerDown={handleChartPointerDown}
              onPointerMove={handlePanePointerMove}
              onPointerUp={handlePanePointerUp}
              onPointerCancel={handlePanePointerUp}
            >
              <rect
                x={0}
                y={0}
                width={TOP_RIGHT_W}
                height={TOP_RIGHT_H}
                fill="var(--bg-subtle)"
                fillOpacity={0.45}
              />

              {/* Minimal t gridlines at 0, pi, 2pi */}
              {[
                { val: 0, label: '0' },
                { val: Math.PI, label: 'π' },
                { val: T_MAX, label: '2π' },
              ].map((tick) => {
                const sx = topChartTransform.toScreenX(tick.val);
                return (
                  <g key={tick.label}>
                    <line
                      x1={sx}
                      y1={10}
                      x2={sx}
                      y2={TOP_RIGHT_H - 22}
                      stroke="var(--math-grid-major)"
                      strokeWidth={1}
                    />
                    <text
                      x={sx}
                      y={TOP_RIGHT_H - 7}
                      textAnchor="middle"
                      fill="var(--math-axis-label)"
                      fontSize={10.5}
                      fontFamily="var(--font-mono)"
                    >
                      {tick.label}
                    </text>
                  </g>
                );
              })}

              {/* Horizontal zero line if visible */}
              {zBounds.zMin <= 0 && zBounds.zMax >= 0 && (
                <line
                  x1={0}
                  y1={topChartTransform.toScreenY(0)}
                  x2={TOP_RIGHT_W}
                  y2={topChartTransform.toScreenY(0)}
                  stroke="var(--math-axis)"
                  strokeWidth={1.1}
                  strokeDasharray="3 3"
                />
              )}

              {/* Composite curve z(t) */}
              <path
                d={compositePath}
                fill="none"
                stroke="var(--math-curve)"
                strokeWidth={2.5}
                strokeLinecap="round"
              />

              {/* Local tangent slope line on z(t) */}
              <line
                x1={topChartTransform.toScreenX(tanT1)}
                y1={topChartTransform.toScreenY(tanZ1)}
                x2={topChartTransform.toScreenX(tanT2)}
                y2={topChartTransform.toScreenY(tanZ2)}
                stroke="var(--math-tangent)"
                strokeWidth={2.2}
                strokeDasharray="5 3"
              />

              {/* Vertical t scrubber line */}
              <line
                x1={chartCursorX}
                y1={8}
                x2={chartCursorX}
                y2={TOP_RIGHT_H - 22}
                stroke="var(--math-axis)"
                strokeWidth={1.2}
                strokeDasharray="3 3"
              />

              <circle
                cx={chartCursorX}
                cy={chartCursorY}
                r={5.8}
                fill="var(--math-handle-p)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2}
              />
            </svg>

            <rect
              x={TOP_RIGHT_X}
              y={TOP_RIGHT_Y}
              width={TOP_RIGHT_W}
              height={TOP_RIGHT_H}
              rx={6}
              fill="none"
              stroke="var(--border-strong)"
              strokeWidth={1}
              pointerEvents="none"
            />

            {/* Right bottom channel breakdown */}
            <text
              x={470}
              y={303}
              fill="var(--text-primary)"
              fontSize={12.5}
              fontWeight={700}
              fontFamily="var(--font-sans)"
            >
              Rate Channels: dz/dt = fx(dx/dt) + fy(dy/dt)
            </text>

            <rect
              x={470}
              y={315}
              width={310}
              height={170}
              rx={6}
              fill="var(--bg-subtle)"
              stroke="var(--border-color)"
            />

            {/* Zero axis line for signed bars */}
            <line
              x1={barZeroX}
              y1={328}
              x2={barZeroX}
              y2={474}
              stroke="var(--math-axis)"
              strokeWidth={1.4}
            />
            <text
              x={barZeroX}
              y={482}
              textAnchor="middle"
              fill="var(--text-muted)"
              fontSize={9.5}
              fontFamily="var(--font-mono)"
            >
              0
            </text>

            {barRows.map((row) => {
              const barLen = clamp(
                (Math.abs(row.value) / maxBarMag) * barMaxReach,
                0,
                barMaxReach,
              );
              const barX = row.value >= 0 ? barZeroX : barZeroX - barLen;
              return (
                <g key={row.label}>
                  <text
                    x={480}
                    y={row.y + 4}
                    fill="var(--text-secondary)"
                    fontSize={11}
                    fontWeight={600}
                    fontFamily="var(--font-mono)"
                  >
                    {row.label}
                  </text>
                  <rect
                    x={barX}
                    y={row.y - 11}
                    width={Math.max(2, barLen)}
                    height={20}
                    rx={3}
                    fill={row.color}
                    fillOpacity={0.85}
                  />
                  <text
                    x={772}
                    y={row.y + 4}
                    textAnchor="end"
                    fill={row.color}
                    fontSize={11}
                    fontWeight={700}
                    fontFamily="var(--font-mono)"
                  >
                    {`${row.value >= 0 ? '+' : ''}${formatNum(row.value, 2)}`}
                  </text>
                </g>
              );
            })}

            {/* Bottom hint */}
            <text
              x={LEFT_X}
              y={516}
              fill="var(--text-muted)"
              fontSize={11.5}
              fontFamily="var(--font-mono)"
            >
              Drag P(t) on the contour map or scrub t along z(t) on the right
            </text>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            <span>Path <MathTex tex="\mathbf{r}(t)" /> & <MathTex tex="z(t)" /></span>
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-secant)' }} />
            <span>Velocity <MathTex tex="\mathbf{r}'(t)" /></span>
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-tangent)' }} />
            <span>Gradient <MathTex tex="\nabla f" /> & <MathTex tex="dz/dt" /></span>
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-area)' }} />
            <span>Level contours <MathTex tex="f(x,y)=c" /></span>
          </span>
        </div>

        <div className="viz-controls-row">
          <label className="control-field" style={{ gridColumn: '1 / -1' }}>
            <div className="control-label-row">
              <span>Parameter <MathTex tex="t" /> along path <MathTex tex="\mathbf{r}(t)" /></span>
              <span className="mono-val">{`${formatNum(ev.t, 2)} rad (${formatNum(ev.t / Math.PI, 2)}π)`}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={0}
              max={T_MAX}
              step={0.02}
              value={ev.t}
              onChange={(e) => {
                setIsPlaying(false);
                setT(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </label>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Total Rate Splits Into Two Coordinate Channels</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Surface</span>
            <MathTex tex={ev.preset.fTex} />
          </div>
          <div className="readout-row">
            <span>Path</span>
            <MathTex tex={ev.preset.rTex} />
          </div>
          <div className="readout-row">
            <span>x-channel</span>
            <MathTex
              tex={String.raw`f_x \frac{dx}{dt} = (${formatNum(ev.fx, 2)})(${formatNum(ev.dxdt, 2)}) = ${formatNum(ev.xTerm, 2)}`}
            />
          </div>
          <div className="readout-row">
            <span>y-channel</span>
            <MathTex
              tex={String.raw`f_y \frac{dy}{dt} = (${formatNum(ev.fy, 2)})(${formatNum(ev.dydt, 2)}) = ${formatNum(ev.yTerm, 2)}`}
            />
          </div>
          <div className="readout-row">
            <span>Net rate</span>
            <MathTex
              tex={String.raw`\frac{dz}{dt} = \nabla f \cdot \mathbf{r}'(t) = ${formatNum(ev.dzdt, 3)}`}
            />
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

export default MultivariableChainRuleViz;
