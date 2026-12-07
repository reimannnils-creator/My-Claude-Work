#!/usr/bin/env python3
"""Schreibt BetterVok/Sources/Art/MascotRig.swift aus tools/art/rig_v9.json (Drehpunkte je Figur und Teil).
Aufruf: python3 -I tools/art/make_rig_swift.py BetterVok/Sources/Art/MascotRig.swift [rig.json]"""
import json, os, sys
here = os.path.dirname(os.path.abspath(__file__))
rig = json.load(open(sys.argv[2] if len(sys.argv) > 2 else os.path.join(here, 'rig_v9.json')))
order = ['piks', 'flitz', 'baer', 'fuchs', 'nuss', 'bruno', 'otti', 'rocco', 'tilda', 'hoppel']
out = ['import CoreGraphics', '', '// ============================================================================',
       '// Drehpunkte der Figuren-Teile (viewBox 240×240). ERZEUGT von tools/art/chars_v9.py (3D-Modelle, puppet3d.py) + integrate_chars_v9.py + make_rig_swift.py, nicht von Hand ändern.',
       '// ============================================================================', '', 'enum MascotRig {',
       '    static func pivot(_ kind: CharacterKind, _ part: String) -> CGPoint {', '        switch kind {']
for k in order:
    out.append(f'        case .{k}:')
    out.append('            switch part {')
    for part, (x, y) in sorted(rig.get(k, {}).items()):
        out.append(f'            case "{part}": return CGPoint(x: {x}, y: {y})')
    out.append('            default: return CGPoint(x: 120, y: 120)')
    out.append('            }')
out += ['        }', '    }', '}', '']
open(sys.argv[1], 'w').write('\n'.join(out))
print('ok', sys.argv[1])
