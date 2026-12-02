import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import { buildPolylinePath, clamp, createPlotTransform, formatNum } from '../shared/plot';
import {
  FTC_PRESETS,
  FTC_X_MAX,
  FTC_X_MIN,
  SLIVER_DX,
  computeAccumulationBounds,
  evaluateAccumulation,
  evaluateFtcIntegrand,
  findFtcStationaryPoints,
  getFtcPreset,
  sampleFtcCurves,
  type FtcPresetId,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 560;
const PANEL_X = 16;
const PANEL_WIDTH = 768;
const TOP_PANEL_Y = 16;
const BOTTOM_PANEL_Y = 298;
const PANEL_HEIGHT = 246;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  preset: FtcPresetId;
  a: number;
  x: number;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'zero-extremum',
    title: '1. A sign change in f makes A turn',
    description:
      'At x ≈ 1.33 on the parabola, f(x) crosses 0 from negative to positive—so the sliver height vanishes and A(x) hits a smooth local valley.',
    preset: 'parabola',
    a: -2,
    x: 4 / 3,
  },
  {
    id: 'flat-crossing',
    title: '2. A horizontal tangent with no turn',
    description: 'Compare f(t) = t² at zero. Drag x across zero and see whether A keeps rising on both sides.',
    preset: 'square',
    a: -2,
    x: 0,
  },
  {
    id: 'negative-drains',
    title: '3. Negative f(t) drains A(x) downward',
    description:
      'Where 1.6 sin(t) dips below the axis (−2.2 to 0), each new sliver adds negative area, pulling A(x) steadily downward with a negative tangent slope.',
    preset: 'sine',
    a: -2.2,
    x: -0.8,
  },
  {
    id: 'linear-builds-quadratic',
    title: '4. Linear f(t) builds quadratic A(x)',
    description:
      'Integrating the straight line 0.6t + 1 accumulates a parabolic curve A(x) = 0.3x² + x − C whose tangent slope at every x matches f(x) above.',
    preset: 'linear',
    a: -2,
    x: 1.5,
  },
];

