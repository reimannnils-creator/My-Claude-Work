/* =====================================================================
   Template-Datei: echtes 3D-Modell mit Three.js  (Template „3D object“)
   ---------------------------------------------------------------------
   Registrierung:  (window.JellyTemplates = window.JellyTemplates || {}).threeDStage = { page(shell, esc, title) }
   Die Vorschau läuft in einer Sandbox (srcdoc). Three.js und die Exporter kommen deshalb per
   <script src> von jsDelivr (fest auf Version 0.128.0). Das Modell wird aus dem Prompt abgeleitet
   (Kugel, Ring, Pyramide, Vase, Kristall … oder das Jelly-Maskottchen als Voxel-Modell) und lässt sich
   unten als GLB oder STL herunterladen.
   ===================================================================== */
(function (g) {
  'use strict';
  var T = (g.JellyTemplates = g.JellyTemplates || {});
  var V = 'https://cdn.jsdelivr.net/npm/three@0.128.0/';
  var LIBS = ['build/three.min.js', 'examples/js/controls/OrbitControls.js', 'examples/js/exporters/GLTFExporter.js', 'examples/js/exporters/STLExporter.js'];
  var JELLY = ['...LGGGGG...', '..GKGGGGKG..', 'GGGGGGGGGGGG', 'DDGDGDDGDGDD', '..G.G..G.G..', '..G.G..G.G..', '..G.G..G.G..', '..G.G..G.G..'];

  var css =
    'html,body{height:100%}body{display:grid;grid-template-rows:auto 1fr auto;overflow:hidden;background:radial-gradient(circle at 50% 40%,color-mix(in srgb,var(--accent) 10%,var(--paper)),var(--paper) 72%)}' +
    '.top{display:flex;justify-content:space-between;align-items:baseline;padding:18px 26px 0;gap:16px}' +
    'h1{font-weight:400;font-size:clamp(20px,3.2vw,32px);letter-spacing:-.02em}.meta{font:12.5px system-ui,sans-serif;color:var(--muted);text-align:right}' +
    '#view{position:relative;min-height:0}#view canvas{display:block;width:100%;height:100%;cursor:grab;touch-action:none}#view canvas:active{cursor:grabbing}' +
    '#msg{position:absolute;inset:0;display:grid;place-items:center;font:15px system-ui,sans-serif;color:var(--muted);text-align:center;padding:24px}' +
    '.bar{display:flex;gap:8px;flex-wrap:wrap;justify-content:center;align-items:center;padding:14px 16px 20px}' +
    '.bar button,.bar label{font:500 13.5px system-ui,sans-serif;color:var(--ink);background:var(--card);border:1px solid var(--line);border-radius:99px;padding:8px 16px;cursor:pointer;display:inline-flex;gap:8px;align-items:center;transition:border-color .15s,background .15s}' +
    '.bar button:hover,.bar label:hover{border-color:var(--accent)}.bar .dl{background:var(--accent);border-color:var(--accent);color:#10190a}.bar .dl:hover{filter:brightness(1.06)}' +
    '.bar button.on{border-color:var(--accent);box-shadow:0 0 0 2px color-mix(in srgb,var(--accent) 35%,transparent)}' +
    '.bar input[type=color]{width:20px;height:20px;border:0;padding:0;background:none;cursor:pointer}';

  /* Läuft IM Vorschau-Frame (per toString() eingebettet – keine äußeren Variablen nutzen) */
  function main(title, grid) {
    var msg = document.getElementById('msg'), el = document.getElementById('view'), THREE = window.THREE;
    if (!THREE || !THREE.OrbitControls || !THREE.GLTFExporter || !THREE.STLExporter) { msg.textContent = 'Three.js could not be loaded (offline, or the CDN is blocked).'; return; }
    msg.style.display = 'none';
    var accent = (getComputedStyle(document.documentElement).getPropertyValue('--accent') || '#5C9422').trim();
    var renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); el.appendChild(renderer.domElement);
    var scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(38, 1, 0.1, 200); camera.position.set(4.6, 3.2, 6);
    var controls = new THREE.OrbitControls(camera, renderer.domElement); controls.enableDamping = true; controls.autoRotate = true; controls.autoRotateSpeed = 1.4; controls.target.set(0, 1.1, 0);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x888877, 0.95)); var dl = new THREE.DirectionalLight(0xffffff, 1.15); dl.position.set(4, 8, 5); scene.add(dl);
    var floor = new THREE.GridHelper(14, 28, 0x9a9a9a, 0xcfcfcf); scene.add(floor);

    var k = String(title).toLowerCase(), model = new THREE.Group(), flat = false, geo = null;
    function has(re) { return re.test(k); }
    function std(c) { return new THREE.MeshStandardMaterial({ color: c, roughness: 0.45, metalness: 0.1, flatShading: flat }); }
    if (has(/jelly|qualle|mascot|maskottchen|pixel|voxel/)) {
      var pal = { G: '#96CE40', D: '#5C9422', K: '#111111', L: '#E8F8B0' }, bx = new THREE.BoxGeometry(0.97, 0.97, 0.97), mats = {};
      grid.forEach(function (row, y) { for (var x = 0; x < row.length; x++) { var c = row[x]; if (c === '.') continue; mats[c] = mats[c] || std(pal[c]); var m = new THREE.Mesh(bx, mats[c]); m.position.set(x - 5.5, grid.length - 1 - y, 0); model.add(m); } });
      window.__voxel = true;
    } else {
      if (has(/sphere|ball|kugel|planet|globe/)) geo = new THREE.SphereGeometry(1.1, 56, 36);
      else if (has(/torus|donut|ring|reifen|bagel/)) geo = new THREE.TorusGeometry(1.1, 0.4, 30, 80);
      else if (has(/knot|knoten/)) geo = new THREE.TorusKnotGeometry(0.95, 0.32, 180, 26);
      else if (has(/pyramid|pyramide/)) { geo = new THREE.ConeGeometry(1.4, 2, 4); flat = true; }
      else if (has(/cone|kegel/)) geo = new THREE.ConeGeometry(1.1, 2.2, 48);
      else if (has(/cylinder|zylinder|tower|turm|column|säule|saeule/)) geo = new THREE.CylinderGeometry(0.85, 0.85, 2.4, 56);
      else if (has(/cube|würfel|wuerfel|box|crate|kiste/)) geo = new THREE.BoxGeometry(1.8, 1.8, 1.8);
      else if (has(/vase|vessel|bottle|flasche|cup|tasse|pot|topf/)) {
        var pts = [[0.001, 0], [0.9, 0.05], [1.05, 0.5], [0.85, 1.1], [0.45, 1.5], [0.42, 1.95], [0.6, 2.15], [0.001, 2.15]].map(function (p) { return new THREE.Vector2(p[0], p[1]); });
        geo = new THREE.LatheGeometry(pts, 64);
      } else { geo = new THREE.IcosahedronGeometry(1.25, 1); flat = true; }
      model.add(new THREE.Mesh(geo, std(accent)));
    }
    /* Modell einpassen: auf Höhe ~2.4, mittig, Boden bei y = 0 */
    var box = new THREE.Box3().setFromObject(model), size = box.getSize(new THREE.Vector3()), s = 2.4 / Math.max(size.x, size.y, size.z);
    model.scale.setScalar(s); box.setFromObject(model); var ctr = box.getCenter(new THREE.Vector3()); model.position.set(-ctr.x, -box.min.y, -ctr.z);
    scene.add(model);
    var tris = 0; model.traverse(function (o) { if (o.isMesh) tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; });
    document.getElementById('meta').textContent = Math.round(tris).toLocaleString('en-US') + ' triangles · drag to orbit · scroll to zoom';

    function size2() { var w = el.clientWidth, h = el.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
    window.addEventListener('resize', size2); size2();
    (function loop() { controls.update(); renderer.render(scene, camera); requestAnimationFrame(loop); })();

    var slug = String(title).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'model';
    function save(blob, name) { var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 3000); }
    document.getElementById('glb').onclick = function () {
      model.updateMatrixWorld(true);
      new THREE.GLTFExporter().parse(model, function (res) { save(new Blob([res], { type: 'model/gltf-binary' }), slug + '.glb'); }, { binary: true });
    };
    document.getElementById('stl').onclick = function () {
      model.updateMatrixWorld(true);
      save(new Blob([new THREE.STLExporter().parse(model, { binary: true })], { type: 'model/stl' }), slug + '.stl');
    };
    var wf = document.getElementById('wire'); wf.onclick = function () { var on = wf.classList.toggle('on'); model.traverse(function (o) { if (o.isMesh) o.material.wireframe = on; }); };
    var au = document.getElementById('auto'); au.classList.add('on'); au.onclick = function () { controls.autoRotate = au.classList.toggle('on'); };
    document.getElementById('col').oninput = function (e) { model.traverse(function (o) { if (o.isMesh && !window.__voxel) o.material.color.set(e.target.value); }); };
    document.getElementById('col').value = /^#[0-9a-f]{6}$/i.test(accent) ? accent : '#5C9422';
  }

  T.threeDStage = {
    page: function (shell, esc, title) {
      var libs = LIBS.map(function (p) { return '<script src="' + V + p + '"><\/script>'; }).join('');
      var args = JSON.stringify(String(title)).replace(/</g, '\\u003c') + ',' + JSON.stringify(JELLY);
      var body =
        '<div class="top"><h1>' + esc(title) + '</h1><div class="meta" id="meta">Loading 3D engine…</div></div>' +
        '<div id="view"><div id="msg">Loading Three.js…</div></div>' +
        '<div class="bar"><button class="dl" id="glb">Download GLB</button><button class="dl" id="stl">Download STL</button>' +
        '<button id="wire">Wireframe</button><button id="auto">Auto-rotate</button><label>Color <input type="color" id="col" value="#5C9422"></label></div>' +
        libs + '<script>(' + main.toString() + ')(' + args + ')<\/script>';
      return shell(title, css, body);
    }
  };
})(window);
