import {
  WebGLRenderer, Scene, PerspectiveCamera, AmbientLight, DirectionalLight, PointLight,
  BufferGeometry, BufferAttribute, Float32BufferAttribute, TetrahedronGeometry, BoxGeometry, OctahedronGeometry,
  DodecahedronGeometry, IcosahedronGeometry, MeshStandardMaterial, MeshBasicMaterial, Mesh, Group,
  EdgesGeometry, LineSegments, LineBasicMaterial, PlaneGeometry, CanvasTexture, Vector3, Matrix4, Quaternion, SRGBColorSpace
} from "three";

var W = 300, H = 300;
var renderer, scene, camera, raf = null, current = null;

function ensure(canvas) {
  W = Math.max(200, window.innerWidth); H = Math.max(200, window.innerHeight);
  if (renderer && renderer.domElement === canvas) { renderer.setSize(W, H, false); camera.aspect = W / H; camera.updateProjectionMatrix(); return; }
  renderer = new WebGLRenderer({ canvas: canvas, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(W, H, false);
  scene = new Scene();
  camera = new PerspectiveCamera(35, W / H, 0.1, 50);
  camera.position.set(0, 0, 5);
  scene.add(new AmbientLight(0xffffff, 0.45));
  var dl = new DirectionalLight(0xffffff, 0.7);
  dl.position.set(2, 3, 5);
  scene.add(dl);
  var pl = new PointLight(0xffb52e, 2, 20);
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
  var mat = new MeshStandardMaterial({ color: 0x5a3510, roughness: 0.75, metalness: 0.0, flatShading: true });
  grp.add(new Mesh(g, mat));
  var eg = new EdgesGeometry(g, 12);
  grp.add(new LineSegments(eg, new LineBasicMaterial({ color: 0xffe08a })));
  function qFor(lbl) {
    var target = null;
    faces.forEach(function (f) { if (f.label === lbl && !target) target = f; });
    if (!target) target = faces[0];
    var q1 = new Quaternion().setFromUnitVectors(target.n, new Vector3(0, 0, 1));
    var up = target.u.clone().applyQuaternion(q1);
    var th = Math.PI / 2 - Math.atan2(up.y, up.x);
    return new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), th).multiply(q1);
  }
  faces.forEach(function (f) {
    var size = f.r * (sides === 6 ? 1.25 : sides === 4 ? 1.3 : sides === 12 ? 1.15 : sides === 10 ? 1.2 : 1.35);
    var m = new Mesh(new PlaneGeometry(size, size), new MeshBasicMaterial({ map: labelTex(f.label), transparent: true, depthWrite: false }));
    var r = new Vector3().crossVectors(f.u, f.n).normalize();
    m.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(r, f.u, f.n));
    m.position.copy(f.c).addScaledVector(f.n, 0.012);
    grp.add(m);
  });
  return { grp: grp, qFor: qFor };
}

function disposeAll(root) {
  root.traverse(function (o) {
    if (o.geometry) o.geometry.dispose();
    if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); }
  });
}


