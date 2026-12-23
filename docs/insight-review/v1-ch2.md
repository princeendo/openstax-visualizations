# Calculus Volume 1, Chapter 2: Limits

The whole chapter can use one picture: narrow a window on the x-axis and watch the shadow that the graph casts on the y-axis, which is the sideways shadow from §1.1. The two previews in §2.1 end at a place where the formula gives no answer, §2.2 finds the answer by shrinking the shadow, §2.3 traps the shadow between two bounds, §2.4 asks whether the shadow has a gap, and §2.5 makes the shadow fit inside a band that someone else chooses.

## Color grammar

These meanings continue Volume 1 Chapter 1. Inputs are `--math-secant`, outputs are `--math-area`, and slopes are `--math-tangent`.

| Quantity | Token |
| --- | --- |
| The curve, and the movable point f(a) that belongs to it | `--math-curve` |
| Inputs: a run h or Δx, a window on the x-axis, the interval [a, b], δ, cos θ | `--math-secant` |
| Outputs: a rise, a shadow on the y-axis, L, ε, sin θ | `--math-area` |
| Area under the curve, and the room between two bounds | `--math-area`, translucent |
| Slopes: the secant line (dashed), the tangent line (solid), slope as a height, tan θ | `--math-tangent` |
| Below zero: negative area | `--math-tangent`, always with a minus sign |
| Outputs that fall outside the ε-band | `--math-tangent`, hatched, with the word "escapes" |
| The current input being moved: Q, a probe x, c, θ | `--math-parameter` |
| A bound that is not the curve, or a wrong guess | `--math-axis`, dashed |
| A place with no value | an open ring in the color of its graph |

- Left and right are not different quantities, so they do not get different colors. Show the left shadow solid and the right shadow striped, in two lanes side by side, and label them "from the left" and "from the right".
- A vertical band is always `--math-secant` and a horizontal band is always `--math-area`. Draw the band that is allowed as a pale fill, and the shadow that really happens as a solid bar inside it.
- Do not use `--math-handle-q` in this chapter. It equals `--math-secant` in the dark theme. Several exhibits here use it for the moving point.
- On a phone, these stages shrink the whole drawing, and the axis labels become too small. Every exhibit needs a phone layout with plot text of at least 9 CSS px.

## Directions

### §2.1 `secant-to-tangent`: the triangle shrinks, but its slope does not

Before: the tangent and its slope are shown from the start, so the student has nothing to find, and the slope is a number in a side panel that is not joined to the picture. The vertical tick labels are also rounded to 2, 2, 1, 1. Dragging Q is good and should stay.

- Turn slope into a height. Use equal scales, and put a wall one unit to the right of P, as in §1.3, where tan θ was the height at which the spoke's line met the wall x = 1. The secant line through P and Q meets this wall at a height above P equal to rise ÷ run. The small triangle (run h, rise f(x₀ + h) − f(x₀)) and the wall triangle (run 1) have the same shape.
- Send a level beam from the wall to a second graph on the right: slope against h, on the same vertical scale, with its zero level with P. As Q moves, the beam draws this graph. Drag Q or drag h on the slope graph. On a phone, keep them side by side and make the slope graph narrow, so the beam survives.
- Open on f(x) = x² with P = (1, 1) and h = 1. The slope is 2 + h for every h except 0. At h = 0 there is no second point, both legs are zero, and the slope graph has an open ring at height 2. Hide the tangent line and its slope until the student has placed a marker where the graph is heading. The usual mistake is to say that the slope becomes 0 or cannot be known because the triangle disappears. §2.2 opens on this same open ring.
- Replace the zoom slider with a lens: enlarge the piece of curve near P by 1/|h| and lay it over the wall triangle. The small triangle becomes the wall triangle exactly, and the curve inside straightens as h shrinks. At the corner of |x| the lens changes nothing, however far it zooms.
- Use one exhibit with two openings, chosen from the current route with `useRouter`. §2.1 asks what happens to the slope as Q reaches P. §3.1 opens with P at the corner of |x| and asks for the slope from each side: the slope graph sits at −1 for h < 0 and at +1 for h > 0, so there is no one height to fill in. Then §3.1 returns to a smooth curve, uses the lens, and draws the tangent.

### §2.1 `riemann-sums`: all the error fits in one tower

Before: raising n makes the picture look better, but the answer is printed from the start, there are four rules and three sliders, and nothing shows why the error must disappear.

