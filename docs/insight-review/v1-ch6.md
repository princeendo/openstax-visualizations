# Calculus Volume 1, Chapter 6: Applications of Integration

Chapter 5 added strips under a graph. This chapter adds slices of other things, and every answer becomes an area under a second graph: cut the object, find how much one slice adds, and draw that amount as a bar below the slice. The solid of §6.2 returns in §6.3, the hypotenuse of §3.1 becomes a height in §6.4, the balance point of §6.6 explains the volumes of §6.3 and the pump of §6.5, and the area under 1/t from §5.6 becomes the exponential in §6.7, growth in §6.8 and the hyperbola in §6.9.

## Color grammar

These meanings continue Volume 1 Chapters 1 to 5.

| Quantity | Token |
| --- | --- |
| The curve f, the outline of a solid, the plate in §6.6, the circle and the hyperbola | `--math-curve`, translucent as a body |
| The lower curve g in §6.1 and the surrounding temperature in §6.8: a floor | `--math-axis`, solid and thick |
| Inputs and their changes: x, dx, a radius that is measured along x, an arm in §6.6, the wall in §6.7, a half-life, cosh t as a width (as cos θ was in §1.3) | `--math-secant` |
| Outputs: a height f(x), a radius that is measured along y, sinh t | `--math-area`, as a line |
| One slice of an area, a volume, a painted surface, a work or a moment, its bar on the graph, and the total | `--math-area`, translucent |
| How much a slice adds for each unit of its thickness: the top edge of the second graph, a cross-section's area as a height, a force, pressure times width | `--math-tangent`, as a rate had in §5.3 and §5.4 |
| The tangent, a slope, a small length ds, the stretch √(1 + f′²) | `--math-tangent` |
| Removed or negative: a hole, a part where f is below g, a moment to the left | the owner's color, hatched, with a minus sign |
| The current input being moved: the slice position x or y, t, the fulcrum | `--math-parameter` |
| A wrong guess | `--math-axis`, dashed |

- A slice of the object and its bar on the second graph always have the same shade. The bar stands directly below the slice, or directly beside it, on a shared axis. This one layout serves §6.1 to §6.6.
- The bar's width is the slice's thickness, and its height is what the slice adds for each unit of thickness. So the bar's area is the amount.
- A circumference has the color of its radius, because it is that radius times 2π.
- A floor is solid and a wrong guess is dashed. In §6.1 the floor becomes the real axis, so they have the same color for a reason.
- Do not use `--math-handle-q`. It equals `--math-secant` in the dark theme. Eight of these ten exhibits use it now.
- Use equal scales. The circles in §6.4 are now ovals, the triangle in §6.6 is drawn on unequal axes, and the sheet in §6.3 is drawn taller than wide although it is four times wider than tall.
- On a phone, all ten stages shrink as a whole and the plot text is 4 to 5.4 CSS px. Each exhibit needs a phone layout with plot text of at least 9 CSS px.

## Directions

### §6.1 `areas-between-curves`: let the strips fall to a flat floor

Before: the strip and the crossing work and should stay, but "top minus bottom" is only a label on the strip, and the student does not see that the answer is one ordinary area under one ordinary graph.

- Cut the region into strips that hang between f and g. One control lets every strip fall straight down until it stands on a level floor. The curve g flattens into the axis, and the tops of the strips draw the graph of f − g. No strip changes its width, height or shade. This is a region under one graph, as in §5.2. Drag the strip in either picture.
- Open on f(x) = 3 − x² and g(x) = x + 1. The curves meet at x = −2 and x = 1, and the area is 4.5. Prediction: move both curves down by 4, so that the whole region is below the x-axis. What is the area now? The usual answer is that it becomes negative. The fallen strips do not change at all. Only the difference of the heights matters, and not the place.
- Then the crossing: keep the cubic and the line. The strips after the crossing hang below the floor and are hatched, and the total is 0, as in §5.2. Turn the hatched part up with the fold of §5.4, and the total is about 2.11. Mark the crossing on the floor, where the strip has height 0. Remove the words "naive" and "geometric" and the readout "Crossings in (a, b) 0.00", which is the place of the crossing and not a count.
- Third region: between y = √x, y = x − 2 and the x-axis. Let the student turn the knife. Vertical strips have a different floor before and after x = 2, so they need two integrals, 1.89 + 1.45. Level strips always run from the parabola to the line, so one integral is enough: ∫₀² (y + 2 − y²) dy. Both give 10/3. In this direction the strips fall sideways to the y-axis. Replace the trig pair with this region.

