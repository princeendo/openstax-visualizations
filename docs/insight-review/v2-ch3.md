# Calculus Volume 2, Chapter 3: Techniques of Integration

Every technique here replaces an unknown area with one that the student already knows: §3.1 trades it inside the growing box of V1 §3.3, §3.2 and §3.3 carry it to the circle of V1 §1.3, §3.4 separates it into the 1/x areas of V1 §5.6, and §3.5 asks which move will work. §3.6 handles the areas that no move can reach, and §3.7 uses the stretched tiles of V1 §5.6 to ask when an endless area is finite.

"V1" means Calculus Volume 1. A section number without "V1" is in this chapter.

## Color grammar

These meanings continue Volume 1 Chapters 1 to 6.

| Quantity | Token |
| --- | --- |
| The integrand, the circle, the path of the box corner in §3.1, the target R(x) in §3.4 | `--math-curve` |
| Inputs and horizontal lengths: a bound, dx, du, the width v in §3.1, cos x as a width, the side x in §3.3, a distance to a wall in §3.4 | `--math-secant` |
| Heights: f(x), the height u in §3.1, sin x, the side that is a root when it stands upright | `--math-area`, as a line |
| The area that is wanted, and each strip or tile of it, before and after it is moved | `--math-area`, translucent |
| In §3.1 only: the other pile, ∫v du | `--math-secant`, translucent |
| A tangent line (solid) and a chord (dashed) in §3.6 | `--math-tangent` |
| In §3.4 only: the piece that is taken away, as the line was in V1 §4.2 | `--math-tangent` |
| What is left after a piece is taken away | `--math-area`, dashed until the piece is right |
| The current input being moved: x, θ, a cutoff T | `--math-parameter` |
| An angle, as an arc of the rim and as a region with the same size | `--math-parameter`, translucent as a region |
| Negative, or removed | the owner's color, hatched, with a minus sign |
| A wall: a place where a graph has no height | `--math-axis`, thin and solid, with its x-value |
| A wrong guess | `--math-axis`, dashed |

- A strip keeps its shade when it moves. The student must be able to follow one strip from the first shape to the second.
- In V1 §3.3 a strip had the color of the side that grew. In §3.1 a strip has the color of its long side: u for the strips under the path and v for the strips beside it. This keeps the wanted area in `--math-area`, as in V1 Chapters 5 and 6.
- "Finite" and "without limit" are not two quantities. Do not make a region red because it has no finite total, as §3.7 does now. Use words and the sizes of the tiles.
- In §3.2 and §3.7, `--math-tangent` now marks a divergent area, a midline and a negative area. Remove these uses.
- Do not use `--math-handle-q`. It equals `--math-secant` in the dark theme. Six of these seven exhibits use it now, for a bound or a moving point.
- Use equal scales in §3.1, §3.2 and §3.3. The circle in §3.3 is now drawn as a tall oval.
- On a phone, all seven stages shrink as a whole and the plot text is 4 to 6 CSS px. Each exhibit needs a phone layout with plot text of at least 9 CSS px.

## Directions

### §3.1 `integration-by-parts`: the growing box sorts its strips into two piles

Before: the two regions that fill the box are right and must stay, but the box is finished when the student arrives, nothing links it to the product rule, and the bars and the small t-graph repeat the same three numbers.

- Start with the box of V1 §3.3, with width v and height u. When x grows, the box gains a strip on the right, u·dv, and a strip on top, v·du. Let the student grow it from a to b. The right strips collect under the path of the corner, and the top strips collect to the left of it. The box has grown by exactly the two piles together. This is the product rule, added up.
- Open on ln x from 1, with v = x and u = ln x. The path is the ordinary graph of ln x, so the pile under it is the wanted area. Prediction: find the area under ln x from 1 to e. No antiderivative of ln is known yet. Read the other pile from the vertical axis, as in V1 §1.4: it is the area beside v = eᵘ from u = 0 to u = 1, which is e − 1. The box is e, so the wanted area is exactly 1.
- Then x·cos x from 0 to π/2, with u = x and v = sin x. Put its usual graph below and run the threads of V1 §5.5 from x to v. The factor cos x leaves the height of a strip and goes into its width, so the strip becomes x high and cos x·dx wide. The other pile is only ∫sin x dx = 1, and the wanted pile is π/2 − 1 ≈ 0.571.
- Let the student exchange the roles: u = cos x and v = x²/2. The box is empty at both ends, and now u falls, so the other pile is hatched. It has the same size, 0.571, but it is ∫(x²/2)·sin x dx, which is harder than the question. Parts does not solve an area. It exchanges it for another one, so choose the exchange that makes u simpler.
- The usual mistake is to forget the box that was already there at a. For ln x from 2 to 4, the last box minus the other pile gives 3.55. Take away the first box, 2 ln 2 ≈ 1.39, and the answer is 2.16. Draw the first box hatched. Pointing to a region lights its term in the identity. Remove the balance bars, the t-graph, the slider track that is drawn inside the plot and the case u = v.

