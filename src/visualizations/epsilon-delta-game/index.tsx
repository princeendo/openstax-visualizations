import { useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import { buildPolylinePath, clamp, createPlotTransform, formatNum } from '../shared/plot';
import {
  CORRIDOR_A,
  CORRIDOR_L,
  CORRIDOR_PRESETS,
  CORRIDOR_VIEWPORT,
  DELTA_MAX,
  DELTA_MIN,
  EPSILON_MAX,
  EPSILON_MIN,
  getCorridorPreset,
  sampleCorridorBranches,
  validateDeltaCorridor,
  type CorridorPresetId,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  preset: CorridorPresetId;
  epsilon: number;
  delta: number;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'win-linear',
    title: '1. Win the linear challenge',
    description:
      'Start with ε = 0.64 and δ = 0.55. Drag δ inward below ε / 1.6 = 0.40 until the escaping red curve turns green.',
    preset: 'linear',
    epsilon: 0.64,
    delta: 0.55,
  },
  {
    id: 'asymmetric-curve',
    title: '2. Notice asymmetric tightness on x²',
    description:
      'At ε = 0.50 and δ = 0.38, the left branch fits comfortably while the steeper right branch bursts out the top!',
    preset: 'curved',
    epsilon: 0.5,
    delta: 0.38,
  },
  {
    id: 'jump-fails',
    title: '3. Prove a jump limit fails for small ε',
    description:
      'For ε = 0.35 around L = 2.0, slide δ as tiny as you want—both jump branches stay outside the ε-corridor.',
    preset: 'jump',
    epsilon: 0.35,
    delta: 0.25,
  },
];

