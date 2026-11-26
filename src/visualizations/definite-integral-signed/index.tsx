import { useId, useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import {
  buildPolylinePath,
  clamp,
  createPlotTransform,
  formatNum,
  type PlotTransform,
} from '../shared/plot';
import {
  BOUND_MAX,
  BOUND_MIN,
  SIGNED_PRESETS,
  SIGNED_VIEWPORT,
  evaluateSignedFunction,
  getSignedPreset,
  integrateSignedInterval,
  sampleSignedCurve,
  type SignedPresetId,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  preset: SignedPresetId;
  a: number;
  b: number;
  c: number;
  showSplit: boolean;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'symmetric-cancel',
    title: '1. Symmetric cancellation on [−2, 2]',
    description:
      'On the odd cubic 0.35x³ − 1.2x over [−2, 2], positive and negative lobes mirror each other across the origin—summing to an exact net integral of 0.',
    preset: 'cubic',
    a: -2,
    b: 2,
    c: 0,
    showSplit: false,
  },
  {
    id: 'flip-orientation',
    title: '2. Flip bounds (b < a) to invert the sign',
    description:
      'Drag b to the left of a (or click Swap a ↔ b). Integrating backward from 2.4 to 0.2 flips dx negative, turning ∫ₐᵇ f = −∫_b^a f.',
    preset: 'sine',
    a: 2.4,
    b: 0.2,
    c: 1.3,
    showSplit: false,
  },
  {
    id: 'split-additivity',
    title: '3. Split at c to verify additivity',
    description:
      'Move split point c between a and b: the shaded [a, c] piece plus the hatched [c, b] piece always equals the whole integral ∫ₐᵇ f(x) dx.',
    preset: 'sine',
    a: -2.2,
    b: 2.8,
    c: 0.4,
    showSplit: true,
  },
];

function buildSubintervalPolygons(
  preset: SignedPresetId,
  xStart: number,
  xEnd: number,
  transform: PlotTransform,
  steps = 90,
): { abovePoints: string; belowPoints: string } {
  if (Math.abs(xEnd - xStart) < 1e-6) {
    return { abovePoints: '', belowPoints: '' };
  }
  const lo = Math.min(xStart, xEnd);
  const hi = Math.max(xStart, xEnd);
  const yZero = transform.toScreenY(0);
  const sxStart = transform.toScreenX(lo);
  const sxEnd = transform.toScreenX(hi);

  const above: string[] = [`${sxStart.toFixed(2)},${yZero.toFixed(2)}`];
  const below: string[] = [`${sxStart.toFixed(2)},${yZero.toFixed(2)}`];

  for (let i = 0; i <= steps; i += 1) {
    const x = lo + (i / steps) * (hi - lo);
    const y = evaluateSignedFunction(preset, x);
    const sx = transform.toScreenX(x).toFixed(2);
    above.push(`${sx},${transform.toScreenY(Math.max(0, y)).toFixed(2)}`);
    below.push(`${sx},${transform.toScreenY(Math.min(0, y)).toFixed(2)}`);
  }

  above.push(`${sxEnd.toFixed(2)},${yZero.toFixed(2)}`);
  below.push(`${sxEnd.toFixed(2)},${yZero.toFixed(2)}`);

  return {
    abovePoints: above.join(' '),
    belowPoints: below.join(' '),
  };
}

