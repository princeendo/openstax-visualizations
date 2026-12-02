import { useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import { buildPolylinePath, clamp, createPlotTransform, formatNum } from '../shared/plot';
import {
  B_MAX,
  B_MIN,
  C_MAX,
  C_MIN,
  INITIAL_Y0,
  ROOT_VIEWPORT,
  TIME_VIEWPORT,
  T_MAX,
  computeCharacteristicRoots,
  computeCriticalDamping,
  computeSettlingTime2Percent,
  evaluateParamsFromRootDrag,
  getRegimeLabel,
  sampleEnvelopeCurves,
  sampleHomogeneousTimeSeries,
  sampleRootLocusArc,
  type ComplexNumber,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;

const LEFT_X = 20;
const LEFT_Y = 70;
const LEFT_W = 460;
const LEFT_H = 410;

const RIGHT_X = 505;
const RIGHT_Y = 80;
const RIGHT_W = 275;
const RIGHT_H = 280;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  b: number;
  c: number;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'complex-spirals',
    title: '1. Complex conjugate roots drive damped oscillations',
    description:
      'At b = 0.7, c = 3.2 (b² < 4c), roots sit off the real axis at Re(r) = -b/2 ± iω_d. Their real part sets the exponential decay envelope ±Ae^{Re(r)t}, while Im(r) sets oscillation frequency.',
    b: 0.7,
    c: 3.2,
  },
  {
    id: 'critical-damping',
    title: '2. Critical damping returns fastest without overshoot',
    description:
      'When b = 2√c (here c = 2.5, b ≈ 3.16), the two conjugate roots collide on the negative real axis. The system settles toward y = 0 as rapidly as possible without crossing zero.',
    b: 2 * Math.sqrt(2.5),
    c: 2.5,
  },
  {
    id: 'overdamped-split',
    title: '3. Double real root splits along the real axis (b > 2√c)',
    description:
      'Push b = 4.4 with c = 2.0. The collided root splits into two distinct negative real roots: one fast mode decays immediately, while the slower root near 0 governs a sluggish tail.',
    b: 4.4,
    c: 2.0,
  },
];

function formatComplexRoot(r: ComplexNumber): string {
  const reStr = formatNum(r.re, 2);
  if (Math.abs(r.im) < 1e-3) return reStr;
  const sign = r.im >= 0 ? '+' : '-';
  return `${reStr} ${sign} ${formatNum(Math.abs(r.im), 2)}i`;
}