export function EpsilonDeltaGameViz() {
  const [preset, setPreset] = useState<CorridorPresetId>('linear');
  const [epsilon, setEpsilon] = useState<number>(0.64);
  const [delta, setDelta] = useState<number>(0.55);
  const [activePromptId, setActivePromptId] = useState<string>('win-linear');
  const [dragging, setDragging] = useState<'epsilon' | 'delta' | null>(null);

  const svgRef = useRef<SVGSVGElement | null>(null);

  const transform = useMemo(
    () => createPlotTransform(CORRIDOR_VIEWPORT, SVG_WIDTH, SVG_HEIGHT),
    [],
  );

  const presetMeta = getCorridorPreset(preset);
  const validation = useMemo(
    () => validateDeltaCorridor(preset, epsilon, delta),
    [preset, epsilon, delta],
  );

  const branches = useMemo(() => sampleCorridorBranches(preset), [preset]);
  const fullBranchPaths = useMemo(
    () => branches.map((pts) => buildPolylinePath(pts, transform)),
    [branches, transform],
  );

  const inBoundsPaths = useMemo(
    () => validation.inBoundsSegments.map((pts) => buildPolylinePath(pts, transform)),
    [validation.inBoundsSegments, transform],
  );
  const escapingPaths = useMemo(
    () => validation.escapingSegments.map((pts) => buildPolylinePath(pts, transform)),
    [validation.escapingSegments, transform],
  );

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setPreset(prompt.preset);
    setEpsilon(prompt.epsilon);
    setDelta(prompt.delta);
    setActivePromptId(prompt.id);
  };

  const handleAutoFindDelta = () => {
    if (validation.maxValidDelta === null) {
      setDelta(DELTA_MIN);
      return;
    }
    const target = clamp(validation.maxValidDelta * 0.96, DELTA_MIN, DELTA_MAX);
    setDelta(Number(target.toFixed(3)));
  };

  const clientToWorld = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { wx: CORRIDOR_A, wy: CORRIDOR_L };
    const rect = svg.getBoundingClientRect();
    const sx = ((clientX - rect.left) / rect.width) * SVG_WIDTH;
    const sy = ((clientY - rect.top) / rect.height) * SVG_HEIGHT;
    return {
      wx: transform.toWorldX(sx),
      wy: transform.toWorldY(sy),
    };
  };

  const handlePointerDown =
    (which: 'epsilon' | 'delta') => (event: React.PointerEvent<SVGGElement>) => {
      event.stopPropagation();
      event.currentTarget.setPointerCapture(event.pointerId);
      setDragging(which);
    };

  const handleSvgPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging) return;
    const { wx, wy } = clientToWorld(event.clientX, event.clientY);
    if (dragging === 'epsilon') {
      setEpsilon(clamp(wy - CORRIDOR_L, EPSILON_MIN, EPSILON_MAX));
    } else if (dragging === 'delta') {
      setDelta(clamp(wx - CORRIDOR_A, DELTA_MIN, DELTA_MAX));
    }
  };

  const handleSvgPointerUp = () => setDragging(null);

  const aSx = transform.toScreenX(CORRIDOR_A);
  const deltaLeftSx = transform.toScreenX(CORRIDOR_A - delta);
  const deltaRightSx = transform.toScreenX(CORRIDOR_A + delta);

  const lSy = transform.toScreenY(CORRIDOR_L);
  const epsTopSy = transform.toScreenY(CORRIDOR_L + epsilon);
  const epsBotSy = transform.toScreenY(CORRIDOR_L - epsilon);
  const axisYSy = transform.toScreenY(0);

  const badgeTitle = validation.isValid
    ? 'Valid δ!'
    : validation.maxValidDelta === null
      ? 'No δ > 0 exists!'
      : 'Too wide — shrink δ!';

  const badgeSub = validation.isValid
    ? 'All x in (a±δ)\\{a} stay inside L±ε'
    : validation.maxValidDelta === null
      ? 'Jump gap 0.60 > ε prevents any δ'
      : `Max valid δ ≈ ${formatNum(validation.maxValidDelta, 3)}`;

  const intuitionMessage = useMemo(() => {
    if (validation.isValid) {
      return `Success! Every x within ${formatNum(delta, 3)} of a = 1.5 (except 1.5 itself) maps inside L ± ${formatNum(epsilon, 2)}.`;
    }
    if (validation.maxValidDelta === null) {
      return `Impossible! At x = 1.5, the curve jumps between 1.40 and 2.60 (distance 0.60 from L = 2.0). For ε = ${formatNum(epsilon, 2)} ≤ 0.60, NO δ > 0 can keep both sides inside.`;
    }
    if (!validation.leftEscapes && validation.rightEscapes) {
      return `Notice the asymmetry: the left side stays inside the ε-corridor, while the steeper right side escapes first. Shrink δ below ${formatNum(validation.maxValidDelta, 3)}.`;
    }
    return `Part of the curve inside the δ-window escapes the horizontal ε-band. Tighten δ below ${formatNum(validation.maxValidDelta, 3)} (or press Auto-find tight δ).`;
  }, [validation, delta, epsilon]);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Choose an ε-δ function">
            {CORRIDOR_PRESETS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`btn btn-sm ${preset === item.id ? 'is-selected' : ''}`}
                onClick={() => setPreset(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={handleAutoFindDelta}
            >
              Auto-find tight δ
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                setEpsilon(0.64);
                setDelta(0.55);
              }}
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
            onPointerMove={handleSvgPointerMove}
            onPointerUp={handleSvgPointerUp}
            onPointerCancel={handleSvgPointerUp}
            aria-label="Interactive epsilon-delta corridor challenge"
          >
            <PlotGrid transform={transform} xLabel="x" yLabel="y" />

            {/* Horizontal ε-corridor (L - ε, L + ε) */}
            <rect
              x={0}
              y={epsTopSy}
              width={SVG_WIDTH}
              height={Math.max(1, epsBotSy - epsTopSy)}
              fill="var(--math-area)"
              opacity={0.13}
            />
            <line
              x1={0}
              y1={epsTopSy}
              x2={SVG_WIDTH}
              y2={epsTopSy}
              stroke="var(--math-area)"
              strokeWidth={1.6}
              strokeDasharray="6 4"
            />
            <line
              x1={0}
              y1={epsBotSy}
              x2={SVG_WIDTH}
              y2={epsBotSy}
              stroke="var(--math-area)"
              strokeWidth={1.6}
              strokeDasharray="6 4"
            />
            <line
              x1={0}
              y1={lSy}
              x2={SVG_WIDTH}
              y2={lSy}
              stroke="var(--math-axis)"
              strokeWidth={1.2}
              strokeDasharray="3 4"
              opacity={0.75}
            />

            {/* Vertical δ-window (a - δ, a + δ) */}
            <rect
              x={deltaLeftSx}
              y={0}
              width={Math.max(1, deltaRightSx - deltaLeftSx)}
              height={SVG_HEIGHT}
              fill="var(--math-delta-fill)"
            />
            <line
              x1={deltaLeftSx}
              y1={0}
              x2={deltaLeftSx}
              y2={SVG_HEIGHT}
              stroke="var(--math-delta-stroke)"
              strokeWidth={1.6}
              strokeDasharray="6 4"
            />
            <line
              x1={deltaRightSx}
              y1={0}
              x2={deltaRightSx}
              y2={SVG_HEIGHT}
              stroke="var(--math-delta-stroke)"
              strokeWidth={1.6}
              strokeDasharray="6 4"
            />
            <line
              x1={aSx}
              y1={0}
              x2={aSx}
              y2={SVG_HEIGHT}
              stroke="var(--math-axis)"
              strokeWidth={1.2}
              strokeDasharray="3 4"
              opacity={0.75}
            />

            {/* Target intersection box */}
            <rect
              x={deltaLeftSx}
              y={epsTopSy}
              width={Math.max(1, deltaRightSx - deltaLeftSx)}
              height={Math.max(1, epsBotSy - epsTopSy)}
              fill="none"
              stroke={validation.isValid ? 'var(--math-area)' : 'var(--math-tangent)'}
              strokeWidth={1.8}
            />

            {/* Full curve outside/underneath in muted base curve color */}
            {fullBranchPaths.map((d, idx) => (
              <path
                key={`base-${idx}`}
                d={d}
                fill="none"
                stroke="var(--math-curve)"
                strokeWidth="var(--math-curve-width)"
                opacity={0.42}
                strokeLinecap="round"
              />
            ))}

            {/* Highlighted curve segments inside δ-window */}
            {inBoundsPaths.map((d, idx) => (
              <path
                key={`in-${idx}`}
                d={d}
                fill="none"
                stroke="var(--math-area)"
                strokeWidth={4.2}
                strokeLinecap="round"
                style={{ filter: 'var(--math-glow)' }}
              />
            ))}
            {escapingPaths.map((d, idx) => (
              <path
                key={`esc-${idx}`}
                d={d}
                fill="none"
                stroke="var(--math-tangent)"
                strokeWidth={4.4}
                strokeLinecap="round"
              />
            ))}

            {/* Center point / jump markers at x = a = 1.5 */}
            {preset !== 'jump' ? (
              <circle
                cx={aSx}
                cy={lSy}
                r={5.5}
                fill="var(--math-canvas-bg)"
                stroke="var(--math-curve)"
                strokeWidth={2.4}
              />
            ) : (
              <g>
                <circle
                  cx={aSx}
                  cy={transform.toScreenY(1.4)}
                  r={5.5}
                  fill="var(--math-canvas-bg)"
                  stroke="var(--math-curve)"
                  strokeWidth={2.4}
                />
                <circle
                  cx={aSx}
                  cy={transform.toScreenY(2.6)}
                  r={5.5}
                  fill="var(--math-curve)"
                  stroke="var(--math-handle-ring)"
                  strokeWidth={2}
                />
              </g>
            )}

            {/* Draggable ε handle on y = L + ε */}
            <g
              onPointerDown={handlePointerDown('epsilon')}
              style={{ cursor: dragging === 'epsilon' ? 'grabbing' : 'ns-resize' }}
              role="slider"
              aria-label="Drag L plus epsilon vertically to resize epsilon"
              aria-valuenow={Number(epsilon.toFixed(2))}
            >
              <rect x={10} y={epsTopSy - 16} width={125} height={32} fill="transparent" />
              <rect
                x={14}
                y={epsTopSy - 12}
                width={106}
                height={24}
                rx={6}
                fill="var(--math-area)"
                stroke="var(--math-handle-ring)"
                strokeWidth={1.8}
              />
              <text
                x={67}
                y={epsTopSy + 4}
                textAnchor="middle"
                fontSize="11.5"
                fontWeight="700"
                fontFamily="var(--font-mono)"
                fill="var(--math-handle-ring)"
              >
                L + ε ({formatNum(epsilon, 2)})
              </text>
            </g>

            {/* Draggable δ handle on x = a + δ */}
            <g
              onPointerDown={handlePointerDown('delta')}
              style={{ cursor: dragging === 'delta' ? 'grabbing' : 'ew-resize' }}
              role="slider"
              aria-label="Drag a plus delta horizontally to resize delta"
              aria-valuenow={Number(delta.toFixed(2))}
            >
              <circle cx={deltaRightSx} cy={axisYSy - 36} r={22} fill="transparent" />
              <circle
                cx={deltaRightSx}
                cy={axisYSy - 36}
                r={8}
                fill="var(--math-handle-q)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2.4}
              />
              <rect
                x={deltaRightSx - 48}
                y={axisYSy - 68}
                width={96}
                height={22}
                rx={6}
                fill="var(--math-callout-bg)"
                stroke="var(--math-secant)"
                strokeWidth={1.4}
              />
              <text
                x={deltaRightSx}
                y={axisYSy - 53}
                textAnchor="middle"
                fontSize="11"
                fontWeight="700"
                fontFamily="var(--font-mono)"
                fill="var(--math-secant)"
              >
                a + δ ({formatNum(delta, 2)})
              </text>
            </g>

            {/* Validation Badge */}
            <g transform={`translate(${SVG_WIDTH - 310}, 14)`}>
              <rect
                width={296}
                height={48}
                rx={8}
                fill="var(--math-callout-bg)"
                stroke={validation.isValid ? 'var(--math-area)' : 'var(--math-tangent)'}
                strokeWidth={1.8}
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
                fill="var(--text-secondary)"
                fontFamily="var(--font-mono)"
              >
                {badgeSub}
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
            Inside <MathTex tex={String.raw`L \pm \varepsilon`} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-tangent)' }} />
            Escaping corridor
          </span>
        </div>

        <div className="viz-controls-row">
          <label className="control-field">
            <div className="control-label-row">
              <span>Tolerance ε (around L = 2.0)</span>
              <span className="mono-val">{formatNum(epsilon, 2)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={EPSILON_MIN}
              max={EPSILON_MAX}
              step={0.01}
              value={epsilon}
              onChange={(e) => setEpsilon(Number(e.target.value))}
            />
          </label>

          <label className="control-field">
            <div className="control-label-row">
              <span>Window δ (around a = 1.5)</span>
              <span className="mono-val">{formatNum(delta, 3)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={DELTA_MIN}
              max={DELTA_MAX}
              step={0.005}
              value={delta}
              onChange={(e) => setDelta(Number(e.target.value))}
            />
          </label>

          <div className="control-field">
            <div className="control-label-row">
              <span>Max valid δ for this ε</span>
              <span className="mono-val">
                {validation.maxValidDelta !== null
                  ? formatNum(validation.maxValidDelta, 3)
                  : 'None (DNE)'}
              </span>
            </div>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', paddingTop: '0.25rem' }}>
              Anchor:{' '}
              <MathTex tex={String.raw`a = 1.5,\; L = 2.0`} />
            </div>
          </div>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Trap the Curve Inside the Box</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Target corridor</span>
            <MathTex
              tex={String.raw`(${formatNum(CORRIDOR_L - epsilon, 2)},\; ${formatNum(CORRIDOR_L + epsilon, 2)})`}
            />
          </div>
          <div className="readout-row">
            <span>Input window</span>
            <MathTex
              tex={String.raw`(${formatNum(CORRIDOR_A - delta, 2)},\; ${formatNum(CORRIDOR_A + delta, 2)}) \setminus \{1.5\}`}
            />
          </div>
          <div className="readout-row">
            <span>Status</span>
            <span
              className="mono-val"
              style={{ color: validation.isValid ? 'var(--math-area)' : 'var(--math-tangent)' }}
            >
              {validation.isValid ? 'Valid δ' : 'Escapes corridor'}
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

export default EpsilonDeltaGameViz;
