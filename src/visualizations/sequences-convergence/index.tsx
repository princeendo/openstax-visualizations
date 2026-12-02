import { useId, useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import { clamp, createPlotTransform, formatNum } from '../shared/plot';
import {
  EPSILON_MAX,
  EPSILON_MIN,
  SEQUENCE_PRESETS,
  SEQUENCE_VIEWPORT,
  THRESHOLD_MAX,
  THRESHOLD_MIN,
  getSequencePreset,
  validateThresholdN,
  type SequencePresetId,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  preset: SequencePresetId;
  epsilon: number;
  thresholdN: number;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'shrink-epsilon',
    title: '1. Shrink ε and watch N march right',
    description:
      'On aₙ = 2 + 1.8/n with ε = 0.25, N = 5 leaves n = 6, 7 escaping. Slide N right to 7—then halve ε to 0.12 and see N double!',
    preset: 'harmonic',
    epsilon: 0.25,
    thresholdN: 5,
  },
  {
    id: 'exponential-vs-harmonic',
    title: '2. Exponential 0.82ⁿ beats 1/n into the band',
    description:
      'At ε = 0.10, the damped wave 1 + 2.2(0.82)ⁿ cos(0.9n) permanently enters the corridor by N = 14—sooner than 2 + 1.8/n (N = 18) or 2.2/n (N = 22).',
    preset: 'damped-osc',
    epsilon: 0.1,
    thresholdN: 14,
  },
  {
    id: 'divergent-oscillation',
    title: '3. Divergent (−1)ⁿ fails for ε = 0.80',
    description:
      'Centered at 1.5, aₙ = 1.5 + 1.4(−1)ⁿ bounces between 0.1 and 2.9 forever. Push N all the way to 28 and n = 29, 30 still escape!',
    preset: 'div-osc',
    epsilon: 0.8,
    thresholdN: 18,
  },
];

