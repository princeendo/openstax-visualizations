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
  buildFactoredCubicTex,
  clusterRoots,
  evaluateGrowthFamily,
  evaluateGrowthRace,
  FAMILIES_BOUNDS,
  GROWTH_FAMILIES,
  sampleCubicPolynomial,
  sampleGrowthFamily,
  type FamiliesMode,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;
const ROOT_MIN = -3.2;
const ROOT_MAX = 3.2;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  mode: FamiliesMode;
  roots?: [number, number, number];
  c?: number;
  xProbe?: number;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'distinct-roots',
    title: '1. Three distinct crossings',
    description:
      'When r₁, r₂, r₃ are all different (multiplicity 1), the cubic cuts cleanly across the x-axis at all three roots.',
    mode: 'roots',
    roots: [-2, 0, 1.5],
    c: 0.4,
  },
  {
    id: 'double-bounce',
    title: '2. Merge two roots to create a bounce',
    description:
      'When r₁ = r₂ = −1, the factor (x + 1)² is always ≥ 0 nearby—so the curve kisses the x-axis and bounces back! Drag a root away to split it.',
    mode: 'roots',
    roots: [-1, -1, 1.8],
    c: 0.35,
  },
  {
    id: 'growth-race',
    title: '3. Where does the cubic overtake the rational curve?',
    description:
      'Start at x = 0.45 and drag toward 1. Watch where x³ passes the rational function 1/(1 + x²). Then watch what happens to the power curves at x = 1.',
    mode: 'growth',
    xProbe: 0.45,
  },
];

const ROOT_COLORS = [
  'var(--math-handle-p)',
  'var(--math-handle-q)',
  'var(--math-area)',
] as const;

