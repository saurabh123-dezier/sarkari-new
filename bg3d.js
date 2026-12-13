// Full-viewport interactive 3D background (perspective wave grid, lit 3D polyhedra, orbital rings, and depth particles).
(function () {
  if (window.__bg3dInitialized) return;
  window.__bg3dInitialized = true;

  function ensureStyles() {
    if (document.getElementById('bg3d-styles')) return;
    const style = document.createElement('style');
    style.id = 'bg3d-styles';
    style.textContent = `
      .bg-3d-backdrop {
        position: fixed;
        inset: 0;
        z-index: 0;
        pointer-events: none;
        overflow: hidden;
        perspective: 900px;
      }
      .bg-3d-orb {
        position: absolute;
        border-radius: 50%;
        filter: blur(55px);
        opacity: 0.55;
        will-change: transform;
      }
      .bg-3d-orb--one {
        width: 44vw;
        height: 44vw;
        max-width: 560px;
        max-height: 560px;
        top: -12%;
        left: -10%;
        background: radial-gradient(circle, rgba(41, 140, 235, 0.34), rgba(41, 140, 235, 0) 70%);
      }
      .bg-3d-orb--two {
        width: 40vw;
        height: 40vw;
        max-width: 520px;
        max-height: 520px;
        top: 18%;
        right: -10%;
        background: radial-gradient(circle, rgba(114, 72, 238, 0.28), rgba(114, 72, 238, 0) 70%);
      }
      .bg-3d-orb--three {
        width: 46vw;
        height: 46vw;
        max-width: 600px;
        max-height: 600px;
        bottom: -18%;
        left: 26%;
        background: radial-gradient(circle, rgba(16, 152, 168, 0.24), rgba(16, 152, 168, 0) 70%);
      }
      .bg-3d-canvas {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        display: block;
      }
      @media (prefers-reduced-motion: reduce) {
        .bg-3d-orb {
          transform: none !important;
        }
      }
    `;
    document.head.appendChild(style);
  }

  function createBackdropDom() {
    ensureStyles();

    const existing = document.querySelector('.bg-3d-backdrop');
    if (existing) {
      return {
        backdrop: existing,
        canvas: existing.querySelector('.bg-3d-canvas'),
        orbs: existing.querySelectorAll('.bg-3d-orb')
      };
    }

    const backdrop = document.createElement('div');
    backdrop.className = 'bg-3d-backdrop';
    backdrop.setAttribute('aria-hidden', 'true');

    const orb1 = document.createElement('div');
    orb1.className = 'bg-3d-orb bg-3d-orb--one';
    const orb2 = document.createElement('div');
    orb2.className = 'bg-3d-orb bg-3d-orb--two';
    const orb3 = document.createElement('div');
    orb3.className = 'bg-3d-orb bg-3d-orb--three';

    const canvas = document.createElement('canvas');
    canvas.className = 'bg-3d-canvas';
    canvas.id = 'bg3dCanvas';

    backdrop.append(orb1, orb2, orb3, canvas);
    document.body.prepend(backdrop);

    return { backdrop, canvas, orbs: [orb1, orb2, orb3] };
  }

  // Unit geometry definitions for 3D solids
  function buildCubeGeometry() {
    const verts = [
      [-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1],
      [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]
    ];
    const faces = [
      [0, 3, 2, 1], // back
      [4, 5, 6, 7], // front
      [0, 1, 5, 4], // top
      [2, 3, 7, 6], // bottom
      [0, 4, 7, 3], // left
      [1, 2, 6, 5]  // right
    ];
    return { verts, faces };
  }

  function buildOctahedronGeometry() {
    const verts = [
      [0, -1.25, 0],
      [1, 0, 0],
      [0, 0, 1],
      [-1, 0, 0],
      [0, 0, -1],
      [0, 1.25, 0]
    ];
    const faces = [
      [0, 1, 2], [0, 2, 3], [0, 3, 4], [0, 4, 1],
      [5, 2, 1], [5, 3, 2], [5, 4, 3], [5, 1, 4]
    ];
    return { verts, faces };
  }

  function buildPrismGeometry() {
    const h = 1.15;
    const verts = [];
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      verts.push([Math.cos(a), -h, Math.sin(a)]);
    }
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      verts.push([Math.cos(a), h, Math.sin(a)]);
    }
    const faces = [
      [0, 2, 1],
      [3, 4, 5],
      [0, 1, 4, 3],
      [1, 2, 5, 4],
      [2, 0, 3, 5]
    ];
    return { verts, faces };
  }

  function rotateXYZ(v, rx, ry, rz) {
    let x = v[0], y = v[1], z = v[2];

    // Rotate X
    const cx = Math.cos(rx), sx = Math.sin(rx);
    const y1 = y * cx - z * sx;
    const z1 = y * sx + z * cx;
    y = y1;
    z = z1;

    // Rotate Y
    const cy = Math.cos(ry), sy = Math.sin(ry);
    const x2 = x * cy + z * sy;
    const z2 = -x * sy + z * cy;
    x = x2;
    z = z2;

    // Rotate Z
    const cz = Math.cos(rz), sz = Math.sin(rz);
    const x3 = x * cz - y * sz;
    const y3 = x * sz + y * cz;
    return [x3, y3, z];
  }

  function init3DBackground() {
    if (!document.body) return;
    const { canvas, orbs } = createBackdropDom();
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const geometries = {
      cube: buildCubeGeometry(),
      octa: buildOctahedronGeometry(),
      prism: buildPrismGeometry()
    };

    const palettes = [
      { base: [25, 112, 186], edge: 'rgba(128, 206, 255, 0.55)' }, // Royal blue
      { base: [92, 62, 212], edge: 'rgba(182, 162, 255, 0.52)' },  // Indigo/purple
      { base: [13, 134, 152], edge: 'rgba(122, 228, 240, 0.52)' }, // Teal
      { base: [24, 68, 122], edge: 'rgba(148, 198, 255, 0.48)' }   // Deep navy
    ];

    // Place 3D solids in normalized world space around margins & depth layers
    const shapeConfigs = [
      { type: 'octa',  nx: -0.84, ny: -0.58, z: 2.2, size: 46, sx: 0.005, sy: 0.008, sz: 0.003, pal: 0, phase: 0.2 },
      { type: 'cube',  nx:  0.86, ny: -0.52, z: 2.6, size: 42, sx: 0.004, sy: -0.006, sz: 0.005, pal: 1, phase: 1.1 },
      { type: 'prism', nx: -0.88, ny:  0.14, z: 3.1, size: 38, sx: -0.005, sy: 0.007, sz: 0.004, pal: 2, phase: 2.4 },
      { type: 'octa',  nx:  0.88, ny:  0.22, z: 2.9, size: 44, sx: 0.006, sy: 0.005, sz: -0.004, pal: 0, phase: 3.1 },
      { type: 'cube',  nx: -0.78, ny:  0.72, z: 2.4, size: 48, sx: 0.003, sy: 0.007, sz: 0.002, pal: 3, phase: 4.0 },
      { type: 'prism', nx:  0.80, ny:  0.74, z: 2.3, size: 44, sx: -0.004, sy: -0.006, sz: 0.005, pal: 2, phase: 5.2 },
      { type: 'cube',  nx: -0.45, ny: -0.76, z: 4.4, size: 28, sx: 0.004, sy: 0.005, sz: 0.003, pal: 1, phase: 1.7 },
      { type: 'octa',  nx:  0.46, ny: -0.74, z: 4.2, size: 30, sx: -0.005, sy: 0.006, sz: 0.002, pal: 2, phase: 2.9 },
      { type: 'prism', nx: -0.48, ny:  0.55, z: 4.8, size: 26, sx: 0.005, sy: -0.004, sz: 0.004, pal: 0, phase: 3.8 },
      { type: 'cube',  nx:  0.48, ny:  0.48, z: 4.6, size: 26, sx: -0.004, sy: 0.005, sz: -0.003, pal: 3, phase: 0.6 },
      { type: 'octa',  nx: -0.14, ny: -0.34, z: 5.8, size: 22, sx: 0.003, sy: 0.004, sz: 0.002, pal: 1, phase: 4.7 },
      { type: 'prism', nx:  0.18, ny:  0.12, z: 5.5, size: 24, sx: -0.004, sy: 0.003, sz: 0.003, pal: 2, phase: 5.8 }
    ];

    const solids = shapeConfigs.map((cfg) => ({
      ...cfg,
      rx: cfg.phase,
      ry: cfg.phase * 0.7,
      rz: cfg.phase * 0.4
    }));

    // Floating 3D rings for gyroscope depth accents
    const rings = [
      { nx: -0.82, ny: -0.22, z: 3.3, radius: 74, tiltX: 0.85, tiltY: 0.3, speed: 0.004, color: 'rgba(23, 105, 170, 0.24)' },
      { nx:  0.84, ny: -0.14, z: 3.5, radius: 68, tiltX: -0.75, tiltY: 0.45, speed: -0.0035, color: 'rgba(108, 58, 232, 0.22)' },
      { nx:  0.02, ny:  0.65, z: 5.0, radius: 95, tiltX: 1.15, tiltY: -0.2, speed: 0.0025, color: 'rgba(8, 126, 139, 0.18)' }
    ];

    // 3D depth particles
    const particles = Array.from({ length: 44 }, (_, i) => ({
      nx: ((i * 37) % 190 - 95) / 100,
      ny: ((i * 53) % 190 - 95) / 100,
      z: 1.8 + (i % 7) * 0.65,
      size: 1.6 + (i % 3) * 1.1,
      speed: 0.25 + (i % 5) * 0.12,
      phase: i * 0.73,
      color: i % 3 === 0 ? 'rgba(23, 105, 170, ' : i % 3 === 1 ? 'rgba(108, 58, 232, ' : 'rgba(8, 126, 139, '
    }));

    let width = 0;
    let height = 0;
    let dpr = 1;
    let pointerX = 0;
    let pointerY = 0;
    let smoothX = 0;
    let smoothY = 0;
    let scrollY = window.scrollY || 0;
    let smoothScroll = scrollY;
    let rafId = 0;

    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(1, window.innerWidth);
      height = Math.max(1, window.innerHeight);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    resize();
    window.addEventListener('resize', resize);

    window.addEventListener('pointermove', (e) => {
      pointerX = (e.clientX / Math.max(1, width) - 0.5) * 2;
      pointerY = (e.clientY / Math.max(1, height) - 0.5) * 2;
    }, { passive: true });

    window.addEventListener('pointerleave', () => {
      pointerX = 0;
      pointerY = 0;
    }, { passive: true });

    window.addEventListener('scroll', () => {
      scrollY = window.scrollY || 0;
    }, { passive: true });

    const lightDir = [-0.45, -0.62, 0.64];
    const lLen = Math.hypot(...lightDir);
    const lx = lightDir[0] / lLen;
    const ly = lightDir[1] / lLen;
    const lz = lightDir[2] / lLen;

    function projectPoint(wx, wy, wz) {
      const fov = 4.2;
      const depth = Math.max(0.8, wz + fov);
      const scale = fov / depth;
      return {
        x: width * 0.5 + wx * scale,
        y: height * 0.5 + wy * scale,
        scale,
        depth
      };
    }

    function drawPerspectiveFloorGrid(timeSec) {
      const cols = 16;
      const rows = 11;
      const gridWidth = Math.max(width * 1.65, 1400);
      const cellW = gridWidth / cols;
      const floorY = height * 0.36;
      const camTiltY = 0.34 + smoothY * 0.08;
      const scrollOffset = (smoothScroll * 0.0025) % 1;

      const points = [];
      for (let r = 0; r <= rows; r++) {
        const rowPts = [];
        const zProgress = (r - scrollOffset) / rows;
        const wz = 0.6 + Math.max(0, zProgress) * 5.2;
        for (let c = 0; c <= cols; c++) {
          const wx = (c - cols * 0.5) * cellW - smoothX * 95;
          const wave = Math.sin(c * 0.55 + timeSec * 0.9 + r * 0.4) * 16;
          const wy = floorY + wave - r * (height * 0.022) + (smoothY * 26);

          // Rotate mildly around X for perspective horizon tilt
          const cosT = Math.cos(camTiltY);
          const sinT = Math.sin(camTiltY);
          const ry = wy * cosT - wz * 42 * sinT;
          const rz = wz + (wy / Math.max(1, height)) * sinT * 1.8;

          rowPts.push(projectPoint(wx, ry, rz));
        }
        points.push(rowPts);
      }

      ctx.lineWidth = 1;
      // Draw horizontal grid lines
      for (let r = 0; r <= rows; r++) {
        const alpha = Math.max(0.03, 0.22 * (1 - r / (rows + 1)));
        ctx.strokeStyle = `rgba(23, 105, 170, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        for (let c = 0; c <= cols; c++) {
          const p = points[r][c];
          if (c === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        }
        ctx.stroke();
      }

      // Draw receding depth lines
      for (let c = 0; c <= cols; c++) {
        const grad = ctx.createLinearGradient(
          points[0][c].x, points[0][c].y,
          points[rows][c].x, points[rows][c].y
        );
        grad.addColorStop(0, 'rgba(23, 105, 170, 0.20)');
        grad.addColorStop(1, 'rgba(108, 58, 232, 0.02)');
        ctx.strokeStyle = grad;
        ctx.beginPath();
        for (let r = 0; r <= rows; r++) {
          const p = points[r][c];
          if (r === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        }
        ctx.stroke();
      }
    }

    function draw3DRing(ring, timeSec) {
      const parallax = 1 / Math.max(1, ring.z * 0.45);
      const cxWorld = ring.nx * (width * 0.56) - smoothX * 85 * parallax;
      const cyWorld = ring.ny * (height * 0.52) - (smoothScroll * 0.16 * parallax) - smoothY * 55 * parallax;
      const rotY = ring.tiltY + (reducedMotion ? 0 : timeSec * ring.speed * 120) + smoothX * 0.25;
      const rotX = ring.tiltX + smoothY * 0.25;

      ctx.beginPath();
      const steps = 54;
      for (let i = 0; i <= steps; i++) {
        const a = (i / steps) * Math.PI * 2;
        const local = [Math.cos(a) * ring.radius, Math.sin(a) * ring.radius, 0];
        const r = rotateXYZ(local, rotX, rotY, 0);
        const proj = projectPoint(cxWorld + r[0], cyWorld + r[1], ring.z + r[2] * 0.015);
        if (i === 0) ctx.moveTo(proj.x, proj.y);
        else ctx.lineTo(proj.x, proj.y);
      }
      ctx.strokeStyle = ring.color;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }

    function draw3DSolid(solid, timeSec) {
      const geom = geometries[solid.type];
      const pal = palettes[solid.pal];

      if (!reducedMotion) {
        solid.rx += solid.sx;
        solid.ry += solid.sy;
        solid.rz += solid.sz;
      }

      const parallax = 1 / Math.max(1, solid.z * 0.42);
      const bobY = reducedMotion ? 0 : Math.sin(timeSec * 0.9 + solid.phase) * 18;
      const cxWorld = solid.nx * (width * 0.58) - smoothX * 110 * parallax;
      const cyWorld = solid.ny * (height * 0.56) + bobY - ((smoothScroll * 0.18 * parallax) % (height * 1.4)) - smoothY * 70 * parallax;

      // Wrap vertically when scrolling far
      let wrappedY = cyWorld;
      const wrapSpan = height * 1.45;
      while (wrappedY < -wrapSpan * 0.5) wrappedY += wrapSpan;
      while (wrappedY > wrapSpan * 0.5) wrappedY -= wrapSpan;

      const rx = solid.rx + smoothY * 0.42;
      const ry = solid.ry + smoothX * 0.52;
      const rz = solid.rz;

      const worldVerts = geom.verts.map((v) => {
        const rv = rotateXYZ(v, rx, ry, rz);
        return [
          cxWorld + rv[0] * solid.size,
          wrappedY + rv[1] * solid.size,
          solid.z + rv[2] * (solid.size * 0.016)
        ];
      });

      const projected = worldVerts.map((wv) => projectPoint(wv[0], wv[1], wv[2]));
      const depthFade = Math.max(0.14, Math.min(0.46, 0.62 - solid.z * 0.075));

      const facesToDraw = geom.faces
        .map((face) => {
          const a = worldVerts[face[0]];
          const b = worldVerts[face[1]];
          const c = worldVerts[face[2]];

          const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
          const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];

          let nx = uy * vz - uz * vy;
          let ny = uz * vx - ux * vz;
          let nz = ux * vy - uy * vx;
          const nLen = Math.hypot(nx, ny, nz) || 1;
          nx /= nLen; ny /= nLen; nz /= nLen;

          let avgZ = 0;
          for (let i = 0; i < face.length; i++) avgZ += worldVerts[face[i]][2];
          avgZ /= face.length;

          return { face, nx, ny, nz, avgZ };
        })
        .filter((f) => f.nz > -0.15)
        .sort((f1, f2) => f2.avgZ - f1.avgZ);

      facesToDraw.forEach(({ face, nx, ny, nz }) => {
        const diff = Math.max(0.2, nx * lx + ny * ly + nz * lz);
        const r = Math.min(255, Math.round(pal.base[0] + diff * 68));
        const g = Math.min(255, Math.round(pal.base[1] + diff * 86));
        const b = Math.min(255, Math.round(pal.base[2] + diff * 55));

        ctx.beginPath();
        face.forEach((idx, i) => {
          const p = projected[idx];
          if (i === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        });
        ctx.closePath();
        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${(depthFade * (0.65 + diff * 0.45)).toFixed(3)})`;
        ctx.fill();
        ctx.strokeStyle = pal.edge;
        ctx.lineWidth = 1;
        ctx.stroke();
      });
    }

    function drawParticles(timeSec) {
      const projectedParticles = particles.map((p) => {
        const parallax = 1 / Math.max(1, p.z * 0.5);
        const driftX = reducedMotion ? 0 : Math.sin(timeSec * p.speed + p.phase) * 26;
        const driftY = reducedMotion ? 0 : Math.cos(timeSec * p.speed * 0.8 + p.phase) * 22;
        const wx = p.nx * (width * 0.56) + driftX - smoothX * 65 * parallax;
        let wy = p.ny * (height * 0.54) + driftY - (smoothScroll * 0.12 * parallax) - smoothY * 45 * parallax;

        const span = height * 1.25;
        while (wy < -span * 0.5) wy += span;
        while (wy > span * 0.5) wy -= span;

        const proj = projectPoint(wx, wy, p.z);
        return { ...proj, p };
      });

      // Soft depth-sorted connections between nearby particles
      ctx.lineWidth = 0.8;
      for (let i = 0; i < projectedParticles.length; i++) {
        for (let j = i + 1; j < projectedParticles.length; j++) {
          const a = projectedParticles[i];
          const b = projectedParticles[j];
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 135) {
            const lineAlpha = (1 - dist / 135) * 0.14;
            ctx.strokeStyle = `rgba(23, 105, 170, ${lineAlpha.toFixed(3)})`;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        }
      }

      projectedParticles.forEach(({ x, y, scale, p }) => {
        const alpha = Math.max(0.18, Math.min(0.6, scale * 0.68));
        ctx.fillStyle = `${p.color}${alpha.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(x, y, Math.max(1.1, p.size * scale), 0, Math.PI * 2);
        ctx.fill();
      });
    }

    function updateOrbs() {
      if (reducedMotion || !orbs || !orbs.length) return;
      const sx = smoothX * 26;
      const sy = smoothY * 22;
      if (orbs[0]) orbs[0].style.transform = `translate3d(${sx}px, ${sy}px, 0)`;
      if (orbs[1]) orbs[1].style.transform = `translate3d(${-sx * 1.2}px, ${sy * 0.9}px, 0)`;
      if (orbs[2]) orbs[2].style.transform = `translate3d(${sx * 0.8}px, ${-sy}px, 0)`;
    }

    function render(now) {
      const timeSec = (now || 0) * 0.001;
      smoothX += (pointerX - smoothX) * 0.06;
      smoothY += (pointerY - smoothY) * 0.06;
      smoothScroll += (scrollY - smoothScroll) * 0.1;

      ctx.clearRect(0, 0, width, height);

      drawPerspectiveFloorGrid(timeSec);
      drawParticles(timeSec);
      rings.forEach((ring) => draw3DRing(ring, timeSec));

      // Depth-sort solids far-to-near before painting
      const orderedSolids = [...solids].sort((a, b) => b.z - a.z);
      orderedSolids.forEach((solid) => draw3DSolid(solid, timeSec));

      updateOrbs();

      if (!reducedMotion && !document.hidden) {
        rafId = requestAnimationFrame(render);
      }
    }

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        if (rafId) cancelAnimationFrame(rafId);
        rafId = 0;
      } else if (!reducedMotion && !rafId) {
        rafId = requestAnimationFrame(render);
      }
    });

    rafId = requestAnimationFrame(render);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init3DBackground);
  } else {
    init3DBackground();
  }
})();
