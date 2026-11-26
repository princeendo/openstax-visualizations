import { useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import { buildPolylinePath, clamp, createPlotTransform, formatNum } from '../shared/plot';
import {
  ARC_LENGTH_PRESETS,
  computeArcLengthSummary,
  evaluateArcFunction,
  getArcLengthPreset,
  sampleArcCurve,
  type ArcLengthPresetId,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;
const PLOT_HEIGHT = 390;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  preset: ArcLengthPresetId;
  a: number;
  b: number;
  n: number;
  k: number;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'underestimate',
    title: '1. Why n = 2 underestimates curved paths',
    description:
      'Straight chords cut directly across bends—and for sine at n = 2, the chord almost skips the whole wave! Raise n to force chords onto the curve.',
    preset: 'sine',
    a: -2.4,
    b: 2.4,
    n: 2,
    k: 1,
  },
  {
    id: 'semicircle-pi',
    title: '2. Semicircle converges to 2π',
    description:
      'A semicircle of radius 2 has exact length 2π ≈ 6.2832. At n = 24, the unbent polygonal ruler nearly matches the exact bar.',
    preset: 'semicircle',
    a: -2.0,
    b: 2.0,
    n: 24,
    k: 12,
  },
  {
    id: 'pythagorean-chord',
    title: '3. Inspect the Pythagorean hypotenuse on chord k',
    description:
      'Drag or click chord k = 5 on the steep right wall of 0.5x²: its length Δs = √(Δx² + Δy²) comes straight from the Pythagorean triangle.',
    preset: 'parabola',
    a: -2.2,
    b: 2.2,
    n: 6,
    k: 5,
  },
];

