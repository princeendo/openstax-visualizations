import { useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import { buildPolylinePath, clamp, createPlotTransform, formatNum } from '../shared/plot';
import {
  DX_ABS_MAX,
  LINEAR_APPROX_PRESETS,
  ZOOM_MAX,
  ZOOM_MIN,
  clampLinearApproxInputs,
  computeLinearApproxViewport,
  evaluateLinearApprox,
  getLinearApproxPreset,
  sampleLinearApproxCurve,
  type LinearApproxPresetId,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  preset: LinearApproxPresetId;
  a: number;
  dx: number;
  zoom: number;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'estimate-sqrt',
    title: '1. Estimate √4.2 cleanly near a = 4',
    description:
      'At a = 4, f(4) = 2 and f′(4) = 0.25. With Δx = 0.2, L(4.2) = 2.05 misses √4.2 ≈ 2.04939 by only 0.00061!',
    preset: 'sqrt',
    a: 4.0,
    dx: 0.2,
    zoom: 4,
  },
  {
    id: 'halve-dx',
    title: '2. Halve Δx and watch error drop by 4×',
    description:
      'Click “Halve Δx” in the toolbar repeatedly. Notice |Δy − dy| shrinks by 4× each click while |Δy − dy|/Δx² stays steady near |f″(a)|/2.',
    preset: 'cubic',
    a: 1.0,
    dx: 0.8,
    zoom: 1.5,
  },
  {
    id: 'zoom-hug',
    title: '3. Zoom in 14× to see curve hug L(x)',
    description:
      'At 14× magnification centered on P, the curve looks almost linear and closely hugs its tangent approximation L(x).',
    preset: 'sine',
    a: 0.8,
    dx: 0.16,
    zoom: 14,
  },
];

