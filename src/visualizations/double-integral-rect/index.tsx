import { useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { Axes3D } from '../shared/Axes3D';
import { clamp, formatNum } from '../shared/plot';
import {
  build3DPolylinePath,
  project3D,
  type Vec3,
} from '../shared/projection3d';
import { useOrbitCamera } from '../shared/useOrbitCamera';
import {
  computeRectRiemann,
  evaluateRectSurface,
  exactXSliceIntegral,
  exactYSliceIntegral,
  getRectPreset,
  projectRiemannPillars,
  RECT_DOMAIN_MAX,
  RECT_DOMAIN_MIN,
  RECT_PRESETS,
  type FubiniSliceMode,
  type RectPresetId,
  type SampleRule,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  preset: RectPresetId;
  m: number;
  n: number;
  rule: SampleRule;
  sliceMode: FubiniSliceMode;
  sliceIdx: number;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'refine-grid',
    title: '1. Refining 2×2 to 8×8 shrinks stair-step error',
    description:
      'Start at 2×2 on the Paraboloid Dome where flat pillar tops noticeably overshoot and undershoot the curved wireframe. Slide m and n to 8 to watch Σ f ΔA lock onto 16.875.',
    preset: 'paraboloid-dome',
    m: 2,
    n: 2,
    rule: 'midpoint',
    sliceMode: 'none',
    sliceIdx: 0,
  },
  {
    id: 'midpoint-cancellation',
    title: '2. Midpoint beats corners via cell cancellation',
    description:
      'On the Tilted Plane at Lower-Left, every box sits below its slanted roof (large error). Switch to Midpoint: overshoot and undershoot cancel inside every cell for 0.0000 error!',
    preset: 'tilted-plane',
    m: 3,
    n: 3,
    rule: 'lower-left',
    sliceMode: 'none',
    sliceIdx: 1,
  },
  {
    id: 'fubini-slices',
    title: '3. x-Slices vs y-Slices sum to identical volume (Fubini)',
    description:
      'Inspect an x-Slice Ribbon across Wavy Roof, then switch to y-Slice Ribbon. Individual slices have totally different cross-sections, yet Σ_i (Σ_j f Δy) Δx = Σ_j (Σ_i f Δx) Δy.',
    preset: 'wavy-roof',
    m: 6,
    n: 6,
    rule: 'midpoint',
    sliceMode: 'x-slice',
    sliceIdx: 4,
  },
];

