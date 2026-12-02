import { useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import { buildPolylinePath, clamp, createPlotTransform, formatNum } from '../shared/plot';
import {
  IS_VIEWPORT,
  STRATEGY_GROUPS,
  clampBoundForIntegrand,
  computeExactStrategyIntegral,
  getIntegrand,
  getIntegrandsByGroup,
  sampleStrategyCurve,
  type IntegrandId,
  type StrategyGroupId,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  group: StrategyGroupId;
  primaryId: IntegrandId;
  b: number;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'arctan-to-ln',
    title: '1. How one factor of x turns arctan into ln',
    description:
      'Compare 1/(x² + 1) (solid blue) with x/(x² + 1) (amber). Adding x in the numerator matches d/dx(x² + 1) = 2x, flipping arctan(x) into ½ ln(x² + 1)!',
    group: 'rational-trio',
    primaryId: 'arctan',
    b: 2.0,
  },
  {
    id: 'poles-at-plus-minus-1',
    title: '2. Factoring x² − 1 creates poles at ±1',
    description:
      'Changing +1 to −1 in 1/(x² − 1) factors the denominator into (x − 1)(x + 1). Vertical asymptotes appear at x = ±1, demanding partial fractions.',
    group: 'rational-trio',
    primaryId: 'pfd-rat',
    b: 2.4,
  },
  {
    id: 'exp-tail-decay',
    title: '3. x e^(−x²) vs x e^(−x) tail decay',
    description:
      'x e^(−x²) solves directly by u = −x² and collapses rapidly after x = 1.5, whereas x e^(−x) needs integration by parts and decays far more slowly.',
    group: 'exponential-pair',
    primaryId: 'usub-exp',
    b: 2.2,
  },
];

function buildAreaPolygon(
  evalFn: (x: number) => number | null,
  a: number,
  b: number,
  transform: ReturnType<typeof createPlotTransform>,
  steps = 140,
): { posPoints: string; negPoints: string } {
  const lo = Math.min(a, b);
  const hi = Math.max(a, b);
  if (hi - lo < 1e-5) return { posPoints: '', negPoints: '' };

  const yZero = transform.toScreenY(0);
  const sxStart = transform.toScreenX(lo);
  const sxEnd = transform.toScreenX(hi);

  const posPts: string[] = [`${sxStart.toFixed(2)},${yZero.toFixed(2)}`];
  const negPts: string[] = [`${sxStart.toFixed(2)},${yZero.toFixed(2)}`];

  for (let i = 0; i <= steps; i += 1) {
    const x = lo + (i / steps) * (hi - lo);
    const yRaw = evalFn(x) ?? 0;
    const y = clamp(yRaw, -6, 6);
    const sx = transform.toScreenX(x).toFixed(2);
    posPts.push(`${sx},${transform.toScreenY(Math.max(0, y)).toFixed(2)}`);
    negPts.push(`${sx},${transform.toScreenY(Math.min(0, y)).toFixed(2)}`);
  }

  posPts.push(`${sxEnd.toFixed(2)},${yZero.toFixed(2)}`);
  negPts.push(`${sxEnd.toFixed(2)},${yZero.toFixed(2)}`);

  return {
    posPoints: posPts.join(' '),
    negPoints: negPts.join(' '),
  };
}