### §6.2 `volumes-slicing-disks`: a volume is the area under a graph of areas

Before: the solid and its face are clear and should stay, but A(x) is only a number, so the integral has no picture; the hollow solid also gives no reason to square each radius first.

- Put the graph of A(x) under the solid on the same x-axis. A slab of thickness dx stands above a bar of width dx, and the height of the bar is the area of the slab's face. So the bar's area is the slab's volume, and both have the same shade. The region under the graph is the whole solid. Drag the slab or the bar. A second control turns the flat region under f about the axis, so that the student sees where the disk comes from.
- Open on y = √x from 0 to 4, turned about the x-axis. Prediction: sketch the graph of A(x). The usual answer is another curve like √x. It is a straight line, πx, because the radius is squared. At x = 4 the radius is only 2 times the radius at x = 1, but the face is 4 times as large. The region is a triangle, so the solid fills exactly half of its cylinder: 8π of 16π.
- Hollow it: use the region between √x and x/2 on [0, 4], where the two edges meet at both ends. Show the full disk as a bar, and then take away the bar of the hole, hatched. At x = 1 this leaves 3π/4. Offer the usual mistake, π(R − r)², as a dashed small disk made from the gap: π/4. The gap is narrow, but the ring is long. Over the whole solid the mistake gives one fifth of the true volume, 8π/15 and not 8π/3.
- Keep the squares on a round base, and put them beside a ball of radius 2. The base is the same, so at each x the two faces are a square and the circle that fits inside it. The two area graphs have the same shape, and every bar is 4/π times as high. So the volumes have the same ratio, 42.7 and 33.5. A formula for a ball is not needed to compare them.
- Let the student push the slabs sideways, like a stack of coins. The solid leans and no bar changes. This is the falling strip of §6.1 with one more dimension. Remove the boxes that repeat A and dV.

### §6.3 `cylindrical-shells`: each strip is as important as its trip is long

Before: the unrolling is a good idea and should stay, but the sheet is not to scale, so 2πx does not look like a length, and nothing connects one sheet to the total.

- Use the solid of §6.2 again, now standing up: the region under y = 4 − x² on [0, 2], turned about the y-axis. Draw a strip in the flat region and turn it with one control. It travels a circle of length 2πx and leaves a thin wall. Cut the wall and unroll it, with the same scale for all lengths. The sheet is 2πx wide and f(x) high. At x = 1 it is about 6.3 wide and 3 high.
- Under the solid, on the same x-axis, draw a bar of width dx whose height is the area of the sheet. The region under this graph is the volume. The graph is the region under f after each strip is multiplied by its trip.
- Prediction: which strip adds the most? The usual answer is the tallest one, near the axis. That strip has almost no trip, and the bar there is 0. The strip at the rim has the longest trip and no height. The largest bar is at x ≈ 1.15. Let the student set a flag before the graph is shown.
- Cut the same solid with the level slabs of §6.2, in the same position. The slab graph is a triangle and the shell graph is a hill, and both have area 8π. Then use the arch y = x(3 − x) on [0, 3]. A level cut is a ring, and both of its edges must be solved from the curve. A shell needs only x. Both methods give 13.5π. A strip parallel to the axis makes a shell, and a strip across the axis makes a disk or a ring.
- Move the axis to x = −1. Every trip becomes 2π(x + 1), and the first volume grows from 8π to 56π/3. The usual mistake is to keep 2πx. The sheet shows that the radius is the distance to the axis, and not the number x. Remove the other two profiles and the box of numbers.

### §6.4 `arc-length-polygonal`: how much curve stands above each unit of floor?

Before: the chords and their triangles are right and should stay, but the two axes have different scales, so no drawn length is true, and √(1 + f′²) comes from a formula and not from the picture.

