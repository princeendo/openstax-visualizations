import { useId, useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import { buildPolylinePath, clamp, createPlotTransform, formatNum } from '../shared/plot';
import {
  ANTIDERIVATIVE_BOUNDS,
  ANTIDERIVATIVE_PRESETS,
  GHOST_CONSTANTS,
  buildSlopeFieldSegments,
  clampInitialPoint,
  computeConstantC,
  evalAntiderivative,
  evalBaseAntiderivative,
  evalDerivative,
  getAntiderivativePreset,
  sampleAntiderivativeCurve,
  type AntiderivativePresetId,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  preset: AntiderivativePresetId;
  x0: number;
  y0: number;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'vertical-shift',
    title: '1. Vertical shift only—never changes slope!',
    description:
      'Drag (x₀, y₀) straight up or down on f(x) = x. All curves F(x) = ½x² + C remain perfectly parallel vertical copies because d/dx(C) = 0.',
    preset: 'parabola',
    x0: 1.0,
    y0: 2.5,
  },
  {
    id: 'column-tilt',
    title: '2. Notice every tick in a column has the same tilt',
    description:
      'Since f(x) = 0.75x² − 1 depends only on x and not on y, every slope tick along the highlighted vertical column x = x₀ shares the exact same angle.',
    preset: 'cubic',
    x0: 1.5,
    y0: 0.5,
  },
  {
    id: 'pin-f0-one',
    title: '3. Pin F(0) = 1 (careful: C is not always y₀!)',
    description:
      'At (0, 1) for f(x) = 0.7e^(0.5x), the base antiderivative 1.4e^(0.5x) already equals 1.4 at x = 0—so pinning F(0) = 1 forces C = 1 − 1.4 = −0.4.',
    preset: 'exp',
    x0: 0,
    y0: 1.0,
  },
];

