(function (global) {
  "use strict";

  const Physics = global.MyceliumPhysics;

  const HUE_PALETTE = {
    cyan: { main: "#00f5d4", soft: "rgba(0, 245, 212, 0.28)" },
    green: { main: "#38f99a", soft: "rgba(56, 249, 154, 0.26)" },
    purple: { main: "#c77dff", soft: "rgba(199, 125, 255, 0.28)" },
    blue: { main: "#4cc9f0", soft: "rgba(76, 201, 240, 0.26)" }
  };

  class GameRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.dpr = 1;
      this.viewW = 1280;
      this.viewH = 720;
      this.scale = 1;
      this.offsetX = 0;
      this.offsetY = 0;

      // Ambient drifting spores for background life
      this.ambientSpores = [];
      for (let i = 0; i < 55; i++) {
        this.ambientSpores.push({
          x: Math.random() * Physics.WORLD_WIDTH,
          y: Math.random() * Physics.WORLD_HEIGHT,
          r: 1.2 + Math.random() * 2.8,
          vx: (Math.random() - 0.5) * 14,
          vy: -6 - Math.random() * 14,
          phase: Math.random() * Math.PI * 2,
          hue: i % 3 === 0 ? "#00f5d4" : i % 3 === 1 ? "#38f99a" : "#c77dff"
        });
      }

      // Transient burst particles
      this.burstParticles = [];

      // Menu decorative mushrooms
      this.menuMushrooms = [
        { x: 130, y: 650, scale: 1.4, hue: "cyan" },
        { x: 260, y: 675, scale: 0.95, hue: "purple" },
        { x: 1120, y: 660, scale: 1.45, hue: "green" },
        { x: 980, y: 680, scale: 1.0, hue: "blue" },
        { x: 380, y: 105, scale: 0.9, hue: "cyan", inverted: true },
        { x: 890, y: 98, scale: 0.95, hue: "purple", inverted: true }
      ];
    }

    resize() {
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.viewW = window.innerWidth;
      this.viewH = window.innerHeight;
      this.canvas.width = Math.floor(this.viewW * this.dpr);
      this.canvas.height = Math.floor(this.viewH * this.dpr);

      const sx = this.viewW / Physics.WORLD_WIDTH;
      const sy = this.viewH / Physics.WORLD_HEIGHT;
      this.scale = Math.min(sx, sy);
      this.offsetX = (this.viewW - Physics.WORLD_WIDTH * this.scale) * 0.5;
      this.offsetY = (this.viewH - Physics.WORLD_HEIGHT * this.scale) * 0.5;
    }

    screenToWorld(clientX, clientY) {
      const rect = this.canvas.getBoundingClientRect();
      const px = clientX - rect.left;
      const py = clientY - rect.top;
      return {
        x: (px - this.offsetX) / this.scale,
        y: (py - this.offsetY) / this.scale
      };
    }

    spawnBurst(x, y, color, count = 12, speed = 90) {
      const spawnCount = Math.min(count, Math.max(0, 260 - this.burstParticles.length));
      for (let i = 0; i < spawnCount; i++) {
        const ang = (Math.PI * 2 * i) / spawnCount + (Math.random() - 0.5) * 0.4;
        const spd = speed * (0.45 + Math.random() * 0.75);
        this.burstParticles.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          life: 0,
          maxLife: 0.45 + Math.random() * 0.45,
          r: 1.8 + Math.random() * 2.8,
          color
        });
      }
    }

    updateParticles(dt) {
      const time = performance.now() * 0.001;
      for (let i = 0; i < this.ambientSpores.length; i++) {
        const p = this.ambientSpores[i];
        p.x += (p.vx + Math.sin(p.phase + time) * 6) * dt;
        p.y += p.vy * dt;
        if (p.y < -20) {
          p.y = Physics.WORLD_HEIGHT + 20;
          p.x = Math.random() * Physics.WORLD_WIDTH;
        }
        if (p.x < -20) p.x = Physics.WORLD_WIDTH + 20;
        if (p.x > Physics.WORLD_WIDTH + 20) p.x = -20;
      }

      for (let i = this.burstParticles.length - 1; i >= 0; i--) {
        const b = this.burstParticles[i];
        b.life += dt;
        if (b.life >= b.maxLife) {
          this.burstParticles.splice(i, 1);
          continue;
        }
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.vx *= 0.94;
        b.vy *= 0.94;
      }
    }

    render(renderState) {
      const ctx = this.ctx;
      ctx.save();
      ctx.scale(this.dpr, this.dpr);

      // Full-bleed cavern backdrop
      this._drawCavernBackdrop(ctx, renderState.time);

      // Transform into deterministic 1280x720 world coordinates
      ctx.save();
      ctx.translate(this.offsetX, this.offsetY);
      ctx.scale(this.scale, this.scale);

      if (renderState.mode === "gameplay" && renderState.level) {
        this._drawGameplayWorld(ctx, renderState);
      } else {
        this._drawMenuForest(ctx, renderState.time);
      }

      this._drawAmbientParticles(ctx, renderState.time);
      this._drawBurstParticles(ctx);

      ctx.restore();
      ctx.restore();
    }

    _drawCavernBackdrop(ctx, time) {
      const grad = ctx.createRadialGradient(
        this.viewW * 0.5,
        this.viewH * 0.42,
        40,
        this.viewW * 0.5,
        this.viewH * 0.5,
        Math.max(this.viewW, this.viewH) * 0.78
      );
      grad.addColorStop(0, "#0b1e34");
      grad.addColorStop(0.55, "#050d1b");
      grad.addColorStop(1, "#02050b");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, this.viewW, this.viewH);

      // Soft bioluminescent fog pools
      const glowShift = Math.sin(time * 0.35) * 28;
      ctx.save();
      ctx.globalCompositeOperation = "screen";
      const fog1 = ctx.createRadialGradient(
        this.viewW * 0.25 + glowShift,
        this.viewH * 0.65,
        10,
        this.viewW * 0.25 + glowShift,
        this.viewH * 0.65,
        this.viewW * 0.32
      );
      fog1.addColorStop(0, "rgba(0, 245, 212, 0.08)");
      fog1.addColorStop(1, "rgba(0, 245, 212, 0)");
      ctx.fillStyle = fog1;
      ctx.fillRect(0, 0, this.viewW, this.viewH);

      const fog2 = ctx.createRadialGradient(
        this.viewW * 0.78 - glowShift,
        this.viewH * 0.3,
        10,
        this.viewW * 0.78 - glowShift,
        this.viewH * 0.3,
        this.viewW * 0.34
      );
      fog2.addColorStop(0, "rgba(199, 125, 255, 0.09)");
      fog2.addColorStop(1, "rgba(199, 125, 255, 0)");
      ctx.fillStyle = fog2;
      ctx.fillRect(0, 0, this.viewW, this.viewH);
      ctx.restore();
    }

    _drawMenuForest(ctx, time) {
      this._drawCavernBoundary(ctx, time, false);
      this.menuMushrooms.forEach((m, i) => this._drawMushroom(ctx, m, time + i));

      // Decorative hyphae arcs in menu background
      ctx.save();
      ctx.strokeStyle = "rgba(0, 245, 212, 0.14)";
      ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        const yOff = 170 + i * 110;
        ctx.moveTo(40, yOff);
        ctx.bezierCurveTo(380, yOff - 90 + Math.sin(time + i) * 24, 900, yOff + 90, 1240, yOff - 30);
        ctx.stroke();
      }
      ctx.restore();
    }

    _drawGameplayWorld(ctx, renderState) {
      const { level, trace, time, selectedId, hoverId, showGuides, lockProgress, victoryAnim } = renderState;

      // 1. Arena boundary & subtle fungal grid
      this._drawCavernBoundary(ctx, time, true);

      // 2. Background decorative mushrooms
      if (level.decorMushrooms) {
        level.decorMushrooms.forEach((m, i) => this._drawMushroom(ctx, m, time + i * 0.8));
      }

      // 3. Hyphae roots connecting static anchors & collimator
      this._drawHyphaeNetwork(ctx, level, time);

      // 4. Moving spore patrol tracks (readability!)
      level.spores.forEach((sp) => {
        if (sp.motion) this._drawSporePatrolTrack(ctx, sp);
      });

      // 5. Target Aperture
      this._drawTargetAperture(ctx, level.target, trace, lockProgress, time, victoryAnim);

      // 6. Parallel Laser / Particle Beams (additive glow)
      if (trace) {
        this._drawBeams(ctx, trace, time, victoryAnim);
      }

      // 7. Dormant & Moving Spores
      level.spores.forEach((sp, idx) => {
        const pos = trace && trace.activeSpores[idx]
          ? trace.activeSpores[idx]
          : Physics.getSporePosition(sp, renderState.simTime);
        this._drawDormantSpore(ctx, pos.x, pos.y, sp.r, Boolean(sp.motion), time + idx);
      });

      // 8. Angled Bumper Walls
      level.bumpers.forEach((b) => {
        const isSelected = selectedId === b.id;
        const isHovered = hoverId === b.id;
        this._drawBumper(ctx, b, isSelected, isHovered, showGuides, time);
      });

      // 9. Hyphae Collimator
      this._drawCollimator(
        ctx,
        level.collimator,
        selectedId === "collimator",
        hoverId === "collimator",
        showGuides,
        time
      );
    }

    _drawCavernBoundary(ctx, time, showFrame) {
      const b = Physics.PLAY_BOUNDS;
      if (!showFrame) return;

      // Subtle hex/tech-organic background grid
      ctx.save();
      ctx.strokeStyle = "rgba(76, 201, 240, 0.045)";
      ctx.lineWidth = 1;
      for (let x = b.minX; x <= b.maxX; x += 64) {
        ctx.beginPath();
        ctx.moveTo(x, b.minY);
        ctx.lineTo(x, b.maxY);
        ctx.stroke();
      }
      for (let y = b.minY; y <= b.maxY; y += 64) {
        ctx.beginPath();
        ctx.moveTo(b.minX, y);
        ctx.lineTo(b.maxX, y);
        ctx.stroke();
      }

      // Arena containment border
      ctx.strokeStyle = "rgba(0, 245, 212, 0.22)";
      ctx.lineWidth = 2;
      ctx.strokeRect(b.minX, b.minY, b.maxX - b.minX, b.maxY - b.minY);

      // Corner glowing nodes
      const corners = [
        [b.minX, b.minY],
        [b.maxX, b.minY],
        [b.maxX, b.maxY],
        [b.minX, b.maxY]
      ];
      ctx.fillStyle = `rgba(0, 245, 212, ${0.45 + Math.sin(time * 2) * 0.15})`;
      corners.forEach(([cx, cy]) => {
        ctx.beginPath();
        ctx.arc(cx, cy, 4, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.restore();
    }

    _drawMushroom(ctx, m, t) {
      const pal = HUE_PALETTE[m.hue] || HUE_PALETTE.cyan;
      const sway = Math.sin(t * 1.1) * 0.045;
      ctx.save();
      ctx.translate(m.x, m.y);
      ctx.scale(m.scale, m.inverted ? -m.scale : m.scale);
      ctx.rotate(sway);

      // Soft aura
      const aura = ctx.createRadialGradient(0, -34, 4, 0, -34, 52);
      aura.addColorStop(0, pal.soft);
      aura.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, -34, 52, 0, Math.PI * 2);
      ctx.fill();

      // Stem
      ctx.strokeStyle = "rgba(180, 230, 255, 0.28)";
      ctx.lineWidth = 6;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(6, -18, 0, -32);
      ctx.stroke();

      // Glowing cap
      ctx.fillStyle = pal.main;
      ctx.globalAlpha = 0.42;
      ctx.beginPath();
      ctx.ellipse(0, -34, 28, 15, 0, Math.PI, Math.PI * 2);
      ctx.quadraticCurveTo(18, -26, 0, -28);
      ctx.quadraticCurveTo(-18, -26, -28, -34);
      ctx.fill();

      // Cap rim & spots
      ctx.globalAlpha = 0.78;
      ctx.strokeStyle = pal.main;
      ctx.lineWidth = 1.6;
      ctx.stroke();

      ctx.fillStyle = "#ffffff";
      ctx.globalAlpha = 0.55;
      [-10, 2, 13].forEach((sx, i) => {
        ctx.beginPath();
        ctx.arc(sx, -39 - (i === 1 ? 3 : 0), i === 1 ? 2.5 : 1.8, 0, Math.PI * 2);
        ctx.fill();
      });

      ctx.restore();
    }

    _drawHyphaeNetwork(ctx, level, time) {
      ctx.save();
      const col = level.collimator;
      const tgt = level.target;

      // Connect collimator and static bumpers to cavern anchor edges
      ctx.lineWidth = 2;
      ctx.strokeStyle = "rgba(0, 245, 212, 0.16)";
      ctx.beginPath();
      ctx.moveTo(Physics.PLAY_BOUNDS.minX, col.y + 45);
      ctx.quadraticCurveTo(col.x - 45, col.y + 28, col.x, col.y);
      ctx.stroke();

      ctx.strokeStyle = "rgba(56, 249, 154, 0.16)";
      ctx.beginPath();
      ctx.moveTo(Physics.PLAY_BOUNDS.maxX, tgt.y - 30);
      ctx.quadraticCurveTo(tgt.x + 50, tgt.y - 25, tgt.x, tgt.y);
      ctx.stroke();

      // Animated pulse node traveling into collimator
      const pulseT = (time * 0.45) % 1;
      const px = Physics.PLAY_BOUNDS.minX + (col.x - Physics.PLAY_BOUNDS.minX) * pulseT;
      const py = col.y + 45 * (1 - pulseT);
      ctx.fillStyle = "rgba(0, 245, 212, 0.65)";
      ctx.beginPath();
      ctx.arc(px, py, 3, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    _drawSporePatrolTrack(ctx, sp) {
      const m = sp.motion;
      ctx.save();
      ctx.setLineDash([5, 7]);
      ctx.strokeStyle = "rgba(247, 37, 133, 0.34)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      if (m.axis === "x") {
        ctx.moveTo(sp.x - m.amp, sp.y);
        ctx.lineTo(sp.x + m.amp, sp.y);
      } else if (m.axis === "y") {
        ctx.moveTo(sp.x, sp.y - m.amp);
        ctx.lineTo(sp.x, sp.y + m.amp);
      }
      ctx.stroke();
      ctx.restore();
    }

    _drawCollimator(ctx, col, isSelected, isHovered, showGuides, time) {
      ctx.save();
      ctx.translate(col.x, col.y);

      // Outer interactive ring highlight
      const ringRadius = col.radius + 14;
      ctx.beginPath();
      ctx.arc(0, 0, ringRadius, 0, Math.PI * 2);
      ctx.strokeStyle = isSelected
        ? "rgba(0, 245, 212, 0.85)"
        : isHovered
          ? "rgba(0, 245, 212, 0.55)"
          : "rgba(0, 245, 212, 0.25)";
      ctx.lineWidth = isSelected ? 2.5 : 1.5;
      ctx.setLineDash([8, 6]);
      ctx.stroke();
      ctx.setLineDash([]);

      // Rotate to emission angle
      ctx.rotate(col.angle);

      // Soft core aura
      const aura = ctx.createRadialGradient(0, 0, 6, 0, 0, col.radius * 1.6);
      aura.addColorStop(0, "rgba(0, 245, 212, 0.45)");
      aura.addColorStop(1, "rgba(0, 245, 212, 0)");
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, col.radius * 1.6, 0, Math.PI * 2);
      ctx.fill();

      // Main fungal-brass core housing
      ctx.fillStyle = "#0a1c2e";
      ctx.strokeStyle = "#00f5d4";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, col.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Inner spinning hyphae pattern
      ctx.save();
      ctx.rotate(time * 0.5);
      ctx.strokeStyle = "rgba(56, 249, 154, 0.45)";
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 6; i++) {
        ctx.rotate(Math.PI / 3);
        ctx.beginPath();
        ctx.moveTo(6, 0);
        ctx.quadraticCurveTo(16, 8, col.radius - 5, 0);
        ctx.stroke();
      }
      ctx.restore();

      // Parallel Emitter Nozzles
      const beamCount = col.beamCount || 3;
      const spacing = col.spacing || 22;
      for (let i = 0; i < beamCount; i++) {
        const ly = (i - (beamCount - 1) * 0.5) * spacing;
        ctx.fillStyle = "#0f2e47";
        ctx.strokeStyle = "#4cc9f0";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.roundRect(col.radius - 8, ly - 5, 16, 10, 3);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = "#00f5d4";
        ctx.beginPath();
        ctx.arc(col.radius + 7, ly, 3, 0, Math.PI * 2);
        ctx.fill();
      }

      // Aim handle grip on front rim
      ctx.fillStyle = isSelected || isHovered ? "#ffffff" : "#00f5d4";
      ctx.beginPath();
      ctx.arc(ringRadius, 0, isSelected ? 6.5 : 5, 0, Math.PI * 2);
      ctx.fill();

      if (showGuides && (isSelected || isHovered)) {
        ctx.strokeStyle = "rgba(0, 245, 212, 0.35)";
        ctx.setLineDash([4, 6]);
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(col.radius + 10, 0);
        ctx.lineTo(col.radius + 95, 0);
        ctx.stroke();
      }

      ctx.restore();
    }

    _drawBumper(ctx, bumper, isSelected, isHovered, showGuides, time) {
      const ep = Physics.getBumperEndpoints(bumper);
      const nx = -Math.sin(bumper.angle);
      const ny = Math.cos(bumper.angle);

      ctx.save();

      // Selection / hover halo
      if (bumper.movable && (isSelected || isHovered)) {
        ctx.strokeStyle = isSelected ? "rgba(56, 249, 154, 0.45)" : "rgba(0, 245, 212, 0.28)";
        ctx.lineWidth = 14;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(ep.ax, ep.ay);
        ctx.lineTo(ep.bx, ep.by);
        ctx.stroke();
      }

      // Normal reflection guide if enabled & selected
      if (showGuides && isSelected) {
        ctx.save();
        ctx.strokeStyle = "rgba(56, 249, 154, 0.45)";
        ctx.setLineDash([4, 5]);
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(bumper.x - nx * 42, bumper.y - ny * 42);
        ctx.lineTo(bumper.x + nx * 42, bumper.y + ny * 42);
        ctx.stroke();
        ctx.restore();
      }

      // Main crystal wall body
      const baseColor = bumper.movable ? "#38f99a" : "#4cc9f0";
      ctx.lineCap = "round";

      // Backing dark chitin bar
      ctx.strokeStyle = bumper.movable ? "#0b2c2a" : "#13223b";
      ctx.lineWidth = 12;
      ctx.beginPath();
      ctx.moveTo(ep.ax, ep.ay);
      ctx.lineTo(ep.bx, ep.by);
      ctx.stroke();

      // Glowing mirror edge
      ctx.strokeStyle = baseColor;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(ep.ax, ep.ay);
      ctx.lineTo(ep.bx, ep.by);
      ctx.stroke();

      // Crisp specular white thread
      ctx.strokeStyle = "rgba(255, 255, 255, 0.8)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(ep.ax, ep.ay);
      ctx.lineTo(ep.bx, ep.by);
      ctx.stroke();

      if (bumper.movable) {
        // End rotation grips
        [
          [ep.ax, ep.ay],
          [ep.bx, ep.by]
        ].forEach(([gx, gy]) => {
          ctx.fillStyle = "#061b1c";
          ctx.strokeStyle = isSelected ? "#ffffff" : "#38f99a";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(gx, gy, 8.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = "#38f99a";
          ctx.beginPath();
          ctx.arc(gx, gy, 3, 0, Math.PI * 2);
          ctx.fill();
        });

        // Center drag gem
        const pulse = 1 + Math.sin(time * 3.5) * 0.08;
        ctx.fillStyle = isSelected ? "#ffffff" : "#00f5d4";
        ctx.strokeStyle = "#04161a";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(bumper.x, bumper.y, 9.5 * pulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else {
        // Static anchor brackets
        [
          [ep.ax, ep.ay],
          [ep.bx, ep.by]
        ].forEach(([ax, ay]) => {
          ctx.fillStyle = "#192d4a";
          ctx.strokeStyle = "#4cc9f0";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.rect(ax - 5, ay - 5, 10, 10);
          ctx.fill();
          ctx.stroke();
        });
      }

      ctx.restore();
    }

    _drawDormantSpore(ctx, x, y, r, isMoving, t) {
      ctx.save();
      ctx.translate(x, y);

      const pulse = 1 + Math.sin(t * (isMoving ? 4.2 : 2.2)) * 0.05;
      const outerR = r * 1.45 * pulse;

      // Warning magenta-violet halo
      const aura = ctx.createRadialGradient(0, 0, r * 0.3, 0, 0, outerR);
      aura.addColorStop(0, isMoving ? "rgba(247, 37, 133, 0.35)" : "rgba(181, 23, 158, 0.3)");
      aura.addColorStop(1, "rgba(181, 23, 158, 0)");
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, outerR, 0, Math.PI * 2);
      ctx.fill();

      // Organic lumpy spore pod
      ctx.beginPath();
      const lobes = 10;
      for (let i = 0; i <= lobes; i++) {
        const ang = (i / lobes) * Math.PI * 2;
        const wobble = 1 + Math.sin(ang * 3 + t * 1.8) * 0.06;
        const px = Math.cos(ang) * r * wobble;
        const py = Math.sin(ang) * r * wobble;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();

      const bodyGrad = ctx.createRadialGradient(-r * 0.25, -r * 0.25, 4, 0, 0, r);
      bodyGrad.addColorStop(0, isMoving ? "#6a1b5b" : "#44174e");
      bodyGrad.addColorStop(1, "#1a0a24");
      ctx.fillStyle = bodyGrad;
      ctx.fill();

      ctx.strokeStyle = isMoving ? "#ff4d6d" : "#c77dff";
      ctx.lineWidth = 2.2;
      ctx.stroke();

      // Dormant spore nucleus spots
      ctx.fillStyle = isMoving ? "rgba(255, 190, 11, 0.6)" : "rgba(199, 125, 255, 0.45)";
      for (let i = 0; i < 4; i++) {
        const ang = i * 1.57 + t * 0.35;
        ctx.beginPath();
        ctx.arc(Math.cos(ang) * r * 0.42, Math.sin(ang) * r * 0.42, r * 0.14, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }

    _drawTargetAperture(ctx, target, trace, lockProgress, time, victoryAnim) {
      const geom = Physics.getTargetGeometry(target);
      const aligned = trace ? trace.alignedCount : 0;
      const total = trace ? trace.totalBeams : 3;
      const allAligned = aligned === total && total > 0;

      ctx.save();

      // Outer resonance glow
      const glowR = target.width * (0.75 + lockProgress * 0.35 + (victoryAnim ? 0.45 : 0));
      const glow = ctx.createRadialGradient(target.x, target.y, 10, target.x, target.y, glowR);
      glow.addColorStop(0, allAligned ? "rgba(56, 249, 154, 0.42)" : "rgba(0, 245, 212, 0.22)");
      glow.addColorStop(1, "rgba(0, 245, 212, 0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(target.x, target.y, glowR, 0, Math.PI * 2);
      ctx.fill();

      // Draw rear shielded housing
      ctx.fillStyle = "#0a1c2e";
      ctx.strokeStyle = allAligned ? "#38f99a" : "#4cc9f0";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(geom.front.ax, geom.front.ay);
      ctx.lineTo(geom.housing[0].bx, geom.housing[0].by);
      ctx.lineTo(geom.housing[1].bx, geom.housing[1].by);
      ctx.lineTo(geom.front.bx, geom.front.by);
      ctx.stroke();
      ctx.fill();

      // Active front aperture slit
      ctx.strokeStyle = allAligned ? "#ffffff" : "#00f5d4";
      ctx.lineWidth = allAligned ? 6 : 4;
      ctx.beginPath();
      ctx.moveTo(geom.front.ax, geom.front.ay);
      ctx.lineTo(geom.front.bx, geom.front.by);
      ctx.stroke();

      // 3 Receptor crystal nodes along the aperture mouth
      const hitUs = trace
        ? trace.beams.filter((b) => b.hitTarget).map((b) => b.targetU)
        : [];
      const litSlots = new Set(hitUs.map((u) => Math.min(total - 1, Math.floor(u * total))));

      for (let i = 0; i < total; i++) {
        const slotU = (i + 0.5) / total;
        const rx = geom.front.ax + (geom.front.bx - geom.front.ax) * slotU;
        const ry = geom.front.ay + (geom.front.by - geom.front.ay) * slotU;
        const lit = litSlots.has(i);

        ctx.fillStyle = lit ? "#38f99a" : "rgba(15, 36, 58, 0.9)";
        ctx.strokeStyle = lit ? "#ffffff" : "rgba(0, 245, 212, 0.45)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(rx - geom.nx * 12, ry - geom.ny * 12, lit ? 7 : 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // Hit markers right on the aperture slit where beams enter
      hitUs.forEach((u) => {
        const hx = geom.front.ax + (geom.front.bx - geom.front.ax) * u;
        const hy = geom.front.ay + (geom.front.by - geom.front.ay) * u;
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(hx, hy, 5 + Math.sin(time * 8) * 1.2, 0, Math.PI * 2);
        ctx.fill();
      });

      // Lock progress circular arc around aperture center
      if (lockProgress > 0.01) {
        ctx.strokeStyle = "#38f99a";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(
          target.x - geom.nx * 12,
          target.y - geom.ny * 12,
          target.width * 0.56,
          -Math.PI / 2,
          -Math.PI / 2 + Math.PI * 2 * lockProgress
        );
        ctx.stroke();
      }

      ctx.restore();
    }

    _drawBeams(ctx, trace, time, victoryAnim) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";

      const beamColors = ["#00f5d4", "#38f99a", "#4cc9f0", "#c77dff"];

      trace.beams.forEach((beam, idx) => {
        const color = beam.hitTarget
          ? "#38f99a"
          : beam.directBlocked
            ? "#ffbe0b"
            : beamColors[idx % beamColors.length];

        // 1. Outer soft neon beam glow
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.strokeStyle = color;
        ctx.globalAlpha = victoryAnim ? 0.52 : 0.28;
        ctx.lineWidth = victoryAnim ? 14 : 10;
        ctx.beginPath();
        beam.segments.forEach((seg, sIdx) => {
          if (sIdx === 0) ctx.moveTo(seg.x1, seg.y1);
          ctx.lineTo(seg.x2, seg.y2);
        });
        ctx.stroke();

        // 2. Crisp mid core
        ctx.globalAlpha = 0.85;
        ctx.lineWidth = 3.2;
        ctx.stroke();

        // 3. White-hot center filament
        ctx.strokeStyle = "#ffffff";
        ctx.globalAlpha = 0.9;
        ctx.lineWidth = 1.2;
        ctx.stroke();

        // 4. Flowing light particles showing beam direction in real time
        let distCursor = (time * 210 + idx * 19) % 44;
        beam.segments.forEach((seg) => {
          const dx = seg.x2 - seg.x1;
          const dy = seg.y2 - seg.y1;
          const len = Math.hypot(dx, dy);
          if (len < 1) return;

          let d = distCursor;
          while (d < len) {
            const px = seg.x1 + (dx / len) * d;
            const py = seg.y1 + (dy / len) * d;
            ctx.fillStyle = "#ffffff";
            ctx.globalAlpha = 0.92;
            ctx.beginPath();
            ctx.arc(px, py, 2.5, 0, Math.PI * 2);
            ctx.fill();
            d += 44;
          }
          distCursor = (d - len) % 44;

          // Impact node flare at segment end
          if (seg.kind === "bumper") {
            ctx.fillStyle = "#ffffff";
            ctx.globalAlpha = 0.85;
            ctx.beginPath();
            ctx.arc(seg.x2, seg.y2, 4.5, 0, Math.PI * 2);
            ctx.fill();
          } else if (seg.kind === "spore") {
            ctx.fillStyle = "#ff4d6d";
            ctx.globalAlpha = 0.75;
            ctx.beginPath();
            ctx.arc(seg.x2, seg.y2, 5.5 + Math.sin(time * 12) * 1.5, 0, Math.PI * 2);
            ctx.fill();
          } else if (seg.kind === "targetFront" && beam.directBlocked) {
            ctx.fillStyle = "#ffbe0b";
            ctx.globalAlpha = 0.85;
            ctx.beginPath();
            ctx.arc(seg.x2, seg.y2, 6, 0, Math.PI * 2);
            ctx.fill();
          }
        });
      });

      ctx.restore();
    }

    _drawAmbientParticles(ctx, time) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (let i = 0; i < this.ambientSpores.length; i++) {
        const p = this.ambientSpores[i];
        const alpha = 0.25 + 0.3 * Math.sin(time * 1.5 + p.phase);
        ctx.fillStyle = p.hue;
        ctx.globalAlpha = Math.max(0.08, alpha);
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    _drawBurstParticles(ctx) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (let i = 0; i < this.burstParticles.length; i++) {
        const b = this.burstParticles[i];
        const alpha = Math.max(0, 1 - b.life / b.maxLife);
        ctx.fillStyle = b.color;
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r * alpha + 0.6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  global.MyceliumRenderer = GameRenderer;
})(window);
