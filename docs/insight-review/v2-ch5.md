# Calculus Volume 2, Chapter 5 — Sequences and Series

A finite picture can disprove a prediction about the tail. To justify a claim about every later term, each exhibit connects the picture to a bound, a repeating construction or a limit.

## Color grammar

The term or target uses `--math-curve`. Accumulated quantities use `--math-area`, including steps in a sum and rectangles in the integral test. The comparison quantity uses `--math-secant`, whether it is a band edge, half unit, comparison integral, benchmark term, tolerance or geometric bound. The selected index uses `--math-parameter`. Crosses outside a band, the next omitted step and the fixed decision threshold use `--math-tangent`.

## §5.1 — Entering or staying?

Try the damped sequence at ε = 0.40. Term 2 enters the band. Before revealing the tail, ask whether N = 2 works. Term 3 escapes and the last escape occurs at 7. The cutoff excludes N itself. A cross on either boundary also counts as an escape because the inequality is strict.

Drag the band edge and the cutoff independently. Beyond the displayed terms, the shrinking exponential envelope justifies the claim about the whole damped tail. The fixed bounce fits a wide band forever yet fails for ε = 1.4. Convergence requires a cutoff for every positive tolerance.

## §5.2 — What does each doubling add?

Start with the harmonic series. Stack terms 5 through 8, then lift the stack onto the previous sum. The half-unit guide travels with its base. Each block ending at 2m has m terms of size at least 1/(2m). Repeating that step forces the sums past every bound.

The same lifting motion shows signed geometric steps and the telescoping difference 1/n − 1/(n+1). Compare what happens to the remaining gap when a geometric ratio changes sign.

## §5.3 — Which test can decide?

Compare n/(2n+1), 1/n and 1/n². The first term sequence tends to ½, so the sum cannot settle. The other two tend to zero. Keep the chosen terms and N as the dots become corners of unit rectangles.

Extend each rectangle right from its dot to put the integral below the sum. Extend it left to put the rectangles from the second onward below the curve. The first placement proves divergence for the harmonic series. The second supplies a finite upper bound for the reciprocal squares after adding the first term. Change p and try the unhelpful direction too.

## §5.4 — Which sum sets the bound?

Choose the order that would make direct comparison work before revealing the conclusion. Each solid and outlined pair contributes to the two totals. Enlarge a pair, then rescale every pair by its own benchmark. This turns b into 1 and a into a/b without changing their order.

In the third example, a is larger than the convergent benchmark. Its ratio n/(n − ½) approaches 1 from above. That positive finite limit settles convergence. The same picture suggests a second direct comparison because a never exceeds 2b.

## §5.5 — Which row guarantees the tolerance?

Follow the alternating partial sums down the rows. Each step changes direction and shortens. The selected interval has exactly the width of the first omitted step. Compare it against a tolerance on the same scale before revealing the actual sum.

For the alternating harmonic series at tolerance 0.1, the eighth partial sum is already accurate enough but the bound is still 1/9. The ninth is the first to give the requested guarantee. Try odd reciprocals and reciprocal squares at the same tolerance.

## §5.6 — Can one geometric factor cover the tail?

The threshold is fixed at 1. The limit belongs to the selected series. Choose a factor q below 1 and move along the dots. In ratio mode, start a geometric sequence at the selected term and multiply by q. In root mode, compare each term directly with q raised to its index. The six pairs share a scale within the current window.

For 3ⁿ/n! the ratio reaches 1 before falling toward 0. For 1.35ⁿ/n² the early decrease is misleading. The powered fraction makes the root test particularly simple. Finally, compare 1/n and 1/n². Both sets of factors tend to 1 from below and eventually exceed any fixed q below 1. Return to §5.3 to decide which sum converges.
