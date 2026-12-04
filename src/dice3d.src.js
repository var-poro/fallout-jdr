import {
  WebGLRenderer, Scene, PerspectiveCamera, AmbientLight, DirectionalLight, PointLight,
  BufferGeometry, BufferAttribute, Float32BufferAttribute, TetrahedronGeometry, BoxGeometry, OctahedronGeometry,
  DodecahedronGeometry, IcosahedronGeometry, MeshStandardMaterial, MeshBasicMaterial, Mesh, Group,
  EdgesGeometry, LineSegments, LineBasicMaterial, PlaneGeometry, CanvasTexture, Vector3, Matrix4, Quaternion, SRGBColorSpace
} from "three";

var W = 320, H = 220;
var renderer, scene, camera, raf = null, current = null;

function ensure(canvas) {
  if (renderer && renderer.domElement === canvas) return;
  renderer = new WebGLRenderer({ canvas: canvas, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(W, H, false);
  scene = new Scene();
  camera = new PerspectiveCamera(35, W / H, 0.1, 50);
  camera.position.set(0, 0, 5);
  scene.add(new AmbientLight(0xffffff, 0.9));
  var dl = new DirectionalLight(0xffffff, 2.2);
  dl.position.set(2, 3, 5);
  scene.add(dl);
  var pl = new PointLight(0x7dffa6, 30, 20);
  pl.position.set(-3, -2, 3);
  scene.add(pl);
}

/* d10 : trapézoèdre pentagonal */
function trapezohedron() {
  var z = 0.105, h = 1, R = 1, T = new Vector3(0, h, 0), B = new Vector3(0, -h, 0), U = [], L = [], k, a;
  for (k = 0; k < 5; k++) {
    a = (k * 72) * Math.PI / 180;
    U.push(new Vector3(R * Math.cos(a), z, R * Math.sin(a)));
    a = (k * 72 + 36) * Math.PI / 180;
    L.push(new Vector3(R * Math.cos(a), -z, R * Math.sin(a)));
  }
  var tris = [];
  for (k = 0; k < 5; k++) {
    var k1 = (k + 1) % 5;
    tris.push([T, U[k], L[k]], [T, L[k], U[k1]]);
    tris.push([B, L[k], U[k1]], [B, U[k1], L[k1]]);
  }
  var pos = [];
  tris.forEach(function (t) {
    var n = new Vector3().subVectors(t[1], t[0]).cross(new Vector3().subVectors(t[2], t[0]));
    var c = new Vector3().add(t[0]).add(t[1]).add(t[2]);
    if (n.dot(c) < 0) t = [t[0], t[2], t[1]];
    t.forEach(function (v) { pos.push(v.x, v.y, v.z); });
  });
  var g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  return g;
}

function makeGeo(sides) {
  var g;
  if (sides === 4) g = new TetrahedronGeometry(1);
  else if (sides === 6) g = new BoxGeometry(1.4, 1.4, 1.4);
  else if (sides === 8) g = new OctahedronGeometry(1);
  else if (sides === 12) g = new DodecahedronGeometry(1);
  else if (sides === 20) g = new IcosahedronGeometry(1);
  else g = trapezohedron();
  if (g.index) g = g.toNonIndexed();
  g.deleteAttribute("uv");
  g.computeVertexNormals();
  g.computeBoundingSphere();
  var s = 1.15 / g.boundingSphere.radius;
  g.scale(s, s, s);
  return g;
}

function clusterFaces(g) {
  var p = g.attributes.position, map = {}, i, a = new Vector3(), b = new Vector3(), c = new Vector3();
  for (i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
    var n = new Vector3().subVectors(b, a).cross(new Vector3().subVectors(c, a)).normalize();
    var key = [Math.round(n.x * 40), Math.round(n.y * 40), Math.round(n.z * 40)].join(",");
    var f = map[key] || (map[key] = { n: n, pts: {} });
    [a, b, c].forEach(function (v) {
      f.pts[[Math.round(v.x * 500), Math.round(v.y * 500), Math.round(v.z * 500)].join(",")] = v.clone();
    });
  }
  var faces = Object.keys(map).map(function (k) {
    var f = map[k], vs = Object.keys(f.pts).map(function (q) { return f.pts[q]; }), ce = new Vector3();
    vs.forEach(function (v) { ce.add(v); });
    ce.multiplyScalar(1 / vs.length);
    if (f.n.dot(ce) < 0) f.n.negate();
    var r = 0;
    vs.forEach(function (v) { r += v.distanceTo(ce); });
    r /= vs.length;
    var u = new Vector3(0, 1, 0).sub(f.n.clone().multiplyScalar(f.n.y));
    if (u.length() < 0.1) u = new Vector3(0, 0, -1).sub(f.n.clone().multiplyScalar(-f.n.z));
    u.normalize();
    return { n: f.n, c: ce, r: r, u: u };
  });
  return faces;
}

function numberFaces(faces, sides) {
  if (sides === 6) {
    faces.forEach(function (f) {
      var n = f.n;
      f.num = n.y > 0.9 ? 1 : n.y < -0.9 ? 6 : n.x > 0.9 ? 2 : n.x < -0.9 ? 5 : n.z > 0.9 ? 3 : 4;
    });
    return;
  }
  faces.sort(function (a, b) {
    if (Math.abs(a.c.y - b.c.y) > 0.05) return b.c.y - a.c.y;
    return Math.atan2(a.c.z, a.c.x) - Math.atan2(b.c.z, b.c.x);
  });
  faces.forEach(function (f, i) { f.num = i + 1; });
}

function labelTex(txt) {
  var cv = document.createElement("canvas");
  cv.width = cv.height = 128;
  var x = cv.getContext("2d");
  x.textAlign = "center"; x.textBaseline = "middle";
  var fs = txt.length > 1 ? 64 : 84;
  x.font = "700 " + fs + "px -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif";
  x.lineWidth = 8; x.strokeStyle = "rgba(0,0,0,.65)";
  x.strokeText(txt, 64, 62);
  x.fillStyle = "#ffd98a";
  x.fillText(txt, 64, 62);
  if (txt === "6" || txt === "9" || txt === "60" || txt === "90") {
    var w = x.measureText(txt).width;
    x.fillRect(64 - w / 2, 62 + fs * 0.46, w, 6);
  }
  var t = new CanvasTexture(cv);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/* kind : "n" (1..N), "t" dizaines 00..90, "u" unités 0..9 */
function buildDie(sides, kind, targetLabel) {
  var g = makeGeo(sides), faces = clusterFaces(g), grp = new Group();
  numberFaces(faces, sides);
  faces.forEach(function (f) {
    var lab = kind === "t" ? (f.num === 10 ? 0 : f.num) * 10 : kind === "u" ? (f.num === 10 ? 0 : f.num) : f.num;
    f.label = kind === "t" ? String(lab).padStart(2, "0") : String(lab);
  });
  var mat = new MeshStandardMaterial({ color: 0x15331f, roughness: 0.32, metalness: 0.45, flatShading: true });
  grp.add(new Mesh(g, mat));
  var eg = new EdgesGeometry(g, 12);
  grp.add(new LineSegments(eg, new LineBasicMaterial({ color: 0x7dffa6 })));
  var target = null;
  faces.forEach(function (f) {
    var size = f.r * (sides === 6 ? 1.25 : sides === 4 ? 1.3 : sides === 12 ? 1.15 : sides === 10 ? 1.2 : 1.35);
    var m = new Mesh(new PlaneGeometry(size, size), new MeshBasicMaterial({ map: labelTex(f.label), transparent: true, depthWrite: false }));
    var r = new Vector3().crossVectors(f.u, f.n).normalize();
    m.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(r, f.u, f.n));
    m.position.copy(f.c).addScaledVector(f.n, 0.012);
    grp.add(m);
    if (f.label === targetLabel && !target) target = f;
  });
  if (!target) target = faces[0];
  var q1 = new Quaternion().setFromUnitVectors(target.n, new Vector3(0, 0, 1));
  var up = target.u.clone().applyQuaternion(q1);
  var th = Math.PI / 2 - Math.atan2(up.y, up.x);
  var q2 = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), th);
  var qF = q2.multiply(q1);
  return { grp: grp, qF: qF };
}