export function ArcLengthPolygonalViz() {
  const [preset, setPreset] = useState<ArcLengthPresetId>('sine');
  const [a, setA] = useState<number>(-2.4);
  const [b, setB] = useState<number>(2.4);
  const [n, setN] = useState<number>(8);
  const [selectedK, setSelectedK] = useState<number>(3);
  const [dragging, setDragging] = useState<'a' | 'b' | 'chord' | null>(null);
  const [activePromptId, setActivePromptId] = useState<string>('');

  const svgRef = useRef<SVGSVGElement | null>(null);
  const presetMeta = getArcLengthPreset(preset);

  const transform = useMemo(
    () => createPlotTransform(presetMeta.viewport, SVG_WIDTH, PLOT_HEIGHT),
    [presetMeta.viewport],
  );

  const curvePoints = useMemo(
    () =>
      sampleArcCurve(
        preset,
        presetMeta.viewport.xMin,
        presetMeta.viewport.xMax,
        240,
      ),
    [preset, presetMeta.viewport.xMin, presetMeta.viewport.xMax],
  );

  const curvePath = useMemo(
    () => buildPolylinePath(curvePoints, transform),
    [curvePoints, transform],
  );

  const summary = useMemo(
    () => computeArcLengthSummary(preset, a, b, n),
    [preset, a, b, n],
  );

  const clampedK = clamp(selectedK, 1, summary.segments.length);
  const activeSeg = summary.segments[clampedK - 1] ?? summary.segments[0];

  const toSvgCoords = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { sx: 0, sy: 0 };
    const rect = svg.getBoundingClientRect();
    return {
      sx: clamp(((clientX - rect.left) / rect.width) * SVG_WIDTH, 0, SVG_WIDTH),
      sy: clamp(((clientY - rect.top) / rect.height) * SVG_HEIGHT, 0, SVG_HEIGHT),
    };
  };

  const selectChordNearWorldX = (wx: number) => {
    if (b <= a) return;
    const ratio = clamp((wx - a) / (b - a), 0, 0.999999);
    const nextK = clamp(Math.floor(ratio * n) + 1, 1, n);
    setSelectedK(nextK);
  };

  const handleHandlePointerDown =
    (which: 'a' | 'b' | 'chord') => (event: React.PointerEvent<SVGGElement>) => {
      event.stopPropagation();
      event.currentTarget.setPointerCapture(event.pointerId);
      setDragging(which);
    };

  const handleSvgPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging) return;
    const { sx } = toSvgCoords(event.clientX, event.clientY);
    const wx = transform.toWorldX(sx);
    setActivePromptId('');

    if (dragging === 'a') {
      setA(clamp(wx, presetMeta.domainMin, b - 0.3));
    } else if (dragging === 'b') {
      setB(clamp(wx, a + 0.3, presetMeta.domainMax));
    } else if (dragging === 'chord') {
      selectChordNearWorldX(wx);
    }
  };

  const handleSvgPointerUp = () => {
    setDragging(null);
  };

  const selectPreset = (nextId: ArcLengthPresetId) => {
    const meta = getArcLengthPreset(nextId);
    setPreset(nextId);
    setA(meta.defaultA);
    setB(meta.defaultB);
    setSelectedK(clamp(selectedK, 1, n));
    setActivePromptId('');
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setPreset(prompt.preset);
    setA(prompt.a);
    setB(prompt.b);
    setN(prompt.n);
    setSelectedK(prompt.k);
    setActivePromptId(prompt.id);
  };

  const yZeroScreen = clamp(transform.toScreenY(0), 26, PLOT_HEIGHT - 24);
  const aSx = transform.toScreenX(a);
  const bSx = transform.toScreenX(b);
  const aCurveSy = transform.toScreenY(evaluateArcFunction(preset, a));
  const bCurveSy = transform.toScreenY(evaluateArcFunction(preset, b));
  const handlesClose = Math.abs(bSx - aSx) < 92;

  // Geometry for highlighted chord k Pythagorean triangle
  const segX0 = transform.toScreenX(activeSeg.x0);
  const segY0 = transform.toScreenY(activeSeg.y0);
  const segX1 = transform.toScreenX(activeSeg.x1);
  const segY1 = transform.toScreenY(activeSeg.y1);
  const segMidX = (segX0 + segX1) / 2;
  const segMidY = (segY0 + segY1) / 2;
  // Right-angle corner at (segX1, segY0)
  const cornerX = segX1;
  const cornerY = segY0;

  // Callout box placement for chord k
  const calloutW = 196;
  const calloutH = 48;
  const calloutX = clamp(
    segMidX + (segMidX > SVG_WIDTH * 0.62 ? -calloutW - 16 : 16),
    12,
    SVG_WIDTH - calloutW - 12,
  );
  const calloutY = clamp(
    Math.min(segY0, segY1) - calloutH - 12,
    12,
    PLOT_HEIGHT - calloutH - 12,
  );

  // Bottom Unbent Ruler geometry (y = 398 .. 542)
  const rulerLeft = 112;
  const rulerRight = 720;
  const rulerMaxSpan = rulerRight - rulerLeft;
  const maxRefLength = Math.max(summary.exactLength * 1.06, 2.0);
  const toRulerX = (len: number) => rulerLeft + (len / maxRefLength) * rulerMaxSpan;

  const polyEndX = toRulerX(summary.polygonalLength);
  const exactEndX = toRulerX(summary.exactLength);

  const intuitionMessage = useMemo(() => {
    if (n <= 4) {
      return `With only n = ${n} chords, straight segments cut corners across the curve and miss ${formatNum(summary.relativeErrorPct, 1)}% of the true length.`;
    }
    if (preset === 'semicircle' && Math.abs(b - a - 4) < 0.05) {
      return `Across the full radius-2 semicircle, the unbent polygonal ruler reaches ${formatNum(summary.polygonalLength, 4)}—closing in on exact 2π ≈ 6.2832!`;
    }
    return `Chord #${activeSeg.index} spans Δx = ${formatNum(activeSeg.dx, 3)} and Δy = ${formatNum(activeSeg.dy, 3)}, giving Δs = ${formatNum(activeSeg.ds, 4)} via Pythagoras.`;
  }, [n, summary, preset, a, b, activeSeg]);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Choose a curve">
            {ARC_LENGTH_PRESETS.map((item) => (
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

          <div className="preset-pills" role="group" aria-label="Step inspected chord">
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                setSelectedK(clamp(clampedK - 1, 1, n));
                setActivePromptId('');
              }}
              disabled={clampedK <= 1}
              aria-label="Inspect previous chord"
            >
              Prev chord
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                setSelectedK(clamp(clampedK + 1, 1, n));
                setActivePromptId('');
              }}
              disabled={clampedK >= n}
              aria-label="Inspect next chord"
            >
              Next chord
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
            aria-label="Interactive polygonal arc length unbender"
          >
            <defs>
              <clipPath id="arc-plot-clip">
                <rect x={0} y={0} width={SVG_WIDTH} height={PLOT_HEIGHT} />
              </clipPath>
            </defs>

            <g clipPath="url(#arc-plot-clip)">
              <PlotGrid transform={transform} xLabel="x" yLabel="y" />

              {/* Vertical bound dashed lines */}
              <line
                x1={aSx}
                y1={yZeroScreen}
                x2={aSx}
                y2={aCurveSy}
                stroke="var(--math-handle-p)"
                strokeWidth={1.2}
                strokeDasharray="4 4"
                opacity={0.65}
              />
              <line
                x1={bSx}
                y1={yZeroScreen}
                x2={bSx}
                y2={bCurveSy}
                stroke="var(--math-secant)"
                strokeWidth={1.2}
                strokeDasharray="4 4"
                opacity={0.65}
              />

              {/* Smooth curve */}
              <path
                d={curvePath}
                fill="none"
                stroke="var(--math-curve)"
                strokeWidth="var(--math-curve-width)"
                strokeLinecap="round"
                style={{ filter: 'var(--math-glow)' }}
              />

              {/* Polygonal chords */}
              {summary.segments.map((seg) => {
                const x0 = transform.toScreenX(seg.x0);
                const y0 = transform.toScreenY(seg.y0);
                const x1 = transform.toScreenX(seg.x1);
                const y1 = transform.toScreenY(seg.y1);
                const isSelected = seg.index === clampedK;
                return (
                  <g
                    key={seg.index}
                    style={{ cursor: 'pointer' }}
                    onClick={() => {
                      setSelectedK(seg.index);
                      setActivePromptId('');
                    }}
                  >
                    {/* Invisible generous hit target */}
                    <line
                      x1={x0}
                      y1={y0}
                      x2={x1}
                      y2={y1}
                      stroke="transparent"
                      strokeWidth={14}
                    />
                    <line
                      x1={x0}
                      y1={y0}
                      x2={x1}
                      y2={y1}
                      stroke={isSelected ? 'var(--math-tangent)' : 'var(--math-secant)'}
                      strokeWidth={isSelected ? 3.8 : 2.1}
                      strokeLinecap="round"
                    />
                    <circle
                      cx={x0}
                      cy={y0}
                      r={n > 24 ? 2.4 : 3.4}
                      fill="var(--math-tangent)"
                    />
                  </g>
                );
              })}

              <circle
                cx={transform.toScreenX(activeSeg ? summary.segments[summary.segments.length - 1].x1 : b)}
                cy={transform.toScreenY(activeSeg ? summary.segments[summary.segments.length - 1].y1 : 0)}
                r={n > 24 ? 2.4 : 3.4}
                fill="var(--math-tangent)"
              />

              {/* Pythagorean triangle for highlighted chord k */}
              <g>
                <line
                  x1={segX0}
                  y1={segY0}
                  x2={cornerX}
                  y2={cornerY}
                  stroke="var(--math-secant)"
                  strokeWidth={2}
                  strokeDasharray="4 3"
                />
                <line
                  x1={cornerX}
                  y1={cornerY}
                  x2={segX1}
                  y2={segY1}
                  stroke="var(--math-area)"
                  strokeWidth={2}
                  strokeDasharray="4 3"
                />
                {/* Right-angle marker when legs are big enough */}
                {Math.abs(cornerX - segX0) > 10 && Math.abs(segY1 - cornerY) > 10 && (
                  <path
                    d={`M ${cornerX - Math.sign(cornerX - segX0) * 7} ${cornerY} L ${cornerX - Math.sign(cornerX - segX0) * 7} ${cornerY + Math.sign(segY1 - cornerY) * 7} L ${cornerX} ${cornerY + Math.sign(segY1 - cornerY) * 7}`}
                    fill="none"
                    stroke="var(--text-muted)"
                    strokeWidth={1.2}
                  />
                )}
              </g>

              {/* Draggable ring on chord k midpoint */}
              <g
                onPointerDown={handleHandlePointerDown('chord')}
                style={{ cursor: 'ew-resize' }}
              >
                <circle
                  cx={segMidX}
                  cy={segMidY}
                  r={12}
                  fill="transparent"
                />
                <circle
                  cx={segMidX}
                  cy={segMidY}
                  r={6.5}
                  fill="var(--math-tangent)"
                  stroke="var(--math-handle-ring)"
                  strokeWidth={2}
                />
              </g>

              {/* Chord k callout box */}
              <g pointerEvents="none">
                <rect
                  x={calloutX}
                  y={calloutY}
                  width={calloutW}
                  height={calloutH}
                  rx={6}
                  fill="var(--math-callout-bg)"
                  stroke="var(--math-callout-border)"
                  strokeWidth={1.2}
                />
                <text
                  x={calloutX + 12}
                  y={calloutY + 19}
                  fontSize="11.5"
                  fontWeight="700"
                  fill="var(--math-tangent)"
                  fontFamily="var(--font-mono)"
                >
                  Chord #{activeSeg.index}: ds = {formatNum(activeSeg.ds, 3)}
                </text>
                <text
                  x={calloutX + 12}
                  y={calloutY + 37}
                  fontSize="10.5"
                  fill="var(--text-secondary)"
                  fontFamily="var(--font-mono)"
                >
                  dx={formatNum(activeSeg.dx, 2)}  dy={formatNum(activeSeg.dy, 2)}
                </text>
              </g>

              {/* Draggable bound handle a */}
              <g
                onPointerDown={handleHandlePointerDown('a')}
                style={{ cursor: 'ew-resize' }}
              >
                <circle cx={aSx} cy={yZeroScreen} r={14} fill="transparent" />
                <circle
                  cx={aSx}
                  cy={yZeroScreen}
                  r={7}
                  fill="var(--math-handle-p)"
                  stroke="var(--math-handle-ring)"
                  strokeWidth={2}
                />
                <rect
                  x={aSx - 34}
                  y={yZeroScreen + (handlesClose ? 14 : 12)}
                  width={68}
                  height={20}
                  rx={5}
                  fill="var(--math-callout-bg)"
                  stroke="var(--math-callout-border)"
                  strokeWidth={1}
                />
                <text
                  x={aSx}
                  y={yZeroScreen + (handlesClose ? 28 : 26)}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="700"
                  fill="var(--math-handle-p)"
                  fontFamily="var(--font-mono)"
                >
                  a={formatNum(a, 2)}
                </text>
              </g>

              {/* Draggable bound handle b */}
              <g
                onPointerDown={handleHandlePointerDown('b')}
                style={{ cursor: 'ew-resize' }}
              >
                <circle cx={bSx} cy={yZeroScreen} r={14} fill="transparent" />
                <circle
                  cx={bSx}
                  cy={yZeroScreen}
                  r={7}
                  fill="var(--math-handle-q)"
                  stroke="var(--math-handle-ring)"
                  strokeWidth={2}
                />
                <rect
                  x={bSx - 34}
                  y={yZeroScreen + (handlesClose ? -34 : 12)}
                  width={68}
                  height={20}
                  rx={5}
                  fill="var(--math-callout-bg)"
                  stroke="var(--math-callout-border)"
                  strokeWidth={1}
                />
                <text
                  x={bSx}
                  y={yZeroScreen + (handlesClose ? -20 : 26)}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="700"
                  fill="var(--math-handle-q)"
                  fontFamily="var(--font-mono)"
                >
                  b={formatNum(b, 2)}
                </text>
              </g>
            </g>

            {/* Bottom Unbent Comparison Ruler Panel */}
            <g>
              <line
                x1={0}
                y1={PLOT_HEIGHT}
                x2={SVG_WIDTH}
                y2={PLOT_HEIGHT}
                stroke="var(--math-grid-major)"
                strokeWidth={1.5}
              />
              <rect
                x={12}
                y={PLOT_HEIGHT + 10}
                width={SVG_WIDTH - 24}
                height={SVG_HEIGHT - PLOT_HEIGHT - 20}
                rx={8}
                fill="var(--bg-subtle)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />

              <text
                x={26}
                y={PLOT_HEIGHT + 32}
                fontSize="11.5"
                fontWeight="700"
                fill="var(--text-primary)"
                fontFamily="var(--font-mono)"
              >
                UNBENT COMPARISON RULER (chords laid flat end-to-end)
              </text>

              {/* Polygonal segmented bar */}
              <text
                x={26}
                y={PLOT_HEIGHT + 66}
                fontSize="11"
                fontWeight="600"
                fill="var(--math-secant)"
                fontFamily="var(--font-mono)"
              >
                Polygonal
              </text>
              <rect
                x={rulerLeft}
                y={PLOT_HEIGHT + 52}
                width={rulerMaxSpan}
                height={20}
                rx={4}
                fill="var(--math-canvas-bg)"
                stroke="var(--math-grid-major)"
                strokeWidth={1}
              />
              {summary.segments.map((seg) => {
                const xStart = toRulerX(seg.cumulativeStart);
                const segW = Math.max(1.5, toRulerX(seg.cumulativeEnd) - xStart);
                const isSelected = seg.index === clampedK;
                return (
                  <rect
                    key={`bar-${seg.index}`}
                    x={xStart}
                    y={PLOT_HEIGHT + 53}
                    width={segW}
                    height={18}
                    fill={
                      isSelected
                        ? 'var(--math-tangent)'
                        : seg.index % 2 === 0
                          ? 'var(--math-secant)'
                          : 'var(--math-delta-stroke)'
                    }
                    stroke="var(--math-canvas-bg)"
                    strokeWidth={0.8}
                    style={{ cursor: 'pointer' }}
                    onClick={() => {
                      setSelectedK(seg.index);
                      setActivePromptId('');
                    }}
                  />
                );
              })}

              {/* Exact arc length bar */}
              <text
                x={26}
                y={PLOT_HEIGHT + 104}
                fontSize="11"
                fontWeight="600"
                fill="var(--math-area)"
                fontFamily="var(--font-mono)"
              >
                Exact arc
              </text>
              <rect
                x={rulerLeft}
                y={PLOT_HEIGHT + 90}
                width={rulerMaxSpan}
                height={20}
                rx={4}
                fill="var(--math-canvas-bg)"
                stroke="var(--math-grid-major)"
                strokeWidth={1}
              />
              <rect
                x={rulerLeft}
                y={PLOT_HEIGHT + 91}
                width={Math.max(2, exactEndX - rulerLeft)}
                height={18}
                rx={3}
                fill="var(--math-area)"
                opacity={0.78}
              />

              {/* Gap indicator between polygonal end and exact end */}
              {exactEndX - polyEndX > 4 && (
                <g>
                  <line
                    x1={polyEndX}
                    y1={PLOT_HEIGHT + 50}
                    x2={polyEndX}
                    y2={PLOT_HEIGHT + 114}
                    stroke="var(--math-tangent)"
                    strokeWidth={1.2}
                    strokeDasharray="3 3"
                  />
                  <line
                    x1={exactEndX}
                    y1={PLOT_HEIGHT + 50}
                    x2={exactEndX}
                    y2={PLOT_HEIGHT + 114}
                    stroke="var(--math-area)"
                    strokeWidth={1.2}
                    strokeDasharray="3 3"
                  />
                </g>
              )}

              {/* Numeric readouts on the right */}
              <text
                x={rulerRight + 10}
                y={PLOT_HEIGHT + 66}
                fontSize="11.5"
                fontWeight="700"
                fill="var(--math-secant)"
                fontFamily="var(--font-mono)"
              >
                {formatNum(summary.polygonalLength, 3)}
              </text>
              <text
                x={rulerRight + 10}
                y={PLOT_HEIGHT + 104}
                fontSize="11.5"
                fontWeight="700"
                fill="var(--math-area)"
                fontFamily="var(--font-mono)"
              >
                {formatNum(summary.exactLength, 3)}
              </text>

              <text
                x={rulerLeft}
                y={PLOT_HEIGHT + 132}
                fontSize="10.5"
                fill="var(--text-secondary)"
                fontFamily="var(--font-mono)"
              >
                Deficit (Exact - Polygonal) = {formatNum(summary.error, 4)} ({formatNum(summary.relativeErrorPct, 2)}%)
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
            <span className="legend-swatch" style={{ background: 'var(--math-secant)' }} />
            Polygonal chords
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-tangent)' }} />
            Selected chord #{clampedK}
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-area)' }} />
            Exact length
          </span>
        </div>

        <div className="viz-controls-row">
          <label className="control-field">
            <div className="control-label-row">
              <span>Segments n</span>
              <span className="mono-val">n = {n}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={2}
              max={40}
              step={1}
              value={n}
              onChange={(e) => {
                const nextN = Number(e.target.value);
                setN(nextN);
                setSelectedK((prev) => clamp(prev, 1, nextN));
                setActivePromptId('');
              }}
            />
          </label>

          <label className="control-field">
            <div className="control-label-row">
              <span>Lower bound a</span>
              <span className="mono-val">{formatNum(a, 2)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={presetMeta.domainMin}
              max={Number((b - 0.3).toFixed(2))}
              step={0.05}
              value={a}
              onChange={(e) => {
                setA(clamp(Number(e.target.value), presetMeta.domainMin, b - 0.3));
                setActivePromptId('');
              }}
            />
          </label>

          <label className="control-field">
            <div className="control-label-row">
              <span>Upper bound b</span>
              <span className="mono-val">{formatNum(b, 2)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={Number((a + 0.3).toFixed(2))}
              max={presetMeta.domainMax}
              step={0.05}
              value={b}
              onChange={(e) => {
                setB(clamp(Number(e.target.value), a + 0.3, presetMeta.domainMax));
                setActivePromptId('');
              }}
            />
          </label>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Arc Length Polygonal Unbender</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Exact arc length</span>
            <MathTex
              tex={String.raw`\int_{${formatNum(a, 2)}}^{${formatNum(b, 2)}} \sqrt{1+(f')^2}\,dx = ${formatNum(summary.exactLength, 4)}`}
            />
          </div>
          <div className="readout-row">
            <span>Polygonal sum</span>
            <MathTex
              tex={String.raw`\sum_{i=1}^{${n}} \Delta s_i = ${formatNum(summary.polygonalLength, 4)}`}
            />
          </div>
          <div className="readout-row">
            <span>Chord #{activeSeg.index} length</span>
            <MathTex
              tex={String.raw`\Delta s_{${activeSeg.index}} = \sqrt{${formatNum(activeSeg.dx, 2)}^2 + (${formatNum(activeSeg.dy, 2)})^2} = ${formatNum(activeSeg.ds, 4)}`}
            />
          </div>
          <div className="readout-row">
            <span>Unbent deficit</span>
            <span className="mono-val">{formatNum(summary.error, 4)}</span>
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

export default ArcLengthPolygonalViz;