export function DefiniteIntegralSignedViz() {
  const uid = useId().replace(/:/g, '');
  const hatchPatternId = `signed-hatch-${uid}`;
  const clipId = `signed-clip-${uid}`;

  const [preset, setPreset] = useState<SignedPresetId>('cubic');
  const [a, setA] = useState<number>(-2);
  const [b, setB] = useState<number>(2);
  const [c, setC] = useState<number>(0);
  const [showSplit, setShowSplit] = useState<boolean>(false);
  const [dragging, setDragging] = useState<'a' | 'b' | 'c' | null>(null);
  const [activePromptId, setActivePromptId] = useState<string>('symmetric-cancel');

  const svgRef = useRef<SVGSVGElement | null>(null);
  const presetMeta = getSignedPreset(preset);

  const transform = useMemo(
    () => createPlotTransform(SIGNED_VIEWPORT, SVG_WIDTH, SVG_HEIGHT),
    [],
  );

  const lo = Math.min(a, b);
  const hi = Math.max(a, b);
  const effectiveC = clamp(c, lo, hi);

  const curvePoints = useMemo(
    () => sampleSignedCurve(preset, SIGNED_VIEWPORT.xMin, SIGNED_VIEWPORT.xMax, 240),
    [preset],
  );
  const curvePath = useMemo(
    () => buildPolylinePath(curvePoints, transform),
    [curvePoints, transform],
  );

  const summary = useMemo(
    () => integrateSignedInterval(preset, a, b),
    [preset, a, b],
  );
  const partAC = useMemo(
    () => integrateSignedInterval(preset, a, effectiveC),
    [preset, a, effectiveC],
  );
  const partCB = useMemo(
    () => integrateSignedInterval(preset, effectiveC, b),
    [preset, effectiveC, b],
  );

  const wholePolys = useMemo(
    () => buildSubintervalPolygons(preset, a, b, transform, 140),
    [preset, a, b, transform],
  );
  const firstPolys = useMemo(
    () => buildSubintervalPolygons(preset, a, effectiveC, transform, 90),
    [preset, a, effectiveC, transform],
  );
  const secondPolys = useMemo(
    () => buildSubintervalPolygons(preset, effectiveC, b, transform, 90),
    [preset, effectiveC, b, transform],
  );

  const reversed = summary.reversed;
  // Color represents signed contribution: positive contribution = --math-area, negative = --math-tangent
  const aboveFill = reversed ? 'var(--math-tangent)' : 'var(--math-area)';
  const belowFill = reversed ? 'var(--math-area)' : 'var(--math-tangent)';

  const clientToWorldX = (clientX: number): number => {
    const svg = svgRef.current;
    if (!svg) return 0;
    const rect = svg.getBoundingClientRect();
    const sx = clamp(((clientX - rect.left) / rect.width) * SVG_WIDTH, 0, SVG_WIDTH);
    return clamp(transform.toWorldX(sx), BOUND_MIN, BOUND_MAX);
  };

  const handlePointerDown = (which: 'a' | 'b' | 'c') => (event: React.PointerEvent<SVGGElement>) => {
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(which);
  };

  const handleSvgPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging) return;
    const wx = clientToWorldX(event.clientX);
    setActivePromptId('');
    if (dragging === 'a') {
      setA(wx);
      setC((prev) => clamp(prev, Math.min(wx, b), Math.max(wx, b)));
    } else if (dragging === 'b') {
      setB(wx);
      setC((prev) => clamp(prev, Math.min(a, wx), Math.max(a, wx)));
    } else {
      setC(clamp(wx, lo, hi));
    }
  };

  const handleSvgPointerUp = () => {
    setDragging(null);
  };

  const selectPreset = (nextId: SignedPresetId) => {
    const meta = getSignedPreset(nextId);
    setPreset(nextId);
    setA(meta.defaultA);
    setB(meta.defaultB);
    setC(meta.defaultC);
    setActivePromptId('');
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setPreset(prompt.preset);
    setA(prompt.a);
    setB(prompt.b);
    setC(prompt.c);
    setShowSplit(prompt.showSplit);
    setActivePromptId(prompt.id);
  };

  const swapBounds = () => {
    setA(b);
    setB(a);
    setActivePromptId('');
  };

  const yZeroScreen = transform.toScreenY(0);
  const aSx = transform.toScreenX(a);
  const bSx = transform.toScreenX(b);
  const cSx = transform.toScreenX(effectiveC);

  // Stagger pill vertical offsets cleanly so handles never overlap when close
  const bCloseToA = Math.abs(bSx - aSx) < 82;
  const aPillDy = 14;
  const bPillDy = bCloseToA ? -36 : 14;

  const cCloseToA = showSplit && Math.abs(cSx - aSx) < 82;
  const cCloseToB = showSplit && Math.abs(cSx - bSx) < 82;
  let cPillDy = -36;
  if (bCloseToA && cCloseToB) {
    cPillDy = 38;
  } else if (!bCloseToA && (cCloseToA || cCloseToB)) {
    cPillDy = -36;
  }

  const intuitionMessage = useMemo(() => {
    if (Math.abs(a - b) < 0.03) {
      return 'Zero-width interval (a ≈ b): no horizontal run means the definite integral is 0.';
    }
    if (reversed) {
      return `Reversed bounds (b < a): integrating from right to left flips dx < 0, inverting every lobe’s sign so ∫[a→b] f = −∫[b→a] f = ${formatNum(summary.netIntegral, 3)}.`;
    }
    if (showSplit) {
      return `Additivity at c = ${formatNum(effectiveC, 2)}: ∫[a→c] f (${formatNum(partAC.netIntegral, 3)}) + ∫[c→b] f (${formatNum(partCB.netIntegral, 3)}) = ${formatNum(summary.netIntegral, 3)}.`;
    }
    if (Math.abs(summary.netIntegral) < 0.04 && summary.geometricAboveArea > 0.15) {
      return 'Exact cancellation! Positive area above the axis and negative area below have equal magnitude and cancel to 0.';
    }
    if (summary.geometricAboveArea > 0.02 && summary.geometricBelowArea > 0.02) {
      return 'Signed area tracks net balance: regions above the x-axis add (+), while regions below subtract (−).';
    }
    return 'Drag bounds a and b along the x-axis—even swapping b < a—or toggle Split Point c to test integral properties.';
  }, [a, b, reversed, showSplit, effectiveC, partAC.netIntegral, partCB.netIntegral, summary]);

  const spanPx = Math.abs(bSx - aSx);
  const dirArrowY = yZeroScreen - 10;

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Choose function curve">
            {SIGNED_PRESETS.map((item) => (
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

          <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-sm"
              onClick={swapBounds}
              title="Swap lower bound a and upper bound b"
            >
              Swap a ↔ b
            </button>
            <button
              type="button"
              className={`btn btn-sm ${showSplit ? 'is-selected' : ''}`}
              onClick={() => {
                setShowSplit((prev) => !prev);
                setC(0.5 * (a + b));
                setActivePromptId('');
              }}
            >
              {showSplit ? 'Hide Split c' : 'Split Point c'}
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
            aria-label="Interactive signed area and definite integral properties explorer"
          >
            <defs>
              <clipPath id={clipId}>
                <rect x={0} y={0} width={SVG_WIDTH} height={SVG_HEIGHT} />
              </clipPath>
              <pattern
                id={hatchPatternId}
                width={10}
                height={10}
                patternUnits="userSpaceOnUse"
                patternTransform="rotate(45)"
              >
                <line
                  x1={0}
                  y1={0}
                  x2={0}
                  y2={10}
                  stroke="var(--math-axis)"
                  strokeWidth={2}
                  strokeOpacity={0.32}
                />
              </pattern>
            </defs>

            <PlotGrid transform={transform} xLabel="x" yLabel="y" />

            <g clipPath={`url(#${clipId})`}>
              {!showSplit ? (
                <>
                  {wholePolys.abovePoints && (
                    <polygon
                      points={wholePolys.abovePoints}
                      fill={aboveFill}
                      fillOpacity={0.26}
                    />
                  )}
                  {wholePolys.belowPoints && (
                    <polygon
                      points={wholePolys.belowPoints}
                      fill={belowFill}
                      fillOpacity={0.22}
                    />
                  )}
                </>
              ) : (
                <>
                  {/* [a, c] region */}
                  {firstPolys.abovePoints && (
                    <polygon
                      points={firstPolys.abovePoints}
                      fill={aboveFill}
                      fillOpacity={0.30}
                    />
                  )}
                  {firstPolys.belowPoints && (
                    <polygon
                      points={firstPolys.belowPoints}
                      fill={belowFill}
                      fillOpacity={0.25}
                    />
                  )}

                  {/* [c, b] region with subtle hatch pattern */}
                  {secondPolys.abovePoints && (
                    <>
                      <polygon
                        points={secondPolys.abovePoints}
                        fill={aboveFill}
                        fillOpacity={0.18}
                      />
                      <polygon
                        points={secondPolys.abovePoints}
                        fill={`url(#${hatchPatternId})`}
                      />
                    </>
                  )}
                  {secondPolys.belowPoints && (
                    <>
                      <polygon
                        points={secondPolys.belowPoints}
                        fill={belowFill}
                        fillOpacity={0.15}
                      />
                      <polygon
                        points={secondPolys.belowPoints}
                        fill={`url(#${hatchPatternId})`}
                      />
                    </>
                  )}
                </>
              )}
            </g>

            {/* Reversed orientation banner */}
            {reversed && (
              <g transform="translate(16, 14)">
                <rect
                  width={278}
                  height={28}
                  rx={6}
                  fill="var(--math-callout-bg)"
                  stroke="var(--math-tangent)"
                  strokeWidth={1.3}
                />
                <text
                  x={139}
                  y={18}
                  textAnchor="middle"
                  fontSize="11.5"
                  fontWeight="700"
                  fontFamily="var(--font-mono)"
                  fill="var(--math-tangent)"
                >
                  Reversed (b &lt; a): signs flipped!
                </text>
              </g>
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

            {/* Integration direction arrow from a to b */}
            {spanPx > 28 && (
              <g opacity={0.85}>
                <line
                  x1={aSx}
                  y1={dirArrowY}
                  x2={bSx + (bSx > aSx ? -8 : 8)}
                  y2={dirArrowY}
                  stroke={reversed ? 'var(--math-tangent)' : 'var(--math-area)'}
                  strokeWidth={2}
                />
                <polygon
                  points={
                    bSx > aSx
                      ? `${bSx},${dirArrowY} ${bSx - 9},${dirArrowY - 4.5} ${bSx - 9},${dirArrowY + 4.5}`
                      : `${bSx},${dirArrowY} ${bSx + 9},${dirArrowY - 4.5} ${bSx + 9},${dirArrowY + 4.5}`
                  }
                  fill={reversed ? 'var(--math-tangent)' : 'var(--math-area)'}
                />
              </g>
            )}

            {/* Vertical bound guides */}
            <line
              x1={aSx}
              y1={yZeroScreen}
              x2={aSx}
              y2={transform.toScreenY(evaluateSignedFunction(preset, a))}
              stroke="var(--math-handle-p)"
              strokeWidth={1.8}
              strokeDasharray="4 3"
            />
            <line
              x1={bSx}
              y1={yZeroScreen}
              x2={bSx}
              y2={transform.toScreenY(evaluateSignedFunction(preset, b))}
              stroke="var(--math-handle-q)"
              strokeWidth={1.8}
              strokeDasharray="4 3"
            />
            {showSplit && (
              <line
                x1={cSx}
                y1={yZeroScreen}
                x2={cSx}
                y2={transform.toScreenY(evaluateSignedFunction(preset, effectiveC))}
                stroke="var(--math-secant)"
                strokeWidth={2}
                strokeDasharray="5 3"
              />
            )}

            {/* Draggable split point handle c */}
            {showSplit && (
              <g
                onPointerDown={handlePointerDown('c')}
                style={{ cursor: dragging === 'c' ? 'grabbing' : 'ew-resize' }}
                role="slider"
                aria-label="Drag split point c between a and b"
                aria-valuenow={Number(effectiveC.toFixed(2))}
              >
                <circle cx={cSx} cy={yZeroScreen} r={20} fill="transparent" />
                <polygon
                  points={`${cSx},${yZeroScreen - 9} ${cSx + 8},${yZeroScreen} ${cSx},${yZeroScreen + 9} ${cSx - 8},${yZeroScreen}`}
                  fill="var(--math-secant)"
                  stroke="var(--math-handle-ring)"
                  strokeWidth={2.2}
                />
                <rect
                  x={clamp(cSx - 38, 6, SVG_WIDTH - 82)}
                  y={yZeroScreen + cPillDy}
                  width={76}
                  height={20}
                  rx={5}
                  fill="var(--math-callout-bg)"
                  stroke="var(--math-secant)"
                  strokeWidth={1.1}
                />
                <text
                  x={clamp(cSx - 38, 6, SVG_WIDTH - 82) + 38}
                  y={yZeroScreen + cPillDy + 14}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="700"
                  fill="var(--math-secant)"
                  fontFamily="var(--font-mono)"
                >
                  c={formatNum(effectiveC, 2)}
                </text>
              </g>
            )}

            {/* Draggable bound handle a */}
            <g
              onPointerDown={handlePointerDown('a')}
              style={{ cursor: dragging === 'a' ? 'grabbing' : 'ew-resize' }}
              role="slider"
              aria-label="Drag lower integration bound a"
              aria-valuenow={Number(a.toFixed(2))}
            >
              <circle cx={aSx} cy={yZeroScreen} r={22} fill="transparent" />
              <circle
                cx={aSx}
                cy={yZeroScreen}
                r={8.5}
                fill="var(--math-handle-p)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2.5}
              />
              <rect
                x={clamp(aSx - 38, 6, SVG_WIDTH - 82)}
                y={yZeroScreen + aPillDy}
                width={76}
                height={20}
                rx={5}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={clamp(aSx - 38, 6, SVG_WIDTH - 82) + 38}
                y={yZeroScreen + aPillDy + 14}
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
                x={clamp(bSx - 38, 6, SVG_WIDTH - 82)}
                y={yZeroScreen + bPillDy}
                width={76}
                height={20}
                rx={5}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={clamp(bSx - 38, 6, SVG_WIDTH - 82) + 38}
                y={yZeroScreen + bPillDy + 14}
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
              style={{ height: 10, background: 'var(--math-area)', opacity: 0.55 }}
            />
            Positive contribution (+)
          </span>
          <span className="legend-item">
            <span
              className="legend-swatch"
              style={{ height: 10, background: 'var(--math-tangent)', opacity: 0.45 }}
            />
            Negative contribution (−)
          </span>
          {showSplit && (
            <span className="legend-item">
              <span
                className="legend-swatch"
                style={{
                  height: 10,
                  background: 'repeating-linear-gradient(45deg, transparent, transparent 2px, var(--math-axis) 2px, var(--math-axis) 3.5px)',
                  opacity: 0.6,
                }}
              />
              Split piece [c, b]
            </span>
          )}
        </div>

        <div className="viz-controls-row">
          <label className="control-field">
            <div className="control-label-row">
              <span>Lower bound a</span>
              <span className="mono-val">a = {formatNum(a, 2)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={BOUND_MIN}
              max={BOUND_MAX}
              step={0.05}
              value={a}
              onChange={(e) => {
                const nextA = Number(e.target.value);
                setA(nextA);
                setC((prev) => clamp(prev, Math.min(nextA, b), Math.max(nextA, b)));
                setActivePromptId('');
              }}
            />
          </label>

          <label className="control-field">
            <div className="control-label-row">
              <span>Upper bound b</span>
              <span className="mono-val">b = {formatNum(b, 2)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={BOUND_MIN}
              max={BOUND_MAX}
              step={0.05}
              value={b}
              onChange={(e) => {
                const nextB = Number(e.target.value);
                setB(nextB);
                setC((prev) => clamp(prev, Math.min(a, nextB), Math.max(a, nextB)));
                setActivePromptId('');
              }}
            />
          </label>

          <label className="control-field">
            <div className="control-label-row">
              <span>{showSplit ? 'Split point c' : 'Orientation'}</span>
              <span className="mono-val">
                {showSplit ? `c = ${formatNum(effectiveC, 2)}` : reversed ? 'b < a (−)' : 'a ≤ b (+)'}
              </span>
            </div>
            {showSplit ? (
              <input
                className="range-slider"
                type="range"
                min={lo}
                max={hi}
                step={0.05}
                disabled={Math.abs(hi - lo) < 0.05}
                value={effectiveC}
                onChange={(e) => {
                  setC(Number(e.target.value));
                  setActivePromptId('');
                }}
              />
            ) : (
              <button
                type="button"
                className="btn btn-sm"
                onClick={swapBounds}
              >
                Flip Sign (a ↔ b)
              </button>
            )}
          </label>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Signed Area &amp; Integral Rules</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <MathTex tex={String.raw`\int_{${formatNum(a, 2)}}^{${formatNum(b, 2)}} f(x)\,dx`} />
            <strong className="mono-val">{formatNum(summary.netIntegral, 3)}</strong>
          </div>
          <div className="readout-row">
            <span style={{ color: 'var(--math-area)' }}>
              <MathTex tex={String.raw`+\text{Area}`} /> contribution
            </span>
            <span className="mono-val" style={{ color: 'var(--math-area)' }}>
              +{formatNum(summary.positiveSigned, 3)}
            </span>
          </div>
          <div className="readout-row">
            <span style={{ color: 'var(--math-tangent)' }}>
              <MathTex tex={String.raw`-\text{Area}`} /> contribution
            </span>
            <span className="mono-val" style={{ color: 'var(--math-tangent)' }}>
              {formatNum(summary.negativeSigned, 3)}
            </span>
          </div>
          {showSplit && (
            <>
              <div className="readout-row" style={{ borderTop: '1px solid var(--border-color)', paddingTop: '0.45rem' }}>
                <MathTex
                  tex={String.raw`\int_{a}^{c} f + \int_{c}^{b} f`}
                />
                <span className="mono-val">
                  {formatNum(partAC.netIntegral, 2)} + {formatNum(partCB.netIntegral, 2)} ={' '}
                  {formatNum(partAC.netIntegral + partCB.netIntegral, 3)}
                </span>
              </div>
            </>
          )}
        </div>

        <div className="insight-callout">{intuitionMessage}</div>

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

export default DefiniteIntegralSignedViz;
