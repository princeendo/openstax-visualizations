import { useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { clamp } from '../shared/plot';
import {
  EPSILON_MAX,
  EPSILON_MIN,
  SEQUENCE_PRESETS,
  THRESHOLD_MAX,
  THRESHOLD_MIN,
  getSequencePreset,
  validateThresholdN,
  type SequencePresetId,
} from './math';

const axis = 'var(--math-axis-label)';
const curve = 'var(--math-curve)';
const escape = 'var(--math-tangent)';
const band = 'var(--math-secant)';
const cutoff = 'var(--math-parameter)';
const X = (n: number) => 30 + 9.3 * n;
const Y = (delta: number) => 140 - 51 * delta;

export function SequencesConvergenceViz() {
  const [preset, setPreset] = useState<SequencePresetId>('damped-osc');
  const [eps, setEps] = useState(0.4);
  const [N, setN] = useState(2);
  const [hidden, setHidden] = useState(true);
  const drag = useRef<'N' | 'eps' | null>(null);
  const meta = getSequencePreset(preset);
  const { terms, smallestValidN: last, isValid } = validateThresholdN(preset, eps, N);
  const first = terms.find((t) => t.inBand);
  const next = terms.find((t) => t.status === 'tail-outside');
  const L = meta.limitL;
  const fence = X(N + 0.5);
  function move(e: React.PointerEvent<SVGSVGElement>) {
    if (!drag.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (drag.current === 'N') {
      setN(
        clamp(
          Math.round((((e.clientX - rect.left) * 320) / rect.width - 30) / 9.3 - 0.5),
          0,
          THRESHOLD_MAX,
        ),
      );
    } else {
      setEps(
        clamp(
          Math.round((Math.abs(((e.clientY - rect.top) * 270) / rect.height - 140) * 100) / 51) /
            100,
          EPSILON_MIN,
          EPSILON_MAX,
        ),
      );
    }
  }
  function reset() {
    setPreset('damped-osc');
    setEps(0.4);
    setN(2);
    setHidden(true);
  }
  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="preset-pills">
          {SEQUENCE_PRESETS.map((p) => (
            <button
              key={p.id}
              className={`btn btn-sm ${preset === p.id ? 'is-selected' : ''}`}
              aria-pressed={preset === p.id}
              onClick={() => {
                setPreset(p.id);
                setHidden(false);
              }}
            >
              {p.label}
            </button>
          ))}
        </div>
        <div className="readout-row">
          <MathTex tex={meta.formulaTex} />
          <span>L = {L}</span>
        </div>
        <div>
          {hidden
            ? 'Will every dot after the divider stay in the band?'
            : 'Can the divider exclude every cross? Drag the diamond to change ε.'}
        </div>
        <div className="svg-stage-wrap">
          <svg
            className="viz-svg"
            viewBox="0 0 320 270"
            style={{ aspectRatio: '320 / 270', cursor: 'ew-resize' }}
            role="img"
            aria-label="Sequence dots with distances to L, dashed band edges and a movable divider after term N"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              drag.current = (e.target as Element).hasAttribute('data-epsilon') ? 'eps' : 'N';
              move(e);
            }}
            onPointerMove={move}
            onLostPointerCapture={() => (drag.current = null)}
            fontSize="12"
            fill={axis}
          >
            <rect x={29} y={Y(eps)} width={287} height={102 * eps} fill={band} opacity=".12" />
            <path d={`M29 ${Y(eps)}H316 M29 ${Y(-eps)}H316`} stroke={band} strokeDasharray="4 3" />
            <path d="M29 140H316" stroke={band} />
            <text x={19} y={151}>
              L
            </text>
            <path d={`M14 ${Y(eps) - 7}l7 7 -7 7 -7 -7Z`} fill={band} />
            <circle
              data-epsilon=""
              cx={14}
              cy={Y(eps)}
              r={14}
              fill="transparent"
              style={{ cursor: 'ns-resize' }}
            />
            {[1, 5, 10, 15, 20, 25, 30].map((n) => (
              <g key={n}>
                <path d={`M${X(n)} 22V252`} stroke="var(--math-grid-major)" />
                <text x={X(n)} y={266} textAnchor="middle">
                  {n}
                </text>
              </g>
            ))}
            <text x={14} y={266}>
              n
            </text>
            {terms.map((t) => {
              if (hidden && t.isTail) return null;
              const y = Y(t.value - L);
              const color = t.inBand ? curve : escape;
              return (
                <g
                  key={t.n}
                  transform={`translate(${X(t.n)} 0)`}
                  opacity={t.isTail || hidden ? 1 : 0.52}
                >
                  <line y1={140} y2={y} stroke={color} strokeWidth={1.6} />
                  {t.inBand ? (
                    <circle cy={y} r={3.1} fill={curve} />
                  ) : (
                    <path d={`M-3 ${y - 3}l6 6m0 -6l-6 6`} stroke={escape} strokeWidth={2.2} />
                  )}
                </g>
              );
            })}
            <path d={`M${fence} 20V252`} stroke={cutoff} strokeWidth={2} />
            <text x={fence} y={15} fill={cutoff} textAnchor="middle">
              N = {N}
            </text>
          </svg>
        </div>
        <div className="viz-toolbar">
          <button className="btn btn-sm" onClick={() => setHidden(!hidden)}>
            {hidden ? 'Reveal tail' : 'Hide tail'}
          </button>
          <span>
            {(L - eps).toFixed(2)} &lt; aₙ &lt; {(L + eps).toFixed(2)}
          </span>
          <button className="btn btn-sm" onClick={reset}>
            Reset
          </button>
        </div>
        <div className="viz-controls-row">
          <label>
            Cutoff N = {N}
            <input
              type="range"
              className="range-slider"
              min={THRESHOLD_MIN}
              max={THRESHOLD_MAX}
              value={N}
              onChange={(e) => setN(+e.target.value)}
            />
          </label>
          <label>
            Band ε = {eps.toFixed(2)}
            <input
              type="range"
              className="range-slider"
              min={EPSILON_MIN}
              max={EPSILON_MAX}
              step=".01"
              value={eps}
              onChange={(e) => setEps(+e.target.value)}
            />
          </label>
        </div>
      </div>
      <aside className="surface-card viz-guide-panel">
        <span className="eyebrow">Explore → Notice → Connect</span>
        <h2 className="panel-heading">Entering or staying?</h2>
        <div>
          A dot fits if its distance to L is less than ε. A cross touches or passes a dashed edge.
          Only terms with n &gt; N count.
        </div>
        {hidden ? (
          <div className="insight-callout">
            {first && first.n <= N
              ? `Term ${first.n} is the first inside. Is that enough to choose N = ${N}?`
              : 'Predict the next few terms before revealing them.'}
          </div>
        ) : (
          <>
            <div className="insight-callout">
              {next
                ? `N = ${N} fails. Term ${next.n} is ${Math.abs(next.value - L).toFixed(4)} from L.`
                : isValid
                  ? 'Every term after the divider fits this band.'
                  : ''}
            </div>
            <div>
              {first ? `First inside at n = ${first.n}. ` : 'No term fits. '}
              {last === null
                ? 'Crosses continue forever.'
                : last === 0
                  ? 'No terms escape.'
                  : `Last cross at n = ${last}. `}
            </div>
            <div>
              {preset === 'damped-osc' ? (
                <>
                  Even beyond the picture, <MathTex tex="|a_n-1|\le 2.2(0.82)^n" />. At n = 30 the
                  bound is already below 0.006 and keeps shrinking.
                </>
              ) : preset === 'div-osc' ? (
                'Both heights recur forever, each 1.4 from the center. A wide band may work, but convergence needs a cutoff for every ε > 0.'
              ) : (
                <>
                  The distance is <MathTex tex={preset === 'harmonic' ? '1.8/n' : '2.2/n'} />. Once
                  below ε it keeps shrinking.
                </>
              )}
            </div>
            {first && first.n <= THRESHOLD_MAX && (
              <button className="btn btn-sm" onClick={() => setN(first.n)}>
                Try N at first entry
              </button>
            )}
          </>
        )}
      </aside>
    </div>
  );
}
export default SequencesConvergenceViz;
