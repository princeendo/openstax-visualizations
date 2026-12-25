import { useState, useMemo, useEffect, useRef, type PointerEvent } from 'react';
import { MathTex } from '../../components/MathTex';
import {
  Picker,
  Slider,
  ink,
  curve,
  active,
  first,
  second,
  tangent,
  paper,
} from '../shared/LinkedPlot';
import { ScreenArrow } from '../shared/ScreenArrow';
import { useOrbitCamera } from '../shared/useOrbitCamera';
import { clamp } from '../shared/plot';
import { add3, scale3, build3DPolylinePath, project3D, type Vec3 } from '../shared/projection3d';
import {
  STOKES_FIELDS,
  computeStokesEvaluation,
  exactDomeSurfaceArea,
  sampleBoundaryCircle,
  sampleBoundaryArrows,
  sampleDomeQuads,
  sampleDomeVectors,
  DOME_H_MAX,
  type BoundaryOrientation,
} from './math';

const ring = sampleBoundaryCircle();
const fmt = (n: number) => n.toFixed(3);
export function StokesTheoremCurlLoopViz() {
  const [field, F] = useState(STOKES_FIELDS[0]),
    [orientation, O] = useState<BoundaryOrientation>('ccw');
  const [h, H] = useState(1.35),
    [disk, D] = useState(false),
    [preview, show] = useState(false),
    [vectors, V] = useState(false);
  const orbit = useOrbitCamera({ yaw: 0.7, pitch: 0.48 });
  const cam = {
    yaw: orbit.yaw,
    pitch: orbit.pitch,
    cx: 160,
    cy: 174,
    scale: 54,
    distance: Infinity,
  };
  const proj = (p: Vec3) => project3D(p, cam);
  const apex = proj({ x: 0, y: 0, z: h });
  const drag = useRef({ y: 0, h: 0 });
  const e = useMemo(
    () => computeStokesEvaluation(field.id, h, orientation),
    [field, h, orientation],
  );
  const flat = useMemo(
    () => computeStokesEvaluation(field.id, 0, orientation),
    [field, orientation],
  );
  const compare = disk || preview;
  useEffect(() => {
    if (!preview) return;
    const id = setTimeout(() => show(false), 1800);
    return () => clearTimeout(id);
  }, [preview, h]);
  function change(v: number) {
    H(Math.round(v * 100) / 100);
    show(!disk);
  }
  function lift(ev: PointerEvent<SVGCircleElement>) {
    const node = ev.currentTarget;
    const y = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(
      node.getScreenCTM()!.inverse(),
    ).y;
    if (ev.type === 'pointerdown') {
      ev.stopPropagation();
      node.setPointerCapture(ev.pointerId);
      drag.current = { y, h };
    } else if (node.hasPointerCapture(ev.pointerId)) {
      change(
        clamp(
          drag.current.h + (drag.current.y - y) / (cam.scale * Math.cos(cam.pitch)),
          0,
          DOME_H_MAX,
        ),
      );
    }
  }
  const boundary = build3DPolylinePath(ring, cam);
  const arrows = sampleBoundaryArrows(field.id, orientation);
  const quads = sampleDomeQuads(field.id, h, orientation, cam);
  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <Picker models={STOKES_FIELDS} current={field} choose={F} />
        <p>Drag the top dot upward. Will the larger surface collect more curl flux?</p>
        <div className="svg-stage-wrap">
          <svg
            className="viz-svg"
            style={{
              aspectRatio: '320 / 387',
              maxWidth: 500,
              margin: 'auto',
              touchAction: 'none',
              cursor: 'grab',
            }}
            role="img"
            aria-label="Drag the apex to change height. The oriented boundary stays pinned. Drag elsewhere to orbit."
            viewBox="0 0 320 387"
            fontSize={12}
            fill={ink}
            {...orbit.orbitHandlers}
          >
            {quads.map((q, i) => (
              <polygon
                key={i}
                points={q.svgPoints}
                stroke={curve}
                strokeWidth={0.52}
                fill={curve}
                fillOpacity={0.09 + 0.16 * Math.abs(q.curlDotN)}
              />
            ))}
            {compare && (
              <g>
                <path d={boundary + 'Z'} fill={second} fillOpacity=".38" />
                {sampleDomeQuads(field.id, 0, orientation, cam, 4, 16).map((q, i) => (
                  <polygon
                    key={i}
                    points={q.svgPoints}
                    stroke={second}
                    strokeWidth={0.7}
                    fill="none"
                  />
                ))}
              </g>
            )}
            {vectors &&
              sampleDomeVectors(field.id, h, orientation)
                .slice(1, 5)
                .map(({ pos, unitNormal, curl }, i) => (
                  <g key={i}>
                    <ScreenArrow
                      from={proj(pos)}
                      to={proj(add3(pos, scale3(unitNormal, 0.53)))}
                      color={curve}
                      dashed
                    />
                    <ScreenArrow
                      from={proj(pos)}
                      to={proj(add3(pos, scale3(curl, 0.24)))}
                      color={tangent}
                    />
                  </g>
                ))}
            <path d={boundary} fill="none" stroke={first} strokeWidth={2.5} />
            {arrows.map(({ pos, tangentDir, field }, i) => (
              <g key={i}>
                {vectors && (
                  <ScreenArrow
                    from={proj(pos)}
                    to={proj(add3(pos, scale3(field, 0.4)))}
                    color={ink}
                  />
                )}
                <ScreenArrow
                  from={proj(pos)}
                  to={proj(add3(pos, scale3(tangentDir, 0.32)))}
                  color={first}
                  width={3}
                />
              </g>
            ))}
            <path d={`M160 174V${apex.y}`} stroke={active} strokeDasharray="3 3" />
            <circle cx={160} cy={apex.y} r={7} fill={active} stroke={paper} strokeWidth={2} />
            <circle
              cx={160}
              cy={apex.y}
              r={20}
              fill="transparent"
              onPointerDown={lift}
              onPointerMove={lift}
              style={{ cursor: 'ns-resize' }}
            />
            <text x={9} y={22} fill={first}>
              Fixed rim · R = 1.8
            </text>
            <path d="M8 293H312" stroke={ink} opacity=".45" />
            <text x={10} y={312}>
              Surface
            </text>
            <text x={116} y={312}>
              Area
            </text>
            <text x={219} y={312}>
              Curl flux
            </text>
            {[
              { data: e, label: 'Dome', color: curve },
              { data: flat, label: 'Flat disk', color: second },
            ].map(({ data, label, color }, i) => {
              return (
                <g key={i} fill={color} transform={`translate(0 ${332 + 20 * i})`}>
                  <text x={10}>{label}</text>
                  <text x={116}>{fmt(exactDomeSurfaceArea(data.domeHeight))}</text>
                  <text x={219}>{fmt(data.surfaceCurlFlux)}</text>
                </g>
              );
            })}
            <text x={10} y={377} fill={first}>
              Boundary circulation
            </text>
            <text x={219} y={377} fill={first}>
              {fmt(e.boundaryCirculation)}
            </text>
          </svg>
        </div>
        <Slider
          label="Dome height"
          min={0}
          max={DOME_H_MAX}
          step={0.01}
          value={h}
          change={change}
        />
        <div className="preset-pills">
          <button
            className="btn btn-sm"
            aria-pressed={disk}
            onClick={() => {
              show(false);
              D(!disk);
            }}
          >
            {disk ? 'Hide disk' : 'Keep disk visible'}
          </button>
          <button className="btn btn-sm" onClick={() => change(0)}>
            Flatten
          </button>
          <button className="btn btn-sm" onClick={() => change(2.4)}>
            Tall dome
          </button>
          {(['ccw', 'cw'] as const).map((o) => (
            <button
              key={o}
              className={'btn btn-sm ' + (o === orientation ? 'is-selected' : '')}
              aria-pressed={orientation === o}
              onClick={() => O(o)}
            >
              {o.toUpperCase()}
            </button>
          ))}
          <button className="btn btn-sm" onClick={() => V(!vectors)}>
            {vectors ? 'Hide vectors' : 'Show vectors'}
          </button>
          <button className="btn btn-sm" onClick={orbit.resetView}>
            Reset view
          </button>
        </div>
        {vectors && (
          <p>
            <span style={{ color: curve }}>┄ Normal</span> ·{' '}
            <span style={{ color: tangent }}>Curl</span> ·{' '}
            <span style={{ color: ink }}>Field on rim</span>
          </p>
        )}
      </div>
      <aside className="surface-card viz-guide-panel">
        <h2 className="panel-heading">Two surfaces, one rim</h2>
        <p>
          The flat disk appears as you change height. Keep it visible and rotate the view. Every rim
          point stays at z = 0, even as the dome grows.
        </p>
        <MathTex tex={field.fieldTex} />
        <MathTex tex={field.curlTex} />
        <p>
          Follow the rim arrows from above. Counterclockwise travel pairs with upward normals.
          Reverse the trip and check which numbers change sign.
        </p>
        <p>
          Show the vectors. The horizontal part of curl contributes opposite amounts on opposite
          slopes. The vertical part counts the projected disk area.
        </p>
        <MathTex tex="\iint_S(\nabla\times F)\cdot n\,dS=\oint_C F\cdot dr" />
      </aside>
    </div>
  );
}
export default StokesTheoremCurlLoopViz;