- Draw left and right rectangles together on the opening curve 0.35x² + 0.5 over [0, 2.5]. The curve rises, so the left rectangles fit under it and the right ones cover it. Shade the shared part solid and the difference lightly. The true area lies between the two totals. This grows from the area of a rectangle, and it is the same inner and outer pair that Volume 2 §7.4 uses for wedges.
- Give the student one control that slides every light piece sideways to the right end. The pieces keep their heights, so they stack exactly into one tower. Its width is Δx, and its height is f(b) − f(a), which never changes. More slices make the tower thinner and never taller, so the gap goes to zero. Leave faint outlines of earlier towers.
- Let the student change n by dragging the first divider as well as with a slider. Prediction: with 4 slices the gap is about 1.37; what is it with 8? It halves exactly, to about 0.68. The usual mistake is to think that rectangles leave an error that never goes away, or that more pieces add more error.
- In §2.1 show only this, with one control for n and no integral sign or exact value until the end. At Δx = 0 there are no rectangles to add, which is the same missing place as h = 0 in the first exhibit. The area is the number that both totals close in on.
- In §5.1 and Volume 2 §1.1, start with left, right and midpoint available, with trapezoids as a second choice and signed area as a preset with minus signs. Add one trap: on [−2, 2] this curve has f(a) = f(b), so left and right agree for every n. With 4 slices both give 4.10, but the area is about 3.87. The two rules agree and are both wrong. Left and right are sure to trap the area only on a piece where the curve goes one way, so split the interval at the turning point.

### §2.2 `limit-explorer`: shrink the window and watch the shadow close

Before: the movable dot is a good idea and should stay, but the limit is printed as "→ 2.00" before the student moves anything, and two numbers settling beside the graph do not show what "getting close" means.

- Put a window around x = a on the x-axis, and leave out a itself. Push the piece of graph above it sideways onto the y-axis, as in §1.1. The left and right pieces cast separate shadows in two lanes. Drag either edge, or both together. As the window narrows, the shadows shrink. The limit exists when both close down on the same height.
- Give f(a) its own mark in a third lane on the y-axis. It is never part of a shadow, because the window leaves out a. Drag the dot anywhere and the shadows do not move. Drag it into the ring and all three lanes agree, which prepares §2.4. This replaces the separate continuous preset.
- Open on (x² − 1)/(x − 1) at a = 1, and say that this is the slope machine from §2.1 with h = x − 1. At a the formula is 0/0, but for every other x it equals x + 1, so the ring is at height 2.
- Prediction: cover the column at x = a with a card. The student uses only the neighbors to mark a height for each side, then lifts the card. On the hole the dot is somewhere else, and the usual mistake is to say that the limit is f(1). On the jump the dot sits halfway between 1.3 and 2.8, and the usual mistake is to average the two sides. The shadows close on two different heights, so there is no two-sided limit.
- Choose presets for four different shadows: they meet (hole), they close on two heights (jump), they run off the frame in opposite directions (0.6/(x − 1) + 1), and they never shrink (sin(1/(x − 1)), whose shadow stays at [−1, 1] for every window). The last one returns in §2.3.

### §2.3 `squeeze-theorem`: a wild factor is safe when the other factor shrinks

Before: the pinch is clear, but the two parabolas arrive with no reason, the opening view is too wide to show the wave being trapped, and the section's main subject, the limit laws, is missing.

- Let the student build the function from two factors, stacked in strips on one x-axis as in the factor strips of §1.2: A(x) above, B(x) below it, and the product at the bottom. Plumb lines join them. A probe x shows the product height as A times B. Drag it on any strip.
- Start where both factors settle: A = 1 + x and B = 2 + x, so the product settles at 1 × 2 = 2. This is the product law. Then change B to sin(1/x), the wave from §2.2 whose shadow never shrinks. The product law no longer applies because B has no limit.
- Show where the bounds come from. B always stays between −1 and 1, so the product stays between −|A(x)| and |A(x)|. Stretch the band [−1, 1] on the B strip by A at each x, and it becomes the funnel on the product. With A = x² or |x| the funnel closes at 0 and the product must follow. With A = 1 + x the funnel is still 2 units wide at x = 0, and there is no limit. Open with |x| no wider than about 0.3, and let the zoom follow the probe.
- Prediction: "B has no limit at 0. Does x² times B have one?" The usual mistake is to answer no. A second usual mistake is that sin(1/x) alone has a limit because it is bounded.
- Give one other view, for a quotient whose denominator goes to 0: sin θ/θ on the unit circle from §1.3. For 0 < θ < π/2, shade three nested regions: the triangle with height sin θ, the sector, and the triangle that reaches the wall at tan θ. Their areas are ½ sin θ, ½θ and ½ tan θ. This gives cos θ < sin θ/θ < 1. Beside the circle, plot sin θ/θ between cos θ and 1 with an open ring at θ = 0, and drive both with the same θ. For negative θ, all three curves are mirror images. Prediction: top and bottom both go to 0, so what does the ratio do? It closes on 1, not 0.