export function FunctionFamiliesViz() {
  const [mode, setMode] = useState<FamiliesMode>('roots');
  const [roots, setRoots] = useState<[number, number, number]>([-2, 0, 1.5]);
  const [coeffC, setCoeffC] = useState<number>(0.4);
  const [xProbe, setXProbe] = useState<number>(0.45);
  const [activePromptId, setActivePromptId] = useState<string>('distinct-roots');
  const [draggingRootIdx, setDraggingRootIdx] = useState<number | null>(null);
  const [draggingProbe, setDraggingProbe] = useState<boolean>(false);

  const svgRef = useRef<SVGSVGElement | null>(null);

  const transform = useMemo(
    () => createPlotTransform(FAMILIES_BOUNDS, SVG_WIDTH, SVG_HEIGHT),
    [],
  );

  const cubicPath = useMemo(() => {
    const pts = sampleCubicPolynomial(roots, coeffC, FAMILIES_BOUNDS, 200);
    return buildPolylinePath(pts, transform);
  }, [roots, coeffC, transform]);

  const clusters = useMemo(() => clusterRoots(roots), [roots]);
  const factoredTex = useMemo(
    () => buildFactoredCubicTex(roots, coeffC),
    [roots, coeffC],
  );

  const growthPaths = useMemo(
    () =>
      GROWTH_FAMILIES.map((fam) => ({
        ...fam,
        path: buildPolylinePath(
          sampleGrowthFamily(fam.id, FAMILIES_BOUNDS, 180),
          transform,
        ),
      })),
    [transform],
  );

  const growthRankings = useMemo(
    () => evaluateGrowthRace(xProbe),
    [xProbe],
  );

  const clientToWorldX = (clientX: number): number => {
    const svg = svgRef.current;
    if (!svg) return 0;
    const rect = svg.getBoundingClientRect();
    const sx = clamp(((clientX - rect.left) / rect.width) * SVG_WIDTH, 0, SVG_WIDTH);
    return transform.toWorldX(sx);
  };

  const updateRootWithSnap = (idx: number, rawX: number) => {
    let next = clamp(rawX, ROOT_MIN, ROOT_MAX);
    // Magnetically snap to another root so students can intentionally merge multiplicities
    for (let j = 0; j < 3; j++) {
      if (j !== idx && Math.abs(next - roots[j]) < 0.09) {
        next = roots[j];
        break;
      }
    }
    if (Math.abs(next) < 0.05 && roots.every((r, j) => j === idx || Math.abs(r) > 0.05)) {
      next = 0;
    }
    setRoots((prev) => {
      const copy: [number, number, number] = [...prev];
      copy[idx] = next;
      return copy;
    });
  };

  const updateProbeWithSnap = (rawX: number) => {
    let next = clamp(rawX, ROOT_MIN, ROOT_MAX);
    for (const landmark of [-1, 0, 1]) {
      if (Math.abs(next - landmark) < 0.05) {
        next = landmark;
        break;
      }
    }
    setXProbe(next);
  };

  const handleRootPointerDown =
    (idx: number) => (event: React.PointerEvent<SVGGElement>) => {
      event.stopPropagation();
      event.currentTarget.setPointerCapture(event.pointerId);
      setDraggingRootIdx(idx);
    };

  const handleSvgPointerDown = (event: React.PointerEvent<SVGSVGElement>) => {
    if (mode !== 'growth') return;
    event.currentTarget.setPointerCapture(event.pointerId);
    setDraggingProbe(true);
    updateProbeWithSnap(clientToWorldX(event.clientX));
  };

  const handleSvgPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (mode === 'roots' && draggingRootIdx !== null) {
      updateRootWithSnap(draggingRootIdx, clientToWorldX(event.clientX));
    } else if (mode === 'growth' && draggingProbe) {
      updateProbeWithSnap(clientToWorldX(event.clientX));
    }
  };

  const handleSvgPointerUp = () => {
    setDraggingRootIdx(null);
    setDraggingProbe(false);
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setMode(prompt.mode);
    if (prompt.roots) setRoots(prompt.roots);
    if (prompt.c !== undefined) setCoeffC(prompt.c);
    if (prompt.xProbe !== undefined) setXProbe(prompt.xProbe);
    setActivePromptId(prompt.id);
  };

  const axisYScreen = transform.toScreenY(0);

  const intuitionMessage = useMemo(() => {
    if (mode === 'roots') {
      const triple = clusters.find((cl) => cl.multiplicity === 3);
      if (triple) {
        return `All 3 roots merged at x = ${formatNum(triple.x)} (multiplicity 3)! Notice the flat horizontal inflection shelf as the cubic crosses the axis.`;
      }
      const dbl = clusters.find((cl) => cl.multiplicity === 2);
      if (dbl) {
        return `Double root at x = ${formatNum(dbl.x)}: the squared factor (x ${dbl.x >= 0 ? `− ${formatNum(dbl.x)}` : `+ ${formatNum(Math.abs(dbl.x))}`})² never changes sign, so the graph bounces off the x-axis.`;
      }
      if (Math.abs(coeffC) < 0.05) {
        return 'Leading coefficient c ≈ 0 flattens the polynomial into the zero function p(x) = 0.';
      }
      return 'Drag any root r₁, r₂, or r₃ along the x-axis. Slide two roots together until they snap to see a crossing turn into a tangent bounce.';
    }

    const leader = growthRankings[0];
    const leaders = growthRankings.filter((row) => row.absY === leader.absY);
    const rank = leaders.length === 1
      ? `${leader.label} leads by magnitude.`
      : `${leaders.map((row) => row.label).join(', ')} tie for the lead by magnitude.`;
    const cubicIndex = growthRankings.findIndex((row) => row.id === 'cubic');
    const rationalIndex = growthRankings.findIndex((row) => row.id === 'rational');
    if (growthRankings[cubicIndex].absY === growthRankings[rationalIndex].absY) {
      return `${rank} The cubic and the rational function have the same magnitude here.`;
    }
    return `${rank} The cubic has ${cubicIndex < rationalIndex ? 'greater' : 'smaller'} magnitude than the rational function 1/(1 + x²).`;
  }, [mode, clusters, coeffC, growthRankings]);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Choose exploration mode">
            <button
              type="button"
              className={`btn btn-sm ${mode === 'roots' ? 'is-selected' : ''}`}
              onClick={() => setMode('roots')}
            >
              Polynomial Root Sculptor
            </button>
            <button
              type="button"
              className={`btn btn-sm ${mode === 'growth' ? 'is-selected' : ''}`}
              onClick={() => setMode('growth')}
            >
              Function Family Growth Race
            </button>
          </div>

          <button
            type="button"
            className="btn btn-sm"
            onClick={() => {
              if (mode === 'roots') {
                setRoots([-2, 0, 1.5]);
                setCoeffC(0.4);
              } else {
                setXProbe(0.45);
              }
            }}
          >
            Reset
          </button>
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
            style={{
              cursor:
                mode === 'growth'
                  ? draggingProbe
                    ? 'grabbing'
                    : 'crosshair'
                  : 'default',
            }}
            aria-label={
              mode === 'roots'
                ? 'Interactive cubic polynomial root sculptor'
                : 'Interactive function family growth race'
            }
          >
            <PlotGrid transform={transform} xLabel="x" yLabel="y" />

            {mode === 'roots' ? (
              <g>
                {/* Cubic curve */}
                <path
                  d={cubicPath}
                  fill="none"
                  stroke="var(--math-curve)"
                  strokeWidth="var(--math-curve-width)"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  style={{ filter: 'var(--math-glow)' }}
                />

                {/* Multiplicity callout rings & labels */}
                {clusters.map((cl, idx) => {
                  const cx = transform.toScreenX(cl.x);
                  if (cl.multiplicity === 1) return null;
                  const ringColor =
                    cl.multiplicity === 2
                      ? 'var(--math-tangent)'
                      : 'var(--math-secant)';
                  const badgeText =
                    cl.multiplicity === 2
                      ? 'double root: bounce'
                      : 'triple root: inflect';
                  return (
                    <g key={`cluster-${idx}`}>
                      <circle
                        cx={cx}
                        cy={axisYScreen}
                        r={16}
                        fill="none"
                        stroke={ringColor}
                        strokeWidth={2}
                        strokeDasharray="4 3"
                      />
                      <rect
                        x={clamp(cx - 66, 8, SVG_WIDTH - 140)}
                        y={axisYScreen - 46}
                        width={132}
                        height={21}
                        rx={5}
                        fill="var(--math-callout-bg)"
                        stroke={ringColor}
                        strokeWidth={1.2}
                      />
                      <text
                        x={clamp(cx, 74, SVG_WIDTH - 74)}
                        y={axisYScreen - 32}
                        textAnchor="middle"
                        fontSize="11"
                        fontWeight="700"
                        fill={ringColor}
                        fontFamily="var(--font-mono)"
                      >
                        {badgeText}
                      </text>
                    </g>
                  );
                })}

                {/* Three draggable root handles on the x-axis */}
                {roots.map((rootVal, idx) => {
                  const rx = transform.toScreenX(rootVal);
                  const mergedCount = roots.filter(
                    (other) => Math.abs(other - rootVal) < 0.04,
                  ).length;
                  const labelOffsetY = mergedCount > 1 ? 18 + idx * 19 : 18;
                  return (
                    <g
                      key={`root-${idx}`}
                      onPointerDown={handleRootPointerDown(idx)}
                      style={{
                        cursor: draggingRootIdx === idx ? 'grabbing' : 'grab',
                      }}
                      role="slider"
                      aria-label={`Drag root r${idx + 1} along the x-axis`}
                      aria-valuenow={Number(rootVal.toFixed(2))}
                    >
                      <circle cx={rx} cy={axisYScreen} r={20} fill="transparent" />
                      <circle
                        cx={rx}
                        cy={axisYScreen}
                        r={8.5}
                        fill={ROOT_COLORS[idx]}
                        stroke="var(--math-handle-ring)"
                        strokeWidth={2.4}
                      />
                      <rect
                        x={clamp(rx - 22, 8, SVG_WIDTH - 52)}
                        y={axisYScreen + labelOffsetY}
                        width={44}
                        height={18}
                        rx={4}
                        fill="var(--math-callout-bg)"
                        stroke="var(--math-callout-border)"
                        strokeWidth={1}
                      />
                      <text
                        x={clamp(rx, 30, SVG_WIDTH - 30)}
                        y={axisYScreen + labelOffsetY + 12.5}
                        textAnchor="middle"
                        fontSize="11"
                        fontWeight="700"
                        fill={ROOT_COLORS[idx]}
                        fontFamily="var(--font-mono)"
                      >
                        r{idx + 1}
                      </text>
                    </g>
                  );
                })}
              </g>
            ) : (
              <g>
                {/* Reference lines at |x| = 1 where power families cross */}
                {[-1, 1].map((landmark) => (
                  <line
                    key={`mark-${landmark}`}
                    x1={transform.toScreenX(landmark)}
                    y1={0}
                    x2={transform.toScreenX(landmark)}
                    y2={SVG_HEIGHT}
                    stroke="var(--math-delta-stroke)"
                    strokeWidth={1.3}
                    strokeDasharray="4 5"
                    opacity={0.75}
                  />
                ))}

                {/* 5 growth family curves */}
                {growthPaths.map((fam) => (
                  <path
                    key={fam.id}
                    d={fam.path}
                    fill="none"
                    stroke={fam.strokeVar}
                    strokeWidth={fam.id === 'cubic' ? 2.8 : 2.3}
                    strokeDasharray={fam.dashed ? '6 4' : undefined}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    opacity={0.92}
                  />
                ))}

                {/* Draggable vertical probe line */}
                <line
                  x1={transform.toScreenX(xProbe)}
                  y1={0}
                  x2={transform.toScreenX(xProbe)}
                  y2={SVG_HEIGHT}
                  stroke="var(--text-primary)"
                  strokeWidth={1.8}
                  strokeDasharray="5 4"
                  opacity={0.65}
                />

                {/* Intersection dots on each family at xProbe */}
                {GROWTH_FAMILIES.map((fam) => {
                  const yVal = evaluateGrowthFamily(fam.id, xProbe);
                  const sy = transform.toScreenY(yVal);
                  if (sy < -12 || sy > SVG_HEIGHT + 12) return null;
                  const isLeader = growthRankings[0].absY === Math.abs(yVal);
                  return (
                    <circle
                      key={`dot-${fam.id}`}
                      cx={transform.toScreenX(xProbe)}
                      cy={sy}
                      r={isLeader ? 7.5 : 5.5}
                      fill={fam.strokeVar}
                      stroke="var(--math-handle-ring)"
                      strokeWidth={isLeader ? 2.5 : 1.8}
                    />
                  );
                })}

                {/* Probe handle on x-axis */}
                <g
                  role="slider"
                  aria-label="Drag growth race probe x"
                  aria-valuenow={Number(xProbe.toFixed(2))}
                >
                  <circle
                    cx={transform.toScreenX(xProbe)}
                    cy={axisYScreen}
                    r={18}
                    fill="transparent"
                  />
                  <circle
                    cx={transform.toScreenX(xProbe)}
                    cy={axisYScreen}
                    r={8}
                    fill="var(--math-handle-p)"
                    stroke="var(--math-handle-ring)"
                    strokeWidth={2.4}
                  />
                  <rect
                    x={clamp(transform.toScreenX(xProbe) - 34, 8, SVG_WIDTH - 76)}
                    y={axisYScreen + 14}
                    width={68}
                    height={20}
                    rx={5}
                    fill="var(--math-callout-bg)"
                    stroke="var(--math-callout-border)"
                    strokeWidth={1}
                  />
                  <text
                    x={clamp(transform.toScreenX(xProbe), 42, SVG_WIDTH - 42)}
                    y={axisYScreen + 28}
                    textAnchor="middle"
                    fontSize="11.5"
                    fontWeight="700"
                    fill="var(--text-primary)"
                    fontFamily="var(--font-mono)"
                  >
                    x = {formatNum(xProbe)}
                  </text>
                </g>
              </g>
            )}
          </svg>
        </div>

        <div className="viz-legend">
          {mode === 'roots' ? (
            <>
              <span className="legend-item">
                <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
                <MathTex tex={String.raw`p(x) = c(x - r_1)(x - r_2)(x - r_3)`} />
              </span>
              <span className="legend-item">
                <span className="legend-swatch" style={{ background: 'var(--math-tangent)' }} />
                Double root (bounce)
              </span>
              <span className="legend-item">
                <span className="legend-swatch" style={{ background: 'var(--math-secant)' }} />
                Triple root (inflect)
              </span>
            </>
          ) : (
            GROWTH_FAMILIES.map((fam) => (
              <span key={fam.id} className="legend-item">
                <span
                  className="legend-swatch"
                  style={{
                    background: fam.dashed
                      ? `repeating-linear-gradient(90deg, ${fam.strokeVar} 0 4px, transparent 4px 7px)`
                      : fam.strokeVar,
                  }}
                />
                <MathTex tex={fam.formulaTex} />
              </span>
            ))
          )}
        </div>

        {mode === 'roots' ? (
          <div
            className="viz-controls-row"
            style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(165px, 1fr))' }}
          >
            {roots.map((val, idx) => (
              <label key={`slider-r-${idx}`} className="control-field">
                <div className="control-label-row">
                  <span>Root r{idx + 1}</span>
                  <span className="mono-val">{formatNum(val)}</span>
                </div>
                <input
                  className="range-slider"
                  type="range"
                  min={ROOT_MIN}
                  max={ROOT_MAX}
                  step={0.05}
                  value={val}
                  onChange={(e) => updateRootWithSnap(idx, Number(e.target.value))}
                />
              </label>
            ))}

            <label className="control-field">
              <div className="control-label-row">
                <span>Leading scale c</span>
                <span className="mono-val">{formatNum(coeffC)}</span>
              </div>
              <input
                className="range-slider"
                type="range"
                min={-1}
                max={1}
                step={0.05}
                value={coeffC}
                onChange={(e) => setCoeffC(Number(e.target.value))}
              />
            </label>
          </div>
        ) : (
          <div className="viz-controls-row" style={{ gridTemplateColumns: '1fr' }}>
            <label className="control-field">
              <div className="control-label-row">
                <span>Probe Input x</span>
                <span className="mono-val">{formatNum(xProbe)}</span>
              </div>
              <input
                className="range-slider"
                type="range"
                min={ROOT_MIN}
                max={ROOT_MAX}
                step={0.05}
                value={xProbe}
                onChange={(e) => updateProbeWithSnap(Number(e.target.value))}
              />
            </label>
          </div>
        )}
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">
            {mode === 'roots'
              ? 'How Multiplicities Sculpt Roots'
              : 'Who Wins the Growth Race?'}
          </h2>
        </div>

        {mode === 'roots' ? (
          <div className="math-readout-box">
            <div className="readout-row">
              <span>Factored form</span>
              <MathTex tex={factoredTex} />
            </div>
            {clusters.map((cl, idx) => (
              <div key={`cl-row-${idx}`} className="readout-row">
                <span>Root at x = {formatNum(cl.x)}</span>
                <span className="mono-val">
                  mult {cl.multiplicity} ({cl.behavior})
                </span>
              </div>
            ))}
          </div>
        ) : (
          <div className="math-readout-box">
            <div className="readout-row">
              <span>Magnitude ranking at x = {formatNum(xProbe)}</span>
              <span className="mono-val">y(x)</span>
            </div>
            {growthRankings.map((row) => (
              <div key={row.id} className="readout-row">
                <span>
                  #{growthRankings.findIndex((entry) => entry.absY === row.absY) + 1} {row.label}
                </span>
                <span className="mono-val">{formatNum(row.y, 3)}</span>
              </div>
            ))}
          </div>
        )}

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

export default FunctionFamiliesViz;
