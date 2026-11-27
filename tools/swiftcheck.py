#!/usr/bin/env python3
"""Syntax-Prüfung aller Swift-Dateien per tree-sitter (kein Typcheck, aber fängt Klammer-/Grammatikfehler).
Aufruf: python3 -I tools/swiftcheck.py [Ordner]   (Standard: BetterVok/Sources)"""
import glob, sys
from tree_sitter import Language, Parser
import tree_sitter_swift as ts
p = Parser(Language(ts.language())); root = sys.argv[1] if len(sys.argv) > 1 else 'BetterVok/Sources'
bad = 0
for f in sorted(glob.glob(root + '/**/*.swift', recursive=True)):
    t = p.parse(open(f, 'rb').read()); errs = []
    def walk(n):
        if n.type == 'ERROR' or n.is_missing: errs.append(n.start_point[0] + 1)
        for c in n.children: walk(c)
    walk(t.root_node)
    if errs: bad += 1; print(f, 'Zeilen', errs[:6])
print('Dateien mit Syntaxfehlern:', bad)
sys.exit(1 if bad else 0)