### §3.2 `trigonometric-integrals`: sin² is a point on a smaller circle that turns twice as fast

Before: the midline is correct, but the student is told that sin² swings about ½ and does not see where the ½ and the 2x come from; the odd power shows only that two arches cancel, and "peel one sine" is just a label.

- Put the unit circle of V1 §1.3 to the left of the graph, on the same vertical axis. From the top point (0, 1), drop a perpendicular to the spoke. Its foot Q is at height sin² x. The right angle keeps Q on a circle whose diameter is the upright radius from height 0 to height 1. Its center is at height ½ and its radius is ½. When the spoke turns through x, Q turns through 2x about that center. So sin² x = ½ − ½cos 2x is a picture and not a formula to remember. A level beam from Q draws the graph. Drag the point on the rim or on the graph.
- The height of Q divides the upright radius into sin² x below and cos² x above. At every x the two parts add up to 1. Shade both in the strip of height 1 beside the circle. The two waves have the same shape, a quarter turn apart, so each fills half: π of the 2π from 0 to 2π. Also let the student give a crest a half turn about the point where the graph crosses ½, so that it fills the next trough.
- Prediction: the average of sin² is ½ and the average of cos² is ½. What is the average of sin²·cos²? The usual answer is ¼. It is ⅛. The product sin x·cos x is the distance from Q to the upright diameter. It is large only when both waves are at the middle, and never larger than ½.
- For sin³ x, use the small triangle of V1 §3.5. When the point moves dx along the rim, the horizontal leg is sin x·dx. So one sine can become the width of a strip on the axis u = cos x, directly below the circle. The height that is left is sin² x = 1 − u². From 0 to π the hill becomes a parabola with area 4/3. The point moves to the left, and this is the minus sign in du = −sin x dx.
- Try the same move with sin² x. The height that is left is sin x = √(1 − u²), so the strips fill the top half of the unit circle, with area π/2. A root is left, so the move did not help, and the smaller circle was needed. An odd power has a sine to spend. The usual mistake is sin³x/3 for the integral of sin² x. It gives 0 from 0 to π, although the area is clearly positive. Remove the cos² button, the snap buttons and the rows of numbers.

### §3.3 `trig-substitution`: the root is a side of a right triangle, so find the triangle

Before: the triangle and the graph move together, but the graph of √(4 − x²) is a circle that is drawn as an oval, so the student does not see that the triangle is already inside the area; the three cases look like three separate tricks.

- Use equal scales, and draw the spoke from the center to the point on the graph. The upright side is √(4 − x²), the level side is x and the spoke is always 2. The spoke cuts the shaded area into a triangle and a sector. At x = 1 they are √3/2 ≈ 0.866 and π/3 ≈ 1.047, together 1.913. Measure θ from the vertical axis, so that x = 2 sin θ. The sector has area 2θ. This is the reason that an angle appears in the answer.
- Mark equal steps of θ on the rim and drop plumb lines to the x-axis, as in V1 §5.5. The marks are at 0, 0.52, 1, 1.41, 1.73, 1.93 and 2, and they crowd together near the edge. So dx is 2cos θ dθ and not dθ. Put the θ-graph below with equal steps. Each strip gets its height and also its width from 2cos θ, so the graph is 4cos²θ, the wave of §3.2.
- The usual mistake is to replace dx by dθ. For 0 to 1 it gives 1 and not 1.913. Show it as strips with the right heights and the wrong widths. Another mistake is to stop with θ in the answer. The triangle gives the way back: read cos θ from its sides.
- Then the other two roots, with the same circle of radius 2. Before the picture appears, the student puts the labels 2, x and the root on an empty right triangle. For √(4 + x²) the root is the longest side: draw the ray from the center to the level line at height 2, which it meets at x = 2 tan θ. For √(x² − 4) the longest side is x: from a point on the axis outside the circle, draw the tangent to the circle, and its length is the root. Here θ is measured from the horizontal axis, and x = 2 sec θ. Only one question decides: which side is the longest?
- For 1/(x√(x² − 4)), the strips in θ all have the height ½. A curve with no ceiling at x = 2 becomes a level rectangle, and the area from 2 to 4 is ½·π/3 ≈ 0.524. For 1/√(4 + x²) the strips have the height sec θ. State the range of θ beside each triangle, and say that the third picture shows x > 2. Remove the box of formulas in the plot, the Pythagoras check and the degrees.

