import { useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { clamp, createPlotTransform, formatNum } from '../shared/plot';
import {
  computePolarAreaSummary,
  evaluatePolarAreaR,
  getPolarAreaPreset,
  POLAR_AREA_PRESETS,
  samplePolarAreaCurve,
  unwrapAngleInDomain,
  type PolarAreaPresetId,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;
// 1:1 world aspect ratio centered on [-3.2, 3.2] x [-2.8, 2.8]
const Y_SPAN = 5.6;
const X_SPAN = (Y_SPAN * SVG_WIDTH) / SVG_HEIGHT;
const BOUNDS = {
  xMin: -X_SPAN / 2,
  xMax: X_SPAN / 2,
  yMin: -2.8,
  yMax: 2.8,
};

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  preset: PolarAreaPresetId;
  alpha: number;
  beta: number;
  n: number;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'rose-single-petal',
    title: '1. Single petal of cos(2θ) on [−π/4, π/4]',
    description:
      'Because 2.4 cos(2θ) hits r = 0 at θ = −π/4 and θ = π/4, sweeping between those two tangent rays isolates exactly one rose petal of area 0.72π.',
    preset: 'rose-petal',
    alpha: -Math.PI / 4,
    beta: Math.PI / 4,
    n: 16,
  },
  {
    id: 'limacon-inner-loop',
    title: '2. Inner loop limits where r(θ) = 0',
    description:
      'Set 1 + 2 cos θ = 0 to find α = 2π/3 and β = 4π/3. Even though r < 0 here, squaring ½ r² Δθ keeps every sector area positive—and wedges reflect into the inner loop!',
    preset: 'limacon-loop',
    alpha: (2 * Math.PI) / 3,
    beta: (4 * Math.PI) / 3,
    n: 16,
  },
  {
    id: 'refine-wedges',
    title: '3. Refine wedges from n = 6 to n = 40',
    description:
      'Start at n = 6 coarse pie slices on the cardioid, then drag n toward 40. Watch jagged outer arcs hug the curve as Σ ½ r² Δθ converges to 2.94π ≈ 9.2363.',
    preset: 'cardioid',
    alpha: 0,
    beta: 2 * Math.PI,
    n: 6,
  },
];

function formatPiAngle(rad: number): string {
  const ratio = rad / Math.PI;
  if (Math.abs(ratio) < 0.015) return '0';
  if (Math.abs(ratio - 1) < 0.015) return 'π';
  if (Math.abs(ratio + 1) < 0.015) return '−π';
  if (Math.abs(ratio - 2) < 0.015) return '2π';
  if (Math.abs(ratio - 0.25) < 0.015) return 'π/4';
  if (Math.abs(ratio + 0.25) < 0.015) return '−π/4';
  if (Math.abs(ratio - 2 / 3) < 0.015) return '2π/3';
  if (Math.abs(ratio - 4 / 3) < 0.015) return '4π/3';
  return `${formatNum(ratio, 2)}π`;
}

