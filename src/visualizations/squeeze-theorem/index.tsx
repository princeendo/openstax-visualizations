import { useEffect, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { FactorStrips } from './FactorStrips';
import { A, B, type AId, type BId } from './math';
import { SineCircle } from './SineCircle';

const PHONE = '(max-width: 640px)';

interface Prompt {
  title: string;
  text: string;
  view: 'product' | 'circle';
  a: AId;
  b: BId;
  question: string;
  options: string[];
  answer: string;
}

const PROMPTS: Prompt[] = [
  {
    title: '1. Two factors that settle',
    text: 'Drag x toward 0. The shadows of A and B each close on one height. Where will the product close?',
    view: 'product', a: 'line', b: 'line',
    question: 'Drag x toward 0 and watch the shadows of A and B. Which height will the shadow of A × B close on?',
    options: ['1', '2', '2.5'], answer: '1',
  },
  {
    title: '2. One factor never settles',
    text: 'B swings from −1 to 1 however close you get to 0, so it has no limit. Decide what the product does.',
    view: 'product', a: 'square', b: 'wave',
    question: `B has no limit at 0. Does ${A.square.label} times B have a limit there?`,
    options: ['Yes', 'No'], answer: 'Yes',
  },
  {
    title: '3. The same wave, a different A',
    text: 'Now A closes on 0.5. The wave is still trapped between −A and A. Is that enough?',
    view: 'product', a: 'line', b: 'wave',
    question: 'A has the limit 0.5, and B stays between −1 and 1. Does A × B have a limit at 0?',
    options: ['Yes', 'No'], answer: 'No',
  },
  {
    title: '4. Zero divided by zero',
    text: 'On the unit circle, sin θ and θ both shrink to 0. Predict their ratio, then divide the whole picture by θ.',
    view: 'circle', a: 'line', b: 'wave',
    question: 'Drag θ toward 0. The height sin θ and the arc θ both go to 0. What does sin θ ÷ θ close on?',
    options: ['0', '1', 'No limit'], answer: '1',
  },
];

function productNote(a: AId, b: BId, k: number, close: boolean) {
  const limit = A[a].limit!;
  if (k < 1) return `${b === 'line' ? 'The bottom strip starts as a copy of B. Each height' : 'Each thin slice of the band from −1 to 1'} is being multiplied by the height of A above it.`;
  if (b === 'line') return `A closes on ${limit} and B closes on 2, so A × B closes on ${limit} × 2 = ${limit * 2}. This is the product law. Both factors need a limit. Drag x toward 0 to check.`;
  return limit === 0
    ? `The product law cannot help, because B has no limit. But B never leaves the band from −1 to 1, so A × B never leaves the room from −A to A. A closes on 0, so the room closes, and the wave must go to 0 with it. ${a === 'square' && close ? 'Here the room is thinner than the drawn line, and the whole wave is still inside it.' : 'Drag x toward 0 to check.'}`
    : 'The room from −A to A is still 1 unit tall at x = 0, and the wave keeps crossing all of it. A × B has no limit. The squeeze works only when both bounds close on the same height.';
}

const circleNote = (k: number) =>
  k === 0 ? 'All the heights go to 0 together. That does not tell you how sin θ compares with θ. Divide by θ to compare them.'
    : k < 1 ? 'The whole picture is being enlarged. At the end, the arc is exactly 1 unit long.'
      : 'The arc is now always 1 unit long, and sin θ/θ is the height of P. Make θ small: the arc straightens, so its height is almost its length. The bounds cos θ and 1 both close on 1, so sin θ/θ does too. For −θ, sin θ and θ both change sign, so the ratio is the same, and so is cos θ. The left side is a mirror image and closes on 1 as well.';

export function SqueezeTheoremViz() {
  const [prompt, setPrompt] = useState<Prompt | null>(PROMPTS[0]);
  const [guess, setGuess] = useState<string | null>(null);
  const [view, setView] = useState<Prompt['view']>('product');
  const [a, setA] = useState<AId>('line');
  const [b, setB] = useState<BId>('line');
  const [place, setPlace] = useState(0.7);
  const [close, setClose] = useState(false);
  const [theta, setTheta] = useState(0.8);
  const [k, setK] = useState(1);
  const [phone, setPhone] = useState(() => window.matchMedia(PHONE).matches);
  const frame = useRef(0);

  useEffect(() => {
    const query = window.matchMedia(PHONE);
    const update = () => setPhone(query.matches);
    query.addEventListener('change', update);
    return () => {
      query.removeEventListener('change', update);
      cancelAnimationFrame(frame.current);
    };
  }, []);

  const asking = prompt !== null && guess === null;
  const circle = view === 'circle';
  
  const setStretch = (next: number) => {
    cancelAnimationFrame(frame.current);
    setK(next);
  };
  const play = () => {
    setStretch(0);
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return setK(1);
    const start = performance.now() + 400;
    const tick = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - start) / 1800));
      setK(t * t * (3 - 2 * t));
      if (t < 1) frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
  };

  const load = (next: Prompt) => {
    setPrompt(next);
    setGuess(null);
    setView(next.view);
    setA(next.a);
    setB(next.b);
    setPlace(0.7);
    setClose(false);
    setTheta(0.8);
    setStretch(next.view === 'circle' ? 0 : 1);
  };
  const choose = (next: { view?: Prompt['view']; a?: AId; b?: BId }) => {
    setPrompt(null);
    setView(next.view ?? 'product');
    setA(next.a ?? a);
    setB(next.b ?? b);
    setStretch(1);
  };
  const answer = (option: string) => {
    setGuess(option);
    play();
  };

  const pill = (label: string, on: boolean, onClick: () => void) => (
    <button key={label} type="button" className={`btn btn-sm ${on ? 'is-selected' : ''}`} aria-pressed={on} onClick={onClick}>{label}</button>
  );
  // Wait until the picture has finished, so that it gives the answer first.
  const verdict = prompt && guess !== null && k === 1 ? (guess === prompt.answer ? 'Yes, you were right. ' : `You chose “${guess}”. The answer is “${prompt.answer}”. `) : '';

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="View">
            {pill('A × B', !circle, () => choose({ view: 'product' }))}
            {pill('sin θ/θ', circle, () => choose({ view: 'circle' }))}
          </div>
          {!circle && (
            <>
              <div className="preset-pills" role="group" aria-label="Factor A" style={{ alignItems: 'center' }}>
                <span className="mono-val">A</span>
                {(Object.keys(A) as AId[]).map((id) => pill(A[id].label, a === id, () => choose({ a: id })))}
              </div>
              <div className="preset-pills" role="group" aria-label="Factor B" style={{ alignItems: 'center' }}>
                <span className="mono-val">B</span>
                {(Object.keys(B) as BId[]).map((id) => pill(B[id].label, b === id, () => choose({ b: id })))}
              </div>
            </>
          )}
        </div>

        <div className="insight-callout" aria-live="polite" style={{ marginBottom: '0.75rem', minHeight: phone ? undefined : '5.6rem' }}>
          {asking ? (
            <>
              {prompt.question}
              <div className="preset-pills" role="group" aria-label="Your prediction" style={{ marginTop: '0.55rem' }}>
                {prompt.options.map((option) => pill(option, false, () => answer(option)))}
              </div>
            </>
          ) : `${verdict}${circle ? circleNote(k) : productNote(a, b, k, close)}`}
        </div>

        <div className="svg-stage-wrap">
          {circle
            ? <SineCircle theta={theta} k={k} hidden={asking} phone={phone} onTheta={setTheta} />
            : <FactorStrips a={a} b={b} place={place} half={close ? 0.03 : 0.3} k={k} hidden={asking} phone={phone} onPlace={setPlace} />}
        </div>

        <div className="viz-legend">
          {(circle
            ? [
                ['var(--math-area)', 1, k === 1 ? `height sin θ/θ = ${(Math.sin(theta) / theta).toFixed(4)}` : 'height sin θ'],
                ['var(--math-parameter)', 1, `arc ${k === 1 ? 'θ/θ = 1' : 'θ'}, also laid straight up the wall`],
                ['var(--math-tangent)', 1, `rest of the way up to tan θ${k === 1 ? '/θ' : ''}`],
              ] as const
            : [
                ['var(--math-secant)', 0.3, 'window around 0, with 0 left out'],
                ['var(--math-area)', 1, 'shadow of the window, and heights at x'],
                ...(b === 'wave' ? [['var(--math-area)', 0.3, 'room between the bounds'] as const] : []),
              ]
          ).map(([background, opacity, label]) => (
            <span key={label} className="legend-item">
              <span className="legend-swatch" style={{ background, opacity, height: 10 }} />
              {label}
            </span>
          ))}
        </div>

        {!(circle && asking) && (
          <div className="viz-controls-row" style={{ alignItems: 'center' }}>
            {!asking && (
              <label className="control-field" style={{ gridColumn: phone ? undefined : 'span 2' }}>
                <span className="control-label-row">
                  <span>{circle ? 'Divide by θ' : b === 'wave' ? 'Multiply the band by A' : 'Multiply the heights by A'}</span>
                  <span className="mono-val">{k === 0 ? 'not yet' : k === 1 ? 'done' : 'partly'}</span>
                </span>
                <input className="range-slider" type="range" min={0} max={1} step={0.01} value={k} onChange={(e) => setStretch(Number(e.target.value))} />
              </label>
            )}
            {!circle && (
              <div className="preset-pills" role="group" aria-label="Width of the view" style={{ alignItems: 'center' }}>
                <span className="mono-val">view</span>
                {pill('±0.3', !close, () => setClose(false))}
                {pill('±0.03', close, () => setClose(true))}
              </div>
            )}
          </div>
        )}
      </div>

      <aside className="surface-card viz-guide-panel">
        <h2 className="panel-heading">{circle ? 'New bounds for sin θ/θ' : b === 'wave' ? 'A sets how much room B has' : 'A scales every height of B'}</h2>
        {circle ? (
          <>
            <p style={{ margin: 0 }}>
              sin θ/θ is sin θ times 1/θ. The first factor goes to 0, but 1/θ grows without limit, so there is no band to stretch. The circle gives other bounds.
            </p>
            <p style={{ margin: 0 }}>
              The small triangle fits inside the sector, and the sector fits inside the triangle that reaches the wall. With θ in radians and 0 &lt; θ &lt; π/2, their areas are in this order:
            </p>
            <MathTex tex={String.raw`\tfrac12\sin\theta < \tfrac12\theta < \tfrac12\tan\theta`} />
            {!asking && (
              <>
                <p style={{ margin: 0 }}>
                  The first part gives sin θ/θ &lt; 1. The second part says θ cos θ &lt; sin θ: the dashed line to the top of the straightened arc passes under P.
                </p>
                <MathTex tex={String.raw`\cos\theta < \frac{\sin\theta}{\theta} < 1`} />
              </>
            )}
          </>
        ) : (
          <>
            <p style={{ margin: 0 }}>
              Read down the line at x: the height in the bottom strip is the height of A times the height of B. The bars on the left are shadows, as in §2.2. They show every height the graph takes inside the window.
            </p>
            {b === 'wave' && !asking && <MathTex tex={String.raw`-A \le A\sin\!\left(\tfrac{1}{x}\right) \le A`} />}
          </>
        )}
        <div className="prompt-list">
          {PROMPTS.map((item) => (
            <button key={item.title} type="button" className={`prompt-card ${prompt === item ? 'is-active' : ''}`} onClick={() => load(item)}>
              <span className="prompt-title">{item.title}</span>
              <span className="prompt-desc">{item.text}</span>
            </button>
          ))}
        </div>
      </aside>
    </div>
  );
}

export default SqueezeTheoremViz;
