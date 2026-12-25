import { useEffect, useState, useMemo } from 'react';
import { MathTex } from '../../components/MathTex';
import {
  LinkedPlot,
  Slider,
  Picker,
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
import { localFlow, PROBE_FIELDS, sampleRingFlux } from './math';
const X = (x: number) => 160 + 34 * x,
  Y = (y: number) => 116 - 34 * y;
export function DivergenceCurlProbeViz() {
  const [m, M] = useState(PROBE_FIELDS[2]),
    [pos, P] = useState(m.defaultPos),
    [radius, R] = useState(0.55);
  const [playing, play] = useState(
      () => !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    ),
    [phase, set] = useState(0.7);
  const { x, y } = pos,
    e = m.evaluate(x, y);
  const duration = m.id === 'dipole' ? 0.11 : 1.25;
  const t = phase * duration,
    f = localFlow(e, t);
  useEffect(() => {
    if (!playing) return;
    let id = 0,
      last = performance.now();
    function frame(now: number) {
      const dt = Math.min(0.06, (now - last) / 1000);
      last = now;
      set((v) => (v + dt / 4) % 1);
      id = requestAnimationFrame(frame);
    }
    id = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(id);
  }, [playing]);
  const arrows = useMemo(
    () =>
      Array.from({ length: 117 }, (_, i) => {
        const x = ((i % 13) - 6) * 0.7,
          y = (Math.floor(i / 13) - 4) * 0.72;
        const { vx, vy } = m.evaluate(x, y);
        const k = 16 / (1 + Math.hypot(vx, vy)),
          p = { x: X(x), y: Y(y) };
        return (
          <ScreenArrow
            key={i}
            from={p}
            to={{ x: p.x + k * vx, y: p.y - k * vy }}
            color={curve}
            width={1.5}
          />
        );
      }),
    [m],
  );
  const ring = sampleRingFlux(m, x, y, radius, 96);
  const matrix = `matrix(${f.xx} ${-f.yx} ${-f.xy} ${f.yy} 0 0)`;
  function probe(size: number) {
    return (
      <g>
        <circle r={size} fill="none" stroke={ink} strokeDasharray="3 3" />
        <g transform={matrix}>
          <circle
            r={size}
            fill={second}
            fillOpacity=".21"
            stroke={second}
            strokeWidth={2}
            vectorEffect="non-scaling-stroke"
          />
        </g>
        <g transform={`rotate(${(-f.wheelAngle * 180) / Math.PI})`}>
          {[0, 90, 180, 270].map((a) => (
            <path
              key={a}
              transform={`rotate(${a})`}
              d={`M0 0h${size * 0.6}m0 ${-size * 0.14}v${size * 0.28}`}
              stroke={first}
              strokeWidth={size * 0.095}
            />
          ))}
          <circle cx={size * 0.6} r={size * 0.12} fill={tangent} />
        </g>
        <circle r={3} fill={active} />
      </g>
    );
  }
  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <Picker
          current={m}
          models={PROBE_FIELDS}
          choose={(v) => {
            M(v);
            P(v.defaultPos);
            set(0.7);
          }}
        />
        <p>Drag the probe. Can the wheel turn while the ring keeps its area?</p>
        <LinkedPlot
          height={405}
          label="Move both instruments together. The enlarged ring and wheel share the same center."
          drag={(u, v, _, sy) => {
            if (sy <= 232)
              P({ x: clamp((u - 160) / 34, -3.4, 3.4), y: clamp((116 - v) / 34, -2.4, 2.4) });
          }}
        >
          <path d="M0 116H320 M160 0V232" stroke={ink} opacity=".38" />
          <text x={309} y={111}>
            x
          </text>
          <text x={165} y={12}>
            y
          </text>
          {arrows}
          <path d={`M${X(x)} ${Y(y)}L80 244`} stroke={active} strokeDasharray="3 4" />
          <circle
            cx={X(x)}
            cy={Y(y)}
            r={34 * radius}
            stroke={active}
            strokeWidth={1.5}
            fill="none"
            strokeDasharray="2 3"
          />
          <g transform={`translate(${X(x)} ${Y(y)})`}>{probe(13)}</g>
          <path d="M6 235H314" stroke={ink} opacity=".5" />
          <g transform="translate(80 318)">{probe(37)}</g>
          <text x={158} y={262}>
            Local time ≈ {num(t)}
          </text>
          <g fill={second}>
            <text x={158} y={289}>
              Divergence ≈ {num(e.divergence)}
            </text>
            <text x={158} y={308}>
              Area × {num(f.areaRatio)}
            </text>
          </g>
          <g fill={first}>
            <text x={158} y={338}>
              Curl ≈ {num(e.curl)}
            </text>
            <text x={158} y={357}>
              Turn ≈ {num(f.wheelAngle)} rad
            </text>
          </g>
          <text x={160} y={393} textAnchor="middle">
            Dashed circle · initial shape
          </text>
        </LinkedPlot>
        <div className="preset-pills">
          <button className="btn btn-sm" onClick={() => play(!playing)}>
            {playing ? 'Pause' : 'Play'}
          </button>
          <button
            className="btn btn-sm"
            onClick={() => {
              play(false);
              set(0);
            }}
          >
            Reset time
          </button>
          {m.id === 'dipole' &&
            [-1.4, 1.4].map((u) => (
              <button key={u} className="btn btn-sm" onClick={() => P({ x: u, y: 0 })}>
                {u < 0 ? 'Source' : 'Sink'}
              </button>
            ))}
        </div>
        <Slider
          label="Local time"
          value={t}
          min={0}
          max={duration}
          change={(v) => {
            play(false);
            set(v / duration);
          }}
        />
        <Slider label="Probe x" min={-3.4} max={3.4} value={x} change={(x) => P({ x, y })} />
        <Slider label="Probe y" min={-2.4} max={2.4} value={y} change={(y) => P({ x, y })} />
        <Slider label="Flux sampling radius" min={0.1} max={0.85} value={radius} change={R} />
        <div>Outward flux / disk area ≈ {num(ring.averageNormalFluxDensity)}</div>
      </div>
      <aside className="surface-card viz-guide-panel">
        <h2 className="panel-heading">Spin or spread?</h2>
        <MathTex tex={m.formulaTex} />
        <p>
          Pause the shear. The upper half moves faster to the right than the lower half. Follow the
          dot on the wheel and compare the tilted ring with its starting circle.
        </p>
        <p>
          Both instruments use the local velocity gradient at the dot. We remove translation, hold
          that gradient fixed and replay the same interval. Arrows on the map are shortened for
          readability.
        </p>
        <div>Area growth rate per unit area</div>
        <MathTex tex="\operatorname{div} F=P_x+Q_y" />
        <div>Counterclockwise angular speed</div>
        <MathTex tex="\omega=(Q_x-P_y)/2" />
        <p>
          Try the source and sink. The outer dotted circle samples actual flow across its edge.
          Shrink it and compare flux per area with divergence at the center.
        </p>
      </aside>
    </div>
  );
}
export default DivergenceCurlProbeViz;
