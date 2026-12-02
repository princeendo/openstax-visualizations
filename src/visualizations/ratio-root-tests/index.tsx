import { useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import { buildPolylinePath, clamp, createPlotTransform, formatNum } from '../shared/plot';
import {
  MAX_RATIO_N,
  RATIO_ROOT_PRESETS,
  RATIO_ROOT_VIEWPORT,
  computeRatioRootSequence,
  getRatioRootPreset,
  type RatioRootPresetId,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;

type CurveFilter = 'both' | 'ratio' | 'root';

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  preset: RatioRootPresetId;
  n: number;
  filter: CurveFilter;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'factorial-plunge',
    title: '1. 3ⁿ / n! plunges below L = 1',
    description:
      'At n = 1, the ratio is 1.5 > 1 as 3ⁿ grows faster at first. By n = 3, the ratio drops below L = 1 and plunges straight toward 0!',
    preset: 'factorial-win',
    n: 5,
    filter: 'both',
  },
  {
    id: 'root-collapse',
    title: '2. n-th Root collapses ((2n+1)/(3n+1))ⁿ to 2/3',
    description:
      'Taking the n-th root strips away the outer exponent n immediately, exposing (2n+1)/(3n+1) gliding smoothly down to 2/3 < 1.',
    preset: 'root-power',
    n: 9,
    filter: 'root',
  },
  {
    id: 'inconclusive-trap',
    title: '3. Why L = 1 cannot tell 1/n from 1/n²',
    description:
      'Convergent ∑ 1/n² and divergent ∑ 1/n (dashed) both send their Ratio and Root sequences straight to L = 1—the tests give zero information at the boundary.',
    preset: 'inconclusive-p',
    n: 12,
    filter: 'both',
  },
];