export function SequencesConvergenceViz() {
  const uid = useId().replace(/:/g, '');
  const clipId = `seq-clip-${uid}`;

  const [preset, setPreset] = useState<SequencePresetId>('harmonic');
  const [epsilon, setEpsilon] = useState<number>(0.25);
  const [thresholdN, setThresholdN] = useState<number>(5);
  const [dragging, setDragging] = useState<'epsilon' | 'threshold' | null>(null);
  const [activePromptId, setActivePromptId] = useState<string>('shrink-epsilon');

  const svgRef = useRef<SVGSVGElement | null>(null);

  const transform = useMemo(
    () => createPlotTransform(SEQUENCE_VIEWPORT, SVG_WIDTH, SVG_HEIGHT),
    [],
  );

  const presetMeta = getSequencePreset(preset);
  const validation = useMemo(
    () => validateThresholdN(preset, epsilon, thresholdN),
    [preset, epsilon, thresholdN],
  );

  const clientToWorld = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { wx: thresholdN, wy: presetMeta.limitL + epsilon };
    const rect = svg.getBoundingClientRect();
    const sx = clamp(((clientX - rect.left) / rect.width) * SVG_WIDTH, 0, SVG_WIDTH);
    const sy = clamp(((clientY - rect.top) / rect.height) * SVG_HEIGHT, 0, SVG_HEIGHT);
    return { wx: transform.toWorldX(sx), wy: transform.toWorldY(sy) };
  };

  const handleHandlePointerDown =
    (which: 'epsilon' | 'threshold') => (event: React.PointerEvent<SVGGElement>) => {
      event.stopPropagation();
      event.currentTarget.setPointerCapture(event.pointerId);
      setDragging(which);
      setActivePromptId('');
    };

  const handleSvgPointerDown = (event: React.PointerEvent<SVGSVGElement>) => {
    const { wx, wy } = clientToWorld(event.clientX, event.clientY);
    event.currentTarget.setPointerCapture(event.pointerId);
    setActivePromptId('');

    // Clicking near the n-axis drags threshold N; otherwise adjusts epsilon band height
    if (Math.abs(wy) < 0.55) {
      setDragging('threshold');
      setThresholdN(Math.round(clamp(wx, THRESHOLD_MIN, THRESHOLD_MAX)));
    } else {
      setDragging('epsilon');
      setEpsilon(
        Number(clamp(Math.abs(wy - presetMeta.limitL), EPSILON_MIN, EPSILON_MAX).toFixed(2)),
      );
    }
  };

  const handleSvgPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging) return;
    const { wx, wy } = clientToWorld(event.clientX, event.clientY);
    if (dragging === 'epsilon') {
      setEpsilon(
        Number(clamp(Math.abs(wy - presetMeta.limitL), EPSILON_MIN, EPSILON_MAX).toFixed(2)),
      );
    } else if (dragging === 'threshold') {
      setThresholdN(Math.round(clamp(wx, THRESHOLD_MIN, THRESHOLD_MAX)));
    }
  };

  const handleSvgPointerUp = () => setDragging(null);

  const handleAutoFindN = () => {
    setActivePromptId('');
    if (validation.smallestValidN === null) {
      setThresholdN(THRESHOLD_MAX);
      return;
    }
    setThresholdN(clamp(validation.smallestValidN, THRESHOLD_MIN, THRESHOLD_MAX));
  };

  const selectPreset = (nextPreset: SequencePresetId) => {
    setPreset(nextPreset);
    setActivePromptId('');
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setPreset(prompt.preset);
    setEpsilon(prompt.epsilon);
    setThresholdN(prompt.thresholdN);
    setActivePromptId(prompt.id);
  };

  const limitSy = transform.toScreenY(presetMeta.limitL);
  const epsTopSy = transform.toScreenY(presetMeta.limitL + epsilon);
  const epsBotSy = transform.toScreenY(presetMeta.limitL - epsilon);
  const thresholdSx = transform.toScreenX(thresholdN);
  const axisYSy = transform.toScreenY(0);
  const epsHandleSx = transform.toScreenX(4.8);

  const badgeTitle = validation.isValid
    ? `Valid N = ${thresholdN}!`
    : validation.smallestValidN === null
      ? 'No valid N exists!'
      : `${validation.escapingTailCount} tail term${validation.escapingTailCount === 1 ? '' : 's'} escape!`;

  const badgeSub = validation.isValid
    ? presetMeta.converges
      ? `All terms n > ${thresholdN} stay in L ± ε`
      : `Works here, but fails once ε ≤ 1.40`
    : validation.smallestValidN === null
      ? 'Terms stay ±1.40 away from 1.50 forever'
      : `Smallest valid N = ${validation.smallestValidN}`;

  const intuitionMessage = useMemo(() => {
    if (!presetMeta.converges) {
      if (epsilon <= 1.4) {
        return `Divergent! Every term sits 1.40 units from 1.50, so for ε = ${formatNum(epsilon, 2)} ≤ 1.40 NO threshold N can keep the tail inside the band.`;
      }
      return `Right now ε = ${formatNum(epsilon, 2)} > 1.40 is wide enough to catch both branches—but convergence demands a valid N for EVERY ε > 0. Shrink ε below 1.40!`;
    }
    if (validation.isValid) {
      return `Success! Every term beyond N = ${thresholdN} (all n > ${thresholdN}) glows green inside (${formatNum(presetMeta.limitL - epsilon, 2)}, ${formatNum(presetMeta.limitL + epsilon, 2)}). Try shrinking ε to test tighter tolerances.`;
    }
    return `For ε = ${formatNum(epsilon, 2)}, ${validation.escapingTailCount} visible term${validation.escapingTailCount === 1 ? '' : 's'} with n > ${thresholdN} still escape the corridor. Slide N right to at least ${validation.smallestValidN} (or press Auto-find smallest N).`;
  }, [presetMeta, epsilon, validation, thresholdN]);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Choose sequence a_n">
            {SEQUENCE_PRESETS.map((item) => (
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
              onClick={handleAutoFindN}
            >
              Auto-find smallest N
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => applyPrompt(DISCOVERY_PROMPTS[0])}
            >
              Reset
            </button>
          </div>
        </div>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
            onPointerDown={handleSvgPointerDown}
            onPointerMove={handleSvgPointerMove}
            onPointerUp={handleSvgPointerUp}
            onPointerCancel={handleSvgPointerUp}
            aria-label="Interactive sequence convergence epsilon-tail corridor"
          >
            <defs>
              <clipPath id={clipId}>
                <rect x={0} y={0} width={SVG_WIDTH} height={SVG_HEIGHT} />
              </clipPath>
            </defs>

            <PlotGrid transform={transform} xLabel="n" yLabel="a(n)" />

            <g clipPath={`url(#${clipId})`}>
              {/* Tail region n > N */}
              <rect
                x={thresholdSx}
                y={0}
                width={Math.max(0, SVG_WIDTH - thresholdSx)}
                height={SVG_HEIGHT}
                fill={validation.isValid ? 'var(--math-area)' : 'var(--math-delta-fill)'}
                opacity={validation.isValid ? 0.05 : 0.35}
              />

              {/* Horizontal ε-corridor (L - ε, L + ε) */}
              <rect
                x={0}
                y={epsTopSy}
                width={SVG_WIDTH}
                height={Math.max(1, epsBotSy - epsTopSy)}
                fill="var(--math-area)"
                opacity={0.14}
              />
              <line
                x1={0}
                y1={epsTopSy}
                x2={SVG_WIDTH}
                y2={epsTopSy}
                stroke="var(--math-area)"
                strokeWidth={1.7}
                strokeDasharray="6 4"
              />
              <line
                x1={0}
                y1={epsBotSy}
                x2={SVG_WIDTH}
                y2={epsBotSy}
                stroke="var(--math-area)"
                strokeWidth={1.7}
                strokeDasharray="6 4"
              />

              {/* Limit line y = L */}
              <line
                x1={0}
                y1={limitSy}
                x2={SVG_WIDTH}
                y2={limitSy}
                stroke="var(--math-axis)"
                strokeWidth={1.5}
                strokeDasharray="3 4"
              />

              {/* Vertical threshold line n = N */}
              <line
                x1={thresholdSx}
                y1={0}
                x2={thresholdSx}
                y2={SVG_HEIGHT}
                stroke="var(--math-secant)"
                strokeWidth={2}
                strokeDasharray="6 4"
              />

              {/* Discrete sequence stems and dots for n = 1..30 */}
              {validation.terms.map((term) => {
                const sx = transform.toScreenX(term.n);
                const sy = transform.toScreenY(term.value);
                return (
                  <g key={`term-${term.n}`}>
                    <line
                      x1={sx}
                      y1={limitSy}
                      x2={sx}
                      y2={sy}
                      stroke={
                        term.status === 'tail-outside'
                          ? 'var(--math-tangent)'
                          : term.status === 'tail-inside'
                            ? 'var(--math-area)'
                            : 'var(--math-curve)'
                      }
                      strokeWidth={1.1}
                      opacity={0.28}
                    />

                    {term.status === 'tail-inside' && (
                      <circle
                        cx={sx}
                        cy={sy}
                        r={9.5}
                        fill="var(--math-area)"
                        opacity={0.22}
                      />
                    )}

                    {term.status === 'tail-outside' && (
                      <circle
                        cx={sx}
                        cy={sy}
                        r={10}
                        fill="none"
                        stroke="var(--math-tangent)"
                        strokeWidth={1.5}
                      />
                    )}

                    <circle
                      cx={sx}
                      cy={sy}
                      r={
                        term.status === 'pre-tail'
                          ? 4.6
                          : term.status === 'tail-inside'
                            ? 5.6
                            : 6.2
                      }
                      fill={
                        term.status === 'tail-outside'
                          ? 'var(--math-tangent)'
                          : term.status === 'tail-inside'
                            ? 'var(--math-area)'
                            : 'var(--math-curve)'
                      }
                      stroke="var(--math-handle-ring)"
                      strokeWidth={1.7}
                      opacity={term.status === 'pre-tail' ? 0.72 : 1}
                    />
                  </g>
                );
              })}

              {/* Limit L pill on right edge */}
              <g transform={`translate(${SVG_WIDTH - 102}, ${clamp(limitSy - 11, 70, SVG_HEIGHT - 60)})`}>
                <rect
                  width={92}
                  height={22}
                  rx={5}
                  fill="var(--math-callout-bg)"
                  stroke="var(--math-callout-border)"
                  strokeWidth={1}
                />
                <text
                  x={46}
                  y={15}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="600"
                  fontFamily="var(--font-mono)"
                  fill="var(--text-primary)"
                >
                  {presetMeta.converges ? 'L' : 'center'} = {formatNum(presetMeta.limitL, 1)}
                </text>
              </g>

              {/* Draggable ε-band top edge handle */}
              <g
                onPointerDown={handleHandlePointerDown('epsilon')}
                style={{ cursor: 'ns-resize' }}
              >
                <circle cx={epsHandleSx} cy={epsTopSy} r={22} fill="transparent" />
                <circle
                  cx={epsHandleSx}
                  cy={epsTopSy}
                  r={7.5}
                  fill="var(--math-area)"
                  stroke="var(--math-handle-ring)"
                  strokeWidth={2.2}
                />
                <rect
                  x={epsHandleSx - 54}
                  y={clamp(epsTopSy - 34, 10, SVG_HEIGHT - 40)}
                  width={108}
                  height={22}
                  rx={6}
                  fill="var(--math-callout-bg)"
                  stroke="var(--math-area)"
                  strokeWidth={1.2}
                />
                <text
                  x={epsHandleSx}
                  y={clamp(epsTopSy - 19, 25, SVG_HEIGHT - 25)}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="700"
                  fontFamily="var(--font-mono)"
                  fill="var(--math-area)"
                >
                  ε = {formatNum(epsilon, 2)}
                </text>
              </g>

              {/* Draggable threshold N handle on n-axis */}
              <g
                onPointerDown={handleHandlePointerDown('threshold')}
                style={{ cursor: 'ew-resize' }}
              >
                <circle cx={thresholdSx} cy={axisYSy} r={22} fill="transparent" />
                <circle
                  cx={thresholdSx}
                  cy={axisYSy}
                  r={8}
                  fill="var(--math-handle-q)"
                  stroke="var(--math-handle-ring)"
                  strokeWidth={2.4}
                />
                <rect
                  x={clamp(thresholdSx - 42, 42, SVG_WIDTH - 92)}
                  y={axisYSy + 18}
                  width={84}
                  height={22}
                  rx={6}
                  fill="var(--math-callout-bg)"
                  stroke="var(--math-secant)"
                  strokeWidth={1.3}
                />
                <text
                  x={clamp(thresholdSx, 84, SVG_WIDTH - 50)}
                  y={axisYSy + 33}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="700"
                  fontFamily="var(--font-mono)"
                  fill="var(--math-secant)"
                >
                  N = {thresholdN}
                </text>
              </g>

              {/* Validation Badge */}
              <g transform={`translate(${SVG_WIDTH - 298}, 14)`}>
                <rect
                  width={284}
                  height={48}
                  rx={8}
                  fill="var(--math-callout-bg)"
                  stroke={validation.isValid ? 'var(--math-area)' : 'var(--math-tangent)'}
                  strokeWidth={1.7}
                />
                <text
                  x={12}
                  y={20}
                  fontSize="12.5"
                  fontWeight="700"
                  fill={validation.isValid ? 'var(--math-area)' : 'var(--math-tangent)'}
                >
                  {badgeTitle}
                </text>
                <text
                  x={12}
                  y={37}
                  fontSize="10.5"
                  fontFamily="var(--font-mono)"
                  fill="var(--text-secondary)"
                >
                  {badgeSub}
                </text>
              </g>
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            Pre-tail (<MathTex tex={String.raw`n \le N`} />)
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-area)' }} />
            Tail inside <MathTex tex={String.raw`L \pm \varepsilon`} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-tangent)' }} />
            Tail escaping (<MathTex tex={String.raw`n > N`} />)
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-secant)' }} />
            Threshold <MathTex tex={String.raw`n = N`} />
          </span>
        </div>

        <div className="viz-controls-row">
          <label className="control-field">
            <div className="control-label-row">
              <span>Band half-width ε</span>
              <span className="mono-val">{formatNum(epsilon, 2)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={EPSILON_MIN}
              max={EPSILON_MAX}
              step={0.01}
              value={epsilon}
              onChange={(e) => {
                setEpsilon(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </label>

          <label className="control-field">
            <div className="control-label-row">
              <span>Threshold index N</span>
              <span className="mono-val">{thresholdN}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={THRESHOLD_MIN}
              max={THRESHOLD_MAX}
              step={1}
              value={thresholdN}
              onChange={(e) => {
                setThresholdN(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </label>

          <div className="control-field">
            <div className="control-label-row">
              <span>Smallest valid N</span>
              <span className="mono-val">
                {validation.smallestValidN !== null ? validation.smallestValidN : 'None (DNE)'}
              </span>
            </div>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', paddingTop: '0.25rem' }}>
              <MathTex tex={presetMeta.formulaTex} />
            </div>
          </div>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Trap the Infinite Tail Inside L ± ε</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>ε-corridor</span>
            <MathTex
              tex={String.raw`(${formatNum(presetMeta.limitL - epsilon, 2)},\; ${formatNum(presetMeta.limitL + epsilon, 2)})`}
            />
          </div>
          <div className="readout-row">
            <span>Tail terms visible</span>
            <MathTex tex={String.raw`n \in \{${thresholdN + 1},\dots,30\}`} />
          </div>
          <div className="readout-row">
            <span>Escaping tail dots</span>
            <span
              className="mono-val"
              style={{
                color:
                  validation.escapingTailCount === 0
                    ? 'var(--math-area)'
                    : 'var(--math-tangent)',
              }}
            >
              {validation.escapingTailCount}
            </span>
          </div>
          <div className="readout-row">
            <span>Smallest valid N</span>
            <span className="mono-val">
              {validation.smallestValidN !== null ? validation.smallestValidN : 'None (divergent)'}
            </span>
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

export default SequencesConvergenceViz;
