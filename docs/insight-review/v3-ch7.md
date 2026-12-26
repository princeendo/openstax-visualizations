# Calculus Volume 3, Chapter 7 — Second-Order Differential Equations

## Color grammar

The solution uses `--math-curve` and a moving probe uses `--math-parameter`. In §7.1 the dashed critical comparison uses `--math-secant`. In §7.2 the undamped envelope uses `--math-tangent` and damped peaks use `--math-area`. In §7.3 follow velocity in `--math-secant` and the phase path in `--math-area`.

## §7.1 — Can a critically damped solution cross zero?

Start at displacement 2 with unit stiffness. Compare the critical and overdamped returns from rest. Now drag the initial slope to −2 and then to −2.5. The critical solution changes from 2e⁻ᵗ to (2 − 0.5t)e⁻ᵗ. The second curve crosses zero at t = 4. A single crossing can occur without repeated oscillations.

## §7.2 — How long can weak damping look like resonance without damping?

Tune the drive to 2.5 rad/s. Predict how the peaks will change with one step of damping. Compare the first 28 seconds with seconds 200–228 on the same scale. Without damping the envelope grows by 0.24 units per second. At ζ = 0.01 the peaks approach 9.60. Move the drive slightly off resonance and watch for beats.

## §7.3 — Where does the spring’s energy go?

Pull the mass down and release it. Pause at a turning point and follow the displacement guide across the mass, time trace and phase portrait. Velocity is zero there. Repeat from the same height with damping and track how much energy has dissipated by the next turning point. Can you find a setting where the mass never turns back after release?

## §7.4 — Does one more power always help?

Increase the degree one step at a time for the Airy equation. Its recurrence advances by three powers, so a zero coefficient can leave the polynomial unchanged. Probe both sides of zero. The highlighted interval checks absolute error at most 0.05 on a grid spaced by 0.05. It gives no guarantee between samples. When the error graph reaches its display limit of 0.10, read the full gap at the probe.
