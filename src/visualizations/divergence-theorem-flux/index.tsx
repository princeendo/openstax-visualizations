import { useMemo, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { Axes3D } from '../shared/Axes3D';
import { formatNum } from '../shared/plot';
import {
  arrowHead2D,
  project3D,
  sortByDepth,
  type Camera3D,
} from '../shared/projection3d';
import { useOrbitCamera } from '../shared/useOrbitCamera';
import {
  DIV_FIELDS,
  SOLID_R_MAX,
  SOLID_R_MIN,
  computeDivergenceEvaluation,
  getDivFieldMeta,
  sampleCubeEdges,
  sampleShellArrows,
  sampleShellQuads,
  type DivFieldId,
  type EdgeSegment3D,
  type ShellArrow,
  type ShellQuad,
  type SolidShape,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  fieldId: DivFieldId;
  shape: SolidShape;
  radius: number;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'cube-inflow-outflow',
    title: '1. Cube faces split cleanly into inflow vs outflow',
    description:
      'In Axis Stretch <1.4x, -0.4y, 0.2z>, teal arrows shoot out of the ±x and ±z faces while coral arrows push inward across the ±y faces. Net flux is the excess outflow: 1.2 · V(E).',
    fieldId: 'stretch',
    shape: 'cube',
    radius: 1.4,
  },
  {
    id: 'cubic-scaling-8x',
    title: '2. Doubling radius R multiplies flux by R³ = 8x',
    description:
      'In Uniform Expansion (div F = 3), compare R = 0.8 against R = 1.6 using the quick buttons below the slider: volume and net shell flux both jump by exactly 2³ = 8×!',
    fieldId: 'expansion',
    shape: 'sphere',
    radius: 1.6,
  },
  {
    id: 'zero-divergence-cancel',
    title: '3. Zero divergence forces total outward flux to 0',
    description:
      'In Incompressible Vortex <-y, x, 0.3>, div F = 0 everywhere. Flow exits the upper shell (+z) and enters the lower shell (-z) at identical rates—cancelling net flux to 0.000!',
    fieldId: 'vortex',
    shape: 'sphere',
    radius: 1.5,
  },
];

type RenderItem =
  | { kind: 'quad'; depth: number; quad: ShellQuad }
  | { kind: 'edge'; depth: number; edge: EdgeSegment3D }
  | { kind: 'arrow'; depth: number; arrow: ShellArrow };