### §3.4 `partial-fractions`: take away the right piece and a wall disappears

Before: matching two sliders to a target teaches adjusting until a number says "match"; the button gives the answer, and five curves at once hide the reason that each wall can be handled alone.

- Show R(x) = (3x − 1)/((x + 1)(x − 2)) with its two walls. Below, on the same x-axis, show what is left after a piece A/(x + 1) is taken away. This is "take away the line" from V1 §4.2 and §4.6. With A too small, what is left still goes up on the right side of the wall and down on the left. With A too large, the directions are exchanged. At A = 4/3 the wall disappears, and what is left is one simple curve, (5/3)/(x − 2). The second piece needs no search. Drag the piece itself up and down, or use one slider.
- Prediction: can B at the other wall help to remove the wall at −1? It cannot, because that piece has an ordinary height there. Near a wall only one piece speaks. Show this with a control that multiplies R by the distance to the wall. The wall becomes an open ring at height 4/3, as in the window of V1 §2.2. This is the cover-up rule, found and not announced.
- Then the area. Each piece is the curve 1/t of V1 §5.6, moved to its wall and made A times as high. From 3 to 5, the distance to −1 grows from 4 to 6 and the distance to 2 grows from 1 to 3. The areas are (4/3)·ln 1.5 ≈ 0.54 and (5/3)·ln 3 ≈ 1.83, together 2.37. The usual mistake is one logarithm of the whole denominator. Keep both bounds on one side of the walls. §3.7 explains why.
- Zoom out until the two walls look like one. From far away R looks like 3/x, and 4/3 + 5/3 = 3. For 4/(x² − 1) the pieces are −2 and +2, so the sum is 0 and the curve falls much faster, like 4/x². Keep this as the second function and remove the third.
- Last, one repeated wall: (x + 3)/(x − 1)². Prediction: which A removes this wall? None does. A simple piece goes up on one side and down on the other, but this wall goes up on both sides. The student needs a new piece, 4/(x − 1)², and then 1/(x − 1) is left. Remove the "RMS gap", the snap button and the probe with its two bars.

### §3.5 `integration-strategies`: send the area away and ask if you know the shape that arrives

Before: the pairs of similar functions are a very good choice and should stay, but the name of the method and the answer are on the screen from the start, so the student has nothing to decide, and three curves that are drawn together do not show why the methods differ.

- Use the layout of V1 §5.5: the area under f above, and the place where it arrives below. The student chooses a move: stretch (V1 §5.5), angle (§3.3), split (§3.4) or parts (§3.1). The strips travel to the new picture. The student then answers one question: do I know this shape? Stretch, angle and split keep the area, and parts exchanges it for another one inside a box. A move is a good strategy only when the shape that arrives is known.
- Open on 1/(1 + x²) and x/(1 + x²) from 0 to 1, side by side. The student predicts one method for each. Send both with u = 1 + x². The second one arrives under ½·1/u from 1 to 2, with area ½ln 2 ≈ 0.347. The first one arrives with a root left in its height, because no x was there to pay for the stretch. Send the first one with x = tan θ, and it becomes a level rectangle of height 1 and width π/4 ≈ 0.785. This is the wall of V1 §5.7.
- The usual mistake is ln(1 + x²) for the first one, which gives 0.693. Let the student test any proposed answer with V1 §5.3: the slope of the answer must equal the height of f. At x = 0 this answer has slope 0 and f has height 1. The test also works for an answer from a table or a computer.
- Then change one sign: 1/(1 − x²) from 0 to ½. A wall appears at 1 and the bottom has two factors, so split it. The area is ½ln 3 ≈ 0.549. This is one more reason to look at the form before choosing the move.
- Last, three relatives: x·e^(−x²), x·e^(−x) and e^(−x²). Prediction: which one has no ordinary formula? The usual answer is one of the longer ones. It is the shortest, e^(−x²). The first needs a stretch and the second needs parts. For the third, the stretch u = x² leaves a root, and it is known that no other move helps. Its area from 0 to 1 is a real number, about 0.747, and §3.6 finds it. Keep the names of the methods and the antiderivatives hidden until the student has chosen.

