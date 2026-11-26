import { useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import {
  buildPolylinePath,
  clamp,
  createPlotTransform,
  formatNum,
} from '../shared/plot';
import {
  avoidZeroStretch,
  buildTransformEquationTex,
  getParentFunctionMeta,
  mapSamplePoint,
  PARENT_FUNCTIONS,
  sampleParentCurve,
  sampleTransformedCurve,
  TRANSFORM_BOUNDS,
  type ParentFunctionId,
  type TransformParams,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;
const H_MIN = -3.5;
const H_MAX = 3.5;
const K_MIN = -3.0;
const K_MAX = 3.0;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  parentId: ParentFunctionId;
  params: TransformParams;
  sampleX: number;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'shift-right',
    title: '1. Horizontal shift puzzle: f(x − 2)',
    description:
      'In g(x) = (x − 2)², setting x = 2 feeds 0 into the parent squaring rule. Subtracting 2 inside the input shifts the curve 2 units RIGHT!',
    parentId: 'parabola',
    params: { a: 1, b: 1, h: 2, k: 0 },
    sampleX: 1,
  },
  {
    id: 'flip-vertical',
    title: '2. Flip upside down (a = −1)',
    description:
      'Negative vertical scale a = −1 reflects every output across the horizontal line y = k. Drag (h, k) around to move the flipped V-tip.',
    parentId: 'abs',
    params: { a: -1, b: 1, h: 0, k: 1.5 },
    sampleX: 1.5,
  },
  {
    id: 'compress-horizontal',
    title: '3. Horizontal compression (b = 2 squeezes inward!)',
    description:
      'Multiplying the input by b = 2 reaches each parent angle twice as fast, so sample point S at x = 1.57 compresses inward to x = 0.79.',
    parentId: 'sine',
    params: { a: 1, b: 2, h: 0, k: 0 },
    sampleX: Math.PI / 2,
  },
];