export function AntiderivativesFamilyViz() {
  const uid = useId().replace(/:/g, '');
  const clipId = `af-clip-${uid}`;

  const [presetId, setPresetId] = useState<AntiderivativePresetId>('parabola');
  const [point, setPoint] = useState<{ x0: number; y0: number }>({
    x0: getAntiderivativePreset('parabola').defaultX0,
    y0: getAntiderivativePreset('parabola').defaultY0,
  });
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [activePromptId, setActivePromptId] = useState<string>('');

  const svgRef = useRef<SVGSVGElement | null>(null);
  const meta = getAntiderivativePreset(presetId);

  const transform = useMemo(
    () => createPlotTransform(ANTIDERIVATIVE_BOUNDS, SVG_WIDTH, SVG_HEIGHT),
    [],
  );

  const constantC = useMemo(
    () => computeConstantC(presetId, point.x0, point.y0),
    [presetId, point.x0, point.y0],
  );
  const slopeAtX0 = useMemo(() => evalDerivative(presetId, point.x0), [presetId, point.x0]);
  const fBaseAtX0 = useMemo(
    () => evalBaseAntiderivative(presetId, point.x0),
    [presetId, point.x0],
  );

  const slopeSegments = useMemo(
    () => buildSlopeFieldSegments(presetId, transform, 15, 13, 10),
    [presetId, transform],
  );

  const ghostPaths = useMemo(
    () =>
      GHOST_CONSTANTS.map((cVal) => ({
        cVal,
        d: buildPolylinePath(
          sampleAntiderivativeCurve(
            presetId,
            cVal,
            ANTIDERIVATIVE_BOUNDS.xMin,
            ANTIDERIVATIVE_BOUNDS.xMax,
            150,
          ),
          transform,
        ),
      })),
    [presetId, transform],
  );

  const selectedPath = useMemo(() => {
    const pts = sampleAntiderivativeCurve(
      presetId,
      constantC,
      ANTIDERIVATIVE_BOUNDS.xMin,
      ANTIDERIVATIVE_BOUNDS.xMax,
      180,
    );
    return buildPolylinePath(pts, transform);
  }, [presetId, constantC, transform]);

  const clientToWorldPoint = (clientX: number, clientY: number) => {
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
    setPoint(clientToWorldPoint(event.clientX, event.clientY));
  };

  const handlePointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!isDragging) return;
    setPoint(clientToWorldPoint(event.clientX, event.clientY));
  };

  const handlePointerUp = (event: React.PointerEvent<SVGSVGElement>) => {
    if (isDragging) {
      try {
        event.currentTarget.releasePointerCapture(event.pointerId);
      } catch {
        // Ignore if already released
      }
    }
    setIsDragging(false);
  };

  const handleSelectPreset = (nextId: AntiderivativePresetId) => {
    const nextMeta = getAntiderivativePreset(nextId);
    setPresetId(nextId);
    setPoint({ x0: nextMeta.defaultX0, y0: nextMeta.defaultY0 });
    setActivePromptId('');
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setPresetId(prompt.preset);
    setPoint(clampInitialPoint(prompt.x0, prompt.y0));
    setActivePromptId(prompt.id);
  };

  const ptSx = transform.toScreenX(point.x0);
  const ptSy = transform.toScreenY(point.y0);

  // Tangent line segment at (x0, y0)
  const tanDx = 0.85;
  const tanX1 = point.x0 - tanDx;
  const tanY1 = point.y0 + slopeAtX0 * (tanX1 - point.x0);
  const tanX2 = point.x0 + tanDx;
  const tanY2 = point.y0 + slopeAtX0 * (tanX2 - point.x0);

  // Column highlight threshold (half of one slope-field column spacing)
  const colHalfStep = (ANTIDERIVATIVE_BOUNDS.xMax - ANTIDERIVATIVE_BOUNDS.xMin) / 30;

  // Pill placement near draggable point
  const pillW = 196;
  const pillX = clamp(ptSx + 14, 14, SVG_WIDTH - pillW - 14);
  const pillY = clamp(ptSy - 34, 48, SVG_HEIGHT - 36);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Derivative slope-field presets">
            {ANTIDERIVATIVE_PRESETS.map((p) => (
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

          <button
            type="button"
            className="btn btn-sm"
            onClick={() => {
              setPoint({ x0: 0, y0: evalAntiderivative(presetId, 0, 0) });
              setActivePromptId('');
            }}
          >
            Set C = 0
          </button>
        </div>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
            role="img"
            aria-label="Slope field and parallel antiderivative family F(x) + C with draggable initial point"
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
              {/* Vertical column guide through x0 */}
              <line
                x1={ptSx}
                y1={0}
                x2={ptSx}
                y2={SVG_HEIGHT}
                stroke="var(--math-secant)"
                strokeWidth={1.2}
                strokeDasharray="4 4"
                opacity={0.55}
              />

              {/* Slope field segments */}
              {slopeSegments.map((seg, idx) => {
                const inSelectedColumn = Math.abs(seg.wx - point.x0) <= colHalfStep;
                return (
                  <line
                    key={`sf-${idx}`}
                    x1={seg.x1}
                    y1={seg.y1}
                    x2={seg.x2}
                    y2={seg.y2}
                    stroke={inSelectedColumn ? 'var(--math-secant)' : 'var(--math-axis)'}
                    strokeWidth={inSelectedColumn ? 2.1 : 1.4}
                    strokeLinecap="round"
                    opacity={inSelectedColumn ? 0.9 : 0.45}
                  />
                );
              })}

              {/* Ghost parallel family curves F(x) + C_k */}
              {ghostPaths.map((ghost) => (
                <path
                  key={`ghost-${ghost.cVal}`}
                  d={ghost.d}
                  fill="none"
                  stroke="var(--math-curve)"
                  strokeWidth={1.6}
                  strokeDasharray="5 5"
                  opacity={0.28}
                />
              ))}

              {/* Unique antiderivative F(x) + C passing through (x0, y0) */}
              <path
                d={selectedPath}
                fill="none"
                stroke="var(--math-curve)"
                strokeWidth="var(--math-curve-width)"
                style={{ filter: 'var(--math-glow)' }}
              />

              {/* Tangent at initial point (x0, y0) */}
              <line
                x1={transform.toScreenX(tanX1)}
                y1={transform.toScreenY(tanY1)}
                x2={transform.toScreenX(tanX2)}
                y2={transform.toScreenY(tanY2)}
                stroke="var(--math-tangent)"
                strokeWidth={2.6}
                strokeLinecap="round"
              />

              {/* Draggable initial point (x0, y0) */}
              <circle
                cx={ptSx}
                cy={ptSy}
                r={9}
                fill="var(--math-handle-p)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2.5}
                style={{ cursor: 'grab' }}
              />

              {/* Floating badge for (x0, y0) */}
              <rect
                x={pillX}
                y={pillY}
                width={pillW}
                height={24}
                rx={6}
                fill="var(--math-callout-bg)"
                stroke="var(--math-handle-p)"
              />
              <text
                x={pillX + pillW / 2}
                y={pillY + 16}
                textAnchor="middle"
                fill="var(--math-handle-p)"
                fontSize="11.5"
                fontWeight="700"
                fontFamily="var(--font-mono)"
              >
                {`(${formatNum(point.x0, 2)}, ${formatNum(point.y0, 2)})  C = ${formatNum(
                  constantC,
                  2,
                )}`}
              </text>

              {/* Top-left slope badge */}
              <rect
                x={14}
                y={14}
                width={266}
                height={28}
                rx={7}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
              />
              <text
                x={26}
                y={32}
                fill="var(--text-primary)"
                fontSize="12"
                fontWeight="700"
                fontFamily="var(--font-mono)"
              >
                {`Column slope f(x₀) = ${formatNum(slopeAtX0, 3)}`}
              </text>
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            Selected <MathTex tex="F(x) + C" /> (dashed: <MathTex tex="C_k \in \{-2,\dots,2\}" />)
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-tangent)' }} />
            Slope <MathTex tex="f(x_0)" /> at <MathTex tex="(x_0, y_0)" />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-secant)' }} />
            Vertical column <MathTex tex="x = x_0" />
          </span>
        </div>

        <div className="viz-controls-row">
          <div className="control-field">
            <div className="control-label-row">
              <label htmlFor="af-x0-slider">
                Initial <MathTex tex="x_0" />
              </label>
              <span className="mono-val">{formatNum(point.x0, 2)}</span>
            </div>
            <input
              id="af-x0-slider"
              className="range-slider"
              type="range"
              min={ANTIDERIVATIVE_BOUNDS.xMin + 0.2}
              max={ANTIDERIVATIVE_BOUNDS.xMax - 0.2}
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
              <label htmlFor="af-y0-slider">
                Initial <MathTex tex="y_0" />
              </label>
              <span className="mono-val">{formatNum(point.y0, 2)}</span>
            </div>
            <input
              id="af-y0-slider"
              className="range-slider"
              type="range"
              min={ANTIDERIVATIVE_BOUNDS.yMin + 0.2}
              max={ANTIDERIVATIVE_BOUNDS.yMax - 0.2}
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
              <label htmlFor="af-c-slider">
                Constant <MathTex tex="C" />
              </label>
              <span className="mono-val">{formatNum(constantC, 2)}</span>
            </div>
            <input
              id="af-c-slider"
              className="range-slider"
              type="range"
              min={-3.5}
              max={3.5}
              step={0.05}
              value={clamp(constantC, -3.5, 3.5)}
              onChange={(e) => {
                const nextC = Number(e.target.value);
                setPoint((prev) =>
                  clampInitialPoint(prev.x0, evalAntiderivative(presetId, prev.x0, nextC)),
                );
                setActivePromptId('');
              }}
            />
          </div>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <span className="eyebrow">Explore → Notice → Connect</span>
        <h2 className="panel-heading">Antiderivative Family (+C) &amp; Slope Field</h2>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Given slope</span>
            <MathTex tex={meta.fTex} />
          </div>
          <div className="readout-row">
            <span>General family</span>
            <MathTex tex={meta.familyTex} />
          </div>
          <div className="readout-row">
            <span>Initial condition</span>
            <MathTex
              tex={String.raw`F(${formatNum(point.x0, 2)}) = ${formatNum(point.y0, 2)}`}
            />
          </div>
          <div className="readout-row">
            <span>Solve for C</span>
            <MathTex
              tex={String.raw`C = ${formatNum(point.y0, 2)} - (${formatNum(
                fBaseAtX0,
                2,
              )}) = ${formatNum(constantC, 2)}`}
            />
          </div>
          <div className="readout-row">
            <span>Local slope</span>
            <MathTex
              tex={String.raw`F'(${formatNum(point.x0, 2)}) = ${formatNum(slopeAtX0, 3)}`}
            />
          </div>
        </div>

        <div className="insight-callout">
          <strong>Why +C exists:</strong> Differentiating erases any constant vertical shift, so
          reversing the derivative gives an entire parallel stack of curves sharing the exact same
          slope field. Pinning one point <MathTex tex="(x_0, y_0)" /> locks in a single{' '}
          <MathTex tex="C" />.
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

export default AntiderivativesFamilyViz;
