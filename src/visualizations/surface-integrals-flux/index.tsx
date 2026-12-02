import { useMemo, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { clamp, formatNum } from '../shared/plot';
import {
  add3,
  arrowHead2D,
  build3DPolylinePath,
  norm3,
  project3D,
  scale3,
  type Camera3D,
  type Vec3,
} from '../shared/projection3d';
import { Axes3D } from '../shared/Axes3D';
import { useOrbitCamera } from '../shared/useOrbitCamera';
import {
  evaluateSurfaceFlux,
  FLUX_FIELDS,
  FLUX_SURFACES,
  type FluxFieldId,
  type FluxQuad,
  type FluxSurfaceId,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  surfaceId: FluxSurfaceId;
  fieldId: FluxFieldId;
  tilt: number;
  windAngleDeg: number;
  orientation: 1 | -1;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'zero-flux-tangent',
    title: '1. Wind along the surface gives zero flux',
    description:
      'At α = 45°, the wind lies in the plane and is perpendicular to its normal. Its projection onto the normal is zero.',
    surfaceId: 'tilted-plane',
    fieldId: 'angled-wind',
    tilt: 1.0,
    windAngleDeg: 45,
    orientation: 1,
  },
  {
    id: 'maximum-flux-normal',
    title: '2. Wind along the normal gives maximum flux',
    description:
      'Turn the same wind from 45° to −45°. The speed and area stay fixed. The full wind vector now points through the surface.',
    surfaceId: 'tilted-plane',
    fieldId: 'angled-wind',
    tilt: 1.0,
    windAngleDeg: -45,
    orientation: 1,
  },
  {
    id: 'flip-orientation',
    title: '3. Flipping orientation (−n) negates flux',
    description:
      'Reverse the unit normal to −n on the Hemisphere in Radial Outflow: every outward tile flips to negative inward flux, negating ∬_S F · dS while area stays unchanged.',
    surfaceId: 'hemisphere',
    fieldId: 'radial',
    tilt: 0,
    windAngleDeg: 0,
    orientation: -1,
  },
  {
    id: 'disk-shadow',
    title: '4. Curved cap matches flat disk shadow',
    description:
      'In Vertical Updraft ⟨0, 0, 1.2⟩, the curved Paraboloid Cap intercepts 1.2 · π(2)² = 4.8π ≈ 15.08—the exact same flux as its flat circular z = 0 shadow!',
    surfaceId: 'paraboloid',
    fieldId: 'updraft',
    tilt: 0,
    windAngleDeg: 0,
    orientation: 1,
  },
];

function WindProjection({ quad, camera, vectorScale }: {
  quad: FluxQuad;
  camera: Camera3D;
  vectorScale: number;
}) {
  const { center, normal, fieldVec, fluxDensity } = quad;
  const length = 1.1 * vectorScale;
  const start = project3D(center, camera);
  const windTip = project3D(add3(center, scale3(fieldVec, length)), camera);
  const normalTip = project3D(add3(center, scale3(normal, length * 1.4)), camera);
  const projectionTip = project3D(add3(center, scale3(normal, length * fluxDensity)), camera);
  const hasComponent = Math.abs(fluxDensity) > 1e-10;

  return (
    <g pointerEvents="none">
      <line x1={start.x} y1={start.y} x2={normalTip.x} y2={normalTip.y}
        stroke="var(--math-curve)" strokeWidth={3.8} strokeDasharray="5 3" />
      <polygon points={arrowHead2D(start, normalTip, 9)} fill="var(--math-curve)" />
      <line x1={start.x} y1={start.y} x2={windTip.x} y2={windTip.y}
        stroke="var(--math-secant)" strokeWidth={2.7} />
      <polygon points={arrowHead2D(start, windTip, 8)} fill="var(--math-secant)" />
      <line x1={windTip.x} y1={windTip.y} x2={projectionTip.x} y2={projectionTip.y}
        stroke="var(--text-secondary)" strokeWidth={1.5} strokeDasharray="4 4" />
      {hasComponent && (
        <>
          <line x1={start.x} y1={start.y} x2={projectionTip.x} y2={projectionTip.y}
            stroke="var(--math-tangent)" strokeWidth={1.5} strokeDasharray="3 3" />
          <circle cx={projectionTip.x} cy={projectionTip.y} r={4} fill="var(--math-tangent)" />
        </>
      )}
      <circle cx={start.x} cy={start.y} r={4} fill="var(--text-primary)" />
      <g fontSize={13} fontWeight={700} fontFamily="var(--font-sans)" paintOrder="stroke"
        stroke="var(--math-canvas-bg)" strokeWidth={4} strokeLinejoin="round">
        <text x={start.x - 10} y={start.y + 17} textAnchor="end" fill="var(--text-primary)">Surface S</text>
        <text x={normalTip.x} y={normalTip.y - 10} textAnchor="middle" fill="var(--math-curve)">Normal n</text>
        <text x={windTip.x + 8} y={windTip.y + 5} fill="var(--math-secant)">Wind F</text>
        <text x={start.x - 10} y={start.y + 34} textAnchor="end" fill="var(--text-primary)">
          Normal component F · n = {hasComponent ? formatNum(fluxDensity, 3) : '0'}
        </text>
      </g>
    </g>
  );
}

