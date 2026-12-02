import { useId, useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import { buildPolylinePath, clamp, createPlotTransform, formatNum } from '../shared/plot';
import {
  EULER_BOUNDS,
  EULER_H_MAX,
  EULER_H_MIN,
  EULER_PRESETS,
  buildDirectionField,
  clampInitialPoint,
  clampStepSize,
  computeEulerPath,
  evalSlope,
  getEulerPreset,
  sampleExactCurve,
  type EulerPresetId,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  preset: EulerPresetId;
  x0: number;
  y0: number;
  h: number;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'convex-lag',
    title: "1. Convex y' = 0.55y makes Euler always lag below",
    description:
      'For y₀ = 0.35 > 0, the solution bends upward faster than each straight tangent step—so every Euler hop lands strictly underneath the true curve.',
    preset: 'exp',
    x0: 0,
    y0: 0.35,
    h: 0.8,
  },
  {
    id: 'halve-step-order',
    title: '2. Halve h to watch error roughly halve (O(h))',
    description:
      'Click "Halve h" (from 0.8 → 0.4 → 0.2) at x₀ = 0, y₀ = 0.35. Doubling the number of steps cuts the global error at x = 4.0 roughly in half.',
    preset: 'exp',
    x0: 0,
    y0: 0.35,
    h: 0.4,
  },
  {
    id: 'coarse-wave',
    title: '3. Coarse h = 0.9 overshoots the wave',
    description:
      "On y' = cos(x) − 0.3y, huge tangent hops miss the turning points of cos(x) and oscillate with exaggerated peaks until you shrink h.",
    preset: 'wave',
    x0: -1.4,
    y0: 0.5,
    h: 0.9,
  },
];

