import { useEffect, useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import {
  CURVE_PRESETS,
  chooseGridStep,
  computeViewport,
  evaluateCurve,
  formatTick,
  getCurvePreset,
  sampleCurvePoints,
  secantSlope,
  type CurvePresetId,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  preset: CurvePresetId;
  x0: number;
  h: number;
  zoom: number;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'pivot',
    title: '1. Pivot the secant into the tangent',
    description: 'Drag amber handle Q toward P (or press Animate h → 0). Notice how Δy/Δx settles toward one exact slope.',
    preset: 'cubic',
    x0: 1.15,
    h: 1.1,
    zoom: 1,
  },
  {
    id: 'local-linearity',
    title: '2. Zoom into local linearity',
    description: 'At 28× magnification around P, the curved sine wave flattens until it is nearly indistinguishable from its tangent line.',
    preset: 'sine',
    x0: 0.7,
    h: 0.32,
    zoom: 28,
  },
  {
    id: 'corner',
    title: '3. Break the tangent at a sharp corner',
    description: 'Drag Q across x = 0 on f(x) = |x|. The secant slope snaps between −1 and +1, and zooming in never smooths the crease.',
    preset: 'corner',
    x0: 0,
    h: 0.75,
    zoom: 12,
  },
];

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function formatNum(value: number, digits = 2): string {
  const fixed = value.toFixed(digits);
  return Object.is(Number(fixed), -0) ? (0).toFixed(digits) : fixed;
}

