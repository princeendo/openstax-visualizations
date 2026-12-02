import { useId, useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import { buildPolylinePath, clamp, createPlotTransform, formatNum } from '../shared/plot';
import {
  DIFF_EQ_BASICS_BOUNDS,
  DIFF_EQ_BASICS_PRESETS,
  buildGhostFamilyCurves,
  buildScreenTangentSegment,
  buildSlopeFieldSegments,
  clampInitialPoint,
  evalFieldSlope,
  evalSolutionDerivative,
  getDiffEqBasicsPreset,
  sampleSolutionCurve,
  type DiffEqBasicsPresetId,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  preset: DiffEqBasicsPresetId;
  x0: number;
  y0: number;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'exp-equilibrium',
    title: '1. Exponential equilibrium at y = 0',
    description:
      "Set y₀ = 0 on y' = 0.6y. Every tick along the x-axis is flat (F(x, 0) = 0), so the constant curve y ≡ 0 satisfies y' = 0.6y everywhere.",
    preset: 'exp-growth',
    x0: 0,
    y0: 0,
  },
  {
    id: 'orthogonal-circles',
    title: '2. Orthogonal slope field for circles y′ = −x/y',
    description:
      'At (1.2, 1.6), the radius vector has slope 1.6/1.2 = 4/3 while F(x₀, y₀) = −1.2/1.6 = −3/4. Their product is −1, forcing every curve into a circle x² + y² = R².',
    preset: 'circle-slope',
    x0: 1.2,
    y0: 1.6,
  },
  {
    id: 'attracting-line',
    title: '3. Line y = x − 1 attracts all curves',
    description:
      "For y' = −y + x, the exact solution is y = x − 1 + C e⁻ˣ. Drag (x₀, y₀) anywhere and watch the decaying C e⁻ˣ term pull the curve onto the diagonal y = x − 1.",
    preset: 'linear-decay',
    x0: -1.4,
    y0: 1.6,
  },
];

function buildParticularSolutionTex(
  presetId: DiffEqBasicsPresetId,
  x0: number,
  y0: number,
): string {
  switch (presetId) {
    case 'exp-growth': {
      const c = y0 * Math.exp(-0.6 * x0);
      return String.raw`y(x) = ${formatNum(c, 2)}\,e^{0.6x}`;
    }
    case 'circle-slope': {
      const rSq = x0 * x0 + y0 * y0;
      const sign = y0 >= 0 ? '' : '-';
      return String.raw`y(x) = ${sign}\sqrt{${formatNum(rSq, 2)} - x^2}`;
    }
    case 'linear-decay': {
      const c = (y0 - x0 + 1) * Math.exp(x0);
      const sign = c >= 0 ? '+' : '-';
      return String.raw`y(x) = x - 1 ${sign} ${formatNum(Math.abs(c), 2)}\,e^{-x}`;
    }
  }
}

function buildRhsFormulaTex(
  presetId: DiffEqBasicsPresetId,
  x0: number,
  y0: number,
  rhs: number | null,
): string {
  const rhsStr = rhs === null ? String.raw`\text{undef}` : formatNum(rhs, 3);
  switch (presetId) {
    case 'exp-growth':
      return String.raw`0.6(${formatNum(y0, 2)}) = ${rhsStr}`;
    case 'circle-slope':
      return String.raw`-\frac{${formatNum(x0, 2)}}{${formatNum(y0, 2)}} = ${rhsStr}`;
    case 'linear-decay':
      return String.raw`-(${formatNum(y0, 2)}) + (${formatNum(x0, 2)}) = ${rhsStr}`;
  }
}