export function LinearApproximationViz() {
  const [preset, setPreset] = useState<LinearApproxPresetId>('sqrt');
  const [a, setA] = useState<number>(4.0);
  const [dx, setDx] = useState<number>(0.9);
  const [zoom, setZoom] = useState<number>(1);
  const [camCenter, setCamCenter] = useState<{ x: number; y: number }>({ x: 4.0, y: 2.0 });
  const [dragging, setDragging] = useState<'p' | 'q' | null>(null);
  const [activePromptId, setActivePromptId] = useState<string>('');

  const svgRef = useRef<SVGSVGElement | null>(null);

  const presetMeta = getLinearApproxPreset(preset);
  const ev = useMemo(() => evaluateLinearApprox(preset, a, dx), [preset, a, dx]);

  const viewport = useMemo(
    () => computeLinearApproxViewport(camCenter.x, camCenter.y, zoom),
    [camCenter, zoom],
  );

  const transform = useMemo(
    () => createPlotTransform(viewport, SVG_WIDTH, SVG_HEIGHT),
    [viewport],
  );

  const curvePath = useMemo(() => {
    const pts = sampleLinearApproxCurve(preset, viewport, 240);
    return buildPolylinePath(pts, transform);
  }, [preset, viewport, transform]);

  const tangentPath = useMemo(() => {
    const x1 = viewport.xMin;
    const x2 = viewport.xMax;
    const y1 = ev.fa + ev.slope * (x1 - ev.a);
    const y2 = ev.fa + ev.slope * (x2 - ev.a);
    return `M ${transform.toScreenX(x1).toFixed(2)} ${transform.toScreenY(y1).toFixed(2)} L ${transform.toScreenX(x2).toFixed(2)} ${transform.toScreenY(y2).toFixed(2)}`;
  }, [viewport, ev.fa, ev.slope, ev.a, transform]);

  const selectPreset = (nextPreset: LinearApproxPresetId) => {
    const meta = getLinearApproxPreset(nextPreset);
    setPreset(nextPreset);
    setA(meta.defaultA);
    setDx(meta.defaultDx);
    setZoom(1);
    setCamCenter({ x: meta.defaultA, y: meta.fn(meta.defaultA) });
    setActivePromptId('');
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    const meta = getLinearApproxPreset(prompt.preset);
    setPreset(prompt.preset);
    setA(prompt.a);
    setDx(prompt.dx);
    setZoom(prompt.zoom);
    setCamCenter({ x: prompt.a, y: meta.fn(prompt.a) });
    setActivePromptId(prompt.id);
  };

  const updateZoom = (nextZoom: number) => {
    const z = clamp(nextZoom, ZOOM_MIN, ZOOM_MAX);
    setZoom(z);
    setCamCenter({ x: ev.a, y: ev.fa });
  };

  const handleHalveDx = () => {
    const nextDx = Math.abs(ev.dx) < 0.02 ? (ev.dx >= 0 ? 0.01 : -0.01) : ev.dx * 0.5;
    const clamped = clampLinearApproxInputs(preset, ev.a, nextDx);
    setDx(clamped.dx);
  };

  const clientToWorldX = (clientX: number): number => {
    const svg = svgRef.current;
    if (!svg) return ev.a;
    const rect = svg.getBoundingClientRect();
    const sx = ((clientX - rect.left) / rect.width) * SVG_WIDTH;
    return transform.toWorldX(sx);
  };

  const handlePointerDown =
    (which: 'p' | 'q') => (event: React.PointerEvent<SVGGElement>) => {
      event.stopPropagation();
      event.currentTarget.setPointerCapture(event.pointerId);
      setDragging(which);
      setActivePromptId('');
    };

  const handleSvgPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging) return;
    const wx = clientToWorldX(event.clientX);
    if (dragging === 'p') {
      const clamped = clampLinearApproxInputs(preset, wx, dx);
      setA(clamped.a);
      setDx(clamped.dx);
    } else if (dragging === 'q') {
      const nextDx = wx - ev.a;
      const clamped = clampLinearApproxInputs(preset, ev.a, nextDx);
      setDx(clamped.dx);
    }
  };

  const handleSvgPointerUp = () => setDragging(null);

  const pSx = transform.toScreenX(ev.a);
  const pSy = transform.toScreenY(ev.fa);
  const xSx = transform.toScreenX(ev.x);
  const faSy = pSy;
  const fxSy = transform.toScreenY(ev.fx);
  const lxSy = transform.toScreenY(ev.lx);

  const sideSign = ev.dx >= 0 ? 1 : -1;
  const deltaYLineX = xSx + sideSign * 14;
  const errorGapPx = Math.abs(fxSy - lxSy);
  const dxPixels = Math.abs(xSx - pSx);

  const minDxForPreset = Math.max(-DX_ABS_MAX, presetMeta.xDomainMin - ev.a);

  const insightMessage = useMemo(() => {
    if (Math.abs(ev.dx) < 0.03) {
      return `With Δx = ${formatNum(ev.dx, 3)}, the gap |Δy − dy| has collapsed to ${ev.error.toExponential(2)}—the tangent line hugs f(x) almost indistinguishably.`;
    }
    if (zoom >= 10) {
      return `At ${formatNum(zoom, 0)}× zoom around P, curvature flattens out: the error |Δy − dy| = ${formatNum(ev.error, 5)} shrinks quadratically with Δx².`;
    }
    return `True rise Δy = ${formatNum(ev.deltaY, 4)} vs. differential dy = ${formatNum(ev.dy, 4)} gives error ${formatNum(ev.error, 4)} (ratio E/Δx² ≈ ${formatNum(ev.errorRatio, 3)} vs. |f″(a)|/2 = ${formatNum(ev.quadraticLimitRatio, 3)}).`;
  }, [ev, zoom]);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Choose function preset">
            {LINEAR_APPROX_PRESETS.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-label={`Select preset ${item.label}`}
                className={`btn btn-sm ${preset === item.id ? 'is-selected' : ''}`}
                onClick={() => selectPreset(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="preset-pills">
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={handleHalveDx}
              aria-label="Halve step dx"
            >
              Halve Δx
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setCamCenter({ x: ev.a, y: ev.fa })}
            >
              Center P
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
            onPointerMove={handleSvgPointerMove}
            onPointerUp={handleSvgPointerUp}
            onPointerCancel={handleSvgPointerUp}
            aria-label="Interactive linear approximation and differentials plot"
          >
            <PlotGrid transform={transform} xLabel="x" yLabel="y" />

            {/* Function curve f(x) */}
            <path
              d={curvePath}
              fill="none"
              stroke="var(--math-curve)"
              strokeWidth="var(--math-curve-width)"
              strokeLinecap="round"
              style={{ filter: 'var(--math-glow)' }}
            />

            {/* Tangent line L(x) */}
            <path
              d={tangentPath}
              fill="none"
              stroke="var(--math-tangent)"
              strokeWidth={2.2}
              strokeDasharray="7 5"
            />

            {/* Horizontal dx = Δx base leg from (a, f(a)) to (a+dx, f(a)) */}
            <line
              x1={pSx}
              y1={faSy}
              x2={xSx}
              y2={faSy}
              stroke="var(--math-delta-stroke)"
              strokeWidth={2.2}
              strokeDasharray="4 3"
            />

            {/* Light vertical guide at x = a + dx */}
            <line
              x1={xSx}
              y1={0}
              x2={xSx}
              y2={SVG_HEIGHT}
              stroke="var(--math-grid-major)"
              strokeWidth={1}
              strokeDasharray="3 4"
            />

            {/* Differential rise dy = L(a+dx) - f(a) at x */}
            <line
              x1={xSx}
              y1={faSy}
              x2={xSx}
              y2={lxSy}
              stroke="var(--math-secant)"
              strokeWidth={3.6}
              strokeLinecap="round"
            />

            {/* True curve rise Δy = f(a+dx) - f(a) offset slightly to prevent overlap */}
            <line
              x1={xSx}
              y1={faSy}
              x2={deltaYLineX}
              y2={faSy}
              stroke="var(--math-area)"
              strokeWidth={1.3}
              strokeDasharray="2 2"
            />
            <line
              x1={xSx}
              y1={fxSy}
              x2={deltaYLineX}
              y2={fxSy}
              stroke="var(--math-area)"
              strokeWidth={1.3}
              strokeDasharray="2 2"
            />
            <line
              x1={deltaYLineX}
              y1={faSy}
              x2={deltaYLineX}
              y2={fxSy}
              stroke="var(--math-area)"
              strokeWidth={3.6}
              strokeLinecap="round"
            />

            {/* Highlighted vertical gap |Δy - dy| between L(x) and f(x) */}
            {errorGapPx > 2 && (
              <g>
                <rect
                  x={xSx - 4}
                  y={Math.min(fxSy, lxSy)}
                  width={8}
                  height={errorGapPx}
                  rx={3}
                  fill="var(--math-tangent)"
                  opacity={0.28}
                />
                <line
                  x1={xSx}
                  y1={lxSy}
                  x2={xSx}
                  y2={fxSy}
                  stroke="var(--math-tangent)"
                  strokeWidth={4}
                  strokeLinecap="round"
                />
              </g>
            )}

            {/* dx pill label */}
            {dxPixels > 38 && (
              <g
                transform={`translate(${clamp((pSx + xSx) / 2 - 42, 12, SVG_WIDTH - 96)}, ${clamp(faSy + (ev.dy >= 0 ? 10 : -30), 12, SVG_HEIGHT - 30)})`}
              >
                <rect
                  width={84}
                  height={20}
                  rx={5}
                  fill="var(--math-callout-bg)"
                  stroke="var(--math-delta-stroke)"
                  strokeWidth={1}
                />
                <text
                  x={42}
                  y={14}
                  textAnchor="middle"
                  fontSize="10.5"
                  fontWeight="700"
                  fontFamily="var(--font-mono)"
                  fill="var(--text-primary)"
                >
                  dx={formatNum(ev.dx, 2)}
                </text>
              </g>
            )}

            {/* Tangent approximation point T = (x, L(x)) */}
            <circle
              cx={xSx}
              cy={lxSy}
              r={5.5}
              fill="var(--math-secant)"
              stroke="var(--math-handle-ring)"
              strokeWidth={2}
            />

            {/* Draggable offset handle Q = (x, f(x)) */}
            <g onPointerDown={handlePointerDown('q')} style={{ cursor: 'ew-resize' }}>
              <circle cx={xSx} cy={fxSy} r={22} fill="transparent" />
              <circle
                cx={xSx}
                cy={fxSy}
                r={8.5}
                fill="var(--math-handle-q)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2.6}
              />
              {(() => {
                // Offset Q badge cleanly away from P badge
                const badgeX = clamp(
                  xSx + (ev.dx >= 0 ? 22 : -154),
                  12,
                  SVG_WIDTH - 146,
                );
                const badgeY = clamp(
                  fxSy + (fxSy < lxSy ? -32 : 12),
                  14,
                  SVG_HEIGHT - 36,
                );
                return (
                  <g transform={`translate(${badgeX}, ${badgeY})`}>
                    <rect
                      width={134}
                      height={22}
                      rx={5}
                      fill="var(--math-callout-bg)"
                      stroke="var(--math-handle-q)"
                      strokeWidth={1.1}
                    />
                    <text
                      x={67}
                      y={15}
                      textAnchor="middle"
                      fontSize="10.5"
                      fontWeight="700"
                      fontFamily="var(--font-mono)"
                      fill="var(--text-primary)"
                    >
                      Q({formatNum(ev.x, 2)}, {formatNum(ev.fx, 2)})
                    </text>
                  </g>
                );
              })()}
            </g>

            {/* Draggable anchor handle P = (a, f(a)) */}
            <g onPointerDown={handlePointerDown('p')} style={{ cursor: 'grab' }}>
              <circle cx={pSx} cy={pSy} r={24} fill="transparent" />
              <circle
                cx={pSx}
                cy={pSy}
                r={9.5}
                fill="var(--math-handle-p)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2.8}
              />
              {(() => {
                const badgeX = clamp(
                  pSx + (ev.dx >= 0 ? -144 : 16),
                  12,
                  SVG_WIDTH - 146,
                );
                const badgeY = clamp(pSy - 34, 14, SVG_HEIGHT - 36);
                return (
                  <g transform={`translate(${badgeX}, ${badgeY})`}>
                    <rect
                      width={134}
                      height={22}
                      rx={5}
                      fill="var(--math-callout-bg)"
                      stroke="var(--math-handle-p)"
                      strokeWidth={1.1}
                    />
                    <text
                      x={67}
                      y={15}
                      textAnchor="middle"
                      fontSize="10.5"
                      fontWeight="700"
                      fontFamily="var(--font-mono)"
                      fill="var(--text-primary)"
                    >
                      P({formatNum(ev.a, 2)}, {formatNum(ev.fa, 2)})
                    </text>
                  </g>
                );
              })()}
            </g>

            {/* Top-right SVG HUD: Error & Zoom badge */}
            <g transform={`translate(${SVG_WIDTH - 246}, 14)`}>
              <rect
                width={232}
                height={52}
                rx={8}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1.3}
              />
              <text
                x={12}
                y={21}
                fontSize="11.5"
                fontWeight="700"
                fontFamily="var(--font-mono)"
                fill="var(--math-tangent)"
              >
                Gap |Δy − dy| = {formatNum(ev.error, 5)}
              </text>
              <text
                x={12}
                y={40}
                fontSize="11"
                fontFamily="var(--font-mono)"
                fill="var(--text-secondary)"
              >
                Zoom: {formatNum(zoom, 1)}× (centered on P)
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
            <span
              className="legend-swatch"
              style={{
                background:
                  'repeating-linear-gradient(90deg, var(--math-tangent) 0 6px, transparent 6px 9px)',
              }}
            />
            Tangent <MathTex tex={String.raw`L(x) = f(a) + f'(a)(x - a)`} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-secant)' }} />
            Differential <MathTex tex={String.raw`dy = f'(a)\,\Delta x`} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-area)' }} />
            True rise <MathTex tex={String.raw`\Delta y = f(a+\Delta x) - f(a)`} />
          </span>
        </div>

        <div className="viz-controls-row">
          <label className="control-field">
            <div className="control-label-row">
              <span>Anchor point a</span>
              <span className="mono-val">{formatNum(ev.a, 2)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={presetMeta.aMin}
              max={presetMeta.aMax}
              step={0.05}
              value={ev.a}
              onChange={(e) => {
                const nextA = Number(e.target.value);
                const clamped = clampLinearApproxInputs(preset, nextA, dx);
                setA(clamped.a);
                setDx(clamped.dx);
                setCamCenter({ x: clamped.a, y: presetMeta.fn(clamped.a) });
                setActivePromptId('');
              }}
            />
          </label>

          <label className="control-field">
            <div className="control-label-row">
              <span>Step Δx = dx</span>
              <span className="mono-val">{formatNum(ev.dx, 3)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={minDxForPreset}
              max={DX_ABS_MAX}
              step={0.02}
              value={ev.dx}
              onChange={(e) => {
                const clamped = clampLinearApproxInputs(preset, ev.a, Number(e.target.value));
                setDx(clamped.dx);
                setActivePromptId('');
              }}
            />
          </label>

          <div className="control-field">
            <div className="control-label-row">
              <span>Magnification Zoom</span>
              <span className="mono-val">{formatNum(zoom, 1)}×</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={ZOOM_MIN}
              max={ZOOM_MAX}
              step={0.5}
              value={zoom}
              aria-label="Magnification Zoom"
              onChange={(e) => {
                updateZoom(Number(e.target.value));
                setActivePromptId('');
              }}
            />
            <div className="zoom-presets">
              {[1, 4, 14, 20].map((z) => (
                <button
                  key={z}
                  type="button"
                  className={`btn btn-sm ${Math.abs(zoom - z) < 0.2 ? 'is-selected' : ''}`}
                  onClick={() => {
                    updateZoom(z);
                    setActivePromptId('');
                  }}
                >
                  {z}×
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Tangents Approximate Smooth Curves Quadratically</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Tangent estimate</span>
            <MathTex
              tex={String.raw`L(${formatNum(ev.x, 2)}) = ${formatNum(ev.lx, 5)}`}
            />
          </div>
          <div className="readout-row">
            <span>Exact value</span>
            <MathTex
              tex={String.raw`f(${formatNum(ev.x, 2)}) = ${formatNum(ev.fx, 5)}`}
            />
          </div>
          <div className="readout-row">
            <span>Differential vs. rise</span>
            <MathTex
              tex={String.raw`dy = ${formatNum(ev.dy, 4)},\;\Delta y = ${formatNum(ev.deltaY, 4)}`}
            />
          </div>
          <div className="readout-row">
            <span>Approximation error</span>
            <MathTex tex={String.raw`|\Delta y - dy| = ${formatNum(ev.error, 5)}`} />
          </div>
          <div className="readout-row">
            <span>Quadratic ratio</span>
            <MathTex
              tex={String.raw`\frac{|\Delta y - dy|}{\Delta x^2} = ${formatNum(ev.errorRatio, 4)}`}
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

export default LinearApproximationViz;
