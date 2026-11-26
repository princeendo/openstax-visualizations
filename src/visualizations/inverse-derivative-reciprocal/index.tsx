import { useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import {
  buildPolylinePath,
  clamp,
  createPlotTransform,
  formatNum,
} from '../shared/plot';
import {
  INVERSE_PRESETS,
  INVERSE_VIEWPORT,
  evaluateInversePair,
  getInversePreset,
  sampleInversePairCurves,
  type InversePresetId,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  preset: InversePresetId;
  a: number;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'steep-to-gentle',
    title: '1. Steep slope on f becomes gentle on f⁻¹',
    description:
      'At a = 1.45 on the cubic, f is steep (slope ≈ 2.71) so the tall rise/run triangle at P flips into a wide, shallow triangle at Q with slope 1/2.71 ≈ 0.37.',
    preset: 'cubic',
    a: 1.45,
  },
  {
    id: 'cross-mirror',
    title: '2. Cross y = x where slopes are reciprocals',
    description:
      'At a = 0 on 0.35x³ + 0.5x, P and Q meet right on y = x at (0, 0), yet f\'(0) = 0.5 and (f⁻¹)\'(0) = 2 are still exact mirror-image reciprocals.',
    preset: 'cubic',
    a: 0,
  },
  {
    id: 'vertical-tangent',
    title: '3. Flat tangent at x = 0 on x² turns vertical on √x',
    description:
      'Drag P to a = 0 on f(x) = x². The horizontal tangent (slope 0) reflects across y = x into a vertical tangent at (0, 0) on √x (slope ∞).',
    preset: 'sqrt',
    a: 0,
  },
];

