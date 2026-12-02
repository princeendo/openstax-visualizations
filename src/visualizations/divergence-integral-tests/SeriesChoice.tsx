import { useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { computeExactIntegral, evaluateTerm } from './math';
import './series-choice.css';

const tests = {
  term: 'Check the term limit',
  ratio: 'Try the ratio test',
  integral: 'Try the integral test',
} as const;
type Test = keyof typeof tests;
const testIds: Test[] = ['term', 'ratio', 'integral'];

const feedback: Record<Test, string> = {
  term: 'Both terms approach zero. Every convergent series must pass this check, but a divergent series can pass it too. Which test could tell these two apart?',
  ratio: 'Both ratios approach 1. The ratio test needs a limit below 1 to prove convergence or above 1 to prove divergence. What else could you measure?',
  integral: 'Both curves are positive, continuous, and decreasing for x ≥ 1. The integral test says each series and its improper integral converge or diverge together.',
};

const transfer = [
  ['Check the term limit', 'The terms approach zero. This leaves convergence open. Try using the exponent or bounding the terms.'],
  ['Try the ratio test', 'The ratio is (n/(n+1))³ and approaches 1. This test leaves convergence open.'],
  ['Try the integral test', 'The function 1/x³ is positive, continuous, and decreasing on [1, ∞). Its integral there is 1/2, so the series converges.'],
  ['Use the p-series rule', 'Here p = 3. A p-series converges whenever p > 1, so the exponent settles the question.'],
  ['Compare with 1/n²', 'For every n ≥ 1, 0 < 1/n³ ≤ 1/n². The larger series converges, so direct comparison proves this one converges too.'],
] as const;

function SeriesPlot({ p, test, end }: { p: 1 | 2; test: Test | null; end: number }) {
  const term = (x: number) => evaluateTerm('p-series', x, p);
  const ratio = (n: number) => term(n + 1) / term(n);
  const screenX = (x: number) => 24 + (x - 1) * 22;
  const screenY = (y: number) => 110 - y * 90;
  const termTex = p === 1 ? '1/n' : '1/n^2';
  const quantity = test === 'ratio' ? ratio : term;
  const points = Array.from({ length: end }, (_, i) => i + 1);
  const curve = Array.from({ length: (end - 1) * 12 + 1 }, (_, i) => {
    const x = 1 + i / 12;
    return screenX(x) + ',' + screenY(term(x));
  }).join(' ');
  const isIntegral = test === 'integral';
  const value = isIntegral ? computeExactIntegral('p-series', 1, end, p) : quantity(end);
  const measure = isIntegral ? 'Area' : test === 'ratio' ? 'Successive-term ratio' : 'Term height';
  return (
    <figure className="series-plot">
      <figcaption><MathTex tex={String.raw`\sum_{n=1}^{\infty} ${termTex}`} /></figcaption>
      <svg viewBox="0 0 288 136" role="img" aria-label={`${measure} for the series with terms ${termTex}, through ${end}`}>
        <g stroke="var(--math-grid-major)">
          <path d="M24 20 H268 M24 65 H268" strokeDasharray="3 4" />
          <path d="M24 15 V110 H268" stroke="var(--math-axis)" fill="none" />
        </g>
        <g fill="var(--math-axis-label)" fontSize="10" textAnchor="middle">
          <text x="13" y="24">1</text><text x="13" y="113">0</text>
          <text x="24" y="127">1</text><text x="266" y="127">12</text>
          <text x="145" y="127">{isIntegral ? 'x' : 'n'}</text>
        </g>
        {isIntegral ? <>
          <polygon points={`24,110 ${curve} ${screenX(end)},110`} fill="var(--math-area)" opacity="0.20" />
          {points.slice(1).map(n => {
            const top = screenY(term(p === 1 ? n - 1 : n));
            return <rect key={n} x={screenX(n - 1)} y={top} width="22" height={110 - top}
              fill="var(--math-delta-fill)" stroke="var(--math-secant)" />;
          })}
          <polyline points={curve} fill="none" stroke="var(--math-curve)" strokeWidth="2" />
        </> : points.map(n =>
          <circle key={n} cx={screenX(n)} cy={screenY(quantity(n))} r="3.2" fill="var(--math-curve)" />
        )}
      </svg>
      <div>{measure} at {end} ≈ <strong>{value.toFixed(3)}</strong></div>
      {test === 'term' && <MathTex tex={String.raw`\lim_{n\to\infty} ${termTex}=0`} />}
      {test === 'ratio' && <MathTex tex={p === 1 ? String.raw`\frac{n}{n+1}\to 1` : String.raw`\left(\frac{n}{n+1}\right)^2\to 1`} />}
      {isIntegral && <>
        <MathTex tex={p === 1 ? String.raw`\int_1^b \frac{dx}{x}=\ln b\to\infty` : String.raw`\int_1^b \frac{dx}{x^2}=1-\frac{1}{b}\to 1`} />
        <p>{p === 1 ? 'The left rectangles cover an area that grows without bound. The harmonic series diverges.' : 'The right rectangles fit under an area bounded by 1. Including the first term bounds every partial sum by 2. The series converges.'}</p>
      </>}
    </figure>
  );
}

const nonzeroTransfer = [
  ['Check the term limit', 'The points climb toward 1/2. The terms do not tend to zero, so the series diverges.'],
  ['Try the ratio test', 'The ratio n+1 over 2n+3 divided by n over 2n+1 tends to 1. The ratio test is inconclusive.'],
  ['Try the integral test', 'The positive curve x/(2x+1) is increasing: its derivative is 1/(2x+1)². It fails the decreasing-function hypothesis.'],
] as const;

function NonzeroPlot({ end, choice }: { end: number; choice: number }) {
  const term = (n: number) => n / (2 * n + 1);
  const measure = choice === 1 ? (n: number) => term(n + 1) / term(n) : term;
  const measureName = choice === 1 ? 'Successive-term ratio' : 'Term height';
  const target = choice === 1 ? 1 : 0.5;
  const screenX = (n: number) => 28 + (n - 1) * 21;
  const screenY = (value: number) => 112 - value * 78;
  const curve = Array.from({ length: (end - 1) * 10 + 1 }, (_, i) => {
    const n = 1 + i / 10;
    return `${screenX(n)},${screenY(term(n))}`;
  }).join(' ');

  return (
    <figure className="series-plot">
      <figcaption>{measureName} at {end} ≈ <strong>{measure(end).toFixed(3)}</strong></figcaption>
      <svg viewBox="0 0 288 136" role="img" aria-label={`${measureName} for n/(2n+1), through index ${end}`}>
        <path d="M28 12 V112 H270" stroke="var(--math-axis)" fill="none" />
        <path d={`M28 ${screenY(target)} H270`} stroke="var(--math-secant)" strokeDasharray="3 4" />
        <g fill="var(--math-axis-label)" fontSize="11" textAnchor="end">
          <text x="23" y={screenY(target) + 4}>{target}</text>
          <text x="23" y="116">0</text>
          <text x="271" y="128">n</text>
        </g>
        {choice === 2 && <polyline points={curve} stroke="var(--math-curve)" strokeWidth="2" fill="none" />}
        {Array.from({ length: end }, (_, i) => (
          <circle key={i} cx={screenX(i + 1)} cy={screenY(measure(i + 1))} r="3.2" fill="var(--math-curve)" />
        ))}
      </svg>
    </figure>
  );
}

function Practice({
  nonzero, active, end,
}: {
  nonzero: boolean;
  active: boolean;
  end: number;
}) {
  const [answer, setAnswer] = useState<number>();
  const [reason, setReason] = useState('');
  const [revealed, setRevealed] = useState(false);
  const choices = nonzero ? nonzeroTransfer : transfer;

  function selectAnswer(next: number) {
    if (next === answer) return;
    setAnswer(next);
    setRevealed(false);
  }

  return (
    <div className="series-choice-body" hidden={!active}>
      <h3>Which test would you try on <MathTex tex={nonzero ? String.raw`\sum_{n=1}^{\infty} n/(2n+1)` : String.raw`\sum_{n=1}^{\infty} 1/n^3`} />?</h3>
      <div className="preset-pills" role="group" aria-label="Choose a test for the new series">
        {choices.map(([label], i) => <button type="button" key={label} aria-pressed={answer === i}
          className={`btn btn-sm ${answer === i ? 'is-selected' : ''}`} onClick={() => selectAnswer(i)}>{label}</button>)}
      </div>
      {answer !== undefined && <>
        {nonzero && <NonzeroPlot end={end} choice={answer} />}
        <label className="series-reason">What feature of the terms supports your choice?
          <textarea rows={2} value={reason} placeholder="Write your reasoning, or think it through."
            onChange={event => setReason(event.target.value)} />
        </label>
        <button type="button" className="btn btn-sm" onClick={() => setRevealed(true)}>Show the reasoning</button>
      </>}
      <div aria-live="polite">{answer !== undefined && revealed && <p className="insight-callout">{choices[answer][1]}</p>}</div>
    </div>
  );
}

const problems = [
  ['pair', 'First problem'],
  ['nonzero', 'Fresh problem'],
  ['power', 'Try another series'],
] as const;

export function SeriesChoice() {
  const [test, setTest] = useState<Test | null>(null);
  const [tried, setTried] = useState<Test[]>([]);
  const [end, setEnd] = useState(5);
  const [problem, setProblem] = useState<(typeof problems)[number][0]>('pair');

  function choose(next: Test) {
    setTest(next);
    setTried(previous => previous.includes(next) ? previous : [...previous, next]);
  }

  return (
    <details className="surface-card series-choice">
      <summary>How would you start? <span>Choose a convergence test</span></summary>
      <div className="series-choice-body">
        <div className="preset-pills" role="group" aria-label="Problem">
          {problems.map(([id, label]) => <button key={id} type="button"
            className={`btn btn-sm ${problem === id ? 'is-selected' : ''}`}
            aria-pressed={problem === id} onClick={() => setProblem(id)}>{label}</button>)}
        </div>
        <div className="series-choice-body" hidden={problem !== 'pair'}>
          <h3>Both series have shrinking terms. Does either sum approach a finite limit?</h3>
          <div className="preset-pills" role="group" aria-label="Choose a test for the pair">
            {testIds.map(id => <button key={id} type="button" aria-pressed={test === id}
              className={`btn btn-sm ${test === id ? 'is-selected' : ''}`} onClick={() => choose(id)}>{tests[id]}</button>)}
          </div>
          <div className="series-pair">
            <SeriesPlot p={1} test={test} end={end} />
            <SeriesPlot p={2} test={test} end={end} />
          </div>
          <div aria-live="polite">{test && <p className="insight-callout">{feedback[test]}</p>}</div>
          {tried.length > 1 && <p>Tests tried · {tried.map(id => ({
            term: 'Term limit — inconclusive', ratio: 'Ratio — inconclusive', integral: 'Integral — decides both',
          })[id]).join(' · ')}</p>}
        </div>
        <Practice nonzero active={problem === 'nonzero'} end={end} />
        <Practice nonzero={false} active={problem === 'power'} end={end} />
        {problem !== 'power' && <label className="series-end">{problem === 'pair' && test === 'integral' ? 'Integration endpoint b' : 'Term index n'} = {end}
          <input className="range-slider" type="range" min="2" max="12" value={end}
            onChange={event => setEnd(Number(event.target.value))} />
        </label>}
      </div>
    </details>
  );
}
