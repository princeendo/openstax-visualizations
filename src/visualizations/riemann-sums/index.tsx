import { useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import { buildPolylinePath, clamp, createPlotTransform, formatNum } from '../shared/plot';
import {
  RIEMANN_METHODS,
  RIEMANN_PRESETS,
  RIEMANN_VIEWPORT,
  computeRiemannSum,
  evaluateRiemannFunction,
  getRiemannPreset,
  sampleRiemannCurve,
  type RiemannMethod,
  type RiemannPresetId,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  preset: RiemannPresetId;
  a: number;
  b: number;
  n: number;
  method: RiemannMethod;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'left-right-bias',
    title: '1. Left vs Right bias on an increasing curve',
    description:
      'On 0.35x² + 0.5 over [0, 2.5], Left bars sit strictly under the rising curve. Switch to Right to watch every bar overshoot!',
    preset: 'parabola',
    a: 0,
    b: 2.5,
    n: 6,
    method: 'left',
  },
  {
    id: 'midpoint-magic',
    title: '2. Midpoint surprise accuracy at small n',
    description:
      'With just n = 4 Midpoint rectangles, each bar’s excess on one side nearly cancels its deficit on the other—beating Left/Right dramatically.',
    preset: 'parabola',
    a: -2.0,
    b: 2.5,
    n: 4,
    method: 'midpoint',
  },
  {
    id: 'signed-cancellation',
    title: '3. Signed area cancellation on a wave',
    description:
      'Bars below the x-axis (coral) count as negative area and subtract from the positive peaks above (amber), yielding net signed area.',
    preset: 'sine',
    a: -2.8,
    b: 2.2,
    n: 14,
    method: 'midpoint',
  },
];

function methodSymbol(method: RiemannMethod): string {
  switch (method) {
    case 'left':
      return 'L';
    case 'right':
      return 'R';
    case 'midpoint':
      return 'M';
    case 'trapezoid':
      return 'T';
  }
}

