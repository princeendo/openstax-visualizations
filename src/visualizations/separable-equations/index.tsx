import { useId, useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import { buildPolylinePath, clamp, createPlotTransform, formatNum } from '../shared/plot';
import {
  SEPARABLE_BOUNDS,
  SEPARABLE_PRESETS,
  buildSiblingCurves,
  buildSlopeFieldSegments,
  clampInitialPoint,
  computeDomainInfo,
  evalSeparableSlope,
  getSeparablePreset,
  sampleSeparableCurve,
  type SeparablePresetId,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  preset: SeparablePresetId;
  x0: number;
  y0: number;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'trapped-band',
    title: '1. Trapped forever between equilibria y = 0 and y = 2',
    description:
      "Inside 0 < y₀ < 2 for y' = y(2 − y), the curve rises toward y = 2 as x → +∞ and sinks toward y = 0 as x → −∞, never crossing either barrier.",
    preset: 'equilibrium-band',
    x0: 0,
    y0: 0.5,
  },
  {
    id: 'blow-up-wall',
    title: '2. Finite-time blow-up wall moves as you raise y₀',
    description:
      "For y' = 0.45y² with y₀ > 0, the solution explodes to +∞ at x* = x₀ + 1/(0.45y₀). Drag y₀ higher and watch the red vertical wall x = x* rush left toward x₀!",
    preset: 'blow-up',
    x0: 0,
    y0: 1.1,
  },
  {
    id: 'equilibrium-freezes',
    title: '3. Equilibrium line stops motion cold',
    description:
      "Set y₀ = 1 on y' = 0.6x(1 − y²) (or y₀ = 2 on the logistic model). Because dy/dx = 0 identically along y = 1, the curve stays flat forever.",
    preset: 'sine-sep',
    x0: 0,
    y0: 1.0,
  },
];

function describeRegime(
  presetId: SeparablePresetId,
  y0: number,
  asymptotes: number[],
  isEquilibrium: boolean,
): { statusTex: string; topBadge: string } {
  if (isEquilibrium) {
    return {
      statusTex: String.raw`\text{Equilibrium: } y(x) \equiv ${formatNum(y0, 1)}`,
      topBadge: `Equilibrium y = ${formatNum(y0, 1)} (dy/dx = 0)`,
    };
  }
  if (asymptotes.length === 0) {
    if (presetId === 'equilibrium-band') {
      return {
        statusTex: String.raw`\text{Global: } 0 < y(x) < 2\ \forall x`,
        topBadge: 'Trapped in (0, 2) for all x',
      };
    }
    return {
      statusTex: String.raw`\text{Global: } |y(x)| < 1\ \forall x`,
      topBadge: 'Bounded in (-1, 1) for all x',
    };
  }

  if (asymptotes.length === 1) {
    const xStar = asymptotes[0];
    return {
      statusTex: String.raw`\text{Blow-up at } x^* = ${formatNum(xStar, 2)}`,
      topBadge: `Finite-time blow-up at x* = ${formatNum(xStar, 2)}`,
    };
  }

  return {
    statusTex: String.raw`\text{Blow-up at } x = \pm ${formatNum(Math.abs(asymptotes[0]), 2)}`,
    topBadge: `Blow-up walls at x = ±${formatNum(Math.abs(asymptotes[0]), 2)}`,
  };
}

