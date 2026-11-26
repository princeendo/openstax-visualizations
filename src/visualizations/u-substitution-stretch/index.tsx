import { useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import { buildPolylinePath, clamp, createPlotTransform, formatNum } from '../shared/plot';
import {
  USUB_PRESETS,
  clampBoundsForPreset,
  evaluateUIntegrand,
  evaluateUSub,
  evaluateXIntegrand,
  getUSubPreset,
  sampleUCurve,
  sampleXCurve,
  type USubPresetId,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 500;

const PANEL_W = 354;
const PANEL_H = 382;
const LEFT_X = 20;
const RIGHT_X = 426;
const PANEL_Y = 52;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  preset: USubPresetId;
  a: number;
  b: number;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'stretch-half-height',
    title: '1. u = 2x doubles width & halves height',
    description:
      'On [0, π/4 ≈ 0.79], u = 2x stretches the interval to [0, π/2 ≈ 1.57] (2× wider) while 2·sin(2x) drops to sin(u) (half as tall). Area = 1.0000 in both worlds!',
    preset: 'linear-sin',
    a: 0,
    b: Math.PI / 4,
  },
  {
    id: 'fold-negative',
    title: '2. u = x² folds negative a cleanly',
    description:
      'With a = −1.2 and b = 0.6, the symmetric part [−0.6, 0.6] cancels to 0 and u_b = 0.36 < u_a = 1.44 reverses the u-bounds—making both integrals −0.4609!',
    preset: 'quad-gauss',
    a: -1.2,
    b: 0.6,
  },
  {
    id: 'pure-shift',
    title: '3. Pure shift u = x + 2 slides bounds',
    description:
      'Because du = dx (g′(x) = 1), substituting u = x + 2 translates [−1, 1.5] to [1, 3.5] without stretching width or scaling height.',
    preset: 'shift-sqrt',
    a: -1.0,
    b: 1.5,
  },
];

function buildSignedAreaPolygons(
  evalFn: (t: number) => number | null,
  tStart: number,
  tEnd: number,
  transform: ReturnType<typeof createPlotTransform>,
  steps = 160,
): { posPoints: string; negPoints: string } {
  const lo = Math.min(tStart, tEnd);
  const hi = Math.max(tStart, tEnd);
  if (hi - lo < 1e-6) return { posPoints: '', negPoints: '' };

  const yZero = transform.toScreenY(0);
  const sxStart = transform.toScreenX(lo);
  const sxEnd = transform.toScreenX(hi);

  const posPts: string[] = [`${sxStart.toFixed(2)},${yZero.toFixed(2)}`];
  const negPts: string[] = [`${sxStart.toFixed(2)},${yZero.toFixed(2)}`];

  for (let i = 0; i <= steps; i += 1) {
    const t = lo + (i / steps) * (hi - lo);
    const y = evalFn(t) ?? 0;
    const sx = transform.toScreenX(t).toFixed(2);
    const syPos = transform.toScreenY(Math.max(0, y)).toFixed(2);
    const syNeg = transform.toScreenY(Math.min(0, y)).toFixed(2);
    posPts.push(`${sx},${syPos}`);
    negPts.push(`${sx},${syNeg}`);
  }

  posPts.push(`${sxEnd.toFixed(2)},${yZero.toFixed(2)}`);
  negPts.push(`${sxEnd.toFixed(2)},${yZero.toFixed(2)}`);

  return {
    posPoints: posPts.join(' '),
    negPoints: negPts.join(' '),
  };
}

