import { useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import { buildPolylinePath, clamp, createPlotTransform, formatNum } from '../shared/plot';
import {
  PF_PRESETS,
  PF_VIEWPORT,
  clampProbeAwayFromPoles,
  computePartialFractionsReadout,
  evaluatePartialSum,
  evaluatePoleTerm,
  evaluateTargetRational,
  getPartialFractionsPreset,
  sampleRationalCurve,
  type PartialFractionsPresetId,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  preset: PartialFractionsPresetId;
  aVal: number;
  bVal: number;
  probe: number;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'pole-cancellation',
    title: '1. Watch two 1/(x − r) poles cancel away from asymptotes',
    description:
      'With A = 1.0 and B = −1.0, opposite residues fight each other for |x| > 2—making the sum decay like 1/x² even though each piece is 1/(x − r).',
    preset: 'distinct-1',
    aVal: 1.0,
    bVal: -1.0,
    probe: 3.1,
  },
  {
    id: 'cover-up-exact',
    title: '2. Snap exact residues by the cover-up rule',
    description:
      'Near x = −2, the (x − 1) term stays finite while (x + 2)⁻¹ blows up—so covering up (x + 2) and plugging x = −2 locks A = −1/3 and B = 7/3.',
    preset: 'distinct-2',
    aVal: -1 / 3,
    bVal: 7 / 3,
    probe: -0.5,
  },
  {
    id: 'difference-symmetry',
    title: '3. Antisymmetric poles build even 4/(x² − 1)',
    description:
      'Placing equal-and-opposite residues A = −2 at x = −1 and B = +2 at x = +1 cancels the odd numerator terms, producing the symmetric curve 4/(x² − 1).',
    preset: 'difference',
    aVal: -2,
    bVal: 2,
    probe: 2.0,
  },
];