export function SeparableEquationsViz() {
  const uid = useId().replace(/:/g, '');
  const clipId = `sep-clip-${uid}`;

  const [presetId, setPresetId] = useState<SeparablePresetId>('equilibrium-band');
  const [point, setPoint] = useState<{ x0: number; y0: number }>({
    x0: getSeparablePreset('equilibrium-band').defaultX0,
    y0: getSeparablePreset('equilibrium-band').defaultY0,
  });
  const [isDragging, setIsDragging] = useState(false);
  const [activePromptId, setActivePromptId] = useState<string>('trapped-band');

  const svgRef = useRef<SVGSVGElement | null>(null);
  const meta = getSeparablePreset(presetId);

  const transform = useMemo(
    () => createPlotTransform(SEPARABLE_BOUNDS, SVG_WIDTH, SVG_HEIGHT),
    [],
  );

  const slopeSegments = useMemo(
    () => buildSlopeFieldSegments(presetId, transform, 15, 13, 9.5),
    [presetId, transform],
  );

  const siblingPaths = useMemo(
    () =>
      buildSiblingCurves(presetId, SEPARABLE_BOUNDS).map((sib) => ({
        id: sib.id,
        d: buildPolylinePath(sib.points, transform),
      })),
    [presetId, transform],
  );

  const domainInfo = useMemo(
    () => computeDomainInfo(presetId, point.x0, point.y0),
    [presetId, point.x0, point.y0],
  );

  const selectedPath = useMemo(() => {
    const pts = sampleSeparableCurve(presetId, point.x0, point.y0, SEPARABLE_BOUNDS, 240);
    return buildPolylinePath(pts, transform);
  }, [presetId, point.x0, point.y0, transform]);

  const slopeAtInitial = useMemo(
    () => evalSeparableSlope(presetId, point.x0, point.y0),
    [presetId, point.x0, point.y0],
  );

  const clientToWorld = (clientX: number, clientY: number, snapEq: boolean) => {
    const svg = svgRef.current;
    if (!svg) return point;
    const rect = svg.getBoundingClientRect();
    const sx = ((clientX - rect.left) / rect.width) * SVG_WIDTH;
    const sy = ((clientY - rect.top) / rect.height) * SVG_HEIGHT;
    return clampInitialPoint(presetId, transform.toWorldX(sx), transform.toWorldY(sy), snapEq);
  };

  const handlePointerDown = (event: React.PointerEvent<SVGSVGElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    setIsDragging(true);
    setActivePromptId('');
    setPoint(clientToWorld(event.clientX, event.clientY, true));
  };

  const handlePointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!isDragging) return;
    setPoint(clientToWorld(event.clientX, event.clientY, true));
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

  const handleSelectPreset = (nextId: SeparablePresetId) => {
    const nextMeta = getSeparablePreset(nextId);
    setPresetId(nextId);
    setPoint({ x0: nextMeta.defaultX0, y0: nextMeta.defaultY0 });
    setActivePromptId('');
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setPresetId(prompt.preset);
    setPoint(clampInitialPoint(prompt.preset, prompt.x0, prompt.y0, false));
    setActivePromptId(prompt.id);
  };

  const ptSx = transform.toScreenX(point.x0);
  const ptSy = transform.toScreenY(point.y0);

  const regime = describeRegime(
    presetId,
    point.y0,
    domainInfo.asymptotes,
    domainInfo.isEquilibrium,
  );

  const coordPillW = 148;
  const coordPillX = clamp(
    ptSx > SVG_WIDTH - 190 ? ptSx - coordPillW - 14 : ptSx + 14,
    14,
    SVG_WIDTH - coordPillW - 14,
  );
  const coordPillY = clamp(ptSy < 86 ? ptSy + 14 : ptSy - 34, 50, SVG_HEIGHT - 36);

  const topPillW = 340;
  const primaryEq = meta.equilibria[meta.equilibria.length - 1];

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Separable ODE presets">
            {SEPARABLE_PRESETS.map((p) => (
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
              onClick={() => {
                setPoint((prev) => ({ x0: prev.x0, y0: primaryEq }));
                setActivePromptId('');
              }}
            >
              Snap y₀ = {formatNum(primaryEq, 0)}
            </button>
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
        </div>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
            role="img"
            aria-label="Separable differential equation slope field, equilibrium barriers, and blow-up asymptotes"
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

              {/* Horizontal equilibrium barriers (dy/dx = 0) */}
              {meta.equilibria.map((eq) => {
                const eqSy = transform.toScreenY(eq);
                return (
                  <g key={`eq-${eq}`}>
                    <line
                      x1={0}
                      y1={eqSy}
                      x2={SVG_WIDTH}
                      y2={eqSy}
                      stroke="var(--math-area)"
                      strokeWidth={2.1}
                      strokeDasharray="7 5"
                    />
                    <rect
                      x={SVG_WIDTH - 86}
                      y={clamp(eqSy - 24, 12, SVG_HEIGHT - 30)}
                      width={74}
                      height={20}
                      rx={5}
                      fill="var(--math-callout-bg)"
                      stroke="var(--math-area)"
                      strokeWidth={1}
                    />
                    <text
                      x={SVG_WIDTH - 49}
                      y={clamp(eqSy - 24, 12, SVG_HEIGHT - 30) + 14}
                      textAnchor="middle"
                      fill="var(--math-area)"
                      fontSize="11"
                      fontWeight="700"
                      fontFamily="var(--font-mono)"
                    >
                      {`y = ${formatNum(eq, 0)}`}
                    </text>
                  </g>
                );
              })}

              {/* Sibling solution curves */}
              {siblingPaths.map((sib) => (
                <path
                  key={sib.id}
                  d={sib.d}
                  fill="none"
                  stroke="var(--math-curve)"
                  strokeWidth={1.5}
                  strokeDasharray="5 5"
                  opacity={0.26}
                />
              ))}

              {/* Vertical blow-up asymptotes x = x* */}
              {domainInfo.asymptotes
                .filter((xStar) => xStar >= SEPARABLE_BOUNDS.xMin && xStar <= SEPARABLE_BOUNDS.xMax)
                .map((xStar, idx) => {
                  const ax = transform.toScreenX(xStar);
                  const badgeW = 104;
                  const badgeX = clamp(ax - badgeW / 2, 12, SVG_WIDTH - badgeW - 12);
                  return (
                    <g key={`asymp-${idx}`}>
                      <line
                        x1={ax}
                        y1={0}
                        x2={ax}
                        y2={SVG_HEIGHT}
                        stroke="var(--math-tangent)"
                        strokeWidth={2.3}
                        strokeDasharray="6 4"
                      />
                      <rect
                        x={badgeX}
                        y={SVG_HEIGHT - 34}
                        width={badgeW}
                        height={22}
                        rx={5}
                        fill="var(--math-callout-bg)"
                        stroke="var(--math-tangent)"
                        strokeWidth={1.2}
                      />
                      <text
                        x={badgeX + badgeW / 2}
                        y={SVG_HEIGHT - 19}
                        textAnchor="middle"
                        fill="var(--math-tangent)"
                        fontSize="11"
                        fontWeight="700"
                        fontFamily="var(--font-mono)"
                      >
                        {`x* = ${formatNum(xStar, 2)}`}
                      </text>
                    </g>
                  );
                })}

              {/* Highlighted solution through (x0, y0) */}
              <path
                d={selectedPath}
                fill="none"
                stroke="var(--math-curve)"
                strokeWidth="var(--math-curve-width)"
                strokeLinecap="round"
                style={{ filter: 'var(--math-glow)' }}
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

              {/* Top-left regime status pill */}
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
                {regime.topBadge}
              </text>
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            Solution through <MathTex tex="(x_0, y_0)" /> (dashed: siblings)
          </span>
          <span className="legend-item">
            <span
              className="legend-swatch"
              style={{
                background:
                  'repeating-linear-gradient(90deg, var(--math-area) 0 5px, transparent 5px 8px)',
              }}
            />
            Equilibrium barrier (<MathTex tex="y' = 0" />)
          </span>
          <span className="legend-item">
            <span
              className="legend-swatch"
              style={{
                background:
                  'repeating-linear-gradient(90deg, var(--math-tangent) 0 5px, transparent 5px 8px)',
              }}
            />
            Blow-up asymptote <MathTex tex="x = x^*" />
          </span>
        </div>

        <div
          className="viz-controls-row"
          style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}
        >
          <div className="control-field">
            <div className="control-label-row">
              <label htmlFor="sep-x0-slider">
                Initial <MathTex tex="x_0" />
              </label>
              <span className="mono-val">{formatNum(point.x0, 2)}</span>
            </div>
            <input
              id="sep-x0-slider"
              className="range-slider"
              type="range"
              min={SEPARABLE_BOUNDS.xMin + 0.2}
              max={SEPARABLE_BOUNDS.xMax - 0.2}
              step={0.05}
              value={point.x0}
              onChange={(e) => {
                setPoint((prev) =>
                  clampInitialPoint(presetId, Number(e.target.value), prev.y0, false),
                );
                setActivePromptId('');
              }}
            />
          </div>

          <div className="control-field">
            <div className="control-label-row">
              <label htmlFor="sep-y0-slider">
                Initial <MathTex tex="y_0" />
              </label>
              <span className="mono-val">{formatNum(point.y0, 2)}</span>
            </div>
            <input
              id="sep-y0-slider"
              className="range-slider"
              type="range"
              min={SEPARABLE_BOUNDS.yMin + 0.2}
              max={SEPARABLE_BOUNDS.yMax - 0.2}
              step={0.05}
              value={point.y0}
              onChange={(e) => {
                setPoint((prev) =>
                  clampInitialPoint(presetId, prev.x0, Number(e.target.value), false),
                );
                setActivePromptId('');
              }}
            />
          </div>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <span className="eyebrow">Explore → Notice → Connect</span>
        <h2 className="panel-heading">Separable ODEs: Equilibria &amp; Finite-Time Blow-Up</h2>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Separable ODE</span>
            <MathTex tex={meta.odeTex} />
          </div>
          <div className="readout-row">
            <span>Separate variables</span>
            <MathTex tex={meta.separatedTex} />
          </div>
          <div className="readout-row">
            <span>Initial slope</span>
            <MathTex
              tex={String.raw`y'(${formatNum(point.x0, 2)}) = ${formatNum(slopeAtInitial, 3)}`}
            />
          </div>
          <div className="readout-row">
            <span>Domain behavior</span>
            <MathTex tex={regime.statusTex} />
          </div>
          {presetId === 'blow-up' && !domainInfo.isEquilibrium && (
            <div className="readout-row">
              <span>Asymptote formula</span>
              <MathTex
                tex={String.raw`x^* = ${formatNum(point.x0, 2)} + \frac{1}{0.45(${formatNum(
                  point.y0,
                  2,
                )})} = ${formatNum(domainInfo.asymptotes[0], 2)}`}
              />
            </div>
          )}
        </div>

        <div className="insight-callout">
          <strong>Equilibria vs. escape:</strong> Where <MathTex tex="g(y) = 0" />, constant lines
          act as one-way fences—distinct solutions cannot cross them. In contrast, superlinear
          growth like <MathTex tex="y' = k y^2" /> accelerates so fast that{' '}
          <MathTex tex="\int_{y_0}^{\infty} y^{-2}\,dy" /> is finite, hitting infinity at a finite{' '}
          <MathTex tex="x^*" />!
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

export default SeparableEquationsViz;
