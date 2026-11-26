import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import { buildPolylinePath, clamp, createPlotTransform, formatNum } from '../shared/plot';
import {
  DERIVATIVE_PRESETS,
  classifyPointBehavior,
  evaluateFunction,
  findCriticalPoints,
  getDerivativePreset,
  sampleDerivativeCurve,
  sampleFunctionCurve,
  type DerivativePresetId,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 560;
const PANEL_X = 16;
const PANEL_WIDTH = 768;
const TOP_PANEL_Y = 16;
const BOTTOM_PANEL_Y = 295;
const PANEL_HEIGHT = 249;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  preset: DerivativePresetId;
  x0: number;
  xMaxVisited: number;
  showGhost: boolean;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'extrema-zeros',
    title: '1. Predict zeros at peaks & valleys',
    description:
      'At x₀ ≈ −1.26, f(x) hits a peak where the tangent is flat (slope = 0), so f′(x) crosses zero right below. Drag P to the valley at +1.26 too.',
    preset: 'cubic',
    x0: -1.265,
    xMaxVisited: -1.265,
    showGhost: true,
  },
  {
    id: 'sine-cosine',
    title: '2. Watch sin(x) trace cos(x)',
    description:
      'Hide the ghost or press Sweep to watch 1.5 sin(x) draw 1.5 cos(x). Steepest upward crossings produce peaks in f′(x); crests produce zeros.',
    preset: 'sine',
    x0: 0,
    xMaxVisited: 0,
    showGhost: false,
  },
  {
    id: 'inflection-peak',
    title: '3. Inflection point = peak of f′(x)',
    description:
      'On the quartic wave at x₀ = −1, the curve switches from curving up to curving down—making the upward tilt steepest and f′(x) hit a local peak.',
    preset: 'quartic',
    x0: -1,
    xMaxVisited: 2.4,
    showGhost: true,
  },
];