export function FtcAccumulationViz() {
  const uid = useId().replace(/:/g, '');
  const topClipId = `ftc-top-${uid}`;
  const botClipId = `ftc-bot-${uid}`;

  const [preset, setPreset] = useState<FtcPresetId>('parabola');
  const [a, setA] = useState<number>(-2);
  const [x, setX] = useState<number>(4 / 3);
  const [dragging, setDragging] = useState<'x' | 'a' | null>(null);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [activePromptId, setActivePromptId] = useState<string>('zero-extremum');

  const svgRef = useRef<SVGSVGElement | null>(null);
  const animRef = useRef<number | null>(null);

  const presetMeta = getFtcPreset(preset);
  const topTransform = useMemo(
    () => createPlotTransform(presetMeta.fBounds, PANEL_WIDTH, PANEL_HEIGHT),
    [presetMeta.fBounds],
  );
  const aBounds = useMemo(() => computeAccumulationBounds(preset, a), [preset, a]);
  const botTransform = useMemo(
    () => createPlotTransform(aBounds, PANEL_WIDTH, PANEL_HEIGHT),
    [aBounds],
  );

  useEffect(() => {
    return () => {
      if (animRef.current !== null) {
        cancelAnimationFrame(animRef.current);
      }
    };
  }, []);

  const stopSweep = () => {
    if (animRef.current !== null) {
      cancelAnimationFrame(animRef.current);
      animRef.current = null;
    }
    setIsPlaying(false);
  };

  const togglePlay = () => {
    if (isPlaying) {
      stopSweep();
      return;
    }
    stopSweep();
    const startX = x >= FTC_X_MAX - 0.08 ? a : x;
    const endX = FTC_X_MAX;
    const span = Math.max(0.2, endX - startX);
    const fullSpan = FTC_X_MAX - FTC_X_MIN;
    const durationMs = Math.max(600, (span / fullSpan) * 4600);
    const startTime = performance.now();
    setIsPlaying(true);

    const step = (now: number) => {
      const frac = clamp((now - startTime) / durationMs, 0, 1);
      setX(clamp(startX + span * frac, FTC_X_MIN, FTC_X_MAX));
      if (frac < 1) {
        animRef.current = requestAnimationFrame(step);
      } else {
        animRef.current = null;
        setIsPlaying(false);
      }
    };

    animRef.current = requestAnimationFrame(step);
  };

  const { fPoints, aPoints } = useMemo(
    () => sampleFtcCurves(preset, a, 220),
    [preset, a],
  );
  const fPath = useMemo(
    () => buildPolylinePath(fPoints, topTransform),
    [fPoints, topTransform],
  );
  const aPath = useMemo(
    () => buildPolylinePath(aPoints, botTransform),
    [aPoints, botTransform],
  );

  // Shaded area polygons from a to x
  const areaPolygons = useMemo(() => {
    if (Math.abs(x - a) < 1e-6) {
      return { abovePoints: '', belowPoints: '' };
    }
    const lo = Math.min(a, x);
    const hi = Math.max(a, x);
    const steps = 120;
    const yZero = topTransform.toScreenY(0);
    const sxStart = topTransform.toScreenX(lo);
    const sxEnd = topTransform.toScreenX(hi);

    const above: string[] = [`${sxStart.toFixed(2)},${yZero.toFixed(2)}`];
    const below: string[] = [`${sxStart.toFixed(2)},${yZero.toFixed(2)}`];

    for (let i = 0; i <= steps; i += 1) {
      const t = lo + (i / steps) * (hi - lo);
      const y = evaluateFtcIntegrand(preset, t);
      const sx = topTransform.toScreenX(t).toFixed(2);
      above.push(`${sx},${topTransform.toScreenY(Math.max(0, y)).toFixed(2)}`);
      below.push(`${sx},${topTransform.toScreenY(Math.min(0, y)).toFixed(2)}`);
    }

    above.push(`${sxEnd.toFixed(2)},${yZero.toFixed(2)}`);
    below.push(`${sxEnd.toFixed(2)},${yZero.toFixed(2)}`);
    return { abovePoints: above.join(' '), belowPoints: below.join(' ') };
  }, [preset, a, x, topTransform]);

  const stationaryPoints = useMemo(() => findFtcStationaryPoints(preset), [preset]);
  const stationaryPoint = stationaryPoints.find((point) => point.x === x);
  const fx = stationaryPoint ? 0 : evaluateFtcIntegrand(preset, x);
  const ax = evaluateAccumulation(preset, a, x);

  const reversed = x < a;
  const aboveFill = reversed ? 'var(--math-tangent)' : 'var(--math-area)';
  const belowFill = reversed ? 'var(--math-area)' : 'var(--math-tangent)';

  // Thin sliver [x, x + dx]
  const sliverEnd = Math.min(FTC_X_MAX, x + SLIVER_DX);
  const sliverWidthWorld = Math.max(0.02, sliverEnd - x);
  const sliverSx = topTransform.toScreenX(x);
  const sliverWidthPx = Math.max(4, topTransform.toScreenX(x + sliverWidthWorld) - sliverSx);
  const topZeroY = topTransform.toScreenY(0);
  const sliverTopY = topTransform.toScreenY(fx);

  // Tangent segment on bottom panel around (x, A(x)) with slope f(x)
  const tanSpan = 0.72;
  const tanX1 = x - tanSpan;
  const tanY1 = ax - fx * tanSpan;
  const tanX2 = x + tanSpan;
  const tanY2 = ax + fx * tanSpan;

  const clientToWorldX = (clientX: number): number => {
    const svg = svgRef.current;
    if (!svg) return x;
    const rect = svg.getBoundingClientRect();
    const svgX = ((clientX - rect.left) / rect.width) * SVG_WIDTH;
    const localX = clamp(svgX - PANEL_X, 0, PANEL_WIDTH);
    return clamp(topTransform.toWorldX(localX), FTC_X_MIN, FTC_X_MAX);
  };

  const snapXToStationaryPoint = (wx: number) =>
    stationaryPoints.find((point) => Math.abs(point.x - wx) < 0.025)?.x ?? wx;

  const handleSvgPointerDown = (event: React.PointerEvent<SVGSVGElement>) => {
    stopSweep();
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging('x');
    setActivePromptId('');
    setX(snapXToStationaryPoint(clientToWorldX(event.clientX)));
  };

  const handleAnchorPointerDown = (event: React.PointerEvent<SVGGElement>) => {
    event.stopPropagation();
    stopSweep();
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging('a');
    setActivePromptId('');
  };

  const handleSvgPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging) return;
    const wx = clientToWorldX(event.clientX);
    if (dragging === 'x') {
      setX(snapXToStationaryPoint(wx));
    } else {
      setA(clamp(wx, -2.5, 1.5));
    }
  };

  const handleSvgPointerUp = () => {
    setDragging(null);
  };

  const selectPreset = (nextId: FtcPresetId) => {
    stopSweep();
    const meta = getFtcPreset(nextId);
    setPreset(nextId);
    setA(meta.defaultA);
    setX(meta.defaultX);
    setActivePromptId('');
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    stopSweep();
    setPreset(prompt.preset);
    setA(prompt.a);
    setX(prompt.x);
    setActivePromptId(prompt.id);
  };

  const localX = topTransform.toScreenX(x);
  const localA = topTransform.toScreenX(a);
  const globalX = PANEL_X + localX;
  const globalTopFy = TOP_PANEL_Y + topTransform.toScreenY(fx);
  const globalBotAy = BOTTOM_PANEL_Y + botTransform.toScreenY(ax);

  const handlesClose = Math.abs(localX - localA) < 78;
  const aPillY = handlesClose ? topZeroY - 32 : topZeroY + 12;
  const xPillY = topZeroY + 12;

  const insightMessage = useMemo(() => {
    if (stationaryPoint?.kind === 'minimum') {
      return 'Here f(x) changes from negative to positive. A(x) goes from decreasing to increasing, so its horizontal tangent marks a local minimum.';
    }
    if (stationaryPoint?.kind === 'maximum') {
      return 'Here f(x) changes from positive to negative. A(x) goes from increasing to decreasing, so its horizontal tangent marks a local maximum.';
    }
    if (stationaryPoint?.kind === 'flat') {
      return 'A(x) has a horizontal tangent at zero and keeps increasing through it because f(x) stays positive on both sides.';
    }
    if (Math.abs(fx) < 0.08) {
      return `A(x) is ${fx > 0 ? 'increasing' : 'decreasing'} slowly here because f(x) is small and ${fx > 0 ? 'positive' : 'negative'}.`;
    }
    if (reversed) {
      return `With x < a, moving rightward decreases the backward interval [x, a]—yet A'(x) = f(x) = ${formatNum(fx, 2)} STILL holds!`;
    }
    if (fx > 0) {
      return `Positive integrand f(${formatNum(x, 2)}) = ${formatNum(fx, 2)} adds a sliver dA ≈ ${formatNum(fx * SLIVER_DX, 3)}, lifting A(x) upward at slope ${formatNum(fx, 2)}.`;
    }
    return `Negative integrand f(${formatNum(x, 2)}) = ${formatNum(fx, 2)} subtracts area dA ≈ ${formatNum(fx * SLIVER_DX, 3)}, pulling A(x) downward at slope ${formatNum(fx, 2)}.`;
  }, [fx, x, reversed, stationaryPoint]);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Choose integrand f(t)">
            {FTC_PRESETS.map((item) => (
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
              className="btn btn-sm btn-primary"
              onClick={togglePlay}
            >
              {isPlaying ? 'Pause Sweep' : 'Sweep x'}
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                stopSweep();
                setX(a);
                setActivePromptId('');
              }}
            >
              Reset x = a
            </button>
          </div>
        </div>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            style={{
              aspectRatio: `${SVG_WIDTH} / ${SVG_HEIGHT}`,
              cursor: dragging ? 'grabbing' : 'ew-resize',
            }}
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
            onPointerDown={handleSvgPointerDown}
            onPointerMove={handleSvgPointerMove}
            onPointerUp={handleSvgPointerUp}
            onPointerCancel={handleSvgPointerUp}
            aria-label="Fundamental Theorem of Calculus dual graph linking f(t) area sliver to slope of A(x)"
          >
            <defs>
              <clipPath id={topClipId}>
                <rect x={0} y={0} width={PANEL_WIDTH} height={PANEL_HEIGHT} rx={6} />
              </clipPath>
              <clipPath id={botClipId}>
                <rect x={0} y={0} width={PANEL_WIDTH} height={PANEL_HEIGHT} rx={6} />
              </clipPath>
            </defs>

            {/* Top Panel: f(t) and shaded area + sliver */}
            <g transform={`translate(${PANEL_X}, ${TOP_PANEL_Y})`}>
              <rect
                x={0}
                y={0}
                width={PANEL_WIDTH}
                height={PANEL_HEIGHT}
                rx={6}
                fill="var(--math-canvas-bg)"
                stroke="var(--math-grid-major)"
                strokeWidth={1.2}
              />
              <g clipPath={`url(#${topClipId})`}>
                <PlotGrid transform={topTransform} xLabel="t" yLabel="f(t)" />

                {/* Shaded accumulated area from a to x */}
                {areaPolygons.abovePoints && (
                  <polygon
                    points={areaPolygons.abovePoints}
                    fill={aboveFill}
                    fillOpacity={0.25}
                  />
                )}
                {areaPolygons.belowPoints && (
                  <polygon
                    points={areaPolygons.belowPoints}
                    fill={belowFill}
                    fillOpacity={0.21}
                  />
                )}

                {/* Highlighted thin sliver [x, x + dx] */}
                <rect
                  x={sliverSx}
                  y={Math.min(topZeroY, sliverTopY)}
                  width={sliverWidthPx}
                  height={Math.max(1.5, Math.abs(sliverTopY - topZeroY))}
                  fill="var(--math-tangent)"
                  fillOpacity={0.42}
                  stroke="var(--math-tangent)"
                  strokeWidth={1.6}
                />

                {/* Main f(t) curve */}
                <path
                  d={fPath}
                  fill="none"
                  stroke="var(--math-curve)"
                  strokeWidth="var(--math-curve-width)"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  style={{ filter: 'var(--math-glow)' }}
                />

                {/* Zeros of f(t) */}
                {stationaryPoints.map(({ x: zx }) => (
                  <circle
                    key={`fz-${zx}`}
                    cx={topTransform.toScreenX(zx)}
                    cy={topZeroY}
                    r={4.5}
                    fill="var(--math-canvas-bg)"
                    stroke="var(--math-handle-q)"
                    strokeWidth={2}
                  />
                ))}

                {/* Anchor bound a marker */}
                <line
                  x1={localA}
                  y1={topZeroY}
                  x2={localA}
                  y2={topTransform.toScreenY(evaluateFtcIntegrand(preset, a))}
                  stroke="var(--math-handle-q)"
                  strokeWidth={1.8}
                  strokeDasharray="4 3"
                />
                <g
                  onPointerDown={handleAnchorPointerDown}
                  style={{ cursor: dragging === 'a' ? 'grabbing' : 'ew-resize' }}
                  role="slider"
                  aria-label="Drag fixed lower bound a"
                  aria-valuenow={Number(a.toFixed(2))}
                >
                  <circle cx={localA} cy={topZeroY} r={18} fill="transparent" />
                  <circle
                    cx={localA}
                    cy={topZeroY}
                    r={7}
                    fill="var(--math-handle-q)"
                    stroke="var(--math-handle-ring)"
                    strokeWidth={2}
                  />
                  <rect
                    x={clamp(localA - 36, 6, PANEL_WIDTH - 78)}
                    y={clamp(aPillY, 6, PANEL_HEIGHT - 26)}
                    width={72}
                    height={20}
                    rx={5}
                    fill="var(--math-callout-bg)"
                    stroke="var(--math-callout-border)"
                    strokeWidth={1}
                  />
                  <text
                    x={clamp(localA - 36, 6, PANEL_WIDTH - 78) + 36}
                    y={clamp(aPillY, 6, PANEL_HEIGHT - 26) + 14}
                    textAnchor="middle"
                    fontSize="11"
                    fontWeight="700"
                    fill="var(--math-secant)"
                    fontFamily="var(--font-mono)"
                  >
                    a={formatNum(a, 1)}
                  </text>
                </g>

                {/* Sliver label */}
                <g transform={`translate(${clamp(sliverSx + sliverWidthPx + 8, 8, PANEL_WIDTH - 146)}, 12)`}>
                  <rect
                    width={138}
                    height={22}
                    rx={5}
                    fill="var(--math-callout-bg)"
                    stroke="var(--math-tangent)"
                    strokeWidth={1.1}
                  />
                  <text
                    x={69}
                    y={15}
                    textAnchor="middle"
                    fontSize="11"
                    fontWeight="700"
                    fontFamily="var(--font-mono)"
                    fill="var(--math-tangent)"
                  >
                    f(x) = {formatNum(fx, 2)}
                  </text>
                </g>
              </g>
            </g>

            {/* Bottom Panel: A(x) = \int_a^x f(t) dt */}
            <g transform={`translate(${PANEL_X}, ${BOTTOM_PANEL_Y})`}>
              <rect
                x={0}
                y={0}
                width={PANEL_WIDTH}
                height={PANEL_HEIGHT}
                rx={6}
                fill="var(--math-canvas-bg)"
                stroke="var(--math-grid-major)"
                strokeWidth={1.2}
              />
              <g clipPath={`url(#${botClipId})`}>
                <PlotGrid transform={botTransform} xLabel="x" yLabel="A(x)" />

                {/* A(x) curve */}
                <path
                  d={aPath}
                  fill="none"
                  stroke="var(--math-area)"
                  strokeWidth={2.8}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />

                {/* Stationary points aligned with f(t) = 0 */}
                {stationaryPoints.map(({ x: zx }) => {
                  const az = evaluateAccumulation(preset, a, zx);
                  return (
                    <circle
                      key={`az-${zx}`}
                      cx={botTransform.toScreenX(zx)}
                      cy={botTransform.toScreenY(az)}
                      r={5}
                      fill="var(--math-canvas-bg)"
                      stroke="var(--math-handle-q)"
                      strokeWidth={2.2}
                    />
                  );
                })}

                {/* Live tangent line at (x, A(x)) whose slope equals f(x) */}
                <line
                  x1={botTransform.toScreenX(tanX1)}
                  y1={botTransform.toScreenY(tanY1)}
                  x2={botTransform.toScreenX(tanX2)}
                  y2={botTransform.toScreenY(tanY2)}
                  stroke="var(--math-tangent)"
                  strokeWidth={2.6}
                  strokeLinecap="round"
                />
              </g>
            </g>

            {/* Alignment lines at zeros of f(t) */}
            {stationaryPoints.map(({ x: zx }) => {
              const gx = PANEL_X + topTransform.toScreenX(zx);
              const gyTop = TOP_PANEL_Y + topZeroY;
              const gyBot = BOTTOM_PANEL_Y + botTransform.toScreenY(evaluateAccumulation(preset, a, zx));
              return (
                <line
                  key={`align-z-${zx}`}
                  x1={gx}
                  y1={gyTop}
                  x2={gx}
                  y2={gyBot}
                  stroke="var(--math-delta-stroke)"
                  strokeWidth={1.2}
                  strokeDasharray="3 4"
                  opacity={0.75}
                />
              );
            })}

            {/* Divider strip between panels */}
            <g transform={`translate(${PANEL_X + 8}, 270)`}>
              <rect width={300} height={20} rx={5} fill="var(--bg-subtle)" />
              <text
                x={10}
                y={14}
                fontSize="11"
                fontWeight="700"
                fontFamily="var(--font-mono)"
                fill="var(--math-area)"
              >
                Accumulation A(x)  |  Tangent slope A&apos;(x) = f(x)
              </text>
            </g>

            {/* Vertical alignment line tracking x across both panels */}
            <line
              x1={globalX}
              y1={TOP_PANEL_Y}
              x2={globalX}
              y2={BOTTOM_PANEL_Y + PANEL_HEIGHT}
              stroke="var(--math-axis)"
              strokeWidth={1.2}
              strokeDasharray="4 4"
              opacity={0.55}
            />

            {/* Draggable handle at x on top x-axis */}
            <g
              role="slider"
              aria-label="Drag upper limit x"
              aria-valuenow={Number(x.toFixed(2))}
              style={{ cursor: dragging === 'x' ? 'grabbing' : 'ew-resize' }}
            >
              <circle cx={globalX} cy={TOP_PANEL_Y + topZeroY} r={20} fill="transparent" />
              <circle
                cx={globalX}
                cy={TOP_PANEL_Y + topZeroY}
                r={8.5}
                fill="var(--math-handle-p)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2.5}
              />
              <circle
                cx={globalX}
                cy={globalTopFy}
                r={5.5}
                fill="var(--math-tangent)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2}
              />
              <rect
                x={clamp(globalX - 38, PANEL_X + 4, SVG_WIDTH - 86)}
                y={TOP_PANEL_Y + clamp(xPillY, 6, PANEL_HEIGHT - 26)}
                width={76}
                height={20}
                rx={5}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={clamp(globalX - 38, PANEL_X + 4, SVG_WIDTH - 86) + 38}
                y={TOP_PANEL_Y + clamp(xPillY, 6, PANEL_HEIGHT - 26) + 14}
                textAnchor="middle"
                fontSize="11"
                fontWeight="700"
                fill="var(--math-curve)"
                fontFamily="var(--font-mono)"
              >
                x={formatNum(x, 2)}
              </text>
            </g>

            {/* Point (x, A(x)) + slope pill in bottom panel */}
            <g>
              <circle
                cx={globalX}
                cy={globalBotAy}
                r={7.5}
                fill="var(--math-area)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2.4}
              />
              <rect
                x={clamp(globalX + 12, PANEL_X + 6, SVG_WIDTH - 156)}
                y={clamp(globalBotAy - 12, BOTTOM_PANEL_Y + 6, BOTTOM_PANEL_Y + PANEL_HEIGHT - 28)}
                width={138}
                height={22}
                rx={5}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={clamp(globalX + 12, PANEL_X + 6, SVG_WIDTH - 156) + 69}
                y={clamp(globalBotAy - 12, BOTTOM_PANEL_Y + 6, BOTTOM_PANEL_Y + PANEL_HEIGHT - 28) + 15}
                textAnchor="middle"
                fontSize="11"
                fontWeight="700"
                fontFamily="var(--font-mono)"
                fill="var(--math-tangent)"
              >
                slope = {formatNum(fx, 3)}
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
            <span className="legend-swatch" style={{ background: 'var(--math-area)' }} />
            <MathTex tex={String.raw`A(x) = \int_a^x f(t)\,dt`} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-tangent)' }} />
            Sliver <MathTex tex={String.raw`dA \approx f(x)\,dx`} /> &amp; tangent slope
          </span>
        </div>

        <div className="viz-controls-row">
          <label className="control-field">
            <div className="control-label-row">
              <span>Upper limit x</span>
              <span className="mono-val">x = {formatNum(x, 2)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={FTC_X_MIN}
              max={FTC_X_MAX}
              step={0.05}
              value={x}
              onChange={(e) => {
                stopSweep();
                setX(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </label>

          <label className="control-field">
            <div className="control-label-row">
              <span>Anchor bound a</span>
              <span className="mono-val">a = {formatNum(a, 1)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={-2.5}
              max={1.5}
              step={0.1}
              value={a}
              onChange={(e) => {
                stopSweep();
                setA(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </label>

          <div className="control-field">
            <div className="control-label-row">
              <span>Sliver width dx</span>
              <span className="mono-val">dx = {SLIVER_DX.toFixed(2)}</span>
            </div>
            <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
              <MathTex tex={String.raw`\frac{\Delta A}{dx} \approx f(x)`} />
            </span>
          </div>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Fundamental Theorem of Calculus</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <MathTex tex={String.raw`A(${formatNum(x, 2)}) = \int_{${formatNum(a, 1)}}^{${formatNum(x, 2)}} f(t)\,dt`} />
            <strong className="mono-val" style={{ color: 'var(--math-area)' }}>
              {formatNum(ax, 3)}
            </strong>
          </div>
          <div className="readout-row">
            <MathTex tex={String.raw`\text{Slope } A'(${formatNum(x, 2)}) = f(${formatNum(x, 2)})`} />
            <strong className="mono-val" style={{ color: 'var(--math-tangent)' }}>
              {formatNum(fx, 3)}
            </strong>
          </div>
          <div className="readout-row">
            <MathTex tex={String.raw`\text{Sliver } dA \approx f(x)\,dx`} />
            <span className="mono-val">
              {formatNum(fx * SLIVER_DX, 3)}
            </span>
          </div>
        </div>

        <div className="insight-callout">{insightMessage}</div>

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

export default FtcAccumulationViz;
