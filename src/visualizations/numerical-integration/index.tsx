import { useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import { buildPolylinePath, clamp, createPlotTransform, formatNum } from '../shared/plot';
import {
  NI_PRESETS,
  NI_RULE_MODES,
  NI_VIEWPORT,
  computeNumericalSummary,
  getNumericalPreset,
  normalizeEvenN,
  sampleNumericalCurve,
  type NumericalPresetId,
  type NumericalRuleMode,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  preset: NumericalPresetId;
  a: number;
  b: number;
  n: number;
  ruleMode: NumericalRuleMode;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'cubic-exact-n2',
    title: '1. Exact zero error on a cubic at n = 2!',
    description:
      'Simpson’s Rule fits a single quadratic arch across [−1.5, 2.5] (n = 2). Even though f(x) is degree 3, symmetric cubic errors cancel—making |E_S| = 0.0000!',
    preset: 'cubic',
    a: -1.5,
    b: 2.5,
    n: 2,
    ruleMode: 'simpson',
  },
  {
    id: 'opposite-error-cancel',
    title: '2. Opposite errors: |E_M| ≈ ½|E_T| canceled by (2M + T)/3',
    description:
      'On concave-down 1.6sin(x) + 1.8 over [0, 3.2], Midpoint overshoots while Trapezoid undershoots by roughly twice as much—weighted averaging cancels the leading error!',
    preset: 'sine',
    a: 0,
    b: 3.2,
    n: 4,
    ruleMode: 'all',
  },
  {
    id: 'quartic-16x-drop',
    title: '3. Watch S_n crush error as n doubles (16× drop)',
    description:
      'Start at n = 4 on the quartic 0.2x⁴ − 0.8x² + 2.2, then slide n from 4 to 8: Midpoint/Trapezoid errors drop ~4× (O(n⁻²)), while Simpson drops ~16× (O(n⁻⁴))!',
    preset: 'quartic',
    a: -2.0,
    b: 2.0,
    n: 4,
    ruleMode: 'all',
  },
];