### §2.4 `continuity-ivt`: a continuous graph leaves no gap in its shadow

Before: moving L and seeing c appear works, and the three-crossing case should stay. But the exhibit only reports that c is missing, the first half of the section (what continuity at a point means) is absent, and "IVT Violated" is false. The theorem is never violated; its condition is not met.

- Push the graph over [a, b] sideways onto the y-axis, as in §1.1 and §2.2. A continuous curve on a closed interval casts one unbroken bar. On the jump, a stretch of the bar is missing. The level line at L meets the curve exactly when L lands on the bar, so a height in the gap has no c. Drag L up the bar, or drag c along the curve and let L follow. Let a level beam and a plumb line join L, the curve and c.
- Beside the bar, mark the part from f(a) to f(b). This is all that the theorem promises. On [−2, 2] the promise is 0.6 to 1.8, but the cubic's shadow runs from about 0.45 to 1.95. L = 1.2 has three crossings, and L = 1.9 has two although the theorem says nothing about it. The usual mistakes are "exactly one c" and "no promise means no c".
- Let the student repair a break by dragging the point f(0.8). On the hole, the three lanes from §2.2 (left, right, value) agree when the point reaches 1.48, and the pinhole in the shadow closes at the same moment. This is the meaning of continuity at a point. On the jump, the sides close on 0.68 and 2.48. One point fills only one height, so no choice repairs it. Ask before each: can one point fix this?
- Prediction: cover the middle of the graph and show only f(a), f(b) and L between them. Must the curve cross L? The choices are "yes", "no" and "cannot tell". The right answer is "cannot tell". Then add the word "continuous", and the answer becomes "yes". Lift the card on both the cubic and the jump.
- Say "continuity fails, so there is no promise" in place of "violated". On the jump, L = 0.5 with [−1.5, 2.5] still has a c, because it lands on a part of the shadow that is there. Color [a, b] `--math-secant`, L and the shadow `--math-area`, and c `--math-parameter`.

### §2.5 `epsilon-delta-game`: someone names ε, and the curve gives you δ

Before: the crossing bands and the escaping piece of curve already work, so keep them. But the largest valid δ is printed in two places before the student tries, so there is no challenge, and nothing shows where δ comes from. "Jump gap 0.60" is also wrong: the jump is 1.2, and 0.60 is the distance from L to each side.

- Make it a real round. The other player names ε as a band around L. The student drags δ and then checks. Draw the actual shadow of the window as a solid bar inside the pale ε-band, as in §2.2: the student wins when the whole shadow fits. On a miss, mark one input that escapes and follow it up to the curve and across to the y-axis. Show no best δ until the attempt is made. A smaller δ than the best one also wins.
- After the attempt, show how the curve gives δ. Run the two edges L − ε and L + ε across to the curve and down to the x-axis, which is the backward route of §1.4. They land at two distances from a, and δ can be no larger than the shorter one. On the quadratic with ε = 0.5 the distances are about 0.43 on the left and 0.33 on the right. The usual mistakes are to use the longer one or to set δ = ε.
- Keep each winning box as a faint outline while ε shrinks. The boxes nest and close on the point (a, L). A limit means that this can go on for every ε, not that one δ works. Prediction: keep δ = 0.40 from the line at ε = 0.64 and let ε drop to 0.32. The old δ fails, and 0.20 is the largest that wins.
- On the jump, let the student move L as well. The two sides close on 1.4 and 2.6. At ε = 0.6 no choice of L and no δ can hold both sides. At L = 2 and ε = 0.8 a δ does exist, up to 0.4, so one win proves nothing. One ε with no answer is enough to show that L is not the limit.
- Show the window with a left out, and let the student move the dot f(a) out of the band. The round is still won, as in §2.2. Keep this change light: one plot, one round, and no table of attempts.