export function SecondOrderHomogeneousViz() {
  const [b, setB] = useState<number>(0.8);
  const [c, setC] = useState<number>(2.5);
  const [draggingRoot, setDraggingRoot] = useState<boolean>(false);
  const [activePromptId, setActivePromptId] = useState<string>('');

  const rightPaneRef = useRef<SVGSVGElement | null>(null);

  const timeTransform = useMemo(
    () => createPlotTransform(TIME_VIEWPORT, LEFT_W, LEFT_H),
    [],
  );
  const rootTransform = useMemo(
    () => createPlotTransform(ROOT_VIEWPORT, RIGHT_W, RIGHT_H),
    [],
  );

  const charInfo = useMemo(() => computeCharacteristicRoots(b, c), [b, c]);
  const settlingTime = useMemo(() => computeSettlingTime2Percent(b, c), [b, c]);
  const regimeLabel = getRegimeLabel(charInfo.regime);

  const solutionPath = useMemo(() => {
    const pts = sampleHomogeneousTimeSeries(b, c, T_MAX, 260);
    return buildPolylinePath(pts, timeTransform);
  }, [b, c, timeTransform]);

  const envelopePaths = useMemo(() => {
    const env = sampleEnvelopeCurves(b, c, T_MAX, 160);
    if (!env) return null;
    return {
      upper: buildPolylinePath(env.upper, timeTransform),
      lower: buildPolylinePath(env.lower, timeTransform),
    };
  }, [b, c, timeTransform]);

  const locusArcPath = useMemo(() => {
    const pts = sampleRootLocusArc(c, 90);
    return buildPolylinePath(pts, rootTransform);
  }, [c, rootTransform]);

  const r1Screen = {
    x: rootTransform.toScreenX(charInfo.r1.re),
    y: rootTransform.toScreenY(charInfo.r1.im),
  };
  const r2Screen = {
    x: rootTransform.toScreenX(charInfo.r2.re),
    y: rootTransform.toScreenY(charInfo.r2.im),
  };

  const updateFromRootPointer = (clientX: number, clientY: number) => {
    const pane = rightPaneRef.current;
    if (!pane) return;
    const rect = pane.getBoundingClientRect();
    const sx = clamp(((clientX - rect.left) / rect.width) * RIGHT_W, 0, RIGHT_W);
    const sy = clamp(((clientY - rect.top) / rect.height) * RIGHT_H, 0, RIGHT_H);
    const rx = rootTransform.toWorldX(sx);
    const ry = rootTransform.toWorldY(sy);
    const next = evaluateParamsFromRootDrag(rx, ry, b, c);
    setB(Number(next.b.toFixed(3)));
    setC(Number(next.c.toFixed(2)));
    setActivePromptId('');
  };

  const handleRootPanePointerDown = (event: React.PointerEvent<SVGSVGElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    setDraggingRoot(true);
    updateFromRootPointer(event.clientX, event.clientY);
  };

  const handleRootPanePointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!draggingRoot) return;
    updateFromRootPointer(event.clientX, event.clientY);
  };

  const handleRootPanePointerUp = (event: React.PointerEvent<SVGSVGElement>) => {
    if (draggingRoot && event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    setDraggingRoot(false);
  };

  const snapCritical = () => {
    const critB = clamp(computeCriticalDamping(c), B_MIN, B_MAX);
    setB(critB);
    setActivePromptId('');
  };

  const applyQuickMode = (mode: 'undamped' | 'under' | 'over') => {
    setActivePromptId('');
    if (mode === 'undamped') {
      setB(0);
      setC(2.5);
    } else if (mode === 'under') {
      setB(0.8);
      setC(2.5);
    } else {
      setB(4.4);
      setC(2.0);
    }
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setB(prompt.b);
    setC(prompt.c);
    setActivePromptId(prompt.id);
  };

  const rootEqTex = useMemo(() => {
    return String.raw`r^2 + ${formatNum(b, 2)}\,r + ${formatNum(c, 2)} = 0`;
  }, [b, c]);

  const rootsTex = useMemo(() => {
    if (charInfo.regime === 'critical') {
      return String.raw`r_{1,2} = ${formatNum(charInfo.r1.re, 2)} \text{ (double)}`;
    }
    if (charInfo.discriminant < 0) {
      return String.raw`r_{1,2} = ${formatNum(charInfo.r1.re, 2)} \pm ${formatNum(Math.abs(charInfo.r1.im), 2)}i`;
    }
    return String.raw`r_1 = ${formatNum(charInfo.r1.re, 2)},\; r_2 = ${formatNum(charInfo.r2.re, 2)}`;
  }, [charInfo]);

  const insightCopy = useMemo(() => {
    switch (charInfo.regime) {
      case 'undamped':
        return `With b = 0, both roots sit on the imaginary axis (±${formatNum(Math.sqrt(c), 2)}i). Energy is conserved, so y(t) oscillates forever with constant amplitude ${formatNum(INITIAL_Y0, 1)}.`;
      case 'underdamped':
        return `Roots are complex conjugates with Re(r) = ${formatNum(charInfo.r1.re, 2)} and frequency ω_d = ${formatNum(Math.abs(charInfo.r1.im), 2)}. Increasing b pulls roots leftward along the semicircle |r| = √c.`;
      case 'critical':
        return `Critical damping! Discriminant b² - 4c = 0 merges both roots into a double root at r = -√c = ${formatNum(charInfo.r1.re, 2)}, returning to equilibrium fastest without overshoot.`;
      case 'overdamped':
        return `Overdamped (b² > 4c): the roots split along the real axis to ${formatNum(charInfo.r1.re, 2)} and ${formatNum(charInfo.r2.re, 2)}. The rightmost root (${formatNum(charInfo.r1.re, 2)}) limits how fast y(t) decays.`;
    }
  }, [charInfo, c]);

  const regimeColorVar =
    charInfo.regime === 'critical'
      ? 'var(--math-area)'
      : charInfo.regime === 'overdamped'
        ? 'var(--math-secant)'
        : charInfo.regime === 'undamped'
          ? 'var(--math-curve)'
          : 'var(--math-tangent)';

  const realTicks = [-4, -3, -2, -1, 0];
  const imagTicks = [-2, -1, 1, 2];

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Damping regime presets">
            <button
              type="button"
              className={`btn btn-sm preset-chip ${charInfo.regime === 'undamped' ? 'is-selected is-active' : ''}`}
              onClick={() => applyQuickMode('undamped')}
            >
              Undamped (b = 0)
            </button>
            <button
              type="button"
              className={`btn btn-sm preset-chip ${charInfo.regime === 'underdamped' ? 'is-selected is-active' : ''}`}
              onClick={() => applyQuickMode('under')}
            >
              Underdamped
            </button>
            <button
              type="button"
              className={`btn btn-sm preset-chip ${charInfo.regime === 'overdamped' ? 'is-selected is-active' : ''}`}
              onClick={() => applyQuickMode('over')}
            >
              Overdamped
            </button>
          </div>

          <button
            type="button"
            className={`btn btn-sm ${charInfo.regime === 'critical' ? 'btn-primary' : ''}`}
            onClick={snapCritical}
          >
            Snap Critical Damping (b = 2√c)
          </button>
        </div>

        <div className="svg-stage-wrap">
          <svg
            className="viz-svg"
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
            aria-label="Second-order homogeneous ODE time response and complex characteristic root plane"
          >
            <rect
              x={0}
              y={0}
              width={SVG_WIDTH}
              height={SVG_HEIGHT}
              fill="var(--math-canvas-bg)"
            />

            {/* Pane Headers */}
            <text
              x={LEFT_X}
              y={44}
              fill="var(--text-primary)"
              fontSize={14}
              fontWeight={700}
              fontFamily="var(--font-sans)"
            >
              Time Solution y(t) for y&apos;&apos; + b y&apos; + c y = 0
            </text>
            <text
              x={LEFT_X}
              y={60}
              fill="var(--text-muted)"
              fontSize={11}
              fontFamily="var(--font-mono)"
            >
              y(0) = 2.0, y&apos;(0) = 0
            </text>

            <text
              x={RIGHT_X}
              y={44}
              fill="var(--text-primary)"
              fontSize={14}
              fontWeight={700}
              fontFamily="var(--font-sans)"
            >
              Characteristic Root Plane
            </text>
            <text
              x={RIGHT_X}
              y={60}
              fill="var(--text-muted)"
              fontSize={11}
              fontFamily="var(--font-mono)"
            >
              Drag roots to adjust (b, c)
            </text>

            {/* Left Pane: Time Solution */}
            <svg
              x={LEFT_X}
              y={LEFT_Y}
              width={LEFT_W}
              height={LEFT_H}
              viewBox={`0 0 ${LEFT_W} ${LEFT_H}`}
            >
              <rect
                x={0}
                y={0}
                width={LEFT_W}
                height={LEFT_H}
                rx={6}
                fill="var(--math-canvas-bg)"
                stroke="var(--math-grid-major)"
                strokeWidth={1}
              />
              <PlotGrid transform={timeTransform} xLabel="t" yLabel="y(t)" />

              {envelopePaths && (
                <>
                  <path
                    d={envelopePaths.upper}
                    fill="none"
                    stroke="var(--math-secant)"
                    strokeWidth={1.7}
                    strokeDasharray="6 4"
                    strokeOpacity={0.85}
                  />
                  <path
                    d={envelopePaths.lower}
                    fill="none"
                    stroke="var(--math-secant)"
                    strokeWidth={1.7}
                    strokeDasharray="6 4"
                    strokeOpacity={0.85}
                  />
                </>
              )}

              <path
                d={solutionPath}
                fill="none"
                stroke="var(--math-curve)"
                strokeWidth="var(--math-curve-width)"
                strokeLinecap="round"
                style={{ filter: 'var(--math-glow)' }}
              />

              {/* Initial Condition Pin */}
              <circle
                cx={timeTransform.toScreenX(0)}
                cy={timeTransform.toScreenY(INITIAL_Y0)}
                r={5}
                fill="var(--math-handle-p)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2}
              />
            </svg>

            {/* Right Pane: Complex Root Plane */}
            <svg
              ref={rightPaneRef}
              x={RIGHT_X}
              y={RIGHT_Y}
              width={RIGHT_W}
              height={RIGHT_H}
              viewBox={`0 0 ${RIGHT_W} ${RIGHT_H}`}
              style={{ cursor: draggingRoot ? 'grabbing' : 'grab' }}
              onPointerDown={handleRootPanePointerDown}
              onPointerMove={handleRootPanePointerMove}
              onPointerUp={handleRootPanePointerUp}
              onPointerCancel={handleRootPanePointerUp}
            >
              <rect
                x={0}
                y={0}
                width={RIGHT_W}
                height={RIGHT_H}
                rx={6}
                fill="var(--math-canvas-bg)"
                stroke="var(--math-grid-major)"
                strokeWidth={1.2}
              />

              {/* Stability shading (left half-plane Re(r) <= 0) */}
              <rect
                x={0}
                y={0}
                width={rootTransform.toScreenX(0)}
                height={RIGHT_H}
                fill="var(--math-area)"
                fillOpacity={0.05}
              />

              {/* Minimal gridlines & ticks */}
              {realTicks.map((rx) => {
                const sx = rootTransform.toScreenX(rx);
                const yAxis0 = rootTransform.toScreenY(0);
                return (
                  <g key={`re-${rx}`}>
                    <line
                      x1={sx}
                      y1={0}
                      x2={sx}
                      y2={RIGHT_H}
                      stroke="var(--math-grid-minor)"
                      strokeWidth={1}
                    />
                    {rx !== 0 && (
                      <text
                        x={sx}
                        y={yAxis0 + 14}
                        textAnchor="middle"
                        fill="var(--math-axis-label)"
                        fontSize={10}
                        fontFamily="var(--font-mono)"
                      >
                        {rx}
                      </text>
                    )}
                  </g>
                );
              })}

              {imagTicks.map((ry) => {
                const sy = rootTransform.toScreenY(ry);
                const xAxis0 = rootTransform.toScreenX(0);
                return (
                  <g key={`im-${ry}`}>
                    <line
                      x1={0}
                      y1={sy}
                      x2={RIGHT_W}
                      y2={sy}
                      stroke="var(--math-grid-minor)"
                      strokeWidth={1}
                    />
                    <text
                      x={xAxis0 + 6}
                      y={sy + 3}
                      fill="var(--math-axis-label)"
                      fontSize={10}
                      fontFamily="var(--font-mono)"
                    >
                      {ry > 0 ? `+${ry}i` : `${ry}i`}
                    </text>
                  </g>
                );
              })}

              {/* Real axis */}
              <line
                x1={0}
                y1={rootTransform.toScreenY(0)}
                x2={RIGHT_W}
                y2={rootTransform.toScreenY(0)}
                stroke="var(--math-axis)"
                strokeWidth={1.5}
              />

              {/* Imaginary axis (stability boundary) */}
              <line
                x1={rootTransform.toScreenX(0)}
                y1={0}
                x2={rootTransform.toScreenX(0)}
                y2={RIGHT_H}
                stroke="var(--math-axis)"
                strokeWidth={1.8}
              />

              <text
                x={10}
                y={rootTransform.toScreenY(0) - 6}
                fill="var(--math-axis-label)"
                fontSize={11}
                fontWeight={600}
                fontFamily="var(--font-mono)"
              >
                Re(r)
              </text>
              <text
                x={rootTransform.toScreenX(0) - 8}
                y={16}
                textAnchor="end"
                fill="var(--math-axis-label)"
                fontSize={11}
                fontWeight={600}
                fontFamily="var(--font-mono)"
              >
                Im(r)
              </text>

              {/* Constant-c root locus semicircle |r| = sqrt(c) */}
              <path
                d={locusArcPath}
                fill="none"
                stroke="var(--math-area)"
                strokeWidth={1.5}
                strokeDasharray="4 4"
                strokeOpacity={0.65}
              />

              {/* Critical collision marker at (-sqrt(c), 0) */}
              <circle
                cx={rootTransform.toScreenX(-Math.sqrt(c))}
                cy={rootTransform.toScreenY(0)}
                r={3.5}
                fill="none"
                stroke="var(--math-area)"
                strokeWidth={1.4}
                strokeOpacity={0.7}
              />

              {/* Connector segment between r1 and r2 */}
              <line
                x1={r1Screen.x}
                y1={r1Screen.y}
                x2={r2Screen.x}
                y2={r2Screen.y}
                stroke="var(--math-tangent)"
                strokeWidth={1.4}
                strokeDasharray="3 3"
                strokeOpacity={0.55}
              />

              {/* Critical damping double-root halo */}
              {charInfo.regime === 'critical' && (
                <circle
                  cx={r1Screen.x}
                  cy={r1Screen.y}
                  r={14}
                  fill="var(--math-area)"
                  fillOpacity={0.18}
                  stroke="var(--math-area)"
                  strokeWidth={2}
                />
              )}

              {/* Root markers r1 and r2 */}
              <g style={{ filter: 'var(--math-glow)' }}>
                <circle
                  cx={r1Screen.x}
                  cy={r1Screen.y}
                  r={11}
                  fill="var(--math-tangent)"
                  fillOpacity={0.22}
                />
                <circle
                  cx={r1Screen.x}
                  cy={r1Screen.y}
                  r={6.5}
                  fill="var(--math-tangent)"
                  stroke="var(--math-handle-ring)"
                  strokeWidth={2}
                />
              </g>

              {charInfo.regime !== 'critical' && (
                <g style={{ filter: 'var(--math-glow)' }}>
                  <circle
                    cx={r2Screen.x}
                    cy={r2Screen.y}
                    r={11}
                    fill="var(--math-tangent)"
                    fillOpacity={0.22}
                  />
                  <circle
                    cx={r2Screen.x}
                    cy={r2Screen.y}
                    r={6.5}
                    fill="var(--math-tangent)"
                    stroke="var(--math-handle-ring)"
                    strokeWidth={2}
                  />
                </g>
              )}

              {/* Root labels positioned cleanly away from markers */}
              <text
                x={clamp(r1Screen.x - 10, 26, RIGHT_W - 22)}
                y={clamp(r1Screen.y - 12, 18, RIGHT_H - 12)}
                textAnchor="end"
                fill="var(--text-primary)"
                fontSize={11}
                fontWeight={700}
                fontFamily="var(--font-mono)"
              >
                {charInfo.regime === 'critical' ? 'r1=r2' : 'r1'}
              </text>
              {charInfo.regime !== 'critical' && (
                <text
                  x={clamp(r2Screen.x - 10, 26, RIGHT_W - 22)}
                  y={clamp(r2Screen.y + 18, 22, RIGHT_H - 8)}
                  textAnchor="end"
                  fill="var(--text-primary)"
                  fontSize={11}
                  fontWeight={700}
                  fontFamily="var(--font-mono)"
                >
                  r2
                </text>
              )}
            </svg>

            {/* Regime Badge & Root Coordinates Card (Bottom Right) */}
            <g transform={`translate(${RIGHT_X}, 376)`}>
              <rect
                x={0}
                y={0}
                width={RIGHT_W}
                height={32}
                rx={16}
                fill="var(--math-callout-bg)"
                stroke={regimeColorVar}
                strokeWidth={1.6}
              />
              <circle cx={16} cy={16} r={5} fill={regimeColorVar} />
              <text
                x={28}
                y={20}
                fill="var(--text-primary)"
                fontSize={12}
                fontWeight={700}
                fontFamily="var(--font-sans)"
              >
                {regimeLabel}
              </text>

              <rect
                x={0}
                y={42}
                width={RIGHT_W}
                height={62}
                rx={8}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={12}
                y={62}
                fill="var(--text-secondary)"
                fontSize={11}
                fontFamily="var(--font-mono)"
              >
                r1 = {formatComplexRoot(charInfo.r1)}
              </text>
              <text
                x={12}
                y={80}
                fill="var(--text-secondary)"
                fontSize={11}
                fontFamily="var(--font-mono)"
              >
                r2 = {formatComplexRoot(charInfo.r2)}
              </text>
              <text
                x={12}
                y={97}
                fill="var(--text-muted)"
                fontSize={10.5}
                fontFamily="var(--font-mono)"
              >
                b² - 4c = {formatNum(charInfo.discriminant, 2)} | 2√c = {formatNum(charInfo.criticalB, 2)}
              </text>
            </g>

            {/* Footer interaction hint */}
            <text
              x={LEFT_X}
              y={516}
              fill="var(--text-muted)"
              fontSize={11.5}
              fontFamily="var(--font-sans)"
            >
              Watch the dashed semicircle |r| = √c: damping b slides conjugate roots into collision at b² = 4c before splitting on Re(r).
            </text>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            Solution <MathTex tex="y(t)" />
          </span>
          <span className="legend-item">
            <span
              className="legend-swatch"
              style={{
                background: 'transparent',
                borderTop: '2px dashed var(--math-secant)',
                height: 0,
              }}
            />
            Envelope <MathTex tex="\pm A e^{\operatorname{Re}(r)t}" />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-tangent)' }} />
            Roots <MathTex tex="r_1, r_2" />
          </span>
          <span className="legend-item">
            <span
              className="legend-swatch"
              style={{
                background: 'transparent',
                borderTop: '2px dashed var(--math-area)',
                height: 0,
              }}
            />
            Root locus <MathTex tex="|r| = \sqrt{c}" />
          </span>
        </div>

        <div className="viz-controls-row" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
          <div className="control-field">
            <div className="control-label-row">
              <span>
                Damping <MathTex tex="b" />
              </span>
              <span className="mono-val">{formatNum(b, 2)}</span>
            </div>
            <input
              type="range"
              className="range-slider"
              aria-label="Damping coefficient b"
              min={B_MIN}
              max={B_MAX}
              step={0.02}
              value={b}
              onChange={(e) => {
                setB(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </div>

          <div className="control-field">
            <div className="control-label-row">
              <span>
                Stiffness <MathTex tex="c" />
              </span>
              <span className="mono-val">{formatNum(c, 2)}</span>
            </div>
            <input
              type="range"
              className="range-slider"
              aria-label="Stiffness coefficient c"
              min={C_MIN}
              max={C_MAX}
              step={0.05}
              value={c}
              onChange={(e) => {
                setC(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </div>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore -&gt; Notice -&gt; Connect</span>
          <h2 className="panel-heading">Characteristic Roots &amp; Damping</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Characteristic</span>
            <MathTex tex={rootEqTex} />
          </div>
          <div className="readout-row">
            <span>Discriminant</span>
            <MathTex tex={String.raw`b^2 - 4c = ${formatNum(charInfo.discriminant, 2)}`} />
          </div>
          <div className="readout-row">
            <span>Roots</span>
            <MathTex tex={rootsTex} />
          </div>
          <div className="readout-row">
            <span>2% Settling Time</span>
            <span className="mono-val">
              {settlingTime === null ? '∞ (undamped)' : `${formatNum(settlingTime, 2)} s`}
            </span>
          </div>
        </div>

        <div className="insight-callout">{insightCopy}</div>

        <div className="prompt-list">
          {DISCOVERY_PROMPTS.map((prompt) => {
            const active = activePromptId === prompt.id;
            return (
              <button
                key={prompt.id}
                type="button"
                className={`prompt-card ${active ? 'is-active' : ''}`}
                onClick={() => applyPrompt(prompt)}
              >
                <span className="prompt-title">{prompt.title}</span>
                <span className="prompt-desc">{prompt.description}</span>
              </button>
            );
          })}
        </div>
      </aside>
    </div>
  );
}

export default SecondOrderHomogeneousViz;