export function DiffEqBasicsViz() {
  const uid = useId().replace(/:/g, '');
  const clipId = `deb-clip-${uid}`;

  const [presetId, setPresetId] = useState<DiffEqBasicsPresetId>('exp-growth');
  const [point, setPoint] = useState<{ x0: number; y0: number }>({
    x0: getDiffEqBasicsPreset('exp-growth').defaultX0,
    y0: getDiffEqBasicsPreset('exp-growth').defaultY0,
  });
  const [isDragging, setIsDragging] = useState(false);
  const [activePromptId, setActivePromptId] = useState<string>('');

  const svgRef = useRef<SVGSVGElement | null>(null);
  const meta = getDiffEqBasicsPreset(presetId);

  const transform = useMemo(
    () => createPlotTransform(DIFF_EQ_BASICS_BOUNDS, SVG_WIDTH, SVG_HEIGHT),
    [],
  );

  const slopeSegments = useMemo(
    () => buildSlopeFieldSegments(presetId, transform, 15, 13, 9.5),
    [presetId, transform],
  );

  const ghostPaths = useMemo(
    () =>
      buildGhostFamilyCurves(presetId, DIFF_EQ_BASICS_BOUNDS).map((curve) => ({
        id: curve.id,
        d: buildPolylinePath(curve.points, transform),
      })),
    [presetId, transform],
  );

  const selectedPath = useMemo(() => {
    const pts = sampleSolutionCurve(presetId, point.x0, point.y0, DIFF_EQ_BASICS_BOUNDS, 200);
    return buildPolylinePath(pts, transform);
  }, [presetId, point.x0, point.y0, transform]);

  const lhsSlope = useMemo(
    () => evalSolutionDerivative(presetId, point.x0, point.y0, point.x0),
    [presetId, point.x0, point.y0],
  );
  const rhsSlope = useMemo(
    () => evalFieldSlope(presetId, point.x0, point.y0),
    [presetId, point.x0, point.y0],
  );

  const tangentSegment = useMemo(
    () => buildScreenTangentSegment(point.x0, point.y0, lhsSlope, transform, 70),
    [point.x0, point.y0, lhsSlope, transform],
  );

  const clientToWorld = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return point;
    const rect = svg.getBoundingClientRect();
    const sx = ((clientX - rect.left) / rect.width) * SVG_WIDTH;
    const sy = ((clientY - rect.top) / rect.height) * SVG_HEIGHT;
    return clampInitialPoint(presetId, transform.toWorldX(sx), transform.toWorldY(sy));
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

  const handleSelectPreset = (nextId: DiffEqBasicsPresetId) => {
    const nextMeta = getDiffEqBasicsPreset(nextId);
    setPresetId(nextId);
    setPoint({ x0: nextMeta.defaultX0, y0: nextMeta.defaultY0 });
    setActivePromptId('');
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setPresetId(prompt.preset);
    setPoint(clampInitialPoint(prompt.preset, prompt.x0, prompt.y0));
    setActivePromptId(prompt.id);
  };

  const ptSx = transform.toScreenX(point.x0);
  const ptSy = transform.toScreenY(point.y0);
  const originSx = transform.toScreenX(0);
  const originSy = transform.toScreenY(0);

  const coordLabel = `(${formatNum(point.x0, 2)}, ${formatNum(point.y0, 2)})`;
  const pillW = 148;
  const pillX = clamp(
    ptSx > SVG_WIDTH - 190 ? ptSx - pillW - 14 : ptSx + 14,
    14,
    SVG_WIDTH - pillW - 14,
  );
  const pillY = clamp(ptSy < 86 ? ptSy + 14 : ptSy - 34, 50, SVG_HEIGHT - 36);

  const verifyLabel = `LHS y'(x0) = ${formatNum(lhsSlope ?? NaN, 3)}  |  RHS F = ${formatNum(
    rhsSlope ?? NaN,
    3,
  )}`;
  const verifyW = 356;

  const slopeDiff =
    lhsSlope !== null && rhsSlope !== null ? Math.abs(lhsSlope - rhsSlope) : 0;

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Differential equation presets">
            {DIFF_EQ_BASICS_PRESETS.map((p) => (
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
              setPoint({ x0: meta.defaultX0, y0: meta.defaultY0 });
              setActivePromptId('');
            }}
          >
            Reset
          </button>
        </div>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
            role="img"
            aria-label="Slope field, family of solutions, and draggable initial point verifying y' = F(x, y)"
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
              {/* Slope field ticks */}
              {slopeSegments.map((seg, idx) => (
                <line
                  key={`sf-${idx}`}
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

              {/* Special geometric guide per preset */}
              {presetId === 'linear-decay' && (
                <line
                  x1={transform.toScreenX(DIFF_EQ_BASICS_BOUNDS.xMin)}
                  y1={transform.toScreenY(DIFF_EQ_BASICS_BOUNDS.xMin - 1)}
                  x2={transform.toScreenX(DIFF_EQ_BASICS_BOUNDS.xMax)}
                  y2={transform.toScreenY(DIFF_EQ_BASICS_BOUNDS.xMax - 1)}
                  stroke="var(--math-area)"
                  strokeWidth={2}
                  strokeDasharray="7 5"
                  opacity={0.75}
                />
              )}

              {presetId === 'exp-growth' && (
                <line
                  x1={0}
                  y1={originSy}
                  x2={SVG_WIDTH}
                  y2={originSy}
                  stroke="var(--math-area)"
                  strokeWidth={1.8}
                  strokeDasharray="7 5"
                  opacity={0.65}
                />
              )}

              {presetId === 'circle-slope' && (
                <line
                  x1={originSx}
                  y1={originSy}
                  x2={ptSx}
                  y2={ptSy}
                  stroke="var(--math-secant)"
                  strokeWidth={1.8}
                  strokeDasharray="5 4"
                  opacity={0.85}
                />
              )}

              {/* 5 faint solution family curves */}
              {ghostPaths.map((ghost) => (
                <path
                  key={ghost.id}
                  d={ghost.d}
                  fill="none"
                  stroke="var(--math-curve)"
                  strokeWidth={1.5}
                  strokeDasharray="5 5"
                  opacity={0.25}
                />
              ))}

              {/* Active particular solution passing through (x0, y0) */}
              <path
                d={selectedPath}
                fill="none"
                stroke="var(--math-curve)"
                strokeWidth="var(--math-curve-width)"
                strokeLinecap="round"
                style={{ filter: 'var(--math-glow)' }}
              />

              {/* Tangent line segment at (x0, y0) matching F(x0, y0) */}
              <line
                x1={tangentSegment.x1}
                y1={tangentSegment.y1}
                x2={tangentSegment.x2}
                y2={tangentSegment.y2}
                stroke="var(--math-tangent)"
                strokeWidth={2.8}
                strokeLinecap="round"
              />

              {/* Draggable initial point (x0, y0) */}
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
                {coordLabel}
              </text>

              {/* Top-left slope verification readout pill */}
              <rect
                x={14}
                y={14}
                width={verifyW}
                height={28}
                rx={7}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
              />
              <text
                x={14 + verifyW / 2}
                y={32}
                textAnchor="middle"
                fill="var(--text-primary)"
                fontSize="11.5"
                fontWeight="700"
                fontFamily="var(--font-mono)"
              >
                {verifyLabel}
              </text>
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            Particular solution through <MathTex tex="(x_0, y_0)" /> (dashed: family)
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-tangent)' }} />
            Tangent slope <MathTex tex="y'(x_0) = F(x_0, y_0)" />
          </span>
          {presetId === 'circle-slope' ? (
            <span className="legend-item">
              <span className="legend-swatch" style={{ background: 'var(--math-secant)' }} />
              Radius vector <MathTex tex="\perp" /> tangent
            </span>
          ) : (
            <span className="legend-item">
              <span
                className="legend-swatch"
                style={{
                  background:
                    'repeating-linear-gradient(90deg, var(--math-area) 0 5px, transparent 5px 8px)',
                }}
              />
              {presetId === 'exp-growth' ? (
                <>
                  Equilibrium <MathTex tex="y = 0" />
                </>
              ) : (
                <>
                  Attracting line <MathTex tex="y = x - 1" />
                </>
              )}
            </span>
          )}
        </div>

        <div
          className="viz-controls-row"
          style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}
        >
          <div className="control-field">
            <div className="control-label-row">
              <label htmlFor="deb-x0-slider">
                Initial <MathTex tex="x_0" />
              </label>
              <span className="mono-val">{formatNum(point.x0, 2)}</span>
            </div>
            <input
              id="deb-x0-slider"
              className="range-slider"
              type="range"
              min={DIFF_EQ_BASICS_BOUNDS.xMin + 0.2}
              max={DIFF_EQ_BASICS_BOUNDS.xMax - 0.2}
              step={0.05}
              value={point.x0}
              onChange={(e) => {
                setPoint((prev) =>
                  clampInitialPoint(presetId, Number(e.target.value), prev.y0),
                );
                setActivePromptId('');
              }}
            />
          </div>

          <div className="control-field">
            <div className="control-label-row">
              <label htmlFor="deb-y0-slider">
                Initial <MathTex tex="y_0" />
              </label>
              <span className="mono-val">{formatNum(point.y0, 2)}</span>
            </div>
            <input
              id="deb-y0-slider"
              className="range-slider"
              type="range"
              min={DIFF_EQ_BASICS_BOUNDS.yMin + 0.2}
              max={DIFF_EQ_BASICS_BOUNDS.yMax - 0.2}
              step={0.05}
              value={point.y0}
              onChange={(e) => {
                setPoint((prev) =>
                  clampInitialPoint(presetId, prev.x0, Number(e.target.value)),
                );
                setActivePromptId('');
              }}
            />
          </div>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <span className="eyebrow">Explore → Notice → Connect</span>
        <h2 className="panel-heading">Differential Equations: Slope Verification &amp; Families</h2>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Differential eq.</span>
            <MathTex tex={meta.odeTex} />
          </div>
          <div className="readout-row">
            <span>General family</span>
            <MathTex tex={meta.generalFamilyTex} />
          </div>
          <div className="readout-row">
            <span>Through (x₀, y₀)</span>
            <MathTex tex={buildParticularSolutionTex(presetId, point.x0, point.y0)} />
          </div>
          <div className="readout-row">
            <span>LHS = y&apos;(x₀)</span>
            <MathTex
              tex={String.raw`y'(${formatNum(point.x0, 2)}) = ${
                lhsSlope === null ? String.raw`\text{undef}` : formatNum(lhsSlope, 3)
              }`}
            />
          </div>
          <div className="readout-row">
            <span>RHS = F(x₀, y₀)</span>
            <MathTex tex={buildRhsFormulaTex(presetId, point.x0, point.y0, rhsSlope)} />
          </div>
          <div className="readout-row">
            <span>Verification</span>
            <MathTex
              tex={String.raw`|\text{LHS} - \text{RHS}| = ${formatNum(slopeDiff, 3)}`}
            />
          </div>
        </div>

        <div className="insight-callout">
          <strong>What a solution curve means:</strong> A function <MathTex tex="y(x)" /> solves{' '}
          <MathTex tex="y' = F(x, y)" /> if and only if its tangent line matches the slope field
          tick at every point it passes through. Drag <MathTex tex="(x_0, y_0)" /> to pick one
          unique curve out of the whole family.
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

export default DiffEqBasicsViz;
