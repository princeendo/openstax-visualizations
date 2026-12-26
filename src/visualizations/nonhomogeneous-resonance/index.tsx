import { useState, useMemo } from 'react';
import { MathTex } from '../../components/MathTex';
import {
  LinkedPlot,
  Slider,
  ink,
  curve,
  first,
  second,
  active,
  tangent,
  num,
  series,
} from '../shared/LinkedPlot';
import { clamp } from '../shared/plot';
import {
  classifyResonanceRegime,
  evaluateSteadyStateGain,
  computePeakResponseGain,
  responseWindow,
  matchedPeaks,
  OMEGA_0,
  OMEGA_MIN,
  OMEGA_MAX,
  ZETA_MAX,
  T_MAX,
} from './math';
const presets = [
  ['Near match', 2.2, 0],
  ['Exact match', 2.5, 0],
  ['One damping step', 2.5, 0.01],
  ['More damping', 2.5, 0.08],
] as const;
const X = (w: number) => 34 + (274 * (w - OMEGA_MIN)) / (OMEGA_MAX - OMEGA_MIN);
const G = (a: number) => 394 - 56 * Math.log10(a / 0.05);
const fmt = (x: number) => (Number.isFinite(x) ? x.toFixed(2) : '∞');
export function NonhomogeneousResonanceViz() {
  const [omega, W] = useState(2.2),
    [z, Z] = useState(0),
    [start, S] = useState(0);
  const [compare, C] = useState(false);
  const matched = omega === OMEGA_0;
  const mode = classifyResonanceRegime(omega, z),
    amp = evaluateSteadyStateGain(omega, z);
  const samples = useMemo(() => responseWindow(omega, z, start), [omega, z, start]);
  const traces = useMemo(() => [0, 0.01].map(matchedPeaks), []);
  const peak = Math.max(...samples.map((s) => Math.abs(s.y)));
  const limit =
    Math.ceil(10 * Math.max(0.1, ...samples.map((s) => s.envelope ?? Math.abs(s.y)))) / 10;
  const Y = (y: number) => 97 - (61 * y) / limit;
  const path = (fn: (s: (typeof samples)[number]) => number) =>
    samples.map((s) => 34 + ((s.t - start) * 274) / T_MAX + ',' + Y(fn(s))).join(' ');
  const spectrum = useMemo(() => {
    // Break the plot at the undamped pole instead of drawing across the asymptote.
    return [OMEGA_MIN, OMEGA_0].map((a, i) => {
      const b = i ? OMEGA_MAX : OMEGA_0;
      return series(600, (f) => {
        const w = a + f * (b - a);
        return [X(w), G(Math.min(20, evaluateSteadyStateGain(w, z)))];
      });
    });
  }, [z]);
  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="preset-pills">
          {presets.map(([label, w, d]) => (
            <button
              key={label}
              className={'btn btn-sm ' + (w === omega && z === d ? 'is-selected' : '')}
              aria-pressed={w === omega && z === d}
              onClick={() => {
                W(w);
                Z(d);
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <p>At ω = 2.5, will one damping step change how high later peaks climb?</p>
        <div className="preset-pills">
          <button className="btn btn-sm" aria-pressed={compare} onClick={() => C(!compare)}>
            {compare ? 'Hide peak comparison' : 'Compare ζ = 0 and 0.01'}
          </button>
          <button className="btn btn-sm" onClick={() => S(start ? 0 : 200)}>
            {start ? 'First 28 s' : 'Jump to 200 s'}
          </button>
        </div>
        {compare && (
          <div className="svg-stage-wrap">
            <svg
              viewBox="0 0 320 163"
              role="img"
              aria-label="Measured absolute peaks at frequency 2.5 over 228 seconds"
              style={{ width: '100%', maxWidth: 510, display: 'block', margin: 'auto' }}
              fontSize={12}
              fill={ink}
            >
              <text x={10} y={17}>
                Sampled |y| peaks · fixed ω = 2.5
              </text>
              {[0, 10, 30, 60].map((v) => (
                <g key={v}>
                  <path d={`M34 ${135 - v * 1.75}h274`} stroke={ink} opacity=".35" />
                  <text x={27} y={139 - v * 1.75} textAnchor="end">
                    {v}
                  </text>
                </g>
              ))}
              <rect
                x={34 + (start * 274) / 228}
                y={30}
                width={(28 * 274) / 228}
                height={105}
                fill={active}
                opacity=".13"
              />
              {traces.map((ps, i) => (
                <polyline
                  key={i}
                  points={ps
                    .map((p) => 34 + (p.t * 274) / 228 + ',' + (135 - Math.abs(p.y) * 1.75))
                    .join(' ')}
                  stroke={i ? second : tangent}
                  strokeWidth={2.5}
                  strokeDasharray={i ? '5 2' : undefined}
                  fill="none"
                />
              ))}
              <text x={114} y={57} fill={tangent}>
                ζ = 0
              </text>
              <text x={216} y={110} fill={second}>
                ζ = 0.01
              </text>
              <text x={34} y={153}>
                0 s
              </text>
              <text x={308} y={153} textAnchor="end">
                228 s
              </text>
            </svg>
          </div>
        )}
        <LinkedPlot
          height={439}
          label="Drag the lower frequency graph to retune the force. The upper graph shows displacement and the drive timing."
          drag={(x, _, __, sy) => {
            if (sy > 245)
              W(
                clamp(
                  Math.round((OMEGA_MIN + ((x - 34) / 274) * (OMEGA_MAX - OMEGA_MIN)) * 50) / 50,
                  OMEGA_MIN,
                  OMEGA_MAX,
                ),
              );
          }}
        >
          <text x={8} y={18} fill={curve}>
            Displacement · auto scale
          </text>
          <text x={308} y={18} textAnchor="end">
            Peak ≈ {num(peak)}
          </text>
          {[limit, 0, -limit].map((v) => (
            <g key={v}>
              <path d={`M34 ${Y(v)}H308`} stroke={ink} opacity=".35" />
              <text x={30} y={Y(v) + 4} textAnchor="end" fontSize={11}>
                {v}
              </text>
            </g>
          ))}
          {samples[0].envelope !== null &&
            [-1, 1].map((sign) => (
              <polyline
                key={sign}
                points={path((s) => sign * s.envelope!)}
                fill="none"
                stroke={tangent}
                strokeWidth={1.6}
                strokeDasharray="4 2"
              />
            ))}
          <polyline points={path((s) => s.y)} fill="none" stroke={curve} strokeWidth={1.8} />
          <text x={34} y={175}>
            {start} s
          </text>
          <text x={308} y={175} textAnchor="end">
            {start + T_MAX} s
          </text>
          <text x={171} y={175} textAnchor="middle" fill={first}>
            Drive timing
          </text>
          <polyline
            points={series(500, (f) => [
              34 + 274 * f,
              197 - 13 * Math.cos(omega * (start + T_MAX * f)),
            ])}
            stroke={first}
            fill="none"
            strokeWidth={1.5}
          />
          <text x={8} y={235}>
            Driven amplitude · log scale
          </text>
          <text x={308} y={235} textAnchor="end" fill={active}>
            {fmt(amp)}
          </text>
          {[0.1, 1, 10].map((v) => (
            <g key={v}>
              <text x={26} y={G(v) + 4} textAnchor="end">
                {v}
              </text>
              <path d={`M34 ${G(v)}H308`} stroke={ink} opacity=".4" />
            </g>
          ))}
          <path d={`M${X(OMEGA_0)} 248V394`} stroke={ink} strokeDasharray="4 4" />
          {spectrum.map((points, i) => (
            <polyline key={i} points={points} fill="none" stroke={second} strokeWidth={2} />
          ))}
          <path d={`M${X(omega)} 394V${G(Math.min(20, amp))}`} stroke={active} strokeWidth={2} />
          {amp <= 20 ? (
            <circle cx={X(omega)} cy={G(amp)} r={5} fill={active} />
          ) : (
            <path d={`M${X(omega)} 243l-5 10h10Z`} fill={active} />
          )}
          {[0.6, 1.5, 2.5, 3.5, 4.8].map((v) => (
            <text key={v} x={X(v)} y={411} textAnchor="middle">
              {v}
            </text>
          ))}
          <text x={171} y={432} textAnchor="middle">
            Drag frequency ω (rad/s)
          </text>
        </LinkedPlot>
        <Slider
          label="Driving frequency ω"
          value={omega}
          min={OMEGA_MIN}
          max={OMEGA_MAX}
          step={0.02}
          change={W}
        />
        <Slider label="Damping ratio ζ" value={z} min={0} max={ZETA_MAX} step={0.01} change={Z} />
      </div>
      <aside className="surface-card viz-guide-panel">
        <h2 className="panel-heading">When does the drive keep adding energy?</h2>
        <MathTex tex="y''+5\zeta y'+6.25y=1.2\cos(\omega t)" />
        <p>
          Start at rest at y = 0. Tune the lower graph toward the natural frequency 2.5 rad/s.
          Compare the spacing of the drive pulses with the motion.
        </p>
        <div>
          Frequency ratio ≈ {num(omega / OMEGA_0)} · Peak driven amplitude over ω ≈{' '}
          {fmt(computePeakResponseGain(z))}
        </div>
        <p>
          {mode === 'pure-resonance'
            ? 'At exact undamped resonance there is no bounded harmonic response. The dashed envelope grows as ±0.24t.'
            : mode === 'beats'
              ? 'The two frequencies drift out of phase and back. The dashed envelope reaches zero every ' +
                num((2 * Math.PI) / Math.abs(omega - OMEGA_0)) +
                ' seconds.'
              : z === 0
                ? 'Without damping, both frequencies persist. The lower plot measures only the driven component.'
                : 'The transient decays. The motion approaches a sinusoid with amplitude ' +
                  fmt(amp) +
                  '.'}
        </p>
        <p>
          The lower graph measures the response to a force of amplitude 1.2. An upward arrow marks a
          value above 20 or an unbounded response.
        </p>
        {compare && (
          <p>
            Both peak traces use the same axes at ω = 2.5. Shading marks the time window{' '}
            {matched ? 'shown below' : 'used for the current frequency'}. Compare the final heights
            with the first few cycles.
          </p>
        )}
      </aside>
    </div>
  );
}
export default NonhomogeneousResonanceViz;
