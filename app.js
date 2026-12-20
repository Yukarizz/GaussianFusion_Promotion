/* ==========================================================================
   GaussianFusion — Interactive Visualization Engine
   ========================================================================== */

(() => {
  'use strict';

  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ------------------------------------------------------------------------
     Utilities: Toast, Fade Image Swap, Smooth Tab Switch
     ------------------------------------------------------------------------ */
  const toastEl = document.getElementById('toast');
  let toastTimer = null;
  function showToast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2400);
  }

  function fadeSwapImg(imgEl, newSrc, altText) {
    if (!imgEl) return;
    const resolved = new URL(newSrc, window.location.href).href;
    if (imgEl.src === resolved) return;
    imgEl.style.opacity = '0';
    const loader = new Image();
    loader.onload = () => {
      imgEl.src = newSrc;
      if (altText) imgEl.alt = altText;
      requestAnimationFrame(() => {
        imgEl.style.opacity = '1';
      });
    };
    loader.onerror = () => {
      imgEl.src = newSrc;
      imgEl.style.opacity = '1';
    };
    loader.src = newSrc;
  }

  function switchTabPanels(panels, targetId) {
    panels.forEach((p) => {
      if (p.id === targetId) {
        p.classList.add('active');
        requestAnimationFrame(() => {
          requestAnimationFrame(() => p.classList.add('visible'));
        });
      } else {
        p.classList.remove('visible');
        p.classList.remove('active');
      }
    });
  }

  /* ------------------------------------------------------------------------
     1. 2D Anisotropic Gaussian Particle Field (Ambient Background)
     ------------------------------------------------------------------------ */
  function initParticleField() {
    const canvas = document.getElementById('particle-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const toggleBtn = document.getElementById('particle-toggle');

    let enabled = !prefersReducedMotion;
    let width = 0;
    let height = 0;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pointer = { x: -9999, y: -9999, active: false };

    const palettes = [
      { r: 118, g: 178, b: 191 }, // Slate-cyan (Visible / Ours)
      { r: 199, g: 146, b: 111 }, // Muted amber (Thermal / IR)
      { r: 131, g: 146, b: 190 }, // Steel-indigo (Geometry)
      { r: 117, g: 179, b: 156 }  // Sage (High confidence)
    ];

    let splats = [];

    function resize() {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const count = Math.min(58, Math.max(26, Math.floor((width * height) / 28000)));
      splats = Array.from({ length: count }, (_, i) => {
        const col = palettes[i % palettes.length];
        return {
          x: Math.random() * width,
          y: Math.random() * height,
          vx: (Math.random() - 0.5) * 0.28,
          vy: (Math.random() - 0.5) * 0.24,
          rx: 3.5 + Math.random() * 8.5,
          ry: 1.6 + Math.random() * 3.8,
          angle: Math.random() * Math.PI,
          vAngle: (Math.random() - 0.5) * 0.004,
          alpha: 0.14 + Math.random() * 0.24,
          phase: Math.random() * Math.PI * 2,
          col
        };
      });
    }

    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', (e) => {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.active = true;
    }, { passive: true });
    window.addEventListener('pointerleave', () => { pointer.active = false; });

    if (toggleBtn) {
      if (!enabled) toggleBtn.classList.add('off');
      toggleBtn.addEventListener('click', () => {
        enabled = !enabled;
        toggleBtn.classList.toggle('off', !enabled);
        if (!enabled) ctx.clearRect(0, 0, width, height);
        showToast(enabled ? '2D Gaussian particle field enabled' : 'Particle field paused');
      });
    }

    resize();

    let t = 0;
    function frame() {
      requestAnimationFrame(frame);
      if (!enabled) return;
      t += 0.012;
      ctx.clearRect(0, 0, width, height);

      // Update positions & gentle cursor halo repulsion
      for (let i = 0; i < splats.length; i++) {
        const p = splats[i];
        p.x += p.vx;
        p.y += p.vy;
        p.angle += p.vAngle;

        if (pointer.active) {
          const dx = p.x - pointer.x;
          const dy = p.y - pointer.y;
          const distSq = dx * dx + dy * dy;
          if (distSq < 180 * 180 && distSq > 1) {
            const dist = Math.sqrt(distSq);
            const force = (1 - dist / 180) * 0.32;
            p.x += (dx / dist) * force;
            p.y += (dy / dist) * force;
          }
        }

        if (p.x < -30) p.x = width + 30;
        if (p.x > width + 30) p.x = -30;
        if (p.y < -30) p.y = height + 30;
        if (p.y > height + 30) p.y = -30;
      }

      // Subtle constellation links
      const linkDist = 148;
      ctx.lineWidth = 0.7;
      for (let i = 0; i < splats.length; i++) {
        const a = splats[i];
        for (let j = i + 1; j < splats.length; j++) {
          const b = splats[j];
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const d2 = dx * dx + dy * dy;
          if (d2 < linkDist * linkDist) {
            const d = Math.sqrt(d2);
            const alpha = (1 - d / linkDist) * 0.095;
            ctx.strokeStyle = `rgba(148, 184, 206, ${alpha.toFixed(3)})`;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        }
      }

      // Render anisotropic 2D Gaussian splats
      for (let i = 0; i < splats.length; i++) {
        const p = splats[i];
        const pulse = 0.8 + 0.2 * Math.sin(t * 1.4 + p.phase);
        const a = p.alpha * pulse;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        ctx.scale(1, p.ry / p.rx);
        const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, p.rx * 2.2);
        grad.addColorStop(0, `rgba(${p.col.r}, ${p.col.g}, ${p.col.b}, ${(a * 1.15).toFixed(3)})`);
        grad.addColorStop(0.45, `rgba(${p.col.r}, ${p.col.g}, ${p.col.b}, ${(a * 0.45).toFixed(3)})`);
        grad.addColorStop(1, `rgba(${p.col.r}, ${p.col.g}, ${p.col.b}, 0)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, p.rx * 2.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    requestAnimationFrame(frame);
  }

  /* ------------------------------------------------------------------------
     2. Scroll Progress, Nav Scroll-Spy, Reveal Animations & KPI Count-Up
     ------------------------------------------------------------------------ */
  function initScrollAndReveals() {
    const progressEl = document.getElementById('scroll-progress');
    const navLinks = Array.from(document.querySelectorAll('#nav-links a'));
    const sections = navLinks
      .map((a) => document.querySelector(a.getAttribute('href')))
      .filter(Boolean);

    function onScroll() {
      const scrollTop = window.scrollY;
      const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
      if (progressEl && maxScroll > 0) {
        progressEl.style.width = `${Math.min(100, (scrollTop / maxScroll) * 100)}%`;
      }

      const marker = scrollTop + window.innerHeight * 0.3;
      let currentId = sections[0]?.id || 'overview';
      for (const sec of sections) {
        if (sec.offsetTop <= marker) currentId = sec.id;
      }
      navLinks.forEach((a) => {
        a.classList.toggle('active', a.getAttribute('href') === `#${currentId}`);
      });
    }

    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    // IntersectionObserver for smooth fade-in reveals
    const revealEls = document.querySelectorAll('.reveal:not(.is-visible)');
    if ('IntersectionObserver' in window && !prefersReducedMotion) {
      const io = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              entry.target.classList.add('is-visible');
              io.unobserve(entry.target);
            }
          });
        },
        { threshold: 0.1, rootMargin: '0px 0px -40px 0px' }
      );
      revealEls.forEach((el) => io.observe(el));
    } else {
      revealEls.forEach((el) => el.classList.add('is-visible'));
    }

    // KPI count-up
    if (!prefersReducedMotion) {
      document.querySelectorAll('[data-count-to]').forEach((el) => {
        const target = parseFloat(el.dataset.countTo);
        const decimals = parseInt(el.dataset.decimals || '1', 10);
        const prefix = el.dataset.prefix || '';
        const suffix = el.dataset.suffix || '';
        const duration = 900;
        const start = performance.now();
        function step(now) {
          const p = Math.min(1, (now - start) / duration);
          const eased = 1 - Math.pow(1 - p, 3);
          el.textContent = `${prefix}${(target * eased).toFixed(decimals)}${suffix}`;
          if (p < 1) requestAnimationFrame(step);
        }
        requestAnimationFrame(step);
      });
    }
  }

  /* ------------------------------------------------------------------------
     3. Reusable Draggable Curtain Controller
     ------------------------------------------------------------------------ */
  function createCurtain(stageEl, overlayEl, dividerEl, initialPct = 50) {
    if (!stageEl || !overlayEl || !dividerEl) return { setPos: () => {} };
    let pos = initialPct;
    let dragging = false;

    function setPos(pct) {
      pos = Math.max(2, Math.min(98, pct));
      overlayEl.style.clipPath = `inset(0 ${(100 - pos).toFixed(2)}% 0 0)`;
      dividerEl.style.left = `${pos.toFixed(2)}%`;
    }

    function updateFromClientX(clientX) {
      const rect = stageEl.getBoundingClientRect();
      if (rect.width <= 0) return;
      const pct = ((clientX - rect.left) / rect.width) * 100;
      setPos(pct);
    }

    stageEl.addEventListener('pointerdown', (e) => {
      dragging = true;
      stageEl.setPointerCapture(e.pointerId);
      updateFromClientX(e.clientX);
    });
    stageEl.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      updateFromClientX(e.clientX);
    });
    const endDrag = () => { dragging = false; };
    stageEl.addEventListener('pointerup', endDrag);
    stageEl.addEventListener('pointercancel', endDrag);

    setPos(initialPct);
    return { setPos, getPos: () => pos, isDragging: () => dragging };
  }

  /* ------------------------------------------------------------------------
     4. Hero Curtain Showcase + Auto Sweep
     ------------------------------------------------------------------------ */
  function initHeroShowcase() {
    const curtain = createCurtain(
      document.getElementById('hero-curtain'),
      document.getElementById('hero-curtain-overlay'),
      document.getElementById('hero-curtain-divider'),
      52
    );
    const leftImg = document.getElementById('hero-left-img');
    const leftBadge = document.getElementById('hero-left-badge');
    const pills = document.querySelectorAll('#hero-baseline-pills .pill-btn');
    const sweepBtn = document.getElementById('hero-sweep-btn');

    pills.forEach((btn) => {
      btn.addEventListener('click', () => {
        pills.forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        fadeSwapImg(leftImg, btn.dataset.heroLeft, btn.dataset.heroLabel);
        if (leftBadge) leftBadge.textContent = btn.dataset.heroLabel;
      });
    });

    let sweeping = false;
    let sweepPhase = 0;
    function tickSweep() {
      if (!sweeping) return;
      if (!curtain.isDragging()) {
        sweepPhase += 0.022;
        const pct = 50 + Math.sin(sweepPhase) * 36;
        curtain.setPos(pct);
      }
      requestAnimationFrame(tickSweep);
    }

    if (sweepBtn) {
      sweepBtn.addEventListener('click', () => {
        sweeping = !sweeping;
        sweepBtn.classList.toggle('active', sweeping);
        sweepBtn.textContent = sweeping ? 'Stop Sweep' : 'Auto Sweep';
        if (sweeping) requestAnimationFrame(tickSweep);
      });
    }
  }

  /* ------------------------------------------------------------------------
     5. Continuous-Tau 2D Gaussian Transport Canvas + Slit-Scan Inspector
     ------------------------------------------------------------------------ */
  function initTemporalLab() {
    const canvas = document.getElementById('tau-sim-canvas');
    const slider = document.getElementById('tau-slider');
    const readout = document.getElementById('tau-readout');
    const statusTag = document.getElementById('tau-status-tag');
    const playBtn = document.getElementById('tau-play-btn');
    const speedPills = document.querySelectorAll('#tau-speed-pills .pill-btn');
    const slitPills = document.querySelectorAll('#slit-scene-pills .pill-btn');
    const slitFullImg = document.getElementById('slit-full-img');
    const slitZoomImg = document.getElementById('slit-zoom-img');
    const slitScanline = document.getElementById('slit-scanline');
    const slitSceneMeta = document.getElementById('slit-scene-meta');
    const slitSliceCaption = document.getElementById('slit-slice-caption');

    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    let tau = 0.5;
    let playing = !prefersReducedMotion;
    let dir = 1;
    let speed = 0.22;
    let lastTs = performance.now();

    const slitMeta = {
      bus: 'M3SVD Bus · t = 334 · τ: 0.1 → 0.9',
      night: 'M3SVD Night · t = 222 · τ: 0.1 → 0.9',
      street: 'HDO Street · t = 238 · τ: 0.1 → 0.9',
      glare: 'HDO Glare · t = 63 · τ: 0.1 → 0.9'
    };

    const gaussians = [
      { y0: 0.25, y1: 0.21, amp: 0.04, rx: 24, ry: 9, rot0: -0.25, rot1: 0.18, col: [118, 178, 191] },
      { y0: 0.34, y1: 0.31, amp: -0.05, rx: 19, ry: 7.5, rot0: 0.32, rot1: -0.1, col: [199, 146, 111] },
      { y0: 0.29, y1: 0.37, amp: 0.03, rx: 28, ry: 10, rot0: 0.1, rot1: -0.28, col: [117, 179, 156] },
      { y0: 0.42, y1: 0.38, amp: -0.02, rx: 16, ry: 6.5, rot0: -0.4, rot1: 0.2, col: [131, 146, 190] },
      { y0: 0.21, y1: 0.28, amp: 0.025, rx: 15, ry: 6, rot0: 0.2, rot1: -0.35, col: [199, 146, 111] }
    ];

    function syncReadouts() {
      if (slider) slider.value = tau.toFixed(3);
      if (readout) {
        const label = tau < 0.03 ? 'Anchor t₀' : tau > 0.97 ? 'Anchor tₙ' : 'Continuous Query';
        readout.textContent = `τ = ${tau.toFixed(3)} (${label})`;
      }
      if (statusTag) {
        statusTag.textContent = `Query τ = ${tau.toFixed(2)} · 2D GS Continuous`;
      }
      // Sync slit scanline (9 slices: 0..8)
      const sliceIdx = Math.min(8, Math.max(0, Math.floor(tau * 9)));
      if (slitScanline) {
        slitScanline.style.left = `${(sliceIdx * (100 / 9)).toFixed(2)}%`;
      }
      if (slitSliceCaption) {
        const approxTau = (0.1 + sliceIdx * 0.1).toFixed(1);
        slitSliceCaption.textContent = `Slice τ ≈ ${approxTau} (${sliceIdx + 1}/9)`;
      }
    }

    function drawTauSim() {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = rect.width;
      const h = rect.height;
      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const padX = 52;
      const trackW = w - padX * 2;
      const midY = h * 0.56;

      // Subtle background grid
      ctx.strokeStyle = 'rgba(176, 198, 220, 0.06)';
      ctx.lineWidth = 1;
      for (let i = 0; i <= 8; i++) {
        const gx = padX + (trackW * i) / 8;
        ctx.beginPath();
        ctx.moveTo(gx, 20);
        ctx.lineTo(gx, h - 22);
        ctx.stroke();
      }

      // Horizontal separator between Continuous GS track and Low-FPS Hold track
      ctx.strokeStyle = 'rgba(176, 198, 220, 0.14)';
      ctx.setLineDash([4, 5]);
      ctx.beginPath();
      ctx.moveTo(20, midY);
      ctx.lineTo(w - 20, midY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Track Labels
      ctx.font = '600 11px "JetBrains Mono", monospace';
      ctx.fillStyle = '#a6d4de';
      ctx.fillText('OURS · CONTINUOUS 2D GAUSSIAN TRANSPORT (FULL FPS)', 20, 22);
      ctx.fillStyle = '#cfa081';
      ctx.fillText('CONVENTIONAL · STATIC IVIF HOLD (TEMPORAL ALIASING & LAG)', 20, midY + 20);

      // Anchor pillar lines t0 and tN
      [padX, padX + trackW].forEach((ax, idx) => {
        ctx.strokeStyle = 'rgba(176, 198, 220, 0.28)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(ax, 34);
        ctx.lineTo(ax, h - 24);
        ctx.stroke();

        ctx.fillStyle = '#9aa7b8';
        ctx.font = '500 10px "JetBrains Mono", monospace';
        ctx.fillText(idx === 0 ? 'I₀ (vis+ir)' : 'Iₙ (vis+ir)', ax - 24, h - 8);
      });

      // Top Track: Smooth curved geodesic trajectories & anisotropic 2D Gaussians
      const curX = padX + trackW * tau;
      gaussians.forEach((g) => {
        // Trajectory ribbon
        ctx.strokeStyle = `rgba(${g.col[0]}, ${g.col[1]}, ${g.col[2]}, 0.24)`;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        for (let s = 0; s <= 32; s++) {
          const u = s / 32;
          const px = padX + trackW * u;
          const py = h * (g.y0 * (1 - u) + g.y1 * u + Math.sin(u * Math.PI) * g.amp);
          if (s === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();

        // Gaussian splat at current tau
        const py = h * (g.y0 * (1 - tau) + g.y1 * tau + Math.sin(tau * Math.PI) * g.amp);
        const rot = g.rot0 * (1 - tau) + g.rot1 * tau;
        ctx.save();
        ctx.translate(curX, py);
        ctx.rotate(rot);
        ctx.scale(1, g.ry / g.rx);
        const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, g.rx);
        grad.addColorStop(0, `rgba(${g.col[0]}, ${g.col[1]}, ${g.col[2]}, 0.78)`);
        grad.addColorStop(0.55, `rgba(${g.col[0]}, ${g.col[1]}, ${g.col[2]}, 0.25)`);
        grad.addColorStop(1, `rgba(${g.col[0]}, ${g.col[1]}, ${g.col[2]}, 0)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, g.rx, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = `rgba(${g.col[0]}, ${g.col[1]}, ${g.col[2]}, 0.55)`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(0, 0, g.rx * 0.55, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      });

      // Bottom Track: Conventional Low-FPS Hold (Staircase + Lag Vector)
      const holdY = midY + (h - midY - 28) * 0.56;
      const snappedX = tau < 0.96 ? padX : padX + trackW;
      // Ghost true target outline at curX
      ctx.strokeStyle = 'rgba(117, 179, 156, 0.55)';
      ctx.setLineDash([4, 3]);
      ctx.lineWidth = 1.4;
      ctx.strokeRect(curX - 20, holdY - 14, 40, 28);
      ctx.setLineDash([]);

      // Frozen held box stuck at t0 until tN
      ctx.fillStyle = 'rgba(191, 126, 133, 0.16)';
      ctx.strokeStyle = 'rgba(191, 126, 133, 0.85)';
      ctx.lineWidth = 1.5;
      ctx.fillRect(snappedX - 20, holdY - 14, 40, 28);
      ctx.strokeRect(snappedX - 20, holdY - 14, 40, 28);

      // Lag arrow between frozen box and true position
      if (curX - snappedX > 28) {
        ctx.strokeStyle = 'rgba(199, 146, 111, 0.8)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(snappedX + 22, holdY);
        ctx.lineTo(curX - 22, holdY);
        ctx.stroke();

        const lagPx = Math.round(((curX - snappedX) / trackW) * 100);
        ctx.fillStyle = '#dfb69a';
        ctx.font = '500 10px "JetBrains Mono", monospace';
        ctx.fillText(`Tracking lag: ${lagPx}% interval`, (snappedX + curX) * 0.5 - 52, holdY - 8);
      }

      // Vertical Query Cursor Line
      ctx.strokeStyle = 'rgba(165, 211, 221, 0.78)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(curX, 30);
      ctx.lineTo(curX, h - 22);
      ctx.stroke();

      // Cursor pill
      ctx.fillStyle = 'rgba(14, 23, 35, 0.92)';
      ctx.strokeStyle = 'rgba(118, 178, 191, 0.7)';
      ctx.beginPath();
      ctx.roundRect(curX - 30, 30, 60, 19, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#d8f0f5';
      ctx.font = '600 10px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`τ=${tau.toFixed(2)}`, curX, 43);
      ctx.textAlign = 'left';
    }

    function loop(now) {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      if (playing) {
        tau += dt * speed * dir;
        if (tau >= 1) { tau = 1; dir = -1; }
        if (tau <= 0) { tau = 0; dir = 1; }
        syncReadouts();
      }
      drawTauSim();
      requestAnimationFrame(loop);
    }

    if (slider) {
      slider.addEventListener('input', () => {
        tau = parseFloat(slider.value);
        playing = false;
        if (playBtn) {
          playBtn.classList.remove('active');
          playBtn.textContent = '▶ Play';
        }
        syncReadouts();
      });
    }

    if (playBtn) {
      if (!playing) {
        playBtn.classList.remove('active');
        playBtn.textContent = '▶ Play';
      }
      playBtn.addEventListener('click', () => {
        playing = !playing;
        playBtn.classList.toggle('active', playing);
        playBtn.textContent = playing ? '❚❚ Pause' : '▶ Play';
      });
    }

    speedPills.forEach((btn) => {
      btn.addEventListener('click', () => {
        speedPills.forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        speed = parseFloat(btn.dataset.speed);
      });
    });

    slitPills.forEach((btn) => {
      btn.addEventListener('click', () => {
        slitPills.forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        const sc = btn.dataset.slit;
        fadeSwapImg(slitFullImg, `assets/cmp/${sc}_slit_full.jpg`);
        fadeSwapImg(slitZoomImg, `assets/cmp/${sc}_slit_zoom.jpg`);
        if (slitSceneMeta) slitSceneMeta.textContent = slitMeta[sc];
      });
    });

    syncReadouts();
    requestAnimationFrame(loop);
  }

  /* ------------------------------------------------------------------------
     6. Multi-Scene Qualitative Comparator & 9-Method Optical Loupe
     ------------------------------------------------------------------------ */
  const CMP_SCENES = {
    bus: {
      name: 'M3SVD · Bus (t=334)',
      short: 'M3SVD Bus',
      psnr: { cddfuse: 22.47, emma: 21.02, dcevo: 22.98, univf: 19.72, temcoco: 23.09, ours: 24.30 }
    },
    night: {
      name: 'M3SVD · Night (t=222)',
      short: 'M3SVD Night',
      psnr: { cddfuse: 21.97, emma: 22.62, dcevo: 23.48, univf: 19.62, temcoco: 24.69, ours: 25.17 }
    },
    street: {
      name: 'HDO · Street (t=238)',
      short: 'HDO Street',
      psnr: { cddfuse: 23.27, emma: 22.71, dcevo: 23.80, univf: 21.40, temcoco: 23.47, ours: 26.42 }
    },
    glare: {
      name: 'HDO · Glare (t=63)',
      short: 'HDO Glare',
      psnr: { cddfuse: 23.16, emma: 22.59, dcevo: 24.62, univf: 21.13, temcoco: 24.66, ours: 26.49 }
    }
  };

  const CMP_METHODS = [
    { id: 'ours', label: 'Ours (GaussianFusion)' },
    { id: 'temcoco', label: 'TemCoCo†' },
    { id: 'dcevo', label: 'DCEvo†' },
    { id: 'cddfuse', label: 'CDDFuse' },
    { id: 'emma', label: 'EMMA' },
    { id: 'univf', label: 'UniVF†' },
    { id: 'gt', label: 'Pseudo-GT (V/IR)' },
    { id: 'vis', label: 'Visible Anchors' },
    { id: 'ir', label: 'Infrared Anchors' }
  ];

  function initQualitativeComparator() {
    const scenePills = document.querySelectorAll('#cmp-scene-pills .pill-btn');
    const modePills = document.querySelectorAll('#cmp-mode-pills .pill-btn');
    const resPills = document.querySelectorAll('#cmp-res-pills .pill-btn');
    const mresPills = document.querySelectorAll('#matrix-res-pills .pill-btn');
    const leftSelect = document.getElementById('cmp-left-select');
    const rightSelect = document.getElementById('cmp-right-select');
    const leftImg = document.getElementById('cmp-left-img');
    const rightImg = document.getElementById('cmp-right-img');
    const leftBadge = document.getElementById('cmp-left-badge');
    const rightBadge = document.getElementById('cmp-right-badge');
    const zoomLeft = document.getElementById('cmp-zoom-left');
    const zoomRight = document.getElementById('cmp-zoom-right');
    const zoomLeftTag = document.getElementById('cmp-zoom-left-tag');
    const zoomRightTag = document.getElementById('cmp-zoom-right-tag');
    const deltaBadge = document.getElementById('cmp-delta-badge');
    const sceneTag = document.getElementById('cmp-scene-tag');
    const psnrBars = document.getElementById('cmp-psnr-bars');
    const matrixGrid = document.getElementById('cmp-matrix-grid');
    const cmpPanels = [
      document.getElementById('cmp-panel-duel'),
      document.getElementById('cmp-panel-matrix')
    ];

    if (!leftSelect || !rightSelect) return;

    // Populate selects
    CMP_METHODS.forEach((m) => {
      leftSelect.add(new Option(m.label, m.id));
      rightSelect.add(new Option(m.label, m.id));
    });
    leftSelect.value = 'cddfuse';
    rightSelect.value = 'ours';

    createCurtain(
      document.getElementById('cmp-curtain'),
      document.getElementById('cmp-curtain-overlay'),
      document.getElementById('cmp-curtain-divider'),
      50
    );

    let currentScene = 'bus';
    let currentRes = 'full';
    let matrixRes = 'full';

    function methodName(id) {
      return CMP_METHODS.find((m) => m.id === id)?.label || id;
    }

    function formatTag(sceneId, methodId) {
      const p = CMP_SCENES[sceneId].psnr[methodId];
      return p !== undefined ? `${methodName(methodId)} · ${p.toFixed(2)} dB` : methodName(methodId);
    }

    function renderPsnrBars() {
      if (!psnrBars) return;
      const sc = CMP_SCENES[currentScene];
      if (sceneTag) sceneTag.textContent = sc.short;
      const entries = Object.entries(sc.psnr).sort((a, b) => b[1] - a[1]);
      const minV = 18.0;
      const maxV = 27.2;

      psnrBars.innerHTML = entries
        .map(([id, val]) => {
          const pct = Math.max(8, Math.min(100, ((val - minV) / (maxV - minV)) * 100));
          const isOurs = id === 'ours';
          const shortName = id === 'ours' ? 'Ours' : methodName(id).replace(' (GaussianFusion)', '');
          return `
            <div class="psnr-meter-row">
              <span style="color:${isOurs ? '#a9d5df' : 'var(--text-secondary)'}; font-weight:${isOurs ? 600 : 400};">${shortName}</span>
              <div class="psnr-bar-track">
                <div class="psnr-bar-fill ${isOurs ? 'ours' : ''}" style="width:${pct.toFixed(1)}%"></div>
              </div>
              <span style="font-family:var(--font-mono); text-align:right; color:${isOurs ? '#a9d5df' : 'var(--text-muted)'};">${val.toFixed(2)}</span>
            </div>`;
        })
        .join('');
    }

    function updateDuel() {
      const l = leftSelect.value;
      const r = rightSelect.value;
      const suffix = currentRes === 'full' ? 'full' : 'zoom';
      fadeSwapImg(leftImg, `assets/cmp/${currentScene}_${l}_${suffix}.jpg`, methodName(l));
      fadeSwapImg(rightImg, `assets/cmp/${currentScene}_${r}_${suffix}.jpg`, methodName(r));
      fadeSwapImg(zoomLeft, `assets/cmp/${currentScene}_${l}_zoom.jpg`, methodName(l));
      fadeSwapImg(zoomRight, `assets/cmp/${currentScene}_${r}_zoom.jpg`, methodName(r));

      if (leftBadge) leftBadge.textContent = formatTag(currentScene, l);
      if (rightBadge) rightBadge.textContent = formatTag(currentScene, r);
      if (zoomLeftTag) zoomLeftTag.textContent = methodName(l).replace(' (GaussianFusion)', '');
      if (zoomRightTag) zoomRightTag.textContent = methodName(r).replace(' (GaussianFusion)', '');

      const pL = CMP_SCENES[currentScene].psnr[l];
      const pR = CMP_SCENES[currentScene].psnr[r];
      if (deltaBadge) {
        if (pL !== undefined && pR !== undefined) {
          const d = pR - pL;
          deltaBadge.textContent = `${d >= 0 ? '+' : ''}${d.toFixed(2)} dB (R−L)`;
          deltaBadge.className = `mono-tag ${d >= 0 ? 'sage' : 'rose'}`;
        } else {
          deltaBadge.textContent = 'Visual Reference';
          deltaBadge.className = 'mono-tag';
        }
      }
      renderPsnrBars();
    }

    function renderMatrix() {
      if (!matrixGrid) return;
      matrixGrid.classList.add('is-fading');
      setTimeout(() => {
        const sc = CMP_SCENES[currentScene];
        const order = ['vis', 'ir', 'gt', 'cddfuse', 'emma', 'dcevo', 'univf', 'temcoco', 'ours'];
        matrixGrid.innerHTML = order
          .map((id) => {
            const src = `assets/cmp/${currentScene}_${id}_${matrixRes}.jpg`;
            const psnr = sc.psnr[id];
            const isOurs = id === 'ours';
            return `
              <div class="matrix-card ${isOurs ? 'is-ours' : ''}" data-src="${src}" data-title="${sc.name} — ${methodName(id)}">
                <div class="matrix-img-box">
                  <img src="${src}" alt="${methodName(id)}" loading="lazy" />
                  <div class="matrix-loupe" style="background-image:url('${src}');"></div>
                </div>
                <div class="matrix-meta">
                  <span style="font-weight:${isOurs ? 600 : 500}; color:${isOurs ? '#a9d5df' : 'var(--text-primary)'};">
                    ${methodName(id)}
                  </span>
                  <span class="mono-tag ${isOurs ? 'cyan' : ''}">
                    ${psnr !== undefined ? psnr.toFixed(2) + ' dB' : 'Ref'}
                  </span>
                </div>
              </div>`;
          })
          .join('');

        // Bind optical loupe & click-to-lightbox
        matrixGrid.querySelectorAll('.matrix-card').forEach((card) => {
          const box = card.querySelector('.matrix-img-box');
          const loupe = card.querySelector('.matrix-loupe');
          box.addEventListener('pointermove', (e) => {
            const rect = box.getBoundingClientRect();
            const x = e.clientX - rect.left;
            const y = e.clientY - rect.top;
            const px = (x / rect.width) * 100;
            const py = (y / rect.height) * 100;
            loupe.style.left = `${x}px`;
            loupe.style.top = `${y}px`;
            loupe.style.backgroundSize = `${rect.width * 2.4}px ${rect.height * 2.4}px`;
            loupe.style.backgroundPosition = `${px}% ${py}%`;
            loupe.classList.add('active');
          });
          box.addEventListener('pointerleave', () => loupe.classList.remove('active'));
          card.addEventListener('click', () => {
            openLightbox(card.dataset.src, card.dataset.title, true);
          });
        });

        requestAnimationFrame(() => matrixGrid.classList.remove('is-fading'));
      }, 150);
    }

    scenePills.forEach((btn) => {
      btn.addEventListener('click', () => {
        scenePills.forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        currentScene = btn.dataset.scene;
        updateDuel();
        renderMatrix();
      });
    });

    modePills.forEach((btn) => {
      btn.addEventListener('click', () => {
        modePills.forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        const target = btn.dataset.mode === 'duel' ? 'cmp-panel-duel' : 'cmp-panel-matrix';
        switchTabPanels(cmpPanels, target);
      });
    });

    resPills.forEach((btn) => {
      btn.addEventListener('click', () => {
        resPills.forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        currentRes = btn.dataset.res;
        updateDuel();
      });
    });

    mresPills.forEach((btn) => {
      btn.addEventListener('click', () => {
        mresPills.forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        matrixRes = btn.dataset.mres;
        renderMatrix();
      });
    });

    leftSelect.addEventListener('change', updateDuel);
    rightSelect.addEventListener('change', updateDuel);

    updateDuel();
    renderMatrix();
  }

  /* ------------------------------------------------------------------------
     7. BFEC Cross-Modal Evidence Routing Lab
     ------------------------------------------------------------------------ */
  function initBfecLab() {
    const stepBtns = Array.from(document.querySelectorAll('#bfec-step-list .bfec-step-btn'));
    const anchorPillsWrap = document.getElementById('bfec-anchor-pills');
    const anchorBtns = Array.from(document.querySelectorAll('#bfec-anchor-pills .pill-btn'));
    const baseImg = document.getElementById('bfec-base-img');
    const overlayImg = document.getElementById('bfec-focus-overlay');
    const overlaySlider = document.getElementById('bfec-overlay-slider');
    const overlayVal = document.getElementById('bfec-overlay-val');
    const viewTitle = document.getElementById('bfec-view-title');
    const viewTag = document.getElementById('bfec-view-tag');
    const autoplayBtn = document.getElementById('bfec-autoplay-btn');

    const stages = {
      anchors: {
        title: 'Sparse Dual-Modal Anchors (t₀, tₙ)',
        tag: 'Input Endpoint Frames · 640×480',
        src: 'assets/bfec/bus_vis0.jpg',
        showAnchors: true
      },
      rife: {
        title: 'Frozen RIFE Base Optical Flow Field',
        tag: 'Motion Prior Before Modality Routing',
        src: 'assets/bfec/bus_rife_flow.jpg',
        showAnchors: false
      },
      evis: {
        title: 'Visible Flow Evidence (Degraded in Shadowed Regions)',
        tag: 'Vis. Evidence Map · Low in Dark Cabins',
        src: 'assets/bfec/bus_evis.jpg',
        showAnchors: false
      },
      eir: {
        title: 'Infrared Flow Evidence (High Thermal Saliency)',
        tag: 'IR Evidence Map · Crisp Thermal Wheels & Cabin',
        src: 'assets/bfec/bus_eir.jpg',
        showAnchors: false
      },
      focus: {
        title: 'Hard Argmax Cross-Modal Focus Map (h)',
        tag: 'Discrete Routing · Zero Cross-Band Blur',
        src: 'assets/bfec/bus_focus.jpg',
        showAnchors: false
      },
      fused: {
        title: 'Remixed & Synthesized Fused Output (Î_τ)',
        tag: 'Focus-Remix + CBAM + 2D GS Splat',
        src: 'assets/bfec/bus_fused.jpg',
        showAnchors: false
      }
    };

    let currentAnchorSrc = 'assets/bfec/bus_vis0.jpg';
    let currentStage = 'anchors';
    let tourTimer = null;

    function selectStage(key) {
      currentStage = key;
      const st = stages[key];
      stepBtns.forEach((b) => b.classList.toggle('active', b.dataset.bfec === key));
      if (viewTitle) viewTitle.textContent = st.title;
      if (viewTag) viewTag.textContent = st.tag;
      if (anchorPillsWrap) anchorPillsWrap.style.display = st.showAnchors ? 'inline-flex' : 'none';
      fadeSwapImg(baseImg, st.showAnchors ? currentAnchorSrc : st.src, st.title);
    }

    stepBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        stopTour();
        selectStage(btn.dataset.bfec);
      });
    });

    anchorBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        anchorBtns.forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        currentAnchorSrc = btn.dataset.anchor;
        if (currentStage === 'anchors') fadeSwapImg(baseImg, currentAnchorSrc);
      });
    });

    if (overlaySlider && overlayImg) {
      overlaySlider.addEventListener('input', () => {
        const v = parseFloat(overlaySlider.value);
        overlayImg.style.opacity = v.toFixed(2);
        if (overlayVal) overlayVal.textContent = `${Math.round(v * 100)}%`;
      });
    }

    const keys = Object.keys(stages);
    function stopTour() {
      if (tourTimer) {
        clearInterval(tourTimer);
        tourTimer = null;
        if (autoplayBtn) {
          autoplayBtn.classList.remove('active');
          autoplayBtn.textContent = '▶ Tour Stages';
        }
      }
    }

    if (autoplayBtn) {
      autoplayBtn.addEventListener('click', () => {
        if (tourTimer) {
          stopTour();
          return;
        }
        autoplayBtn.classList.add('active');
        autoplayBtn.textContent = '❚❚ Stop Tour';
        let idx = keys.indexOf(currentStage);
        tourTimer = setInterval(() => {
          idx = (idx + 1) % keys.length;
          selectStage(keys[idx]);
        }, 2100);
      });
    }
  }

  /* ------------------------------------------------------------------------
     8. Ghost-Free Curtain + Interactive Poincare-Ball & FB Geodesic Gate
     ------------------------------------------------------------------------ */
  function initGeometrySection() {
    createCurtain(
      document.getElementById('ghost-curtain'),
      document.getElementById('ghost-curtain-overlay'),
      document.getElementById('ghost-curtain-divider'),
      50
    );

    const diskCanvas = document.getElementById('poincare-disk-canvas');
    const gateCanvas = document.getElementById('poincare-gate-canvas');
    const cfbSlider = document.getElementById('cfb-slider');
    const sepSlider = document.getElementById('sep-slider');
    const cfbVal = document.getElementById('cfb-val');
    const sepVal = document.getElementById('sep-val');
    const regimeTag = document.getElementById('poincare-regime-tag');
    const dispReadout = document.getElementById('poincare-disp-readout');
    const gateReadout = document.getElementById('poincare-gate-readout');

    if (!diskCanvas || !gateCanvas) return;
    const dCtx = diskCanvas.getContext('2d');
    const gCtx = gateCanvas.getContext('2d');

    let cfb = 0.48;
    let sep = 0.68;
    let phase = 0;

    function computeGate(c) {
      if (c <= 0.62) return 1.0;
      if (c >= 0.90) return 0.0;
      return (0.90 - c) / (0.90 - 0.62);
    }

    function drawPoincare() {
      const rect = diskCanvas.getBoundingClientRect();
      if (rect.width <= 0) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = rect.width;
      const h = rect.height;
      if (diskCanvas.width !== Math.floor(w * dpr) || diskCanvas.height !== Math.floor(h * dpr)) {
        diskCanvas.width = Math.floor(w * dpr);
        diskCanvas.height = Math.floor(h * dpr);
      }
      dCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      dCtx.clearRect(0, 0, w, h);

      const cx = w * 0.5;
      const cy = h * 0.52;
      const R = Math.min(w, h) * 0.40;
      const g = computeGate(cfb);

      // Concentric hyperbolic metric rings
      [1.0, 0.72, 0.46, 0.22].forEach((frac, i) => {
        dCtx.beginPath();
        dCtx.arc(cx, cy, R * frac, 0, Math.PI * 2);
        dCtx.fillStyle = i === 0 ? 'rgba(117, 179, 156, 0.07)' : 'transparent';
        if (i === 0) dCtx.fill();
        dCtx.strokeStyle = i === 0 ? 'rgba(118, 178, 191, 0.52)' : 'rgba(176, 198, 220, 0.14)';
        dCtx.setLineDash(i === 0 ? [] : [3, 4]);
        dCtx.lineWidth = i === 0 ? 1.5 : 1;
        dCtx.stroke();
      });
      dCtx.setLineDash([]);

      // Origin 0
      dCtx.fillStyle = '#d6e3f0';
      dCtx.beginPath();
      dCtx.arc(cx, cy, 3.8, 0, Math.PI * 2);
      dCtx.fill();
      dCtx.font = '500 10px "JetBrains Mono", monospace';
      dCtx.fillStyle = '#9aa7b8';
      dCtx.fillText('0', cx - 3, cy + 15);

      // Anchor points p0, pN inside unit ball
      const angleA = -2.35 + Math.sin(phase) * 0.08;
      const angleB = -0.68 + Math.cos(phase * 0.8) * 0.08;
      const rad = 0.25 + sep * 0.58;
      const p0 = { x: cx + Math.cos(angleA) * R * rad, y: cy + Math.sin(angleA) * R * rad };
      const pN = { x: cx + Math.cos(angleB) * R * rad, y: cy + Math.sin(angleB) * R * rad };

      // Euclidean chord (dashed)
      dCtx.strokeStyle = 'rgba(176, 198, 220, 0.24)';
      dCtx.setLineDash([4, 4]);
      dCtx.lineWidth = 1;
      dCtx.beginPath();
      dCtx.moveTo(p0.x, p0.y);
      dCtx.lineTo(pN.x, pN.y);
      dCtx.stroke();
      dCtx.setLineDash([]);

      // Hyperbolic geodesic curve bowing toward origin
      const eucMidX = (p0.x + pN.x) * 0.5;
      const eucMidY = (p0.y + pN.y) * 0.5;
      // Einstein midpoint pulls inward toward origin
      const pull = 0.34 + 0.18 * sep;
      const ctrlX = eucMidX + (cx - eucMidX) * (pull * 1.45);
      const ctrlY = eucMidY + (cy - eucMidY) * (pull * 1.45);
      const midX = 0.25 * p0.x + 0.5 * ctrlX + 0.25 * pN.x;
      const midY = 0.25 * p0.y + 0.5 * ctrlY + 0.25 * pN.y;

      dCtx.strokeStyle = 'rgba(165, 134, 196, 0.85)';
      dCtx.lineWidth = 2;
      dCtx.beginPath();
      dCtx.moveTo(p0.x, p0.y);
      dCtx.quadraticCurveTo(ctrlX, ctrlY, pN.x, pN.y);
      dCtx.stroke();

      // Gated residual vector d_res from origin toward Einstein midpoint
      const dx = midX - cx;
      const dy = midY - cy;
      const resX = cx + dx * g;
      const resY = cy + dy * g;
      const dispPx = (Math.hypot(dx, dy) / R) * 0.35 * g;

      dCtx.strokeStyle = g > 0.02 ? '#bf7e85' : 'rgba(148, 163, 184, 0.35)';
      dCtx.lineWidth = 2.2;
      dCtx.beginPath();
      dCtx.moveTo(cx, cy);
      dCtx.lineTo(resX, resY);
      dCtx.stroke();

      // Points: p0, pN, Einstein p, gated d_res
      const drawDot = (x, y, r, color, label, ox, oy) => {
        dCtx.fillStyle = color;
        dCtx.beginPath();
        dCtx.arc(x, y, r, 0, Math.PI * 2);
        dCtx.fill();
        dCtx.fillStyle = color;
        dCtx.font = '600 10px "JetBrains Mono", monospace';
        dCtx.fillText(label, x + ox, y + oy);
      };
      drawDot(p0.x, p0.y, 5, '#c7926f', 'p₀', -18, -6);
      drawDot(pN.x, pN.y, 5, '#8392be', 'pₙ', 8, -6);

      // Einstein midpoint square
      dCtx.fillStyle = '#a98dc9';
      dCtx.fillRect(midX - 4.5, midY - 4.5, 9, 9);
      dCtx.fillStyle = '#d3c2e6';
      dCtx.fillText('Einstein p', midX - 24, midY - 10);

      // Gated output diamond
      dCtx.save();
      dCtx.translate(resX, resY);
      dCtx.rotate(Math.PI / 4);
      dCtx.fillStyle = g > 0.02 ? '#d98a92' : '#75b39c';
      dCtx.fillRect(-4.5, -4.5, 9, 9);
      dCtx.restore();

      if (dispReadout) dispReadout.textContent = `|d_res| = ${dispPx.toFixed(2)} px`;
    }

    function drawGatePlot() {
      const rect = gateCanvas.getBoundingClientRect();
      if (rect.width <= 0) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = rect.width;
      const h = rect.height;
      if (gateCanvas.width !== Math.floor(w * dpr) || gateCanvas.height !== Math.floor(h * dpr)) {
        gateCanvas.width = Math.floor(w * dpr);
        gateCanvas.height = Math.floor(h * dpr);
      }
      gCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      gCtx.clearRect(0, 0, w, h);

      const pL = 34;
      const pR = 16;
      const pT = 26;
      const pB = 34;
      const plotW = w - pL - pR;
      const plotH = h - pT - pB;

      const xOf = (c) => pL + c * plotW;
      const yOf = (gv) => pT + (1 - gv) * plotH;

      // Regime fills: Active (0..0.62) and Shut (0.90..1.0)
      gCtx.fillStyle = 'rgba(199, 146, 111, 0.11)';
      gCtx.fillRect(xOf(0), pT, xOf(0.62) - xOf(0), plotH);
      gCtx.fillStyle = 'rgba(117, 179, 156, 0.11)';
      gCtx.fillRect(xOf(0.90), pT, xOf(1.0) - xOf(0.90), plotH);

      // Axes
      gCtx.strokeStyle = 'rgba(176, 198, 220, 0.35)';
      gCtx.lineWidth = 1;
      gCtx.beginPath();
      gCtx.moveTo(pL, pT - 6);
      gCtx.lineTo(pL, pT + plotH);
      gCtx.lineTo(w - pR, pT + plotH);
      gCtx.stroke();

      // Dashed threshold lines 0.62 and 0.90
      gCtx.setLineDash([3, 3]);
      gCtx.strokeStyle = 'rgba(176, 198, 220, 0.25)';
      [0.62, 0.90].forEach((th) => {
        gCtx.beginPath();
        gCtx.moveTo(xOf(th), pT);
        gCtx.lineTo(xOf(th), pT + plotH);
        gCtx.stroke();
      });
      gCtx.setLineDash([]);

      // Labels
      gCtx.font = '500 10px "JetBrains Mono", monospace';
      gCtx.fillStyle = '#9aa7b8';
      gCtx.fillText('1', pL - 14, pT + 4);
      gCtx.fillText('0', pL - 14, pT + plotH + 3);
      gCtx.fillText('0.62', xOf(0.62) - 12, pT + plotH + 15);
      gCtx.fillText('0.90', xOf(0.90) - 12, pT + plotH + 15);
      gCtx.fillStyle = '#dfb69a';
      gCtx.fillText('Active', xOf(0.16), pT + plotH * 0.48);
      gCtx.fillText('(Motion)', xOf(0.13), pT + plotH * 0.59);
      gCtx.fillStyle = '#a4d6c2';
      gCtx.fillText('Shut', xOf(0.905), pT + plotH * 0.52);

      // Gate Curve
      gCtx.strokeStyle = '#76b2bf';
      gCtx.lineWidth = 2.4;
      gCtx.beginPath();
      gCtx.moveTo(xOf(0), yOf(1));
      gCtx.lineTo(xOf(0.62), yOf(1));
      gCtx.lineTo(xOf(0.90), yOf(0));
      gCtx.lineTo(xOf(1.0), yOf(0));
      gCtx.stroke();

      // Live point
      const gv = computeGate(cfb);
      const px = xOf(cfb);
      const py = yOf(gv);

      gCtx.strokeStyle = 'rgba(165, 211, 221, 0.45)';
      gCtx.setLineDash([2, 3]);
      gCtx.beginPath();
      gCtx.moveTo(px, pT + plotH);
      gCtx.lineTo(px, py);
      gCtx.stroke();
      gCtx.setLineDash([]);

      gCtx.fillStyle = '#d7eff4';
      gCtx.beginPath();
      gCtx.arc(px, py, 5.5, 0, Math.PI * 2);
      gCtx.fill();
      gCtx.strokeStyle = '#76b2bf';
      gCtx.lineWidth = 2;
      gCtx.stroke();

      if (gateReadout) gateReadout.textContent = `g_fb = ${gv.toFixed(2)}`;
      if (regimeTag) {
        if (cfb <= 0.62) {
          regimeTag.textContent = 'Active Regime · Motion / Occlusion (g_fb = 1.00)';
          regimeTag.className = 'mono-tag amber';
        } else if (cfb < 0.90) {
          regimeTag.textContent = `Geodesic Ramp · Blending (g_fb = ${gv.toFixed(2)})`;
          regimeTag.className = 'mono-tag cyan';
        } else {
          regimeTag.textContent = 'Shut Regime · Clean Static Region (g_fb = 0.00)';
          regimeTag.className = 'mono-tag sage';
        }
      }
    }

    function updateControls() {
      if (cfbVal) cfbVal.textContent = cfb.toFixed(2);
      if (sepVal) sepVal.textContent = sep.toFixed(2);
      drawPoincare();
      drawGatePlot();
    }

    if (cfbSlider) {
      cfbSlider.addEventListener('input', () => {
        cfb = parseFloat(cfbSlider.value);
        updateControls();
      });
    }
    if (sepSlider) {
      sepSlider.addEventListener('input', () => {
        sep = parseFloat(sepSlider.value);
        updateControls();
      });
    }

    function animate() {
      if (!prefersReducedMotion) phase += 0.015;
      drawPoincare();
      drawGatePlot();
      requestAnimationFrame(animate);
    }

    updateControls();
    requestAnimationFrame(animate);
  }

  /* ------------------------------------------------------------------------
     9. Live Faster R-CNN Object Detection Inspector (assets/det/det_data.json)
     ------------------------------------------------------------------------ */
  function initDetectionInspector() {
    const canvas = document.getElementById('det-canvas');
    const stage = document.getElementById('det-canvas-stage');
    const tooltip = document.getElementById('det-tooltip');
    const scenePills = document.querySelectorAll('#det-scene-pills .pill-btn');
    const methodPills = document.querySelectorAll('#det-method-pills .pill-btn');
    const cropToggle = document.getElementById('det-crop-toggle');
    const gtToggle = document.getElementById('det-gt-toggle');
    const predToggle = document.getElementById('det-pred-toggle');
    const confSlider = document.getElementById('det-conf-slider');
    const confVal = document.getElementById('det-conf-val');
    const sceneTitle = document.getElementById('det-scene-title');
    const tauTag = document.getElementById('det-tau-tag');
    const iouVal = document.getElementById('det-iou-val');
    const hitVal = document.getElementById('det-hit-val');
    const summaryTbody = document.querySelector('#det-summary-table tbody');

    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    const CLASS_MAP = {
      1: { name: 'person', color: '#76b2bf' },
      2: { name: 'bike', color: '#75b39c' },
      3: { name: 'car', color: '#c7926f' },
      6: { name: 'bus', color: '#8392be' }
    };

    const METHOD_LABELS = {
      ours: 'Ours (GF)',
      dcevo: 'DCEvo+warp',
      cddfuse: 'CDDFuse+warp',
      emma: 'EMMA+warp',
      low: 'Low-FPS Hold'
    };

    let detData = null;
    let curScene = 'night';
    let curMethod = 'ours';
    let minConf = 0.50;
    let currentImg = null;
    let drawnBoxes = [];
    const imgCache = new Map();

    function boxIoU(a, b) {
      const ix1 = Math.max(a[0], b[0]);
      const iy1 = Math.max(a[1], b[1]);
      const ix2 = Math.min(a[2], b[2]);
      const iy2 = Math.min(a[3], b[3]);
      const iw = Math.max(0, ix2 - ix1);
      const ih = Math.max(0, iy2 - iy1);
      const inter = iw * ih;
      const areaA = Math.max(0, a[2] - a[0]) * Math.max(0, a[3] - a[1]);
      const areaB = Math.max(0, b[2] - b[0]) * Math.max(0, b[3] - b[1]);
      return inter / Math.max(1e-6, areaA + areaB - inter);
    }

    function loadImg(src) {
      return new Promise((resolve) => {
        if (imgCache.has(src)) return resolve(imgCache.get(src));
        const im = new Image();
        im.onload = () => {
          imgCache.set(src, im);
          resolve(im);
        };
        im.onerror = () => resolve(null);
        im.src = src;
      });
    }

    function renderTable() {
      if (!detData || !summaryTbody) return;
      const sc = detData[curScene];
      const order = ['ours', 'dcevo', 'cddfuse', 'emma', 'low'];
      summaryTbody.innerHTML = order
        .map((m) => {
          const st = sc.stats[m];
          const isCur = m === curMethod;
          const isOurs = m === 'ours';
          return `
            <tr class="${isCur ? 'active-row' : ''} ${isOurs ? 'ours-row' : ''}" data-row-method="${m}" style="cursor:pointer;">
              <td>${METHOD_LABELS[m]}</td>
              <td style="font-family:var(--font-mono);">${st.iou.toFixed(3)}</td>
              <td style="font-family:var(--font-mono); color:${st.hit === st.ng ? '#a4d6c2' : '#dba8ae'};">${st.hit} / ${st.ng}</td>
            </tr>`;
        })
        .join('');

      summaryTbody.querySelectorAll('tr').forEach((tr) => {
        tr.addEventListener('click', () => {
          curMethod = tr.dataset.rowMethod;
          methodPills.forEach((b) => b.classList.toggle('active', b.dataset.detMethod === curMethod));
          renderScene(true);
        });
      });
    }

    function drawCanvas() {
      if (!detData || !currentImg) return;
      const sc = detData[curScene];
      const preds = (sc.preds[curMethod] || []).filter((p) => p[1] >= minConf);
      const gts = sc.gts || [];
      const useCrop = cropToggle && cropToggle.checked;

      const [cx1, cy1, cx2, cy2] = useCrop ? sc.crop : [0, 0, 640, 480];
      const cw = cx2 - cx1;
      const ch = cy2 - cy1;

      const W = 640;
      const H = 480;
      canvas.width = W;
      canvas.height = H;
      ctx.clearRect(0, 0, W, H);
      ctx.drawImage(currentImg, cx1, cy1, cw, ch, 0, 0, W, H);

      const mapX = (x) => ((x - cx1) / cw) * W;
      const mapY = (y) => ((y - cy1) / ch) * H;
      const mapW = (w) => (w / cw) * W;
      const mapH = (h) => (h / ch) * H;

      drawnBoxes = [];

      // Draw predicted boxes
      if (!predToggle || predToggle.checked) {
        preds.forEach(([clsId, score, bb]) => {
          const meta = CLASS_MAP[clsId] || { name: `cls${clsId}`, color: '#9aa7b8' };
          const x = mapX(bb[0]);
          const y = mapY(bb[1]);
          const bw = mapW(bb[2] - bb[0]);
          const bh = mapH(bb[3] - bb[1]);

          // Best GT IoU match
          let bestIoU = 0;
          gts.forEach(([gCls, , gBb]) => {
            if (gCls === clsId) bestIoU = Math.max(bestIoU, boxIoU(bb, gBb));
          });

          ctx.strokeStyle = meta.color;
          ctx.lineWidth = 2.2;
          ctx.strokeRect(x, y, bw, bh);
          ctx.fillStyle = `${meta.color}1c`;
          ctx.fillRect(x, y, bw, bh);

          // Crisp label pill clamped inside canvas bounds
          const txt = `${meta.name} ${score.toFixed(2)}`;
          ctx.font = '600 11px "JetBrains Mono", monospace';
          const tw = ctx.measureText(txt).width + 10;
          const lx = Math.min(W - tw - 2, Math.max(2, x));
          const ly = Math.max(16, y);
          ctx.fillStyle = 'rgba(8, 12, 19, 0.84)';
          ctx.fillRect(lx, ly - 16, tw, 16);
          ctx.fillStyle = meta.color;
          ctx.fillText(txt, lx + 5, ly - 4);

          drawnBoxes.push({
            x, y, w: bw, h: bh,
            info: `${meta.name.toUpperCase()} · conf ${score.toFixed(3)}${bestIoU > 0 ? ` · GT IoU ${bestIoU.toFixed(2)}` : ''}`
          });
        });
      }

      // Highlight missed pseudo-GT boxes (IoU < 0.5 with all preds)
      if (!gtToggle || gtToggle.checked) {
        gts.forEach(([clsId, , gBb]) => {
          let matched = false;
          for (const [pCls, , pBb] of preds) {
            if (pCls === clsId && boxIoU(gBb, pBb) >= 0.5) {
              matched = true;
              break;
            }
          }
          if (!matched) {
            const x = mapX(gBb[0]);
            const y = mapY(gBb[1]);
            const bw = mapW(gBb[2] - gBb[0]);
            const bh = mapH(gBb[3] - gBb[1]);

            ctx.save();
            ctx.setLineDash([6, 4]);
            ctx.strokeStyle = '#e6c36a';
            ctx.lineWidth = 2.4;
            ctx.strokeRect(x, y, bw, bh);
            ctx.fillStyle = 'rgba(230, 195, 106, 0.14)';
            ctx.fillRect(x, y, bw, bh);
            ctx.restore();

            ctx.font = '600 11px "JetBrains Mono", monospace';
            const mlx = Math.min(W - 58, Math.max(2, x));
            ctx.fillStyle = 'rgba(24, 18, 8, 0.88)';
            ctx.fillRect(mlx, Math.max(16, y) - 16, 56, 16);
            ctx.fillStyle = '#f2d482';
            ctx.fillText('missed', mlx + 5, Math.max(16, y) - 4);

            drawnBoxes.push({
              x, y, w: bw, h: bh,
              info: `MISSED PSEUDO-GT (${(CLASS_MAP[clsId]?.name || 'obj').toUpperCase()})`
            });
          }
        });
      }

      // HUD badge on canvas bottom-right
      const st = sc.stats[curMethod];
      const hud = `${METHOD_LABELS[curMethod]} · IoU ${st.iou.toFixed(2)} (${st.hit}/${st.ng})`;
      ctx.font = '600 12px "JetBrains Mono", monospace';
      const hw = ctx.measureText(hud).width + 20;
      ctx.fillStyle = 'rgba(8, 12, 19, 0.82)';
      ctx.strokeStyle = curMethod === 'ours' ? 'rgba(118, 178, 191, 0.65)' : 'rgba(176, 198, 220, 0.25)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(W - hw - 12, H - 34, hw, 24, 7);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = curMethod === 'ours' ? '#b3dfe8' : '#d5dfe9';
      ctx.fillText(hud, W - hw - 2, H - 18);
    }

    async function renderScene(withFade = false) {
      if (!detData) return;
      const sc = detData[curScene];
      const st = sc.stats[curMethod];
      if (sceneTitle) sceneTitle.textContent = sc.label;
      if (tauTag) tauTag.textContent = sc.tau;
      if (iouVal) iouVal.textContent = st.iou.toFixed(3);
      if (hitVal) {
        hitVal.textContent = `${st.hit} / ${st.ng}`;
        hitVal.className = `kpi-val ${st.hit === st.ng ? 'sage' : 'amber'}`;
      }
      renderTable();

      const src = `assets/det/${curScene}_${curMethod}.jpg`;
      if (withFade) canvas.style.opacity = '0.18';
      currentImg = await loadImg(src);
      drawCanvas();
      if (withFade) {
        requestAnimationFrame(() => { canvas.style.opacity = '1'; });
      }
    }

    scenePills.forEach((btn) => {
      btn.addEventListener('click', () => {
        scenePills.forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        curScene = btn.dataset.detScene;
        renderScene(true);
      });
    });

    methodPills.forEach((btn) => {
      btn.addEventListener('click', () => {
        methodPills.forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        curMethod = btn.dataset.detMethod;
        renderScene(true);
      });
    });

    [cropToggle, gtToggle, predToggle].forEach((el) => {
      if (el) el.addEventListener('change', drawCanvas);
    });

    if (confSlider) {
      confSlider.addEventListener('input', () => {
        minConf = parseFloat(confSlider.value);
        if (confVal) confVal.textContent = minConf.toFixed(2);
        drawCanvas();
      });
    }

    if (stage && tooltip) {
      stage.addEventListener('pointermove', (e) => {
        const rect = canvas.getBoundingClientRect();
        const mx = ((e.clientX - rect.left) / rect.width) * 640;
        const my = ((e.clientY - rect.top) / rect.height) * 480;
        let hit = null;
        for (let i = drawnBoxes.length - 1; i >= 0; i--) {
          const b = drawnBoxes[i];
          if (mx >= b.x && mx <= b.x + b.w && my >= b.y && my <= b.y + b.h) {
            hit = b;
            break;
          }
        }
        if (hit) {
          tooltip.textContent = hit.info;
          tooltip.style.left = `${e.clientX - rect.left}px`;
          tooltip.style.top = `${e.clientY - rect.top}px`;
          tooltip.style.opacity = '1';
        } else {
          tooltip.style.opacity = '0';
        }
      });
      stage.addEventListener('pointerleave', () => { tooltip.style.opacity = '0'; });
    }

    fetch('assets/det/det_data.json')
      .then((r) => r.json())
      .then((data) => {
        detData = data;
        renderScene(false);
      })
      .catch(() => {
        showToast('Could not load det_data.json (serve via HTTP for live JSON)');
      });
  }

  /* ------------------------------------------------------------------------
     10. Interactive Quantitative Analytics SVG Charts
     ------------------------------------------------------------------------ */
  function initAnalyticsCharts() {
    const tabBtns = document.querySelectorAll('#chart-tab-pills .pill-btn');
    const subsetWrap = document.getElementById('stability-subset-pills');
    const subsetBtns = document.querySelectorAll('#stability-subset-pills .pill-btn');
    const panels = [
      document.getElementById('chart-panel-stability'),
      document.getElementById('chart-panel-detection-ap'),
      document.getElementById('chart-panel-per-scene'),
      document.getElementById('chart-panel-zeroshot-sub')
    ];

    const TAUS = ['1/8', '2/8', '3/8', '4/8', '5/8', '6/8', '7/8'];

    // Data from fig_downstream_stability.jpg (b) — 30-Clip Multi-tau Stability
    const STABILITY_SERIES = [
      {
        name: 'Ours (32.55 dB)',
        color: '#76b2bf',
        full: [34.86, 32.18, 31.42, 31.12, 31.38, 32.16, 35.06],
        motion: [32.20, 30.00, 29.26, 28.98, 29.24, 29.95, 32.42]
      },
      {
        name: 'CDDFuse+lsq (27.11 dB)',
        color: '#c7926f',
        full: [27.54, 27.15, 26.86, 26.78, 26.86, 27.04, 27.52],
        motion: [26.25, 25.88, 25.60, 25.54, 25.62, 25.82, 26.30]
      },
      {
        name: 'TemCoCo†+lsq (26.77 dB)',
        color: '#75b39c',
        full: [27.10, 26.82, 26.64, 26.58, 26.64, 26.80, 27.08],
        motion: [25.92, 25.68, 25.48, 25.42, 25.48, 25.65, 26.02]
      },
      {
        name: 'EMMA+lsq (26.72 dB)',
        color: '#9b8ec4',
        full: [27.08, 26.76, 26.58, 26.50, 26.58, 26.75, 27.04],
        motion: [25.88, 25.62, 25.44, 25.38, 25.45, 25.60, 25.98]
      }
    ];

    // Data from fig_downstream_stability.jpg (a-1) & (a-2)
    const DET_AP = [
      { name: 'Low-FPS', map50: 65.0, map75: 49.1, color: '#bf7e85' },
      { name: 'EMMA', map50: 58.0, map75: 40.2, color: '#9b8ec4' },
      { name: 'CDDFuse', map50: 61.8, map75: 45.8, color: '#c7926f' },
      { name: 'DCEvo', map50: 66.0, map75: 53.3, color: '#8392be' },
      { name: 'Ours', map50: 68.5, map75: 59.5, color: '#76b2bf' }
    ];

    const BOX_IOU_SERIES = [
      { name: 'Ours', color: '#76b2bf', vals: [0.899, 0.888, 0.876, 0.880, 0.874, 0.883, 0.897] },
      { name: 'DCEvo+warp', color: '#8392be', vals: [0.865, 0.866, 0.860, 0.852, 0.852, 0.859, 0.866] },
      { name: 'CDDFuse+warp', color: '#c7926f', vals: [0.866, 0.858, 0.850, 0.849, 0.849, 0.853, 0.862] },
      { name: 'EMMA+warp', color: '#9b8ec4', vals: [0.858, 0.854, 0.850, 0.848, 0.843, 0.852, 0.852] },
      { name: 'Low-FPS (Hold)', color: '#bf7e85', vals: [0.897, 0.871, 0.848, 0.830, 0.826, 0.816, 0.810], dashed: true }
    ];

    let stabilitySubset = 'both';

    function renderStabilityChart() {
      const svg = document.getElementById('svg-stability');
      const tip = document.getElementById('tooltip-stability');
      const legend = document.getElementById('legend-stability');
      if (!svg) return;

      const W = 920;
      const H = 350;
      const pL = 58;
      const pR = 28;
      const pT = 26;
      const pB = 42;
      const plotW = W - pL - pR;
      const plotH = H - pT - pB;
      const minY = 24.5;
      const maxY = 36.0;

      const xOf = (i) => pL + (i / (TAUS.length - 1)) * plotW;
      const yOf = (v) => pT + ((maxY - v) / (maxY - minY)) * plotH;

      let out = `<svg viewBox="0 0 ${W} ${H}" width="100%" height="100%">`;
      // Grid lines
      [25, 27.5, 30, 32.5, 35].forEach((val) => {
        const y = yOf(val);
        out += `<line x1="${pL}" y1="${y}" x2="${W - pR}" y2="${y}" stroke="rgba(176,198,220,0.09)" />`;
        out += `<text x="${pL - 10}" y="${y + 4}" text-anchor="end" fill="#7d8b9e" font-size="11" font-family="JetBrains Mono">${val.toFixed(1)}</text>`;
      });

      // X axis labels
      TAUS.forEach((lbl, i) => {
        const x = xOf(i);
        out += `<line x1="${x}" y1="${pT}" x2="${x}" y2="${H - pB}" stroke="rgba(176,198,220,0.05)" />`;
        out += `<text x="${x}" y="${H - 14}" text-anchor="middle" fill="#9aa7b8" font-size="11" font-family="JetBrains Mono">τ=${lbl}</text>`;
      });

      // Y axis unit
      out += `<text x="16" y="${pT + plotH / 2}" transform="rotate(-90 16 ${pT + plotH / 2})" text-anchor="middle" fill="#7d8b9e" font-size="11" font-family="JetBrains Mono">PSNR (dB)</text>`;

      // Area under Ours Full curve
      if (stabilitySubset !== 'motion') {
        const ours = STABILITY_SERIES[0].full;
        const areaPts = ours.map((v, i) => `${xOf(i)},${yOf(v)}`).join(' ') + ` ${xOf(TAUS.length - 1)},${H - pB} ${xOf(0)},${H - pB}`;
        out += `<defs><linearGradient id="oursArea" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#76b2bf" stop-opacity="0.22"/><stop offset="100%" stop-color="#76b2bf" stop-opacity="0"/></linearGradient></defs>`;
        out += `<polygon points="${areaPts}" fill="url(#oursArea)" />`;
      }

      // Draw series lines
      STABILITY_SERIES.forEach((s) => {
        if (stabilitySubset === 'both' || stabilitySubset === 'full') {
          const d = s.full.map((v, i) => `${i === 0 ? 'M' : 'L'}${xOf(i).toFixed(1)},${yOf(v).toFixed(1)}`).join(' ');
          out += `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="${s.name.startsWith('Ours') ? 3 : 2}" />`;
          s.full.forEach((v, i) => {
            out += `<circle cx="${xOf(i)}" cy="${yOf(v)}" r="${s.name.startsWith('Ours') ? 4.5 : 3.2}" fill="${s.color}" stroke="#090d14" stroke-width="1.5" />`;
          });
        }
        if (stabilitySubset === 'both' || stabilitySubset === 'motion') {
          const d = s.motion.map((v, i) => `${i === 0 ? 'M' : 'L'}${xOf(i).toFixed(1)},${yOf(v).toFixed(1)}`).join(' ');
          out += `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="1.7" stroke-dasharray="6 4" opacity="0.72" />`;
        }
      });

      // Interactive hover guide & zones
      out += `<line id="stab-crosshair" x1="0" y1="${pT}" x2="0" y2="${H - pB}" stroke="rgba(165,211,221,0.45)" stroke-dasharray="3 3" opacity="0" />`;
      TAUS.forEach((_, i) => {
        const bw = plotW / TAUS.length;
        const bx = xOf(i) - bw / 2;
        out += `<rect class="stab-hit" data-idx="${i}" x="${Math.max(pL, bx)}" y="${pT}" width="${bw}" height="${plotH}" fill="transparent" style="cursor:crosshair;" />`;
      });

      out += '</svg>';
      svg.outerHTML = out.replace('<svg ', '<svg class="chart-svg" id="svg-stability" ');

      const newSvg = document.getElementById('svg-stability');
      const crosshair = newSvg.querySelector('#stab-crosshair');
      newSvg.querySelectorAll('.stab-hit').forEach((rectEl) => {
        rectEl.addEventListener('pointerenter', () => {
          const idx = parseInt(rectEl.dataset.idx, 10);
          const cx = xOf(idx);
          crosshair.setAttribute('x1', cx);
          crosshair.setAttribute('x2', cx);
          crosshair.setAttribute('opacity', '1');

          const rows = STABILITY_SERIES.map((s) => {
            const val = stabilitySubset === 'motion' ? s.motion[idx] : s.full[idx];
            const extra = stabilitySubset === 'both' ? ` <span style="color:#697689;">(${s.motion[idx].toFixed(2)})</span>` : '';
            return `<div style="display:flex;justify-content:space-between;gap:12px;"><span style="color:${s.color};">${s.name.split(' ')[0]}</span><span>${val.toFixed(2)} dB${extra}</span></div>`;
          }).join('');
          tip.innerHTML = `<div style="margin-bottom:5px;color:#d6e3f0;font-weight:600;">Query τ = ${TAUS[idx]}</div>${rows}`;
          const svgRect = newSvg.getBoundingClientRect();
          const leftPx = (cx / W) * svgRect.width;
          tip.style.left = `${Math.min(svgRect.width - 210, Math.max(12, leftPx + 14))}px`;
          tip.style.top = '28px';
          tip.style.opacity = '1';
        });
      });
      newSvg.addEventListener('pointerleave', () => {
        crosshair.setAttribute('opacity', '0');
        tip.style.opacity = '0';
      });

      if (legend) {
        legend.innerHTML =
          STABILITY_SERIES.map(
            (s) => `<span class="legend-item"><span class="legend-swatch" style="background:${s.color};"></span>${s.name}</span>`
          ).join('') +
          `<span class="legend-item" style="margin-left:auto; font-family:var(--font-mono); font-size:0.74rem; color:#9aa7b8;">Solid: Full Frame · Dashed: Top-30% Motion · Flicker D₂: Ours 0.0143 vs. 0.0151–0.0152</span>`;
      }
    }

    function renderDetectionApCharts() {
      // Bar chart: M3SVD Detection AP
      const svgBar = document.getElementById('svg-det-ap');
      const tipBar = document.getElementById('tooltip-det-ap');
      if (svgBar) {
        const W = 480;
        const H = 330;
        const pL = 46;
        const pR = 16;
        const pT = 24;
        const pB = 46;
        const plotW = W - pL - pR;
        const plotH = H - pT - pB;
        const minY = 30;
        const maxY = 76;
        const yOf = (v) => pT + ((maxY - v) / (maxY - minY)) * plotH;

        let out = `<svg class="chart-svg" id="svg-det-ap" viewBox="0 0 ${W} ${H}">`;
        [35, 45, 55, 65, 75].forEach((v) => {
          const y = yOf(v);
          out += `<line x1="${pL}" y1="${y}" x2="${W - pR}" y2="${y}" stroke="rgba(176,198,220,0.09)" />`;
          out += `<text x="${pL - 8}" y="${y + 4}" text-anchor="end" fill="#7d8b9e" font-size="10.5" font-family="JetBrains Mono">${v}%</text>`;
        });

        const groupW = plotW / DET_AP.length;
        DET_AP.forEach((d, i) => {
          const gx = pL + i * groupW + groupW * 0.14;
          const bw = groupW * 0.33;
          const y50 = yOf(d.map50);
          const y75 = yOf(d.map75);

          out += `<rect class="ap-bar" data-idx="${i}" x="${gx}" y="${y50}" width="${bw}" height="${H - pB - y50}" rx="4" fill="${d.color}" opacity="0.52" style="cursor:pointer;" />`;
          out += `<rect class="ap-bar" data-idx="${i}" x="${gx + bw + 4}" y="${y75}" width="${bw}" height="${H - pB - y75}" rx="4" fill="${d.color}" opacity="0.95" style="cursor:pointer;" />`;
          out += `<text x="${gx + bw / 2}" y="${y50 - 5}" text-anchor="middle" fill="#b4c0cf" font-size="9.5" font-family="JetBrains Mono">${d.map50.toFixed(1)}</text>`;
          out += `<text x="${gx + bw * 1.5 + 4}" y="${y75 - 5}" text-anchor="middle" fill="#e6ecf3" font-size="9.5" font-weight="600" font-family="JetBrains Mono">${d.map75.toFixed(1)}</text>`;
          out += `<text x="${gx + bw + 2}" y="${H - 18}" text-anchor="middle" fill="${d.name === 'Ours' ? '#a9d5df' : '#9aa7b8'}" font-size="10.5" font-weight="${d.name === 'Ours' ? 600 : 400}" font-family="JetBrains Mono">${d.name}</text>`;
        });

        out += `<text x="${pL}" y="${H - 2}" fill="#7d8b9e" font-size="10" font-family="JetBrains Mono">Translucent bar: mAP₅₀ · Solid bar: strict mAP₇₅</text>`;
        out += '</svg>';
        svgBar.outerHTML = out;

        const newBar = document.getElementById('svg-det-ap');
        newBar.querySelectorAll('.ap-bar').forEach((el) => {
          el.addEventListener('pointerenter', (e) => {
            const d = DET_AP[parseInt(el.dataset.idx, 10)];
            tipBar.innerHTML = `<div style="color:${d.color};font-weight:600;margin-bottom:4px;">${d.name}</div><div>mAP₅₀: ${d.map50.toFixed(1)}%</div><div>mAP₇₅: ${d.map75.toFixed(1)}%</div>`;
            const r = newBar.getBoundingClientRect();
            tipBar.style.left = `${Math.min(r.width - 150, Math.max(10, e.clientX - r.left + 10))}px`;
            tipBar.style.top = '18px';
            tipBar.style.opacity = '1';
          });
          el.addEventListener('pointerleave', () => { tipBar.style.opacity = '0'; });
        });
      }

      // Line chart: Box Localization IoU vs tau
      const svgIou = document.getElementById('svg-box-iou');
      const tipIou = document.getElementById('tooltip-box-iou');
      if (svgIou) {
        const W = 480;
        const H = 330;
        const pL = 50;
        const pR = 16;
        const pT = 24;
        const pB = 46;
        const plotW = W - pL - pR;
        const plotH = H - pT - pB;
        const minY = 0.80;
        const maxY = 0.91;
        const xOf = (i) => pL + (i / (TAUS.length - 1)) * plotW;
        const yOf = (v) => pT + ((maxY - v) / (maxY - minY)) * plotH;

        let out = `<svg class="chart-svg" id="svg-box-iou" viewBox="0 0 ${W} ${H}">`;
        [0.80, 0.82, 0.84, 0.86, 0.88, 0.90].forEach((v) => {
          const y = yOf(v);
          out += `<line x1="${pL}" y1="${y}" x2="${W - pR}" y2="${y}" stroke="rgba(176,198,220,0.09)" />`;
          out += `<text x="${pL - 8}" y="${y + 4}" text-anchor="end" fill="#7d8b9e" font-size="10.5" font-family="JetBrains Mono">${v.toFixed(2)}</text>`;
        });
        TAUS.forEach((lbl, i) => {
          out += `<text x="${xOf(i)}" y="${H - 18}" text-anchor="middle" fill="#9aa7b8" font-size="10.5" font-family="JetBrains Mono">${lbl}</text>`;
        });

        BOX_IOU_SERIES.forEach((s) => {
          const d = s.vals.map((v, i) => `${i === 0 ? 'M' : 'L'}${xOf(i).toFixed(1)},${yOf(v).toFixed(1)}`).join(' ');
          out += `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="${s.name === 'Ours' ? 2.8 : 1.8}" ${s.dashed ? 'stroke-dasharray="4 4"' : ''} />`;
          s.vals.forEach((v, i) => {
            out += `<circle cx="${xOf(i)}" cy="${yOf(v)}" r="${s.name === 'Ours' ? 4 : 2.8}" fill="${s.color}" />`;
          });
        });

        TAUS.forEach((_, i) => {
          const bw = plotW / TAUS.length;
          out += `<rect class="iou-hit" data-idx="${i}" x="${Math.max(pL, xOf(i) - bw / 2)}" y="${pT}" width="${bw}" height="${plotH}" fill="transparent" style="cursor:crosshair;" />`;
        });
        out += '</svg>';
        svgIou.outerHTML = out;

        const newIou = document.getElementById('svg-box-iou');
        newIou.querySelectorAll('.iou-hit').forEach((el) => {
          el.addEventListener('pointerenter', () => {
            const idx = parseInt(el.dataset.idx, 10);
            const rows = BOX_IOU_SERIES.map(
              (s) => `<div style="display:flex;justify-content:space-between;gap:10px;"><span style="color:${s.color};">${s.name}</span><span>${s.vals[idx].toFixed(3)}</span></div>`
            ).join('');
            tipIou.innerHTML = `<div style="font-weight:600;margin-bottom:4px;">Query τ = ${TAUS[idx]}</div>${rows}`;
            const r = newIou.getBoundingClientRect();
            const lx = (xOf(idx) / W) * r.width;
            tipIou.style.left = `${Math.min(r.width - 180, Math.max(8, lx + 10))}px`;
            tipIou.style.top = '16px';
            tipIou.style.opacity = '1';
          });
        });
        newIou.addEventListener('pointerleave', () => { tipIou.style.opacity = '0'; });
      }
    }

    function renderPerSceneChart() {
      const svg = document.getElementById('svg-per-scene');
      const tip = document.getElementById('tooltip-per-scene');
      const legend = document.getElementById('legend-per-scene');
      if (!svg) return;

      const sceneKeys = ['bus', 'night', 'street', 'glare'];
      const methods = [
        { id: 'univf', name: 'UniVF†', color: '#6b7a8f' },
        { id: 'emma', name: 'EMMA', color: '#9b8ec4' },
        { id: 'cddfuse', name: 'CDDFuse', color: '#c7926f' },
        { id: 'dcevo', name: 'DCEvo†', color: '#8392be' },
        { id: 'temcoco', name: 'TemCoCo†', color: '#75b39c' },
        { id: 'ours', name: 'Ours', color: '#76b2bf' }
      ];

      const W = 920;
      const H = 340;
      const pL = 58;
      const pR = 24;
      const pT = 26;
      const pB = 46;
      const plotW = W - pL - pR;
      const plotH = H - pT - pB;
      const minY = 18;
      const maxY = 27.5;
      const yOf = (v) => pT + ((maxY - v) / (maxY - minY)) * plotH;

      let out = `<svg class="chart-svg" id="svg-per-scene" viewBox="0 0 ${W} ${H}">`;
      [18, 20, 22, 24, 26].forEach((v) => {
        const y = yOf(v);
        out += `<line x1="${pL}" y1="${y}" x2="${W - pR}" y2="${y}" stroke="rgba(176,198,220,0.09)" />`;
        out += `<text x="${pL - 10}" y="${y + 4}" text-anchor="end" fill="#7d8b9e" font-size="11" font-family="JetBrains Mono">${v} dB</text>`;
      });

      const groupW = plotW / sceneKeys.length;
      sceneKeys.forEach((sk, gi) => {
        const sc = CMP_SCENES[sk];
        const gx = pL + gi * groupW + 18;
        const innerW = groupW - 36;
        const bw = innerW / methods.length - 4;
        methods.forEach((m, mi) => {
          const val = sc.psnr[m.id];
          const x = gx + mi * (bw + 4);
          const y = yOf(val);
          const isOurs = m.id === 'ours';
          out += `<rect class="ps-bar" data-sc="${sk}" data-m="${m.id}" x="${x}" y="${y}" width="${bw}" height="${H - pB - y}" rx="4" fill="${m.color}" opacity="${isOurs ? 0.96 : 0.65}" style="cursor:pointer;" />`;
          if (isOurs) {
            out += `<text x="${x + bw / 2}" y="${y - 6}" text-anchor="middle" fill="#b3dfe8" font-size="10.5" font-weight="600" font-family="JetBrains Mono">${val.toFixed(2)}</text>`;
          }
        });
        out += `<text x="${gx + innerW / 2}" y="${H - 16}" text-anchor="middle" fill="#c7d3e0" font-size="11.5" font-family="JetBrains Mono">${sc.name}</text>`;
      });

      out += '</svg>';
      svg.outerHTML = out;

      const newSvg = document.getElementById('svg-per-scene');
      newSvg.querySelectorAll('.ps-bar').forEach((el) => {
        el.addEventListener('pointerenter', (e) => {
          const sc = CMP_SCENES[el.dataset.sc];
          const m = methods.find((x) => x.id === el.dataset.m);
          const v = sc.psnr[m.id];
          const gap = sc.psnr.ours - v;
          tip.innerHTML = `<div style="font-weight:600;color:${m.color};margin-bottom:3px;">${sc.short} · ${m.name}</div><div>PSNR: ${v.toFixed(2)} dB</div>${m.id !== 'ours' ? `<div style="color:#a4d6c2;">Ours leads by +${gap.toFixed(2)} dB</div>` : '<div style="color:#a9d5df;">Best across all scenes</div>'}`;
          const r = newSvg.getBoundingClientRect();
          tip.style.left = `${Math.min(r.width - 210, Math.max(12, e.clientX - r.left + 12))}px`;
          tip.style.top = '22px';
          tip.style.opacity = '1';
        });
        el.addEventListener('pointerleave', () => { tip.style.opacity = '0'; });
      });

      if (legend) {
        legend.innerHTML = methods
          .map((m) => `<span class="legend-item"><span class="legend-swatch" style="background:${m.color};height:8px;width:8px;border-radius:3px;"></span>${m.name}</span>`)
          .join('');
      }
    }

    function renderZeroshotSubChart() {
      const svg = document.getElementById('svg-zeroshot-sub');
      const tip = document.getElementById('tooltip-zeroshot-sub');
      const legend = document.getElementById('legend-zeroshot-sub');
      if (!svg) return;

      const groups = [
        { key: 'overall', label: 'Overall (65p)', vals: { cdd: 26.48, emma: 25.84, dcevo_ep: 24.69, univf: 22.08, tc: 25.29, dcevo_t: 26.30, ours: 31.02 } },
        { key: 'aerial',  label: 'Aerial (25p)',  vals: { cdd: 28.09, emma: 27.31, dcevo_ep: 25.54, univf: 22.07, tc: 25.68, dcevo_t: 25.80, ours: 35.98 } },
        { key: 'ground',  label: 'Ground (40p)',  vals: { cdd: 25.47, emma: 24.92, dcevo_ep: 24.17, univf: 22.09, tc: 25.04, dcevo_t: 26.62, ours: 27.92 } },
        { key: 'ped',     label: 'Pedestrian',    vals: { cdd: 28.31, emma: 26.56, dcevo_ep: 27.44, univf: 25.86, tc: 24.81, dcevo_t: 29.49, ours: 33.00 } },
        { key: 'veh',     label: 'Vehicle',       vals: { cdd: 25.45, emma: 25.54, dcevo_ep: 22.96, univf: 19.35, tc: 25.45, dcevo_t: 24.39, ours: 30.52 } },
        { key: 'animal',  label: 'Animal (Unseen)', vals: { cdd: 26.11, emma: 25.48, dcevo_ep: 24.51, univf: 22.51, tc: 25.60, dcevo_t: 25.90, ours: 29.38 } }
      ];
      const methods = [
        { id: 'univf', name: 'UniVF†', color: '#6b7a8f' },
        { id: 'dcevo_ep', name: 'DCEvo(ep)+lsq', color: '#8392be' },
        { id: 'tc', name: 'TemCoCo†+lsq', color: '#75b39c' },
        { id: 'emma', name: 'EMMA+lsq', color: '#9b8ec4' },
        { id: 'cdd', name: 'CDDFuse+lsq', color: '#c7926f' },
        { id: 'dcevo_t', name: 'DCEvo†+lsq (τ)', color: '#a5b4cc' },
        { id: 'ours', name: 'Ours (No τ)', color: '#76b2bf' }
      ];

      const W = 940;
      const H = 340;
      const pL = 58;
      const pR = 20;
      const pT = 26;
      const pB = 46;
      const plotW = W - pL - pR;
      const plotH = H - pT - pB;
      const minY = 18;
      const maxY = 38;
      const yOf = (v) => pT + ((maxY - v) / (maxY - minY)) * plotH;

      let out = `<svg class="chart-svg" id="svg-zeroshot-sub" viewBox="0 0 ${W} ${H}">`;
      [20, 24, 28, 32, 36].forEach((v) => {
        const y = yOf(v);
        out += `<line x1="${pL}" y1="${y}" x2="${W - pR}" y2="${y}" stroke="rgba(176,198,220,0.09)" />`;
        out += `<text x="${pL - 10}" y="${y + 4}" text-anchor="end" fill="#7d8b9e" font-size="11" font-family="JetBrains Mono">${v} dB</text>`;
      });

      const groupW = plotW / groups.length;
      groups.forEach((g, gi) => {
        const gx = pL + gi * groupW + 10;
        const innerW = groupW - 20;
        const bw = innerW / methods.length - 2.5;
        methods.forEach((m, mi) => {
          const val = g.vals[m.id];
          const x = gx + mi * (bw + 2.5);
          const y = yOf(val);
          const isOurs = m.id === 'ours';
          out += `<rect class="zs-bar" data-gi="${gi}" data-m="${m.id}" x="${x}" y="${y}" width="${bw}" height="${H - pB - y}" rx="3" fill="${m.color}" opacity="${isOurs ? 0.96 : 0.62}" style="cursor:pointer;" />`;
          if (isOurs) {
            out += `<text x="${x + bw / 2}" y="${y - 6}" text-anchor="middle" fill="#b3dfe8" font-size="10" font-weight="600" font-family="JetBrains Mono">${val.toFixed(2)}</text>`;
          }
        });
        out += `<text x="${gx + innerW / 2}" y="${H - 16}" text-anchor="middle" fill="${g.key === 'animal' ? '#a4d6c2' : '#c7d3e0'}" font-size="10.5" font-family="JetBrains Mono">${g.label}</text>`;
      });
      out += '</svg>';
      svg.outerHTML = out;

      const newSvg = document.getElementById('svg-zeroshot-sub');
      newSvg.querySelectorAll('.zs-bar').forEach((el) => {
        el.addEventListener('pointerenter', (e) => {
          const g = groups[parseInt(el.dataset.gi, 10)];
          const m = methods.find((x) => x.id === el.dataset.m);
          const v = g.vals[m.id];
          const gap = g.vals.ours - v;
          tip.innerHTML = `<div style="font-weight:600;color:${m.color};margin-bottom:3px;">${g.label} · ${m.name}</div><div>PSNR: ${v.toFixed(2)} dB</div>${m.id !== 'ours' ? `<div style="color:#a4d6c2;">Ours leads by +${gap.toFixed(2)} dB</div>` : '<div style="color:#a9d5df;">Best across all splits (13/13 clips)</div>'}`;
          const r = newSvg.getBoundingClientRect();
          tip.style.left = `${Math.min(r.width - 220, Math.max(12, e.clientX - r.left + 12))}px`;
          tip.style.top = '22px';
          tip.style.opacity = '1';
        });
        el.addEventListener('pointerleave', () => { tip.style.opacity = '0'; });
      });

      if (legend) {
        legend.innerHTML =
          methods.map((m) => `<span class="legend-item"><span class="legend-swatch" style="background:${m.color};height:8px;width:8px;border-radius:3px;"></span>${m.name}</span>`).join('') +
          `<span class="legend-item" style="margin-left:auto; font-family:var(--font-mono); font-size:0.74rem; color:#9aa7b8;">In-house 13-clip zero-shot · 640×512 · 13/13 clip wins</span>`;
      }
    }

    tabBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        tabBtns.forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        const tab = btn.dataset.chartTab;
        if (subsetWrap) subsetWrap.style.display = tab === 'stability' ? 'inline-flex' : 'none';
        switchTabPanels(panels, `chart-panel-${tab}`);
      });
    });

    subsetBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        subsetBtns.forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        stabilitySubset = btn.dataset.subset;
        renderStabilityChart();
      });
    });

    renderStabilityChart();
    renderDetectionApCharts();
    renderPerSceneChart();
    renderZeroshotSubChart();
  }

  /* ------------------------------------------------------------------------
     11. Paper Figures Gallery, Lightbox & BibTeX Copy
     ------------------------------------------------------------------------ */
  const lightboxEl = document.getElementById('lightbox');
  const lightboxImg = document.getElementById('lightbox-img');
  const lightboxTitle = document.getElementById('lightbox-title');
  const lightboxWrap = document.getElementById('lightbox-img-wrap');
  const lightboxClose = document.getElementById('lightbox-close');

  function openLightbox(src, title, darkBg = false) {
    if (!lightboxEl || !lightboxImg) return;
    lightboxImg.src = src;
    if (lightboxTitle) lightboxTitle.textContent = title || 'Preview';
    if (lightboxWrap) lightboxWrap.classList.toggle('dark-bg', darkBg);
    lightboxEl.classList.add('open');
  }

  function closeLightbox() {
    if (lightboxEl) lightboxEl.classList.remove('open');
  }

  function initFiguresAndBibtex() {
    const FIGS = {
      pipeline: {
        title: 'Overall Architecture of GaussianFusion',
        src: 'assets/figs/fig_pipeline.png',
        caption: '<strong>Overall Architecture of GaussianFusion.</strong> Dual EDSR encoders + Focus-Remix CBAM feed a 2D Gaussian Synthesis Path (CGM, τ-FiLM, AOW, CRA Priors, 2D GS Splat) alongside a Physical Geometry Base (BFEC Evidence Routing, TSM, LBC, Single Fused-Domain Shift r<sub>c</sub>), refined by a cycle-gated Poincaré-Ball Sub-Pixel Refiner (𝔹<sub>s</sub>²).'
      },
      motivation: {
        title: 'Motivation: Joint Fusion & Continuous Temporal Interpolation',
        src: 'assets/figs/fig_motivation.png',
        caption: '<strong>Motivation.</strong> Conventional IVIF drops high-FPS visible frames to synchronize with low-FPS infrared streams, causing temporal aliasing and tracking lag. GaussianFusion directly queries continuous τ ∈ (0, 1) from sparse anchors to deliver full-FPS perception.'
      },
      qual: {
        title: 'Qualitative Benchmark Plate Across M3SVD & HDO',
        src: 'assets/figs/fig_qual_all.jpg',
        caption: '<strong>All-Scenes Qualitative Comparison.</strong> Full-frame and 3.6× zoomed comparisons against CDDFuse, EMMA, DCEvo†, UniVF†, and TemCoCo† alongside 9-slice temporal slit-scans (τ: 0.1 → 0.9).'
      },
      zeroshot: {
        title: 'In-House Zero-Shot Benchmark: Aerial/Ground & Unseen Animals',
        src: 'assets/figs/fig_zeroshot_sub.jpg',
        caption: '<strong>Zero-Shot Multi-Perspective &amp; Multi-Category Generalization.</strong> Evaluated zero-shot on 13 registered in-house clips (65 pairs): Aerial pedestrian (35.65 dB), Aerial vehicle (28.02 dB), Ground glare vehicle (28.23 dB), and Ground unseen animal (23.20 dB), achieving 31.02 dB overall (+4.54–8.94 dB over baselines, 13/13 clips).'
      },
      downstream: {
        title: 'Downstream Faster R-CNN Detection & 30-Clip Multi-τ Stability',
        src: 'assets/figs/fig_downstream_stability.jpg',
        caption: '<strong>Downstream Perception & Multi-τ Stability.</strong> GaussianFusion achieves +10.4 pp strict mAP<sub>75</sub> over Low-FPS Hold, maintains consistent matched box IoU across all τ, and leads 30-clip PSNR by +5.4 dB with lowest temporal flicker D<sub>2</sub>.'
      },
      naive: {
        title: 'Strongest-Motion Window Crop Error Analysis',
        src: 'assets/figs/fig_naive_warp.jpg',
        caption: '<strong>Motion-Window Error Analysis.</strong> Crop placed on the strongest motion energy window comparing average/mask naive warping (crop PSNR 11.27 dB) against our model (crop PSNR 22.77 dB, 4.5× lower absolute error).'
      }
    };

    const pills = document.querySelectorAll('#fig-pills .pill-btn');
    const displayImg = document.getElementById('fig-display-img');
    const captionEl = document.getElementById('fig-caption-text');
    const figStage = document.getElementById('fig-stage');
    const zoomBtn = document.getElementById('fig-zoom-btn');
    let curFig = 'pipeline';

    pills.forEach((btn) => {
      btn.addEventListener('click', () => {
        pills.forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        curFig = btn.dataset.fig;
        const f = FIGS[curFig];
        fadeSwapImg(displayImg, f.src, f.title);
        if (captionEl) captionEl.innerHTML = f.caption;
      });
    });

    const openCurFig = () => openLightbox(FIGS[curFig].src, FIGS[curFig].title, false);
    if (figStage) figStage.addEventListener('click', openCurFig);
    if (zoomBtn) zoomBtn.addEventListener('click', openCurFig);

    if (lightboxClose) lightboxClose.addEventListener('click', closeLightbox);
    if (lightboxEl) {
      lightboxEl.addEventListener('click', (e) => {
        if (e.target === lightboxEl) closeLightbox();
      });
    }
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeLightbox();
    });

    const copyBtn = document.getElementById('copy-bibtex-btn');
    const bibEl = document.getElementById('bibtex-content');
    if (copyBtn && bibEl) {
      copyBtn.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(bibEl.textContent);
          showToast('BibTeX copied to clipboard');
        } catch {
          const range = document.createRange();
          range.selectNodeContents(bibEl);
          const sel = window.getSelection();
          sel.removeAllRanges();
          sel.addRange(range);
          document.execCommand('copy');
          sel.removeAllRanges();
          showToast('BibTeX copied');
        }
      });
    }
  }

  /* ------------------------------------------------------------------------
     Boot All Interactive Modules
     ------------------------------------------------------------------------ */
  document.addEventListener('DOMContentLoaded', () => {
    initParticleField();
    initScrollAndReveals();
    initHeroShowcase();
    initTemporalLab();
    initQualitativeComparator();
    initBfecLab();
    initGeometrySection();
    initDetectionInspector();
    initAnalyticsCharts();
    initFiguresAndBibtex();
  });
})();
