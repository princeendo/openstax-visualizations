import { useMemo, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { Axes3D } from '../shared/Axes3D';
import { clamp, formatNum } from '../shared/plot';
import {
  add3,
  arrowHead2D,
  build3DPolylinePath,
  project3D,
  scale3,
  type Camera3D,
} from '../shared/projection3d';
import { useOrbitCamera } from '../shared/useOrbitCamera';
import {
  BOUNDARY_RADIUS,
  DOME_H_MAX,
  DOME_H_MIN,
  STOKES_FIELDS,
  computeStokesEvaluation,
  getStokesFieldMeta,
  sampleBoundaryArrows,
  sampleBoundaryCircle,
  sampleDomeQuads,
  sampleDomeVectors,
  type BoundaryOrientation,
  type StokesFieldId,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  fieldId: StokesFieldId;
  h: number;
  orientation: BoundaryOrientation;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'morph-area-locked-flux',
    title: '1. Inflating h stretches area |S_h| while curl-flux stays locked',
    description:
      'Drag Dome Height h from 0.0 (flat disk, area 10.18) up to 2.4 (tall dome, area > 20.5). Every dome shares the exact same boundary loop C, so ∬ (curl F)·dS never budges from 20.358!',
    fieldId: 'swirling-rotator',
    h: 2.2,
    orientation: 'ccw',
  },
  {
    id: 'horizontal-cancellation',
    title: '2. Horizontal curl cancels symmetrically on this dome',
    description:
      'In Tilted Circulation, curl F = <0.3, 0.5, 2> leans sideways. On one side of the dome the radial tilt of n agrees with <0.3, 0.5, 0>, and on the opposite side it opposes it—summing to 0.000!',
    fieldId: 'tilted-circulation',
    h: 1.65,
    orientation: 'ccw',
  },
  {
    id: 'orientation-flips-normal',
    title: '3. Boundary orientation locks upward vs downward normal n',
    description:
      'Switch boundary C to Clockwise (-). By the right-hand rule, surface normal n flips downward opposite to curl F, negating both ∮ F·dr and ∬ (curl F)·dS to −20.358.',
    fieldId: 'swirling-rotator',
    h: 1.2,
    orientation: 'cw',
  },
];

function StageLabelPill({
  x,
  y,
  text,
  color,
}: {
  x: number;
  y: number;
  text: string;
  color: string;
}) {
  const w = Math.max(28, text.length * 7.6 + 18);
  const h = 21;
  const cx = clamp(x, w / 2 + 8, SVG_WIDTH - w / 2 - 8);
  const cy = clamp(y, h / 2 + 8, SVG_HEIGHT - h / 2 - 8);
  return (
    <g transform={`translate(${cx.toFixed(1)}, ${cy.toFixed(1)})`} pointerEvents="none">
      <rect
        x={-w / 2}
        y={-h / 2}
        width={w}
        height={h}
        rx={5}
        fill="var(--math-callout-bg)"
        stroke="var(--math-callout-border)"
        strokeWidth={1}
      />
      <text
        x={0}
        y={4}
        textAnchor="middle"
        fill={color}
        fontSize="11.5"
        fontWeight="700"
        fontFamily="var(--font-mono)"
      >
        {text}
      </text>
    </g>
  );
}