### §3.6 `numerical-integration`: the chord misses twice as much as the tangent

Before: the correct facts are all in the panel as numbers, but on the graph the errors are thinner than the lines, and Simpson's rule arrives as a finished parabola with no reason.

- Open with one wide panel on 1.6 sin x + 1.8 from 0 to 1.6. The trapezoid has the chord as its top. The midpoint rectangle has a level top. Let the student tilt this top about its middle until it is the tangent there. The area does not change, because one side gains what the other side loses. So "midpoint" is the area under the tangent of V1 §4.2. The curve bends down, so it lies between the chord and the tangent: 4.16 and 4.72. This is the inner and outer pair of V1 §2.1 with better edges.
- The errors are too small to see, so take away the chord, as in V1 §4.4. The chord becomes a level floor, the tangent becomes a straight ceiling, and the curve is a hill between them, drawn at a larger scale. Prediction: how much of the band is under the hill? The usual answer is half. It is about two thirds: the chord misses by 0.367 and the tangent by 0.190. For a parabola it is exactly two thirds.
- So start at the trapezoid and go two thirds of the way to the midpoint: (T + 2M)/3. This is Simpson's rule, and it gives 4.531. The true area is 4.527. The student moves a marker between T and M on a number line first, and then sees that the parabola through the three points gives the same number.
- Then double the panels. The errors of T and M become about a quarter, and the error of Simpson's rule becomes about a sixteenth. Show T, M and the true area as three marks that close together. Say that OpenStax counts half panels, so one panel here is n = 2 there.
- Keep the cubic with one panel from −1.5 to 2.5. Prediction: can a parabola give the exact area of a cubic? The parabola is above the cubic in one half and below it in the other. A half turn about the middle carries one gap onto the other, with area 1.4 each. Shade one solid and one hatched. Last, use e^(−x²) from §3.5. From 0 to ½ the curve bends down, so the true area is surely between 0.445 and 0.470. From ½ to 1 the bend changes at x ≈ 0.71, and then T and M make no promise. Remove the quartic, the "All Compare" view and the table of errors.

### §3.7 `improper-integrals`: each doubling multiplies the tile by the same number

Before: the comparison of p on both sides of 1 is the right question, but the picture looks nearly the same for a finite and an infinite total, the badge gives the verdict, and the reversal near 0 is only a rule to learn.

- Use the tiles of V1 §5.6: [1, 2], [2, 4], [4, 8] and so on. Stretch one tile 2 times wider and 2ᵖ times lower, and it is the next tile. So each tile has 2^(1 − p) times the area of the one before it. For 1/x the factor is 1 and every tile is 0.693. For 1/x² the factor is ½ and the tiles are ½, ¼, ⅛. Put these into a box of area 1. Each one takes half of the empty part, so the box never overflows.
- Below, use a ruler on which every doubling is one equal step, as in V1 §1.5. Threads join each tile to a bar of equal width and equal area. Now the student sees the first ten doublings, to x = 1024, in one picture. The bars shrink for p > 1, stay level for p = 1 and grow for p < 1. Drag p or drag the cutoff T.
- Predictions: a curve falls to 0, so must its area be finite? This is the usual mistake. For 1/x it falls to 0 and each doubling still adds 0.693. Then compare p = 1 with p = 1.1 up to 1024. The areas are 6.93 and 5.00, and the curves look almost the same. The first has no limit, and the second closes on 10. The size so far does not decide it. The factor does.
- For the spike at 0, turn the sheet over, as in V1 §1.4. The curve y = 1/√x becomes x = 1/y². So the spike of p = ½ from 0 to 1 is the tail of p = 2 that stands on a unit square: 1 + 1 = 2. A spike with p is a tail with 1/p, and this is the reason that the rule is reversed. The curve 1/x is its own mirror, so both of its ends have no finite area.
- Last, 1/x from −1 to 1, with a cutoff on each side that the student moves alone. The left tiles are hatched. With equal cutoffs the total is 0. Keep the left cutoff twice as far from 0 as the right one. One tile has no partner, and the total is 0.693 however close they come. The answer depends on the way that you arrive, so there is no answer. The same wall makes F(1) − F(−1) false for 1/x²: it gives −2 for a curve that is always positive. Remove the badge and the rows of numbers.
