import { useId, useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { SeriesChoice } from './SeriesChoice';
import { PlotGrid } from '../shared/PlotGrid';
import { buildPolylinePath, clamp, createPlotTransform, formatNum } from '../shared/plot';
import {
  INTEGRAL_TEST_PRESETS,
  INTEGRAL_TEST_VIEWPORT,
  computeIntegralTestSummary,
  evaluateCurve,
  getIntegralTestPreset,
  sampleIntegralCurve,
  type IntegralTestPresetId,
  type StaircaseShiftMode,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  preset: IntegralTestPresetId;
  p: number;
  n: number;
  shiftMode: StaircaseShiftMode;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'p2-upper',
    title: '1. Right rectangles tuck under ∫₁ᴺ x⁻² dx < 1',
    description:
      'At p = 2, right-shifted bars a₂ + … + aₙ sit strictly beneath f(x) = x⁻², trapping S_N ≤ 1 + (1 − 1/N) < 2 forever.',
    preset: 'p-series',
    p: 2,
    n: 8,
    shiftMode: 'right',
  },
  {
    id: 'p1-lower',
    title: '2. Left rectangles exceed ln(N+1) at p = 1',
    description:
      'Snap p = 1 and switch to Left-Shift: every bar overhangs 1/x, forcing S_N ≥ ln(N+1) → ∞. The harmonic series diverges!',
    preset: 'p-series',
    p: 1,
    n: 8,
    shiftMode: 'left',
  },
  {
    id: 'div-nonzero',
    title: '3. Non-zero tail n/(2n+1) → 0.5 diverges',
    description:
      'Bars approach height 0.50 instead of 0. By the Divergence Test, lim aₙ ≠ 0 immediately guarantees ∑ aₙ diverges.',
    preset: 'div-test',
    p: 1.5,
    n: 8,
    shiftMode: 'right',
  },
];