export function NumericalIntegrationViz() {
  const [preset, setPreset] = useState<NumericalPresetId>('sine');
  const [a, setA] = useState<number>(0);
  const [b, setB] = useState<number>(3.2);
  const [n, setN] = useState<number>(4);
  const [ruleMode, setRuleMode] = useState<NumericalRuleMode>('simpson');
  const [dragging, setDragging] = useState<'a' | 'b' | null>(null);
  const [activePromptId, setActivePromptId] = useState<string>('');

  const svgRef = useRef<SVGSVGElement | null>(null);
  const meta = getNumericalPreset(preset);

  const transform = useMemo(
    () => createPlotTransform(NI_VIEWPORT, SVG_WIDTH, SVG_HEIGHT),
    [],
  );

  const curvePath = useMemo(() => {
    const pts = sampleNumericalCurve(preset);
    return buildPolylinePath(pts, transform);
  }, [preset, transform]);

  const summary = useMemo(
    () => computeNumericalSummary(preset, a, b, n),
    [preset, a, b, n],
  );

  const toWorldX = (clientX: number): number => {
    const svg = svgRef.current;
    if (!svg) return 0;
    const rect = svg.getBoundingClientRect();
    const sx = clamp(((clientX - rect.left) / rect.width) * SVG_WIDTH, 0, SVG_WIDTH);
    return transform.toWorldX(sx);
  };

  const handlePointerDown = (which: 'a' | 'b') => (event: React.PointerEvent<SVGGElement>) => {
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(which);
  };

  const handleSvgPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging) return;
    const wx = toWorldX(event.clientX);
    setActivePromptId('');
    if (dragging === 'a') {
      setA(clamp(wx, -2.5, b - 0.4));
    } else {
      setB(clamp(wx, a + 0.4, 3.3));
    }
  };

  const handleSvgPointerUp = () => {
    setDragging(null);
  };

  const selectPreset = (nextId: NumericalPresetId) => {
    const nextMeta = getNumericalPreset(nextId);
    setPreset(nextId);
    setA(nextMeta.defaultA);
    setB(nextMeta.defaultB);
    setActivePromptId('');
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setPreset(prompt.preset);
    setA(prompt.a);
    setB(prompt.b);
    setN(prompt.n);
    setRuleMode(prompt.ruleMode);
    setActivePromptId(prompt.id);
  };

  const yZeroScreen = transform.toScreenY(0);
  const aSx = transform.toScreenX(a);
  const bSx = transform.toScreenX(b);

  const intuitionText = useMemo(() => {
    if (preset === 'cubic' && summary.simpsonAbsErr < 1e-9) {
      return `Magic of Simpson’s Rule: even with n = ${summary.n}, parabolic arches match the cubic’s integral to machine zero (${formatNum(summary.simpsonAbsErr, 6)})!`;
    }
    if (ruleMode === 'all') {
      return `Compare all three geometries at n = ${summary.n}: flat Midpoint bars (|E_M| = ${formatNum(summary.midpointAbsErr, 4)}), straight Trapezoid chords (|E_T| = ${formatNum(summary.trapezoidAbsErr, 4)}), and curved Simpson arches (|E_S| = ${formatNum(summary.simpsonAbsErr, 5)}).`;
    }
    if (ruleMode === 'simpson') {
      return `Each Simpson panel draws a quadratic parabola through 3 curve points—capturing curvature so error falls as O(n⁻⁴), currently ${formatNum(summary.simpsonAbsErr, 5)}.`;
    }
    return `Midpoint and Trapezoid both converge at O(n⁻²), typically with opposite error signs (E_M = ${summary.midpointSignedErr >= 0 ? '+' : ''}${formatNum(summary.midpointSignedErr, 4)} vs E_T = ${summary.trapezoidSignedErr >= 0 ? '+' : ''}${formatNum(summary.trapezoidSignedErr, 4)}).`;
  }, [preset, ruleMode, summary]);

  const showMid = ruleMode === 'midpoint' || ruleMode === 'all';
  const showTrap = ruleMode === 'trapezoid' || ruleMode === 'all';
  const showSimp = ruleMode === 'simpson' || ruleMode === 'all';

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Choose test function">
            {NI_PRESETS.map((item) => (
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

          <div className="preset-pills" role="group" aria-label="Choose numerical rule overlay">
            {NI_RULE_MODES.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`btn btn-sm ${ruleMode === item.id ? 'is-selected' : ''}`}
                onClick={() => {
                  setRuleMode(item.id);
                  setActivePromptId('');
                }}
              >
                {item.label}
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
            aria-label="Interactive numerical integration rule comparison canvas"
          >
            <defs>
              <clipPath id="ni-plot-clip">
                <rect x={0} y={0} width={SVG_WIDTH} height={SVG_HEIGHT} />
              </clipPath>
            </defs>

            <PlotGrid transform={transform} xLabel="x" yLabel="y" />

            <g clipPath="url(#ni-plot-clip)">
              {/* Simpson parabolic panels */}
              {showSimp &&
                summary.simpsonPanels.map((panel, idx) => {
                  const sx0 = transform.toScreenX(panel.x0);
                  const sx1 = transform.toScreenX(panel.x1);
                  const sx2 = transform.toScreenX(panel.x2);
                  const sy0 = transform.toScreenY(panel.y0);
                  const sy1 = transform.toScreenY(panel.y1);
                  const sy2 = transform.toScreenY(panel.y2);
                  const syCtrl = transform.toScreenY(panel.controlY);

                  const fillPath = `M ${sx0.toFixed(2)} ${yZeroScreen.toFixed(2)} L ${sx0.toFixed(2)} ${sy0.toFixed(2)} Q ${sx1.toFixed(2)} ${syCtrl.toFixed(2)} ${sx2.toFixed(2)} ${sy2.toFixed(2)} L ${sx2.toFixed(2)} ${yZeroScreen.toFixed(2)} Z`;
                  const topArcPath = `M ${sx0.toFixed(2)} ${sy0.toFixed(2)} Q ${sx1.toFixed(2)} ${syCtrl.toFixed(2)} ${sx2.toFixed(2)} ${sy2.toFixed(2)}`;

                  return (
                    <g key={`simp-${idx}`}>
                      <path
                        d={fillPath}
                        fill="var(--math-area)"
                        fillOpacity={ruleMode === 'all' ? 0.14 : 0.22}
                        stroke="var(--math-area)"
                        strokeOpacity={0.45}
                        strokeWidth={1}
                      />
                      <path
                        d={topArcPath}
                        fill="none"
                        stroke="var(--math-area)"
                        strokeWidth={2.5}
                      />
                      {summary.n <= 12 && (
                        <>
                          <circle cx={sx0} cy={sy0} r={3.3} fill="var(--math-area)" />
                          <circle cx={sx1} cy={sy1} r={3.3} fill="var(--math-area)" />
                          <circle cx={sx2} cy={sy2} r={3.3} fill="var(--math-area)" />
                        </>
                      )}
                    </g>
                  );
                })}

              {/* Trapezoid slices */}
              {showTrap &&
                summary.trapezoidSlices.map((slice, idx) => {
                  const sx0 = transform.toScreenX(slice.x0);
                  const sx1 = transform.toScreenX(slice.x1);
                  const sy0 = transform.toScreenY(slice.y0);
                  const sy1 = transform.toScreenY(slice.y1);

                  return (
                    <g key={`trap-${idx}`}>
                      {ruleMode === 'trapezoid' && (
                        <polygon
                          points={`${sx0},${yZeroScreen} ${sx0},${sy0} ${sx1},${sy1} ${sx1},${yZeroScreen}`}
                          fill="var(--math-tangent)"
                          fillOpacity={0.16}
                          stroke="var(--math-tangent)"
                          strokeOpacity={0.55}
                          strokeWidth={1.2}
                        />
                      )}
                      <line
                        x1={sx0}
                        y1={sy0}
                        x2={sx1}
                        y2={sy1}
                        stroke="var(--math-tangent)"
                        strokeWidth={ruleMode === 'all' ? 2.0 : 2.3}
                        strokeDasharray={ruleMode === 'all' ? '6 4' : undefined}
                      />
                    </g>
                  );
                })}

              {/* Midpoint slices */}
              {showMid &&
                summary.midpointSlices.map((slice, idx) => {
                  const sx0 = transform.toScreenX(slice.x0);
                  const sx1 = transform.toScreenX(slice.x1);
                  const sxMid = transform.toScreenX(slice.midX);
                  const syMid = transform.toScreenY(slice.midY);
                  const rectTop = Math.min(yZeroScreen, syMid);
                  const rectHeight = Math.abs(syMid - yZeroScreen);

                  return (
                    <g key={`mid-${idx}`}>
                      {ruleMode === 'midpoint' && (
                        <rect
                          x={sx0}
                          y={rectTop}
                          width={Math.max(0.5, sx1 - sx0)}
                          height={rectHeight}
                          fill="var(--math-delta-fill)"
                          stroke="var(--math-delta-stroke)"
                          strokeWidth={1.2}
                        />
                      )}
                      <line
                        x1={sx0}
                        y1={syMid}
                        x2={sx1}
                        y2={syMid}
                        stroke="var(--math-secant)"
                        strokeWidth={ruleMode === 'all' ? 2.0 : 2.3}
                        strokeDasharray={ruleMode === 'all' ? '3 3' : undefined}
                      />
                      {summary.n <= 16 && (
                        <circle
                          cx={sxMid}
                          cy={syMid}
                          r={3.2}
                          fill="var(--math-secant)"
                        />
                      )}
                    </g>
                  );
                })}

              {/* True function curve */}
              <path
                d={curvePath}
                fill="none"
                stroke="var(--math-curve)"
                strokeWidth="var(--math-curve-width)"
                strokeLinecap="round"
                strokeLinejoin="round"
                style={{ filter: 'var(--math-glow)' }}
              />

              {/* Bound vertical guides */}
              <line
                x1={aSx}
                y1={yZeroScreen}
                x2={aSx}
                y2={transform.toScreenY(meta.evaluate(a))}
                stroke="var(--math-handle-p)"
                strokeWidth={1.7}
                strokeDasharray="4 3"
              />
              <line
                x1={bSx}
                y1={yZeroScreen}
                x2={bSx}
                y2={transform.toScreenY(meta.evaluate(b))}
                stroke="var(--math-handle-q)"
                strokeWidth={1.7}
                strokeDasharray="4 3"
              />
            </g>

            {/* Draggable bound handle a */}
            <g
              onPointerDown={handlePointerDown('a')}
              style={{ cursor: dragging === 'a' ? 'grabbing' : 'ew-resize' }}
              role="slider"
              aria-label="Drag lower integration bound a"
              aria-valuenow={Number(a.toFixed(2))}
            >
              <circle cx={aSx} cy={yZeroScreen} r={20} fill="transparent" />
              <circle
                cx={aSx}
                cy={yZeroScreen}
                r={8.5}
                fill="var(--math-handle-p)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2.5}
              />
              <rect
                x={clamp(aSx - 38, 8, SVG_WIDTH - 84)}
                y={yZeroScreen + 12}
                width={76}
                height={21}
                rx={6}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={clamp(aSx, 46, SVG_WIDTH - 46)}
                y={yZeroScreen + 26}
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
              <circle cx={bSx} cy={yZeroScreen} r={20} fill="transparent" />
              <circle
                cx={bSx}
                cy={yZeroScreen}
                r={8.5}
                fill="var(--math-handle-q)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2.5}
              />
              <rect
                x={clamp(bSx - 38, 8, SVG_WIDTH - 84)}
                y={yZeroScreen + 12}
                width={76}
                height={21}
                rx={6}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={clamp(bSx, 46, SVG_WIDTH - 46)}
                y={yZeroScreen + 26}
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
            <MathTex tex={meta.formulaTex} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-secant)' }} />
            Midpoint <MathTex tex={String.raw`M_{${summary.n}}`} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-tangent)' }} />
            Trapezoid <MathTex tex={String.raw`T_{${summary.n}}`} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-area)' }} />
            Simpson <MathTex tex={String.raw`S_{${summary.n}}`} /> (parabolas)
          </span>
        </div>

        <div className="viz-controls-row">
          <label className="control-field">
            <div className="control-label-row">
              <span>Subintervals n (even)</span>
              <span className="mono-val">n = {summary.n}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={2}
              max={24}
              step={2}
              value={summary.n}
              onChange={(e) => {
                setN(normalizeEvenN(Number(e.target.value), 2, 24));
                setActivePromptId('');
              }}
            />
          </label>

          <label className="control-field">
            <div className="control-label-row">
              <span>Lower bound a</span>
              <span className="mono-val">{formatNum(a, 2)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={-2.5}
              max={Number((b - 0.4).toFixed(2))}
              step={0.05}
              value={a}
              onChange={(e) => {
                setA(clamp(Number(e.target.value), -2.5, b - 0.4));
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
              min={Number((a + 0.4).toFixed(2))}
              max={3.3}
              step={0.05}
              value={b}
              onChange={(e) => {
                setB(clamp(Number(e.target.value), a + 0.4, 3.3));
                setActivePromptId('');
              }}
            />
          </label>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Midpoint, Trapezoid &amp; Simpson’s Rule</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Exact integral</span>
            <MathTex
              tex={String.raw`\int_{${formatNum(a, 2)}}^{${formatNum(b, 2)}} f(x)\,dx = ${formatNum(summary.exact, 5)}`}
            />
          </div>
          <div className="readout-row">
            <span style={{ color: 'var(--math-secant)', fontWeight: 600 }}>Midpoint</span>
            <MathTex
              tex={String.raw`M_{${summary.n}} = ${formatNum(summary.midpoint, 5)} \quad (|E|=${formatNum(summary.midpointAbsErr, 5)})`}
            />
          </div>
          <div className="readout-row">
            <span style={{ color: 'var(--math-tangent)', fontWeight: 600 }}>Trapezoid</span>
            <MathTex
              tex={String.raw`T_{${summary.n}} = ${formatNum(summary.trapezoid, 5)} \quad (|E|=${formatNum(summary.trapezoidAbsErr, 5)})`}
            />
          </div>
          <div className="readout-row">
            <span style={{ color: 'var(--math-area)', fontWeight: 600 }}>Simpson</span>
            <MathTex
              tex={String.raw`S_{${summary.n}} = ${formatNum(summary.simpson, 5)} \quad (|E|=${formatNum(summary.simpsonAbsErr, 6)})`}
            />
          </div>
          <div className="readout-row">
            <span>Weighted blend</span>
            <MathTex
              tex={String.raw`S_{2n} = \frac{2M_n + T_n}{3},\; \Delta x = ${formatNum(summary.dx, 3)}`}
            />
          </div>
        </div>

        <div className="insight-callout">{intuitionText}</div>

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

export default NumericalIntegrationViz;
