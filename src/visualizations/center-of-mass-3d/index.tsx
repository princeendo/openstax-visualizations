import { useState, useId } from 'react';
import { MathTex } from '../../components/MathTex';
import { clamp } from '../shared/plot';
import {
  LinkedPlot,
  Picker,
  Slider,
  active,
  curve,
  first,
  ink,
  num,
  paper,
  second,
  tangent,
} from '../shared/LinkedPlot';
import {
  layeredBox,
  computeLaminaProperties,
  getDefaultHotspot,
  getLaminaBoundaryPolygon,
  getLaminaBoundingBox,
  sampleLaminaDensityCells,
  type LaminaPreset,
} from './math';

const models = [
  { id: 'box', label: 'Layered solid' },
  { id: 'triangle', label: 'Triangle' },
  { id: 'semicircle', label: 'Semicircle' },
  { id: 'l-bracket', label: 'L-bracket' },
] as const;
function Solid() {
  const [height, H] = useState(0.75);
  const { zBar, mass, ix, iz } = layeredBox(height);
  const Y = (z: number) => 228 - 62 * z;
  function box(low: number, high: number, color: string) {
    const a = Y(high),
      b = Y(low);
    return (
      <g stroke={color} fill={color} fillOpacity={color === curve ? 0.06 : 0.49}>
        <path d={`M56 ${a + 14}h124l44 -28h-124Z`} />
        <path d={`M56 ${a + 14}h124V${b + 14}H56Z`} />
        <path d={`M180 ${a + 14}l44 -28V${b - 14}l-44 28Z`} />
      </g>
    );
  }
  return (
    <>
      <p>Drag the dense layer upward. Which axis gets harder to spin around?</p>
      <LinkedPlot
        height={356}
        label="Drag the horizontal layer vertically. Compare inertia about the bottom x-axis and central z-axis."
        drag={(_, y, __, sy) => {
          if (sy < 255) H(clamp((228 - y) / 62, 0.25, 2.75));
        }}
      >
        <path
          d="M56 242L100 214H224 M100 214V28"
          stroke={curve}
          strokeDasharray="4 3"
          fill="none"
        />
        {box(0, 3, curve)}
        <path d="M140 249V12" stroke={second} strokeWidth={2.5} strokeDasharray="5 3" />
        <text x={148} y={18} fill={second}>
          z
        </text>
        <path d="M28 228H245" stroke={first} strokeWidth={2.5} />
        <text x={251} y={232} fill={first}>
          x
        </text>
        {box(height - 0.25, height + 0.25, tangent)}
        <path d={`M140 ${Y(zBar)}H235`} stroke={active} strokeDasharray="4 2" />
        <circle cx={140} cy={Y(zBar)} r={5} fill={active} stroke={paper} />
        <text x={238} y={Y(zBar) + 4} fill={active}>
          z̄ ≈ {num(zBar)}
        </text>
        <path d={`M13 ${Y(height)}H46`} stroke={tangent} strokeWidth={3} />
        <text x={14} y={Y(height) - 7} fill={tangent}>
          {num(height)}
        </text>
        <text x={12} y={266}>
          Density 5 in layer · 1 elsewhere · Mass {mass}
        </text>
        {[
          [ix, first, 'x'],
          [iz, second, 'z'],
        ].map(([value, color, label], i) => (
          <g key={i} transform={`translate(12 ${294 + 35 * i})`}>
            <text y={4} fill={String(color)}>
              I
              <tspan baselineShift="sub" fontSize={11}>
                {label}
              </tspan>
            </text>
            <path d="M22 0H225" stroke={ink} opacity=".15" strokeWidth={11} />
            <path d={'M22 0h' + 1.84 * Number(value)} stroke={String(color)} strokeWidth={11} />
            <text x={234} y={4}>
              ≈ {num(Number(value))}
            </text>
          </g>
        ))}
      </LinkedPlot>
      <Slider label="Layer center z" min={0.25} max={2.75} value={height} change={H} />
      <div className="preset-pills">
        {[0.25, 1.5, 2.75].map((v, i) => (
          <button className="btn btn-sm" key={i} onClick={() => H(v)}>
            {['Bottom', 'Middle', 'Top'][i]}
          </button>
        ))}
      </div>
    </>
  );
}
function Plate({ id }: { id: LaminaPreset }) {
  const clip = useId();
  const [kx, X] = useState(0),
    [ky, Y] = useState(0),
    [weight, W] = useState(id === 'l-bracket' ? 0 : 3);
  const [pos, P] = useState(getDefaultHotspot(id));
  const density = { kx, ky, hotspot: { ...pos, weight } };
  const { xMin, xMax, yMax } = getLaminaBoundingBox(id);
  const p = computeLaminaProperties(id, density, 180);
  const cells = sampleLaminaDensityCells(id, density, 48);
  const s = id === 'semicircle' ? 60 : 73;
  const ox = 160 - (s * (xMax + xMin)) / 2;
  const x = (u: number) => ox + s * u,
    y = (v: number) => 247 - s * v;
  const points = getLaminaBoundaryPolygon(id)
    .map((a) => x(a.x) + ',' + y(a.y))
    .join(' ');
  return (
    <>
      <p>Drag to concentrate mass. Can the balance point sit outside the plate?</p>
      <LinkedPlot
        height={352}
        label="Drag the density hotspot across the plate. A ring marks the geometric centroid."
        drag={(u, v, _, sy) => {
          if (sy > 263) return;
          P({ x: clamp((u - ox) / s, xMin, xMax), y: clamp((247 - v) / s, 0, yMax) });
          if (!weight) W(3);
        }}
      >
        <defs>
          <clipPath id={clip}>
            <polygon points={points} />
          </clipPath>
        </defs>
        <polygon points={points} fill={curve} fillOpacity=".12" stroke={curve} strokeWidth={2} />
        <g clipPath={'url(#' + clip + ')'}>
          {cells.map((c, i) => (
            <rect
              key={i}
              x={x(c.x - c.dx / 2)}
              y={y(c.y + c.dy / 2)}
              width={s * c.dx + 0.25}
              height={s * c.dy + 0.25}
              fill={curve}
              opacity={c.normIntensity * 0.8}
            />
          ))}
        </g>
        <path d={`M10 247H308 M${ox} 259V15`} stroke={ink} />
        <text x={308} y={243}>
          x
        </text>
        <text x={ox + 6} y={17}>
          y
        </text>
        {weight > 0 && (
          <path d={`M${x(pos.x) - 9} ${y(pos.y)}h18m-9 -9v18`} stroke={first} strokeWidth={4} />
        )}
        <circle
          cx={x(p.centroidX)}
          cy={y(p.centroidY)}
          r={8}
          fill="none"
          stroke={paper}
          strokeWidth={4}
        />
        <circle
          cx={x(p.centroidX)}
          cy={y(p.centroidY)}
          r={8}
          fill="none"
          stroke={ink}
          strokeWidth={2}
        />
        <circle cx={x(p.xBar)} cy={y(p.yBar)} r={5} fill={active} stroke={paper} />
        <text x={12} y={278}>
          ○ Centroid ● Balance point + Hotspot
        </text>
        <text x={12} y={300}>
          Center ≈ ({num(p.xBar)}, {num(p.yBar)}) · {p.centerInsideLamina ? 'inside' : 'outside'}
        </text>
        <text x={12} y={322}>
          Mass ≈ {num(p.mass)} · Mₓ ≈ {num(p.mx)} · Mᵧ ≈ {num(p.my)}
        </text>
        <text x={12} y={344}>
          Iₓ ≈ {num(p.ix)} · Iᵧ ≈ {num(p.iy)} · I₀ ≈ {num(p.i0)}
        </text>
      </LinkedPlot>
      <div className="preset-pills">
        <button
          className="btn btn-sm"
          onClick={() => {
            X(0);
            Y(0);
            W(0);
          }}
        >
          Uniform density
        </button>
      </div>
      <Slider label="Hotspot weight" min={0} max={4} value={weight} change={W} />
      <Slider
        label="Hotspot x"
        min={xMin}
        max={xMax}
        value={pos.x}
        change={(u) => P({ ...pos, x: u })}
      />
      <Slider
        label="Hotspot y"
        min={0}
        max={yMax}
        value={pos.y}
        change={(v) => P({ ...pos, y: v })}
      />
      <Slider label="Density tilt x" min={-0.4} max={0.8} step={0.05} value={kx} change={X} />
      <Slider label="Density tilt y" min={-0.4} max={0.8} step={0.05} value={ky} change={Y} />
    </>
  );
}
export function CenterOfMass3DViz() {
  const [m, M] = useState<(typeof models)[number]>(models[0]);
  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <Picker models={models} current={m} choose={M} />
        {m.id === 'box' ? <Solid /> : <Plate key={m.id} id={m.id} />}
      </div>
      <aside className="surface-card viz-guide-panel">
        {m.id === 'box' ? (
          <>
            <h2 className="panel-heading">Which distances change?</h2>
            <p>
              The box spans −1 to 1 in x and y, and 0 to 3 in z. A layer of thickness ½ adds 8 units
              of mass. Move it from bottom to top and follow the dot.
            </p>
            <MathTex tex="\bar z=\frac{1}{M}\iiint z\rho\,dV" />
            <p>
              The vertical z-axis runs through the middle. The x-axis passes through the floor
              center. Each bit of mass contributes its squared distance from the chosen axis times
              its mass.
            </p>
            <MathTex tex="I_x=\iiint(y^2+z^2)\rho\,dV" />
            <MathTex tex="I_z=\iiint(x^2+y^2)\rho\,dV" />
            <p>
              Raising the layer preserves every horizontal distance to the z-axis. Which term in the
              other integral grows?
            </p>
          </>
        ) : (
          <>
            <h2 className="panel-heading">Where would the plate balance?</h2>
            <p>
              Start with uniform density on the L-bracket. Drag toward one arm. The ring follows the
              shape alone, while the dot follows the mass.
            </p>
            <p>
              Stronger shading marks greater density within this plate. The tilts add a linear
              change to density 1. The hotspot adds a Gaussian bump. Density stays at least 0.08.
            </p>
            <MathTex tex="(\bar x,\bar y)=(M_y/M,M_x/M)" />
            <p>
              The grid estimates moments about the coordinate axes. For the perpendicular axis
              through the origin, I₀ = Iₓ + Iᵧ. Compare the solid, where height also matters.
            </p>
          </>
        )}
      </aside>
    </div>
  );
}
export default CenterOfMass3DViz;