export function USubstitutionStretchViz() {
  const [preset, setPreset] = useState<USubPresetId>('linear-sin');
  const [a, setA] = useState<number>(0);
  const [b, setB] = useState<number>(Math.PI / 4);
  const [dragging, setDragging] = useState<'a' | 'b' | null>(null);
  const [activePromptId, setActivePromptId] = useState<string>('stretch-half-height');

  const svgRef = useRef<SVGSVGElement | null>(null);
  const meta = getUSubPreset(preset);

  const xTransform = useMemo(
    () => createPlotTransform(meta.xViewport, PANEL_W, PANEL_H),
    [meta.xViewport],
  );
  const uTransform = useMemo(
    () => createPlotTransform(meta.uViewport, PANEL_W, PANEL_H),
    [meta.uViewport],
  );

  const evalRes = useMemo(() => evaluateUSub(preset, a, b), [preset, a, b]);

  const xCurvePath = useMemo(() => {
    const pts = sampleXCurve(preset, meta.xViewport.xMin, meta.xViewport.xMax, 220);
    return buildPolylinePath(pts, xTransform);
  }, [preset, meta.xViewport, xTransform]);

  const uCurvePath = useMemo(() => {
    const pts = sampleUCurve(preset, meta.uViewport.xMin, meta.uViewport.xMax, 220);
    return buildPolylinePath(pts, uTransform);
  }, [preset, meta.uViewport, uTransform]);

  const xAreaPolys = useMemo(
    () => buildSignedAreaPolygons((x) => evaluateXIntegrand(preset, x), a, b, xTransform),
    [preset, a, b, xTransform],
  );

  const uAreaPolys = useMemo(
    () =>
      buildSignedAreaPolygons(
        (u) => evaluateUIntegrand(preset, u),
        evalRes.ua,
        evalRes.ub,
        uTransform,
      ),
    [preset, evalRes.ua, evalRes.ub, uTransform],
  );

  const toLeftWorldX = (clientX: number): number => {
    const svg = svgRef.current;
    if (!svg) return 0;
    const rect = svg.getBoundingClientRect();
    const sxSvg = ((clientX - rect.left) / rect.width) * SVG_WIDTH;
    const panelLocalX = clamp(sxSvg - LEFT_X, 0, PANEL_W);
    return xTransform.toWorldX(panelLocalX);
  };

  const handlePointerDown = (which: 'a' | 'b') => (event: React.PointerEvent<SVGGElement>) => {
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(which);
  };

  const handleSvgPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging) return;
    const wx = toLeftWorldX(event.clientX);
    setActivePromptId('');
    if (dragging === 'a') {
      setA(clamp(wx, meta.xMinBound, b - 0.15));
    } else {
      setB(clamp(wx, a + 0.15, meta.xMaxBound));
    }
  };

  const handleSvgPointerUp = () => {
    setDragging(null);
  };

  const selectPreset = (nextId: USubPresetId) => {
    const nextMeta = getUSubPreset(nextId);
    setPreset(nextId);
    setA(nextMeta.defaultA);
    setB(nextMeta.defaultB);
    setActivePromptId('');
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setPreset(prompt.preset);
    setA(prompt.a);
    setB(prompt.b);
    setActivePromptId(prompt.id);
  };

  // Left panel coordinates
  const xZeroY = xTransform.toScreenY(0);
  const aSx = xTransform.toScreenX(a);
  const bSx = xTransform.toScreenX(b);
  const yAtA = evaluateXIntegrand(preset, a) ?? 0;
  const yAtB = evaluateXIntegrand(preset, b) ?? 0;

  // Right panel coordinates
  const uZeroY = uTransform.toScreenY(0);
  const uaSx = uTransform.toScreenX(evalRes.ua);
  const ubSx = uTransform.toScreenX(evalRes.ub);
  const yAtUa = evaluateUIntegrand(preset, evalRes.ua) ?? 0;
  const yAtUb = evaluateUIntegrand(preset, evalRes.ub) ?? 0;

  // Avoid badge overlap on both panels
  const leftOverlap = Math.abs(bSx - aSx) < 70;
  const aPillX = clamp(aSx - 32, 4, PANEL_W - 68);
  const bPillX = clamp(bSx - 32, 4, PANEL_W - 68);
  const aPillY = leftOverlap ? clamp(xZeroY - 34, 6, PANEL_H - 24) : clamp(xZeroY + 12, 6, PANEL_H - 24);
  const bPillY = clamp(xZeroY + 12, 6, PANEL_H - 24);

  const rightOverlap = Math.abs(ubSx - uaSx) < 78;
  const uaPillX = clamp(uaSx - 36, 4, PANEL_W - 76);
  const ubPillX = clamp(ubSx - 36, 4, PANEL_W - 76);
  const uaPillY = rightOverlap ? clamp(uZeroY - 34, 6, PANEL_H - 24) : clamp(uZeroY + 12, 6, PANEL_H - 24);
  const ubPillY = clamp(uZeroY + 12, 6, PANEL_H - 24);

  // Sample slice correspondence around midpoint (avoiding g'(x) near 0)
  const showSlicePair = Math.abs(evalRes.midpointGPrime) > 0.15 && evalRes.xSpan >= 0.3;
  const halfSliceX = clamp(evalRes.xSpan * 0.08, 0.04, 0.12);
  const xm0 = evalRes.midpointX - halfSliceX;
  const xm1 = evalRes.midpointX + halfSliceX;
  const um0 = evalRes.midpointU - Math.abs(evalRes.midpointGPrime) * halfSliceX;
  const um1 = evalRes.midpointU + Math.abs(evalRes.midpointGPrime) * halfSliceX;
  const xMidVal = evaluateXIntegrand(preset, evalRes.midpointX) ?? 0;
  const uMidVal = evaluateUIntegrand(preset, evalRes.midpointU) ?? 0;

  const intuitionMessage = useMemo(() => {
    if (evalRes.isReversed) {
      return `Bound reversal! Because g(x) = x² decreases on negative x, u_b = ${formatNum(evalRes.ub, 2)} < u_a = ${formatNum(evalRes.ua, 2)}. Integrating backward flips the u-area sign to match the x-integral (${formatNum(evalRes.xIntegral, 4)}).`;
    }
    if (preset === 'quad-gauss' && a < 0 && b > 0) {
      return `Notice how the negative part [−${formatNum(Math.min(-a, b), 2)}, ${formatNum(Math.min(-a, b), 2)}] cancels out in x-world, leaving u ∈ [${formatNum(evalRes.ua, 2)}, ${formatNum(evalRes.ub, 2)}] with exact area ${formatNum(evalRes.xIntegral, 4)}.`;
    }
    if (preset === 'linear-sin') {
      return `Width stretches by 2× (${formatNum(evalRes.xSpan, 2)} → ${formatNum(evalRes.uMagnitudeSpan, 2)}) while height scales by 1/g′(x) = 1/2—so both shaded regions hold the exact same area ${formatNum(evalRes.xIntegral, 4)}.`;
    }
    return `Since u = x + 2 has derivative g′(x) = 1, width (${formatNum(evalRes.xSpan, 2)}) and height stay 1:1 while the entire shaded region glides +2 units right.`;
  }, [evalRes, preset, a, b]);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Choose a substitution example">
            {USUB_PRESETS.map((item) => (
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

          <div className="mono-val" style={{ fontSize: '0.82rem' }}>
            <MathTex tex={String.raw`${meta.uSubTex},\; ${meta.gPrimeTex}`} />
          </div>
        </div>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
            style={{ aspectRatio: `${SVG_WIDTH} / ${SVG_HEIGHT}` }}
            onPointerMove={handleSvgPointerMove}
            onPointerUp={handleSvgPointerUp}
            onPointerCancel={handleSvgPointerUp}
            aria-label="Side-by-side u-substitution area warp explorer"
          >
            <defs>
              <clipPath id="usub-left-clip">
                <rect x={0} y={0} width={PANEL_W} height={PANEL_H} rx={6} />
              </clipPath>
              <clipPath id="usub-right-clip">
                <rect x={0} y={0} width={PANEL_W} height={PANEL_H} rx={6} />
              </clipPath>
            </defs>

            {/* Left panel header */}
            <text
              x={LEFT_X}
              y={26}
              fontSize="12.5"
              fontWeight="700"
              fill="var(--text-primary)"
              fontFamily="var(--font-sans)"
            >
              x-World: ∫ f(g(x))·g′(x) dx
            </text>
            <rect
              x={LEFT_X + PANEL_W - 116}
              y={10}
              width={116}
              height={24}
              rx={6}
              fill="var(--math-callout-bg)"
              stroke="var(--math-curve)"
              strokeWidth={1.2}
            />
            <text
              x={LEFT_X + PANEL_W - 58}
              y={26}
              textAnchor="middle"
              fontSize="11.5"
              fontWeight="700"
              fill="var(--math-curve)"
              fontFamily="var(--font-mono)"
            >
              Area = {formatNum(evalRes.xIntegral, 4)}
            </text>

            {/* Right panel header */}
            <text
              x={RIGHT_X}
              y={26}
              fontSize="12.5"
              fontWeight="700"
              fill="var(--text-primary)"
              fontFamily="var(--font-sans)"
            >
              u-World: ∫ f(u) du
            </text>
            <rect
              x={RIGHT_X + PANEL_W - 116}
              y={10}
              width={116}
              height={24}
              rx={6}
              fill="var(--math-callout-bg)"
              stroke={evalRes.isReversed ? 'var(--math-tangent)' : 'var(--math-area)'}
              strokeWidth={1.2}
            />
            <text
              x={RIGHT_X + PANEL_W - 58}
              y={26}
              textAnchor="middle"
              fontSize="11.5"
              fontWeight="700"
              fill={evalRes.isReversed ? 'var(--math-tangent)' : 'var(--math-area)'}
              fontFamily="var(--font-mono)"
            >
              Area = {formatNum(evalRes.uIntegral, 4)}
            </text>

            {/* Middle u = g(x) connector */}
            <g transform={`translate(${LEFT_X + PANEL_W + 4}, ${PANEL_Y + PANEL_H * 0.45})`}>
              <line
                x1={2}
                y1={0}
                x2={36}
                y2={0}
                stroke="var(--accent)"
                strokeWidth={2}
              />
              <polygon points="38,0 30,-5 30,5" fill="var(--accent)" />
              <text
                x={19}
                y={-10}
                textAnchor="middle"
                fontSize="10.5"
                fontWeight="700"
                fill="var(--accent)"
                fontFamily="var(--font-mono)"
              >
                g(x)
              </text>
            </g>

            {/* LEFT PANEL (x-world) */}
            <g transform={`translate(${LEFT_X}, ${PANEL_Y})`}>
              <rect
                x={0}
                y={0}
                width={PANEL_W}
                height={PANEL_H}
                rx={6}
                fill="var(--math-canvas-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1.1}
              />

              <g clipPath="url(#usub-left-clip)">
                <PlotGrid transform={xTransform} xLabel="x" yLabel="y" />

                {/* Shaded area in x-world */}
                {xAreaPolys.posPoints && (
                  <polygon
                    points={xAreaPolys.posPoints}
                    fill="var(--math-curve)"
                    fillOpacity={0.22}
                  />
                )}
                {xAreaPolys.negPoints && (
                  <polygon
                    points={xAreaPolys.negPoints}
                    fill="var(--math-tangent)"
                    fillOpacity={0.2}
                  />
                )}

                {/* Representative thin strip around midpoint */}
                {showSlicePair && (
                  <rect
                    x={xTransform.toScreenX(xm0)}
                    y={Math.min(xZeroY, xTransform.toScreenY(xMidVal))}
                    width={Math.max(2, xTransform.toScreenX(xm1) - xTransform.toScreenX(xm0))}
                    height={Math.abs(xTransform.toScreenY(xMidVal) - xZeroY)}
                    fill="var(--math-secant)"
                    fillOpacity={0.26}
                    stroke="var(--math-secant)"
                    strokeWidth={1.2}
                  />
                )}

                {/* Curve */}
                <path
                  d={xCurvePath}
                  fill="none"
                  stroke="var(--math-curve)"
                  strokeWidth="var(--math-curve-width)"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  style={{ filter: 'var(--math-glow)' }}
                />

                {/* Vertical guides at a and b */}
                <line
                  x1={aSx}
                  y1={xZeroY}
                  x2={aSx}
                  y2={xTransform.toScreenY(yAtA)}
                  stroke="var(--math-handle-p)"
                  strokeWidth={1.8}
                  strokeDasharray="4 3"
                />
                <line
                  x1={bSx}
                  y1={xZeroY}
                  x2={bSx}
                  y2={xTransform.toScreenY(yAtB)}
                  stroke="var(--math-handle-q)"
                  strokeWidth={1.8}
                  strokeDasharray="4 3"
                />

                {/* Forward direction bar on x-axis */}
                <line
                  x1={aSx}
                  y1={xZeroY}
                  x2={bSx}
                  y2={xZeroY}
                  stroke="var(--math-curve)"
                  strokeWidth={3}
                  strokeOpacity={0.65}
                />

                {/* Draggable handle a */}
                <g
                  onPointerDown={handlePointerDown('a')}
                  style={{ cursor: dragging === 'a' ? 'grabbing' : 'ew-resize' }}
                  role="slider"
                  aria-label="Drag lower bound a"
                  aria-valuenow={Number(a.toFixed(2))}
                >
                  <circle cx={aSx} cy={xZeroY} r={20} fill="transparent" />
                  <circle
                    cx={aSx}
                    cy={xZeroY}
                    r={8}
                    fill="var(--math-handle-p)"
                    stroke="var(--math-handle-ring)"
                    strokeWidth={2.4}
                  />
                  <rect
                    x={aPillX}
                    y={aPillY}
                    width={64}
                    height={20}
                    rx={5}
                    fill="var(--math-callout-bg)"
                    stroke="var(--math-callout-border)"
                    strokeWidth={1}
                  />
                  <text
                    x={aPillX + 32}
                    y={aPillY + 13.5}
                    textAnchor="middle"
                    fontSize="10.5"
                    fontWeight="700"
                    fill="var(--math-curve)"
                    fontFamily="var(--font-mono)"
                  >
                    a={formatNum(a, 2)}
                  </text>
                </g>

                {/* Draggable handle b */}
                <g
                  onPointerDown={handlePointerDown('b')}
                  style={{ cursor: dragging === 'b' ? 'grabbing' : 'ew-resize' }}
                  role="slider"
                  aria-label="Drag upper bound b"
                  aria-valuenow={Number(b.toFixed(2))}
                >
                  <circle cx={bSx} cy={xZeroY} r={20} fill="transparent" />
                  <circle
                    cx={bSx}
                    cy={xZeroY}
                    r={8}
                    fill="var(--math-handle-q)"
                    stroke="var(--math-handle-ring)"
                    strokeWidth={2.4}
                  />
                  <rect
                    x={bPillX}
                    y={bPillY}
                    width={64}
                    height={20}
                    rx={5}
                    fill="var(--math-callout-bg)"
                    stroke="var(--math-callout-border)"
                    strokeWidth={1}
                  />
                  <text
                    x={bPillX + 32}
                    y={bPillY + 13.5}
                    textAnchor="middle"
                    fontSize="10.5"
                    fontWeight="700"
                    fill="var(--math-secant)"
                    fontFamily="var(--font-mono)"
                  >
                    b={formatNum(b, 2)}
                  </text>
                </g>
              </g>
            </g>

            {/* RIGHT PANEL (u-world) */}
            <g transform={`translate(${RIGHT_X}, ${PANEL_Y})`}>
              <rect
                x={0}
                y={0}
                width={PANEL_W}
                height={PANEL_H}
                rx={6}
                fill="var(--math-canvas-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1.1}
              />

              <g clipPath="url(#usub-right-clip)">
                <PlotGrid transform={uTransform} xLabel="u" yLabel="y" />

                {/* Shaded area in u-world */}
                {uAreaPolys.posPoints && (
                  <polygon
                    points={uAreaPolys.posPoints}
                    fill={evalRes.isReversed ? 'var(--math-tangent)' : 'var(--math-area)'}
                    fillOpacity={0.24}
                  />
                )}
                {uAreaPolys.negPoints && (
                  <polygon
                    points={uAreaPolys.negPoints}
                    fill="var(--math-tangent)"
                    fillOpacity={0.22}
                  />
                )}

                {/* Corresponding stretched strip */}
                {showSlicePair && (
                  <rect
                    x={uTransform.toScreenX(um0)}
                    y={Math.min(uZeroY, uTransform.toScreenY(uMidVal))}
                    width={Math.max(2, uTransform.toScreenX(um1) - uTransform.toScreenX(um0))}
                    height={Math.abs(uTransform.toScreenY(uMidVal) - uZeroY)}
                    fill="var(--math-secant)"
                    fillOpacity={0.26}
                    stroke="var(--math-secant)"
                    strokeWidth={1.2}
                  />
                )}

                {/* Curve f(u) */}
                <path
                  d={uCurvePath}
                  fill="none"
                  stroke="var(--math-area)"
                  strokeWidth="var(--math-curve-width)"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  style={{ filter: 'var(--math-glow)' }}
                />

                {/* Vertical guides at u_a and u_b */}
                <line
                  x1={uaSx}
                  y1={uZeroY}
                  x2={uaSx}
                  y2={uTransform.toScreenY(yAtUa)}
                  stroke="var(--math-handle-p)"
                  strokeWidth={1.8}
                  strokeDasharray="4 3"
                />
                <line
                  x1={ubSx}
                  y1={uZeroY}
                  x2={ubSx}
                  y2={uTransform.toScreenY(yAtUb)}
                  stroke="var(--math-handle-q)"
                  strokeWidth={1.8}
                  strokeDasharray="4 3"
                />

                {/* Orientation arrow from u_a to u_b */}
                {Math.abs(ubSx - uaSx) > 10 && (
                  <g>
                    <line
                      x1={uaSx}
                      y1={uZeroY}
                      x2={ubSx}
                      y2={uZeroY}
                      stroke={evalRes.isReversed ? 'var(--math-tangent)' : 'var(--math-area)'}
                      strokeWidth={3.2}
                    />
                    <polygon
                      points={
                        ubSx >= uaSx
                          ? `${ubSx},${uZeroY} ${ubSx - 9},${uZeroY - 5} ${ubSx - 9},${uZeroY + 5}`
                          : `${ubSx},${uZeroY} ${ubSx + 9},${uZeroY - 5} ${ubSx + 9},${uZeroY + 5}`
                      }
                      fill={evalRes.isReversed ? 'var(--math-tangent)' : 'var(--math-area)'}
                    />
                  </g>
                )}

                {/* Reversal warning badge inside right panel if u_b < u_a */}
                {evalRes.isReversed && (
                  <g transform="translate(10, 10)">
                    <rect
                      x={0}
                      y={0}
                      width={216}
                      height={24}
                      rx={6}
                      fill="var(--math-callout-bg)"
                      stroke="var(--math-tangent)"
                      strokeWidth={1.2}
                    />
                    <text
                      x={108}
                      y={16}
                      textAnchor="middle"
                      fontSize="10.8"
                      fontWeight="700"
                      fill="var(--math-tangent)"
                      fontFamily="var(--font-mono)"
                    >
                      Bounds reversed: u_b &lt; u_a (−)
                    </text>
                  </g>
                )}

                {/* Marker u_a */}
                <circle
                  cx={uaSx}
                  cy={uZeroY}
                  r={6}
                  fill="var(--math-handle-p)"
                  stroke="var(--math-handle-ring)"
                  strokeWidth={2}
                />
                <rect
                  x={uaPillX}
                  y={uaPillY}
                  width={72}
                  height={20}
                  rx={5}
                  fill="var(--math-callout-bg)"
                  stroke="var(--math-callout-border)"
                  strokeWidth={1}
                />
                <text
                  x={uaPillX + 36}
                  y={uaPillY + 13.5}
                  textAnchor="middle"
                  fontSize="10.2"
                  fontWeight="700"
                  fill="var(--math-curve)"
                  fontFamily="var(--font-mono)"
                >
                  u_a={formatNum(evalRes.ua, 2)}
                </text>

                {/* Marker u_b */}
                <circle
                  cx={ubSx}
                  cy={uZeroY}
                  r={6}
                  fill="var(--math-handle-q)"
                  stroke="var(--math-handle-ring)"
                  strokeWidth={2}
                />
                <rect
                  x={ubPillX}
                  y={ubPillY}
                  width={72}
                  height={20}
                  rx={5}
                  fill="var(--math-callout-bg)"
                  stroke="var(--math-callout-border)"
                  strokeWidth={1}
                />
                <text
                  x={ubPillX + 36}
                  y={ubPillY + 13.5}
                  textAnchor="middle"
                  fontSize="10.2"
                  fontWeight="700"
                  fill="var(--math-secant)"
                  fontFamily="var(--font-mono)"
                >
                  u_b={formatNum(evalRes.ub, 2)}
                </text>
              </g>
            </g>

            {/* Bottom Live Numerical Proof Banner */}
            <g transform="translate(80, 450)">
              <rect
                x={0}
                y={0}
                width={640}
                height={34}
                rx={8}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1.2}
              />
              <text
                x={320}
                y={21.5}
                textAnchor="middle"
                fontSize="12"
                fontWeight="700"
                fill="var(--text-primary)"
                fontFamily="var(--font-mono)"
              >
                ∫[{formatNum(a, 2)}, {formatNum(b, 2)}] dx = {formatNum(evalRes.xIntegral, 4)}   ≡   ∫[{formatNum(evalRes.ua, 2)}, {formatNum(evalRes.ub, 2)}] du = {formatNum(evalRes.uIntegral, 4)}   (Δ = {formatNum(evalRes.difference, 4)})
              </text>
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            <MathTex tex={String.raw`x\text{-integrand: } ${meta.xIntegrandTex}`} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-area)' }} />
            <MathTex tex={String.raw`u\text{-integrand: } ${meta.uIntegrandTex}`} />
          </span>
          <span className="legend-item">
            <span
              className="legend-swatch"
              style={{ height: 10, background: 'var(--math-secant)', opacity: 0.45 }}
            />
            Matching area slice
          </span>
          <span className="legend-item">
            <span
              className="legend-swatch"
              style={{ height: 10, background: 'var(--math-tangent)', opacity: 0.45 }}
            />
            Negative / reversed area
          </span>
        </div>

        <div className="viz-controls-row" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
          <label className="control-field">
            <div className="control-label-row">
              <span>Lower bound a</span>
              <span className="mono-val">{formatNum(a, 2)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={meta.xMinBound}
              max={Number((b - 0.15).toFixed(2))}
              step={0.02}
              value={a}
              onChange={(e) => {
                const next = clampBoundsForPreset(preset, Number(e.target.value), b);
                setA(next.a);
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
              min={Number((a + 0.15).toFixed(2))}
              max={meta.xMaxBound}
              step={0.02}
              value={b}
              onChange={(e) => {
                const next = clampBoundsForPreset(preset, a, Number(e.target.value));
                setB(next.b);
                setActivePromptId('');
              }}
            />
          </label>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">u-Substitution Area Warp</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>x-Integral</span>
            <MathTex
              tex={String.raw`\int_{${formatNum(a, 2)}}^{${formatNum(b, 2)}} ${meta.xIntegrandTex}\,dx = ${formatNum(evalRes.xIntegral, 4)}`}
            />
          </div>
          <div className="readout-row">
            <span>u-Integral</span>
            <MathTex
              tex={String.raw`\int_{${formatNum(evalRes.ua, 2)}}^{${formatNum(evalRes.ub, 2)}} ${meta.uIntegrandTex}\,du = ${formatNum(evalRes.uIntegral, 4)}`}
            />
          </div>
          <div className="readout-row">
            <span>Domain width</span>
            <MathTex
              tex={String.raw`\Delta x = ${formatNum(evalRes.xSpan, 2)} \;\mapsto\; |\Delta u| = ${formatNum(evalRes.uMagnitudeSpan, 2)}`}
            />
          </div>
          <div className="readout-row">
            <span>Height factor</span>
            <MathTex
              tex={String.raw`g'(x_m) = ${formatNum(evalRes.midpointGPrime, 2)}`}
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

export default USubstitutionStretchViz;