export function DerivativeGrapherViz() {
  const uid = useId().replace(/:/g, '');
  const topClipId = `dg-top-${uid}`;
  const botClipId = `dg-bot-${uid}`;

  const [preset, setPreset] = useState<DerivativePresetId>('cubic');
  const [x0, setX0] = useState<number>(-1.265);
  const [xMaxVisited, setXMaxVisited] = useState<number>(-1.265);
  const [showGhost, setShowGhost] = useState<boolean>(true);
  const [activePromptId, setActivePromptId] = useState<string>('extrema-zeros');
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const animRef = useRef<number | null>(null);

  const presetMeta = getDerivativePreset(preset);
  const evalPt = evaluateFunction(preset, x0);
  const behavior = classifyPointBehavior(preset, x0);
  const criticalPts = useMemo(() => findCriticalPoints(preset), [preset]);

  const topTransform = useMemo(
    () => createPlotTransform(presetMeta.fBounds, PANEL_WIDTH, PANEL_HEIGHT),
    [presetMeta.fBounds],
  );
  const botTransform = useMemo(
    () => createPlotTransform(presetMeta.dfBounds, PANEL_WIDTH, PANEL_HEIGHT),
    [presetMeta.dfBounds],
  );

  useEffect(() => {
    return () => {
      if (animRef.current !== null) {
        cancelAnimationFrame(animRef.current);
      }
    };
  }, []);

  const stopSweep = () => {
    if (animRef.current !== null) {
      cancelAnimationFrame(animRef.current);
      animRef.current = null;
    }
    setIsPlaying(false);
  };

  const updateX = (nextX: number, expandVisited = true) => {
    const clamped = clamp(nextX, presetMeta.xMin, presetMeta.xMax);
    setX0(clamped);
    if (expandVisited) {
      setXMaxVisited((prev) => Math.max(prev, clamped));
    }
  };

  const handleTogglePlay = () => {
    if (isPlaying) {
      stopSweep();
      return;
    }
    stopSweep();
    const startX = x0 >= presetMeta.xMax - 0.08 ? presetMeta.xMin : x0;
    if (startX === presetMeta.xMin) {
      setXMaxVisited(presetMeta.xMin);
    }
    const endX = presetMeta.xMax;
    const span = endX - startX;
    const fullSpan = presetMeta.xMax - presetMeta.xMin;
    const durationMs = Math.max(600, (span / fullSpan) * 4200);
    const startTime = performance.now();
    setIsPlaying(true);

    const step = (now: number) => {
      const frac = clamp((now - startTime) / durationMs, 0, 1);
      const currentX = startX + span * frac;
      setX0(currentX);
      setXMaxVisited((prev) => Math.max(prev, currentX));
      if (frac < 1) {
        animRef.current = requestAnimationFrame(step);
      } else {
        animRef.current = null;
        setIsPlaying(false);
      }
    };

    animRef.current = requestAnimationFrame(step);
  };

  const selectPreset = (nextPreset: DerivativePresetId) => {
    stopSweep();
    const meta = getDerivativePreset(nextPreset);
    const initX = clamp(-1.2, meta.xMin, meta.xMax);
    setPreset(nextPreset);
    setX0(initX);
    setXMaxVisited(initX);
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    stopSweep();
    setPreset(prompt.preset);
    setX0(prompt.x0);
    setXMaxVisited(prompt.xMaxVisited);
    setShowGhost(prompt.showGhost);
    setActivePromptId(prompt.id);
  };

  const clientToWorldX = (clientX: number): number => {
    const svg = svgRef.current;
    if (!svg) return x0;
    const rect = svg.getBoundingClientRect();
    const svgX = ((clientX - rect.left) / rect.width) * SVG_WIDTH;
    const localX = clamp(svgX - PANEL_X, 0, PANEL_WIDTH);
    return topTransform.toWorldX(localX);
  };

  const handleSvgPointerDown = (event: React.PointerEvent<SVGSVGElement>) => {
    stopSweep();
    event.currentTarget.setPointerCapture(event.pointerId);
    setIsDragging(true);
    updateX(clientToWorldX(event.clientX));
  };

  const handleSvgPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!isDragging) return;
    updateX(clientToWorldX(event.clientX));
  };

  const handleSvgPointerUp = () => {
    setIsDragging(false);
  };

  // Curve paths
  const fPath = useMemo(() => {
    const pts = sampleFunctionCurve(preset, presetMeta.xMin, presetMeta.xMax, 220);
    return buildPolylinePath(pts, topTransform);
  }, [preset, presetMeta.xMin, presetMeta.xMax, topTransform]);

  const dfGhostPath = useMemo(() => {
    const pts = sampleDerivativeCurve(preset, presetMeta.xMin, presetMeta.xMax, 220);
    return buildPolylinePath(pts, botTransform);
  }, [preset, presetMeta.xMin, presetMeta.xMax, botTransform]);

  const dfTracedPath = useMemo(() => {
    const endX = clamp(xMaxVisited, presetMeta.xMin, presetMeta.xMax);
    if (endX <= presetMeta.xMin + 1e-4) return '';
    const pts = sampleDerivativeCurve(preset, presetMeta.xMin, endX, 200);
    return buildPolylinePath(pts, botTransform);
  }, [preset, presetMeta.xMin, presetMeta.xMax, xMaxVisited, botTransform]);

  // Current P and P' coordinates (panel-local and global SVG)
  const localPx = topTransform.toScreenX(x0);
  const localPy = topTransform.toScreenY(evalPt.y);
  const localDy = botTransform.toScreenY(evalPt.dy);

  const globalPx = PANEL_X + localPx;
  const globalPy = TOP_PANEL_Y + localPy;
  const globalDy = BOTTOM_PANEL_Y + localDy;

  // Tangent line segment around P on top panel
  const tanDx = 0.85;
  const tanX1 = x0 - tanDx;
  const tanY1 = evalPt.y - evalPt.dy * tanDx;
  const tanX2 = x0 + tanDx;
  const tanY2 = evalPt.y + evalPt.dy * tanDx;

  // Slope rise/run badge geometry
  const slopeRun = 0.55;
  const slopeRunX = x0 + slopeRun <= presetMeta.xMax ? x0 + slopeRun : x0 - slopeRun;
  const slopeDir = slopeRunX >= x0 ? 1 : -1;
  const slopeRiseY = evalPt.y + evalPt.dy * (slopeRunX - x0);

  const insightMessage = useMemo(() => {
    switch (behavior) {
      case 'local-max':
        return 'Peak on f(x): the tangent goes completely flat (slope = 0), so f′(x) crosses the axis from positive to negative.';
      case 'local-min':
        return 'Valley on f(x): the tangent goes flat (slope = 0), so f′(x) crosses the axis from negative to positive.';
      case 'inflection':
        return `Inflection point on f(x): curvature flips sign here, making the slope reach an extreme value f′(${formatNum(x0)}) = ${formatNum(evalPt.dy)}.`;
      case 'increasing':
        return `f(x) is climbing (tangent tilts up, slope = ${formatNum(evalPt.dy)} > 0), so the point on f′(x) sits above the axis.`;
      case 'decreasing':
        return `f(x) is falling (tangent tilts down, slope = ${formatNum(evalPt.dy)} < 0), so the point on f′(x) sits below the axis.`;
    }
  }, [behavior, evalPt.dy, x0]);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Choose function preset">
            {DERIVATIVE_PRESETS.map((item) => (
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
              onClick={handleTogglePlay}
            >
              {isPlaying ? 'Pause Sweep' : 'Sweep f′(x)'}
            </button>
            <button
              type="button"
              className={`btn btn-sm ${!showGhost ? 'is-selected' : ''}`}
              onClick={() => {
                setShowGhost((prev) => {
                  const next = !prev;
                  if (!next) {
                    setXMaxVisited(x0);
                  }
                  return next;
                });
              }}
              title="Hide full f′(x) curve so you can predict before sweeping"
            >
              {showGhost ? 'Hide Ghost f′' : 'Show Ghost f′'}
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                stopSweep();
                setX0(presetMeta.xMin);
                setXMaxVisited(presetMeta.xMin);
              }}
            >
              Clear Trace
            </button>
          </div>
        </div>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            style={{ aspectRatio: `${SVG_WIDTH} / ${SVG_HEIGHT}`, cursor: isDragging ? 'grabbing' : 'ew-resize' }}
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
            onPointerDown={handleSvgPointerDown}
            onPointerMove={handleSvgPointerMove}
            onPointerUp={handleSvgPointerUp}
            onPointerCancel={handleSvgPointerUp}
            aria-label="Dual stacked graphs of f(x) and its derivative f'(x)"
          >
            <defs>
              <clipPath id={topClipId}>
                <rect x={0} y={0} width={PANEL_WIDTH} height={PANEL_HEIGHT} rx={6} />
              </clipPath>
              <clipPath id={botClipId}>
                <rect x={0} y={0} width={PANEL_WIDTH} height={PANEL_HEIGHT} rx={6} />
              </clipPath>
            </defs>

            {/* Top Panel: f(x) */}
            <g transform={`translate(${PANEL_X}, ${TOP_PANEL_Y})`}>
              <rect
                x={0}
                y={0}
                width={PANEL_WIDTH}
                height={PANEL_HEIGHT}
                rx={6}
                fill="var(--math-canvas-bg)"
                stroke="var(--math-grid-major)"
                strokeWidth={1.2}
              />
              <g clipPath={`url(#${topClipId})`}>
                <PlotGrid transform={topTransform} xLabel="x" yLabel="f(x)" />

                {/* Critical point alignment dots on top curve */}
                {criticalPts.map((cx) => {
                  const revealed = showGhost || xMaxVisited >= cx - 0.02;
                  if (!revealed) return null;
                  const cy = evaluateFunction(preset, cx).y;
                  return (
                    <circle
                      key={`crit-top-${cx}`}
                      cx={topTransform.toScreenX(cx)}
                      cy={topTransform.toScreenY(cy)}
                      r={4.5}
                      fill="var(--math-canvas-bg)"
                      stroke="var(--math-handle-q)"
                      strokeWidth={2.2}
                    />
                  );
                })}

                {/* Main f(x) curve */}
                <path
                  d={fPath}
                  fill="none"
                  stroke="var(--math-curve)"
                  strokeWidth="var(--math-curve-width)"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  style={{ filter: 'var(--math-glow)' }}
                />

                {/* Slope rise/run visual hint */}
                {Math.abs(evalPt.dy) > 0.12 && (
                  <g opacity={0.85}>
                    <polygon
                      points={`${localPx},${localPy} ${topTransform.toScreenX(slopeRunX)},${localPy} ${topTransform.toScreenX(slopeRunX)},${topTransform.toScreenY(slopeRiseY)}`}
                      fill="var(--math-delta-fill)"
                    />
                    <polyline
                      points={`${localPx},${localPy} ${topTransform.toScreenX(slopeRunX)},${localPy} ${topTransform.toScreenX(slopeRunX)},${topTransform.toScreenY(slopeRiseY)}`}
                      fill="none"
                      stroke="var(--math-tangent)"
                      strokeWidth={1.2}
                      strokeDasharray="3 3"
                    />
                    <rect
                      x={(localPx + topTransform.toScreenX(slopeRunX)) / 2 - 31}
                      y={localPy + (evalPt.dy * slopeDir >= 0 ? 3 : -17)}
                      width={62}
                      height={15}
                      rx={4}
                      fill="var(--math-callout-bg)"
                    />
                    <text
                      x={(localPx + topTransform.toScreenX(slopeRunX)) / 2}
                      y={localPy + (evalPt.dy * slopeDir >= 0 ? 14 : -6)}
                      textAnchor="middle"
                      fontSize="10.5"
                      fontFamily="var(--font-mono)"
                      fill="var(--math-tangent)"
                    >
                      run {formatNum(slopeRun * slopeDir, 2)}
                    </text>
                  </g>
                )}

                {/* Tangent segment at P */}
                <line
                  x1={topTransform.toScreenX(tanX1)}
                  y1={topTransform.toScreenY(tanY1)}
                  x2={topTransform.toScreenX(tanX2)}
                  y2={topTransform.toScreenY(tanY2)}
                  stroke="var(--math-tangent)"
                  strokeWidth={2.6}
                  strokeLinecap="round"
                />
              </g>
            </g>

            {/* Bottom Panel: f'(x) */}
            <g transform={`translate(${PANEL_X}, ${BOTTOM_PANEL_Y})`}>
              <rect
                x={0}
                y={0}
                width={PANEL_WIDTH}
                height={PANEL_HEIGHT}
                rx={6}
                fill="var(--math-canvas-bg)"
                stroke="var(--math-grid-major)"
                strokeWidth={1.2}
              />
              <g clipPath={`url(#${botClipId})`}>
                <PlotGrid transform={botTransform} xLabel="x" yLabel="f′(x)" />

                {/* Optional ghost f'(x) curve */}
                {showGhost && (
                  <path
                    d={dfGhostPath}
                    fill="none"
                    stroke="var(--math-tangent)"
                    strokeWidth={2}
                    strokeDasharray="6 5"
                    opacity={0.32}
                  />
                )}

                {/* Progressively revealed f'(x) trace */}
                {dfTracedPath && (
                  <path
                    d={dfTracedPath}
                    fill="none"
                    stroke="var(--math-tangent)"
                    strokeWidth={3}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}

                {/* Zero-crossing dots where f'(x) = 0 */}
                {criticalPts.map((cx) => {
                  const revealed = showGhost || xMaxVisited >= cx - 0.02;
                  if (!revealed) return null;
                  const sx = botTransform.toScreenX(cx);
                  const sy = botTransform.toScreenY(0);
                  const active = Math.abs(x0 - cx) < 0.08;
                  return (
                    <g key={`zero-${cx}`}>
                      <circle
                        cx={sx}
                        cy={sy}
                        r={active ? 7 : 5}
                        fill="var(--math-handle-q)"
                        stroke="var(--math-handle-ring)"
                        strokeWidth={2}
                      />
                      {active && (
                        <g transform={`translate(${clamp(sx - 34, 8, PANEL_WIDTH - 76)}, ${sy - 30})`}>
                          <rect
                            width={68}
                            height={20}
                            rx={5}
                            fill="var(--math-callout-bg)"
                            stroke="var(--math-handle-q)"
                            strokeWidth={1.2}
                          />
                          <text
                            x={34}
                            y={14}
                            textAnchor="middle"
                            fontSize="11"
                            fontWeight="700"
                            fontFamily="var(--font-mono)"
                            fill="var(--math-secant)"
                          >
                            f′ = 0
                          </text>
                        </g>
                      )}
                    </g>
                  );
                })}
              </g>
            </g>

            {/* Vertical alignment dashed lines from extrema to zero-crossings */}
            {criticalPts.map((cx) => {
              const revealed = showGhost || xMaxVisited >= cx - 0.02;
              if (!revealed) return null;
              const gx = PANEL_X + topTransform.toScreenX(cx);
              const gyTop = TOP_PANEL_Y + topTransform.toScreenY(evaluateFunction(preset, cx).y);
              const gyBot = BOTTOM_PANEL_Y + botTransform.toScreenY(0);
              return (
                <line
                  key={`align-${cx}`}
                  x1={gx}
                  y1={gyTop}
                  x2={gx}
                  y2={gyBot}
                  stroke="var(--math-delta-stroke)"
                  strokeWidth={1.2}
                  strokeDasharray="3 4"
                  opacity={0.75}
                />
              );
            })}

            {/* Divider strip between panels */}
            <g transform={`translate(${PANEL_X + 8}, 271)`}>
              <rect
                x={0}
                y={0}
                width={235}
                height={18}
                rx={4}
                fill="var(--bg-subtle)"
              />
              <text
                x={8}
                y={13}
                fontSize="11"
                fontWeight="700"
                fontFamily="var(--font-mono)"
                fill="var(--math-tangent)"
              >
                {showGhost ? 'f′(x) Slope Plot (Traced + Ghost)' : 'Prediction Mode: Ghost f′ Hidden'}
              </text>
            </g>

            {/* Live vertical guide dropping from P to (x0, f'(x0)) */}
            <line
              x1={globalPx}
              y1={TOP_PANEL_Y}
              x2={globalPx}
              y2={BOTTOM_PANEL_Y + PANEL_HEIGHT}
              stroke="var(--math-axis)"
              strokeWidth={1.1}
              strokeDasharray="4 4"
              opacity={0.45}
            />
            <line
              x1={globalPx}
              y1={globalPy}
              x2={globalPx}
              y2={globalDy}
              stroke="var(--math-tangent)"
              strokeWidth={1.8}
              strokeDasharray="5 4"
              opacity={0.85}
            />

            {/* Plotted point (x0, f'(x0)) in bottom panel */}
            <g>
              <circle
                cx={globalPx}
                cy={globalDy}
                r={7.5}
                fill="var(--math-tangent)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2.4}
              />
              <rect
                x={clamp(globalPx + 10, PANEL_X + 6, SVG_WIDTH - 122)}
                y={clamp(globalDy - 12, BOTTOM_PANEL_Y + 6, BOTTOM_PANEL_Y + PANEL_HEIGHT - 28)}
                width={106}
                height={22}
                rx={5}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={clamp(globalPx + 10, PANEL_X + 6, SVG_WIDTH - 122) + 53}
                y={clamp(globalDy - 12, BOTTOM_PANEL_Y + 6, BOTTOM_PANEL_Y + PANEL_HEIGHT - 28) + 15}
                textAnchor="middle"
                fontSize="11"
                fontWeight="700"
                fontFamily="var(--font-mono)"
                fill="var(--math-tangent)"
              >
                f′ = {formatNum(evalPt.dy, 2)}
              </text>
            </g>

            {/* Draggable handle P on top panel */}
            <g
              role="slider"
              aria-label="Drag point P along f(x)"
              aria-valuenow={Number(x0.toFixed(2))}
              style={{ cursor: isDragging ? 'grabbing' : 'grab' }}
            >
              <circle cx={globalPx} cy={globalPy} r={22} fill="transparent" />
              <circle
                cx={globalPx}
                cy={globalPy}
                r={9}
                fill="var(--math-handle-p)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2.6}
              />
              <rect
                x={clamp(globalPx + 12, PANEL_X + 6, SVG_WIDTH - 118)}
                y={clamp(globalPy - 28, TOP_PANEL_Y + 6, TOP_PANEL_Y + PANEL_HEIGHT - 26)}
                width={102}
                height={22}
                rx={5}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={clamp(globalPx + 12, PANEL_X + 6, SVG_WIDTH - 118) + 51}
                y={clamp(globalPy - 28, TOP_PANEL_Y + 6, TOP_PANEL_Y + PANEL_HEIGHT - 26) + 15}
                textAnchor="middle"
                fontSize="11"
                fontWeight="700"
                fontFamily="var(--font-mono)"
                fill="var(--math-curve)"
              >
                P ({formatNum(x0, 2)}, {formatNum(evalPt.y, 2)})
              </text>
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            <MathTex tex={presetMeta.formulaTex} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-tangent)' }} />
            Tangent slope &amp; <MathTex tex={presetMeta.derivativeTex} />
          </span>
          <span className="legend-item">
            <span
              className="legend-swatch"
              style={{
                width: 10,
                height: 10,
                borderRadius: '999px',
                background: 'var(--math-handle-q)',
              }}
            />
            Extrema / zeros (<MathTex tex={String.raw`f'(x)=0`} />)
          </span>
        </div>

        <div className="viz-controls-row" style={{ gridTemplateColumns: '2fr 1fr' }}>
          <label className="control-field">
            <div className="control-label-row">
              <span>Slide x₀ across domain</span>
              <span className="mono-val">{formatNum(x0, 2)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={presetMeta.xMin}
              max={presetMeta.xMax}
              step={0.02}
              value={x0}
              onChange={(e) => {
                stopSweep();
                updateX(Number(e.target.value));
              }}
            />
          </label>

          <div className="control-field">
            <div className="control-label-row">
              <span>Sweep progress</span>
              <span className="mono-val">
                {Math.round(((xMaxVisited - presetMeta.xMin) / (presetMeta.xMax - presetMeta.xMin)) * 100)}%
              </span>
            </div>
            <div className="zoom-presets">
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  stopSweep();
                  setXMaxVisited(presetMeta.xMax);
                }}
              >
                Reveal All
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  stopSweep();
                  setX0(0);
                  setXMaxVisited((prev) => Math.max(prev, 0));
                }}
              >
                Jump x = 0
              </button>
            </div>
          </div>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Slope Becomes Height</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Position on curve</span>
            <MathTex tex={String.raw`f(${formatNum(x0, 2)}) = ${formatNum(evalPt.y, 3)}`} />
          </div>
          <div className="readout-row">
            <span>Tangent slope = height below</span>
            <MathTex tex={String.raw`f'(${formatNum(x0, 2)}) = ${formatNum(evalPt.dy, 3)}`} />
          </div>
          <div className="readout-row">
            <span>Concavity (slope of f′)</span>
            <MathTex tex={String.raw`f''(${formatNum(x0, 2)}) = ${formatNum(evalPt.ddy, 3)}`} />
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

export default DerivativeGrapherViz;