- Return to the slope machine of §3.1: from P go 1 to the right, and the tangent rises by f′(x). The long side of this triangle is √(1 + f′²). It is the length of curve above each unit of floor at this slope. Let the student swing this side upright and stand it on a graph below, on the same x-axis. It is a new height. A bar of width dx under it has an area equal to ds, a small piece of the curve.
- Use y = x²/2 from 0 to 2, with equal scales. The stretch is 1 at x = 0, 1.41 at x = 1 and 2.24 at x = 2. The part of each bar below height 1 is the floor itself, and the part above it is the extra length. Shade the two parts differently. The total is 2.96: 2 for the floor and 0.96 extra. Straighten the curve with the folding ruler of §5.4, and lay it over the floor so that the extra end hangs out.
- Prediction on the sine wave: where is the stretch largest? The usual answer is at the peaks, because they are high. It is 1 there, and it is largest where the wave crosses the axis. Lift the wave and nothing changes. Only the slope matters, as in §4.10.
- Offer the usual mistake dx + dy as a dashed staircase. Its length from 0 to 2 is 4, for every number of steps. It comes as close to the curve as we like, but its length does not. The chords start at 2.83, and two chords give 2.92. When n doubles, keep one old chord with its two new ones. A detour cannot be shorter, so the chords grow toward 2.96.
- Keep two special curves. For a quarter of the unit circle, the lower graph is the bar graph of §5.7, 1/√(1 − x²), so the bars there were lengths of rim all the time. For the chain y = cosh x, the stretch is cosh x again: the lower graph copies the chain, and the length from 0 to x equals the area under the chain. §6.9 uses this.

### §6.4 `surface-area-frustums`: a ball has the same amount of crust in every slice

Before: the bands and the flat rings are the right comparison, but the ball is drawn as an oval, the extra slant is only a number, and the most surprising result is given away in a text card.

- Unroll one band beside the solid, as in §6.3. It is 2πr long, and its width is the slanted ds of the last exhibit and not dx. Put the flat ring's strip on it, with the same length and the width dx. The uncovered part is the paint that the flat ring forgets. Under the solid, on the same x-axis, draw a bar whose height is 2πr·ds/dx.
- Open on the cone y = ¾x from 0 to 4, where the slant triangle is 3, 4, 5. Each band is 5/4 as wide as its ring. The paint is 15π and the rings give 12π. Prediction: will more slices repair this? The usual answer is yes. The rings give 80% for every n. Then compare the volume of the same slabs, with the radius taken at the middle of each: 2 slabs give 94% and 4 slabs give 98%. For a volume the missing wedge becomes small compared with the slab. For a surface the slant is not small compared with dx, so it cannot be ignored.
- Then a ball of radius 2 with true circles. Cut it like bread into four slices with thickness 1. Which slice has the most crust? The usual answer is a middle slice, because it is wider. Unroll all four. The bands near the ends are shorter, but they are steeper and therefore wider. All four have the same area, 4π. The lower graph is a level line, and the total is 4 times 4π = 16π, which is 4πr².
- Show the reason with the spoke triangle of §3.5. At height r the slant is ds/dx = 2/r, so 2πr·(2/r) = 4π at every x. The small radius is paid back exactly by the slant. The bread is not equal: the volumes of an end slice and a middle slice are 5π/3 and 11π/3. Put the volume bars of §6.2 beside the paint bars for this one contrast.
- Let the student move one slice of fixed thickness along the ball. Its paint does not change. Remove the third solid, the overlay switch and the red number boxes.

### §6.5 `physical-work-force`: cut so that nothing changes inside a slice

Before: both pictures move correctly, but the graphs do not share an axis with the spring or the tank, the pump graph is turned away from the tank, and the text promises a hanging chain that is not there.

- Work is force times distance only when both are constant. With the spring, the force changes during the trip, so cut the trip. With the pump, each part of the water has a different trip, so cut the water. Say this once and let the two pictures show it.
- Put the spring above its graph on the same x-axis, so that the block hangs directly over its point. Use k = 6. Prediction: the first 1.5 m costs 6.75 J. How much for the next 1.5 m? The usual answer is the same again. It is 20.25 J, three times as much. In steps of one meter the costs are 3, 9 and 15 J. A second mistake is final force times distance, 18 × 3 = 54 J. This is the full rectangle, and the work is the triangle, 27 J. Call the force "the pull", because the arrow points away from the wall and the spring pulls back.
- Turn the pump graph on its side, as in §5.7, so that a layer at height y continues to the right as a bar at the same height. In the cylinder a low layer has a long bar and the top layer has none. The total is 554 kJ, the weight of 277 kN times an average lift of 2 m.
- Prediction: replace the cylinder with a cone, point down. It holds one third of the water. Is the work one third? It is one sixth, 92.4 kJ, because most of the water is near the top and its average lift is only 1 m. Then turn the cone over. The water is the same and the average lift is 3 m, so the work is three times as much, 277 kJ. §6.6 will explain the average lift as a balance point.
- Third picture, in the same frame: a triangular gate that stands in the water with its top at the surface, 3 m wide and 4 m high. Pressure is equal along a level strip, so the strip must be level. The pressure 9.8·depth replaces the weight and the lift: the water above a strip is what presses on it. With the point down the force is 78.4 kN, and with the point up it is 156.8 kN. The usual mistake is the pressure at the bottom times the whole area, 235.2 kN.