export function InverseDerivativeReciprocalViz() {
  const [presetId, setPresetId] = useState<InversePresetId>('cubic');
  const [a, setA] = useState<number>(1.35);
  const [dragging, setDragging] = useState<'p' | 'q' | null>(null);
  const [activePromptId, setActivePromptId] = useState<string>('');

  const svgRef = useRef<SVGSVGElement | null>(null);
  const preset = getInversePreset(presetId);
  const evalData = useMemo(
    () => evaluateInversePair(presetId, a, 0.9),
    [presetId, a],
  );

  const transform = useMemo(
    () => createPlotTransform(INVERSE_VIEWPORT, SVG_WIDTH, SVG_HEIGHT),
    [],
  );

  const { fPath, invPath } = useMemo(() => {
    const { fPoints, invPoints } = sampleInversePairCurves(presetId, 200);
    return {
      fPath: buildPolylinePath(fPoints, transform),
      invPath: buildPolylinePath(invPoints, transform),
    };
  }, [presetId, transform]);

  const clientToWorld = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { wx: evalData.a, wy: evalData.b };
    const rect = svg.getBoundingClientRect();
    const sx = ((clientX - rect.left) / rect.width) * SVG_WIDTH;
    const sy = ((clientY - rect.top) / rect.height) * SVG_HEIGHT;
    return {
      wx: transform.toWorldX(sx),
      wy: transform.toWorldY(sy),
    };
  };

  const handlePointerDown =
    (which: 'p' | 'q') => (event: React.PointerEvent<SVGGElement>) => {
      event.stopPropagation();
      event.currentTarget.setPointerCapture(event.pointerId);
      setDragging(which);
      setActivePromptId('');
    };

  const handleSvgPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging) return;
    const { wx } = clientToWorld(event.clientX, event.clientY);
    if (dragging === 'p') {
      const nextA = clamp(wx, preset.aMin, preset.aMax);
      setA(Math.abs(nextA) < 0.04 ? 0 : nextA);
    } else {
      const bMin = preset.f(preset.aMin);
      const bMax = preset.f(preset.aMax);
      const targetB = clamp(wx, Math.min(bMin, bMax), Math.max(bMin, bMax));
      const nextA = clamp(preset.fInv(targetB), preset.aMin, preset.aMax);
      setA(Math.abs(nextA) < 0.04 ? 0 : nextA);
    }
  };

  const handleSvgPointerUp = (event: React.PointerEvent<SVGSVGElement>) => {
    if (dragging && event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    setDragging(null);
  };

  const selectPreset = (nextId: InversePresetId) => {
    const nextPreset = getInversePreset(nextId);
    setPresetId(nextId);
    setA(clamp(a, nextPreset.aMin, nextPreset.aMax));
    setActivePromptId('');
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setPresetId(prompt.preset);
    setA(prompt.a);
    setActivePromptId(prompt.id);
  };

  // Screen coordinates for P, Q, and both reflected triangles
  const pSx = transform.toScreenX(evalData.a);
  const pSy = transform.toScreenY(evalData.b);
  const qSx = transform.toScreenX(evalData.b);
  const qSy = transform.toScreenY(evalData.a);

  const cornerPSx = transform.toScreenX(evalData.a + evalData.dxF);
  const cornerPSy = transform.toScreenY(evalData.b);
  const tipPSx = transform.toScreenX(evalData.a + evalData.dxF);
  const tipPSy = transform.toScreenY(evalData.b + evalData.dyF);

  const cornerQSx = transform.toScreenX(evalData.b);
  const cornerQSy = transform.toScreenY(evalData.a + evalData.dyInv);
  const tipQSx = transform.toScreenX(evalData.b + evalData.dxInv);
  const tipQSy = transform.toScreenY(evalData.a + evalData.dyInv);

  // Extended tangent line segments using normalized direction vectors
  // For f: (1, slopeF); for f^-1: (slopeF, 1) — handles vertical tangent cleanly when slopeF = 0!
  const tanLen = 2.6;
  const tanNorm = Math.hypot(1, evalData.slopeF);
  const uxF = 1 / tanNorm;
  const uyF = evalData.slopeF / tanNorm;
  const uxInv = evalData.slopeF / tanNorm;
  const uyInv = 1 / tanNorm;

  const slopeInv = evalData.slopeInv;
  const intuitionNote =
    slopeInv === null
      ? `At P = (0, 0), f'(0) = 0 gives a flat horizontal tangent. Reflecting across y = x turns "rise = 0" into "run = 0", producing a vertical tangent on f⁻¹!`
      : `At P = (${formatNum(evalData.a, 2)}, ${formatNum(evalData.b, 2)}), the tangent climbs ${formatNum(
          evalData.dyF,
          2,
        )} for a run of ${formatNum(evalData.dxF, 2)}. Mirroring across y = x swaps those exact legs at Q, turning rise/run into run/rise = ${formatNum(
          slopeInv,
          3,
        )}.`;

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Invertible function presets">
            {INVERSE_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                className={`btn btn-sm ${presetId === p.id ? 'is-selected' : ''}`}
                onClick={() => selectPreset(p.id)}
              >
                {p.label}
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
            role="img"
            aria-label="Reflection of function f and its inverse across y = x showing reciprocal tangent triangles"
          >
            <PlotGrid transform={transform} xLabel="x" yLabel="y" />

            {/* Mirror line y = x */}
            <line
              x1={transform.toScreenX(-3.0)}
              y1={transform.toScreenY(-3.0)}
              x2={transform.toScreenX(4.0)}
              y2={transform.toScreenY(4.0)}
              stroke="var(--math-axis)"
              strokeWidth={1.6}
              strokeDasharray="6 5"
              opacity={0.75}
            />
            <text
              x={transform.toScreenX(3.55)}
              y={transform.toScreenY(3.7)}
              fill="var(--math-axis-label)"
              fontSize="12"
              fontWeight="700"
              fontFamily="var(--font-mono)"
            >
              y = x
            </text>

            {/* Reflection connector between P and Q */}
            {Math.hypot(pSx - qSx, pSy - qSy) > 4 && (
              <line
                x1={pSx}
                y1={pSy}
                x2={qSx}
                y2={qSy}
                stroke="var(--text-muted)"
                strokeWidth={1.3}
                strokeDasharray="3 4"
              />
            )}

            {/* Curves f and f^-1 */}
            <path
              d={fPath}
              fill="none"
              stroke="var(--math-curve)"
              strokeWidth="var(--math-curve-width)"
              strokeLinecap="round"
            />
            <path
              d={invPath}
              fill="none"
              stroke="var(--math-area)"
              strokeWidth="var(--math-curve-width)"
              strokeLinecap="round"
            />

            {/* Tangent line at P on f */}
            <line
              x1={transform.toScreenX(evalData.a - tanLen * uxF)}
              y1={transform.toScreenY(evalData.b - tanLen * uyF)}
              x2={transform.toScreenX(evalData.a + tanLen * uxF)}
              y2={transform.toScreenY(evalData.b + tanLen * uyF)}
              stroke="var(--math-tangent)"
              strokeWidth={2}
              opacity={0.85}
            />

            {/* Tangent line at Q on f^-1 */}
            <line
              x1={transform.toScreenX(evalData.b - tanLen * uxInv)}
              y1={transform.toScreenY(evalData.a - tanLen * uyInv)}
              x2={transform.toScreenX(evalData.b + tanLen * uxInv)}
              y2={transform.toScreenY(evalData.a + tanLen * uyInv)}
              stroke="var(--math-secant)"
              strokeWidth={2}
              opacity={0.85}
            />

            {/* Rise/run triangle at P = (a, b) */}
            <g>
              {Math.abs(evalData.dyF) > 0.02 && (
                <polygon
                  points={`${pSx.toFixed(2)},${pSy.toFixed(2)} ${cornerPSx.toFixed(
                    2,
                  )},${cornerPSy.toFixed(2)} ${tipPSx.toFixed(2)},${tipPSy.toFixed(2)}`}
                  fill="var(--math-delta-fill)"
                />
              )}
              {/* Horizontal run Δx at P */}
              <line
                x1={pSx}
                y1={pSy}
                x2={cornerPSx}
                y2={cornerPSy}
                stroke="var(--math-curve)"
                strokeWidth={3}
                strokeLinecap="round"
              />
              {/* Vertical rise Δy at P */}
              {Math.abs(evalData.dyF) > 0.01 && (
                <line
                  x1={cornerPSx}
                  y1={cornerPSy}
                  x2={tipPSx}
                  y2={tipPSy}
                  stroke="var(--math-tangent)"
                  strokeWidth={3}
                  strokeLinecap="round"
                />
              )}
              <text
                x={(pSx + cornerPSx) / 2}
                y={pSy + 16}
                textAnchor="middle"
                fill="var(--math-curve)"
                fontSize="11"
                fontWeight="700"
                fontFamily="var(--font-mono)"
              >
                run={formatNum(evalData.dxF, 2)}
              </text>
              {Math.abs(evalData.dyF) > 0.08 && (
                <text
                  x={cornerPSx + 8}
                  y={(cornerPSy + tipPSy) / 2 + 4}
                  fill="var(--math-tangent)"
                  fontSize="11"
                  fontWeight="700"
                  fontFamily="var(--font-mono)"
                >
                  rise={formatNum(evalData.dyF, 2)}
                </text>
              )}
            </g>

            {/* Mirrored triangle at Q = (b, a) — rise and run swap roles! */}
            <g>
              {Math.abs(evalData.dxInv) > 0.02 && (
                <polygon
                  points={`${qSx.toFixed(2)},${qSy.toFixed(2)} ${cornerQSx.toFixed(
                    2,
                  )},${cornerQSy.toFixed(2)} ${tipQSx.toFixed(2)},${tipQSy.toFixed(2)}`}
                  fill="var(--math-delta-fill)"
                />
              )}
              {/* Vertical rise' = Δx at Q (mirror twin of P's horizontal run) */}
              <line
                x1={qSx}
                y1={qSy}
                x2={cornerQSx}
                y2={cornerQSy}
                stroke="var(--math-curve)"
                strokeWidth={3}
                strokeLinecap="round"
              />
              {/* Horizontal run' = Δy at Q (mirror twin of P's vertical rise) */}
              {Math.abs(evalData.dxInv) > 0.01 && (
                <line
                  x1={cornerQSx}
                  y1={cornerQSy}
                  x2={tipQSx}
                  y2={tipQSy}
                  stroke="var(--math-tangent)"
                  strokeWidth={3}
                  strokeLinecap="round"
                />
              )}
              <text
                x={qSx - 8}
                y={(qSy + cornerQSy) / 2 + 4}
                textAnchor="end"
                fill="var(--math-curve)"
                fontSize="11"
                fontWeight="700"
                fontFamily="var(--font-mono)"
              >
                rise&apos;={formatNum(evalData.dyInv, 2)}
              </text>
              {Math.abs(evalData.dxInv) > 0.08 && (
                <text
                  x={(cornerQSx + tipQSx) / 2}
                  y={cornerQSy - 8}
                  textAnchor="middle"
                  fill="var(--math-tangent)"
                  fontSize="11"
                  fontWeight="700"
                  fontFamily="var(--font-mono)"
                >
                  run&apos;={formatNum(evalData.dxInv, 2)}
                </text>
              )}
            </g>

            {/* Draggable Q = (b, a) handle on f^-1 */}
            <g
              onPointerDown={handlePointerDown('q')}
              style={{ cursor: dragging === 'q' ? 'grabbing' : 'grab' }}
              role="slider"
              aria-label="Drag mirrored point Q along f inverse"
              aria-valuenow={Number(evalData.b.toFixed(2))}
            >
              <circle cx={qSx} cy={qSy} r={20} fill="transparent" />
              <circle
                cx={qSx}
                cy={qSy}
                r={8.5}
                fill="var(--math-handle-q)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2.5}
              />
              {(() => {
                const nearMirror = Math.abs(evalData.a - evalData.b) < 0.25;
                const qPillX = nearMirror ? qSx - 37 : qSx + 11;
                return (
                  <>
                    <rect
                      x={qPillX}
                      y={qSy + 6}
                      width={26}
                      height={20}
                      rx={5}
                      fill="var(--math-callout-bg)"
                      stroke="var(--math-callout-border)"
                      strokeWidth={1}
                    />
                    <text
                      x={qPillX + 13}
                      y={qSy + 20}
                      textAnchor="middle"
                      fill="var(--math-secant)"
                      fontSize="12"
                      fontWeight="700"
                      fontFamily="var(--font-mono)"
                    >
                      Q
                    </text>
                  </>
                );
              })()}
            </g>

            {/* Draggable P = (a, b) handle on f */}
            <g
              onPointerDown={handlePointerDown('p')}
              style={{ cursor: dragging === 'p' ? 'grabbing' : 'grab' }}
              role="slider"
              aria-label="Drag point P along f"
              aria-valuenow={Number(evalData.a.toFixed(2))}
            >
              <circle cx={pSx} cy={pSy} r={22} fill="transparent" />
              <circle
                cx={pSx}
                cy={pSy}
                r={9.5}
                fill="var(--math-handle-p)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2.6}
              />
              <rect
                x={pSx - 36}
                y={pSy - 28}
                width={26}
                height={20}
                rx={5}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={pSx - 23}
                y={pSy - 14}
                textAnchor="middle"
                fill="var(--math-curve)"
                fontSize="12"
                fontWeight="700"
                fontFamily="var(--font-mono)"
              >
                P
              </text>
            </g>

            {/* Vertical tangent badge at (0, 0) on x^2 */}
            {slopeInv === null && (
              <g transform={`translate(${SVG_WIDTH - 255}, 18)`}>
                <rect
                  width={237}
                  height={48}
                  rx={8}
                  fill="var(--math-callout-bg)"
                  stroke="var(--math-secant)"
                  strokeWidth={1.5}
                />
                <text
                  x={12}
                  y={20}
                  fill="var(--math-secant)"
                  fontSize="12"
                  fontWeight="700"
                >
                  Vertical tangent on f⁻¹ at (0, 0)!
                </text>
                <text
                  x={12}
                  y={37}
                  fill="var(--text-secondary)"
                  fontSize="11"
                  fontFamily="var(--font-mono)"
                >
                  f&apos;(0) = 0  →  (f⁻¹)&apos;(0) = ∞
                </text>
              </g>
            )}
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            <MathTex tex={preset.fTex} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-area)' }} />
            <MathTex tex={preset.invTex} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-tangent)' }} />
            <span>Tangent at P</span>
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-secant)' }} />
            <span>Tangent at Q</span>
          </span>
        </div>

        <div className="viz-controls-row">
          <label className="control-field" style={{ gridColumn: 'span 2' }}>
            <div className="control-label-row">
              <span>Input a for P = (a, f(a))</span>
              <span className="mono-val">a = {formatNum(evalData.a, 2)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={preset.aMin}
              max={preset.aMax}
              step={0.02}
              value={evalData.a}
              onChange={(e) => {
                setA(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </label>

          <div className="control-field">
            <div className="control-label-row">
              <span>Mirror Twin</span>
              <span className="mono-val">
                Q = ({formatNum(evalData.b, 2)}, {formatNum(evalData.a, 2)})
              </span>
            </div>
            <div className="zoom-presets">
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  setA(clamp(0, preset.aMin, preset.aMax));
                  setActivePromptId('');
                }}
              >
                a = 0
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  setA(clamp(1.2, preset.aMin, preset.aMax));
                  setActivePromptId('');
                }}
              >
                a = 1.2
              </button>
            </div>
          </div>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Why Inverse Slopes Are Reciprocals</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Point on f</span>
            <MathTex
              tex={String.raw`P = (${formatNum(evalData.a, 2)},\; ${formatNum(evalData.b, 2)})`}
            />
          </div>
          <div className="readout-row">
            <span>Slope at P</span>
            <MathTex
              tex={String.raw`f'(${formatNum(evalData.a, 2)}) = ${formatNum(evalData.slopeF, 3)}`}
            />
          </div>
          <div className="readout-row">
            <span>Mirrored slope at Q</span>
            <MathTex
              tex={
                evalData.slopeInv !== null
                  ? String.raw`(f^{-1})'(${formatNum(evalData.b, 2)}) = \frac{1}{${formatNum(
                      evalData.slopeF,
                      3,
                    )}} = ${formatNum(evalData.slopeInv, 3)}`
                  : String.raw`(f^{-1})'(0) = \infty\text{ (vertical)}`
              }
            />
          </div>
          <div className="readout-row">
            <span>Reciprocal check</span>
            <MathTex
              tex={
                evalData.slopeInv !== null
                  ? String.raw`f'(a)\cdot (f^{-1})'(b) = ${formatNum(
                      evalData.slopeF * evalData.slopeInv,
                      3,
                    )}`
                  : String.raw`0 \leftrightarrow \text{undefined}`
              }
            />
          </div>
        </div>

        <div className="insight-callout">{intuitionNote}</div>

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

export default InverseDerivativeReciprocalViz;
