"""Verify every number shown in episode 09: thickness(n) = 0.1 mm * 2**n and the reference heights."""
T0_MM = 0.1
def thick_m(n): return T0_MM * 2**n / 1000.0          # metres
refs = {"notebook": (7, "12.8 mm"), "hand": (10, "102.4 mm"), "Burj Khalifa": (23, "838.9 m"),
        "Karman line": (30, "107.4 km"), "Moon": (42, "439,805 km"), "record": (12, "409.6 mm")}
for n in (1, 2, 3, 7, 10, 12, 23, 30, 42):
    m = thick_m(n)
    print(f"n={n:2d}  thickness = {m*1000:>20,.1f} mm = {m:>16,.3f} m = {m/1000:>14,.3f} km")
print()
BURJ_M, KARMAN_KM, MOON_KM = 828, 100, 384_400
print("n=23:", f"{thick_m(23):.1f} m vs Burj Khalifa {BURJ_M} m ->", "taller" if thick_m(23) > BURJ_M else "NOT taller")
print("n=30:", f"{thick_m(30)/1000:.1f} km vs Karman line {KARMAN_KM} km ->", "above" if thick_m(30)/1000 > KARMAN_KM else "NOT above")
print("n=42:", f"{thick_m(42)/1000:,.0f} km vs Moon {MOON_KM:,} km ->", "farther" if thick_m(42)/1000 > MOON_KM else "NOT farther",
      f"(+{thick_m(42)/1000-MOON_KM:,.0f} km, x{thick_m(42)/1000/MOON_KM:.3f})")
print("first n beyond the Moon:", next(n for n in range(100) if thick_m(n)/1000 > MOON_KM), " (n=41 gives", f"{thick_m(41)/1000:,.0f} km)")
print("first n above the Burj Khalifa:", next(n for n in range(100) if thick_m(n) > BURJ_M), " first n above the Karman line:", next(n for n in range(100) if thick_m(n)/1000 > KARMAN_KM))
print("record n=12:", f"{thick_m(12)*100:.2f} cm")
