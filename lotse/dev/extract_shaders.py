import re, sys
src = open('/home/claude/lotse/Lotse.swiftpm/Engine/MetalShaders.swift').read()
blocks = dict(re.findall(r'static let (\w+): String = #"""\n?(.*?)\n?"""#', src, re.S))
body = blocks['common'] + "\n" + blocks['kernels'] + "\n" + blocks['matrix']
body = body.replace('#include <metal_stdlib>', '').replace('using namespace metal;', '')
open(sys.argv[1], 'w').write(body)
print('extracted', len(body), 'chars', list(blocks))
