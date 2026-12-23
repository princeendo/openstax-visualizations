# Calculus Volume 1, Chapter 5: Integration

§5.1 laid areas out as lengths: §5.2 gives that length a direction, §5.3 stands it up at every x and finds that its slope is f, and §5.4 makes it a real road, all with the one function t − 1, so the numbers −½, 2 and 1.5 return with a new meaning each time. The last three sections change the shape of a strip and keep its area: §5.5 with the threads of §3.6, §5.6 with a stretch that leaves 1/t unchanged, and §5.7 with the unit circle of §1.3.

## Color grammar

These meanings continue Volume 1 Chapters 1 to 4.

| Quantity | Token |
| --- | --- |
| The curve in §5.2, §5.5, §5.6 and §5.7, the circle, an antiderivative F, the moving object and its position s | `--math-curve` |
| A rate that is being added up: f in §5.3 and the velocity v in §5.4, with their bars and the tangent of A | `--math-tangent`, as in §3.2, §3.4 and §4.10 |
| Inputs and their changes: the bounds a and b, Δx, du, a direction of travel along the axis | `--math-secant` |
| An accumulated amount, as a region, a length on a line, or a height A(x) | `--math-area`, translucent as a region and solid as a length |
| Any part that counts as negative, and a total below zero | the owner's color, hatched, with a minus sign |
| The current input being moved: x, T, a split point c, θ | `--math-parameter` |
| In §5.7 only: the angle θ, as an arc of the rim and as the region with the same size | `--math-parameter`, translucent as a region |
| In §5.7 only: a height on the circle, sin θ, and a height on the wall, tan θ | `--math-area` and `--math-tangent`, as in §1.3 |
| A wrong guess | `--math-axis`, dashed |

- A region and the length with the same size always have the same color and the same shade. This is how the eye carries an area to a line.
- Hatching belongs to the contribution and not to the place. When a step goes to the left, a region above the axis is hatched and a region below it is solid.
- §5.1 still shows areas below zero in `--math-tangent`. In this chapter that color means a rate, so use hatching from §5.2 on. Both have a minus sign.
- A(x) and F are not the same quantity, so they do not have the same color. In §5.3 the student moves one onto the other.
- Do not use `--math-handle-q`. It equals `--math-secant` in the dark theme. Five of these six exhibits now draw a bound or a moving point in it.
- On a phone, all six stages shrink as a whole and the plot text is about 5 CSS px. Each exhibit needs a phone layout with plot text of at least 9 CSS px.

## Directions

### §5.2 `definite-integral-signed`: a strip has two signs, one from its height and one from its step

Before: the bounds, the swap and the direction arrow work and should stay, but the student is told "signs flipped!" and is not shown why, and the opening cubic has small extra pieces at both ends that hide the simple case.

- Open on f(x) = x − 1 with a = 0 and b = 3, so that the areas are triangles that the student can find: ½ below the axis and 2 above it. Step from a to b. Each strip has a height and a step Δx, and both are arrows with a sign. Multiply the signs as in the strips of §1.2. Up and right is plus, down and right is minus, up and left is minus, and down and left is plus.
- Below the graph, lay every contribution end to end on a number line. This is the bar of §5.1 with a direction. A plus strip walks right, and a minus strip walks left. The integral is the place where the walk ends: 0 → −0.5 → 1.5. The strips and their pieces of the walk have the same shade. Drag b on the graph or drag the end of the walk. If two values of b give the same end, choose the one nearest to the present b. With a = 0 the walk cannot end below −0.5, so the end stops there.
- Predictions: where does the walk end for b = 3? The usual answer is 2.5, which adds both areas. That is the length of the walk and not its end. Then integrate from 3 to 2, where the graph is above the axis. The usual answer is plus, but it is −1.5. From 1 to 0 the graph is below the axis and the answer is +0.5.
- Reversed bounds retrace the same walk from the other end, so the total changes sign and the region does not. A split at c is a stop on the walk. Let c go outside [a, b]: from 0 to 4 the walk reaches 4, and then from 4 back to 3 it loses 2.5 and ends at 1.5 again. The rule holds for every order of a, b and c.
- Keep the cubic on [−2, 2] as a second choice, and ask for its total before any strip is drawn. Every step on the right has an opposite step on the left, so the walk returns to 0. Remove the other two curves, the second swap button and the readouts that repeat the walk. More and thinner strips make the walk exact, as in §5.1.

### §5.3 `ftc-accumulation`: divide the new strip by its width, and its height is the slope

Before: the two linked graphs, the strip and the tangent are right and should stay, but the graphs have different vertical units, the strip width is fixed, and "slope = f(x)" is printed beside the point, so the student reads the theorem and does not find it.

