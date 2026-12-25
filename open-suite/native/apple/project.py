#!/usr/bin/env python3
"""Erzeugt native/apple/build/project.yml (XcodeGen) mit einem iOS-Ziel je App aus tools/apps.json."""
import json, os, shutil
S = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')); B = os.path.join(S, 'native/apple/build'); V = open(os.path.join(S, 'VERSION')).read().strip()
apps = [dict(id=a['id'], name=a['name']) for a in json.load(open(os.path.join(S, 'tools/apps.json')))]
if os.path.exists(os.path.join(S, 'release/html/OpenHarness/index.html')): apps.append(dict(id='openharness', name='OpenHarness', net=True))
q = lambda s: json.dumps(s, ensure_ascii=False)
out = ['name: OpenSuite', 'options: {bundleIdPrefix: com.nilsreimann, createIntermediateGroups: true, deploymentTarget: {iOS: "17.5"}}', 'settings: {base: {SWIFT_VERSION: "5.0", MARKETING_VERSION: %s, CURRENT_PROJECT_VERSION: "1", TARGETED_DEVICE_FAMILY: "1,2", ENABLE_USER_SCRIPT_SANDBOXING: NO, CODE_SIGN_STYLE: Automatic, ASSETCATALOG_COMPILER_APPICON_NAME: AppIcon, DEVELOPMENT_LANGUAGE: de}}' % q(V), 'targets:']
for a in apps:
    d = os.path.join(B, a['name']); r = os.path.join(d, 'Web'); ic = os.path.join(d, 'Assets.xcassets/AppIcon.appiconset'); os.makedirs(r, exist_ok=True); os.makedirs(ic, exist_ok=True)
    shutil.copy(os.path.join(S, 'release/html', a['name'], 'index.html'), os.path.join(r, 'app.html')); shutil.copy(os.path.join(S, 'native/shared/selftest.js'), r)
    if a.get('net'): shutil.copy(os.path.join(S, 'harness/web/preview.html'), r)
    json.dump(a, open(os.path.join(r, 'app.json'), 'w')); json.dump({'info': {'author': 'xcode', 'version': 1}}, open(os.path.join(d, 'Assets.xcassets/Contents.json'), 'w'))
    shutil.copy(os.path.join(S, 'native/icons', a['id'], 'ios-1024.png'), os.path.join(ic, 'icon.png'))
    json.dump({'images': [{'filename': 'icon.png', 'idiom': 'universal', 'platform': 'ios', 'size': '1024x1024'}], 'info': {'author': 'xcode', 'version': 1}}, open(os.path.join(ic, 'Contents.json'), 'w'))
    n = a['name']
    out += [f'  {n}:', '    type: application', '    platform: iOS', '    sources:', '      - path: ../Shell.swift', f'      - path: {n}/Assets.xcassets', *[f'      - {{path: {n}/Web/{f}, buildPhase: resources}}' for f in sorted(os.listdir(r))],
            f'    settings: {{base: {{PRODUCT_BUNDLE_IDENTIFIER: com.nilsreimann.{a["id"]}, PRODUCT_NAME: {n}}}}}',
            '    info:', f'      path: {n}/Info.plist', '      properties:',
            f'        CFBundleDisplayName: {n}', '        CFBundleShortVersionString: $(MARKETING_VERSION)', '        CFBundleVersion: $(CURRENT_PROJECT_VERSION)', '        CFBundleDevelopmentRegion: de',
            '        UILaunchScreen: {}', '        ITSAppUsesNonExemptEncryption: false', '        UIStatusBarStyle: UIStatusBarStyleLightContent',
            '        UISupportedInterfaceOrientations: [UIInterfaceOrientationPortrait, UIInterfaceOrientationLandscapeLeft, UIInterfaceOrientationLandscapeRight]',
            '        "UISupportedInterfaceOrientations~ipad": [UIInterfaceOrientationPortrait, UIInterfaceOrientationPortraitUpsideDown, UIInterfaceOrientationLandscapeLeft, UIInterfaceOrientationLandscapeRight]',
            f'        NSMicrophoneUsageDescription: {q(n + " nimmt nur auf, wenn du die Aufnahme startest.")}', f'        NSCameraUsageDescription: {q(n + " nutzt die Kamera nur, wenn du ein Foto oder Video hinzufügst.")}', f'        NSPhotoLibraryAddUsageDescription: {q(n + " sichert exportierte Bilder in deinen Fotos, wenn du das wählst.")}',
            '        UIApplicationSceneManifest: {UIApplicationSupportsMultipleScenes: false}']
out += ['schemes:', '  Alle:', '    build:', '      targets:', *[f'        {a["name"]}: all' for a in apps]]
open(os.path.join(B, 'project.yml'), 'w').write('\n'.join(out) + '\n'); print(len(apps), 'iOS-Ziele')