export function PartialFractionsViz() {
  const [preset, setPreset] = useState<PartialFractionsPresetId>('distinct-1');
  const [coeffA, setCoeffA] = useState<number>(0.6);
  const [coeffB, setCoeffB] = useState<number>(2.5);
  const [xProbe, setXProbe] = useState<number>(0.5);
  const [draggingProbe, setDraggingProbe] = useState<boolean>(false);
  const [activePromptId, setActivePromptId] = useState<string>('');

  const svgRef = useRef<SVGSVGElement | null>(null);
  const meta = getPartialFractionsPreset(preset);

  const transform = useMemo(
    () => createPlotTransform(PF_VIEWPORT, SVG_WIDTH, SVG_HEIGHT),
    [],
  );

  const targetPath = useMemo(() => {
    const pts = sampleRationalCurve(
      (x) => evaluateTargetRational(preset, x),
      PF_VIEWPORT.xMin,
      PF_VIEWPORT.xMax,
      [meta.r1, meta.r2],
    );
    return buildPolylinePath(pts, transform);
  }, [preset, meta.r1, meta.r2, transform]);

  const term1Path = useMemo(() => {
    const pts = sampleRationalCurve(
      (x) => evaluatePoleTerm(coeffA, meta.r1, x),
      PF_VIEWPORT.xMin,
      PF_VIEWPORT.xMax,
      [meta.r1],
    );
    return buildPolylinePath(pts, transform);
  }, [coeffA, meta.r1, transform]);

  const term2Path = useMemo(() => {
    const pts = sampleRationalCurve(
      (x) => evaluatePoleTerm(coeffB, meta.r2, x),
      PF_VIEWPORT.xMin,
      PF_VIEWPORT.xMax,
      [meta.r2],
    );
    return buildPolylinePath(pts, transform);
  }, [coeffB, meta.r2, transform]);

  const sumPath = useMemo(() => {
    const pts = sampleRationalCurve(
      (x) => evaluatePartialSum(coeffA, coeffB, meta.r1, meta.r2, x),
      PF_VIEWPORT.xMin,
      PF_VIEWPORT.xMax,
      [meta.r1, meta.r2],
    );
    return buildPolylinePath(pts, transform);
  }, [coeffA, coeffB, meta.r1, meta.r2, transform]);

  const readout = useMemo(
    () => computePartialFractionsReadout(preset, coeffA, coeffB, xProbe),
    [preset, coeffA, coeffB, xProbe],
  );

  const toWorldX = (clientX: number): number => {
    const svg = svgRef.current;
    if (!svg) return 0;
    const rect = svg.getBoundingClientRect();
    const sx = clamp(((clientX - rect.left) / rect.width) * SVG_WIDTH, 0, SVG_WIDTH);
    return transform.toWorldX(sx);
  };

  const handleProbeDown = (event: React.PointerEvent<SVGGElement>) => {
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    setDraggingProbe(true);
  };

  const handleSvgPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!draggingProbe) return;
    const wx = toWorldX(event.clientX);
    setActivePromptId('');
    setXProbe(clampProbeAwayFromPoles(wx, meta.r1, meta.r2));
  };

  const handleSvgPointerUp = () => {
    setDraggingProbe(false);
  };

  const selectPreset = (nextId: PartialFractionsPresetId) => {
    const nextMeta = getPartialFractionsPreset(nextId);
    setPreset(nextId);
    setCoeffA(nextMeta.defaultA);
    setCoeffB(nextMeta.defaultB);
    setXProbe(clampProbeAwayFromPoles(nextMeta.defaultProbe, nextMeta.r1, nextMeta.r2));
    setActivePromptId('');
  };

  const snapExactResidues = () => {
    setCoeffA(meta.exactA);
    setCoeffB(meta.exactB);
    setActivePromptId('');
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    const nextMeta = getPartialFractionsPreset(prompt.preset);
    setPreset(prompt.preset);
    setCoeffA(prompt.aVal);
    setCoeffB(prompt.bVal);
    setXProbe(clampProbeAwayFromPoles(prompt.probe, nextMeta.r1, nextMeta.r2));
    setActivePromptId(prompt.id);
  };

  const yZeroScreen = transform.toScreenY(0);
  const probeSx = transform.toScreenX(xProbe);
  const r1Sx = transform.toScreenX(meta.r1);
  const r2Sx = transform.toScreenX(meta.r2);

  const intuitionText = useMemo(() => {
    if (readout.isMatched) {
      return `Exact pole lock! Near x = ${meta.r1}, A/(x − r₁) dominates; near x = ${meta.r2}, B/(x − r₂) dominates. Every point x₀ now satisfies T₁(x₀) + T₂(x₀) = R(x₀).`;
    }
    const maxAbsDiff = Math.max(Math.abs(readout.residualA), Math.abs(readout.residualB));
    if (maxAbsDiff < 0.25) {
      return `Very close (RMS gap ${formatNum(readout.rmsError, 3)}). Fine-tune A and B or click "Snap Exact Residues" to see the cover-up values lock onto R(x).`;
    }
    return `Drag probe x₀ along the x-axis to inspect heights T₁(x₀) + T₂(x₀) vs R(x₀), or move x₀ near an asymptote to isolate each pole’s residue.`;
  }, [readout, meta.r1, meta.r2]);

  const term1Sy =
    readout.term1Y !== null ? transform.toScreenY(clamp(readout.term1Y, -5.5, 5.5)) : null;
  const term2Sy =
    readout.term2Y !== null ? transform.toScreenY(clamp(readout.term2Y, -5.5, 5.5)) : null;
  const sumSy =
    readout.sumY !== null ? transform.toScreenY(clamp(readout.sumY, -5.5, 5.5)) : null;
  const targetSy =
    readout.targetY !== null ? transform.toScreenY(clamp(readout.targetY, -5.5, 5.5)) : null;

  const r1Label = `x = ${formatNum(meta.r1, 0)}`;
  const r2Label = `x = ${formatNum(meta.r2, 0)}`;
  const probeLabel = `x₀ = ${formatNum(xProbe, 2)}`;

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Choose a rational function">
            {PF_PRESETS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`btn btn-sm ${preset === item.id ? 'is-selected' : ''}`}
                onClick={() => selectPreset(item.id)}
                aria-label={`Select rational function ${item.label}`}
              >
                <MathTex tex={item.targetTex} />
              </button>
            ))}
          </div>

          <button
            type="button"
            className={`btn btn-sm ${readout.isMatched ? 'is-selected' : 'btn-primary'}`}
            onClick={snapExactResidues}
          >
            {readout.isMatched ? 'Matched Exact Residues' : 'Snap Exact Residues'}
          </button>
        </div>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
            onPointerMove={handleSvgPointerMove}
            onPointerUp={handleSvgPointerUp}
            onPointerCancel={handleSvgPointerUp}
            aria-label="Interactive partial fractions pole decomposition canvas"
          >
            <defs>
              <clipPath id="pf-plot-clip">
                <rect x={0} y={0} width={SVG_WIDTH} height={SVG_HEIGHT} />
              </clipPath>
            </defs>

            <PlotGrid transform={transform} xLabel="x" yLabel="y" />

            <g clipPath="url(#pf-plot-clip)">
              {/* Vertical asymptotes at r1 and r2 */}
              <line
                x1={r1Sx}
                y1={0}
                x2={r1Sx}
                y2={SVG_HEIGHT}
                stroke="var(--math-secant)"
                strokeWidth={1.3}
                strokeDasharray="6 5"
                opacity={0.7}
              />
              <line
                x1={r2Sx}
                y1={0}
                x2={r2Sx}
                y2={SVG_HEIGHT}
                stroke="var(--math-area)"
                strokeWidth={1.3}
                strokeDasharray="6 5"
                opacity={0.7}
              />

              {/* Individual pole component curves */}
              <path
                d={term1Path}
                fill="none"
                stroke="var(--math-secant)"
                strokeWidth={1.9}
                strokeDasharray="6 4"
                opacity={0.85}
              />
              <path
                d={term2Path}
                fill="none"
                stroke="var(--math-area)"
                strokeWidth={1.9}
                strokeDasharray="3 4"
                opacity={0.85}
              />

              {/* Target rational curve R(x) */}
              <path
                d={targetPath}
                fill="none"
                stroke="var(--math-curve)"
                strokeWidth={3.1}
                strokeLinecap="round"
                strokeLinejoin="round"
                style={{ filter: 'var(--math-glow)' }}
              />

              {/* User's reconstructed sum A/(x-r1) + B/(x-r2) */}
              <path
                d={sumPath}
                fill="none"
                stroke={readout.isMatched ? 'var(--math-area)' : 'var(--math-tangent)'}
                strokeWidth={readout.isMatched ? 2.4 : 2.5}
                strokeDasharray={readout.isMatched ? '8 5' : undefined}
                strokeLinecap="round"
                strokeLinejoin="round"
              />

              {/* Probe line and height comparison */}
              <line
                x1={probeSx}
                y1={0}
                x2={probeSx}
                y2={SVG_HEIGHT}
                stroke="var(--text-muted)"
                strokeWidth={1.2}
                strokeDasharray="3 3"
              />

              {/* Visual addition bars at xProbe */}
              {readout.term1Y !== null && readout.term2Y !== null && (
                <g opacity={0.72}>
                  <line
                    x1={probeSx - 4}
                    y1={yZeroScreen}
                    x2={probeSx - 4}
                    y2={transform.toScreenY(clamp(readout.term1Y, -5.2, 5.2))}
                    stroke="var(--math-secant)"
                    strokeWidth={3.5}
                    strokeLinecap="round"
                  />
                  <line
                    x1={probeSx + 4}
                    y1={transform.toScreenY(clamp(readout.term1Y, -5.2, 5.2))}
                    x2={probeSx + 4}
                    y2={transform.toScreenY(
                      clamp(readout.term1Y + readout.term2Y, -5.2, 5.2),
                    )}
                    stroke="var(--math-area)"
                    strokeWidth={3.5}
                    strokeLinecap="round"
                  />
                </g>
              )}

              {term1Sy !== null && Math.abs(readout.term1Y ?? 0) <= 5.2 && (
                <circle
                  cx={probeSx}
                  cy={term1Sy}
                  r={4.2}
                  fill="var(--math-secant)"
                  stroke="var(--math-handle-ring)"
                  strokeWidth={1.5}
                />
              )}
              {term2Sy !== null && Math.abs(readout.term2Y ?? 0) <= 5.2 && (
                <circle
                  cx={probeSx}
                  cy={term2Sy}
                  r={4.2}
                  fill="var(--math-area)"
                  stroke="var(--math-handle-ring)"
                  strokeWidth={1.5}
                />
              )}
              {targetSy !== null && Math.abs(readout.targetY ?? 0) <= 5.2 && (
                <circle
                  cx={probeSx}
                  cy={targetSy}
                  r={5.8}
                  fill="var(--math-curve)"
                  stroke="var(--math-handle-ring)"
                  strokeWidth={2}
                />
              )}
              {sumSy !== null && Math.abs(readout.sumY ?? 0) <= 5.2 && (
                <circle
                  cx={probeSx}
                  cy={sumSy}
                  r={4.6}
                  fill={readout.isMatched ? 'var(--math-area)' : 'var(--math-tangent)'}
                  stroke="var(--math-handle-ring)"
                  strokeWidth={1.6}
                />
              )}
            </g>

            {/* Asymptote pill labels (top, clear of y-axis) */}
            <g>
              <rect
                x={r1Sx - 38}
                y={12}
                width={76}
                height={22}
                rx={6}
                fill="var(--math-callout-bg)"
                stroke="var(--math-secant)"
                strokeWidth={1}
              />
              <text
                x={r1Sx}
                y={27}
                textAnchor="middle"
                fontSize="11"
                fontWeight="700"
                fill="var(--math-secant)"
                fontFamily="var(--font-mono)"
              >
                {r1Label}
              </text>

              <rect
                x={r2Sx - 38}
                y={12}
                width={76}
                height={22}
                rx={6}
                fill="var(--math-callout-bg)"
                stroke="var(--math-area)"
                strokeWidth={1}
              />
              <text
                x={r2Sx}
                y={27}
                textAnchor="middle"
                fontSize="11"
                fontWeight="700"
                fill="var(--math-area)"
                fontFamily="var(--font-mono)"
              >
                {r2Label}
              </text>
            </g>

            {/* Top-right match status badge */}
            <g>
              <rect
                x={SVG_WIDTH - 194}
                y={12}
                width={180}
                height={26}
                rx={7}
                fill="var(--math-callout-bg)"
                stroke={readout.isMatched ? 'var(--math-area)' : 'var(--math-callout-border)'}
                strokeWidth={1.2}
              />
              <text
                x={SVG_WIDTH - 104}
                y={29}
                textAnchor="middle"
                fontSize="11.5"
                fontWeight="700"
                fill={readout.isMatched ? 'var(--math-area)' : 'var(--text-primary)'}
                fontFamily="var(--font-mono)"
              >
                {readout.isMatched
                  ? 'EXACT MATCH LOCKED'
                  : `RMS gap: ${formatNum(readout.rmsError, 3)}`}
              </text>
            </g>

            {/* Draggable probe handle on x-axis */}
            <g
              onPointerDown={handleProbeDown}
              style={{ cursor: draggingProbe ? 'grabbing' : 'ew-resize' }}
              role="slider"
              aria-label="Drag vertical probe x₀ along the x-axis"
              aria-valuenow={Number(xProbe.toFixed(2))}
            >
              <circle cx={probeSx} cy={yZeroScreen} r={22} fill="transparent" />
              <circle
                cx={probeSx}
                cy={yZeroScreen}
                r={8.5}
                fill="var(--math-handle-p)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2.5}
              />
              <rect
                x={clamp(probeSx - 48, 8, SVG_WIDTH - 104)}
                y={yZeroScreen + 14}
                width={96}
                height={22}
                rx={6}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={clamp(probeSx, 56, SVG_WIDTH - 56)}
                y={yZeroScreen + 29}
                textAnchor="middle"
                fontSize="11"
                fontWeight="700"
                fill="var(--math-curve)"
                fontFamily="var(--font-mono)"
              >
                {probeLabel}
              </text>
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            Target <MathTex tex={String.raw`R(x)`} />
          </span>
          <span className="legend-item">
            <span
              className="legend-swatch"
              style={{ background: 'var(--math-secant)', height: 2 }}
            />
            <MathTex tex={String.raw`\frac{A}{x - (${meta.r1})}`} />
          </span>
          <span className="legend-item">
            <span
              className="legend-swatch"
              style={{ background: 'var(--math-area)', height: 2 }}
            />
            <MathTex tex={String.raw`\frac{B}{x - (${meta.r2})}`} />
          </span>
          <span className="legend-item">
            <span
              className="legend-swatch"
              style={{
                background: readout.isMatched ? 'var(--math-area)' : 'var(--math-tangent)',
              }}
            />
            Sum <MathTex tex={String.raw`T_1(x) + T_2(x)`} />
          </span>
        </div>

        <div className="viz-controls-row">
          <label className="control-field">
            <div className="control-label-row">
              <span>
                Residue A (pole x = {meta.r1})
              </span>
              <span className="mono-val">{formatNum(coeffA, 2)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={-4}
              max={4}
              step={0.01}
              value={coeffA}
              onChange={(e) => {
                setCoeffA(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </label>

          <label className="control-field">
            <div className="control-label-row">
              <span>
                Residue B (pole x = {meta.r2})
              </span>
              <span className="mono-val">{formatNum(coeffB, 2)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={-4}
              max={4}
              step={0.01}
              value={coeffB}
              onChange={(e) => {
                setCoeffB(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </label>

          <label className="control-field">
            <div className="control-label-row">
              <span>Probe position x₀</span>
              <span className="mono-val">{formatNum(xProbe, 2)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={-3.9}
              max={3.9}
              step={0.02}
              value={xProbe}
              onChange={(e) => {
                setXProbe(
                  clampProbeAwayFromPoles(Number(e.target.value), meta.r1, meta.r2),
                );
                setActivePromptId('');
              }}
            />
          </label>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Partial Fractions: Pole Decomposition</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Target</span>
            <MathTex tex={String.raw`R(x) = ${meta.targetTex}`} />
          </div>
          <div className="readout-row">
            <span>Your sum</span>
            <MathTex
              tex={String.raw`\frac{${formatNum(coeffA, 2)}}{x ${meta.r1 < 0 ? '+' : '-'} ${Math.abs(meta.r1)}} + \frac{${formatNum(coeffB, 2)}}{x ${meta.r2 < 0 ? '+' : '-'} ${Math.abs(meta.r2)}}`}
            />
          </div>
          <div className="readout-row">
            <span>At probe x₀ = {formatNum(xProbe, 2)}</span>
            <MathTex
              tex={String.raw`T_1 + T_2 = ${formatNum(readout.term1Y ?? NaN, 2)} + (${formatNum(readout.term2Y ?? NaN, 2)}) = ${formatNum(readout.sumY ?? NaN, 2)}`}
            />
          </div>
          <div className="readout-row">
            <span>Target height R(x₀)</span>
            <MathTex
              tex={String.raw`R(${formatNum(xProbe, 2)}) = ${formatNum(readout.targetY ?? NaN, 2)}`}
            />
          </div>
          <div className="readout-row">
            <span>Cover-up rule</span>
            <MathTex tex={String.raw`${meta.exactATex},\; ${meta.exactBTex}`} />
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

export default PartialFractionsViz;