### §6.6 `moments-center-of-mass`: the balance point does not divide the weight in half

Before: the tilting plate is an excellent start and should stay, but the slider shows the answer from the beginning, and one arrow at the center replaces all the strips that cause the tilt.

- Start from a seesaw. Each strip of the plate has a weight and an arm, its distance to the fulcrum. Under the beam, on the same x-axis, draw a bar for each strip with height arm times f(x) and width dx. Bars to the left are below the axis and hatched. Below it, walk the two totals as in §5.2. The plate is level when the walk returns to 0. Drag the fulcrum. All arms change and no weight changes.
- Use the triangle y = 2.4 − 0.6x on [0, 4], with equal scales. Prediction: set the fulcrum before the plate is released. The first usual choice is the middle, x = 2. Here the left total is −4.0 and the right total is +0.8, so the plate falls to the left. The second usual choice is the line that cuts the area in half, x ≈ 1.17. The plate now falls to the right.
- It balances at x = 4/3, where the left side has 5/9 of the weight. The right side is lighter but has longer arms. Show the two weights and the two moment totals at the two ends of the beam: the weights are different and the moments are equal. Hide x̄ until the student has found it.
- For ȳ, turn the plate a quarter turn and balance it again. In the first position each strip can be replaced by a dot in its middle, at height f(x)/2. This is the reason for the ½f² in the formula. For the triangle ȳ is 0.8. The two balance lines cross at one point. Hold the plate on this point alone and it stays level in every direction. The usual mistake is to use half of the greatest height, 1.2. Keep the half disk, where ȳ ≈ 0.85, and the skewed lobe as tests. Remove the parabolic arch.
- Last, turn the triangle about the y-axis. The strips have arms x and trips 2πx, so the shells of §6.3 are the moments of this section times 2π. The whole region travels as one point: 2π·(4/3)·4.8 = 12.8π, which is the volume of the cone. In §6.3 the balance point of 4 − x² is at ¾, and 2π·¾·(16/3) = 8π.

### §6.7 `log-integral-definition`: pour area at a steady rate, and the wall runs away

Before: the stretch and the two equal regions are correct, but §5.6 now teaches exactly this with a better picture, and the new part of this section, the exponential as the inverse of an area, is missing.

- Keep the layout of §5.6: 1/t above, and the area from 1 to x as a height below, on the same x-axis. This exhibit asks the opposite question. Give the area, and find the wall. The student pours area under 1/t, starting at 1, and the right wall moves out to make room. A level beam goes from the chosen area on the vertical axis to the lower curve, and a plumb line goes up from there to the wall. Drag the area or the wall. The wall's place for area A is named eᴬ. No power has been used to define it.
- Prediction: with area 1 the wall is at e ≈ 2.72. Where is it with area 2? The usual answer is one more equal step, 4.44. It is at 7.39, which is e times as far. The first region, stretched e times wider and e times lower, fits exactly on the second one. Show the stretch on one strip. So adding areas multiplies walls. Going left from 1, the walls are at 0.37 and 0.14, and the wall never reaches 0.
- Now add a little more area. At the wall the curve has height 1/x, so a new strip with area dA must be x·dA wide. At x = 2, an extra 0.1 of area moves the wall about 0.2. At x = 4 it moves the wall about 0.4. The wall's speed equals its position. This is the reason that eᴬ is its own derivative, which §3.9 showed with the footprint, and §6.8 begins here.
- Pour in tiles of size ln 2, one tile for [1, 2]. After x tiles the wall is at 2ˣ. Prediction: where is the wall after half a tile? The usual answer is 1.5. It is at 1.414. So 2ˣ has a meaning for every x, and not only for whole steps, and aˣ = e^(x ln a).
- Keep ln(ab) = ln a + ln b as one sentence here, because the student has built it in §5.6. Remove the two strip switches and the four rows of numbers.

