#!/usr/bin/env python3
"""Schreibt BetterVok/Sources/Art/MascotRig.swift aus tools/art/rig_v4.json (Drehpunkte je Figur und Teil).
Aufruf: python3 -I tools/art/make_rig_swift.py BetterVok/Sources/Art/MascotRig.swift"""
import json, os, sys
here = os.path.dirname(os.path.abspath(__file__))
rig = json.load(open(os.path.join(here, 'rig_v4.json')))
order = ['flitz', 'baer', 'fuchs', 'nuss', 'bruno', 'otti', 'rocco', 'tilda', 'hoppel']
out = ['import CoreGraphics', '', '// ============================================================================',
       '// Drehpunkte der Figuren-Teile (viewBox 240×240). ERZEUGT von tools/art/characters_v4.py + make_rig_swift.py, nicht von Hand ändern.',
       '// Piks ist die Original-Zeichnung (522×344) und nutzt Kasten-Drehpunkte in MascotView.',
       '// ============================================================================', '', 'enum MascotRig {',
       '    static func pivot(_ kind: CharacterKind, _ part: String) -> CGPoint {', '        switch kind {', '        case .piks:', '            return CGPoint(x: 120, y: 120)']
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