function disposeAll(root) {
  root.traverse(function (o) {
    if (o.geometry) o.geometry.dispose();
    if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); }
  });
}

export function play(canvas, sides, val, onDone) {
  ensure(canvas);
  if (raf) cancelAnimationFrame(raf);
  if (current) { scene.remove(current.root); disposeAll(current.root); current = null; }
  var root = new Group(), dice = [];
  if (sides === 100) {
    var tens = val === 100 ? "00" : String(Math.floor(val / 10) * 10).padStart(2, "0");
    var uni = String(val % 10);
    var d1 = buildDie(10, "t", tens), d2 = buildDie(10, "u", uni);
    d1.base = new Vector3(-1.05, 0, 0); d2.base = new Vector3(1.05, 0, 0);
    d1.grp.scale.setScalar(0.82); d2.grp.scale.setScalar(0.82);
    dice.push(d1, d2);
  } else {
    var d = buildDie(sides, "n", String(val));
    d.base = new Vector3(0, 0, 0);
    dice.push(d);
  }
  dice.forEach(function (dd) {
    dd.axis = new Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
    dd.A = (5 + Math.random() * 3) * Math.PI;
    dd.ph = Math.random() * 2;
    root.add(dd.grp);
  });
  scene.add(root);
  current = { root: root };
  var t0 = performance.now(), D = 1500, qs = new Quaternion();
  function frame(now) {
    var t = Math.min(1, (now - t0) / D), e = 1 - Math.pow(1 - t, 3);
    dice.forEach(function (dd) {
      qs.setFromAxisAngle(dd.axis, dd.A * (1 - e));
      dd.grp.quaternion.copy(qs).multiply(dd.qF);
      dd.grp.position.copy(dd.base);
      dd.grp.position.y += Math.abs(Math.sin((t + dd.ph * 0.05) * Math.PI * 3)) * 0.5 * Math.pow(1 - t, 1.5);
    });
    renderer.render(scene, camera);
    if (t < 1) { raf = requestAnimationFrame(frame); }
    else { raf = null; if (onDone) onDone(); }
  }
  raf = requestAnimationFrame(frame);
}

export function stop() {
  if (raf) cancelAnimationFrame(raf);
  raf = null;
  if (current) { scene.remove(current.root); disposeAll(current.root); current = null; if (renderer) renderer.clear(); }
}
