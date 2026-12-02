import { useId, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { ActivityPreview } from './ActivityPreview';
import type { Activity, Problem } from './types';
import type { Draw } from './diagram';
import './method-choice.css';

function MathText({ text }: { text: string }) {
  return text.split('$').map((part, index) =>
    index % 2 ? <MathTex key={index} tex={part} /> : part,
  );
}

function Trial({
  problem, draw, fresh, active,
}: {
  draw?: Draw;
  problem: Problem;
  fresh: boolean;
  active: boolean;
}) {
  const promptId = useId();
  const [tried, setTried] = useState<number[]>([]);
  const [selected, setSelected] = useState<number>();

  function choose(index: number) {
    setSelected(index);
    setTried(previous => previous.includes(index) ? previous : [...previous, index]);
  }

  return (
    <div className="method-trial" hidden={!active}>
      <h3 id={promptId}><MathText text={problem.prompt} /></h3>
      {draw && <ActivityPreview draw={draw} selected={selected} onChoose={choose} />}
      <div className="preset-pills" role="group" aria-labelledby={promptId}>
        {problem.moves.map(([label], index) => (
          <button
            type="button" key={label} aria-pressed={selected === index}
            className={`btn btn-sm ${selected === index ? 'is-selected' : ''}`}
            onClick={() => choose(index)}
          >
            <MathText text={label} />
          </button>
        ))}
      </div>
      <div className="method-feedback" aria-live="polite">
        {tried.map(index => {
          const [label, consequence] = problem.moves[index];
          return (
            <div className="method-attempt" data-current={index === selected} key={index}>
              <strong><MathText text={label} /></strong>
              <p><MathText text={consequence} /></p>
            </div>
          );
        })}
      </div>
      {selected !== undefined && <>
        {fresh && (
          <label className="method-note">
            Your reasoning (optional)
            <textarea rows={2} />
          </label>
        )}
        <details className="method-reasoning">
          <summary>Compare your reasoning</summary>
          <p><MathText text={problem.reasoning} /></p>
        </details>
      </>}
    </div>
  );
}

export function MethodChoice({ activity, diagrams }: {
  activity: Activity;
  diagrams?: readonly [first: Draw, fresh?: Draw];
}) {
  const [fresh, setFresh] = useState(false);
  const [started, setStarted] = useState(false);
  const switchId = useId();

  return (
    <details className="surface-card method-choice" onToggle={event => {
      if (event.currentTarget.open) setStarted(true);
    }}>
      <summary>How would you start?</summary>
      {started && <div className="method-choice-body">
        <div className="preset-pills" role="group" aria-label="Problem">
          <button type="button" className={`btn btn-sm ${!fresh ? 'is-selected' : ''}`}
            aria-pressed={!fresh} aria-controls={switchId} onClick={() => setFresh(false)}>First problem</button>
          <button type="button" className={`btn btn-sm ${fresh ? 'is-selected' : ''}`}
            aria-pressed={fresh} aria-controls={switchId} onClick={() => setFresh(true)}>Fresh problem</button>
        </div>
        <div id={switchId}>
          <Trial draw={diagrams?.[0]} problem={activity.first} fresh={false} active={!fresh} />
          <Trial draw={diagrams?.[1]} problem={activity.fresh} fresh active={fresh} />
        </div>
      </div>}
    </details>
  );
}