export function DoubleIntegralRectViz() {
  const [preset, setPreset] = useState<RectPresetId>('paraboloid-dome');
  const [m, setM] = useState<number>(4);
  const [n, setN] = useState<number>(4);
  const [rule, setRule] = useState<SampleRule>('midpoint');
  const [sliceMode, setSliceMode] = useState<FubiniSliceMode>('x-slice');
  const [sliceIdx, setSliceIdx] = useState<number>(2);
  const [activePromptId, setActivePromptId] = useState<string>('');

  const pointerStartRef = useRef<{ x: number; y: number } | null>(null);

  const { yaw, pitch, resetView, isOrbiting, orbitHandlers } = useOrbitCamera({
    yaw: 0.72,
    pitch: 0.46,
  });

  const camera = useMemo(
    () => ({
      yaw,
      pitch,
      scale: 73,
      cx: 395,
      cy: 358,
      distance: 18,
    }),
    [yaw, pitch],
  );

  const presetMeta = getRectPreset(preset);
  const maxSliceIdx = sliceMode === 'y-slice' ? n - 1 : m - 1;
  const activeSliceIdx = clamp(sliceIdx, 0, Math.max(0, maxSliceIdx));

  const summary = useMemo(
    () => computeRectRiemann(preset, m, n, rule),
    [preset, m, n, rule],
  );

  const projectedPillars = useMemo(
    () => projectRiemannPillars(summary.pillars, camera),
    [summary.pillars, camera],
  );

  const domainOutlinePath = useMemo(() => {
    const corners: Vec3[] = [
      { x: RECT_DOMAIN_MIN, y: RECT_DOMAIN_MIN, z: 0 },
      { x: RECT_DOMAIN_MAX, y: RECT_DOMAIN_MIN, z: 0 },
      { x: RECT_DOMAIN_MAX, y: RECT_DOMAIN_MAX, z: 0 },
      { x: RECT_DOMAIN_MIN, y: RECT_DOMAIN_MAX, z: 0 },
      { x: RECT_DOMAIN_MIN, y: RECT_DOMAIN_MIN, z: 0 },
    ];
    return build3DPolylinePath(corners, camera);
  }, [camera]);

  // Smooth wireframe curves of z = f(x, y) over the domain
  const surfaceWirePaths = useMemo(() => {
    const paths: string[] = [];
    const lines = 6;
    const samples = 24;
    for (let k = 0; k <= lines; k += 1) {
      const fixed =
        RECT_DOMAIN_MIN +
        ((RECT_DOMAIN_MAX - RECT_DOMAIN_MIN) * k) / lines;
      const xPts: Vec3[] = [];
      const yPts: Vec3[] = [];
      for (let s = 0; s <= samples; s += 1) {
        const t =
          RECT_DOMAIN_MIN +
          ((RECT_DOMAIN_MAX - RECT_DOMAIN_MIN) * s) / samples;
        xPts.push({ x: t, y: fixed, z: evaluateRectSurface(preset, t, fixed) });
        yPts.push({ x: fixed, y: t, z: evaluateRectSurface(preset, fixed, t) });
      }
      paths.push(build3DPolylinePath(xPts, camera));
      paths.push(build3DPolylinePath(yPts, camera));
    }
    return paths;
  }, [preset, camera]);

  const activeSliceInfo = useMemo(() => {
    if (sliceMode === 'none') return null;
    if (sliceMode === 'x-slice') {
      const x0 = RECT_DOMAIN_MIN + activeSliceIdx * summary.dx;
      const xSample = rule === 'midpoint' ? x0 + 0.5 * summary.dx : x0;
      const riemannArea = summary.xSliceAreas[activeSliceIdx] ?? 0;
      const exactArea = exactXSliceIntegral(preset, xSample);
      return {
        coordLabel: 'x',
        coordVal: xSample,
        stepVal: summary.dx,
        riemannArea,
        exactArea,
        slabVolume: riemannArea * summary.dx,
      };
    }
    const y0 = RECT_DOMAIN_MIN + activeSliceIdx * summary.dy;
    const ySample = rule === 'midpoint' ? y0 + 0.5 * summary.dy : y0;
    const riemannArea = summary.ySliceAreas[activeSliceIdx] ?? 0;
    const exactArea = exactYSliceIntegral(preset, ySample);
    return {
      coordLabel: 'y',
      coordVal: ySample,
      stepVal: summary.dy,
      riemannArea,
      exactArea,
      slabVolume: riemannArea * summary.dy,
    };
  }, [sliceMode, activeSliceIdx, summary, rule, preset]);

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setPreset(prompt.preset);
    setM(prompt.m);
    setN(prompt.n);
    setRule(prompt.rule);
    setSliceMode(prompt.sliceMode);
    setSliceIdx(prompt.sliceIdx);
    setActivePromptId(prompt.id);
  };

  const intuitionText = useMemo(() => {
    if (preset === 'tilted-plane' && rule === 'midpoint') {
      return `Midpoint rule on a flat plane gives 0.0000 error even at ${m}×${n}! Inside every cell, the half that sticks above the plane cancels the half below.`;
    }
    if (sliceMode === 'x-slice' && activeSliceInfo) {
      return `x-Slice #${activeSliceIdx + 1} holds x ≈ ${formatNum(activeSliceInfo.coordVal, 2)} fixed and sums along y: cross-section A(x) ≈ ${formatNum(activeSliceInfo.riemannArea, 3)}, giving slab volume A(x)Δx ≈ ${formatNum(activeSliceInfo.slabVolume, 3)}.`;
    }
    if (sliceMode === 'y-slice' && activeSliceInfo) {
      return `y-Slice #${activeSliceIdx + 1} holds y ≈ ${formatNum(activeSliceInfo.coordVal, 2)} fixed and sums along x: cross-section B(y) ≈ ${formatNum(activeSliceInfo.riemannArea, 3)}, giving slab volume B(y)Δy ≈ ${formatNum(activeSliceInfo.slabVolume, 3)}.`;
    }
    return presetMeta.note;
  }, [preset, rule, m, n, sliceMode, activeSliceIdx, activeSliceInfo, presetMeta.note]);

  const originProj = project3D({ x: 0, y: 0, z: 0 }, camera);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Surface presets">
            {RECT_PRESETS.map((item) => {
              const active = preset === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`btn btn-sm preset-chip ${active ? 'is-selected is-active' : ''}`}
                  onClick={() => {
                    setPreset(item.id);
                    setActivePromptId('');
                  }}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <div className="preset-pills" role="group" aria-label="Sampling rule and view">
            <button
              type="button"
              className={`btn btn-sm preset-chip ${rule === 'midpoint' ? 'is-selected is-active' : ''}`}
              onClick={() => {
                setRule('midpoint');
                setActivePromptId('');
              }}
            >
              Midpoint
            </button>
            <button
              type="button"
              className={`btn btn-sm preset-chip ${rule === 'lower-left' ? 'is-selected is-active' : ''}`}
              onClick={() => {
                setRule('lower-left');
                setActivePromptId('');
              }}
            >
              Lower-Left
            </button>
            <button type="button" className="btn btn-sm" onClick={resetView}>
              Reset View
            </button>
          </div>
        </div>

        <div className="viz-toolbar" style={{ marginTop: '-0.25rem' }}>
          <div className="preset-pills" role="group" aria-label="Fubini slice mode">
            <button
              type="button"
              className={`btn btn-sm preset-chip ${sliceMode === 'none' ? 'is-selected is-active' : ''}`}
              onClick={() => {
                setSliceMode('none');
                setActivePromptId('');
              }}
            >
              No Slice
            </button>
            <button
              type="button"
              className={`btn btn-sm preset-chip ${sliceMode === 'x-slice' ? 'is-selected is-active' : ''}`}
              onClick={() => {
                setSliceMode('x-slice');
                setSliceIdx((prev) => clamp(prev, 0, Math.max(0, m - 1)));
                setActivePromptId('');
              }}
            >
              x-Slice Ribbon (dy dx)
            </button>
            <button
              type="button"
              className={`btn btn-sm preset-chip ${sliceMode === 'y-slice' ? 'is-selected is-active' : ''}`}
              onClick={() => {
                setSliceMode('y-slice');
                setSliceIdx((prev) => clamp(prev, 0, Math.max(0, n - 1)));
                setActivePromptId('');
              }}
            >
              y-Slice Ribbon (dx dy)
            </button>
          </div>
        </div>

        <div className="svg-stage-wrap">
          <svg
            className="viz-svg"
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
            role="img"
            aria-label="3D Riemann prism pillars approximating a double integral over a rectangle"
            style={{ cursor: isOrbiting ? 'grabbing' : 'grab' }}
            onPointerDown={(e) => {
              pointerStartRef.current = { x: e.clientX, y: e.clientY };
              orbitHandlers.onPointerDown(e);
            }}
            onPointerMove={orbitHandlers.onPointerMove}
            onPointerUp={orbitHandlers.onPointerUp}
            onPointerCancel={orbitHandlers.onPointerCancel}
          >
            <Axes3D
              camera={camera}
              range={3}
              zRange={[-0.35, 3]}
              showFloorGrid
              labels={{ x: 'x', y: 'y', z: 'z' }}
            />

            {/* Base rectangle outline [-1.5, 1.5]^2 on z = 0 */}
            <path
              d={domainOutlinePath}
              fill="none"
              stroke="var(--math-axis)"
              strokeWidth={1.6}
              strokeDasharray="5 4"
              opacity={0.75}
            />

            {/* Depth-sorted Riemann pillars */}
            <g>
              {projectedPillars.map(({ pillar, faces, sampleScreen }) => {
                const isSlice =
                  (sliceMode === 'x-slice' && pillar.i === activeSliceIdx) ||
                  (sliceMode === 'y-slice' && pillar.j === activeSliceIdx);

                const fillToken = isSlice ? 'var(--math-tangent)' : 'var(--math-area)';
                const strokeToken = isSlice ? 'var(--math-tangent)' : 'var(--bg-surface)';
                const dimmed = sliceMode !== 'none' && !isSlice;

                return (
                  <g
                    key={`p-${pillar.i}-${pillar.j}`}
                    onClick={(e) => {
                      const start = pointerStartRef.current;
                      if (
                        start &&
                        Math.hypot(e.clientX - start.x, e.clientY - start.y) > 6
                      ) {
                        return;
                      }
                      if (sliceMode === 'x-slice') {
                        setSliceIdx(pillar.i);
                        setActivePromptId('');
                      } else if (sliceMode === 'y-slice') {
                        setSliceIdx(pillar.j);
                        setActivePromptId('');
                      }
                    }}
                  >
                    {faces.map((face) => (
                      <polygon
                        key={face.kind}
                        points={face.svgPoints}
                        fill={fillToken}
                        fillOpacity={
                          dimmed
                            ? 0.14 + 0.34 * face.shade
                            : 0.24 + 0.58 * face.shade
                        }
                        stroke={strokeToken}
                        strokeWidth={isSlice ? 1.25 : 0.9}
                        strokeOpacity={dimmed ? 0.55 : 0.85}
                      />
                    ))}
                    {m <= 6 && n <= 6 && (
                      <circle
                        cx={sampleScreen.x}
                        cy={sampleScreen.y}
                        r={isSlice ? 3.3 : 2.3}
                        fill={isSlice ? 'var(--math-handle-q)' : 'var(--math-handle-p)'}
                        stroke="var(--math-handle-ring)"
                        strokeWidth={1}
                        opacity={dimmed ? 0.5 : 0.95}
                      />
                    )}
                  </g>
                );
              })}
            </g>

            {/* True smooth surface wireframe z = f(x, y) */}
            <g pointerEvents="none">
              {surfaceWirePaths.map((d, idx) => (
                <path
                  key={`wire-${idx}`}
                  d={d}
                  fill="none"
                  stroke="var(--math-curve)"
                  strokeWidth={1.15}
                  strokeOpacity={0.42}
                />
              ))}
            </g>

            {/* Origin anchor dot */}
            <circle
              cx={originProj.x}
              cy={originProj.y}
              r={2.5}
              fill="var(--math-axis)"
              opacity={0.7}
            />

            {/* Top-left orbit & domain badge */}
            <g pointerEvents="none">
              <rect
                x={14}
                y={14}
                width={318}
                height={28}
                rx={14}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={173}
                y={32}
                textAnchor="middle"
                fontSize="11.5"
                fontWeight="600"
                fontFamily="var(--font-mono)"
                fill="var(--text-primary)"
              >
                Drag to orbit 3D · R = [-1.5, 1.5]^2
              </text>
            </g>

            {/* Top-right Fubini slice callout */}
            {activeSliceInfo && (
              <g pointerEvents="none">
                <rect
                  x={522}
                  y={14}
                  width={264}
                  height={48}
                  rx={10}
                  fill="var(--math-callout-bg)"
                  stroke="var(--math-tangent)"
                  strokeWidth={1.3}
                />
                <text
                  x={654}
                  y={33}
                  textAnchor="middle"
                  fontSize="11.5"
                  fontWeight="700"
                  fontFamily="var(--font-mono)"
                  fill="var(--math-tangent)"
                >
                  {sliceMode === 'x-slice' ? 'x-Slice' : 'y-Slice'} #{activeSliceIdx + 1}:{' '}
                  {activeSliceInfo.coordLabel}* = {formatNum(activeSliceInfo.coordVal, 2)}
                </text>
                <text
                  x={654}
                  y={51}
                  textAnchor="middle"
                  fontSize="11"
                  fontFamily="var(--font-mono)"
                  fill="var(--text-secondary)"
                >
                  Slab vol ≈ {formatNum(activeSliceInfo.slabVolume, 3)} (area{' '}
                  {formatNum(activeSliceInfo.riemannArea, 2)})
                </text>
              </g>
            )}
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span
              className="legend-swatch"
              style={{ background: 'var(--math-area)', height: 10 }}
            />
            <span>Riemann Pillars</span>
          </span>
          <span className="legend-item">
            <span
              className="legend-swatch"
              style={{ background: 'var(--math-curve)' }}
            />
            <span>
              True Surface <MathTex tex={presetMeta.formulaTex} />
            </span>
          </span>
          {sliceMode !== 'none' && (
            <span className="legend-item">
              <span
                className="legend-swatch"
                style={{ background: 'var(--math-tangent)', height: 10 }}
              />
              <span>
                Active {sliceMode === 'x-slice' ? 'x-Slice' : 'y-Slice'} Ribbon (click pillar or slide)
              </span>
            </span>
          )}
        </div>

        <div className="viz-controls-row">
          <label className="control-field">
            <div className="control-label-row">
              <span>x-Subdivisions (m)</span>
              <span className="mono-val">
                m = {m} (Δx = {formatNum(summary.dx, 2)})
              </span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={2}
              max={8}
              step={1}
              value={m}
              onChange={(e) => {
                const nextM = Number(e.target.value);
                setM(nextM);
                if (sliceMode === 'x-slice') {
                  setSliceIdx((prev) => clamp(prev, 0, nextM - 1));
                }
                setActivePromptId('');
              }}
            />
          </label>

          <label className="control-field">
            <div className="control-label-row">
              <span>y-Subdivisions (n)</span>
              <span className="mono-val">
                n = {n} (Δy = {formatNum(summary.dy, 2)})
              </span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={2}
              max={8}
              step={1}
              value={n}
              onChange={(e) => {
                const nextN = Number(e.target.value);
                setN(nextN);
                if (sliceMode === 'y-slice') {
                  setSliceIdx((prev) => clamp(prev, 0, nextN - 1));
                }
                setActivePromptId('');
              }}
            />
          </label>

          <label className="control-field">
            <div className="control-label-row">
              <span>
                {sliceMode === 'y-slice' ? 'Active y-Slice' : 'Active x-Slice'}
              </span>
              <span className="mono-val">
                {sliceMode === 'none'
                  ? 'Off'
                  : `#${activeSliceIdx + 1} of ${maxSliceIdx + 1}`}
              </span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={0}
              max={Math.max(1, maxSliceIdx)}
              step={1}
              value={activeSliceIdx}
              onChange={(e) => {
                const nextIdx = Number(e.target.value);
                if (sliceMode === 'none') {
                  setSliceMode('x-slice');
                }
                setSliceIdx(nextIdx);
                setActivePromptId('');
              }}
            />
          </label>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore -&gt; Notice -&gt; Connect</span>
          <h2 className="panel-heading">Riemann Volume &amp; Fubini Slicing</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>
              <MathTex tex={String.raw`\sum_{i,j} f(x_i^*, y_j^*)\,\Delta A`} />
            </span>
            <span className="mono-val">{formatNum(summary.riemannSum, 4)}</span>
          </div>
          <div className="readout-row">
            <span>
              <MathTex tex={String.raw`\iint_R f(x,y)\,dA\text{ (exact)}`} />
            </span>
            <span className="mono-val">{formatNum(summary.exactIntegral, 4)}</span>
          </div>
          <div className="readout-row">
            <span>Absolute Error</span>
            <span className="mono-val">{formatNum(summary.absError, 4)}</span>
          </div>
          <div className="readout-row">
            <span>
              <MathTex tex={String.raw`\sum_i \left(\sum_j f\,\Delta y\right)\Delta x`} /> vs{' '}
              <MathTex tex={String.raw`\sum_j \left(\sum_i f\,\Delta x\right)\Delta y`} />
            </span>
            <span className="mono-val">
              {formatNum(summary.xIteratedSum, 3)} = {formatNum(summary.yIteratedSum, 3)}
            </span>
          </div>
        </div>

        <div className="insight-callout">{intuitionText}</div>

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
      </aside>
    </div>
  );
}

export default DoubleIntegralRectViz;