export function SurfaceIntegralsFluxViz() {
  const [surfaceId, setSurfaceId] = useState<FluxSurfaceId>('paraboloid');
  const [fieldId, setFieldId] = useState<FluxFieldId>('angled-wind');
  const [tilt, setTilt] = useState<number>(0.5);
  const [windAngleDeg, setWindAngleDeg] = useState<number>(20);
  const [orientation, setOrientation] = useState<1 | -1>(1);
  const [vectorScale, setVectorScale] = useState<number>(0.75);
  const [activePromptId, setActivePromptId] = useState<string>('');

  const { yaw, pitch, resetView, orbitHandlers, isOrbiting } = useOrbitCamera({
    yaw: 0.68,
    pitch: 0.44,
  });

  const camera: Camera3D = useMemo(
    () => ({
      yaw,
      pitch,
      scale: 76,
      cx: 400,
      cy: 315,
      distance: 18,
    }),
    [yaw, pitch],
  );

  const surfacePreset = useMemo(
    () => FLUX_SURFACES.find((s) => s.id === surfaceId) ?? FLUX_SURFACES[0],
    [surfaceId],
  );
  const fieldPreset = useMemo(
    () => FLUX_FIELDS.find((f) => f.id === fieldId) ?? FLUX_FIELDS[0],
    [fieldId],
  );

  const ev = useMemo(
    () =>
      evaluateSurfaceFlux(
        surfaceId,
        fieldId,
        { tilt, windAngleDeg, orientation, steps: 10 },
        camera,
      ),
    [surfaceId, fieldId, tilt, windAngleDeg, orientation, camera],
  );

  const windSample = surfaceId === 'tilted-plane' && fieldId === 'angled-wind'
    ? ev.quads.find((quad) => quad.i === 4 && quad.j === 4)
    : undefined;

  // Flat z = 0 shadow outline beneath surface
  const shadowOutlinePath = useMemo(() => {
    const pts: Vec3[] = [];
    if (surfacePreset.shadowRadius !== null) {
      const r = surfacePreset.shadowRadius;
      for (let k = 0; k <= 48; k += 1) {
        const th = (k / 48) * 2 * Math.PI;
        pts.push({ x: r * Math.cos(th), y: r * Math.sin(th), z: 0 });
      }
    } else {
      pts.push(
        { x: -1.5, y: -1.5, z: 0 },
        { x: 1.5, y: -1.5, z: 0 },
        { x: 1.5, y: 1.5, z: 0 },
        { x: -1.5, y: 1.5, z: 0 },
        { x: -1.5, y: -1.5, z: 0 },
      );
    }
    return build3DPolylinePath(pts, camera);
  }, [surfacePreset, camera]);

  const applyPrompt = (p: DiscoveryPrompt) => {
    setSurfaceId(p.surfaceId);
    setFieldId(p.fieldId);
    setTilt(p.tilt);
    setWindAngleDeg(p.windAngleDeg);
    setOrientation(p.orientation);
    setActivePromptId(p.id);
  };

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Surface preset">
            {FLUX_SURFACES.map((s) => {
              const active = surfaceId === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  className={`btn btn-sm preset-chip ${active ? 'is-selected is-active' : ''}`}
                  onClick={() => {
                    setSurfaceId(s.id);
                    setActivePromptId('');
                  }}
                >
                  {s.label}
                </button>
              );
            })}
          </div>

          <div className="preset-pills" role="group" aria-label="Vector field preset">
            {FLUX_FIELDS.map((f) => {
              const active = fieldId === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  className={`btn btn-sm preset-chip ${active ? 'is-selected is-active' : ''}`}
                  onClick={() => {
                    setFieldId(f.id);
                    setActivePromptId('');
                  }}
                >
                  {f.label}
                </button>
              );
            })}
          </div>

          <div className="preset-pills">
            <button
              type="button"
              className={`btn btn-sm preset-chip ${orientation === -1 ? 'is-selected is-active' : ''}`}
              aria-pressed={orientation === -1}
              onClick={() => {
                setOrientation((o) => (o === 1 ? -1 : 1));
                setActivePromptId('');
              }}
            >
              Flip Orientation ({orientation === 1 ? '+n' : '−n'})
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
            aria-label="Interactive 3D surface integral and oriented normal flux visualization"
            style={{ cursor: isOrbiting ? 'grabbing' : 'grab' }}
            {...orbitHandlers}
          >
            <rect x={0} y={0} width={SVG_WIDTH} height={SVG_HEIGHT} fill="var(--math-canvas-bg)" />

            <Axes3D camera={camera} range={3.2} />

            {/* Projected shadow footprint on z = 0 */}
            {shadowOutlinePath && (
              <path
                d={shadowOutlinePath}
                fill="var(--math-axis)"
                fillOpacity={0.07}
                stroke="var(--math-axis)"
                strokeWidth={1.4}
                strokeDasharray="5 4"
                style={{ pointerEvents: 'none' }}
              />
            )}

            {/* Depth-sorted surface quads + representative normal & field arrows */}
            <g style={{ pointerEvents: 'none' }}>
              {ev.quads.map((quad) => {
                const absDens = Math.abs(quad.fluxDensity);
                const maxDens = Math.max(0.25, ev.maxAbsFluxDensity);
                const normIntensity = clamp(absDens / maxDens, 0, 1);

                const isNearZero = absDens <= 0.03;
                const fill = isNearZero
                  ? 'var(--bg-subtle)'
                  : quad.fluxDensity > 0
                    ? 'var(--math-area)'
                    : 'var(--math-tangent)';
                const fillOpacity = isNearZero
                  ? clamp(0.28 + 0.25 * quad.shade, 0.2, 0.56)
                  : clamp(0.18 + 0.54 * normIntensity * quad.shade, 0.18, 0.8);

                const pCenter = project3D(quad.center, camera);
                const normalTip = project3D(
                  add3(quad.center, scale3(quad.normal, 0.72 * vectorScale)),
                  camera,
                );
                const fMag = norm3(quad.fieldVec);
                const fieldTip = project3D(
                  add3(quad.center, scale3(quad.fieldVec, 0.58 * vectorScale)),
                  camera,
                );

                const normalHead = arrowHead2D(pCenter, normalTip, 7.2);
                const fieldHead = fMag > 0.05 ? arrowHead2D(pCenter, fieldTip, 7.2) : '';

                return (
                  <g key={`q-${quad.i}-${quad.j}`}>
                    <polygon
                      points={quad.svgPoints}
                      fill={fill}
                      fillOpacity={fillOpacity}
                      stroke="var(--math-grid-major)"
                      strokeWidth={0.65}
                      strokeOpacity={0.75}
                    />
                    {quad.showVectorPair && !windSample && (
                      <g>
                        <line
                          x1={pCenter.x}
                          y1={pCenter.y}
                          x2={normalTip.x}
                          y2={normalTip.y}
                          stroke="var(--math-curve)"
                          strokeWidth={2}
                          strokeLinecap="round"
                        />
                        {normalHead && <polygon points={normalHead} fill="var(--math-curve)" />}

                        {fMag > 0.05 && (
                          <>
                            <line
                              x1={pCenter.x}
                              y1={pCenter.y}
                              x2={fieldTip.x}
                              y2={fieldTip.y}
                              stroke="var(--math-secant)"
                              strokeWidth={2}
                              strokeLinecap="round"
                            />
                            {fieldHead && <polygon points={fieldHead} fill="var(--math-secant)" />}
                          </>
                        )}
                      </g>
                    )}
                  </g>
                );
              })}
            </g>

            {windSample && <WindProjection quad={windSample} camera={camera} vectorScale={vectorScale} />}

            {/* Floating status pill */}
            <g style={{ pointerEvents: 'none' }}>
              <rect
                x={14}
                y={14}
                width={318}
                height={32}
                rx={10}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
              />
              <text
                x={26}
                y={34}
                fill="var(--text-primary)"
                fontSize="12"
                fontWeight="600"
                fontFamily="var(--font-mono)"
              >
                {`Drag anywhere to orbit | Flux = ${formatNum(ev.totalFlux, 2)}`}
              </text>
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-area)' }} />
            Positive flux (<MathTex tex={String.raw`\vec{F}\cdot\vec{n} > 0`} />)
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-tangent)' }} />
            Negative flux (<MathTex tex={String.raw`\vec{F}\cdot\vec{n} < 0`} />)
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            Unit normal <MathTex tex={String.raw`\vec{n}`} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-secant)' }} />
            Field <MathTex tex={String.raw`\vec{F}`} />
          </span>
        </div>

        <div className="viz-controls-row">
          <label className="control-field">
            <span className="control-label-row">
              <span>Plane Tilt m</span>
              <span className="mono-val">
                {surfaceId === 'tilted-plane' ? formatNum(tilt, 1) : 'N/A'}
              </span>
            </span>
            <input
              className="range-slider"
              type="range"
              min={-1.2}
              max={1.2}
              step={0.1}
              value={tilt}
              disabled={surfaceId !== 'tilted-plane'}
              onChange={(e) => {
                setTilt(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </label>

          <label className="control-field">
            <span className="control-label-row">
              <span>Wind Angle α</span>
              <span className="mono-val">
                {fieldId === 'angled-wind' ? `${windAngleDeg}°` : 'N/A'}
              </span>
            </span>
            <input
              className="range-slider"
              type="range"
              min={-90}
              max={180}
              step={5}
              value={windAngleDeg}
              disabled={fieldId !== 'angled-wind'}
              onChange={(e) => {
                setWindAngleDeg(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </label>

          <label className="control-field">
            <span className="control-label-row">
              <span>Vector Arrow Scale</span>
              <span className="mono-val">{formatNum(vectorScale, 2)}×</span>
            </span>
            <input
              className="range-slider"
              type="range"
              min={0.4}
              max={1.3}
              step={0.05}
              value={vectorScale}
              onChange={(e) => setVectorScale(Number(e.target.value))}
            />
          </label>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <span className="eyebrow">Explore → Notice → Connect</span>
        <h2 className="panel-heading">Normal Alignment Drives Surface Flux</h2>

        <div className="math-readout-box">
          <div className="readout-row">
            <MathTex tex={surfacePreset.formulaTex} />
          </div>
          <div className="readout-row">
            <MathTex tex={fieldPreset.formulaTex} />
          </div>
          <div className="readout-row">
            <span>
              Total flux <MathTex tex={String.raw`\iint_S \vec{F}\cdot d\vec{S}`} />
            </span>
            <span className="mono-val">{formatNum(ev.totalFlux, 3)}</span>
          </div>
          <div className="readout-row">
            <span>
              Surface area <MathTex tex={String.raw`\iint_S dS`} />
            </span>
            <span className="mono-val">{formatNum(ev.totalArea, 3)}</span>
          </div>
          <div className="readout-row">
            <span>
              Avg alignment <MathTex tex={String.raw`\operatorname{avg}(\vec{F}\cdot\vec{n})`} />
            </span>
            <span className="mono-val">{formatNum(ev.averageAlignment, 3)}</span>
          </div>
          <div className="readout-row">
            <span>Orientation</span>
            <span className="mono-val">
              {orientation === 1 ? '+n (upward / outward)' : '−n (downward / inward)'}
            </span>
          </div>
        </div>

        <div className="insight-callout">
          Each tile adds <MathTex tex={String.raw`(\vec{F}\cdot\vec{n})\,\Delta S`} /> to the total
          flux. Only the component of <MathTex tex={String.raw`\vec{F}`} /> perpendicular to the
          surface (aligned with <MathTex tex={String.raw`\vec{n}`} />) crosses the boundary—tangent
          components contribute zero!
        </div>

        <div className="prompt-list">
          {DISCOVERY_PROMPTS.map((p) => (
            <button
              key={p.id}
              type="button"
              className={`prompt-card ${activePromptId === p.id ? 'is-active' : ''}`}
              onClick={() => applyPrompt(p)}
            >
              <span className="prompt-title">{p.title}</span>
              <span className="prompt-desc">{p.description}</span>
            </button>
          ))}
        </div>
      </aside>
    </div>
  );
}

export default SurfaceIntegralsFluxViz;