- Use the layout of §4.10: A above, f below, one x-axis and the same vertical unit. §4.10 left a thin rectangle under f without an answer, and this is the answer. Stand the total of §5.2 up at each x: the height of A is the end of the walk so far. The region under f and the height of A have the same color, and a new strip adds a step of the same shade to the top of A.
- Give the student Δx and one control, "divide by Δx", as in §3.3. In the lower graph it widens the strip to one unit and does not change its height. In the upper graph the same control enlarges the small step to a triangle with run 1. The area of the widened strip and the rise of the triangle are the same number, ΔA/Δx. As Δx shrinks, the top of the strip becomes level and both become the bar f(x). At x = 2 on f(t) = t − 1, the values are 1.25 for Δx = 0.5 and 1.05 for Δx = 0.1, and they close on 1.
- Prediction: A(x) starts at a = 0. What is the slope of A at x = 2? The usual answer is 0, because A(2) = 0. The slope is 1, the height of f, and not the height of A. Then ask where A is lowest. It is at x = 1, where f changes from minus to plus, and not where f is lowest. This is the first derivative test of §4.5.
- Drag a. The whole graph of A moves up or down and no slope bar changes. This is the pin of §4.10. Then place any antiderivative F beside it in `--math-curve`, with its own height, and let the student lift A by F(a) until the two are one curve. So the area from a to b is F(b) − F(a), a difference of two heights, and C does not matter. The usual mistake is to read F(b) alone as the area. For F(x) = x²/2 − x + 2 from 0 to 3, F(3) is 3.5, F(0) is 2 and the area is 1.5.
- Keep t² with a = −2, where the slope is 0 at x = 0 but A does not turn. Keep the bell as the last test: it has no antiderivative in ordinary formulas, but the strips still build one. Remove the other three curves.

### §5.4 `net-change-theorem`: change does not need a starting place, but a final place does

Before: the round trip and the fold are good ideas and should stay, but the road shares no axis with the graph, the trip always starts at 0, so position and displacement look like the same thing, and the fold adds a second region in place of moving the first.

- Turn the road upright, as in §3.4, with s(t) beside it on the same vertical axis and v(t) below on the same time axis. Use v(t) = t − 1 for three seconds. Each strip under v becomes one step on the road, with the same shade and a length equal to its area. This is the walk of §5.2 on a real road. One-second strips give −0.5, +0.5 and +1.5.
- Let the student drag the start s(0) along the road. The whole walk and the graph of s move with it, and nothing under v changes. Stack three lengths beside the road: start, signed change, final position. From 2 the traveler reaches 3.5. From 10 the traveler would reach 11.5. This is the missing height of §4.10 as a place on a road.
- Make the fold one continuous control on both pictures. The hatched region turns about the time axis until it is above it. At the same time, the backward leg on the road swings about its turning point until it points forward, like a folding ruler, and any earlier legs move with it. When the ruler is straight, its length is the distance, 2.5. The region changes from hatched to solid as it crosses the axis.
- Predictions: start at 2, stop at T = 3, and mark the final position. The usual mistakes are 1.5, which is only the change, and 4.5, which adds the distance. Then stop at T = 2. The traveler is back at the start and the change is 0. How far was the trip? It was 1, not 0. The distance is the integral of |v| and not the size of the integral of v.
- Keep "Cruise & Reverse" as the test, with T = 6. The student must split the time at both turns, t ≈ 1.39 and 4.61. The legs are about +1.0, −1.4 and +1.0, so the change is 0.6 and the distance is about 3.4. Replace the oscillation with one new story for the first graph: a tank that starts with 2 liters, and v is the flow in liters per second. The level falls to 1.5 and then rises to 3.5. The theorem is about any rate, and not only about motion.

### §5.5 `u-substitution-stretch`: every strip gets wider and shorter, and keeps its area

Before: two correct areas are compared by number, but the u-axis is drawn at half the scale of the x-axis, so the strip that should be twice as wide looks equally wide; in the fold, only one middle strip is shown and the part that cancels is missing.

- Put the x graph above and the u graph below, with the same units on both. Run threads from equal steps on x down to u = g(x), as in §3.6. The gap between two threads becomes g′(x) times as wide. Each strip rides its two threads down to the u-axis with one continuous control. It becomes g′ times wider and g′ times shorter, so its area does not change. Drag the strip on either graph.
- Open on 2 sin(2x) from 0 to π/2, with u = 2x. A strip is two blocks of height sin(2x), one on top of the other. On the u-axis the same two blocks lie side by side. The factor g′ in the integrand is the second block, and it pays for the wider step. Both arches have area 2. This is the reason for du = g′(x) dx.
- Predictions with the two usual mistakes: the bounds in x are 0 and π/2. Mark the bounds in u. Keeping 0 and π/2 covers half of the arch and gives 1. Then take away the 2 and integrate sin(2x). Each strip now has one block, but its place on the u-axis is still two blocks wide, so half of every place is empty. The area is ½ of the arch, which is 1. This is where the ½ comes from.
- Use u = x² with 2x·e^(−x²) from −1.2 to 0.6 for the fold. Show the path on the u-axis in two lanes. The first leg goes left from 1.44 to 0, and its strips are hatched because the steps go left, as in §5.2. The second leg goes right from 0 to 0.36. The first gives −0.763 and the second gives +0.302. The two legs over [0, 0.36] cancel, and the hatched part from 1.44 to 0.36 is left: −0.461. The threads crowd together near x = 0, because g′ is 0 there.
- Prediction on the same curve: integrate from −1.2 to 1.2. Both bounds become 1.44, so the path goes to 0 and comes back, and the total is 0. Remove the shift u = x + 2, which has no stretch and repeats §1.1. Remove the "Area" boxes and the line of equal numbers under the graphs.

