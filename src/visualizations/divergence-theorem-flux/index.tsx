import { useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import {
  Picker,
  Slider,
  LinkedPlot,
  ink,
  curve,
  active,
  first,
  second,
  tangent,
  num,
} from '../shared/LinkedPlot';
import { ScreenArrow } from '../shared/ScreenArrow';
import { clamp } from '../shared/plot';
import { useOrbitCamera } from '../shared/useOrbitCamera';
import { project3D } from '../shared/projection3d';
import {
  DIV_FIELDS,
  computeDivergenceEvaluation,
  sampleShellQuads,
  sampleShellArrows,
  sampleCubeEdges,
  splitCube,
  SOLID_R_MIN,
  SOLID_R_MAX,
  type SolidShape,
} from './math';
const color = (v: number) => (Math.abs(v) < 1e-10 ? ink : v > 0 ? second : tangent);
function signed(x: number) {
  return (x > 1e-10 ? '+' : '') + num(x);
}
export function DivergenceTheoremFluxViz() {
  const [field, F] = useState(DIV_FIELDS[1]),
    [shape, S] = useState<SolidShape>('cube'),
    [r, R] = useState(1.3);
  const [step, stage] = useState(0),
    [fraction, C] = useState(0.4);
  const orbit = useOrbitCamera({ yaw: 0.68, pitch: 0.44 });
  const camera = {
    cx: 160,
    cy: 141,
    yaw: orbit.yaw,
    pitch: orbit.pitch,
    scale: shape === 'cube' ? 35 : 48,
    distance: Infinity,
  };
  const data = useMemo(() => computeDivergenceEvaluation(field.id, shape, r), [field, shape, r]);
  const cut = r * fraction;
  const parts = shape === 'cube' ? splitCube(field.id, data, cut) : [];
  const split = step === 1;
  const Y = (z: number) => 143 - (z * 80) / r;
  const side = (z: number) => `M67 ${z + 14}h136l50 -28H117Z`;
  function block(a: number, b: number) {
    return (
      <g stroke={curve} fill={curve} fillOpacity=".16">
        <path d={side(a)} />
        <path d={side(b)} />
        <path d={`M67 ${a + 14}h136V${b + 14}H67Z M203 ${a + 14}l50 -28V${b - 14}l-50 28Z`} />
        <path d={`M117 ${a - 14}V${b - 14}`} strokeDasharray="3 3" />
      </g>
    );
  }
  const gap = split ? 33 : 0;
  const initialCut = useRef(fraction);
  function shift(v: number) {
    C(clamp(v, -0.8, 0.8));
    stage(1);
  }
  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <Picker models={DIV_FIELDS} current={field} choose={F} />
        <div className="preset-pills">
          {(['cube', 'sphere'] as const).map((s) => (
            <button
              key={s}
              className={'btn btn-sm ' + (s === shape ? 'is-selected' : '')}
              aria-pressed={s === shape}
              onClick={() => {
                S(s);
                stage(0);
              }}
            >
              {s === 'cube' ? 'Cube' : 'Sphere'}
            </button>
          ))}
          {step === 0 && (
            <button className="btn btn-sm" onClick={orbit.resetView}>
              Reset view
            </button>
          )}
        </div>
        <p>
          {shape === 'sphere'
            ? 'Double the radius. What happens to net flux?'
            : step === 0
              ? 'Which faces contribute inflow? Rotate the cube, then split it.'
              : split
                ? 'Drag the cut. Will counting both new faces change the total?'
                : 'Which contributions remain when the boxes rejoin?'}
        </p>
        {step === 0 ? (
          <div className="svg-stage-wrap">
            <svg
              className="viz-svg"
              viewBox="0 0 320 369"
              style={{
                aspectRatio: '320 / 369',
                maxWidth: 510,
                margin: 'auto',
                cursor: 'grab',
                touchAction: 'none',
              }}
              role="img"
              aria-label="Rotate the shell to inspect field arrows and signed surface flux"
              {...orbit.orbitHandlers}
              fill={ink}
              fontSize={12}
            >
              {sampleShellQuads(field.id, shape, r, camera).map((q, i) => (
                <polygon
                  key={i}
                  points={q.svgPoints}
                  fill={color(q.normalFlux)}
                  fillOpacity={0.12 + 0.22 * q.shade}
                  stroke={ink}
                  strokeWidth={0.4}
                />
              ))}
              {shape === 'cube' &&
                sampleCubeEdges(r, camera).map(({ a, b }, i) => {
                  const p = project3D(a, camera),
                    q = project3D(b, camera);
                  return <line key={i} x1={p.x} y1={p.y} x2={q.x} y2={q.y} stroke={ink} />;
                })}
              {sampleShellArrows(field.id, shape, r, camera).map((v, i) => (
                <ScreenArrow
                  key={i}
                  from={project3D(v.base, camera)}
                  to={project3D(v.tip, camera)}
                  color={color(v.normalFlux)}
                  width={1.8}
                />
              ))}
              <text x={15} y={294} fill={second}>
                + Outward
              </text>
              <text x={202} y={294} fill={tangent}>
                − Inward
              </text>
              {data.cubeFaces.map((face, i) => (
                <text
                  key={face.label}
                  textAnchor="middle"
                  x={52 + 108 * Math.floor(i / 2)}
                  y={321 + (i % 2) * 25}
                  fill={color(face.flux)}
                >
                  {face.label} · {signed(face.flux)}
                </text>
              ))}
              {shape === 'sphere' && (
                <>
                  <text x={15} y={321}>
                    {signed(data.outwardFluxPart)}
                  </text>
                  <text x={202} y={321}>
                    {signed(data.inwardFluxPart)}
                  </text>
                  <text x={15} y={351}>
                    Net flux ≈ {num(data.surfaceFlux)}
                  </text>
                </>
              )}
            </svg>
          </div>
        ) : (
          <LinkedPlot
            height={392}
            label="Drag the horizontal cut up and down. Opposite normals mark the two copies of the same internal face."
            drag={(_, y, __, sy, down) => {
              if (down) initialCut.current = fraction;
              if (sy < 280) shift(initialCut.current + (sy - y) / 80);
            }}
          >
            {block(Y(r) - gap, Y(cut) - gap)}
            {block(Y(cut) + gap, Y(-r) + gap)}
            {split ? (
              <>
                {parts.map((part, i) => {
                  const sign = i === 0 ? 1 : -1,
                    base = Y(cut) + sign * gap,
                    x = i === 0 ? 123 : 187;
                  return (
                    <g key={i}>
                      <path
                        d={side(base)}
                        fill={active}
                        fillOpacity=".42"
                        stroke={active}
                        strokeWidth={2}
                      />
                      <ScreenArrow
                        from={{ x, y: base }}
                        to={{ x, y: base - 32 * sign }}
                        color={first}
                        width={3}
                      />
                      <text x={i === 0 ? 84 : 199} y={base - 16 * sign + 4} fill={first}>
                        {i === 0 ? '+z' : '−z'}
                      </text>
                      <text x={i === 0 ? 7 : 256} y={base + 5} fill={color(part.shared)}>
                        {signed(part.shared)}
                      </text>
                    </g>
                  );
                })}
              </>
            ) : (
              <path d={side(Y(cut))} fill="none" stroke={ink} strokeDasharray="3 4" />
            )}
            <text x={160} y={288} textAnchor="middle" fill={first}>
              {split ? 'Outward normals on the common face' : 'Shared flux cancels · net 0'}
            </text>
            {['Box', 'Outer', 'Shared', 'Source'].map((l, i) => (
              <text key={l} x={10 + 78 * i} y={315}>
                {l}
              </text>
            ))}
            {parts.map((part, i) => (
              <g key={i} transform={`translate(0 ${339 + i * 25})`}>
                <text x={10}>{i === 0 ? 'Lower' : 'Upper'}</text>
                <text x={88}>{signed(part.outer)}</text>
                <text x={166} fill={active} textDecoration={split ? 'none' : 'line-through'}>
                  {signed(part.shared)}
                </text>
                <text x={244}>{signed(part.source)}</text>
              </g>
            ))}
          </LinkedPlot>
        )}
        {shape === 'cube' && (
          <div className="preset-pills">
            <button className="btn btn-sm" onClick={() => stage(split ? 2 : 1)}>
              {split ? 'Cancel shared face' : 'Split cube'}
            </button>
            {step > 0 && (
              <button className="btn btn-sm" onClick={() => stage(0)}>
                Face totals
              </button>
            )}
          </div>
        )}
        {step > 0 && (
          <Slider
            label="Cut height z"
            min={-0.8 * r}
            max={0.8 * r}
            value={cut}
            change={(z) => shift(z / r)}
          />
        )}
        <div className="math-readout-box">
          Outer flux ≈ {num(data.surfaceFlux)} · Source sum ≈ {num(data.volumeIntegralDiv)}
        </div>
        <Slider
          label={shape === 'cube' ? 'Half-width R' : 'Radius R'}
          min={SOLID_R_MIN}
          max={SOLID_R_MAX}
          step={0.02}
          value={r}
          change={R}
        />
        <div className="preset-pills">
          {[0.8, 1.6].map((v) => (
            <button className="btn btn-sm" key={v} onClick={() => R(v)}>
              R = {v}
            </button>
          ))}
        </div>
      </div>
      <aside className="surface-card viz-guide-panel">
        <h2 className="panel-heading">Where does the flow go?</h2>
        <MathTex tex={field.fieldTex} />
        <div>
          Divergence = {field.exactDiv} · Volume ≈ {num(data.volume)}
        </div>
        {step === 0 ? (
          <p>
            Arrows show the field with lengths shortened for display. The sign measures flow across
            each patch. A face can have zero net flux even when some flow crosses it.
          </p>
        ) : (
          <>
            <p>
              The gap separates two copies of one horizontal face. The field is the same at both
              copies. The outward normals point in opposite directions.
            </p>
            <p>
              Read each row as outer flux plus shared flux equals the volume times divergence. Add
              both rows. Which terms disappear?
            </p>
            <p>
              Try a centered cut, then switch to the vortex. Can a field with zero divergence
              transport fluid between boxes?
            </p>
          </>
        )}
        <MathTex tex="\iint_{\partial E} F\cdot n\,dS=\iiint_E\nabla\cdot F\,dV" />
        <p>
          Outflow ≈ {num(data.outwardFluxPart)} · Inflow magnitude ≈{' '}
          {num(Math.abs(data.inwardFluxPart))}
        </p>
      </aside>
    </div>
  );
}
export default DivergenceTheoremFluxViz;