export function StokesTheoremCurlLoopViz() {
  const [fieldId, setFieldId] = useState<StokesFieldId>('swirling-rotator');
  const [domeHeight, setDomeHeight] = useState<number>(1.35);
  const [orientation, setOrientation] = useState<BoundaryOrientation>('ccw');
  const [showFieldOnC, setShowFieldOnC] = useState<boolean>(true);
  const [activePromptId, setActivePromptId] = useState<string>('');

  const { yaw, pitch, resetView, isOrbiting, orbitHandlers } = useOrbitCamera({
    yaw: 0.68,
    pitch: 0.44,
  });

  const camera: Camera3D = useMemo(
    () => ({
      yaw,
      pitch,
      scale: 66,
      cx: 405,
      cy: 312,
      distance: 18,
    }),
    [yaw, pitch],
  );

  const fieldMeta = getStokesFieldMeta(fieldId);

  const evaluation = useMemo(
    () => computeStokesEvaluation(fieldId, domeHeight, orientation),
    [fieldId, domeHeight, orientation],
  );

  const domeQuads = useMemo(
    () => sampleDomeQuads(fieldId, domeHeight, orientation, camera, 10, 32),
    [fieldId, domeHeight, orientation, camera],
  );

  const boundaryCirclePoints = useMemo(() => sampleBoundaryCircle(96), []);
  const boundaryCirclePath = useMemo(
    () => build3DPolylinePath(boundaryCirclePoints, camera),
    [boundaryCirclePoints, camera],
  );

  const boundarySamples = useMemo(
    () => sampleBoundaryArrows(fieldId, orientation, 6),
    [fieldId, orientation],
  );

  const orientationArrows = useMemo(() => {
    const sign = orientation === 'ccw' ? 1 : -1;
    const angles = [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75];
    return angles.map((theta, idx) => {
      const p = {
        x: BOUNDARY_RADIUS * Math.cos(theta),
        y: BOUNDARY_RADIUS * Math.sin(theta),
        z: 0,
      };
      const dir = {
        x: -sign * Math.sin(theta),
        y: sign * Math.cos(theta),
        z: 0,
      };
      const tail = project3D(add3(p, scale3(dir, -0.18)), camera);
      const tip = project3D(add3(p, scale3(dir, 0.24)), camera);
      return {
        key: `orient-${idx}`,
        tail,
        tip,
        head: arrowHead2D(tail, tip, 10),
      };
    });
  }, [orientation, camera]);

  const domeVectors = useMemo(
    () => sampleDomeVectors(fieldId, domeHeight, orientation),
    [fieldId, domeHeight, orientation],
  );

  const projectedVectors = useMemo(() => {
    const normalLen = 0.7;
    const curlScale = 0.42;
    return domeVectors.map((item, idx) => {
      const baseProj = project3D(item.pos, camera);
      const nTipProj = project3D(
        add3(item.pos, scale3(item.unitNormal, normalLen)),
        camera,
      );
      const cTailProj = project3D(
        add3(item.pos, scale3(item.curl, -curlScale * 0.32)),
        camera,
      );
      const cTipProj = project3D(
        add3(item.pos, scale3(item.curl, curlScale * 0.68)),
        camera,
      );

      return {
        key: `dv-${idx}`,
        depth: baseProj.depth,
        isApex: idx === 0,
        baseProj,
        nTipProj,
        nArrow: arrowHead2D(baseProj, nTipProj, 7.5),
        cTailProj,
        cTipProj,
        cArrow: arrowHead2D(cTailProj, cTipProj, 8),
      };
    });
  }, [domeVectors, camera]);

  const boundaryLabelPos = useMemo(
    () => project3D({ x: BOUNDARY_RADIUS + 0.34, y: 0.15, z: 0 }, camera),
    [camera],
  );

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setFieldId(prompt.fieldId);
    setDomeHeight(prompt.h);
    setOrientation(prompt.orientation);
    setActivePromptId(prompt.id);
  };

  const areaRatio = evaluation.surfaceArea / evaluation.flatDiskArea;

  const insightText = useMemo(() => {
    if (orientation === 'cw') {
      return `Clockwise boundary C reverses the right-hand rule: surface normal n points downward, so both ∮ F·dr = ${formatNum(evaluation.boundaryCirculation, 2)} and ∬ (curl F)·dS = ${formatNum(evaluation.surfaceCurlFlux, 2)} flip negative.`;
    }
    if (domeHeight < 0.12) {
      return `At h = ${formatNum(domeHeight, 2)}, S_h is nearly a flat disk (area ${formatNum(evaluation.surfaceArea, 2)}). Raise Dome Height h to inflate S_h—the area grows dramatically, yet ∬ (curl F)·dS stays pinned at ${formatNum(evaluation.surfaceCurlFlux, 2)}!`;
    }
    return `Surface area stretched to ${formatNum(areaRatio, 2)}x the flat disk (${formatNum(evaluation.surfaceArea, 2)} vs ${formatNum(evaluation.flatDiskArea, 2)}), while horizontal curl cancelled (${formatNum(evaluation.horizontalCurlFlux, 3)}) and net flux stayed locked to ∮ F·dr = ${formatNum(evaluation.boundaryCirculation, 3)}.`;
  }, [orientation, domeHeight, evaluation, areaRatio]);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Vector field presets">
            {STOKES_FIELDS.map((item) => {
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

          <div className="preset-pills">
            <button
              type="button"
              className={`btn btn-sm preset-chip ${orientation === 'ccw' ? 'is-selected is-active' : ''}`}
              onClick={() => {
                setOrientation('ccw');
                setActivePromptId('');
              }}
            >
              CCW (+)
            </button>
            <button
              type="button"
              className={`btn btn-sm preset-chip ${orientation === 'cw' ? 'is-selected is-active' : ''}`}
              onClick={() => {
                setOrientation('cw');
                setActivePromptId('');
              }}
            >
              CW (-)
            </button>
            <button
              type="button"
              className={`btn btn-sm ${showFieldOnC ? 'is-selected' : ''}`}
              onClick={() => setShowFieldOnC((v) => !v)}
            >
              Field F on C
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
            aria-label={`3D Stokes theorem stage with dome height ${formatNum(domeHeight, 2)} and ${orientation.toUpperCase()} boundary orientation`}
            style={{ cursor: isOrbiting ? 'grabbing' : 'grab' }}
            {...orbitHandlers}
          >
            <Axes3D camera={camera} range={3.2} />

            {/* Translucent depth-sorted dome S_h */}
            <g aria-label="Spanning dome surface S_h">
              {domeQuads.map((q, idx) => (
                <polygon
                  key={idx}
                  points={q.svgPoints}
                  fill="var(--math-area)"
                  fillOpacity={0.14 + 0.34 * q.shade}
                  stroke="var(--math-area)"
                  strokeOpacity={0.34}
                  strokeWidth={0.75}
                />
              ))}
            </g>

            {/* Fixed boundary loop C at z = 0 */}
            <g aria-label="Fixed boundary loop C">
              <path
                d={boundaryCirclePath}
                fill="none"
                stroke="var(--math-tangent)"
                strokeWidth={3.8}
                strokeLinecap="round"
                style={{ filter: 'var(--math-glow)' }}
              />
              {orientationArrows.map((arr) => (
                <g key={arr.key}>
                  <line
                    x1={arr.tail.x}
                    y1={arr.tail.y}
                    x2={arr.tip.x}
                    y2={arr.tip.y}
                    stroke="var(--math-tangent)"
                    strokeWidth={2.5}
                  />
                  {arr.head && (
                    <polygon points={arr.head} fill="var(--math-tangent)" />
                  )}
                </g>
              ))}
            </g>

            {/* Optional F vectors sampled around boundary C */}
            {showFieldOnC && (
              <g aria-label="Vector field F along boundary C">
                {boundarySamples.map((sample, idx) => {
                  const p0 = project3D(sample.pos, camera);
                  const tipWorld = add3(sample.pos, scale3(sample.field, 0.34));
                  const p1 = project3D(tipWorld, camera);
                  const head = arrowHead2D(p0, p1, 7);
                  return (
                    <g key={`bc-${idx}`} opacity={0.85}>
                      <line
                        x1={p0.x}
                        y1={p0.y}
                        x2={p1.x}
                        y2={p1.y}
                        stroke="var(--math-curve)"
                        strokeWidth={1.9}
                        strokeLinecap="round"
                      />
                      {head && <polygon points={head} fill="var(--math-curve)" />}
                    </g>
                  );
                })}
              </g>
            )}

            {/* Surface normals n and curl F piercing the dome */}
            <g aria-label="Surface normals and curl vectors on S_h">
              {projectedVectors.map((vec) => (
                <g key={vec.key}>
                  {/* curl F piercing through S_h */}
                  <line
                    x1={vec.cTailProj.x}
                    y1={vec.cTailProj.y}
                    x2={vec.cTipProj.x}
                    y2={vec.cTipProj.y}
                    stroke="var(--math-secant)"
                    strokeWidth={2.2}
                    strokeLinecap="round"
                  />
                  {vec.cArrow && (
                    <polygon points={vec.cArrow} fill="var(--math-secant)" />
                  )}

                  {/* Surface unit normal n */}
                  <line
                    x1={vec.baseProj.x}
                    y1={vec.baseProj.y}
                    x2={vec.nTipProj.x}
                    y2={vec.nTipProj.y}
                    stroke="var(--math-area)"
                    strokeWidth={2.3}
                    strokeLinecap="round"
                  />
                  {vec.nArrow && (
                    <polygon points={vec.nArrow} fill="var(--math-area)" />
                  )}

                  <circle
                    cx={vec.baseProj.x}
                    cy={vec.baseProj.y}
                    r={2.8}
                    fill="var(--math-handle-ring)"
                    stroke="var(--math-area)"
                    strokeWidth={1.3}
                  />
                </g>
              ))}
            </g>

            {/* Stage pills */}
            <StageLabelPill
              x={boundaryLabelPos.x}
              y={boundaryLabelPos.y}
              text={`C (${orientation.toUpperCase()})`}
              color="var(--math-tangent)"
            />
            {projectedVectors[0] && (
              <>
                <StageLabelPill
                  x={projectedVectors[0].cTipProj.x + 36}
                  y={projectedVectors[0].cTipProj.y - 6}
                  text="curl F"
                  color="var(--math-secant)"
                />
                <StageLabelPill
                  x={projectedVectors[0].nTipProj.x - 20}
                  y={
                    orientation === 'ccw'
                      ? projectedVectors[0].nTipProj.y - 14
                      : projectedVectors[0].nTipProj.y + 16
                  }
                  text="n"
                  color="var(--math-area)"
                />
              </>
            )}

            {/* Top-left Stokes equality HUD */}
            <g transform="translate(14, 14)" pointerEvents="none">
              <rect
                width={356}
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
                ∬ (curl F)·dS = {formatNum(evaluation.surfaceCurlFlux, 3)} | ∮ F·dr ={' '}
                {formatNum(evaluation.boundaryCirculation, 3)}
              </text>
              <text
                x={12}
                y={43}
                fontSize="10.8"
                fontFamily="var(--font-mono)"
                fill="var(--text-secondary)"
              >
                Area |S_h| = {formatNum(evaluation.surfaceArea, 2)} (
                {formatNum(areaRatio, 2)}x flat disk) | h = {formatNum(domeHeight, 2)}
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
            <span className="legend-swatch" style={{ background: 'var(--math-tangent)' }} />
            Fixed loop <MathTex tex={String.raw`C\ (r=1.8,\, z=0)`} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-area)' }} />
            Dome <MathTex tex={String.raw`S_h`} /> &amp; unit normal <MathTex tex={String.raw`\vec{n}`} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-secant)' }} />
            <MathTex tex={String.raw`\operatorname{curl}\vec{F}`} /> piercing <MathTex tex={String.raw`S_h`} />
          </span>
          {showFieldOnC && (
            <span className="legend-item">
              <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
              Field <MathTex tex={String.raw`\vec{F}`} /> on <MathTex tex={String.raw`C`} />
            </span>
          )}
        </div>

        <div className="viz-controls-row" style={{ gridTemplateColumns: '1fr' }}>
          <label className="control-field">
            <div className="control-label-row">
              <span>Dome Height h (morphs S_h while locking C)</span>
              <span className="mono-val">{formatNum(domeHeight, 2)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={DOME_H_MIN}
              max={DOME_H_MAX}
              step={0.02}
              value={domeHeight}
              onChange={(e) => {
                setDomeHeight(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </label>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Morph the Dome, Keep the Boundary Fixed</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row" style={{ flexWrap: 'wrap' }}>
            <span>Vector Field</span>
            <MathTex tex={fieldMeta.fieldTex} />
          </div>
          <div className="readout-row" style={{ flexWrap: 'wrap' }}>
            <span>Curl</span>
            <MathTex tex={fieldMeta.curlTex} />
          </div>
          <div className="readout-row">
            <span>Dome Area</span>
            <MathTex
              tex={String.raw`|S_h| = ${formatNum(evaluation.surfaceArea, 2)}\ (\text{disk } ${formatNum(evaluation.flatDiskArea, 2)})`}
            />
          </div>
          <div className="readout-row">
            <span>Surface Curl-Flux</span>
            <MathTex
              tex={String.raw`\iint_{S_h} (\operatorname{curl}\vec{F})\cdot d\vec{S} = ${formatNum(evaluation.surfaceCurlFlux, 3)}`}
            />
          </div>
          <div className="readout-row">
            <span>Boundary Integral</span>
            <MathTex
              tex={String.raw`\oint_C \vec{F}\cdot d\vec{r} = ${formatNum(evaluation.boundaryCirculation, 3)}`}
            />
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

export default StokesTheoremCurlLoopViz;