### §5.6 `exp-log-integrals`: under 1/t, multiplying x adds the same area each time

Before: the linked graphs are correct, but "area under 1/t = ln x" is only an announcement: the exhibit shows that the numbers agree and does not show why this area is a logarithm. The preset at x = e gives the answer to the most interesting question.

- Shade a tile under 1/t from 1 to 2. Let the student stretch it to the right by a factor s, with one control. It becomes s times wider and s times shorter, as in §5.5, and it fits exactly under the same curve from s to 2s. The area does not change. For any other power of t, the piece from s to 2s has a different area.
- So the tiles [1, 2], [2, 4] and [4, 8] have equal areas, about 0.693 each. Put the graph of A(x) below on the same x-axis. A rises by one equal step each time x doubles. This is the staircase of §1.5 after the sheet was turned over: multiply on one axis, add on the other. An accumulation that does this is a logarithm. Drag the end of the first tile to change the ratio, and all tiles change with it.
- Predictions: the area from 1 to 2 is 0.693. What is the area from 2 to 4? The usual answers are "less, because the curve is lower" and "more, because it is wider". Then, with the areas to 2 and to 3 shown, find the area to 6. It is their sum, 0.693 + 1.099 = 1.792, because the tile from 1 to 3 stretches onto the tile from 2 to 6. Last, set the ratio so that one tile has area exactly 1. The student finds e, so remove the preset that gives it.
- Step left from 1. The tiles [½, 1] and [¼, ½] have the same area again, but the steps go left, so A(¼) is −2 tiles, about −1.386. Equal tiles never run out in either direction, so ln x has no ceiling and no floor, although 1/t goes to 0. The power rule cannot give this answer, because it divides by n + 1 = 0.
- Keep e^(kt) as the second view, with k < 0 first, because its tiles do run out. In §3.9 the tangent at P has the footprint 1/|k|. The whole tail to the right of x has the same area as a rectangle with the height at x and that footprint. For k = −0.8 the area so far and the area still to come always add up to 1.25: at x = 2.4 they are 1.067 and 0.183. Drag x and see area pass from the tail to the solid part. For k > 0 the tail is on the left. The usual mistake is to forget the division by k.

### §5.7 `inverse-trig-integrals`: the bar is how much rim one step of height cuts off

Before: the circle and the graph are the right pair, but they share no axis: x is a height on the circle and a width on the graph, so the student sees two equal numbers and does not see why an area is an angle.

- Turn the graph on its side, as in §1.4, and put it beside the circle on the same vertical axis. A height x on the circle is now the same height on the graph. A thin level slab of thickness dx crosses both. On the circle it cuts a small piece of rim. On the graph it cuts a bar of length 1/√(1 − x²). The area of the bar is the length of the piece of rim. Both use `--math-parameter`. Drag P on the rim or drag x on the graph.
- Show the reason with the small triangle of §3.5. The piece of rim is the long side and dx is the upright side. The triangle has the shape of the spoke triangle, with sides 1 and √(1 − x²), so the rim is dx/√(1 − x²). At height 0 the rim is upright and the bar has length 1. Near the top the rim is almost level, one slab cuts a long piece, and the bar is long.
- Prediction: cut the height from 0 to 1 into four equal slabs. Do they cut the quarter rim into four equal arcs? The arcs are about 0.25, 0.27, 0.32 and 0.72. The usual mistake is that half of the height is half of the angle, 45°. At x = ½ the angle is π/6, which is only a third. Put matching marks at π/6 on the rim and on the region. At x = 1 the bar has no end, but the quarter rim does, so the total closes on π/2. Let x come close to 1 and mark 1 with an open ring.
- For arctan, keep the circle and use the wall x = 1 of §1.3. Now equal steps go up the wall, and the student asks how much angle each step covers when it is seen from the center. The bar is 1/(1 + x²): a higher step is farther away and more tilted. The first unit of wall covers π/4. Prediction: how much angle does all the wall above it cover? The usual answer is much more, or no limit. It is also π/4. An endless wall fits in a quarter turn, but the endless tiles of §5.6 did not fit in any finite area.
- Let the student change the radius or the distance to the wall from 1 to 2. For 1/√(4 − x²), only the ratio x/2 matters, and x = 1 gives π/6 with no factor in front. For 1/(4 + x²) up to x = 2, the angle is π/4 but the area is π/8, so the factor ½ stays: (½)·arctan(x/2). The usual mistake is to use the same factor for both. Remove the degrees, the triangle table and the repeated line of equal numbers.
