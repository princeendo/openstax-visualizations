import { useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import { buildPolylinePath, clamp, createPlotTransform, formatNum } from '../shared/plot';
import {
  MVT_PRESETS,
  MVT_VIEWPORT,
  analyzeMvt,
  getMvtPreset,
  sampleMvtCurve,
  type MvtPresetId,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  preset: MvtPresetId;
  a: number;
  b: number;
  xProbe: number;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'parabola-midpoint',
    title: '1. Parabola always matches at the midpoint',
    description:
      'On any quadratic, the tangent is parallel to the secant chord at c = (a + b) / 2. Drag x₀ to 0.40—or click Snap—to test it.',
    preset: 'parabola',
    a: -1.6,
    b: 2.4,
    xProbe: -0.5,
  },
  {
    id: 'rolles-theorem',
    title: "2. Rolle's Theorem: f(a) = f(b) → horizontal tangent",
    description:
      'On the cubic over [0, 1.90], both endpoints sit at height 0.50 so the secant slope is 0. Slide x₀ to find where f′(c) = 0.',
    preset: 'cubic',
    a: 0,
    b: 1.8974,
    xProbe: 0.35,
  },
  {
    id: 'corner-breaks-mvt',
    title: '3. A sharp corner breaks the MVT',
    description:
      'For 1.6 − |x| on [−1.8, 1.8], the chord is flat (slope 0), yet every smooth point has slope +1 or −1. Differentiability on (a, b) is essential!',
    preset: 'corner',
    a: -1.8,
    b: 1.8,
    xProbe: -0.6,
  },
];