export function SecantToTangentViz() {
  const [preset, setPreset] = useState<CurvePresetId>('cubic');
  const [x0, setX0] = useState<number>(1.15);
  const [h, setH] = useState<number>(1.1);
  const [zoom, setZoom] = useState<number>(1);
  const [activePromptId, setActivePromptId] = useState<string>('pivot');
  const [dragging, setDragging] = useState<'p' | 'q' | null>(null);
  const [isAnimating, setIsAnimating] = useState<boolean>(false);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const animFrameRef = useRef<number | null>(null);

  const curveMeta = getCurvePreset(preset);
  const pEval = evaluateCurve(preset, x0);
  const qX = x0 + h;
  const qEval = evaluateCurve(preset, qX);
  const mSec = secantSlope(preset, x0, h);
  const deltaY = qEval.y - pEval.y;

  const viewport = useMemo(
    () => computeViewport(x0, pEval.y, zoom),
    [x0, pEval.y, zoom],
  );

  const toScreenX = (wx: number) =>
    ((wx - viewport.xMin) / (viewport.xMax - viewport.xMin)) * SVG_WIDTH;
  const toScreenY = (wy: number) =>
    SVG_HEIGHT - ((wy - viewport.yMin) / (viewport.yMax - viewport.yMin)) * SVG_HEIGHT;

  const toWorldX = (clientX: number): number => {
    const svg = svgRef.current;
    if (!svg) return x0;
    const rect = svg.getBoundingClientRect();
    const frac = clamp((clientX - rect.left) / rect.width, 0, 1);
    return viewport.xMin + frac * (viewport.xMax - viewport.xMin);
  };

  useEffect(() => {
    return () => {
      if (animFrameRef.current !== null) {
        cancelAnimationFrame(animFrameRef.current);
      }
    };
  }, []);

  const stopAnimation = () => {
    if (animFrameRef.current !== null) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
    setIsAnimating(false);
  };

  const handleAnimateToZero = () => {
    stopAnimation();
    const startH = Math.abs(h) < 0.04 ? 1.15 : h;
    const targetH = startH >= 0 ? 0.008 : -0.008;
    const durationMs = 1500;
    const startTime = performance.now();
    setIsAnimating(true);

    const step = (now: number) => {
      const t = clamp((now - startTime) / durationMs, 0, 1);
      // Ease out cubic so the final approach to P feels deliberate and clear
      const eased = 1 - Math.pow(1 - t, 3);
      setH(startH + (targetH - startH) * eased);
      if (t < 1) {
        animFrameRef.current = requestAnimationFrame(step);
      } else {
        animFrameRef.current = null;
        setIsAnimating(false);
      }
    };

    animFrameRef.current = requestAnimationFrame(step);
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    stopAnimation();
    setPreset(prompt.preset);
    setX0(prompt.x0);
    setH(prompt.h);
    setZoom(prompt.zoom);
    setActivePromptId(prompt.id);
  };

  const handlePointerDown = (which: 'p' | 'q') => (event: React.PointerEvent<SVGGElement>) => {
    event.stopPropagation();
    stopAnimation();
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(which);
  };

  const handleSvgPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging) return;
    const wx = toWorldX(event.clientX);
    if (dragging === 'p') {
      const nextX0 = clamp(wx, -2.8, 2.8);
      // Snap gently to 0 when on the corner preset so students can land cleanly on the vertex
      setX0(preset === 'corner' && Math.abs(nextX0) < 0.08 ? 0 : nextX0);
    } else {
      const nextH = clamp(wx - x0, -2.5, 2.5);
      setH(Math.abs(nextH) < 0.005 ? (nextH >= 0 ? 0.005 : -0.005) : nextH);
    }
  };

  const handleSvgPointerUp = () => {
    setDragging(null);
  };

  // Build curve polyline
  const curvePoints = useMemo(
    () => sampleCurvePoints(preset, viewport.xMin, viewport.xMax, 200),
    [preset, viewport.xMin, viewport.xMax],
  );
  const curvePath = useMemo(() => {
    return curvePoints
      .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${toScreenX(pt.x).toFixed(2)} ${toScreenY(pt.y).toFixed(2)}`)
      .join(' ');
  }, [curvePoints, viewport]);

  // Grid ticks
  const xStep = chooseGridStep(viewport.xMax - viewport.xMin);
  const yStep = chooseGridStep(viewport.yMax - viewport.yMin);

  const xTicks: number[] = [];
  for (let x = Math.ceil(viewport.xMin / xStep) * xStep; x <= viewport.xMax; x += xStep) {
    xTicks.push(x);
  }
  const yTicks: number[] = [];
  for (let y = Math.ceil(viewport.yMin / yStep) * yStep; y <= viewport.yMax; y += yStep) {
    yTicks.push(y);
  }

  // Line endpoints across viewport
  const lineEndpoints = (px: number, py: number, slope: number) => {
    const x1 = viewport.xMin - 0.5;
    const x2 = viewport.xMax + 0.5;
    return {
      x1: toScreenX(x1),
      y1: toScreenY(py + slope * (x1 - px)),
      x2: toScreenX(x2),
      y2: toScreenY(py + slope * (x2 - px)),
    };
  };

  const tangentLine =
    pEval.derivative !== null ? lineEndpoints(x0, pEval.y, pEval.derivative) : null;
  const secantLine = mSec !== null ? lineEndpoints(x0, pEval.y, mSec) : null;

  const pSx = toScreenX(x0);
  const pSy = toScreenY(pEval.y);
  const qSx = toScreenX(qX);
  const qSy = toScreenY(qEval.y);

  const axisXVisible = viewport.yMin <= 0 && viewport.yMax >= 0;
  const axisYVisible = viewport.xMin <= 0 && viewport.xMax >= 0;
  const axisYScreen = clamp(toScreenY(0), 18, SVG_HEIGHT - 18);
  const axisXScreen = clamp(toScreenX(0), 28, SVG_WIDTH - 18);

  const intuitionMessage = useMemo(() => {
    if (pEval.derivative === null) {
      return `At x₀ = 0 on |x|, the left slope (−1) and right slope (+1) disagree. No single tangent line exists—even at ${zoom}× zoom.`;
    }
    if (zoom >= 15) {
      return `At ${zoom}× magnification, the curve looks nearly straight. That is what differentiability means: local linearity!`;
    }
    if (mSec !== null && Math.abs(mSec - pEval.derivative) < 0.05) {
      return 'Q is right next to P: the secant slope and tangent slope nearly match!';
    }
    return 'Drag P along the curve, or drag Q closer to P to watch the secant line pivot into the tangent line.';
  }, [pEval.derivative, zoom, mSec]);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Choose a function curve">
            {CURVE_PRESETS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`btn btn-sm ${preset === item.id ? 'is-selected' : ''}`}
                onClick={() => {
                  stopAnimation();
                  setPreset(item.id);
                  if (item.id === 'corner') {
                    setX0(0);
                    setH(0.75);
                  }
                }}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={handleAnimateToZero}
              disabled={isAnimating}
            >
              {isAnimating ? 'Approaching P…' : 'Animate h → 0'}
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                stopAnimation();
                setZoom(1);
                setH(1.1);
                setX0(preset === 'corner' ? 0 : 1.15);
              }}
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
            onPointerMove={handleSvgPointerMove}
            onPointerUp={handleSvgPointerUp}
            onPointerCancel={handleSvgPointerUp}
            aria-label="Interactive secant line to tangent line graph"
          >
            {/* Grid */}
            <g>
              {xTicks.map((tx) => {
                const sx = toScreenX(tx);
                return (
                  <g key={`x-${tx.toFixed(5)}`}>
                    <line
                      x1={sx}
                      y1={0}
                      x2={sx}
                      y2={SVG_HEIGHT}
                      stroke="var(--math-grid-major)"
                      strokeWidth={1}
                    />
                    <text
                      x={sx + 4}
                      y={axisYScreen - 6}
                      fill="var(--math-axis-label)"
                      fontSize="11"
                      fontFamily="var(--font-mono)"
                    >
                      {formatTick(tx, xStep)}
                    </text>
                  </g>
                );
              })}

              {yTicks.map((ty) => {
                const sy = toScreenY(ty);
                return (
                  <g key={`y-${ty.toFixed(5)}`}>
                    <line
                      x1={0}
                      y1={sy}
                      x2={SVG_WIDTH}
                      y2={sy}
                      stroke="var(--math-grid-major)"
                      strokeWidth={1}
                    />
                    {Math.abs(ty) > yStep * 1e-4 && (
                      <text
                        x={axisXScreen + 6}
                        y={sy - 4}
                        fill="var(--math-axis-label)"
                        fontSize="11"
                        fontFamily="var(--font-mono)"
                      >
                        {formatTick(ty, yStep)}
                      </text>
                    )}
                  </g>
                );
              })}
            </g>

            {/* Axes */}
            {axisXVisible && (
              <line
                x1={0}
                y1={toScreenY(0)}
                x2={SVG_WIDTH}
                y2={toScreenY(0)}
                stroke="var(--math-axis)"
                strokeWidth={1.6}
              />
            )}
            {axisYVisible && (
              <line
                x1={toScreenX(0)}
                y1={0}
                x2={toScreenX(0)}
                y2={SVG_HEIGHT}
                stroke="var(--math-axis)"
                strokeWidth={1.6}
              />
            )}

            {/* Rise / Run right triangle between P and Q */}
            {Math.abs(h) >= 0.015 && (
              <g>
                <polygon
                  points={`${pSx},${pSy} ${qSx},${pSy} ${qSx},${qSy}`}
                  fill="var(--math-delta-fill)"
                />
                <polyline
                  points={`${pSx},${pSy} ${qSx},${pSy} ${qSx},${qSy}`}
                  fill="none"
                  stroke="var(--math-delta-stroke)"
                  strokeWidth={1.5}
                  strokeDasharray="4 4"
                />
                <text
                  x={(pSx + qSx) / 2}
                  y={pSy + (deltaY >= 0 ? 16 : -8)}
                  textAnchor="middle"
                  fill="var(--math-secant)"
                  fontSize="12"
                  fontWeight="600"
                  fontFamily="var(--font-mono)"
                >
                  Δx = {formatNum(h)}
                </text>
                <text
                  x={qSx + (h >= 0 ? 8 : -8)}
                  y={(pSy + qSy) / 2}
                  textAnchor={h >= 0 ? 'start' : 'end'}
                  fill="var(--math-secant)"
                  fontSize="12"
                  fontWeight="600"
                  fontFamily="var(--font-mono)"
                >
                  Δy = {formatNum(deltaY)}
                </text>
              </g>
            )}

            {/* True tangent line */}
            {tangentLine && (
              <line
                x1={tangentLine.x1}
                y1={tangentLine.y1}
                x2={tangentLine.x2}
                y2={tangentLine.y2}
                stroke="var(--math-tangent)"
                strokeWidth={2.4}
                opacity={0.9}
              />
            )}

            {/* Secant line through P and Q */}
            {secantLine && (
              <line
                x1={secantLine.x1}
                y1={secantLine.y1}
                x2={secantLine.x2}
                y2={secantLine.y2}
                stroke="var(--math-secant)"
                strokeWidth={2.4}
                strokeDasharray="8 5"
              />
            )}

            {/* Main function curve */}
            <path
              d={curvePath}
              fill="none"
              stroke="var(--math-curve)"
              strokeWidth="var(--math-curve-width)"
              strokeLinecap="round"
              strokeLinejoin="round"
              style={{ filter: 'var(--math-glow)' }}
            />

            {/* Draggable Q handle */}
            <g
              onPointerDown={handlePointerDown('q')}
              style={{ cursor: dragging === 'q' ? 'grabbing' : 'grab' }}
              role="slider"
              aria-label="Drag point Q to change h"
              aria-valuenow={Number(qX.toFixed(2))}
            >
              <circle cx={qSx} cy={qSy} r={20} fill="transparent" />
              <circle
                cx={qSx}
                cy={qSy}
                r={8.5}
                fill="var(--math-handle-q)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2.5}
              />
              <rect
                x={qSx + 11}
                y={qSy - 26}
                width={24}
                height={20}
                rx={5}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={qSx + 23}
                y={qSy - 12}
                textAnchor="middle"
                fontSize="12"
                fontWeight="700"
                fill="var(--math-secant)"
                fontFamily="var(--font-mono)"
              >
                Q
              </text>
            </g>

            {/* Draggable P anchor handle */}
            <g
              onPointerDown={handlePointerDown('p')}
              style={{ cursor: dragging === 'p' ? 'grabbing' : 'grab' }}
              role="slider"
              aria-label="Drag anchor point P along the curve"
              aria-valuenow={Number(x0.toFixed(2))}
            >
              <circle cx={pSx} cy={pSy} r={22} fill="transparent" />
              <circle
                cx={pSx}
                cy={pSy}
                r={9.5}
                fill="var(--math-handle-p)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2.8}
              />
              <rect
                x={pSx - 34}
                y={pSy - 28}
                width={24}
                height={20}
                rx={5}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={pSx - 22}
                y={pSy - 14}
                textAnchor="middle"
                fontSize="12"
                fontWeight="700"
                fill="var(--math-curve)"
                fontFamily="var(--font-mono)"
              >
                P
              </text>
            </g>

            {/* Non-differentiable corner callout */}
            {pEval.derivative === null && (
              <g transform={`translate(${SVG_WIDTH - 245}, 18)`}>
                <rect
                  width={227}
                  height={48}
                  rx={8}
                  fill="var(--math-callout-bg)"
                  stroke="var(--math-tangent)"
                  strokeWidth={1.5}
                />
                <text
                  x={12}
                  y={20}
                  fontSize="12"
                  fontWeight="700"
                  fill="var(--math-tangent)"
                >
                  Corner at x = 0: no tangent!
                </text>
                <text
                  x={12}
                  y={37}
                  fontSize="11"
                  fill="var(--text-secondary)"
                  fontFamily="var(--font-mono)"
                >
                  left slope −1 ≠ right slope +1
                </text>
              </g>
            )}
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            <MathTex tex={curveMeta.formulaTex} />
          </span>
          <span className="legend-item">
            <span
              className="legend-swatch"
              style={{
                background: 'repeating-linear-gradient(90deg, var(--math-secant) 0 5px, transparent 5px 8px)',
              }}
            />
            Secant through P &amp; Q
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-tangent)' }} />
            Tangent at P
          </span>
        </div>

        <div className="viz-controls-row">
          <label className="control-field">
            <div className="control-label-row">
              <span>Anchor x₀ (Point P)</span>
              <span className="mono-val">{formatNum(x0)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={-2.6}
              max={2.6}
              step={0.05}
              value={x0}
              onChange={(e) => {
                stopAnimation();
                setX0(Number(e.target.value));
              }}
            />
          </label>

          <label className="control-field">
            <div className="control-label-row">
              <span>Step h (Point Q)</span>
              <span className="mono-val">{formatNum(h, 3)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={-2.0}
              max={2.0}
              step={0.01}
              value={h}
              onChange={(e) => {
                stopAnimation();
                const val = Number(e.target.value);
                setH(Math.abs(val) < 0.005 ? 0.005 : val);
              }}
            />
          </label>

          <div className="control-field">
            <div className="control-label-row">
              <span>Local Linearity Zoom</span>
              <span className="mono-val">{zoom}×</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={1}
              max={40}
              step={1}
              value={zoom}
              onChange={(e) => setZoom(Number(e.target.value))}
            />
            <div className="zoom-presets">
              {[1, 10, 35].map((z) => (
                <button
                  key={z}
                  type="button"
                  className={`btn btn-sm ${zoom === z ? 'is-selected' : ''}`}
                  onClick={() => setZoom(z)}
                >
                  {z}×
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Explore -> Notice -> Connect Panel */}
      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Why the Derivative Works</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Secant slope</span>
            <MathTex
              tex={
                mSec !== null
                  ? String.raw`\frac{\Delta y}{\Delta x} = \frac{${formatNum(deltaY, 3)}}{${formatNum(h, 3)}} = ${formatNum(mSec, 3)}`
                  : String.raw`\frac{\Delta y}{\Delta x} \text{ (at } h = 0\text{)}`
              }
            />
          </div>
          <div className="readout-row">
            <span>Tangent slope at P</span>
            <MathTex
              tex={
                pEval.derivative !== null
                  ? String.raw`f'(${formatNum(x0)}) = ${formatNum(pEval.derivative, 3)}`
                  : String.raw`f'(0) \text{ does not exist}`
              }
            />
          </div>
          <div className="readout-row">
            <span>Slope gap</span>
            <span className="mono-val">
              {pEval.derivative !== null && mSec !== null
                ? `|m_sec − f′| = ${formatNum(Math.abs(mSec - pEval.derivative), 4)}`
                : 'left −1 vs right +1'}
            </span>
          </div>
        </div>

        <div className="insight-callout">{intuitionMessage}</div>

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

export default SecantToTangentViz;