export function PolarAreaWedgesViz() {
  const [preset, setPreset] = useState<PolarAreaPresetId>('cardioid');
  const [alpha, setAlpha] = useState<number>(0);
  const [beta, setBeta] = useState<number>(2 * Math.PI);
  const [n, setN] = useState<number>(14);
  const [dragging, setDragging] = useState<'alpha' | 'beta' | null>(null);
  const [hoveredWedge, setHoveredWedge] = useState<number | null>(null);
  const [activePromptId, setActivePromptId] = useState<string>('');

  const svgRef = useRef<SVGSVGElement | null>(null);
  const meta = getPolarAreaPreset(preset);

  const transform = useMemo(
    () => createPlotTransform(BOUNDS, SVG_WIDTH, SVG_HEIGHT),
    [],
  );

  const cx = transform.toScreenX(0);
  const cy = transform.toScreenY(0);
  const scale = SVG_HEIGHT / Y_SPAN; // equal in X and Y

  const ghostSamples = useMemo(
    () => samplePolarAreaCurve(preset, meta.domainMin, meta.domainMax, 360),
    [preset, meta.domainMin, meta.domainMax],
  );

  const sweptSamples = useMemo(
    () => samplePolarAreaCurve(preset, alpha, beta, 240),
    [preset, alpha, beta],
  );

  const buildScreenPath = (pts: Array<{ x: number; y: number }>) =>
    pts
      .map(
        (pt, idx) =>
          `${idx === 0 ? 'M' : 'L'} ${transform.toScreenX(pt.x).toFixed(2)} ${transform.toScreenY(pt.y).toFixed(2)}`,
      )
      .join(' ');

  const ghostPath = useMemo(() => buildScreenPath(ghostSamples), [ghostSamples, transform]);
  const sweptPath = useMemo(() => buildScreenPath(sweptSamples), [sweptSamples, transform]);

  const summary = useMemo(
    () => computePolarAreaSummary(preset, alpha, beta, n),
    [preset, alpha, beta, n],
  );

  const toSvgCoords = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { sx: 0, sy: 0 };
    const rect = svg.getBoundingClientRect();
    return {
      sx: clamp(((clientX - rect.left) / rect.width) * SVG_WIDTH, 0, SVG_WIDTH),
      sy: clamp(((clientY - rect.top) / rect.height) * SVG_HEIGHT, 0, SVG_HEIGHT),
    };
  };

  const handleHandlePointerDown =
    (which: 'alpha' | 'beta') => (event: React.PointerEvent<SVGGElement>) => {
      event.stopPropagation();
      event.currentTarget.setPointerCapture(event.pointerId);
      setDragging(which);
    };

  const handleSvgPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging) return;
    const { sx, sy } = toSvgCoords(event.clientX, event.clientY);
    const wx = transform.toWorldX(sx);
    const wy = transform.toWorldY(sy);
    if (Math.hypot(wx, wy) < 0.08) return;

    const rawAngle = Math.atan2(wy, wx);
    setActivePromptId('');

    if (dragging === 'alpha') {
      const nextAlpha = unwrapAngleInDomain(
        rawAngle,
        alpha,
        meta.domainMin,
        beta - 0.1,
      );
      setAlpha(clamp(nextAlpha, meta.domainMin, beta - 0.1));
    } else {
      const nextBeta = unwrapAngleInDomain(
        rawAngle,
        beta,
        alpha + 0.1,
        meta.domainMax,
      );
      setBeta(clamp(nextBeta, alpha + 0.1, meta.domainMax));
    }
  };

  const handleSvgPointerUp = () => {
    setDragging(null);
  };

  const selectPreset = (nextId: PolarAreaPresetId) => {
    const nextMeta = getPolarAreaPreset(nextId);
    setPreset(nextId);
    setAlpha(nextMeta.defaultAlpha);
    setBeta(nextMeta.defaultBeta);
    setHoveredWedge(null);
    setActivePromptId('');
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setPreset(prompt.preset);
    setAlpha(prompt.alpha);
    setBeta(prompt.beta);
    setN(prompt.n);
    setHoveredWedge(null);
    setActivePromptId(prompt.id);
  };

  // Handle positions along rays alpha (radius 2.25) and beta (radius 2.58)
  const alphaHandleR = 2.25;
  const betaHandleR = 2.58;
  const alphaHx = transform.toScreenX(alphaHandleR * Math.cos(alpha));
  const alphaHy = transform.toScreenY(alphaHandleR * Math.sin(alpha));
  const betaHx = transform.toScreenX(betaHandleR * Math.cos(beta));
  const betaHy = transform.toScreenY(betaHandleR * Math.sin(beta));

  const rAlpha = evaluatePolarAreaR(preset, alpha);
  const rBeta = evaluatePolarAreaR(preset, beta);
  const alphaCurvePt = {
    x: transform.toScreenX(rAlpha * Math.cos(alpha)),
    y: transform.toScreenY(rAlpha * Math.sin(alpha)),
  };
  const betaCurvePt = {
    x: transform.toScreenX(rBeta * Math.cos(beta)),
    y: transform.toScreenY(rBeta * Math.sin(beta)),
  };

  const activeWedge =
    hoveredWedge !== null
      ? summary.wedges.find((w) => w.index === hoveredWedge) ?? null
      : null;

  const intuitionText = useMemo(() => {
    if (activeWedge) {
      return `Wedge #${activeWedge.index}: at midpoint θ* = ${formatNum(activeWedge.thetaMid, 2)}, r(θ*) = ${formatNum(activeWedge.rMid, 2)}, so sector area is ½(${formatNum(activeWedge.rMid, 2)})²(${formatNum(summary.dTheta, 3)}) = ${formatNum(activeWedge.area, 4)}.`;
    }
    if (preset === 'limacon-loop') {
      return `Because sector area is ½ r² Δθ, negative r(θ) still produces positive area! The wedges reflect across the origin to tile the inner loop.`;
    }
    if (n <= 8) {
      return `With only n = ${n} wide pie wedges, circular arcs visibly protrude past and cut inside the curve. Increase n to shrink Δθ and hug the true boundary.`;
    }
    return `Each sector has area ½ r(θ*)² Δθ. With n = ${n} wedges, Σ = ${formatNum(summary.wedgeSum, 4)} tracks the exact integral ${formatNum(summary.exactIntegral, 4)}.`;
  }, [activeWedge, preset, n, summary]);

  const spokeAngles = useMemo(() => {
    const arr: number[] = [];
    for (let k = 0; k < 12; k++) arr.push((k * Math.PI) / 6);
    return arr;
  }, []);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Polar area presets">
            {POLAR_AREA_PRESETS.map((item) => (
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

          <div className="preset-pills">
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                setAlpha(meta.defaultAlpha);
                setBeta(meta.defaultBeta);
                setActivePromptId('');
              }}
            >
              Reset [α, β]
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
            onPointerLeave={() => setHoveredWedge(null)}
            role="img"
            aria-label="Polar area wedges approximation"
          >
            {/* Polar Grid: Spokes */}
            {spokeAngles.map((ang, idx) => {
              const isAxis = idx % 3 === 0;
              const len = isAxis ? 4.3 : 3.2;
              return (
                <line
                  key={`spoke-${idx}`}
                  x1={cx}
                  y1={cy}
                  x2={transform.toScreenX(len * Math.cos(ang))}
                  y2={transform.toScreenY(len * Math.sin(ang))}
                  stroke={isAxis ? 'var(--math-axis)' : 'var(--math-grid-major)'}
                  strokeWidth={isAxis ? 1.4 : 0.9}
                  strokeOpacity={isAxis ? 0.75 : 0.7}
                />
              );
            })}

            {/* Concentric polar circles */}
            {[1, 2, 3].map((rad) => (
              <g key={`circle-${rad}`}>
                <circle
                  cx={cx}
                  cy={cy}
                  r={rad * scale}
                  fill="none"
                  stroke="var(--math-grid-major)"
                  strokeWidth={1}
                />
                <text
                  x={cx + rad * scale + 5}
                  y={cy - 5}
                  fontSize="11"
                  fontFamily="var(--font-mono)"
                  fill="var(--math-axis-label)"
                >
                  {rad}
                </text>
              </g>
            ))}

            {/* Cardinal angle labels with backing pills */}
            {[
              { label: '0', x: cx + 3.05 * scale, y: cy + 16 },
              { label: 'π/2', x: cx + 18, y: cy - 2.58 * scale },
              { label: 'π', x: cx - 3.05 * scale, y: cy + 16 },
              { label: '3π/2', x: cx + 22, y: cy + 2.66 * scale },
            ].map((lbl) => (
              <text
                key={lbl.label}
                x={lbl.x}
                y={lbl.y}
                textAnchor="middle"
                fontSize="11"
                fontFamily="var(--font-mono)"
                fill="var(--math-axis-label)"
              >
                {lbl.label}
              </text>
            ))}

            {/* Polar circular sector wedges */}
            {summary.wedges.map((w) => {
              const radPx = w.absR * scale;
              if (radPx < 0.8) return null;
              const offset = w.reflected ? Math.PI : 0;
              const a0 = w.thetaStart + offset;
              const a1 = w.thetaEnd + offset;
              const x0 = cx + radPx * Math.cos(a0);
              const y0 = cy - radPx * Math.sin(a0);
              const x1 = cx + radPx * Math.cos(a1);
              const y1 = cy - radPx * Math.sin(a1);
              const largeArc = a1 - a0 > Math.PI ? 1 : 0;
              const pathD = `M ${cx.toFixed(2)} ${cy.toFixed(2)} L ${x0.toFixed(2)} ${y0.toFixed(2)} A ${radPx.toFixed(2)} ${radPx.toFixed(2)} 0 ${largeArc} 0 ${x1.toFixed(2)} ${y1.toFixed(2)} Z`;
              const isHovered = hoveredWedge === w.index;

              return (
                <path
                  key={`wedge-${w.index}`}
                  d={pathD}
                  fill="var(--math-area)"
                  fillOpacity={isHovered ? 0.44 : 0.24}
                  stroke="var(--math-delta-stroke)"
                  strokeWidth={isHovered ? 2 : 1.15}
                  onPointerEnter={() => setHoveredWedge(w.index)}
                  style={{ cursor: 'pointer' }}
                />
              );
            })}

            {/* Full ghost curve */}
            <path
              d={ghostPath}
              fill="none"
              stroke="var(--text-muted)"
              strokeOpacity={0.38}
              strokeWidth={1.8}
              strokeDasharray="4 4"
            />

            {/* Swept polar curve over [alpha, beta] */}
            <path
              d={sweptPath}
              fill="none"
              stroke="var(--math-curve)"
              strokeWidth={2.9}
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {/* Boundary rays alpha and beta */}
            <line
              x1={cx}
              y1={cy}
              x2={alphaHx}
              y2={alphaHy}
              stroke="var(--math-handle-p)"
              strokeWidth={1.8}
              strokeDasharray="5 4"
            />
            <line
              x1={cx}
              y1={cy}
              x2={betaHx}
              y2={betaHy}
              stroke="var(--math-handle-q)"
              strokeWidth={1.8}
              strokeDasharray="5 4"
            />

            {/* Curve intersection dots */}
            <circle cx={alphaCurvePt.x} cy={alphaCurvePt.y} r={4} fill="var(--math-handle-p)" />
            <circle cx={betaCurvePt.x} cy={betaCurvePt.y} r={4} fill="var(--math-handle-q)" />

            {/* Draggable handle alpha */}
            <g
              onPointerDown={handleHandlePointerDown('alpha')}
              style={{ cursor: 'grab' }}
            >
              <circle
                cx={alphaHx}
                cy={alphaHy}
                r={11}
                fill="var(--math-handle-p)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2.2}
              />
              <text
                x={alphaHx}
                y={alphaHy + 4}
                textAnchor="middle"
                fontSize="11.5"
                fontWeight="700"
                fontFamily="var(--font-mono)"
                fill="var(--math-handle-label)"
              >
                α
              </text>
            </g>

            {/* Draggable handle beta */}
            <g
              onPointerDown={handleHandlePointerDown('beta')}
              style={{ cursor: 'grab' }}
            >
              <circle
                cx={betaHx}
                cy={betaHy}
                r={11}
                fill="var(--math-handle-q)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2.2}
              />
              <text
                x={betaHx}
                y={betaHy + 4}
                textAnchor="middle"
                fontSize="11.5"
                fontWeight="700"
                fontFamily="var(--font-mono)"
                fill="var(--math-handle-label)"
              >
                β
              </text>
            </g>

            {/* Top-left angle bounds badge */}
            <g>
              <rect
                x={16}
                y={14}
                width={236}
                height={32}
                rx={8}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={28}
                y={34}
                fontSize="11.5"
                fontFamily="var(--font-mono)"
                fontWeight="600"
                fill="var(--text-primary)"
              >
                {`[α, β] = [${formatPiAngle(alpha)}, ${formatPiAngle(beta)}]`}
              </text>
            </g>

            {/* Top-right Riemann vs Exact comparison badge */}
            <g>
              <rect
                x={534}
                y={14}
                width={250}
                height={52}
                rx={8}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={548}
                y={34}
                fontSize="11.5"
                fontFamily="var(--font-mono)"
                fontWeight="600"
                fill="var(--math-area)"
              >
                {`Wedges (n=${n}): ${formatNum(summary.wedgeSum, 4)}`}
              </text>
              <text
                x={548}
                y={54}
                fontSize="11.5"
                fontFamily="var(--font-mono)"
                fontWeight="600"
                fill="var(--math-curve)"
              >
                {`Exact ½∫r²dθ: ${formatNum(summary.exactIntegral, 4)}`}
              </text>
            </g>

            {/* Optional bottom-left hovered wedge inspector pill */}
            {activeWedge && (
              <g>
                <rect
                  x={16}
                  y={502}
                  width={388}
                  height={32}
                  rx={8}
                  fill="var(--math-callout-bg)"
                  stroke="var(--math-callout-border)"
                  strokeWidth={1}
                />
                <text
                  x={28}
                  y={522}
                  fontSize="11.5"
                  fontFamily="var(--font-mono)"
                  fontWeight="600"
                  fill="var(--text-primary)"
                >
                  {`Wedge #${activeWedge.index}: r(θ*) = ${formatNum(activeWedge.rMid, 2)}, Area = ${formatNum(activeWedge.area, 4)}`}
                </text>
              </g>
            )}
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            <MathTex tex={meta.formulaTex} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-area)' }} />
            <span>
              Sector wedges <MathTex tex={String.raw`\frac{1}{2}r(\theta_i^*)^2\Delta\theta`} />
            </span>
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-handle-p)' }} />
            <span>
              Start <MathTex tex="\alpha" />
            </span>
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-handle-q)' }} />
            <span>
              End <MathTex tex="\beta" />
            </span>
          </span>
        </div>

        <div className="viz-controls-row">
          <label className="control-field">
            <div className="control-label-row">
              <span>Wedges n</span>
              <span className="mono-val">n = {n}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={4}
              max={48}
              step={1}
              value={n}
              onChange={(e) => {
                setN(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </label>

          <label className="control-field">
            <div className="control-label-row">
              <span>Start angle α</span>
              <span className="mono-val">{formatPiAngle(alpha)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={meta.domainMin}
              max={Number((beta - 0.1).toFixed(2))}
              step={0.02}
              value={alpha}
              onChange={(e) => {
                setAlpha(clamp(Number(e.target.value), meta.domainMin, beta - 0.1));
                setActivePromptId('');
              }}
            />
          </label>

          <label className="control-field">
            <div className="control-label-row">
              <span>End angle β</span>
              <span className="mono-val">{formatPiAngle(beta)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={Number((alpha + 0.1).toFixed(2))}
              max={meta.domainMax}
              step={0.02}
              value={beta}
              onChange={(e) => {
                setBeta(clamp(Number(e.target.value), alpha + 0.1, meta.domainMax));
                setActivePromptId('');
              }}
            />
          </label>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Polar Area Pie Wedges</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Exact polar integral</span>
            <MathTex
              tex={String.raw`\frac{1}{2}\int_{${formatPiAngle(alpha)}}^{${formatPiAngle(beta)}} r(\theta)^2\,d\theta = ${formatNum(summary.exactIntegral, 4)}`}
            />
          </div>
          <div className="readout-row">
            <span>Wedge Riemann sum</span>
            <MathTex
              tex={String.raw`\sum_{i=1}^{${n}} \frac{1}{2}r(\theta_i^*)^2\Delta\theta = ${formatNum(summary.wedgeSum, 4)}`}
            />
          </div>
          <div className="readout-row">
            <span>Angular step</span>
            <MathTex tex={String.raw`\Delta\theta = ${formatNum(summary.dTheta, 4)}\text{ rad}`} />
          </div>
          <div className="readout-row">
            <span>Approximation gap</span>
            <span className="mono-val">{formatNum(summary.error, 4)}</span>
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

export default PolarAreaWedgesViz;