### §6.8 `exponential-growth-decay`: the gap above the floor halves, not the temperature

Before: the half-life staircase is good and should stay, but it begins only at t = 0, it is missing from the cooling view where students make the mistake, and growth leaves the frame after one step.

- Draw one picture for both views: a curve above a floor. The gap between them loses the same fraction in equal times. For decay the floor is 0. Drag the floor up and the curve, the gaps and the staircase ride with it without a change. This is cooling. It is the floor of §6.1, and only the difference matters.
- Prediction: coffee at 92° is in a room at 22°, and the half-life of the gap is 10 minutes. What is the temperature after 10 minutes? The usual answer is 46°, half of the reading. The gap is 70°, so the coffee is at 57°. After 20 minutes it is at 39.5°, and not at 22°. Show the thermometer reading and the gap as two lengths on one vertical ruler: gap plus floor.
- Let the student start the staircase at any time. The first gap is different, but the step in time is the same. The curve has no memory of its beginning. This is the staircase of §1.5: equal steps in time, equal factors in height.
- Show why. In §6.7 the speed of the wall was equal to its position. Here the slope is k times the gap. The tangent meets the floor 1/|k| later from every point, as in §3.9. The half-life is 0.693 of this footprint, because the curve bends away before the tangent lands. For growth, the footprint is behind the point. Let the window follow the point so that several doublings are visible.
- Prediction: after two doublings the amount is 4 times as large. Make k twice as large. How large is it at the same time? The usual answer is 8 times. It is 16 times, because the same clock now has room for four doublings. The rate k only squeezes the time axis, so the student can also drag the half-life itself. Remove the rows that repeat the formula.

### §6.9 `hyperbolic-functions`: the middle of eᵗ and e⁻ᵗ, and half of the gap between them

Before: the hyperbola, the sector and the graphs are correct, but the two pictures have different scales, cosh t is a width on one side and a height on the other, and "area = t/2" is announced without a reason.

- Draw eᵗ and e⁻ᵗ, and join them at the current t with an upright rod. The middle of the rod is at height cosh t, and half of its length is sinh t. At t = 1.2 the ends are 3.32 and 0.30, so the middle is 1.81 and the half is 1.51. Drag t, and the middle draws cosh and the half-length, moved down to the axis, draws sinh. For t < 0 the ends change places and sinh is hatched.
- Prediction: what is the slope of cosh? The usual answer copies cosine: −sinh. Move t a little. The upper end rises at the speed eᵗ and the lower end falls at the speed e⁻ᵗ. The middle moves at half of the difference, which is sinh, and the half-length grows at half of the sum, which is cosh. There is no minus sign. Show the slope as a bar next to the rod's half-length, as in §3.9.
- Now show where the hyperbola comes from. The curve uv = 1 is the curve 1/t of §6.7, and the wall at u = eᵗ gives the point (eᵗ, e⁻ᵗ). Turn the sheet over about the line at 22.5° and shrink it by √2, with one control. The old axes become the two asymptotes and keep their rulers, so the point still reads eᵗ and e⁻ᵗ on them. On the new axes it reads cosh t across and sinh t up. The curve is now x² − y² = 1.
- The same control explains the area. On the first sheet, the region under 1/u from 1 to eᵗ has area t. The sector from the origin has the same area, because the two corner triangles both have area ½ and can be exchanged. The shrink by √2 divides every area by 2, so the sector has area t/2. This is also the area of a circular sector with angle t. Let one control sweep both sectors in the same shade. The circle closes after 2π, and the hyperbola never does.
- Put the hyperbola beside the graph of sinh with the same vertical axis and the same scale, and join them with a level beam, as in §1.3. Keep tanh as an option: it is the height where the line from the origin to P meets the wall x = 1, so it stays between −1 and 1. Keep the chain as the last view. At t its slope is sinh t, and by §6.4 its length from the lowest point is also sinh t. The usual mistake is that a chain is a parabola. With 1 + t²/2 drawn beside it, they agree near the bottom, and at t = 1.8 the heights are 3.11 and 2.62.