export function DirectionFieldsEulerViz() {
  const uid = useId().replace(/:/g, '');
  const clipId = `dfe-clip-${uid}`;

  const [presetId, setPresetId] = useState<EulerPresetId>('exp');
  const [point, setPoint] = useState<{ x0: number; y0: number }>({
    x0: getEulerPreset('exp').defaultX0,
    y0: getEulerPreset('exp').defaultY0,
  });
  const [stepH, setStepH] = useState<number>(getEulerPreset('exp').defaultH);
  const [isDragging, setIsDragging] = useState(false);
  const [activePromptId, setActivePromptId] = useState<string>('convex-lag');

  const svgRef = useRef<SVGSVGElement | null>(null);
  const meta = getEulerPreset(presetId);

  const transform = useMemo(
    () => createPlotTransform(EULER_BOUNDS, SVG_WIDTH, SVG_HEIGHT),
    [],
  );

  const fieldSegments = useMemo(
    () => buildDirectionField(presetId, transform, 15, 13, 9.5),
    [presetId, transform],
  );

  const eulerResult = useMemo(
    () => computeEulerPath(presetId, point.x0, point.y0, stepH, EULER_BOUNDS.xMax),
    [presetId, point.x0, point.y0, stepH],
  );

  const eulerPolyline = useMemo(
    () => buildPolylinePath(eulerResult.points, transform),
    [eulerResult.points, transform],
  );

  const exactForwardPath = useMemo(() => {
    const pts = sampleExactCurve(
      presetId,
      point.x0,
      point.y0,
      point.x0,
      EULER_BOUNDS.xMax,
      160,
    );
    return buildPolylinePath(pts, transform);
  }, [presetId, point.x0, point.y0, transform]);

  const exactBackwardPath = useMemo(() => {
    const pts = sampleExactCurve(
      presetId,
      point.x0,
      point.y0,
      EULER_BOUNDS.xMin,
      point.x0,
      90,
    );
    return buildPolylinePath(pts, transform);
  }, [presetId, point.x0, point.y0, transform]);

  const initialSlope = useMemo(
    () => evalSlope(presetId, point.x0, point.y0),
    [presetId, point.x0, point.y0],
  );

  const clientToWorld = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return point;
    const rect = svg.getBoundingClientRect();
    const sx = ((clientX - rect.left) / rect.width) * SVG_WIDTH;
    const sy = ((clientY - rect.top) / rect.height) * SVG_HEIGHT;
    return clampInitialPoint(transform.toWorldX(sx), transform.toWorldY(sy));
  };

  const handlePointerDown = (event: React.PointerEvent<SVGSVGElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    setIsDragging(true);
    setActivePromptId('');
    setPoint(clientToWorld(event.clientX, event.clientY));
  };

  const handlePointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!isDragging) return;
    setPoint(clientToWorld(event.clientX, event.clientY));
  };

  const handlePointerUp = (event: React.PointerEvent<SVGSVGElement>) => {
    if (isDragging) {
      try {
        event.currentTarget.releasePointerCapture(event.pointerId);
      } catch {
        // Ignore if capture already released
      }
    }
    setIsDragging(false);
  };

  const handleSelectPreset = (nextId: EulerPresetId) => {
    const nextMeta = getEulerPreset(nextId);
    setPresetId(nextId);
    setPoint({ x0: nextMeta.defaultX0, y0: nextMeta.defaultY0 });
    setStepH(nextMeta.defaultH);
    setActivePromptId('');
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setPresetId(prompt.preset);
    setPoint(clampInitialPoint(prompt.x0, prompt.y0));
    setStepH(clampStepSize(prompt.h));
    setActivePromptId(prompt.id);
  };

  const ptSx = transform.toScreenX(point.x0);
  const ptSy = transform.toScreenY(point.y0);

  const endSx = transform.toScreenX(eulerResult.xEnd);
  const endEulerSy = transform.toScreenY(eulerResult.yEulerEnd);
  const endExactSy = transform.toScreenY(eulerResult.yExactEnd);

  const coordPillW = 148;
  const coordPillX = clamp(
    ptSx > SVG_WIDTH - 190 ? ptSx - coordPillW - 14 : ptSx + 14,
    14,
    SVG_WIDTH - coordPillW - 14,
  );
  const coordPillY = clamp(ptSy < 86 ? ptSy + 14 : ptSy - 34, 50, SVG_HEIGHT - 36);

  const topPillText = `h = ${formatNum(stepH, 2)}  (${eulerResult.steps} steps)  |  |Error| = ${formatNum(
    eulerResult.globalError,
    3,
  )}`;
  const topPillW = 374;

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Direction field ODE presets">
            {EULER_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                aria-label={`Preset ${p.label}`}
                className={`btn btn-sm ${presetId === p.id ? 'is-selected' : ''}`}
                onClick={() => handleSelectPreset(p.id)}
              >
                <MathTex tex={p.shortTex} />
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-sm"
              disabled={stepH <= EULER_H_MIN + 0.01}
              onClick={() => {
                setStepH((prev) => clampStepSize(prev / 2));
                setActivePromptId('');
              }}
            >
              Halve h
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                setPoint({ x0: meta.defaultX0, y0: meta.defaultY0 });
                setStepH(meta.defaultH);
                setActivePromptId('');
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
            role="img"
            aria-label="Direction field with exact flow curve and discrete Euler tangent-hop approximation"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
          >
            <defs>
              <clipPath id={clipId}>
                <rect x={0} y={0} width={SVG_WIDTH} height={SVG_HEIGHT} />
              </clipPath>
            </defs>

            <PlotGrid transform={transform} xLabel="x" yLabel="y" />

            <g clipPath={`url(#${clipId})`}>
              {/* Direction field ticks */}
              {fieldSegments.map((seg, idx) => (
                <line
                  key={`df-${idx}`}
                  x1={seg.x1}
                  y1={seg.y1}
                  x2={seg.x2}
                  y2={seg.y2}
                  stroke="var(--math-axis)"
                  strokeWidth={1.45}
                  strokeLinecap="round"
                  opacity={0.46}
                />
              ))}

              {/* Saddle asymptote y = x - 1 */}
              {presetId === 'saddle' && (
                <line
                  x1={transform.toScreenX(EULER_BOUNDS.xMin)}
                  y1={transform.toScreenY(EULER_BOUNDS.xMin - 1)}
                  x2={transform.toScreenX(EULER_BOUNDS.xMax)}
                  y2={transform.toScreenY(EULER_BOUNDS.xMax - 1)}
                  stroke="var(--math-area)"
                  strokeWidth={1.8}
                  strokeDasharray="7 5"
                  opacity={0.65}
                />
              )}

              {/* Backward exact trajectory (faint dashed) */}
              <path
                d={exactBackwardPath}
                fill="none"
                stroke="var(--math-curve)"
                strokeWidth={1.8}
                strokeDasharray="5 5"
                opacity={0.35}
              />

              {/* Forward exact flow curve */}
              <path
                d={exactForwardPath}
                fill="none"
                stroke="var(--math-curve)"
                strokeWidth="var(--math-curve-width)"
                strokeLinecap="round"
                style={{ filter: 'var(--math-glow)' }}
              />

              {/* Vertical global error segment at xEnd */}
              <line
                x1={endSx}
                y1={endEulerSy}
                x2={endSx}
                y2={endExactSy}
                stroke="var(--math-secant)"
                strokeWidth={2.6}
                strokeDasharray="4 3"
              />
              <circle
                cx={endSx}
                cy={endExactSy}
                r={5}
                fill="var(--math-curve)"
                stroke="var(--math-handle-ring)"
                strokeWidth={1.8}
              />

              {/* Euler polygonal path */}
              <path
                d={eulerPolyline}
                fill="none"
                stroke="var(--math-tangent)"
                strokeWidth={2.6}
                strokeLinejoin="round"
                strokeLinecap="round"
              />

              {/* Euler step vertices */}
              {eulerResult.points.slice(1).map((pt, idx) => (
                <circle
                  key={`ev-${idx}`}
                  cx={transform.toScreenX(pt.x)}
                  cy={transform.toScreenY(pt.y)}
                  r={4.2}
                  fill="var(--math-tangent)"
                  stroke="var(--math-handle-ring)"
                  strokeWidth={1.5}
                />
              ))}

              {/* Draggable initial condition (x0, y0) */}
              <g style={{ cursor: isDragging ? 'grabbing' : 'grab' }}>
                <circle cx={ptSx} cy={ptSy} r={22} fill="transparent" />
                <circle
                  cx={ptSx}
                  cy={ptSy}
                  r={9}
                  fill="var(--math-handle-p)"
                  stroke="var(--math-handle-ring)"
                  strokeWidth={2.6}
                />
              </g>

              {/* Coordinate badge near handle */}
              <rect
                x={coordPillX}
                y={coordPillY}
                width={coordPillW}
                height={24}
                rx={6}
                fill="var(--math-callout-bg)"
                stroke="var(--math-handle-p)"
              />
              <text
                x={coordPillX + coordPillW / 2}
                y={coordPillY + 16}
                textAnchor="middle"
                fill="var(--math-handle-p)"
                fontSize="11.5"
                fontWeight="700"
                fontFamily="var(--font-mono)"
              >
                {`(${formatNum(point.x0, 2)}, ${formatNum(point.y0, 2)})`}
              </text>

              {/* Top-left step + global error readout pill */}
              <rect
                x={14}
                y={14}
                width={topPillW}
                height={28}
                rx={7}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
              />
              <text
                x={14 + topPillW / 2}
                y={32}
                textAnchor="middle"
                fill="var(--text-primary)"
                fontSize="11.5"
                fontWeight="700"
                fontFamily="var(--font-mono)"
              >
                {topPillText}
              </text>
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            Exact solution <MathTex tex="y(x)" />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-tangent)' }} />
            Euler polygonal steps (<MathTex tex="y_{k+1} = y_k + h\,f(x_k, y_k)" />)
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-secant)' }} />
            Global error at <MathTex tex="x_{\text{end}}" />
          </span>
        </div>

        <div className="viz-controls-row">
          <div className="control-field">
            <div className="control-label-row">
              <label htmlFor="dfe-x0-slider">
                Start <MathTex tex="x_0" />
              </label>
              <span className="mono-val">{formatNum(point.x0, 2)}</span>
            </div>
            <input
              id="dfe-x0-slider"
              className="range-slider"
              type="range"
              min={EULER_BOUNDS.xMin + 0.2}
              max={EULER_BOUNDS.xMax - 1.0}
              step={0.05}
              value={point.x0}
              onChange={(e) => {
                setPoint((prev) => clampInitialPoint(Number(e.target.value), prev.y0));
                setActivePromptId('');
              }}
            />
          </div>

          <div className="control-field">
            <div className="control-label-row">
              <label htmlFor="dfe-y0-slider">
                Start <MathTex tex="y_0" />
              </label>
              <span className="mono-val">{formatNum(point.y0, 2)}</span>
            </div>
            <input
              id="dfe-y0-slider"
              className="range-slider"
              type="range"
              min={EULER_BOUNDS.yMin + 0.2}
              max={EULER_BOUNDS.yMax - 0.2}
              step={0.05}
              value={point.y0}
              onChange={(e) => {
                setPoint((prev) => clampInitialPoint(prev.x0, Number(e.target.value)));
                setActivePromptId('');
              }}
            />
          </div>

          <div className="control-field">
            <div className="control-label-row">
              <label htmlFor="dfe-h-slider">
                Step size <MathTex tex="h" />
              </label>
              <span className="mono-val">{formatNum(stepH, 2)}</span>
            </div>
            <input
              id="dfe-h-slider"
              className="range-slider"
              type="range"
              min={EULER_H_MIN}
              max={EULER_H_MAX}
              step={0.05}
              value={stepH}
              onChange={(e) => {
                setStepH(clampStepSize(Number(e.target.value)));
                setActivePromptId('');
              }}
            />
          </div>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <span className="eyebrow">Explore → Notice → Connect</span>
        <h2 className="panel-heading">Direction Fields &amp; Euler&apos;s Method</h2>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>ODE</span>
            <MathTex tex={meta.odeTex} />
          </div>
          <div className="readout-row">
            <span>Initial slope</span>
            <MathTex
              tex={String.raw`f(${formatNum(point.x0, 2)}, ${formatNum(point.y0, 2)}) = ${formatNum(
                initialSlope,
                3,
              )}`}
            />
          </div>
          <div className="readout-row">
            <span>Euler endpoint</span>
            <MathTex
              tex={String.raw`y_{\text{Euler}}(${formatNum(eulerResult.xEnd, 2)}) = ${formatNum(
                eulerResult.yEulerEnd,
                3,
              )}`}
            />
          </div>
          <div className="readout-row">
            <span>Exact endpoint</span>
            <MathTex
              tex={String.raw`y_{\text{exact}}(${formatNum(eulerResult.xEnd, 2)}) = ${formatNum(
                eulerResult.yExactEnd,
                3,
              )}`}
            />
          </div>
          <div className="readout-row">
            <span>Global error</span>
            <MathTex
              tex={String.raw`\left|y_{\text{Euler}}(${formatNum(
                eulerResult.xEnd,
                2,
              )}) - y_{\text{exact}}(${formatNum(eulerResult.xEnd, 2)})\right| = ${formatNum(
                eulerResult.globalError,
                4,
              )}`}
            />
          </div>
        </div>

        <div className="insight-callout">
          <strong>Why Euler drifts:</strong> Euler&apos;s method follows the current direction-field
          arrow blindly for a whole step <MathTex tex="h" /> before checking the slope again. When
          the true curve bends (curvature), tangent hops lag behind—but cutting <MathTex tex="h" />{' '}
          in half cuts that accumulated drift roughly in half (<MathTex tex="O(h)" />).
        </div>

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

export default DirectionFieldsEulerViz;