function StaircaseExplorer() {
  const [preset, setPreset] = useState<IntegralTestPresetId>('p-series');
  const [p, setP] = useState<number>(1.5);
  const [n, setN] = useState<number>(8);
  const [shiftMode, setShiftMode] = useState<StaircaseShiftMode>('right');
  const [dragging, setDragging] = useState<'n' | 'p' | null>(null);
  const [activePromptId, setActivePromptId] = useState<string>('');

  const uid = useId().replace(/:/g, '');
  const clipId = `int-test-clip-${uid}`;
  const svgRef = useRef<SVGSVGElement | null>(null);
  const presetMeta = getIntegralTestPreset(preset);

  const transform = useMemo(
    () => createPlotTransform(INTEGRAL_TEST_VIEWPORT, SVG_WIDTH, SVG_HEIGHT),
    [],
  );

  const summary = useMemo(
    () => computeIntegralTestSummary(preset, n, p, shiftMode),
    [preset, n, p, shiftMode],
  );

  const curvePoints = useMemo(
    () => sampleIntegralCurve(preset, summary.p, preset === 'p-series' ? 0.65 : 0.0, 11.2, 220),
    [preset, summary.p],
  );
  const curvePath = useMemo(
    () => buildPolylinePath(curvePoints, transform),
    [curvePoints, transform],
  );

  const integralPolygon = useMemo(() => {
    const startX = 1;
    const endX = summary.integralEnd;
    const steps = 120;
    const yZero = transform.toScreenY(0);
    const pts: string[] = [`${transform.toScreenX(startX).toFixed(2)},${yZero.toFixed(2)}`];

    for (let i = 0; i <= steps; i += 1) {
      const x = startX + (i / steps) * (endX - startX);
      const y = evaluateCurve(preset, x, summary.p);
      pts.push(`${transform.toScreenX(x).toFixed(2)},${transform.toScreenY(y).toFixed(2)}`);
    }

    pts.push(`${transform.toScreenX(endX).toFixed(2)},${yZero.toFixed(2)}`);
    return pts.join(' ');
  }, [preset, summary.integralEnd, summary.p, transform]);

  const toWorld = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { wx: 5, wy: 0.5 };
    const rect = svg.getBoundingClientRect();
    const sx = clamp(((clientX - rect.left) / rect.width) * SVG_WIDTH, 0, SVG_WIDTH);
    const sy = clamp(((clientY - rect.top) / rect.height) * SVG_HEIGHT, 0, SVG_HEIGHT);
    return {
      wx: transform.toWorldX(sx),
      wy: transform.toWorldY(sy),
    };
  };

  const handlePointerDown =
    (which: 'n' | 'p') => (event: React.PointerEvent<SVGGElement>) => {
      event.stopPropagation();
      event.currentTarget.setPointerCapture(event.pointerId);
      setDragging(which);
    };

  const handleSvgPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging) return;
    const { wx, wy } = toWorld(event.clientX, event.clientY);
    setActivePromptId('');
    if (dragging === 'n') {
      setN(clamp(Math.round(wx), 3, 10));
    } else if (dragging === 'p' && preset === 'p-series') {
      const safeY = clamp(wy, Math.pow(2, -2.5), Math.pow(2, -0.5));
      const nextP = clamp(-Math.log2(safeY), 0.5, 2.5);
      setP(Math.round(nextP * 20) / 20);
    }
  };

  const handleSvgPointerUp = () => {
    setDragging(null);
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setPreset(prompt.preset);
    setP(prompt.p);
    setN(prompt.n);
    setShiftMode(prompt.shiftMode);
    setActivePromptId(prompt.id);
  };

  const yZero = transform.toScreenY(0);
  const nHandleX = transform.toScreenX(summary.n);
  const pHandleX = transform.toScreenX(2);
  const pHandleY = transform.toScreenY(Math.pow(2, -summary.p));
  const limitLineY = transform.toScreenY(0.5);

  const intuitionMessage = useMemo(() => {
    if (preset === 'div-test') {
      return `Notice the bars level off at height 0.50 instead of dropping to 0. Since lim aₙ = 0.5 ≠ 0, the Divergence Test proves the series diverges (and f is increasing, so the Integral Test does not apply).`;
    }
    if (summary.shiftMode === 'right') {
      if (summary.p > 1) {
        return `Right-shifted bars a₂…a_${summary.n} sit under x⁻ᵖ, so S_${summary.n} ≤ a₁ + ∫₁^∞ x⁻ᵖ dx = 1 + ${formatNum(summary.improperIntegralBound ?? 0, 3)} = ${formatNum(summary.upperBoundS_N ?? 0, 3)}. Bounded + increasing ⇒ Converges!`;
      }
      return `With p = ${formatNum(summary.p, 2)} ≤ 1, right-shift shows an upper bound of ∫₁^∞ x⁻ᵖ dx = ∞—which proves nothing yet. Switch to Left-Shift to trap the sum from BELOW!`;
    }
    if (summary.p <= 1) {
      return `Left-shifted bars overhang f(x), forcing S_${summary.n} ≥ ∫₁^${summary.n + 1} x⁻ᵖ dx = ${formatNum(summary.integralValue, 3)} → ∞. Therefore the series diverges!`;
    }
    return `In Left-Shift mode at p = ${formatNum(summary.p, 2)}, bars sit above x⁻ᵖ, giving a lower bound. Switch to Right-Shift to cap S_N from above and prove convergence!`;
  }, [preset, summary]);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Choose a test preset">
            {INTEGRAL_TEST_PRESETS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`btn btn-sm ${preset === item.id ? 'is-selected' : ''}`}
                onClick={() => {
                  setPreset(item.id);
                  setActivePromptId('');
                }}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="preset-pills" role="group" aria-label="Choose staircase shift direction">
            <button
              type="button"
              className={`btn btn-sm ${shiftMode === 'right' ? 'is-selected' : ''}`}
              aria-label="Right-Shift Upper Bound: a_2 + ... <= integral from 1 to N"
              onClick={() => {
                setShiftMode('right');
                setActivePromptId('');
              }}
            >
              Right-Shift (<MathTex tex={String.raw`a_2+\dots \le \int_1^N`} />)
            </button>
            <button
              type="button"
              className={`btn btn-sm ${shiftMode === 'left' ? 'is-selected' : ''}`}
              aria-label="Left-Shift Lower Bound: a_1 + ... >= integral from 1 to N+1"
              onClick={() => {
                setShiftMode('left');
                setActivePromptId('');
              }}
            >
              Left-Shift (<MathTex tex={String.raw`a_1+\dots \ge \int_1^{N+1}`} />)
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
            aria-label="Interactive staircase sandwich comparing series rectangles with an improper integral"
          >
            <defs>
              <clipPath id={clipId}>
                <rect x={0} y={0} width={SVG_WIDTH} height={SVG_HEIGHT} />
              </clipPath>
            </defs>

            <PlotGrid transform={transform} xLabel="x" yLabel="y" />

            <g clipPath={`url(#${clipId})`}>
              {/* Shaded integral over [1, integralEnd] */}
              <polygon
                points={integralPolygon}
                fill="var(--math-area)"
                fillOpacity={0.22}
                stroke="var(--math-area)"
                strokeOpacity={0.55}
                strokeWidth={1.2}
              />

              {/* In right-shift mode, show a_1 on [0, 1] as separate first term */}
              {shiftMode === 'right' && (
                <g>
                  <rect
                    x={transform.toScreenX(0)}
                    y={transform.toScreenY(summary.a1)}
                    width={transform.toScreenX(1) - transform.toScreenX(0)}
                    height={Math.abs(yZero - transform.toScreenY(summary.a1))}
                    fill="var(--math-secant)"
                    fillOpacity={0.14}
                    stroke="var(--math-secant)"
                    strokeWidth={1.5}
                    strokeDasharray="5 3"
                  />
                  <text
                    x={(transform.toScreenX(0) + transform.toScreenX(1)) / 2}
                    y={transform.toScreenY(summary.a1) + 18}
                    textAnchor="middle"
                    fontSize="11"
                    fontWeight="700"
                    fill="var(--math-secant)"
                    fontFamily="var(--font-mono)"
                  >
                    a₁={formatNum(summary.a1, 2)}
                  </text>
                </g>
              )}

              {/* Staircase rectangles */}
              {summary.bars.map((bar) => {
                const sx0 = transform.toScreenX(bar.x0);
                const sx1 = transform.toScreenX(bar.x1);
                const syTop = transform.toScreenY(bar.height);
                const barH = Math.max(0.5, yZero - syTop);
                const isDiv = preset === 'div-test';

                return (
                  <g key={`bar-${bar.index}`}>
                    <rect
                      x={sx0}
                      y={syTop}
                      width={Math.max(1, sx1 - sx0)}
                      height={barH}
                      fill={isDiv ? 'var(--math-tangent)' : 'var(--math-delta-fill)'}
                      fillOpacity={isDiv ? 0.16 : 1}
                      stroke={isDiv ? 'var(--math-tangent)' : 'var(--math-delta-stroke)'}
                      strokeOpacity={isDiv ? 0.72 : 1}
                      strokeWidth={1.4}
                    />
                    <text
                      x={(sx0 + sx1) / 2}
                      y={syTop - 6}
                      textAnchor="middle"
                      fontSize="10"
                      fontWeight="600"
                      fill={isDiv ? 'var(--math-tangent)' : 'var(--math-secant)'}
                      fontFamily="var(--font-mono)"
                    >
                      a{bar.index}
                    </text>
                  </g>
                );
              })}

              {/* Non-zero limit line for div-test */}
              {preset === 'div-test' && (
                <g>
                  <line
                    x1={transform.toScreenX(0)}
                    y1={limitLineY}
                    x2={SVG_WIDTH}
                    y2={limitLineY}
                    stroke="var(--math-tangent)"
                    strokeWidth={2}
                    strokeDasharray="7 5"
                  />
                  <rect
                    x={SVG_WIDTH - 196}
                    y={limitLineY - 30}
                    width={182}
                    height={23}
                    rx={5}
                    fill="var(--math-callout-bg)"
                    stroke="var(--math-callout-border)"
                    strokeWidth={1}
                  />
                  <text
                    x={SVG_WIDTH - 105}
                    y={limitLineY - 14}
                    textAnchor="middle"
                    fontSize="11.5"
                    fontWeight="700"
                    fill="var(--math-tangent)"
                    fontFamily="var(--font-mono)"
                  >
                    lim aₙ = 0.50 ≠ 0
                  </text>
                </g>
              )}

              {/* Smooth continuous curve f(x) */}
              <path
                d={curvePath}
                fill="none"
                stroke="var(--math-curve)"
                strokeWidth="var(--math-curve-width)"
                strokeLinecap="round"
                strokeLinejoin="round"
                style={{ filter: 'var(--math-glow)' }}
              />

              {/* Integral boundary vertical guides at x = 1 and x = integralEnd */}
              <line
                x1={transform.toScreenX(1)}
                y1={yZero}
                x2={transform.toScreenX(1)}
                y2={transform.toScreenY(evaluateCurve(preset, 1, summary.p))}
                stroke="var(--math-area)"
                strokeWidth={2}
                strokeDasharray="4 3"
              />
              <line
                x1={transform.toScreenX(summary.integralEnd)}
                y1={yZero}
                x2={transform.toScreenX(summary.integralEnd)}
                y2={transform.toScreenY(evaluateCurve(preset, summary.integralEnd, summary.p))}
                stroke="var(--math-area)"
                strokeWidth={2}
                strokeDasharray="4 3"
              />

              {/* Draggable p handle on f(2) = 2^-p */}
              {preset === 'p-series' && (
                <g
                  onPointerDown={handlePointerDown('p')}
                  style={{ cursor: dragging === 'p' ? 'grabbing' : 'ns-resize' }}
                  role="slider"
                  aria-label="Drag vertically to adjust exponent p"
                  aria-valuenow={Number(summary.p.toFixed(2))}
                >
                  <circle cx={pHandleX} cy={pHandleY} r={20} fill="transparent" />
                  <circle
                    cx={pHandleX}
                    cy={pHandleY}
                    r={8}
                    fill="var(--math-handle-p)"
                    stroke="var(--math-handle-ring)"
                    strokeWidth={2.5}
                  />
                  <rect
                    x={pHandleX + 12}
                    y={pHandleY - 12}
                    width={78}
                    height={22}
                    rx={5}
                    fill="var(--math-callout-bg)"
                    stroke="var(--math-callout-border)"
                    strokeWidth={1}
                  />
                  <text
                    x={pHandleX + 51}
                    y={pHandleY + 3}
                    textAnchor="middle"
                    fontSize="11"
                    fontWeight="700"
                    fill="var(--math-curve)"
                    fontFamily="var(--font-mono)"
                  >
                    p = {formatNum(summary.p, 2)}
                  </text>
                </g>
              )}

              {/* Draggable N handle on x-axis */}
              <g
                onPointerDown={handlePointerDown('n')}
                style={{ cursor: dragging === 'n' ? 'grabbing' : 'ew-resize' }}
                role="slider"
                aria-label="Drag horizontally to set upper term index N"
                aria-valuenow={summary.n}
              >
                <circle cx={nHandleX} cy={yZero} r={20} fill="transparent" />
                <circle
                  cx={nHandleX}
                  cy={yZero}
                  r={8.5}
                  fill="var(--math-handle-q)"
                  stroke="var(--math-handle-ring)"
                  strokeWidth={2.5}
                />
                <rect
                  x={clamp(nHandleX - 34, 8, SVG_WIDTH - 76)}
                  y={yZero + 12}
                  width={68}
                  height={20}
                  rx={5}
                  fill="var(--math-callout-bg)"
                  stroke="var(--math-callout-border)"
                  strokeWidth={1}
                />
                <text
                  x={clamp(nHandleX, 42, SVG_WIDTH - 42)}
                  y={yZero + 26}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="700"
                  fill="var(--math-secant)"
                  fontFamily="var(--font-mono)"
                >
                  N = {summary.n}
                </text>
              </g>
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            <MathTex tex={presetMeta.functionTex} />
          </span>
          <span className="legend-item">
            <span
              className="legend-swatch"
              style={{
                height: 10,
                background: 'var(--math-area)',
                opacity: 0.35,
              }}
            />
            Integral <MathTex tex={String.raw`\int_1^{${summary.integralEnd}} f(x)\,dx`} />
          </span>
          <span className="legend-item">
            <span
              className="legend-swatch"
              style={{
                height: 10,
                background:
                  preset === 'div-test' ? 'var(--math-tangent)' : 'var(--math-delta-fill)',
                border:
                  preset === 'div-test'
                    ? '1px solid var(--math-tangent)'
                    : '1px solid var(--math-delta-stroke)',
              }}
            />
            {shiftMode === 'right' ? 'Right-shift bars (a₂…a_N)' : 'Left-shift bars (a₁…a_N)'}
          </span>
        </div>

        <div className="viz-controls-row">
          <label className="control-field">
            <div className="control-label-row">
              <span>Upper term N</span>
              <span className="mono-val">N = {summary.n}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={3}
              max={10}
              step={1}
              value={summary.n}
              onChange={(e) => {
                setN(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </label>

          {preset === 'p-series' ? (
            <label className="control-field">
              <div className="control-label-row">
                <span>Exponent p</span>
                <span className="mono-val">p = {formatNum(summary.p, 2)}</span>
              </div>
              <input
                className="range-slider"
                type="range"
                min={0.5}
                max={2.5}
                step={0.05}
                value={summary.p}
                onChange={(e) => {
                  setP(Number(e.target.value));
                  setActivePromptId('');
                }}
              />
            </label>
          ) : (
            <div className="control-field">
              <div className="control-label-row">
                <span>Tail limit</span>
                <span className="mono-val">lim aₙ = 0.50</span>
              </div>
              <div className="zoom-presets">
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    setPreset('p-series');
                    setActivePromptId('');
                  }}
                >
                  Back to p-Series
                </button>
              </div>
            </div>
          )}

          <div className="control-field">
            <div className="control-label-row">
              <span>Critical p-boundary</span>
              <span className="mono-val">p = 1</span>
            </div>
            <div className="zoom-presets">
              <button
                type="button"
                className={`btn btn-sm ${preset === 'p-series' && Math.abs(summary.p - 1) < 0.01 ? 'is-selected' : ''}`}
                onClick={() => {
                  setPreset('p-series');
                  setP(1);
                  setActivePromptId('');
                }}
              >
                Snap p = 1
              </button>
              <button
                type="button"
                className={`btn btn-sm ${preset === 'p-series' && Math.abs(summary.p - 2) < 0.01 ? 'is-selected' : ''}`}
                onClick={() => {
                  setPreset('p-series');
                  setP(2);
                  setActivePromptId('');
                }}
              >
                p = 2
              </button>
            </div>
          </div>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Divergence &amp; Integral Tests</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Series</span>
            <MathTex tex={presetMeta.seriesTex} />
          </div>
          <div className="readout-row">
            <span>Partial sum</span>
            <MathTex tex={String.raw`S_{${summary.n}} = ${formatNum(summary.partialSum, 4)}`} />
          </div>
          <div className="readout-row">
            <span>{shiftMode === 'right' ? 'Tail sum (a₂…)' : 'Integral bound'}</span>
            {shiftMode === 'right' ? (
              <MathTex
                tex={String.raw`\sum_{k=2}^{${summary.n}} a_k = ${formatNum(summary.tailSumFrom2, 4)}`}
              />
            ) : (
              <MathTex
                tex={String.raw`\int_1^{${summary.integralEnd}} f(x)\,dx = ${formatNum(summary.integralValue, 4)}`}
              />
            )}
          </div>
          <div className="readout-row">
            <span>Comparison</span>
            {preset === 'div-test' ? (
              <MathTex tex={String.raw`\lim_{n\to\infty} a_n = 0.5 \neq 0\;\text{(Diverges)}`} />
            ) : shiftMode === 'right' ? (
              <MathTex
                tex={String.raw`${formatNum(summary.tailSumFrom2, 3)} < \int_1^{${summary.n}} f = ${formatNum(summary.integralValue, 3)}`}
              />
            ) : (
              <MathTex
                tex={String.raw`S_{${summary.n}} = ${formatNum(summary.partialSum, 3)} > ${formatNum(summary.integralValue, 3)}`}
              />
            )}
          </div>
          <div className="readout-row">
            <span>Improper integral</span>
            {preset === 'div-test' ? (
              <MathTex tex={String.raw`\text{N/A (fails Div. Test)}`} />
            ) : summary.improperIntegralBound !== null ? (
              <MathTex
                tex={String.raw`\int_1^\infty x^{-${formatNum(summary.p, 2)}}\,dx = ${formatNum(summary.improperIntegralBound, 3)}`}
              />
            ) : (
              <MathTex tex={String.raw`\int_1^\infty x^{-${formatNum(summary.p, 2)}}\,dx = \infty`} />
            )}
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

export function DivergenceIntegralTestsViz() {
  return (
    <>
      <SeriesChoice />
      <StaircaseExplorer />
    </>
  );
}

export default DivergenceIntegralTestsViz;