export function RiemannSumsViz() {
  const [preset, setPreset] = useState<RiemannPresetId>('parabola');
  const [a, setA] = useState<number>(0);
  const [b, setB] = useState<number>(2.5);
  const [n, setN] = useState<number>(6);
  const [method, setMethod] = useState<RiemannMethod>('left');
  const [dragging, setDragging] = useState<'a' | 'b' | null>(null);
  const [activePromptId, setActivePromptId] = useState<string>('left-right-bias');

  const svgRef = useRef<SVGSVGElement | null>(null);
  const presetMeta = getRiemannPreset(preset);

  const transform = useMemo(
    () => createPlotTransform(RIEMANN_VIEWPORT, SVG_WIDTH, SVG_HEIGHT),
    [],
  );

  const curvePoints = useMemo(
    () => sampleRiemannCurve(preset, RIEMANN_VIEWPORT.xMin, RIEMANN_VIEWPORT.xMax, 240),
    [preset],
  );
  const curvePath = useMemo(
    () => buildPolylinePath(curvePoints, transform),
    [curvePoints, transform],
  );

  const summary = useMemo(
    () => computeRiemannSum(preset, a, b, n, method),
    [preset, a, b, n, method],
  );

  // Build subtle exact signed area polygons over [a, b]
  const exactAreaPolygons = useMemo(() => {
    const steps = 160;
    const posPts: string[] = [];
    const negPts: string[] = [];
    const yZeroScreen = transform.toScreenY(0);
    const xStartScreen = transform.toScreenX(a);
    const xEndScreen = transform.toScreenX(b);

    posPts.push(`${xStartScreen.toFixed(2)},${yZeroScreen.toFixed(2)}`);
    negPts.push(`${xStartScreen.toFixed(2)},${yZeroScreen.toFixed(2)}`);

    for (let i = 0; i <= steps; i += 1) {
      const x = a + (i / steps) * (b - a);
      const y = evaluateRiemannFunction(preset, x);
      const sx = transform.toScreenX(x).toFixed(2);
      const syPos = transform.toScreenY(Math.max(0, y)).toFixed(2);
      const syNeg = transform.toScreenY(Math.min(0, y)).toFixed(2);
      posPts.push(`${sx},${syPos}`);
      negPts.push(`${sx},${syNeg}`);
    }

    posPts.push(`${xEndScreen.toFixed(2)},${yZeroScreen.toFixed(2)}`);
    negPts.push(`${xEndScreen.toFixed(2)},${yZeroScreen.toFixed(2)}`);

    return {
      posPoints: posPts.join(' '),
      negPoints: negPts.join(' '),
    };
  }, [preset, a, b, transform]);

  const toWorldX = (clientX: number): number => {
    const svg = svgRef.current;
    if (!svg) return 0;
    const rect = svg.getBoundingClientRect();
    const sx = clamp(((clientX - rect.left) / rect.width) * SVG_WIDTH, 0, SVG_WIDTH);
    return transform.toWorldX(sx);
  };

  const handlePointerDown = (which: 'a' | 'b') => (event: React.PointerEvent<SVGGElement>) => {
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(which);
  };

  const handleSvgPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging) return;
    const wx = toWorldX(event.clientX);
    setActivePromptId('');
    if (dragging === 'a') {
      setA(clamp(wx, -3.4, b - 0.2));
    } else {
      setB(clamp(wx, a + 0.2, 3.4));
    }
  };

  const handleSvgPointerUp = () => {
    setDragging(null);
  };

  const selectPreset = (nextId: RiemannPresetId) => {
    const meta = getRiemannPreset(nextId);
    setPreset(nextId);
    setA(meta.defaultA);
    setB(meta.defaultB);
    setActivePromptId('');
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setPreset(prompt.preset);
    setA(prompt.a);
    setB(prompt.b);
    setN(prompt.n);
    setMethod(prompt.method);
    setActivePromptId(prompt.id);
  };

  const yZeroScreen = transform.toScreenY(0);
  const aSx = transform.toScreenX(a);
  const bSx = transform.toScreenX(b);

  const intuitionMessage = useMemo(() => {
    if (n >= 40) {
      return `With n = ${n} thin slices (Δx = ${formatNum(summary.dx, 3)}), the approximation ${formatNum(summary.approximation, 4)} converges closely to the exact integral ${formatNum(summary.exact, 4)}.`;
    }
    const hasNeg = summary.partitions.some((p) => p.area < -1e-4);
    if (hasNeg) {
      return 'Coral regions below the x-axis contribute negative area, cancelling part of the amber/teal area above. Definite integrals always measure net signed area!';
    }
    if (method === 'midpoint' || method === 'trapezoid') {
      return `${method === 'midpoint' ? 'Midpoint' : 'Trapezoid'} averages out slopes across each slice, giving error ${formatNum(summary.error, 4)} even with n = ${n}.`;
    }
    return `Drag handles a and b along the x-axis, switch rules, or raise n to watch chunky rectangles converge toward ∫ f(x) dx.`;
  }, [n, summary, method]);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Choose a function curve">
            {RIEMANN_PRESETS.map((item) => (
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

          <div className="preset-pills" role="group" aria-label="Choose Riemann rule">
            {RIEMANN_METHODS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`btn btn-sm ${method === item.id ? 'is-selected' : ''}`}
                onClick={() => {
                  setMethod(item.id);
                  setActivePromptId('');
                }}
              >
                {item.label}
              </button>
            ))}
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
            aria-label="Interactive Riemann sums and signed area explorer"
          >
            <PlotGrid transform={transform} xLabel="x" yLabel="y" />

            {/* Subtle exact signed area shading */}
            <polygon
              points={exactAreaPolygons.posPoints}
              fill="var(--math-area)"
              fillOpacity={0.14}
            />
            <polygon
              points={exactAreaPolygons.negPoints}
              fill="var(--math-tangent)"
              fillOpacity={0.11}
            />

            {/* Riemann rectangles / trapezoids */}
            {summary.partitions.map((part, idx) => {
              const sx0 = transform.toScreenX(part.x0);
              const sx1 = transform.toScreenX(part.x1);

              if (method === 'trapezoid') {
                const sy0 = transform.toScreenY(part.y0);
                const sy1 = transform.toScreenY(part.y1);

                if (part.y0 >= 0 && part.y1 >= 0) {
                  return (
                    <polygon
                      key={`trap-${idx}`}
                      points={`${sx0},${yZeroScreen} ${sx0},${sy0} ${sx1},${sy1} ${sx1},${yZeroScreen}`}
                      fill="var(--math-delta-fill)"
                      stroke="var(--math-delta-stroke)"
                      strokeWidth={1.3}
                    />
                  );
                }
                if (part.y0 <= 0 && part.y1 <= 0) {
                  return (
                    <polygon
                      key={`trap-${idx}`}
                      points={`${sx0},${yZeroScreen} ${sx0},${sy0} ${sx1},${sy1} ${sx1},${yZeroScreen}`}
                      fill="var(--math-tangent)"
                      fillOpacity={0.16}
                      stroke="var(--math-tangent)"
                      strokeOpacity={0.65}
                      strokeWidth={1.3}
                    />
                  );
                }
                // Zero-crossing split into positive & negative triangles
                const frac = -part.y0 / (part.y1 - part.y0);
                const xZero = part.x0 + frac * (part.x1 - part.x0);
                const sxZero = transform.toScreenX(xZero);
                const firstPos = part.y0 > 0;
                return (
                  <g key={`trap-split-${idx}`}>
                    <polygon
                      points={`${sx0},${yZeroScreen} ${sx0},${sy0} ${sxZero},${yZeroScreen}`}
                      fill={firstPos ? 'var(--math-delta-fill)' : 'var(--math-tangent)'}
                      fillOpacity={firstPos ? 1 : 0.16}
                      stroke={firstPos ? 'var(--math-delta-stroke)' : 'var(--math-tangent)'}
                      strokeOpacity={firstPos ? 1 : 0.65}
                      strokeWidth={1.3}
                    />
                    <polygon
                      points={`${sxZero},${yZeroScreen} ${sx1},${sy1} ${sx1},${yZeroScreen}`}
                      fill={!firstPos ? 'var(--math-delta-fill)' : 'var(--math-tangent)'}
                      fillOpacity={!firstPos ? 1 : 0.16}
                      stroke={!firstPos ? 'var(--math-delta-stroke)' : 'var(--math-tangent)'}
                      strokeOpacity={!firstPos ? 1 : 0.65}
                      strokeWidth={1.3}
                    />
                  </g>
                );
              }

              const syHeight = transform.toScreenY(part.sampleY);
              const rectTop = Math.min(yZeroScreen, syHeight);
              const rectHeight = Math.abs(syHeight - yZeroScreen);
              const isPositive = part.sampleY >= 0;

              return (
                <g key={`rect-${idx}`}>
                  <rect
                    x={sx0}
                    y={rectTop}
                    width={Math.max(0.5, sx1 - sx0)}
                    height={rectHeight}
                    fill={isPositive ? 'var(--math-delta-fill)' : 'var(--math-tangent)'}
                    fillOpacity={isPositive ? 1 : 0.16}
                    stroke={isPositive ? 'var(--math-delta-stroke)' : 'var(--math-tangent)'}
                    strokeOpacity={isPositive ? 1 : 0.68}
                    strokeWidth={n > 35 ? 0.75 : 1.25}
                  />
                  {n <= 24 && (
                    <circle
                      cx={transform.toScreenX(part.sampleX)}
                      cy={syHeight}
                      r={3.2}
                      fill={isPositive ? 'var(--math-secant)' : 'var(--math-tangent)'}
                    />
                  )}
                </g>
              );
            })}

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

            {/* Vertical bound guides at a and b */}
            <line
              x1={aSx}
              y1={yZeroScreen}
              x2={aSx}
              y2={transform.toScreenY(evaluateRiemannFunction(preset, a))}
              stroke="var(--math-handle-p)"
              strokeWidth={1.8}
              strokeDasharray="4 3"
            />
            <line
              x1={bSx}
              y1={yZeroScreen}
              x2={bSx}
              y2={transform.toScreenY(evaluateRiemannFunction(preset, b))}
              stroke="var(--math-handle-q)"
              strokeWidth={1.8}
              strokeDasharray="4 3"
            />

            {/* Draggable bound handle a */}
            <g
              onPointerDown={handlePointerDown('a')}
              style={{ cursor: dragging === 'a' ? 'grabbing' : 'ew-resize' }}
              role="slider"
              aria-label="Drag lower integration bound a"
              aria-valuenow={Number(a.toFixed(2))}
            >
              <circle cx={aSx} cy={yZeroScreen} r={20} fill="transparent" />
              <circle
                cx={aSx}
                cy={yZeroScreen}
                r={8.5}
                fill="var(--math-handle-p)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2.5}
              />
              <rect
                x={aSx - 28}
                y={yZeroScreen + 12}
                width={56}
                height={20}
                rx={5}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={aSx}
                y={yZeroScreen + 26}
                textAnchor="middle"
                fontSize="11"
                fontWeight="700"
                fill="var(--math-curve)"
                fontFamily="var(--font-mono)"
              >
                a={formatNum(a, 2)}
              </text>
            </g>

            {/* Draggable bound handle b */}
            <g
              onPointerDown={handlePointerDown('b')}
              style={{ cursor: dragging === 'b' ? 'grabbing' : 'ew-resize' }}
              role="slider"
              aria-label="Drag upper integration bound b"
              aria-valuenow={Number(b.toFixed(2))}
            >
              <circle cx={bSx} cy={yZeroScreen} r={20} fill="transparent" />
              <circle
                cx={bSx}
                cy={yZeroScreen}
                r={8.5}
                fill="var(--math-handle-q)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2.5}
              />
              <rect
                x={bSx - 28}
                y={yZeroScreen + 12}
                width={56}
                height={20}
                rx={5}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={bSx}
                y={yZeroScreen + 26}
                textAnchor="middle"
                fontSize="11"
                fontWeight="700"
                fill="var(--math-secant)"
                fontFamily="var(--font-mono)"
              >
                b={formatNum(b, 2)}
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
                height: 10,
                background: 'var(--math-delta-fill)',
                border: '1px solid var(--math-delta-stroke)',
              }}
            />
            Positive slices (+)
          </span>
          <span className="legend-item">
            <span
              className="legend-swatch"
              style={{
                height: 10,
                background: 'var(--math-tangent)',
                opacity: 0.45,
              }}
            />
            Negative slices (−)
          </span>
          <span className="legend-item">
            <span
              className="legend-swatch"
              style={{ height: 10, background: 'var(--math-area)', opacity: 0.35 }}
            />
            Exact integral
          </span>
        </div>

        <div className="viz-controls-row">
          <label className="control-field">
            <div className="control-label-row">
              <span>Subintervals n</span>
              <span className="mono-val">n = {n}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={2}
              max={60}
              step={1}
              value={n}
              onChange={(e) => {
                setN(Number(e.target.value));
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
              min={-3.4}
              max={Number((b - 0.2).toFixed(2))}
              step={0.05}
              value={a}
              onChange={(e) => {
                setA(clamp(Number(e.target.value), -3.4, b - 0.2));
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
              min={Number((a + 0.2).toFixed(2))}
              max={3.4}
              step={0.05}
              value={b}
              onChange={(e) => {
                setB(clamp(Number(e.target.value), a + 0.2, 3.4));
                setActivePromptId('');
              }}
            />
          </label>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Riemann Sums &amp; Signed Area</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Exact integral</span>
            <MathTex
              tex={String.raw`\int_{${formatNum(a, 2)}}^{${formatNum(b, 2)}} f(x)\,dx = ${formatNum(summary.exact, 4)}`}
            />
          </div>
          <div className="readout-row">
            <span>Riemann sum</span>
            <MathTex
              tex={String.raw`${methodSymbol(method)}_{${n}} = ${formatNum(summary.approximation, 4)}`}
            />
          </div>
          <div className="readout-row">
            <span>Approximation error</span>
            <MathTex
              tex={String.raw`\left|${methodSymbol(method)}_{${n}} - \int\right| = ${formatNum(summary.error, 4)}`}
            />
          </div>
          <div className="readout-row">
            <span>Slice width</span>
            <MathTex
              tex={String.raw`\Delta x = \frac{${formatNum(b, 2)} - (${formatNum(a, 2)})}{${n}} = ${formatNum(summary.dx, 3)}`}
            />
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

export default RiemannSumsViz;
