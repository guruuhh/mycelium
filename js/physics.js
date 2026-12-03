(function (global) {
  "use strict";

  const WORLD_WIDTH = 1280;
  const WORLD_HEIGHT = 720;
  const PLAY_BOUNDS = { minX: 46, maxX: 1234, minY: 78, maxY: 656 };
  const MAX_BOUNCES = 10;
  const MIN_HIT_DIST = 0.75;

  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  function normalizeAngle(rad) {
    let a = rad % (Math.PI * 2);
    if (a > Math.PI) a -= Math.PI * 2;
    if (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  function getBumperEndpoints(bumper) {
    const half = bumper.length * 0.5;
    const dx = Math.cos(bumper.angle) * half;
    const dy = Math.sin(bumper.angle) * half;
    return {
      ax: bumper.x - dx,
      ay: bumper.y - dy,
      bx: bumper.x + dx,
      by: bumper.y + dy
    };
  }

  function getTargetGeometry(target) {
    const nx = Math.cos(target.angle);
    const ny = Math.sin(target.angle);
    const tx = -ny;
    const ty = nx;
    const half = target.width * 0.5;
    const depth = 26;

    // Front opening edge
    const fx1 = target.x - tx * half;
    const fy1 = target.y - ty * half;
    const fx2 = target.x + tx * half;
    const fy2 = target.y + ty * half;

    // Rear housing edge (behind front opening along -normal)
    const bx1 = fx1 - nx * depth;
    const by1 = fy1 - ny * depth;
    const bx2 = fx2 - nx * depth;
    const by2 = fy2 - ny * depth;

    return {
      nx,
      ny,
      tx,
      ty,
      front: { ax: fx1, ay: fy1, bx: fx2, by: fy2 },
      housing: [
        { ax: fx1, ay: fy1, bx: bx1, by: by1 },
        { ax: bx1, ay: by1, bx: bx2, by: by2 },
        { ax: bx2, ay: by2, bx: fx2, by: fy2 }
      ]
    };
  }

  function getSporePosition(spore, elapsedSimTime) {
    if (!spore.motion) {
      return { x: spore.x, y: spore.y };
    }
    const m = spore.motion;
    const wave = Math.sin(elapsedSimTime * m.speed + (m.phase || 0));
    if (m.axis === "x") {
      return { x: spore.x + wave * m.amp, y: spore.y };
    }
    if (m.axis === "y") {
      return { x: spore.x, y: spore.y + wave * m.amp };
    }
    return {
      x: spore.x + Math.cos(elapsedSimTime * m.speed + (m.phase || 0)) * m.amp,
      y: spore.y + Math.sin(elapsedSimTime * m.speed + (m.phase || 0)) * (m.ampY || m.amp)
    };
  }

  /**
   * Intersect ray P(t) = (ox, oy) + t * (dx, dy), t > MIN_HIT_DIST
   * with segment (ax, ay) -> (bx, by).
   * Returns { t, u, x, y, nx, ny } or null.
   */
  function intersectRaySegment(ox, oy, dx, dy, ax, ay, bx, by) {
    const sx = bx - ax;
    const sy = by - ay;
    const denom = dx * sy - dy * sx;
    if (Math.abs(denom) < 1e-7) return null;

    const qpx = ax - ox;
    const qpy = ay - oy;
    const t = (qpx * sy - qpy * sx) / denom;
    const u = (qpx * dy - qpy * dx) / denom;

    if (t > MIN_HIT_DIST && u >= -0.002 && u <= 1.002) {
      const len = Math.hypot(sx, sy) || 1;
      let nx = -sy / len;
      let ny = sx / len;
      if (dx * nx + dy * ny > 0) {
        nx = -nx;
        ny = -ny;
      }
      return {
        t,
        u: clamp(u, 0, 1),
        x: ox + dx * t,
        y: oy + dy * t,
        nx,
        ny
      };
    }
    return null;
  }

  /**
   * Intersect ray P(t) = (ox, oy) + t * (dx, dy), t > MIN_HIT_DIST
   * with circle (cx, cy, r).
   */
  function intersectRayCircle(ox, oy, dx, dy, cx, cy, r) {
    const fx = ox - cx;
    const fy = oy - cy;
    const b = 2 * (fx * dx + fy * dy);
    const c = fx * fx + fy * fy - r * r;
    const disc = b * b - 4 * c;
    if (disc < 0) return null;

    const sqrtDisc = Math.sqrt(disc);
    const t1 = (-b - sqrtDisc) * 0.5;
    const t2 = (-b + sqrtDisc) * 0.5;

    let t = null;
    if (t1 > MIN_HIT_DIST) {
      t = t1;
    } else if (t2 > MIN_HIT_DIST) {
      t = t2;
    }
    if (t === null) return null;

    const x = ox + dx * t;
    const y = oy + dy * t;
    const len = Math.hypot(x - cx, y - cy) || 1;
    return {
      t,
      x,
      y,
      nx: (x - cx) / len,
      ny: (y - cy) / len
    };
  }

  function intersectWorldBounds(ox, oy, dx, dy) {
    const segments = [
      { ax: PLAY_BOUNDS.minX, ay: PLAY_BOUNDS.minY, bx: PLAY_BOUNDS.maxX, by: PLAY_BOUNDS.minY },
      { ax: PLAY_BOUNDS.maxX, ay: PLAY_BOUNDS.minY, bx: PLAY_BOUNDS.maxX, by: PLAY_BOUNDS.maxY },
      { ax: PLAY_BOUNDS.maxX, ay: PLAY_BOUNDS.maxY, bx: PLAY_BOUNDS.minX, by: PLAY_BOUNDS.maxY },
      { ax: PLAY_BOUNDS.minX, ay: PLAY_BOUNDS.maxY, bx: PLAY_BOUNDS.minX, by: PLAY_BOUNDS.minY }
    ];
    let best = null;
    for (let i = 0; i < segments.length; i++) {
      const hit = intersectRaySegment(
        ox,
        oy,
        dx,
        dy,
        segments[i].ax,
        segments[i].ay,
        segments[i].bx,
        segments[i].by
      );
      if (hit && (!best || hit.t < best.t)) {
        best = hit;
      }
    }
    return best;
  }

  /**
   * Trace all parallel beams emitted from the level's collimator.
   * Returns { beams: [...], alignedCount, totalBeams, maxBounces, anyDirectBlocked, anySporeHit }.
   */
  function traceAllBeams(state) {
    const { collimator, bumpers, spores, target, minBounces, simTime } = state;
    const beamCount = collimator.beamCount || 3;
    const spacing = collimator.spacing || 22;

    const dirX = Math.cos(collimator.angle);
    const dirY = Math.sin(collimator.angle);
    const perpX = -dirY;
    const perpY = dirX;
    const muzzleOffset = collimator.radius + 6;

    const targetGeom = getTargetGeometry(target);
    const activeSpores = spores.map((s) => {
      const pos = getSporePosition(s, simTime);
      return { x: pos.x, y: pos.y, r: s.r, moving: Boolean(s.motion) };
    });

    const bumperSegs = bumpers.map((b, idx) => {
      const ep = getBumperEndpoints(b);
      return { id: b.id, idx, ax: ep.ax, ay: ep.ay, bx: ep.bx, by: ep.by, movable: b.movable };
    });

    const beams = [];
    let alignedCount = 0;
    let maxBounces = 0;
    let anyDirectBlocked = false;
    let anySporeHit = false;

    for (let bIdx = 0; bIdx < beamCount; bIdx++) {
      const lateral = (bIdx - (beamCount - 1) * 0.5) * spacing;
      let ox = collimator.x + dirX * muzzleOffset + perpX * lateral;
      let oy = collimator.y + dirY * muzzleOffset + perpY * lateral;
      let dx = dirX;
      let dy = dirY;

      const segments = [];
      let bounces = 0;
      let hitTarget = false;
      let targetU = 0.5;
      let directBlocked = false;
      let hitSpore = false;
      let endReason = "wall";

      for (let step = 0; step <= MAX_BOUNCES; step++) {
        let closest = null;

        // 1. Check bumpers
        for (let i = 0; i < bumperSegs.length; i++) {
          const seg = bumperSegs[i];
          const hit = intersectRaySegment(ox, oy, dx, dy, seg.ax, seg.ay, seg.bx, seg.by);
          if (hit && (!closest || hit.t < closest.t)) {
            closest = { kind: "bumper", hit, bumperIdx: i };
          }
        }

        // 2. Check dormant / moving spores
        for (let i = 0; i < activeSpores.length; i++) {
          const sp = activeSpores[i];
          const hit = intersectRayCircle(ox, oy, dx, dy, sp.x, sp.y, sp.r);
          if (hit && (!closest || hit.t < closest.t)) {
            closest = { kind: "spore", hit, sporeIdx: i };
          }
        }

        // 3. Check target aperture front opening
        const fHit = intersectRaySegment(
          ox,
          oy,
          dx,
          dy,
          targetGeom.front.ax,
          targetGeom.front.ay,
          targetGeom.front.bx,
          targetGeom.front.by
        );
        if (fHit && (!closest || fHit.t < closest.t)) {
          closest = { kind: "targetFront", hit: fHit };
        }

        // 4. Check target rear housing walls
        for (let i = 0; i < targetGeom.housing.length; i++) {
          const hSeg = targetGeom.housing[i];
          const hHit = intersectRaySegment(ox, oy, dx, dy, hSeg.ax, hSeg.ay, hSeg.bx, hSeg.by);
          if (hHit && (!closest || hHit.t < closest.t)) {
            closest = { kind: "targetHousing", hit: hHit };
          }
        }

        // 5. Check arena bounds
        const wHit = intersectWorldBounds(ox, oy, dx, dy);
        if (wHit && (!closest || wHit.t < closest.t)) {
          closest = { kind: "wall", hit: wHit };
        }

        if (!closest) {
          segments.push({ x1: ox, y1: oy, x2: ox + dx * 1600, y2: oy + dy * 1600, kind: "void" });
          endReason = "void";
          break;
        }

        const { kind, hit } = closest;
        segments.push({
          x1: ox,
          y1: oy,
          x2: hit.x,
          y2: hit.y,
          nx: hit.nx,
          ny: hit.ny,
          kind
        });

        if (kind === "bumper") {
          if (bounces >= MAX_BOUNCES) {
            endReason = "maxBounces";
            break;
          }
          bounces += 1;
          const dot = dx * hit.nx + dy * hit.ny;
          const rx = dx - 2 * dot * hit.nx;
          const ry = dy - 2 * dot * hit.ny;
          const rLen = Math.hypot(rx, ry) || 1;
          dx = rx / rLen;
          dy = ry / rLen;
          ox = hit.x + dx * 0.6;
          oy = hit.y + dy * 0.6;
          endReason = "maxBounces";
          continue;
        }

        if (kind === "targetFront") {
          const facingDot = dx * targetGeom.nx + dy * targetGeom.ny;
          if (facingDot < -0.15) {
            if (bounces >= minBounces) {
              hitTarget = true;
              targetU = hit.u;
              endReason = "target";
            } else {
              directBlocked = true;
              anyDirectBlocked = true;
              endReason = "directBlocked";
            }
          } else {
            endReason = "housing";
          }
          break;
        }

        if (kind === "spore") {
          hitSpore = true;
          anySporeHit = true;
          endReason = "spore";
          break;
        }

        endReason = kind;
        break;
      }

      if (hitTarget) {
        alignedCount += 1;
        if (bounces > maxBounces) maxBounces = bounces;
      }

      beams.push({
        index: bIdx,
        segments,
        bounces,
        hitTarget,
        targetU,
        directBlocked,
        hitSpore,
        endReason
      });
    }

    return {
      beams,
      alignedCount,
      totalBeams: beamCount,
      maxBounces,
      anyDirectBlocked,
      anySporeHit,
      activeSpores
    };
  }

  function distPointToSegment(px, py, ax, ay, bx, by) {
    const abx = bx - ax;
    const aby = by - ay;
    const lenSq = abx * abx + aby * aby;
    if (lenSq < 1e-6) return Math.hypot(px - ax, py - ay);
    const t = clamp(((px - ax) * abx + (py - ay) * aby) / lenSq, 0, 1);
    const cx = ax + abx * t;
    const cy = ay + aby * t;
    return Math.hypot(px - cx, py - cy);
  }

  global.MyceliumPhysics = {
    WORLD_WIDTH,
    WORLD_HEIGHT,
    PLAY_BOUNDS,
    clamp,
    normalizeAngle,
    getBumperEndpoints,
    getTargetGeometry,
    getSporePosition,
    traceAllBeams,
    distPointToSegment
  };
})(window);
