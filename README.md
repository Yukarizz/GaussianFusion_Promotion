# GaussianFusion — Project Showcase Page

Static academic project page for **GaussianFusion: Joint Infrared–Visible Video Fusion & Continuous Temporal Interpolation**, ready for direct deployment on **GitHub Pages**.

## Interactive Demos Included

1. **Hero High-Res Curtain Comparator (640×480)** — Drag divider & Auto-Sweep comparing GaussianFusion against Low-FPS Hold, CDDFuse+warp, and raw Visible / Infrared anchors.
2. **Continuous-τ 2D Gaussian Transport & 9-Slice Slit-Scan Inspector** — Live Canvas transport simulator synchronized with real 9-step temporal slit-scans (`τ: 0.1 → 0.9`) across M3SVD and HDO.
3. **Multi-Scene Qualitative Comparator & 9-Method Optical Loupe** — Split Curtain Duel with synchronized 3.6× crops + 9-Method Matrix with live 2.4× circular hover magnifier across 4 scenes.
4. **BFEC Cross-Modal Evidence Routing Lab** — 6-stage interactive pipeline explorer with live Cross-Modal Focus Map overlay blending.
5. **Common-Mode Warp & Poincaré-Ball Hyperbolic Refiner ($\mathbb{B}_s^2$)** — Stroke-level ghosting comparator + interactive Poincaré disk and Forward–Backward geodesic gate ($g_{\text{fb}}$) simulator.
6. **Live Faster R-CNN Object Detection Inspector** — Real bounding boxes, pseudo-GT recall, missed-target overlays, confidence filtering, and hover tooltips parsed directly from `assets/det/det_data.json`.
7. **Quantitative Analytics Dashboard** — Interactive SVG charts for 30-clip Multi-τ Stability, M3SVD Detection AP & Box Localization IoU, and Per-Scene PSNR.
8. **Publication Plates & Lightbox + BibTeX Copy** — Smooth fade-transition figure viewer with full-resolution lightbox modal.

## Local Preview

```bash
python -m http.server 8080
```

Then open `http://localhost:8080` in your browser.