export function IntegrationStrategiesViz() {
  const [group, setGroup] = useState<StrategyGroupId>('rational-trio');
  const [primaryId, setPrimaryId] = useState<IntegrandId>('arctan');
  const [boundB, setBoundB] = useState<number>(2.0);
  const [showSiblings, setShowSiblings] = useState<boolean>(true);
  const [draggingB, setDraggingB] = useState<boolean>(false);
  const [activePromptId, setActivePromptId] = useState<string>('arctan-to-ln');

  const svgRef = useRef<SVGSVGElement | null>(null);
  const family = useMemo(() => getIntegrandsByGroup(group), [group]);
  const primaryMeta = getIntegrand(primaryId);

  const transform = useMemo(
    () => createPlotTransform(IS_VIEWPORT, SVG_WIDTH, SVG_HEIGHT),
    [],
  );

  const curvePaths = useMemo(() => {
    const map: Record<string, string> = {};
    for (const item of family) {
      const pts = sampleStrategyCurve(item.id);
      map[item.id] = buildPolylinePath(pts, transform);
    }
    return map;
  }, [family, transform]);

  const siblingColors = useMemo(() => {
    const palette = ['var(--math-secant)', 'var(--math-area)'];
    const colors: Record<string, string> = {};
    let idx = 0;
    for (const item of family) {
      if (item.id === primaryId) {
        colors[item.id] = 'var(--math-curve)';
      } else {
        colors[item.id] = palette[idx % palette.length];
        idx += 1;
      }
    }
    return colors;
  }, [family, primaryId]);

  const areaPolygons = useMemo(
    () =>
      buildAreaPolygon(
        primaryMeta.evaluate,
        primaryMeta.lowerBound,
        boundB,
        transform,
      ),
    [primaryMeta, boundB, transform],
  );

  const exactIntegral = useMemo(
    () => computeExactStrategyIntegral(primaryId, boundB),
    [primaryId, boundB],
  );

  const toWorldX = (clientX: number): number => {
    const svg = svgRef.current;
    if (!svg) return 0;
    const rect = svg.getBoundingClientRect();
    const sx = clamp(((clientX - rect.left) / rect.width) * SVG_WIDTH, 0, SVG_WIDTH);
    return transform.toWorldX(sx);
  };

  const handleBDown = (event: React.PointerEvent<SVGGElement>) => {
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    setDraggingB(true);
  };

  const handleSvgPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!draggingB) return;
    const wx = toWorldX(event.clientX);
    setActivePromptId('');
    setBoundB(clampBoundForIntegrand(primaryId, wx));
  };

  const handleSvgPointerUp = () => {
    setDraggingB(false);
  };

  const selectGroup = (nextGroup: StrategyGroupId) => {
    const nextFamily = getIntegrandsByGroup(nextGroup);
    const nextPrimary = nextFamily[0];
    setGroup(nextGroup);
    setPrimaryId(nextPrimary.id);
    setBoundB(nextPrimary.defaultB);
    setActivePromptId('');
  };

  const selectPrimary = (nextId: IntegrandId) => {
    const nextMeta = getIntegrand(nextId);
    setPrimaryId(nextId);
    setBoundB((prev) =>
      nextId === 'pfd-rat'
        ? clampBoundForIntegrand(nextId, prev < 1.15 ? nextMeta.defaultB : prev)
        : clampBoundForIntegrand(nextId, prev),
    );
    setActivePromptId('');
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setGroup(prompt.group);
    setPrimaryId(prompt.primaryId);
    setBoundB(clampBoundForIntegrand(prompt.primaryId, prompt.b));
    setShowSiblings(true);
    setActivePromptId(prompt.id);
  };

  const yZeroScreen = transform.toScreenY(0);
  const aSx = transform.toScreenX(primaryMeta.lowerBound);
  const bSx = transform.toScreenX(boundB);
  const bValAtBound = primaryMeta.evaluate(boundB);
  const bTopSy =
    bValAtBound !== null
      ? transform.toScreenY(clamp(bValAtBound, -2.5, 2.5))
      : yZeroScreen;

  const isReversed = boundB < primaryMeta.lowerBound;
  const negFillOpacity = isReversed ? 0.24 : 0.2;
  const posFillOpacity = isReversed ? 0.16 : 0.24;

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Choose integrand family">
            {STRATEGY_GROUPS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`btn btn-sm ${group === item.id ? 'is-selected' : ''}`}
                onClick={() => selectGroup(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="preset-pills" role="group" aria-label="Choose highlighted integrand">
            {family.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`btn btn-sm ${primaryId === item.id ? 'is-selected' : ''}`}
                onClick={() => selectPrimary(item.id)}
                aria-label={`Highlight integrand ${item.label}`}
              >
                <MathTex tex={item.formulaTex} />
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
            aria-label="Interactive integration strategy comparison canvas"
          >
            <defs>
              <clipPath id="is-plot-clip">
                <rect x={0} y={0} width={SVG_WIDTH} height={SVG_HEIGHT} />
              </clipPath>
            </defs>

            <PlotGrid transform={transform} xLabel="x" yLabel="y" />

            <g clipPath="url(#is-plot-clip)">
              {/* Shaded signed area for primary integrand from a to b */}
              <polygon
                points={areaPolygons.posPoints}
                fill="var(--math-area)"
                fillOpacity={posFillOpacity}
              />
              <polygon
                points={areaPolygons.negPoints}
                fill="var(--math-tangent)"
                fillOpacity={negFillOpacity}
              />

              {/* Poles for 1/(x^2 - 1) when Rational Trio is active */}
              {group === 'rational-trio' &&
                [-1, 1].map((pole) => {
                  const px = transform.toScreenX(pole);
                  const active = primaryId === 'pfd-rat';
                  return (
                    <line
                      key={`pole-${pole}`}
                      x1={px}
                      y1={0}
                      x2={px}
                      y2={SVG_HEIGHT}
                      stroke={active ? 'var(--math-tangent)' : 'var(--math-axis)'}
                      strokeWidth={active ? 1.5 : 1}
                      strokeDasharray="6 5"
                      opacity={active ? 0.8 : 0.35}
                    />
                  );
                })}

              {/* Sibling curves */}
              {showSiblings &&
                family
                  .filter((item) => item.id !== primaryId)
                  .map((item) => (
                    <path
                      key={item.id}
                      d={curvePaths[item.id]}
                      fill="none"
                      stroke={siblingColors[item.id]}
                      strokeWidth={2.05}
                      strokeDasharray="6 4"
                      opacity={0.85}
                    />
                  ))}

              {/* Primary highlighted curve */}
              <path
                d={curvePaths[primaryId]}
                fill="none"
                stroke="var(--math-curve)"
                strokeWidth={3.1}
                strokeLinecap="round"
                strokeLinejoin="round"
                style={{ filter: 'var(--math-glow)' }}
              />

              {/* Lower bound guide at a */}
              <line
                x1={aSx}
                y1={yZeroScreen}
                x2={aSx}
                y2={transform.toScreenY(
                  clamp(primaryMeta.evaluate(primaryMeta.lowerBound) ?? 0, -2.5, 2.5),
                )}
                stroke="var(--math-axis)"
                strokeWidth={1.6}
                strokeDasharray="4 3"
              />

              {/* Draggable bound guide at b */}
              <line
                x1={bSx}
                y1={yZeroScreen}
                x2={bSx}
                y2={bTopSy}
                stroke="var(--math-handle-q)"
                strokeWidth={1.9}
                strokeDasharray="4 3"
              />
            </g>

            {/* Pole badges when partial fractions curve is primary */}
            {primaryId === 'pfd-rat' &&
              [-1, 1].map((pole) => {
                const px = transform.toScreenX(pole);
                return (
                  <g key={`pole-badge-${pole}`}>
                    <rect
                      x={px - 34}
                      y={12}
                      width={68}
                      height={22}
                      rx={6}
                      fill="var(--math-callout-bg)"
                      stroke="var(--math-tangent)"
                      strokeWidth={1}
                    />
                    <text
                      x={px}
                      y={27}
                      textAnchor="middle"
                      fontSize="11"
                      fontWeight="700"
                      fill="var(--math-tangent)"
                      fontFamily="var(--font-mono)"
                    >
                      pole x={pole}
                    </text>
                  </g>
                );
              })}

            {/* Top-right strategy badge (clear of poles and y-axis) */}
            <g>
              <rect
                x={SVG_WIDTH - 226}
                y={12}
                width={212}
                height={28}
                rx={7}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1.1}
              />
              <text
                x={SVG_WIDTH - 120}
                y={30}
                textAnchor="middle"
                fontSize="11.5"
                fontWeight="700"
                fill="var(--math-curve)"
                fontFamily="var(--font-mono)"
              >
                {primaryMeta.strategyName}
              </text>
            </g>

            {/* Anchor marker a */}
            <g>
              <circle
                cx={aSx}
                cy={yZeroScreen}
                r={5}
                fill="var(--math-axis)"
                stroke="var(--math-handle-ring)"
                strokeWidth={1.8}
              />
              <rect
                x={aSx - 30}
                y={yZeroScreen - 34}
                width={60}
                height={20}
                rx={5}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={aSx}
                y={yZeroScreen - 20}
                textAnchor="middle"
                fontSize="10.5"
                fontWeight="700"
                fill="var(--text-secondary)"
                fontFamily="var(--font-mono)"
              >
                a={formatNum(primaryMeta.lowerBound, 1)}
              </text>
            </g>

            {/* Draggable bound handle b */}
            <g
              onPointerDown={handleBDown}
              style={{ cursor: draggingB ? 'grabbing' : 'ew-resize' }}
              role="slider"
              aria-label="Drag upper integration bound b"
              aria-valuenow={Number(boundB.toFixed(2))}
            >
              <circle cx={bSx} cy={yZeroScreen} r={22} fill="transparent" />
              <circle
                cx={bSx}
                cy={yZeroScreen}
                r={8.5}
                fill="var(--math-handle-q)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2.5}
              />
              <rect
                x={clamp(bSx - 42, 8, SVG_WIDTH - 92)}
                y={yZeroScreen + 14}
                width={84}
                height={22}
                rx={6}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={clamp(bSx, 50, SVG_WIDTH - 50)}
                y={yZeroScreen + 29}
                textAnchor="middle"
                fontSize="11"
                fontWeight="700"
                fill="var(--math-secant)"
                fontFamily="var(--font-mono)"
              >
                b = {formatNum(boundB, 2)}
              </text>
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          {family.map((item) => {
            const isPrimary = item.id === primaryId;
            if (!isPrimary && !showSiblings) return null;
            return (
              <span key={item.id} className="legend-item">
                <span
                  className="legend-swatch"
                  style={{
                    background: siblingColors[item.id],
                    height: isPrimary ? 3.5 : 2,
                  }}
                />
                <MathTex tex={item.formulaTex} />
                <span style={{ color: 'var(--text-muted)', fontSize: '0.76rem' }}>
                  ({item.strategyName})
                </span>
              </span>
            );
          })}
        </div>

        <div className="viz-controls-row">
          <label className="control-field" style={{ gridColumn: 'span 2' }}>
            <div className="control-label-row">
              <span>Upper bound b (drag handle on x-axis)</span>
              <span className="mono-val">
                [{formatNum(primaryMeta.lowerBound, 1)}, {formatNum(boundB, 2)}]
              </span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={primaryMeta.bMin}
              max={primaryMeta.bMax}
              step={0.02}
              value={boundB}
              onChange={(e) => {
                setBoundB(clampBoundForIntegrand(primaryId, Number(e.target.value)));
                setActivePromptId('');
              }}
            />
          </label>

          <div className="control-field" style={{ justifyContent: 'flex-end' }}>
            <div className="control-label-row">
              <span>Overlay mode</span>
              <span className="mono-val">{showSiblings ? 'Compare' : 'Solo'}</span>
            </div>
            <button
              type="button"
              className={`btn btn-sm ${showSiblings ? 'is-selected' : ''}`}
              onClick={() => setShowSiblings((prev) => !prev)}
            >
              {showSiblings ? 'Showing Siblings' : 'Show Siblings'}
            </button>
          </div>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Integration Strategy Spotlight</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Highlighted</span>
            <MathTex tex={String.raw`\int ${primaryMeta.formulaTex}\,dx`} />
          </div>
          <div className="readout-row">
            <span>Strategy</span>
            <strong style={{ color: 'var(--accent)', fontSize: '0.88rem' }}>
              {primaryMeta.strategyName}
            </strong>
          </div>
          <div className="readout-row">
            <span>Antiderivative</span>
            <MathTex tex={primaryMeta.antiderivativeTex} />
          </div>
          <div className="readout-row">
            <span>Signed area</span>
            <MathTex
              tex={String.raw`\int_{${formatNum(primaryMeta.lowerBound, 1)}}^{${formatNum(boundB, 2)}} f(x)\,dx = ${formatNum(exactIntegral ?? NaN, 4)}`}
            />
          </div>
          <div className="readout-row">
            <span>Structural clue</span>
            <span style={{ fontSize: '0.82rem', textAlign: 'right', color: 'var(--text-secondary)' }}>
              {primaryMeta.clueTitle}
            </span>
          </div>
        </div>

        <div className="insight-callout">{primaryMeta.clueDetail}</div>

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

export default IntegrationStrategiesViz;
