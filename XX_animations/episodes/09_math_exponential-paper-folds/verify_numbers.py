"""Verify every number shown in episode 09 (exponential growth, paper folds): thickness(n) = 0.1 mm * 2**n.

Run:  python3 verify_numbers.py | tee work/logs/verify_numbers.log      (exit code 1 if a claim is false)
"""
import math
import sys

T0 = 1e-4                                   # sheet thickness in metres
thick = lambda n: T0 * 2 ** n               # metres after n folds
BURJ, SPACE, MOON = 828.0, 100e3, 384_400e3  # Burj Khalifa, Karman line (edge of space), mean Moon distance (m)
ok = True


def check(name, cond, detail=""):
    global ok
    ok &= bool(cond)
    print(f"[{'OK ' if cond else 'FAIL'}] {name} {detail}")


def fmt(m):                                 # same auto units as scene.js
    mm = m * 1000
    if mm < 1000:
        return f"{mm:.1f} mm"
    if m < 1000:
        return f"{m:.1f} m"
    km = m / 1000
    return f"{km:.1f} km" if km < 1000 else f"{round(km):,} km"


print("thickness after n folds")
for n in (0, 1, 2, 3, 7, 10, 23, 29, 30, 40, 41, 42):
    print(f"  n={n:2d}  {thick(n)*1000:>22,.1f} mm   shown as: {fmt(thick(n))}")
print()
check("p1 doubling 0.1 -> 0.2 -> 0.4 -> 0.8 mm", [fmt(thick(i)) for i in range(4)] == ["0.1 mm", "0.2 mm", "0.4 mm", "0.8 mm"], [fmt(thick(i)) for i in range(4)])
check("n=7 notebook 12.8 mm", abs(thick(7) * 1000 - 12.8) < 1e-9)
check("n=10 hand 102.4 mm", abs(thick(10) * 1000 - 102.4) < 1e-9)
check("n=23 taller than the Burj Khalifa (838.9 m > 828 m), n=22 is not", thick(23) > BURJ > thick(22), f"{thick(23):.1f} m vs {thick(22):.1f} m")
check("n=30 above the edge of space (107.4 km > 100 km), n=29 is not", thick(30) > SPACE > thick(29), f"{thick(30)/1e3:.1f} km vs {thick(29)/1e3:.1f} km")
check("n=41 still below the Moon (219,902 km < 384,400 km)", thick(41) < MOON, f"{thick(41)/1e3:,.0f} km")
check("n=42 past the Moon (439,805 km > 384,400 km)", thick(42) > MOON, f"{thick(42)/1e3:,.0f} km, +{(thick(42)-MOON)/1e3:,.0f} km, x{thick(42)/MOON:.3f}")
check("42 is the FIRST n beyond the Moon", next(n for n in range(100) if thick(n) > MOON) == 42)
check("first n above Burj / edge of space = 23 / 30", (next(n for n in range(100) if thick(n) > BURJ), next(n for n in range(100) if thick(n) > SPACE)) == (23, 30))
print()
print("log-axis crossing points (fractional fold counts):", f"Burj {math.log2(BURJ/T0):.2f}, space {math.log2(SPACE/T0):.2f}, Moon {math.log2(MOON/T0):.2f}")
print()
print("each fold adds as much as the whole stack before it (p3 panel)")
added30, before30 = thick(30) - thick(29), thick(29)
check("fold 30 adds 53.7 km = the stack after 29 folds", abs(added30 - before30) < 1e-6 and fmt(added30) == "53.7 km", f"{fmt(added30)} vs {fmt(before30)}")
check("... and the stack after 29 folds = original sheet + every earlier fold", abs(before30 - (T0 + sum(thick(k - 1) for k in range(1, 30)))) < 1e-6)
print()
print("linear bar chart folds 1..30 (520 px for fold 30): bars under one pixel")
h = lambda n: 520 * 2 ** (n - 30)
flat = max(n for n in range(1, 31) if h(n) < 1)
print(f"  last fold with a bar under 1 px: {flat}  (h={h(flat):.2f} px; fold {flat+1}: {h(flat+1):.2f} px)")
check("folds 1..20 under 1 px", flat == 20)
print()
print("p5 card")
p42 = 2 ** 42
check("2^42 = 4,398,046,511,104", p42 == 4_398_046_511_104, f"{p42:,}")
check("2^42 is about 4.4 trillion", abs(p42 / 1e12 - 4.4) < 0.05, f"{p42/1e12:.3f} trillion")
check("0.1 mm x 2^42 = 439,805 km", round(T0 * p42 / 1e3) == 439_805, f"{T0*p42/1e3:,.2f} km")
check("linear intuition 42 x 0.1 mm = 4.2 mm", abs(42 * 0.1 - 4.2) < 1e-9)
print(f"  reality / intuition = {T0*p42/(42*T0):,.0f}  (about {T0*p42/(42*T0):.2e})")
sys.exit(0 if ok else 1)