var cup=null;
export function cupOpen(canvas, sides, onHit) {
  cupClose();
  ensure(canvas);
  var s = sides === 100 ? 10 : sides;
  var n = Math.max(1, Math.floor(Math.random() * s));
  var d = buildDie(s, "n", String(n));
  d.grp.scale.setScalar(0.28);
  scene.add(d.grp);
  cup = { fin: null, d: d, p: new Vector3(0, 0, 0), v: new Vector3(), w: new Vector3(1, 0.5, 0), raf: null, t: performance.now(), onHit: onHit };
  var hh = 5 * Math.tan(17.5 * Math.PI / 180), hw = hh * W / H, rd = 0.34, q = new Quaternion(), ax = new Vector3();
  function frame(now) {
    var c = cup; if (!c) return;
    var dt = Math.min(0.033, (now - c.t) / 1000); c.t = now;
    if (c.fin) { c.v.y -= 6 * dt * (1 - c.fin.k); }
    else c.v.y -= 6 * dt;
    c.v.multiplyScalar(1 - 0.6 * dt);
    c.p.addScaledVector(c.v, dt);
    var lx = hw - rd, ly = hh - rd, hit = 0;
    if (c.p.x > lx) { c.p.x = lx; if (c.v.x > 0) { hit = Math.max(hit, c.v.x); c.v.x *= -0.7; } }
    if (c.p.x < -lx) { c.p.x = -lx; if (c.v.x < 0) { hit = Math.max(hit, -c.v.x); c.v.x *= -0.7; } }
    if (c.p.y > ly) { c.p.y = ly; if (c.v.y > 0) { hit = Math.max(hit, c.v.y); c.v.y *= -0.7; } }
    if (c.p.y < -ly) { c.p.y = -ly; if (c.v.y < 0) { hit = Math.max(hit, -c.v.y); c.v.y *= -0.7; } }
    if (hit > 0.4) {
      c.w.x += (Math.random() - 0.5) * hit * 6; c.w.y += (Math.random() - 0.5) * hit * 6; c.w.z += (Math.random() - 0.5) * hit * 6;
      if (c.onHit) c.onHit(Math.min(1, hit / 5));
    }
    c.w.x += (c.v.y * 2.2 - c.w.x) * Math.min(1, 3 * dt);
    c.w.y += (-c.v.x * 2.2 - c.w.y) * Math.min(1, 3 * dt);
    c.w.multiplyScalar(1 - 0.5 * dt);
    var a = c.w.length();
    if (a > 1e-4) { ax.copy(c.w).normalize(); q.setFromAxisAngle(ax, a * dt); c.d.grp.quaternion.premultiply(q); }
    else c.d.grp.quaternion.premultiply(q.identity());
    if (c.fin) {
      var f = c.fin, k = Math.min(1, (now - f.t0) / 1100), e = k * k * (3 - 2 * k);
      f.k = e;
      c.w.multiplyScalar(1 - 4 * dt);
      c.v.multiplyScalar(1 - 3 * dt);
      c.d.grp.quaternion.slerp(f.q, Math.min(1, e * 0.25 + 0.02));
      if (k >= 1 && !f.done) { f.done = true; c.d.grp.quaternion.copy(f.q); setTimeout(f.cb, 250); }
    }
    c.d.grp.position.copy(c.p);
    renderer.render(scene, camera);
    c.raf = requestAnimationFrame(frame);
  }
  cup.raf = requestAnimationFrame(frame);
}
export function cupPush(ix, iy) {
  if (!cup) return;
  cup.v.x += ix; cup.v.y += iy;
  var m = cup.v.length(); if (m > 9) cup.v.multiplyScalar(9 / m);
}
export function cupClose() {
  if (!cup) return;
  if (cup.raf) cancelAnimationFrame(cup.raf);
  scene.remove(cup.d.grp); disposeAll(cup.d.grp);
  cup = null;
  if (renderer) renderer.clear();
}

export function cupFinish(label, cb) {
  if (!cup) { cb(); return; }
  cup.fin = { t0: performance.now(), q: cup.d.qFor(label), cb: cb, k: 0, done: false };
}
export function cupActive() { return !!cup; }

var pl=null;
export function playHome(canvas, sides, val, done) {
  cupClose();
  ensure(canvas);
  if (pl) { cancelAnimationFrame(pl.raf); scene.remove(pl.root); disposeAll(pl.root); pl = null; }
  var root = new Group(), dice = [];
  if (sides === 100) {
    var tens = val === 100 ? "00" : String(Math.floor(val / 10) * 10).padStart(2, "0");
    var uni = String(val % 10);
    var d1 = buildDie(10, "t", tens), d2 = buildDie(10, "u", uni);
    d1.q = d1.qFor(tens); d2.q = d2.qFor(uni);
    d1.base = new Vector3(-0.4, 0, 0); d2.base = new Vector3(0.4, 0, 0);
    d1.grp.scale.setScalar(0.19); d2.grp.scale.setScalar(0.19);
    dice.push(d1, d2);
  } else {
    var arr = Array.isArray(val) ? val : [val], N = arr.length, sc = (N > 1 ? Math.min(0.3, 0.9 / N) : 0.34) * (sides === 4 ? 0.6 : 1);
    arr.forEach(function (v, i) {
      var d = buildDie(sides, "n", String(v));
      d.q = d.qFor(String(v)); d.base = new Vector3((i - (N - 1) / 2) * sc * (sides === 4 ? 4 : 2.6), 0, 0); d.grp.scale.setScalar(sc);
      dice.push(d);
    });
  }
  dice.forEach(function (dd) {
    dd.axis = new Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
    dd.A = (5 + Math.random() * 3) * Math.PI; dd.ph = Math.random() * 2;
    root.add(dd.grp);
  });
  scene.add(root);
  var t0 = performance.now(), D = 1700, qs = new Quaternion();
  pl = { root: root, raf: null };
  function frame(now) {
    var t = Math.min(1, (now - t0) / D), e = 1 - Math.pow(1 - t, 3);
    dice.forEach(function (dd) {
      qs.setFromAxisAngle(dd.axis, dd.A * (1 - e));
      dd.grp.quaternion.copy(qs).multiply(dd.q);
      dd.grp.position.copy(dd.base);
      dd.grp.position.y += Math.abs(Math.sin((t + dd.ph * 0.05) * Math.PI * 3)) * 0.8 * Math.pow(1 - t, 1.5);
    });
    renderer.render(scene, camera);
    if (t < 1) pl.raf = requestAnimationFrame(frame);
    else { pl.raf = null; setTimeout(done, 400); }
  }
  pl.raf = requestAnimationFrame(frame);
}
export function homeStop() { if (pl) { if (pl.raf) cancelAnimationFrame(pl.raf); scene.remove(pl.root); disposeAll(pl.root); pl = null; if (renderer) renderer.clear(); } }