export function MeanValueTheoremViz() {
  const [preset, setPreset] = useState<MvtPresetId>('cubic');
  const [a, setA] = useState<number>(-2.2);
  const [b, setB] = useState<number>(2.0);
  const [xProbe, setXProbe] = useState<number>(-0.2);
  const [activePromptId, setActivePromptId] = useState<string>('');
  const [snapNotice, setSnapNotice] = useState<string | null>(null);
  const [dragging, setDragging] = useState<'a' | 'b' | 'probe' | null>(null);

  const svgRef = useRef<SVGSVGElement | null>(null);

  const transform = useMemo(
    () => createPlotTransform(MVT_VIEWPORT, SVG_WIDTH, SVG_HEIGHT),
    [],
  );

  const presetMeta = getMvtPreset(preset);
  const analysis = useMemo(
    () => analyzeMvt(preset, a, b, xProbe),
    [preset, a, b, xProbe],
  );

  const curvePoints = useMemo(() => sampleMvtCurve(preset, MVT_VIEWPORT, 280), [preset]);
  const curvePath = useMemo(
    () => buildPolylinePath(curvePoints, transform),
    [curvePoints, transform],
  );

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setPreset(prompt.preset);
    setA(prompt.a);
    setB(prompt.b);
    setXProbe(prompt.xProbe);
    setActivePromptId(prompt.id);
    setSnapNotice(null);
  };

  const handlePresetChange = (nextPreset: MvtPresetId) => {
    setPreset(nextPreset);
    setActivePromptId('');
    setSnapNotice(null);
    if (nextPreset === 'corner') {
      setA(-1.8);
      setB(1.8);
      setXProbe(-0.6);
    } else if (nextPreset === 'parabola') {
      setA(-1.6);
      setB(2.4);
      setXProbe(-0.4);
    } else if (nextPreset === 'sine') {
      setA(-2.0);
      setB(2.2);
      setXProbe(0.2);
    } else {
      setA(-2.2);
      setB(2.0);
      setXProbe(-0.2);
    }
  };

  const handleSnapToMvt = () => {
    if (analysis.mvtPoints.length === 0) {
      if (analysis.cornerBroken) {
        setXProbe(0);
        setSnapNotice(
          `No MVT point exists on (${formatNum(analysis.a)}, ${formatNum(analysis.b)}): the corner at x = 0 breaks differentiability, and f'(x) only equals +1 or −1 while the chord slope is ${formatNum(analysis.secantSlope)}.`,
        );
      } else {
        setSnapNotice('No MVT point found inside the open interval.');
      }
      return;
    }

    setSnapNotice(null);
    if (analysis.mvtPoints.length === 1) {
      setXProbe(analysis.mvtPoints[0]);
      return;
    }

    // If multiple MVT points exist, cycle if already close to one, else snap to nearest
    const alreadyIdx = analysis.mvtPoints.findIndex(
      (c) => Math.abs(c - analysis.xProbe) < 0.03,
    );
    if (alreadyIdx >= 0) {
      const nextIdx = (alreadyIdx + 1) % analysis.mvtPoints.length;
      setXProbe(analysis.mvtPoints[nextIdx]);
      return;
    }

    let nearest = analysis.mvtPoints[0];
    for (const c of analysis.mvtPoints) {
      if (Math.abs(c - analysis.xProbe) < Math.abs(nearest - analysis.xProbe)) {
        nearest = c;
      }
    }
    setXProbe(nearest);
  };

  const clientToWorldX = (clientX: number) => {
    const svg = svgRef.current;
    if (!svg) return 0;
    const rect = svg.getBoundingClientRect();
    const sx = ((clientX - rect.left) / rect.width) * SVG_WIDTH;
    return transform.toWorldX(sx);
  };

  const handlePointerDown =
    (which: 'a' | 'b' | 'probe') => (event: React.PointerEvent<SVGGElement>) => {
      event.stopPropagation();
      event.currentTarget.setPointerCapture(event.pointerId);
      setDragging(which);
      setSnapNotice(null);
      setActivePromptId('');
    };

  const handleSvgPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging) return;
    const wx = clientToWorldX(event.clientX);
    if (dragging === 'a') {
      const nextA = clamp(wx, MVT_VIEWPORT.xMin + 0.15, analysis.b - 0.35);
      setA(nextA);
      setXProbe((prev) => clamp(prev, nextA + 0.04, analysis.b - 0.04));
    } else if (dragging === 'b') {
      const nextB = clamp(wx, analysis.a + 0.35, MVT_VIEWPORT.xMax - 0.15);
      setB(nextB);
      setXProbe((prev) => clamp(prev, analysis.a + 0.04, nextB - 0.04));
    } else if (dragging === 'probe') {
      setXProbe(clamp(wx, analysis.a + 0.04, analysis.b - 0.04));
    }
  };

  const handleSvgPointerUp = () => setDragging(null);

  // Screen coordinates
  const aSx = transform.toScreenX(analysis.a);
  const bSx = transform.toScreenX(analysis.b);
  const faSy = transform.toScreenY(analysis.fa);
  const fbSy = transform.toScreenY(analysis.fb);
  const probeSx = transform.toScreenX(analysis.xProbe);
  const probeSy = transform.toScreenY(analysis.fProbe);
  const axisYSy = transform.toScreenY(0);

  // Extended secant line across viewport
  const secX1 = MVT_VIEWPORT.xMin;
  const secX2 = MVT_VIEWPORT.xMax;
  const secY1 = analysis.fa + analysis.secantSlope * (secX1 - analysis.a);
  const secY2 = analysis.fa + analysis.secantSlope * (secX2 - analysis.a);

  // Tangent segment centered at xProbe
  const tanHalfSpan = 1.55;
  const tanX1 = analysis.xProbe - tanHalfSpan;
  const tanX2 = analysis.xProbe + tanHalfSpan;
  const tanSlope = analysis.tangentSlope;
  const tanY1 = tanSlope !== null ? analysis.fProbe + tanSlope * (tanX1 - analysis.xProbe) : 0;
  const tanY2 = tanSlope !== null ? analysis.fProbe + tanSlope * (tanX2 - analysis.xProbe) : 0;

  // Avoid overlapping pill badges on x-axis when a and b are close
  const endpointsClose = bSx - aSx < 66;
  const aPillCx = endpointsClose ? aSx - 18 : aSx;
  const bPillCx = endpointsClose ? bSx + 18 : bSx;
  const probeLabelAbove = probeSy > 72;
  const probePillCy = probeLabelAbove ? probeSy - 26 : probeSy + 26;

  const tangentStrokeColor = analysis.isParallelMatch
    ? 'var(--math-area)'
    : 'var(--math-tangent)';

  const intuitionMessage = useMemo(() => {
    if (snapNotice) return snapNotice;
    if (analysis.cornerBroken) {
      return `The interval (${formatNum(analysis.a)}, ${formatNum(analysis.b)}) contains the sharp corner at x = 0. Because f'(x) jumps from +1 to −1, the secant slope ${formatNum(analysis.secantSlope)} is never attained!`;
    }
    if (analysis.isParallelMatch) {
      const rolleNote =
        Math.abs(analysis.secantSlope) < 0.04
          ? " (Rolle's special case: flat chord → horizontal tangent!)"
          : '';
      return `Parallel Match! At x₀ = ${formatNum(analysis.xProbe)}, the tangent slope ${formatNum(analysis.tangentSlope ?? 0)} matches the chord slope ${formatNum(analysis.secantSlope)}${rolleNote}.`;
    }
    return `Chord slope is ${formatNum(analysis.secantSlope)}, while the tangent at x₀ = ${formatNum(analysis.xProbe)} has slope ${formatNum(analysis.tangentSlope ?? 0)}. Slide x₀ until the lines turn parallel!`;
  }, [snapNotice, analysis]);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Choose MVT function preset">
            {MVT_PRESETS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`btn btn-sm ${preset === item.id ? 'is-selected' : ''}`}
                onClick={() => handlePresetChange(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={handleSnapToMvt}
            >
              {analysis.mvtPoints.length > 1
                ? 'Snap / Cycle MVT Point c'
                : 'Snap to MVT Point c'}
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                setPreset('cubic');
                setA(-2.2);
                setB(2.0);
                setXProbe(-0.2);
                setActivePromptId('');
                setSnapNotice(null);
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
            aria-label="Interactive Mean Value Theorem secant and tangent graph"
          >
            <PlotGrid transform={transform} xLabel="x" yLabel="y" />

            {/* Shaded [a, b] domain band */}
            <rect
              x={aSx}
              y={0}
              width={Math.max(0, bSx - aSx)}
              height={SVG_HEIGHT}
              fill="var(--math-delta-fill)"
            />

            {/* Interval boundary drop lines */}
            <line
              x1={aSx}
              y1={axisYSy}
              x2={aSx}
              y2={faSy}
              stroke="var(--math-delta-stroke)"
              strokeWidth={1.5}
              strokeDasharray="4 4"
            />
            <line
              x1={bSx}
              y1={axisYSy}
              x2={bSx}
              y2={fbSy}
              stroke="var(--math-delta-stroke)"
              strokeWidth={1.5}
              strokeDasharray="4 4"
            />

            {/* Highlighted [a, b] segment on x-axis */}
            <line
              x1={aSx}
              y1={axisYSy}
              x2={bSx}
              y2={axisYSy}
              stroke="var(--math-secant)"
              strokeWidth={4}
              strokeLinecap="round"
            />

            {/* Function curve */}
            <path
              d={curvePath}
              fill="none"
              stroke="var(--math-curve)"
              strokeWidth="var(--math-curve-width)"
              strokeLinecap="round"
              strokeLinejoin="round"
              style={{ filter: 'var(--math-glow)' }}
            />

            {/* Sharp corner cusp marker when active */}
            {preset === 'corner' && (
              <g>
                <circle
                  cx={transform.toScreenX(0)}
                  cy={transform.toScreenY(1.6)}
                  r={7}
                  fill="var(--math-canvas-bg)"
                  stroke="var(--math-tangent)"
                  strokeWidth={2.2}
                />
                <circle
                  cx={transform.toScreenX(0)}
                  cy={transform.toScreenY(1.6)}
                  r={2.5}
                  fill="var(--math-tangent)"
                />
              </g>
            )}

            {/* Extended faint secant line for easy visual parallelism check */}
            <line
              x1={transform.toScreenX(secX1)}
              y1={transform.toScreenY(secY1)}
              x2={transform.toScreenX(secX2)}
              y2={transform.toScreenY(secY2)}
              stroke="var(--math-secant)"
              strokeWidth={1.4}
              strokeDasharray="5 6"
              opacity={0.4}
            />

            {/* Secant chord between (a, f(a)) and (b, f(b)) */}
            <line
              x1={aSx}
              y1={faSy}
              x2={bSx}
              y2={fbSy}
              stroke="var(--math-secant)"
              strokeWidth={2.8}
              strokeDasharray="8 5"
            />

            {/* Vertical guide for xProbe */}
            <line
              x1={probeSx}
              y1={axisYSy}
              x2={probeSx}
              y2={probeSy}
              stroke={tangentStrokeColor}
              strokeWidth={1.4}
              strokeDasharray="3 4"
              opacity={0.75}
            />

            {/* Live tangent line at xProbe */}
            {tanSlope !== null && (
              <g>
                {analysis.isParallelMatch && (
                  <line
                    x1={transform.toScreenX(tanX1)}
                    y1={transform.toScreenY(tanY1)}
                    x2={transform.toScreenX(tanX2)}
                    y2={transform.toScreenY(tanY2)}
                    stroke="var(--math-area)"
                    strokeWidth={10}
                    strokeLinecap="round"
                    opacity={0.28}
                  />
                )}
                <line
                  x1={transform.toScreenX(tanX1)}
                  y1={transform.toScreenY(tanY1)}
                  x2={transform.toScreenX(tanX2)}
                  y2={transform.toScreenY(tanY2)}
                  stroke={tangentStrokeColor}
                  strokeWidth={analysis.isParallelMatch ? 3.4 : 2.6}
                  strokeLinecap="round"
                />
              </g>
            )}

            {/* Top status callout banner inside SVG */}
            {analysis.isParallelMatch && (
              <g>
                <rect
                  x={290}
                  y={16}
                  width={220}
                  height={30}
                  rx={8}
                  fill="var(--math-callout-bg)"
                  stroke="var(--math-area)"
                  strokeWidth={1.8}
                />
                <text
                  x={400}
                  y={35}
                  textAnchor="middle"
                  fontSize="13"
                  fontWeight="700"
                  fontFamily="var(--font-mono)"
                  fill="var(--math-area)"
                >
                  Parallel Match! (c ≈ {formatNum(analysis.xProbe)})
                </text>
              </g>
            )}

            {!analysis.isParallelMatch && analysis.tangentSlope === null && (
              <g>
                <rect
                  x={266}
                  y={16}
                  width={268}
                  height={30}
                  rx={8}
                  fill="var(--math-callout-bg)"
                  stroke="var(--math-tangent)"
                  strokeWidth={1.8}
                />
                <text
                  x={400}
                  y={35}
                  textAnchor="middle"
                  fontSize="12.5"
                  fontWeight="700"
                  fontFamily="var(--font-mono)"
                  fill="var(--math-tangent)"
                >
                  Corner at x = 0: f&apos;(0) undefined
                </text>
              </g>
            )}

            {/* Draggable endpoint a handle */}
            <g
              onPointerDown={handlePointerDown('a')}
              style={{ cursor: dragging === 'a' ? 'grabbing' : 'ew-resize' }}
              role="slider"
              aria-label="Drag left endpoint a"
              aria-valuenow={Number(analysis.a.toFixed(2))}
            >
              <circle cx={aSx} cy={faSy} r={20} fill="transparent" />
              <circle
                cx={aSx}
                cy={faSy}
                r={7.5}
                fill="var(--math-handle-q)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2.5}
              />
              <circle
                cx={aSx}
                cy={axisYSy}
                r={5}
                fill="var(--math-handle-q)"
                stroke="var(--math-handle-ring)"
                strokeWidth={1.5}
              />
              <rect
                x={aPillCx - 29}
                y={axisYSy + 12}
                width={58}
                height={20}
                rx={5}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={aPillCx}
                y={axisYSy + 26}
                textAnchor="middle"
                fontSize="11"
                fontWeight="700"
                fontFamily="var(--font-mono)"
                fill="var(--math-secant)"
              >
                a={formatNum(analysis.a, 1)}
              </text>
            </g>

            {/* Draggable endpoint b handle */}
            <g
              onPointerDown={handlePointerDown('b')}
              style={{ cursor: dragging === 'b' ? 'grabbing' : 'ew-resize' }}
              role="slider"
              aria-label="Drag right endpoint b"
              aria-valuenow={Number(analysis.b.toFixed(2))}
            >
              <circle cx={bSx} cy={fbSy} r={20} fill="transparent" />
              <circle
                cx={bSx}
                cy={fbSy}
                r={7.5}
                fill="var(--math-handle-q)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2.5}
              />
              <circle
                cx={bSx}
                cy={axisYSy}
                r={5}
                fill="var(--math-handle-q)"
                stroke="var(--math-handle-ring)"
                strokeWidth={1.5}
              />
              <rect
                x={bPillCx - 29}
                y={axisYSy + 12}
                width={58}
                height={20}
                rx={5}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={bPillCx}
                y={axisYSy + 26}
                textAnchor="middle"
                fontSize="11"
                fontWeight="700"
                fontFamily="var(--font-mono)"
                fill="var(--math-secant)"
              >
                b={formatNum(analysis.b, 1)}
              </text>
            </g>

            {/* Draggable tangent probe handle */}
            <g
              onPointerDown={handlePointerDown('probe')}
              style={{ cursor: dragging === 'probe' ? 'grabbing' : 'ew-resize' }}
              role="slider"
              aria-label="Drag tangent probe x0"
              aria-valuenow={Number(analysis.xProbe.toFixed(2))}
            >
              <circle cx={probeSx} cy={probeSy} r={22} fill="transparent" />
              <circle
                cx={probeSx}
                cy={probeSy}
                r={8.5}
                fill={tangentStrokeColor}
                stroke="var(--math-handle-ring)"
                strokeWidth={2.5}
              />
              <rect
                x={probeSx - 40}
                y={probePillCy - 10}
                width={80}
                height={20}
                rx={5}
                fill="var(--math-callout-bg)"
                stroke={tangentStrokeColor}
                strokeWidth={1.2}
              />
              <text
                x={probeSx}
                y={probePillCy + 4}
                textAnchor="middle"
                fontSize="11"
                fontWeight="700"
                fontFamily="var(--font-mono)"
                fill={tangentStrokeColor}
              >
                x₀={formatNum(analysis.xProbe)}
              </text>
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            <MathTex tex={presetMeta.tex} />
          </span>
          <span className="legend-item">
            <span
              className="legend-swatch"
              style={{
                background:
                  'repeating-linear-gradient(90deg, var(--math-secant) 0 6px, transparent 6px 10px)',
              }}
            />
            <span>Secant Chord</span>
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: tangentStrokeColor }} />
            <span>{analysis.isParallelMatch ? 'Parallel Tangent!' : 'Tangent Probe'}</span>
          </span>
        </div>

        <div className="viz-controls-row">
          <label className="control-field">
            <div className="control-label-row">
              <span>Left Endpoint a</span>
              <span className="mono-val">{formatNum(analysis.a)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={MVT_VIEWPORT.xMin + 0.15}
              max={analysis.b - 0.35}
              step={0.02}
              value={analysis.a}
              onChange={(e) => {
                const nextA = Number(e.target.value);
                setA(nextA);
                setXProbe((prev) => clamp(prev, nextA + 0.04, analysis.b - 0.04));
                setSnapNotice(null);
                setActivePromptId('');
              }}
            />
          </label>

          <label className="control-field">
            <div className="control-label-row">
              <span>Right Endpoint b</span>
              <span className="mono-val">{formatNum(analysis.b)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={analysis.a + 0.35}
              max={MVT_VIEWPORT.xMax - 0.15}
              step={0.02}
              value={analysis.b}
              onChange={(e) => {
                const nextB = Number(e.target.value);
                setB(nextB);
                setXProbe((prev) => clamp(prev, analysis.a + 0.04, nextB - 0.04));
                setSnapNotice(null);
                setActivePromptId('');
              }}
            />
          </label>

          <label className="control-field">
            <div className="control-label-row">
              <span>Tangent Probe x₀</span>
              <span className="mono-val">{formatNum(analysis.xProbe)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={analysis.a + 0.04}
              max={analysis.b - 0.04}
              step={0.01}
              value={analysis.xProbe}
              onChange={(e) => {
                setXProbe(Number(e.target.value));
                setSnapNotice(null);
                setActivePromptId('');
              }}
            />
          </label>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Average vs. Instantaneous Slope</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Secant slope</span>
            <MathTex
              tex={String.raw`m_{\text{sec}} = \frac{f(b)-f(a)}{b-a} = ${formatNum(analysis.secantSlope)}`}
            />
          </div>
          <div className="readout-row">
            <span>Tangent slope at x₀</span>
            <MathTex
              tex={
                analysis.tangentSlope === null
                  ? String.raw`f'(0)\ \text{undefined}`
                  : String.raw`f'(${formatNum(analysis.xProbe)}) = ${formatNum(analysis.tangentSlope)}`
              }
            />
          </div>
          <div className="readout-row">
            <span>Slope mismatch</span>
            <span
              className="mono-val"
              style={{
                color: analysis.isParallelMatch ? 'var(--math-area)' : 'var(--text-primary)',
                fontWeight: 700,
              }}
            >
              {analysis.slopeDiff === null
                ? 'undefined'
                : analysis.isParallelMatch
                  ? `${formatNum(analysis.slopeDiff, 3)} (Parallel!)`
                  : formatNum(analysis.slopeDiff, 3)}
            </span>
          </div>
          <div className="readout-row">
            <span>MVT solutions in (a, b)</span>
            <span className="mono-val">
              {analysis.mvtPoints.length === 0
                ? '0 (Corner breaks MVT)'
                : analysis.mvtPoints.map((c) => formatNum(c)).join(', ')}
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

export default MeanValueTheoremViz;