export function FunctionTransformationsViz() {
  const [parentId, setParentId] = useState<ParentFunctionId>('parabola');
  const [params, setParams] = useState<TransformParams>({ a: 1, b: 1, h: 2, k: 0 });
  const [sampleX, setSampleX] = useState<number>(1);
  const [activePromptId, setActivePromptId] = useState<string>('shift-right');
  const [dragging, setDragging] = useState<'anchor' | 'sample' | null>(null);

  const svgRef = useRef<SVGSVGElement | null>(null);

  const transform = useMemo(
    () => createPlotTransform(TRANSFORM_BOUNDS, SVG_WIDTH, SVG_HEIGHT),
    [],
  );

  const parentMeta = getParentFunctionMeta(parentId);

  const parentPath = useMemo(() => {
    const pts = sampleParentCurve(parentId, TRANSFORM_BOUNDS, 180);
    return buildPolylinePath(pts, transform);
  }, [parentId, transform]);

  const transformedPath = useMemo(() => {
    const pts = sampleTransformedCurve(parentId, params, TRANSFORM_BOUNDS, 210);
    return buildPolylinePath(pts, transform);
  }, [parentId, params, transform]);

  const mappedSample = useMemo(
    () => mapSamplePoint(parentId, params, sampleX),
    [parentId, params, sampleX],
  );

  const equationTex = useMemo(
    () => buildTransformEquationTex(parentId, params),
    [parentId, params],
  );

  const clientToWorld = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { x: params.h, y: params.k };
    const rect = svg.getBoundingClientRect();
    const sx = clamp(((clientX - rect.left) / rect.width) * SVG_WIDTH, 0, SVG_WIDTH);
    const sy = clamp(((clientY - rect.top) / rect.height) * SVG_HEIGHT, 0, SVG_HEIGHT);
    return {
      x: transform.toWorldX(sx),
      y: transform.toWorldY(sy),
    };
  };

  const handlePointerDown =
    (which: 'anchor' | 'sample') => (event: React.PointerEvent<SVGGElement>) => {
      event.stopPropagation();
      event.currentTarget.setPointerCapture(event.pointerId);
      setDragging(which);
    };

  const handleSvgPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging) return;
    const world = clientToWorld(event.clientX, event.clientY);

    if (dragging === 'anchor') {
      const nextH = clamp(world.x, H_MIN, H_MAX);
      const nextK = clamp(world.y, K_MIN, K_MAX);
      setParams((prev) => ({
        ...prev,
        h: Math.abs(nextH) < 0.08 ? 0 : nextH,
        k: Math.abs(nextK) < 0.08 ? 0 : nextK,
      }));
    } else {
      const minSample = parentId === 'sqrt' ? 0.1 : -3.5;
      const nextSample = clamp(world.x, minSample, 3.5);
      setSampleX(nextSample);
    }
  };

  const handleSvgPointerUp = () => {
    setDragging(null);
  };

  const selectParent = (nextId: ParentFunctionId) => {
    const meta = getParentFunctionMeta(nextId);
    setParentId(nextId);
    setSampleX(meta.defaultSampleX);
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setParentId(prompt.parentId);
    setParams(prompt.params);
    setSampleX(prompt.sampleX);
    setActivePromptId(prompt.id);
  };

  const originSx = transform.toScreenX(0);
  const originSy = transform.toScreenY(0);
  const anchorSx = transform.toScreenX(params.h);
  const anchorSy = transform.toScreenY(params.k);

  const intuitionMessage = useMemo(() => {
    if (Math.abs(params.b) > 1.05) {
      return `Because b = ${formatNum(params.b)} multiplies x before f runs, every input arrives ${formatNum(Math.abs(params.b))}× sooner—compressing the graph horizontally toward x = h.`;
    }
    if (Math.abs(params.b) < 0.95) {
      return `With |b| = ${formatNum(Math.abs(params.b))} < 1, inputs grow more slowly, stretching the graph horizontally by a factor of ${formatNum(1 / Math.abs(params.b))}.`;
    }
    if (params.a < 0) {
      return `Negative a = ${formatNum(params.a)} reflects the graph upside down across y = k${Math.abs(params.a) !== 1 ? ` and scales heights by ${formatNum(Math.abs(params.a))}×` : ''}.`;
    }
    if (Math.abs(params.h) >= 0.1) {
      const dir = params.h > 0 ? 'right' : 'left';
      const innerSign = params.h > 0 ? `x − ${formatNum(params.h)}` : `x + ${formatNum(Math.abs(params.h))}`;
      return `To feed 0 into f, ${innerSign} = 0 requires x = ${formatNum(params.h)}—which shifts the entire curve ${formatNum(Math.abs(params.h))} units ${dir}.`;
    }
    return 'Drag the blue anchor (h, k) anywhere on the plane, or drag amber point S along the dashed parent curve to watch its transformed image S′ move.';
  }, [params]);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Choose a parent function">
            {PARENT_FUNCTIONS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`btn btn-sm ${parentId === item.id ? 'is-selected' : ''}`}
                onClick={() => selectParent(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            className="btn btn-sm"
            onClick={() => {
              setParams({ a: 1, b: 1, h: 0, k: 0 });
              setSampleX(parentMeta.defaultSampleX);
            }}
          >
            Reset to Parent
          </button>
        </div>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
            onPointerMove={handleSvgPointerMove}
            onPointerUp={handleSvgPointerUp}
            onPointerCancel={handleSvgPointerUp}
            aria-label="Interactive function transformations coordinate plane"
          >
            <PlotGrid transform={transform} xLabel="x" yLabel="y" />

            {/* Shift L-guide from (0,0) to (h,0) to (h,k) */}
            {(Math.abs(params.h) > 0.04 || Math.abs(params.k) > 0.04) && (
              <g>
                <polyline
                  points={`${originSx},${originSy} ${anchorSx},${originSy} ${anchorSx},${anchorSy}`}
                  fill="none"
                  stroke="var(--math-delta-stroke)"
                  strokeWidth={1.6}
                  strokeDasharray="5 4"
                />
                {Math.abs(params.h) > 0.25 && (
                  <text
                    x={(originSx + anchorSx) / 2}
                    y={originSy + (params.k >= 0 ? 16 : -8)}
                    textAnchor="middle"
                    fill="var(--math-secant)"
                    fontSize="11.5"
                    fontWeight="600"
                    fontFamily="var(--font-mono)"
                  >
                    h = {formatNum(params.h)}
                  </text>
                )}
                {Math.abs(params.k) > 0.25 && (
                  <text
                    x={anchorSx + (params.h >= 0 ? 8 : -8)}
                    y={(originSy + anchorSy) / 2}
                    textAnchor={params.h >= 0 ? 'start' : 'end'}
                    fill="var(--math-secant)"
                    fontSize="11.5"
                    fontWeight="600"
                    fontFamily="var(--font-mono)"
                  >
                    k = {formatNum(params.k)}
                  </text>
                )}
              </g>
            )}

            {/* Ghost dashed parent curve f(x) */}
            <path
              d={parentPath}
              fill="none"
              stroke="var(--math-secant)"
              strokeWidth={2.2}
              strokeDasharray="6 5"
              opacity={0.55}
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {/* Solid transformed curve g(x) */}
            <path
              d={transformedPath}
              fill="none"
              stroke="var(--math-curve)"
              strokeWidth="var(--math-curve-width)"
              strokeLinecap="round"
              strokeLinejoin="round"
              style={{ filter: 'var(--math-glow)' }}
            />

            {/* Mapping ray between parent sample S and transformed image S' */}
            {mappedSample && (
              <g>
                <line
                  x1={transform.toScreenX(mappedSample.parent.x)}
                  y1={transform.toScreenY(mappedSample.parent.y)}
                  x2={transform.toScreenX(mappedSample.mapped.x)}
                  y2={transform.toScreenY(mappedSample.mapped.y)}
                  stroke="var(--math-area)"
                  strokeWidth={1.8}
                  strokeDasharray="4 3"
                  opacity={0.85}
                />

                {/* Mapped point S' on g(x) */}
                <circle
                  cx={transform.toScreenX(mappedSample.mapped.x)}
                  cy={transform.toScreenY(mappedSample.mapped.y)}
                  r={7}
                  fill="var(--math-area)"
                  stroke="var(--math-handle-ring)"
                  strokeWidth={2.2}
                />
                <rect
                  x={transform.toScreenX(mappedSample.mapped.x) + 10}
                  y={transform.toScreenY(mappedSample.mapped.y) - 24}
                  width={26}
                  height={20}
                  rx={5}
                  fill="var(--math-callout-bg)"
                  stroke="var(--math-callout-border)"
                  strokeWidth={1}
                />
                <text
                  x={transform.toScreenX(mappedSample.mapped.x) + 23}
                  y={transform.toScreenY(mappedSample.mapped.y) - 10}
                  textAnchor="middle"
                  fontSize="11.5"
                  fontWeight="700"
                  fill="var(--math-area)"
                  fontFamily="var(--font-mono)"
                >
                  S′
                </text>

                {/* Draggable sample point S on f(x) */}
                <g
                  onPointerDown={handlePointerDown('sample')}
                  style={{ cursor: dragging === 'sample' ? 'grabbing' : 'grab' }}
                  role="slider"
                  aria-label="Drag sample point S along the parent curve"
                  aria-valuenow={Number(sampleX.toFixed(2))}
                >
                  <circle
                    cx={transform.toScreenX(mappedSample.parent.x)}
                    cy={transform.toScreenY(mappedSample.parent.y)}
                    r={20}
                    fill="transparent"
                  />
                  <circle
                    cx={transform.toScreenX(mappedSample.parent.x)}
                    cy={transform.toScreenY(mappedSample.parent.y)}
                    r={7.5}
                    fill="var(--math-handle-q)"
                    stroke="var(--math-handle-ring)"
                    strokeWidth={2.2}
                  />
                  <rect
                    x={transform.toScreenX(mappedSample.parent.x) - 34}
                    y={transform.toScreenY(mappedSample.parent.y) - 24}
                    width={24}
                    height={20}
                    rx={5}
                    fill="var(--math-callout-bg)"
                    stroke="var(--math-callout-border)"
                    strokeWidth={1}
                  />
                  <text
                    x={transform.toScreenX(mappedSample.parent.x) - 22}
                    y={transform.toScreenY(mappedSample.parent.y) - 10}
                    textAnchor="middle"
                    fontSize="11.5"
                    fontWeight="700"
                    fill="var(--math-secant)"
                    fontFamily="var(--font-mono)"
                  >
                    S
                  </text>
                </g>
              </g>
            )}

            {/* Draggable anchor vertex (h, k) */}
            <g
              onPointerDown={handlePointerDown('anchor')}
              style={{ cursor: dragging === 'anchor' ? 'grabbing' : 'grab' }}
              role="slider"
              aria-label="Drag anchor vertex (h, k)"
              aria-valuenow={Number(params.h.toFixed(2))}
            >
              <circle cx={anchorSx} cy={anchorSy} r={22} fill="transparent" />
              <circle
                cx={anchorSx}
                cy={anchorSy}
                r={9.5}
                fill="var(--math-handle-p)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2.6}
              />
              {(() => {
                const placeLeft =
                  mappedSample !== null && mappedSample.parent.x > params.h && anchorSx > 130;
                const pillX = placeLeft
                  ? clamp(anchorSx - 120, 8, SVG_WIDTH - 120)
                  : clamp(anchorSx + 12, 8, SVG_WIDTH - 120);
                const pillY = clamp(anchorSy - 28, 8, SVG_HEIGHT - 30);
                return (
                  <>
                    <rect
                      x={pillX}
                      y={pillY}
                      width={108}
                      height={21}
                      rx={5}
                      fill="var(--math-callout-bg)"
                      stroke="var(--math-callout-border)"
                      strokeWidth={1}
                    />
                    <text
                      x={pillX + 54}
                      y={pillY + 14}
                      textAnchor="middle"
                      fontSize="11.5"
                      fontWeight="700"
                      fill="var(--math-curve)"
                      fontFamily="var(--font-mono)"
                    >
                      ({formatNum(params.h)}, {formatNum(params.k)})
                    </text>
                  </>
                );
              })()}
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span
              className="legend-swatch"
              style={{
                background: 'repeating-linear-gradient(90deg, var(--math-secant) 0 5px, transparent 5px 8px)',
              }}
            />
            Parent <MathTex tex={parentMeta.formulaTex} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            Transformed <MathTex tex={String.raw`g(x) = a\,f(b(x - h)) + k`} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-area)' }} />
            Sample map S → S′
          </span>
        </div>

        <div
          className="viz-controls-row"
          style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))' }}
        >
          <label className="control-field">
            <div className="control-label-row">
              <span>Vertical scale a</span>
              <span className="mono-val">{formatNum(params.a)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={-2}
              max={2}
              step={0.1}
              value={params.a}
              onChange={(e) => {
                const nextA = avoidZeroStretch(Number(e.target.value), params.a, 0.2);
                setParams((prev) => ({ ...prev, a: nextA }));
              }}
            />
          </label>

          <label className="control-field">
            <div className="control-label-row">
              <span>Horizontal scale b</span>
              <span className="mono-val">{formatNum(params.b)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={-2}
              max={2}
              step={0.1}
              value={params.b}
              onChange={(e) => {
                const nextB = avoidZeroStretch(Number(e.target.value), params.b, 0.2);
                setParams((prev) => ({ ...prev, b: nextB }));
              }}
            />
          </label>

          <label className="control-field">
            <div className="control-label-row">
              <span>Horizontal shift h</span>
              <span className="mono-val">{formatNum(params.h)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={H_MIN}
              max={H_MAX}
              step={0.1}
              value={params.h}
              onChange={(e) =>
                setParams((prev) => ({ ...prev, h: Number(e.target.value) }))
              }
            />
          </label>

          <label className="control-field">
            <div className="control-label-row">
              <span>Vertical shift k</span>
              <span className="mono-val">{formatNum(params.k)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={K_MIN}
              max={K_MAX}
              step={0.1}
              value={params.k}
              onChange={(e) =>
                setParams((prev) => ({ ...prev, k: Number(e.target.value) }))
              }
            />
          </label>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Why Inside Transformations Act Backwards</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Equation</span>
            <MathTex tex={equationTex} />
          </div>
          {mappedSample && (
            <>
              <div className="readout-row">
                <span>Parent point S</span>
                <span className="mono-val">
                  ({formatNum(mappedSample.parent.x)}, {formatNum(mappedSample.parent.y)})
                </span>
              </div>
              <div className="readout-row">
                <span>Image S′ = (xₚ/b + h, a·y + k)</span>
                <span className="mono-val">
                  ({formatNum(mappedSample.mapped.x)}, {formatNum(mappedSample.mapped.y)})
                </span>
              </div>
            </>
          )}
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

export default FunctionTransformationsViz;
