(function (global) {
  "use strict";

  const PROGRESS_STORAGE_KEY = "mycelium_collimator_progress_v1";

  const LEVELS = [
    {
      id: 1,
      code: "LEVEL 1",
      name: "Fungal Training Grounds",
      difficulty: "Easy",
      difficultyClass: "difficulty-easy",
      description:
        "Learn how the hyphae collimator emits parallel sporelight rays. Redirect them off crystal bumpers into the target aperture while avoiding dormant spores.",
      timeLimit: null, // No countdown in Level 1
      minBounces: 1,
      lockDuration: 0.45,
      collimator: {
        x: 180,
        y: 505,
        radius: 34,
        angle: -0.18,
        beamCount: 3,
        spacing: 22
      },
      target: {
        x: 1055,
        y: 210,
        angle: (3 * Math.PI) / 4, // Facing down-left
        width: 140
      },
      bumpers: [
        {
          id: "static-1",
          label: "Anchored Crystal",
          x: 470,
          y: 215,
          length: 250,
          angle: 0,
          movable: false
        },
        {
          id: "movable-1",
          label: "Crystal Bumper",
          x: 720,
          y: 410,
          length: 220,
          angle: 0.55,
          movable: true
        }
      ],
      spores: [
        { id: "s1", x: 380, y: 465, r: 40, motion: null },
        { id: "s2", x: 855, y: 250, r: 40, motion: null },
        { id: "s3", x: 605, y: 535, r: 44, motion: null }
      ],
      decorMushrooms: [
        { x: 110, y: 650, scale: 1.15, hue: "cyan" },
        { x: 250, y: 660, scale: 0.85, hue: "green" },
        { x: 1140, y: 655, scale: 1.25, hue: "purple" },
        { x: 960, y: 665, scale: 0.9, hue: "cyan" },
        { x: 560, y: 115, scale: 0.75, hue: "purple", inverted: true },
        { x: 820, y: 112, scale: 0.85, hue: "green", inverted: true }
      ],
      tutorialHints: {
        initial: "Tutorial: Drag the Collimator ring (left) upward to bounce beams off the upper crystal.",
        hitFirstBumper: "Great! Now drag & rotate the lower Crystal Bumper to aim beams into the Target Aperture.",
        partialTarget: "Almost there! Fine-tune the angle until all 3 parallel beams enter the aperture.",
        directBlocked: "Direct rays are blocked! Bounce beams off a crystal bumper first.",
        sporeHit: "Dormant spore dead-end! Steer beams away from purple spore clusters.",
        locking: "Hold steady! Synchronizing mycelium resonance..."
      }
    },
    {
      id: 2,
      code: "LEVEL 2",
      name: "The Deep Mycelium",
      difficulty: "Challenging",
      difficultyClass: "difficulty-hard",
      description:
        "Navigate patrolling dormant spores and chain at least three indirect crystal reflections before the bioluminescent surge expires.",
      timeLimit: 95,
      minBounces: 3,
      lockDuration: 0.45,
      collimator: {
        x: 150,
        y: 175,
        radius: 34,
        angle: 0,
        beamCount: 3,
        spacing: 18
      },
      target: {
        x: 975,
        y: 185,
        angle: Math.PI / 2, // Facing straight down
        width: 118
      },
      bumpers: [
        {
          id: "static-1",
          label: "Floor Anchor",
          x: 415,
          y: 440,
          length: 230,
          angle: 0,
          movable: false
        },
        {
          id: "movable-1",
          label: "Upper Bumper",
          x: 570,
          y: 235,
          length: 195,
          angle: 0.72,
          movable: true
        },
        {
          id: "movable-2",
          label: "Lower Bumper",
          x: 825,
          y: 455,
          length: 195,
          angle: 0.12,
          movable: true
        },
        {
          id: "static-2",
          label: "Alcove Deflector",
          x: 975,
          y: 560,
          length: 210,
          angle: -Math.PI / 4,
          movable: false
        }
      ],
      spores: [
        { id: "s1", x: 235, y: 475, r: 42, motion: null },
        { id: "s2", x: 870, y: 185, r: 32, motion: null },
        { id: "s3", x: 1085, y: 185, r: 34, motion: null },
        { id: "s4", x: 975, y: 108, r: 30, motion: null },
        // Moving dormant spore hazards
        {
          id: "ms1",
          x: 345,
          y: 205,
          r: 28,
          motion: { axis: "y", amp: 68, speed: 1.4, phase: 0 }
        },
        {
          id: "ms2",
          x: 612,
          y: 375,
          r: 26,
          motion: { axis: "x", amp: 38, speed: 1.7, phase: 1.1 }
        },
        {
          id: "ms3",
          x: 845,
          y: 380,
          r: 28,
          motion: { axis: "x", amp: 56, speed: 1.5, phase: 2.4 }
        }
      ],
      decorMushrooms: [
        { x: 95, y: 655, scale: 1.1, hue: "purple" },
        { x: 290, y: 660, scale: 0.9, hue: "cyan" },
        { x: 1165, y: 655, scale: 1.3, hue: "green" },
        { x: 1120, y: 120, scale: 0.8, hue: "purple", inverted: true },
        { x: 475, y: 112, scale: 0.75, hue: "cyan", inverted: true }
      ],
      tutorialHints: {
        initial: "Route beams down to the Floor Anchor, then chain through both movable bumpers into the shielded alcove.",
        hitFirstBumper: "Minimum 3 reflections required — guide beams across the upper and lower bumpers.",
        partialTarget: "Aperture partially lit! Fine-tune your bumper angles so all 3 rays enter cleanly.",
        directBlocked: "Insufficient bounces! At least 3 reflections are required for the Deep Mycelium aperture.",
        sporeHit: "Patrolling spore collision! Route around the moving spore zones.",
        locking: "Hold alignment! Locking Deep Mycelium resonance..."
      }
    }
  ];

  function getDefaultProgress() {
    return {
      unlockedLevel: 1,
      stats: {}
    };
  }

  function loadProgress() {
    try {
      const raw = localStorage.getItem(PROGRESS_STORAGE_KEY);
      if (!raw) return getDefaultProgress();
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return getDefaultProgress();
      }
      const savedStats = parsed.stats && typeof parsed.stats === "object" && !Array.isArray(parsed.stats)
        ? parsed.stats
        : {};
      const stats = {};
      LEVELS.forEach((level) => {
        const saved = savedStats[level.id];
        if (!saved || typeof saved !== "object" || Array.isArray(saved)) return;
        const bestScore = Number(saved.bestScore);
        const bestTime = saved.bestTime === null ? null : Number(saved.bestTime);
        stats[level.id] = {
          completed: saved.completed === true,
          bestScore: Number.isFinite(bestScore) ? Math.max(0, bestScore) : 0,
          bestTime: bestTime === null || (Number.isFinite(bestTime) && bestTime >= 0)
            ? bestTime
            : null
        };
      });
      return {
        unlockedLevel: Math.max(1, Math.min(LEVELS.length, Number(parsed.unlockedLevel) || 1)),
        stats
      };
    } catch (_) {
      return getDefaultProgress();
    }
  }

  function saveProgress(progress) {
    try {
      localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(progress));
    } catch (_) {
      // Ignore storage errors
    }
  }

  function recordLevelWin(levelId, score, elapsedSeconds) {
    const prog = loadProgress();
    if (levelId >= prog.unlockedLevel && levelId < LEVELS.length) {
      prog.unlockedLevel = levelId + 1;
    }
    const prev = prog.stats[levelId] || { bestScore: 0, bestTime: null, completed: false };
    prog.stats[levelId] = {
      completed: true,
      bestScore: Math.max(prev.bestScore || 0, score),
      bestTime: prev.bestTime === null ? elapsedSeconds : Math.min(prev.bestTime, elapsedSeconds)
    };
    saveProgress(prog);
    return prog;
  }

  function resetProgress() {
    const def = getDefaultProgress();
    saveProgress(def);
    return def;
  }

  function cloneLevelState(levelId) {
    const template = LEVELS.find((l) => l.id === levelId) || LEVELS[0];
    return {
      id: template.id,
      code: template.code,
      name: template.name,
      difficulty: template.difficulty,
      timeLimit: template.timeLimit,
      minBounces: template.minBounces,
      lockDuration: template.lockDuration,
      tutorialHints: template.tutorialHints,
      decorMushrooms: template.decorMushrooms,
      collimator: Object.assign({}, template.collimator),
      target: Object.assign({}, template.target),
      bumpers: template.bumpers.map((b) => Object.assign({}, b)),
      spores: template.spores.map((s) => ({
        id: s.id,
        x: s.x,
        y: s.y,
        r: s.r,
        motion: s.motion ? Object.assign({}, s.motion) : null
      }))
    };
  }

  global.MyceliumLevels = {
    LEVELS,
    loadProgress,
    recordLevelWin,
    resetProgress,
    cloneLevelState
  };
})(window);
