export type Move = readonly [label: string, consequence: string];

export interface Problem {
  prompt: string;
  moves: readonly Move[];
  reasoning: string;
}

export interface Activity {
  first: Problem;
  fresh: Problem;
}

export function problem(prompt: string, moves: readonly Move[], reasoning: string): Problem {
  return { prompt, moves, reasoning };
}

export function activity(first: Problem, fresh: Problem): Activity {
  return { first, fresh };
}