export function DivergenceTheoremFluxViz() {
  const [fieldId, setFieldId] = useState<DivFieldId>('stretch');
  const [shape, setShape] = useState<SolidShape>('cube');
  const [radius, setRadius] = useState<number>(1.3);
  const [activePromptId, setActivePromptId] = useState<string>('');

  const { yaw, pitch, resetView, isOrbiting, orbitHandlers } = useOrbitCamera({
    yaw: 0.68,
    pitch: 0.44,
  });

  const camera: Camera3D = useMemo(
    () => ({
      yaw,
      pitch,
      scale: 62,
      cx: 405,
      cy: 292,
      distance: 18,
    }),
    [yaw, pitch],
  );

  const fieldMeta = getDivFieldMeta(fieldId);

  const evaluation = useMemo(
    () => computeDivergenceEvaluation(fieldId, shape, radius),
    [fieldId, shape, radius],
  );

  const renderItems = useMemo(() => {
    const quads = sampleShellQuads(fieldId, shape, radius, camera);
    const arrows = sampleShellArrows(fieldId, shape, radius, camera);
    const edges = shape === 'cube' ? sampleCubeEdges(radius, camera) : [];

    const items: RenderItem[] = [
      ...quads.map((quad) => ({ kind: 'quad' as const, depth: quad.depth, quad })),
      ...edges.map((edge) => ({ kind: 'edge' as const, depth: edge.depth, edge })),
      ...arrows.map((arrow) => ({ kind: 'arrow' as const, depth: arrow.depth, arrow })),
    ];
    return sortByDepth(items);
  }, [fieldId, shape, radius, camera]);

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setFieldId(prompt.fieldId);
    setShape(prompt.shape);
    setRadius(prompt.radius);
    setActivePromptId(prompt.id);
  };

  const insightText = useMemo(() => {
    if (fieldId === 'vortex') {
      return `Zero divergence (div F = 0): +${formatNum(evaluation.outwardFluxPart, 2)} exits through part of the shell while ${formatNum(evaluation.inwardFluxPart, 2)} enters elsewhere, cancelling to net flux 0.000.`;
    }
    if (fieldId === 'stretch') {
      return `Mixed inflow and outflow: +${formatNum(evaluation.outwardFluxPart, 2)} exits while ${formatNum(evaluation.inwardFluxPart, 2)} enters, leaving net shell flux ${formatNum(evaluation.surfaceFlux, 3)} = 1.2 × V(E).`;
    }
    return `Every cubic unit inside E emits div F = 3 units of flux, so scaling radius R scales total shell flux strictly as R³ (${formatNum(evaluation.surfaceFlux, 3)}).`;
  }, [fieldId, evaluation]);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Vector field presets">
            {DIV_FIELDS.map((item) => {
              const active = fieldId === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`btn btn-sm preset-chip ${active ? 'is-selected is-active' : ''}`}
                  onClick={() => {
                    setFieldId(item.id);
                    setActivePromptId('');
                  }}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <div className="preset-pills" role="group" aria-label="Closed solid shape">
            <button
              type="button"
              className={`btn btn-sm preset-chip ${shape === 'cube' ? 'is-selected is-active' : ''}`}
              onClick={() => {
                setShape('cube');
                setActivePromptId('');
              }}
            >
              Cube [-R, R]³
            </button>
            <button
              type="button"
              className={`btn btn-sm preset-chip ${shape === 'sphere' ? 'is-selected is-active' : ''}`}
              onClick={() => {
                setShape('sphere');
                setActivePromptId('');
              }}
            >
              Sphere (r = R)
            </button>
            <button type="button" className="btn btn-sm" onClick={resetView}>
              Reset View
            </button>
          </div>
        </div>

        <div className="svg-stage-wrap">
          <svg
            className="viz-svg"
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
            role="img"
            aria-label={`3D Divergence theorem stage for ${shape} of size ${formatNum(radius, 2)} in ${fieldMeta.label}`}
            style={{ cursor: isOrbiting ? 'grabbing' : 'grab' }}
            {...orbitHandlers}
          >
            <Axes3D camera={camera} range={3.4} />

            <g aria-label="Closed shell and flux arrows">
              {renderItems.map((item, idx) => {
                if (item.kind === 'quad') {
                  const q = item.quad;
                  const tone =
                    q.normalFlux > 0.04
                      ? 'var(--math-area)'
                      : q.normalFlux < -0.04
                        ? 'var(--math-tangent)'
                        : 'var(--math-curve)';
                  return (
                    <polygon
                      key={`q-${idx}`}
                      points={q.svgPoints}
                      fill={tone}
                      fillOpacity={0.11 + 0.22 * q.shade}
                      stroke={tone}
                      strokeOpacity={0.28}
                      strokeWidth={0.65}
                    />
                  );
                }
                if (item.kind === 'edge') {
                  const pa = project3D(item.edge.a, camera);
                  const pb = project3D(item.edge.b, camera);
                  return (
                    <line
                      key={`e-${idx}`}
                      x1={pa.x}
                      y1={pa.y}
                      x2={pb.x}
                      y2={pb.y}
                      stroke="var(--text-muted)"
                      strokeWidth={1.15}
                      opacity={0.58}
                    />
                  );
                }
                const arr = item.arrow;
                const p0 = project3D(arr.base, camera);
                const p1 = project3D(arr.tip, camera);
                const head = arrowHead2D(p0, p1, 7.5);
                const color =
                  arr.normalFlux > 0.04
                    ? 'var(--math-area)'
                    : arr.normalFlux < -0.04
                      ? 'var(--math-tangent)'
                      : 'var(--math-secant)';
                return (
                  <g key={`a-${idx}`}>
                    <line
                      x1={p0.x}
                      y1={p0.y}
                      x2={p1.x}
                      y2={p1.y}
                      stroke={color}
                      strokeWidth={2.2}
                      strokeLinecap="round"
                    />
                    {head && <polygon points={head} fill={color} />}
                    <circle
                      cx={p0.x}
                      cy={p0.y}
                      r={2.5}
                      fill="var(--math-handle-ring)"
                      stroke={color}
                      strokeWidth={1.2}
                    />
                  </g>
                );
              })}
            </g>

            {/* Top-left Divergence Theorem HUD */}
            <g transform="translate(14, 14)" pointerEvents="none">
              <rect
                width={376}
                height={58}
                rx={8}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1.2}
              />
              <text
                x={12}
                y={22}
                fontSize="11.5"
                fontWeight="700"
                fontFamily="var(--font-mono)"
                fill="var(--text-primary)"
              >
                ∯ F·dS = {formatNum(evaluation.surfaceFlux, 3)} | ∭ div F dV ={' '}
                {formatNum(evaluation.volumeIntegralDiv, 3)}
              </text>
              <text
                x={12}
                y={43}
                fontSize="10.8"
                fontFamily="var(--font-mono)"
                fill="var(--text-secondary)"
              >
                V(E) = {formatNum(evaluation.volume, 2)} | div F ={' '}
                {formatNum(evaluation.divergenceValue, 1)} | Out +{formatNum(evaluation.outwardFluxPart, 2)} / In{' '}
                {formatNum(evaluation.inwardFluxPart, 2)}
              </text>
            </g>

            {/* Bottom-left orbit cue */}
            <g transform={`translate(14, ${SVG_HEIGHT - 36})`} pointerEvents="none">
              <rect
                width={202}
                height={24}
                rx={6}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={10}
                y={16}
                fontSize="10.5"
                fontFamily="var(--font-mono)"
                fill="var(--text-muted)"
              >
                Drag anywhere to orbit 3D
              </text>
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-area)' }} />
            Outflow (<MathTex tex={String.raw`\vec{F}\cdot\vec{n} > 0`} />)
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-tangent)' }} />
            Inflow (<MathTex tex={String.raw`\vec{F}\cdot\vec{n} < 0`} />)
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-secant)' }} />
            Tangent (<MathTex tex={String.raw`\vec{F}\cdot\vec{n} \approx 0`} />)
          </span>
        </div>

        <div className="viz-controls-row" style={{ gridTemplateColumns: '1fr' }}>
          <div className="control-field">
            <div className="control-label-row">
              <span>
                {shape === 'cube' ? 'Cube Half-Width R' : 'Sphere Radius R'}
              </span>
              <span className="mono-val">R = {formatNum(radius, 2)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              aria-label={shape === 'cube' ? 'Cube Half-Width R' : 'Sphere Radius R'}
              min={SOLID_R_MIN}
              max={SOLID_R_MAX}
              step={0.02}
              value={radius}
              onChange={(e) => {
                setRadius(Number(e.target.value));
                setActivePromptId('');
              }}
            />
            <div className="zoom-presets">
              <button
                type="button"
                className={`btn btn-sm ${Math.abs(radius - 0.8) < 0.015 ? 'is-selected' : ''}`}
                onClick={() => {
                  setRadius(0.8);
                  setActivePromptId('');
                }}
              >
                R = 0.8
              </button>
              <button
                type="button"
                className={`btn btn-sm ${Math.abs(radius - 1.6) < 0.015 ? 'is-selected' : ''}`}
                onClick={() => {
                  setRadius(1.6);
                  setActivePromptId('');
                }}
              >
                R = 1.6 (2× radius → 8× flux)
              </button>
            </div>
          </div>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Boundary Shell Flux = Interior Source Sum</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row" style={{ flexWrap: 'wrap' }}>
            <span>Vector Field</span>
            <MathTex tex={fieldMeta.fieldTex} />
          </div>
          <div className="readout-row" style={{ flexWrap: 'wrap' }}>
            <span>Divergence</span>
            <MathTex tex={fieldMeta.divTex} />
          </div>
          <div className="readout-row">
            <span>Volume V(E)</span>
            <MathTex
              tex={
                shape === 'cube'
                  ? String.raw`(2R)^3 = ${formatNum(evaluation.volume, 3)}`
                  : String.raw`\tfrac{4}{3}\pi R^3 = ${formatNum(evaluation.volume, 3)}`
              }
            />
          </div>
          <div className="readout-row">
            <span>Interior Integral</span>
            <MathTex
              tex={String.raw`\iiint_E \operatorname{div}\vec{F}\,dV = ${formatNum(evaluation.volumeIntegralDiv, 3)}`}
            />
          </div>
          <div className="readout-row">
            <span>Net Shell Flux</span>
            <MathTex
              tex={String.raw`\oiint_{\partial E} \vec{F}\cdot d\vec{S} = ${formatNum(evaluation.surfaceFlux, 3)}`}
            />
          </div>
          <div className="readout-row">
            <span>Outflow / Inflow</span>
            <span className="mono-val">
              +{formatNum(evaluation.outwardFluxPart, 2)} /{' '}
              {formatNum(evaluation.inwardFluxPart, 2)}
            </span>
          </div>
        </div>

        <div className="insight-callout">{insightText}</div>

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

export default DivergenceTheoremFluxViz;