export function RatioRootTestsViz() {
  const [preset, setPreset] = useState<RatioRootPresetId>('factorial-win');
  const [cursorN, setCursorN] = useState<number>(5);
  const [curveFilter, setCurveFilter] = useState<CurveFilter>('both');
  const [dragging, setDragging] = useState<boolean>(false);
  const [activePromptId, setActivePromptId] = useState<string>('factorial-plunge');

  const svgRef = useRef<SVGSVGElement | null>(null);
  const meta = getRatioRootPreset(preset);

  const transform = useMemo(
    () => createPlotTransform(RATIO_ROOT_VIEWPORT, SVG_WIDTH, SVG_HEIGHT),
    [],
  );

  const sequence = useMemo(() => computeRatioRootSequence(preset, 18), [preset]);
  const current = sequence[cursorN - 1];

  const ratioPath = useMemo(
    () =>
      buildPolylinePath(
        sequence.map((p) => ({ x: p.n, y: p.ratio })),
        transform,
      ),
    [sequence, transform],
  );

  const rootPath = useMemo(
    () =>
      buildPolylinePath(
        sequence.map((p) => ({ x: p.n, y: p.root })),
        transform,
      ),
    [sequence, transform],
  );

  const compRatioPath = useMemo(() => {
    if (preset !== 'inconclusive-p') return '';
    return buildPolylinePath(
      sequence.map((p) => ({ x: p.n, y: p.compRatio ?? Number.NaN })),
      transform,
    );
  }, [preset, sequence, transform]);

  const compRootPath = useMemo(() => {
    if (preset !== 'inconclusive-p') return '';
    return buildPolylinePath(
      sequence.map((p) => ({ x: p.n, y: p.compRoot ?? Number.NaN })),
      transform,
    );
  }, [preset, sequence, transform]);

  const clientXToN = (clientX: number): number => {
    const svg = svgRef.current;
    if (!svg) return cursorN;
    const rect = svg.getBoundingClientRect();
    const sx = clamp(((clientX - rect.left) / rect.width) * SVG_WIDTH, 0, SVG_WIDTH);
    const wx = transform.toWorldX(sx);
    return clamp(Math.round(wx), 1, MAX_RATIO_N);
  };

  const handlePointerDown = (event: React.PointerEvent<SVGGElement>) => {
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(true);
    setCursorN(clientXToN(event.clientX));
    setActivePromptId('');
  };

  const handleSvgPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging) return;
    setCursorN(clientXToN(event.clientX));
    setActivePromptId('');
  };

  const handleSvgPointerUp = () => {
    setDragging(false);
  };

  const selectPreset = (nextId: RatioRootPresetId) => {
    setPreset(nextId);
    setActivePromptId('');
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setPreset(prompt.preset);
    setCursorN(prompt.n);
    setCurveFilter(prompt.filter);
    setActivePromptId(prompt.id);
  };

  const yZeroScreen = transform.toScreenY(0);
  const yOneScreen = transform.toScreenY(1);
  const yTopScreen = transform.toScreenY(RATIO_ROOT_VIEWPORT.yMax);
  const xZeroScreen = transform.toScreenX(0);
  const cursorSx = transform.toScreenX(cursorN);
  const ratioSy = transform.toScreenY(current.ratio);
  const rootSy = transform.toScreenY(current.root);

  const showRatio = curveFilter === 'both' || curveFilter === 'ratio';
  const showRoot = curveFilter === 'both' || curveFilter === 'root';

  const intuitionMessage = useMemo(() => {
    if (meta.verdict === 'converges') {
      return `At n = ${cursorN}, r_${cursorN} = ${formatNum(current.ratio, 3)} and ρ_${cursorN} = ${formatNum(current.root, 3)}. Because the tail approaches L = ${formatNum(meta.limitL, 3)} < 1, terms shrink geometrically—series converges!`;
    }
    if (meta.verdict === 'diverges') {
      return `At n = ${cursorN}, r_${cursorN} = ${formatNum(current.ratio, 3)}. Beyond the early dip, terms grow faster than 1.35ⁿ eventually requires (L = 1.35 > 1)—series diverges!`;
    }
    return `At n = ${cursorN}, both convergent 1/n² (r_${cursorN} = ${formatNum(current.ratio, 3)}) and divergent 1/n (r_${cursorN} = ${formatNum(current.compRatio ?? 0, 3)}) climb toward L = 1. Use p-series or Integral Test instead!`;
  }, [meta, cursorN, current]);

  const verdictLabel =
    meta.verdict === 'converges'
      ? 'Converges (L < 1)'
      : meta.verdict === 'diverges'
        ? 'Diverges (L > 1)'
        : 'Inconclusive (L = 1)';

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Choose a test series">
            {RATIO_ROOT_PRESETS.map((item) => (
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

          <div className="preset-pills" role="group" aria-label="Choose sequence display">
            {(
              [
                { id: 'both', label: 'Ratio & Root' },
                { id: 'ratio', label: 'Ratio only' },
                { id: 'root', label: 'Root only' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`btn btn-sm ${curveFilter === opt.id ? 'is-selected' : ''}`}
                onClick={() => {
                  setCurveFilter(opt.id);
                  setActivePromptId('');
                }}
              >
                {opt.label}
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
            aria-label="Ratio and Root test sequences plotted against L = 1"
          >
            <defs>
              <clipPath id="ratio-root-clip">
                <rect x={xZeroScreen} y={0} width={SVG_WIDTH - xZeroScreen} height={yZeroScreen + 6} />
              </clipPath>
            </defs>

            {/* Convergent zone (0 <= L < 1) & Divergent zone (L > 1) */}
            <rect
              x={xZeroScreen}
              y={yOneScreen}
              width={SVG_WIDTH - xZeroScreen}
              height={yZeroScreen - yOneScreen}
              fill="var(--math-area)"
              fillOpacity={0.09}
            />
            <rect
              x={xZeroScreen}
              y={yTopScreen}
              width={SVG_WIDTH - xZeroScreen}
              height={yOneScreen - yTopScreen}
              fill="var(--math-tangent)"
              fillOpacity={0.06}
            />

            <PlotGrid transform={transform} xLabel="n" yLabel="L" />

            {/* Threshold line L = 1 */}
            <line
              x1={xZeroScreen}
              y1={yOneScreen}
              x2={SVG_WIDTH}
              y2={yOneScreen}
              stroke="var(--math-tangent)"
              strokeWidth={2.2}
              strokeDasharray="7 5"
            />

            {/* Asymptotic limit guide when L != 1 */}
            {meta.limitL !== 1 && (
              <line
                x1={xZeroScreen}
                y1={transform.toScreenY(meta.limitL)}
                x2={SVG_WIDTH}
                y2={transform.toScreenY(meta.limitL)}
                stroke="var(--math-area)"
                strokeWidth={1.6}
                strokeDasharray="4 4"
              />
            )}

            {/* Zone badges clear of y-axis */}
            <g>
              <rect
                x={SVG_WIDTH - 190}
                y={yOneScreen - 34}
                width={176}
                height={24}
                rx={6}
                fill="var(--math-callout-bg)"
                stroke="var(--math-tangent)"
                strokeWidth={1}
              />
              <text
                x={SVG_WIDTH - 102}
                y={yOneScreen - 18}
                textAnchor="middle"
                fill="var(--math-tangent)"
                fontSize="11"
                fontWeight="700"
                fontFamily="var(--font-mono)"
              >
                L &gt; 1: Diverges
              </text>

              <rect
                x={SVG_WIDTH - 190}
                y={yOneScreen + 10}
                width={176}
                height={24}
                rx={6}
                fill="var(--math-callout-bg)"
                stroke="var(--math-area)"
                strokeWidth={1}
              />
              <text
                x={SVG_WIDTH - 102}
                y={yOneScreen + 26}
                textAnchor="middle"
                fill="var(--math-area)"
                fontSize="11"
                fontWeight="700"
                fontFamily="var(--font-mono)"
              >
                L &lt; 1: Converges
              </text>
            </g>

            {/* Clipped Ratio & Root sequences */}
            <g clipPath="url(#ratio-root-clip)">
              {preset === 'inconclusive-p' && showRatio && (
                <path
                  d={compRatioPath}
                  fill="none"
                  stroke="var(--math-curve)"
                  strokeWidth={2}
                  strokeDasharray="5 4"
                  strokeOpacity={0.6}
                />
              )}
              {preset === 'inconclusive-p' && showRoot && (
                <path
                  d={compRootPath}
                  fill="none"
                  stroke="var(--math-secant)"
                  strokeWidth={2}
                  strokeDasharray="5 4"
                  strokeOpacity={0.6}
                />
              )}

              {showRatio && (
                <path
                  d={ratioPath}
                  fill="none"
                  stroke="var(--math-curve)"
                  strokeWidth="var(--math-curve-width)"
                  style={{ filter: 'var(--math-glow)' }}
                />
              )}
              {showRoot && (
                <path
                  d={rootPath}
                  fill="none"
                  stroke="var(--math-secant)"
                  strokeWidth={2.5}
                />
              )}

              {/* Vertical cursor line at n */}
              <line
                x1={cursorSx}
                y1={0}
                x2={cursorSx}
                y2={yZeroScreen}
                stroke="var(--text-muted)"
                strokeWidth={1.3}
                strokeDasharray="4 4"
              />

              {/* Sequence dots */}
              {sequence.slice(0, MAX_RATIO_N).map((pt) => {
                const px = transform.toScreenX(pt.n);
                const isActive = pt.n === cursorN;
                return (
                  <g key={`pt-${pt.n}`}>
                    {preset === 'inconclusive-p' && showRatio && pt.compRatio !== undefined && (
                      <circle
                        cx={px}
                        cy={transform.toScreenY(pt.compRatio)}
                        r={isActive ? 5.5 : 3.2}
                        fill="var(--math-callout-bg)"
                        stroke="var(--math-curve)"
                        strokeWidth={1.8}
                      />
                    )}
                    {preset === 'inconclusive-p' && showRoot && pt.compRoot !== undefined && (
                      <circle
                        cx={px}
                        cy={transform.toScreenY(pt.compRoot)}
                        r={isActive ? 5.5 : 3.2}
                        fill="var(--math-callout-bg)"
                        stroke="var(--math-secant)"
                        strokeWidth={1.8}
                      />
                    )}
                    {showRatio && (
                      <circle
                        cx={px}
                        cy={transform.toScreenY(pt.ratio)}
                        r={isActive ? 7 : 3.8}
                        fill="var(--math-curve)"
                        stroke={isActive ? 'var(--math-handle-ring)' : 'none'}
                        strokeWidth={isActive ? 2.2 : 0}
                      />
                    )}
                    {showRoot && (
                      <circle
                        cx={px}
                        cy={transform.toScreenY(pt.root)}
                        r={isActive ? 7 : 3.8}
                        fill="var(--math-secant)"
                        stroke={isActive ? 'var(--math-handle-ring)' : 'none'}
                        strokeWidth={isActive ? 2.2 : 0}
                      />
                    )}
                  </g>
                );
              })}
            </g>

            {/* Floating cursor readout near active n, kept clear of axes & edges */}
            {(() => {
              const labelX = clamp(cursorSx + (cursorN > 12 ? -92 : 92), 115, SVG_WIDTH - 105);
              const targetY = showRatio ? ratioSy : rootSy;
              const labelY = clamp(targetY - 26, 26, yZeroScreen - 46);
              return (
                <g>
                  <rect
                    x={labelX - 82}
                    y={labelY}
                    width={164}
                    height={36}
                    rx={6}
                    fill="var(--math-callout-bg)"
                    stroke="var(--math-callout-border)"
                    strokeWidth={1}
                  />
                  <text
                    x={labelX}
                    y={labelY + 15}
                    textAnchor="middle"
                    fill="var(--math-curve)"
                    fontSize="10.5"
                    fontWeight="700"
                    fontFamily="var(--font-mono)"
                  >
                    r_{cursorN} = {formatNum(current.ratio, 3)}
                  </text>
                  <text
                    x={labelX}
                    y={labelY + 30}
                    textAnchor="middle"
                    fill="var(--math-secant)"
                    fontSize="10.5"
                    fontWeight="700"
                    fontFamily="var(--font-mono)"
                  >
                    root_{cursorN} = {formatNum(current.root, 3)}
                  </text>
                </g>
              );
            })()}

            {/* Draggable handle on x-axis + full-stage scrub */}
            <g
              onPointerDown={handlePointerDown}
              style={{ cursor: dragging ? 'grabbing' : 'ew-resize' }}
              role="slider"
              aria-label="Drag index n along horizontal axis"
              aria-valuemin={1}
              aria-valuemax={MAX_RATIO_N}
              aria-valuenow={cursorN}
            >
              <rect x={xZeroScreen} y={0} width={SVG_WIDTH - xZeroScreen} height={SVG_HEIGHT} fill="transparent" />
              <circle
                cx={cursorSx}
                cy={yZeroScreen}
                r={8.5}
                fill="var(--math-handle-p)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2.5}
              />
              <rect
                x={clamp(cursorSx, 44, SVG_WIDTH - 44) - 26}
                y={yZeroScreen + 10}
                width={52}
                height={18}
                rx={5}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={clamp(cursorSx, 44, SVG_WIDTH - 44)}
                y={yZeroScreen + 22}
                textAnchor="middle"
                fill="var(--math-handle-p)"
                fontSize="10.5"
                fontWeight="700"
                fontFamily="var(--font-mono)"
              >
                n={cursorN}
              </text>
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            Ratio <MathTex tex={String.raw`|a_{n+1}/a_n|`} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-secant)' }} />
            Root <MathTex tex={String.raw`|a_n|^{1/n}`} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-tangent)' }} />
            Threshold <MathTex tex={String.raw`L = 1`} />
          </span>
          {preset === 'inconclusive-p' && (
            <span className="legend-item">
              <span
                className="legend-swatch"
                style={{ background: 'var(--text-muted)', borderBottom: '2px dashed var(--text-muted)' }}
              />
              Comparison <MathTex tex={String.raw`b_n = 1/n`} />
            </span>
          )}
        </div>

        <div className="viz-controls-row">
          <label className="control-field" style={{ gridColumn: 'span 3' }}>
            <div className="control-label-row">
              <span>Index cursor n</span>
              <span className="mono-val">n = {cursorN}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={1}
              max={MAX_RATIO_N}
              step={1}
              value={cursorN}
              onChange={(e) => {
                setCursorN(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </label>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Ratio &amp; Root Tests</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>General term</span>
            <MathTex tex={meta.termTex} />
          </div>
          <div className="readout-row">
            <span>Ratio at n = {cursorN}</span>
            <MathTex tex={String.raw`r_{${cursorN}} = ${formatNum(current.ratio, 4)}`} />
          </div>
          <div className="readout-row">
            <span>Root at n = {cursorN}</span>
            <MathTex tex={String.raw`\rho_{${cursorN}} = ${formatNum(current.root, 4)}`} />
          </div>
          <div className="readout-row">
            <span>Limit</span>
            <MathTex tex={meta.limitTex} />
          </div>
          <div className="readout-row">
            <span>Verdict</span>
            <span className="mono-val">{verdictLabel}</span>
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

export default RatioRootTestsViz;
