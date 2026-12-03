(function (global) {
  "use strict";

  const Physics = global.MyceliumPhysics;
  const Levels = global.MyceliumLevels;
  const Audio = global.MyceliumAudio;
  const GUIDES_STORAGE_KEY = "mycelium_collimator_guides_v1";

  class MyceliumGame {
    constructor(canvas) {
      this.canvas = canvas;
      this.renderer = new global.MyceliumRenderer(canvas);

      this.screen = "menu"; // menu | levels | gameplay | paused | victory | gameover
      this.returnModalScreen = "menu";
      this.modalReturnFocus = null;
      this.showGuides = this._loadGuidePreference();

      this.level = null;
      this.trace = null;
      this.selectedId = "collimator";
      this.hoverId = null;

      this.dragState = null; // { type: 'collimator'|'bumperMove'|'bumperRotate', id, offsetX, offsetY }
      this.keysDown = new Set();

      this.simTime = 0;
      this.elapsedTime = 0;
      this.remainingTime = 0;
      this.lockTimer = 0;
      this.victoryAnimTimer = 0;
      this.inVictoryAnim = false;
      this.prevAlignedCount = 0;
      this.lastSporeBurstTime = 0;
      this.lastFrameTime = performance.now();

      this._cacheDom();
      this._bindUiEvents();
      this._bindCanvasEvents();
      this._bindKeyboardEvents();

      this.renderer.resize();
      window.addEventListener("resize", () => this.renderer.resize());

      this._syncSoundIcons();
      this.renderLevelCards();
      this.showScreen("menu");

      this._loop = this._loop.bind(this);
      this.framePending = true;
      requestAnimationFrame(this._loop);
      document.addEventListener("visibilitychange", () => {
        if (document.hidden) {
          this.keysDown.clear();
          if (this.screen === "gameplay") this.togglePause();
          return;
        }
        this.lastFrameTime = performance.now();
        if (!this.framePending) {
          this.framePending = true;
          requestAnimationFrame(this._loop);
        }
      });
    }

    _cacheDom() {
      this.el = {
        screenMenu: document.getElementById("screen-menu"),
        screenLevels: document.getElementById("screen-levels"),
        screenHud: document.getElementById("screen-hud"),
        screenPause: document.getElementById("screen-pause"),
        screenVictory: document.getElementById("screen-victory"),
        screenGameover: document.getElementById("screen-gameover"),
        modalHowto: document.getElementById("modal-howto"),
        modalSettings: document.getElementById("modal-settings"),

        levelCardsGrid: document.getElementById("level-cards-grid"),

        hudLevelTag: document.getElementById("hud-level-tag"),
        hudLevelName: document.getElementById("hud-level-name"),
        hudTimerBox: document.getElementById("hud-timer-box"),
        hudTimerLabel: document.getElementById("hud-timer-label"),
        hudTimerValue: document.getElementById("hud-timer-value"),
        hudBeamPips: document.getElementById("hud-beam-pips"),
        hudProgressText: document.getElementById("hud-progress-text"),
        hudLockBar: document.getElementById("hud-lock-bar"),
        hudBounceInfo: document.getElementById("hud-bounce-info"),
        hudFeedbackBanner: document.getElementById("hud-feedback-banner"),
        hudFeedbackText: document.getElementById("hud-feedback-text"),
        hudSelectedLabel: document.getElementById("hud-selected-label"),

        iconSoundOn: document.getElementById("icon-sound-on"),
        iconSoundOff: document.getElementById("icon-sound-off"),

        toggleAudio: document.getElementById("toggle-audio"),
        sliderVolume: document.getElementById("slider-volume"),
        toggleGuides: document.getElementById("toggle-guides"),

        victoryTitle: document.getElementById("victory-title"),
        victoryMessage: document.getElementById("victory-message"),
        victoryScore: document.getElementById("victory-score"),
        victoryTime: document.getElementById("victory-time"),
        victoryBounces: document.getElementById("victory-bounces"),
        btnVictoryNext: document.getElementById("btn-victory-next")
      };
    }

    _bindUiEvents() {
      const bindClick = (id, fn) => {
        const el = document.getElementById(id);
        if (el) {
          el.addEventListener("click", () => {
            Audio.playClick();
            fn();
          });
        }
      };

      // Main Menu
      bindClick("btn-play", () => {
        this.renderLevelCards();
        this.showScreen("levels");
      });
      bindClick("btn-how-to-play", () => this.openModal("howto", "menu"));
      bindClick("btn-settings", () => this.openModal("settings", "menu"));

      // Level Select
      bindClick("btn-levels-back", () => this.showScreen("menu"));

      // How To Play
      bindClick("btn-howto-close", () => this.closeModal("howto"));
      bindClick("btn-howto-ok", () => this.closeModal("howto"));

      // Settings
      bindClick("btn-settings-close", () => this.closeModal("settings"));
      bindClick("btn-settings-ok", () => this.closeModal("settings"));
      bindClick("btn-reset-progress", () => {
        if (!window.confirm("Reset all saved level progress and best scores?")) return;
        Levels.resetProgress();
        this.renderLevelCards();
      });

      this.el.toggleAudio.checked = Audio.enabled;
      this.el.sliderVolume.value = Math.round(Audio.volume * 100);
      this.el.toggleAudio.addEventListener("change", (e) => {
        Audio.setEnabled(e.target.checked);
        this._syncSoundIcons();
      });
      this.el.sliderVolume.addEventListener("input", (e) => {
        Audio.setVolume(Number(e.target.value) / 100);
      });
      this.el.toggleGuides.checked = this.showGuides;
      this.el.toggleGuides.addEventListener("change", (e) => {
        this.showGuides = Boolean(e.target.checked);
        try {
          localStorage.setItem(GUIDES_STORAGE_KEY, String(this.showGuides));
        } catch (_) {
          // Settings remain usable when browser storage is unavailable.
        }
      });

      // HUD Buttons
      bindClick("btn-hud-levels", () => {
        this.renderLevelCards();
        this.showScreen("levels");
      });
      bindClick("btn-hud-mute", () => {
        Audio.toggleMute();
        this._syncSoundIcons();
      });
      bindClick("btn-hud-restart", () => {
        if (this.level) this.startLevel(this.level.id);
      });
      bindClick("btn-hud-pause", () => this.togglePause());

      bindClick("btn-rotate-ccw", () => this.nudgeSelectedAngle((-2 * Math.PI) / 180));
      bindClick("btn-rotate-cw", () => this.nudgeSelectedAngle((2 * Math.PI) / 180));

      // Pause Screen
      bindClick("btn-pause-resume", () => this.togglePause());
      bindClick("btn-pause-restart", () => {
        if (this.level) this.startLevel(this.level.id);
      });
      bindClick("btn-pause-howto", () => this.openModal("howto", "paused"));
      bindClick("btn-pause-levels", () => {
        this.renderLevelCards();
        this.showScreen("levels");
      });
      bindClick("btn-pause-menu", () => this.showScreen("menu"));

      // Victory Screen
      bindClick("btn-victory-next", () => {
        const nextId = this.level && this.level.id < Levels.LEVELS.length ? this.level.id + 1 : 1;
        this.startLevel(nextId);
      });
      bindClick("btn-victory-replay", () => {
        if (this.level) this.startLevel(this.level.id);
      });
      bindClick("btn-victory-levels", () => {
        this.renderLevelCards();
        this.showScreen("levels");
      });
      bindClick("btn-victory-menu", () => this.showScreen("menu"));

      // Game Over Screen
      bindClick("btn-gameover-retry", () => {
        if (this.level) this.startLevel(this.level.id);
      });
      bindClick("btn-gameover-levels", () => {
        this.renderLevelCards();
        this.showScreen("levels");
      });
      bindClick("btn-gameover-menu", () => this.showScreen("menu"));
    }

    _syncSoundIcons() {
      const on = Audio.enabled;
      this.el.iconSoundOn.classList.toggle("hidden", !on);
      this.el.iconSoundOff.classList.toggle("hidden", on);
      if (this.el.toggleAudio) this.el.toggleAudio.checked = on;
    }

    _loadGuidePreference() {
      try {
        return localStorage.getItem(GUIDES_STORAGE_KEY) !== "false";
      } catch (_) {
        return true;
      }
    }

    showScreen(name) {
      this.screen = name;
      if (name !== "gameplay") {
        this.dragState = null;
        this.canvas.style.cursor = "default";
      }
      const allScreens = [
        this.el.screenMenu,
        this.el.screenLevels,
        this.el.screenPause,
        this.el.screenVictory,
        this.el.screenGameover,
        this.el.modalHowto,
        this.el.modalSettings
      ];
      allScreens.forEach((s) => {
        s.classList.remove("screen--active");
        s.setAttribute("aria-hidden", "true");
      });

      const inPlayHud = name === "gameplay" || name === "paused";
      this.el.screenHud.classList.toggle("hud-layer--active", inPlayHud);
      this.el.screenHud.setAttribute("aria-hidden", String(!inPlayHud));

      const activeScreen = {
        menu: this.el.screenMenu,
        levels: this.el.screenLevels,
        paused: this.el.screenPause,
        victory: this.el.screenVictory,
        gameover: this.el.screenGameover
      }[name];
      if (activeScreen) {
        activeScreen.classList.add("screen--active");
        activeScreen.setAttribute("aria-hidden", "false");
        const firstControl = activeScreen.querySelector("button:not(:disabled)");
        if (firstControl) firstControl.focus();
      } else if (name === "gameplay") {
        document.getElementById("btn-hud-pause").focus();
      }
    }

    openModal(modalName, returnTo) {
      this.returnModalScreen = returnTo;
      this.modalReturnFocus = document.activeElement;
      let modal;
      if (modalName === "howto") {
        modal = this.el.modalHowto;
      } else if (modalName === "settings") {
        modal = this.el.modalSettings;
      }
      if (modal) {
        modal.classList.add("screen--active");
        modal.setAttribute("aria-hidden", "false");
        const firstControl = modal.querySelector("button, input, [tabindex]:not([tabindex='-1'])");
        if (firstControl) firstControl.focus();
      }
    }

    closeModal(modalName) {
      if (modalName === "howto") {
        this.el.modalHowto.classList.remove("screen--active");
        this.el.modalHowto.setAttribute("aria-hidden", "true");
      } else if (modalName === "settings") {
        this.el.modalSettings.classList.remove("screen--active");
        this.el.modalSettings.setAttribute("aria-hidden", "true");
      }
      if (this.returnModalScreen === "paused") {
        this.el.screenPause.classList.add("screen--active");
        this.el.screenPause.setAttribute("aria-hidden", "false");
      }
      if (this.modalReturnFocus && this.modalReturnFocus.isConnected) {
        this.modalReturnFocus.focus();
      }
      this.modalReturnFocus = null;
    }

    renderLevelCards() {
      const progress = Levels.loadProgress();
      const grid = this.el.levelCardsGrid;
      grid.innerHTML = "";

      Levels.LEVELS.forEach((lvl) => {
        const unlocked = lvl.id <= progress.unlockedLevel;
        const stat = progress.stats[lvl.id];

        const card = document.createElement("article");
        card.className = "level-card" + (unlocked ? "" : " level-card--locked");

        const bestMeta = stat && stat.completed
          ? `<span>Best Score: ${stat.bestScore}</span><span>Best Time: ${this._formatTime(stat.bestTime)}</span>`
          : `<span>${lvl.timeLimit ? `Timer: ${lvl.timeLimit}s` : "No Time Limit"}</span><span>Min ${lvl.minBounces} Bounce${lvl.minBounces > 1 ? "s" : ""}</span>`;

        card.innerHTML = `
          <div>
            <div class="level-card-top">
              <span class="level-num">${lvl.code}</span>
              <span class="difficulty-badge ${lvl.difficultyClass}">${lvl.difficulty}</span>
            </div>
            <h3 style="margin-top: 8px;">${lvl.name}</h3>
            <p style="margin-top: 8px;">${lvl.description}</p>
          </div>
          <div>
            <div class="level-meta" style="margin-bottom: 14px;">
              ${bestMeta}
            </div>
            <button class="btn ${unlocked ? "btn-primary" : "btn-ghost"} level-play-btn" type="button" ${unlocked ? "" : "disabled"} style="width: 100%;">
              ${unlocked ? (stat && stat.completed ? "Replay Sector" : "Enter Sector") : "Locked — Complete Level 1"}
            </button>
          </div>
        `;

        if (unlocked) {
          const btn = card.querySelector(".level-play-btn");
          btn.addEventListener("click", () => {
            Audio.playClick();
            this.startLevel(lvl.id);
          });
        }
        grid.appendChild(card);
      });
    }

    startLevel(levelId) {
      Audio.init();
      this.level = Levels.cloneLevelState(levelId);
      this.selectedId = "collimator";
      this.hoverId = null;
      this.dragState = null;

      this.simTime = 0;
      this.elapsedTime = 0;
      this.remainingTime = this.level.timeLimit ? this.level.timeLimit : 0;
      this.lockTimer = 0;
      this.victoryAnimTimer = 0;
      this.inVictoryAnim = false;
      this.prevAlignedCount = 0;

      // Setup HUD header
      this.el.hudLevelTag.textContent = this.level.code;
      this.el.hudLevelName.textContent = this.level.name;
      this.el.hudTimerLabel.textContent = this.level.timeLimit ? "COUNTDOWN" : "ELAPSED";
      this.el.hudBounceInfo.textContent = `Min ${this.level.minBounces}`;
      this.el.hudTimerBox.classList.remove("hud-timer--urgent");
      this._rebuildBeamPips(this.level.collimator.beamCount);
      this._updateSelectedLabel();

      this.showScreen("gameplay");
      this.trace = Physics.traceAllBeams({
        collimator: this.level.collimator,
        bumpers: this.level.bumpers,
        spores: this.level.spores,
        target: this.level.target,
        minBounces: this.level.minBounces,
        simTime: this.simTime
      });
      this._updateHud();
    }

    _rebuildBeamPips(count) {
      this.el.hudBeamPips.innerHTML = "";
      for (let i = 0; i < count; i++) {
        const pip = document.createElement("span");
        pip.className = "beam-pip";
        this.el.hudBeamPips.appendChild(pip);
      }
    }

    togglePause() {
      if (this.screen === "gameplay" && !this.inVictoryAnim) {
        this.showScreen("paused");
      } else if (this.screen === "paused") {
        this.el.modalHowto.classList.remove("screen--active");
        this.showScreen("gameplay");
      }
    }

    _bindCanvasEvents() {
      this.canvas.addEventListener("pointerdown", (e) => {
        if (this.screen !== "gameplay" || this.inVictoryAnim || !this.level) return;
        Audio.init();
        const pt = this.renderer.screenToWorld(e.clientX, e.clientY);
        const hit = this._hitTestWorld(pt.x, pt.y);
        if (!hit) return;

        this.canvas.setPointerCapture(e.pointerId);
        this.selectedId = hit.id;
        this._updateSelectedLabel();

        if (hit.type === "collimator") {
          this.dragState = { type: "collimator", id: "collimator" };
          this._aimCollimatorAt(pt.x, pt.y);
        } else if (hit.type === "bumperRotate") {
          this.dragState = { type: "bumperRotate", id: hit.id, endSign: hit.endSign };
          this._rotateBumperToward(hit.bumper, pt.x, pt.y, hit.endSign);
        } else if (hit.type === "bumperMove") {
          this.dragState = {
            type: "bumperMove",
            id: hit.id,
            offsetX: hit.bumper.x - pt.x,
            offsetY: hit.bumper.y - pt.y
          };
        }
        Audio.playClick();
      });

      this.canvas.addEventListener("pointermove", (e) => {
        if (this.screen !== "gameplay" || !this.level) return;
        const pt = this.renderer.screenToWorld(e.clientX, e.clientY);

        if (this.dragState && !this.inVictoryAnim) {
          if (this.dragState.type === "collimator") {
            this._aimCollimatorAt(pt.x, pt.y);
          } else if (this.dragState.type === "bumperRotate") {
            const bumper = this.level.bumpers.find((b) => b.id === this.dragState.id);
            if (bumper) this._rotateBumperToward(bumper, pt.x, pt.y, this.dragState.endSign);
          } else if (this.dragState.type === "bumperMove") {
            const bumper = this.level.bumpers.find((b) => b.id === this.dragState.id);
            if (bumper) this._moveBumperTo(bumper, pt.x + this.dragState.offsetX, pt.y + this.dragState.offsetY);
          }
          return;
        }

        const hit = this._hitTestWorld(pt.x, pt.y);
        this.hoverId = hit ? hit.id : null;
        if (!hit) this.canvas.style.cursor = "default";
        else if (hit.type === "bumperMove") this.canvas.style.cursor = "grab";
        else this.canvas.style.cursor = "pointer";
      });

      const endDrag = (e) => {
        if (this.dragState) {
          this.dragState = null;
          this.canvas.style.cursor = "default";
          if (
            e &&
            e.type !== "lostpointercapture" &&
            e.pointerId !== undefined &&
            this.canvas.hasPointerCapture(e.pointerId)
          ) {
            this.canvas.releasePointerCapture(e.pointerId);
          }
        }
      };
      this.canvas.addEventListener("pointerup", endDrag);
      this.canvas.addEventListener("pointercancel", endDrag);
      this.canvas.addEventListener("lostpointercapture", endDrag);

      this.canvas.addEventListener(
        "wheel",
        (e) => {
          if (this.screen !== "gameplay" || this.inVictoryAnim || !this.level) return;
          e.preventDefault();
          const step = (e.deltaY > 0 ? 2 : -2) * (Math.PI / 180);
          this.nudgeSelectedAngle(step);
        },
        { passive: false }
      );
    }

    _bindKeyboardEvents() {
      window.addEventListener("keydown", (e) => {
        const key = e.key.toLowerCase();
        const target = e.target;
        const isEditable = target && (
          target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)
        );
        const isButton = target && (
          target.tagName === "BUTTON" || (target.closest && target.closest("button"))
        );
        const movementKey = /^( |arrow(left|right|up|down)|[wasdqe])$/.test(key);
        if ((isEditable && key !== "escape") || (isButton && movementKey)) {
          return;
        }
        this.keysDown.add(key);
        if (e.repeat) return;

        if (key === "m") {
          Audio.toggleMute();
          this._syncSoundIcons();
          return;
        }

        if (key === "escape" && this.el.modalHowto.classList.contains("screen--active")) {
          this.closeModal("howto");
          return;
        }
        if (key === "escape" && this.el.modalSettings.classList.contains("screen--active")) {
          this.closeModal("settings");
          return;
        }

        if (key === "escape" || key === " ") {
          if (this.screen === "gameplay" || this.screen === "paused") {
            e.preventDefault();
            this.togglePause();
          }
          return;
        }

        if (this.screen !== "gameplay" || this.inVictoryAnim || !this.level) return;

        if (key === "r") {
          this.startLevel(this.level.id);
          return;
        }

        if (key === "tab") {
          e.preventDefault();
          this._cycleSelection();
        }
      });

      window.addEventListener("keyup", (e) => {
        this.keysDown.delete(e.key.toLowerCase());
      });
      window.addEventListener("blur", () => {
        this.keysDown.clear();
        this.dragState = null;
        this.canvas.style.cursor = "default";
      });
    }

    _cycleSelection() {
      if (!this.level) return;
      const selectable = ["collimator"].concat(
        this.level.bumpers.filter((b) => b.movable).map((b) => b.id)
      );
      const idx = selectable.indexOf(this.selectedId);
      this.selectedId = selectable[(idx + 1) % selectable.length];
      this._updateSelectedLabel();
      Audio.playClick();
    }

    _updateSelectedLabel() {
      if (!this.level) return;
      if (this.selectedId === "collimator") {
        this.el.hudSelectedLabel.textContent = "Selected: Hyphae Collimator";
      } else {
        const b = this.level.bumpers.find((x) => x.id === this.selectedId);
        this.el.hudSelectedLabel.textContent = `Selected: ${b ? b.label : "Crystal Bumper"}`;
      }
    }

    _hitTestWorld(wx, wy) {
      const col = this.level.collimator;
      if (Math.hypot(wx - col.x, wy - col.y) <= col.radius + 26) {
        return { type: "collimator", id: "collimator" };
      }

      // Check movable bumpers (grips first, then body)
      for (let i = this.level.bumpers.length - 1; i >= 0; i--) {
        const b = this.level.bumpers[i];
        if (!b.movable) continue;
        const ep = Physics.getBumperEndpoints(b);

        if (Math.hypot(wx - ep.ax, wy - ep.ay) <= 22) {
          return { type: "bumperRotate", id: b.id, bumper: b, endSign: -1 };
        }
        if (Math.hypot(wx - ep.bx, wy - ep.by) <= 22) {
          return { type: "bumperRotate", id: b.id, bumper: b, endSign: 1 };
        }
        if (Physics.distPointToSegment(wx, wy, ep.ax, ep.ay, ep.bx, ep.by) <= 20) {
          return { type: "bumperMove", id: b.id, bumper: b };
        }
      }
      return null;
    }

    _aimCollimatorAt(wx, wy) {
      const col = this.level.collimator;
      const ang = Math.atan2(wy - col.y, wx - col.x);
      col.angle = Physics.normalizeAngle(ang);
    }

    _rotateBumperToward(bumper, wx, wy, endSign) {
      let ang = Math.atan2(wy - bumper.y, wx - bumper.x);
      if (endSign < 0) ang += Math.PI;
      bumper.angle = Physics.normalizeAngle(ang);
    }

    _moveBumperTo(bumper, x, y) {
      const b = Physics.PLAY_BOUNDS;
      const halfLength = bumper.length * 0.5;
      const halfWidth = 12;
      const padX = Math.abs(Math.cos(bumper.angle)) * halfLength
        + Math.abs(Math.sin(bumper.angle)) * halfWidth;
      const padY = Math.abs(Math.sin(bumper.angle)) * halfLength
        + Math.abs(Math.cos(bumper.angle)) * halfWidth;
      let nx = Physics.clamp(x, b.minX + padX, b.maxX - padX);
      let ny = Physics.clamp(y, b.minY + padY, b.maxY - padY);

      // Keep clear of Collimator and Target centers
      const col = this.level.collimator;
      const dc = Math.hypot(nx - col.x, ny - col.y);
      if (dc < col.radius + 54) {
        const ang = Math.atan2(ny - col.y, nx - col.x) || 0;
        nx = col.x + Math.cos(ang) * (col.radius + 54);
        ny = col.y + Math.sin(ang) * (col.radius + 54);
      }

      const tgt = this.level.target;
      const dt = Math.hypot(nx - tgt.x, ny - tgt.y);
      if (dt < 75) {
        const ang = Math.atan2(ny - tgt.y, nx - tgt.x) || 0;
        nx = tgt.x + Math.cos(ang) * 75;
        ny = tgt.y + Math.sin(ang) * 75;
      }

      bumper.x = Physics.clamp(nx, b.minX + padX, b.maxX - padX);
      bumper.y = Physics.clamp(ny, b.minY + padY, b.maxY - padY);
    }

    nudgeSelectedAngle(deltaRad) {
      if (!this.level || this.inVictoryAnim) return;
      if (this.selectedId === "collimator") {
        this.level.collimator.angle = Physics.normalizeAngle(this.level.collimator.angle + deltaRad);
      } else {
        const bumper = this.level.bumpers.find((b) => b.id === this.selectedId && b.movable);
        if (bumper) bumper.angle = Physics.normalizeAngle(bumper.angle + deltaRad);
      }
    }

    _handleHeldKeys(dt) {
      if (this.screen !== "gameplay" || this.inVictoryAnim || !this.level) return;
      const fine = this.keysDown.has("shift") ? 0.35 : 1.0;
      const rotSpeed = 1.25 * fine * dt;
      const moveSpeed = 180 * fine * dt;

      if (this.keysDown.has("q") || this.keysDown.has("arrowleft") || this.keysDown.has("a")) {
        if (this.selectedId === "collimator" || this.keysDown.has("q")) {
          this.nudgeSelectedAngle(-rotSpeed);
        } else {
          const b = this.level.bumpers.find((x) => x.id === this.selectedId && x.movable);
          if (b) this._moveBumperTo(b, b.x - moveSpeed, b.y);
        }
      }
      if (this.keysDown.has("e") || this.keysDown.has("arrowright") || this.keysDown.has("d")) {
        if (this.selectedId === "collimator" || this.keysDown.has("e")) {
          this.nudgeSelectedAngle(rotSpeed);
        } else {
          const b = this.level.bumpers.find((x) => x.id === this.selectedId && x.movable);
          if (b) this._moveBumperTo(b, b.x + moveSpeed, b.y);
        }
      }
      if (this.keysDown.has("arrowup") || this.keysDown.has("w")) {
        if (this.selectedId === "collimator") {
          this.nudgeSelectedAngle(-rotSpeed);
        } else {
          const b = this.level.bumpers.find((x) => x.id === this.selectedId && x.movable);
          if (b) this._moveBumperTo(b, b.x, b.y - moveSpeed);
        }
      }
      if (this.keysDown.has("arrowdown") || this.keysDown.has("s")) {
        if (this.selectedId === "collimator") {
          this.nudgeSelectedAngle(rotSpeed);
        } else {
          const b = this.level.bumpers.find((x) => x.id === this.selectedId && x.movable);
          if (b) this._moveBumperTo(b, b.x, b.y + moveSpeed);
        }
      }
    }

    _loop(now) {
      this.framePending = false;
      const rawDt = (now - this.lastFrameTime) / 1000;
      this.lastFrameTime = now;
      const dt = Math.min(rawDt, 0.05);

      this.renderer.updateParticles(dt);

      if (this.screen === "gameplay" && this.level) {
        this._updateGameplay(dt, now);
      }

      this.renderer.render({
        mode: this.screen === "gameplay" || this.screen === "paused" || this.screen === "victory" || this.screen === "gameover"
          ? "gameplay"
          : "menu",
        level: this.level,
        trace: this.trace,
        time: now * 0.001,
        simTime: this.simTime,
        selectedId: this.selectedId,
        hoverId: this.hoverId,
        showGuides: this.showGuides,
        lockProgress: this.level ? Physics.clamp(this.lockTimer / this.level.lockDuration, 0, 1) : 0,
        victoryAnim: this.inVictoryAnim
      });

      if (!document.hidden) {
        this.framePending = true;
        requestAnimationFrame(this._loop);
      }
    }

    _updateGameplay(dt, nowMs) {
      this._handleHeldKeys(dt);

      if (this.inVictoryAnim) {
        this.victoryAnimTimer += dt;
        if (Math.random() < 0.45) {
          this.renderer.spawnBurst(
            this.level.target.x + (Math.random() - 0.5) * 60,
            this.level.target.y + (Math.random() - 0.5) * 40,
            Math.random() < 0.5 ? "#38f99a" : "#00f5d4",
            6,
            135
          );
        }
        if (this.victoryAnimTimer >= 0.95) {
          this._finishVictory();
        }
        return;
      }

      this.simTime += dt;
      this.elapsedTime += dt;

      if (this.level.timeLimit !== null) {
        this.remainingTime = Math.max(0, this.remainingTime - dt);
        if (this.remainingTime <= 0) {
          Audio.playGameOver();
          this.showScreen("gameover");
          return;
        }
      }

      this.trace = Physics.traceAllBeams({
        collimator: this.level.collimator,
        bumpers: this.level.bumpers,
        spores: this.level.spores,
        target: this.level.target,
        minBounces: this.level.minBounces,
        simTime: this.simTime
      });

      // Audio + particles on beam changes
      if (this.trace.alignedCount > this.prevAlignedCount) {
        Audio.playBeamLock(this.trace.alignedCount);
        this.renderer.spawnBurst(this.level.target.x, this.level.target.y, "#38f99a", 10, 85);
      }
      this.prevAlignedCount = this.trace.alignedCount;

      if (this.trace.anySporeHit && nowMs - this.lastSporeBurstTime > 380) {
        this.lastSporeBurstTime = nowMs;
        Audio.playSporeHit();
        this.trace.beams.forEach((b) => {
          const last = b.segments[b.segments.length - 1];
          if (last && last.kind === "spore") {
            this.renderer.spawnBurst(last.x2, last.y2, "#c77dff", 6, 55);
          }
        });
      }

      // Resonance lock progression
      if (this.trace.alignedCount === this.trace.totalBeams && this.trace.totalBeams > 0) {
        this.lockTimer += dt;
        if (this.lockTimer >= this.level.lockDuration) {
          this.inVictoryAnim = true;
          this.victoryAnimTimer = 0;
          Audio.playVictory();
          this.renderer.spawnBurst(this.level.target.x, this.level.target.y, "#00f5d4", 28, 175);
        }
      } else {
        this.lockTimer = Math.max(0, this.lockTimer - dt * 2.5);
      }

      this._updateHud();
    }

    _updateHud() {
      if (!this.level || !this.trace) return;

      const shownTime = this.level.timeLimit !== null ? Math.ceil(this.remainingTime) : Math.floor(this.elapsedTime);
      this.el.hudTimerValue.textContent = this._formatTime(shownTime);
      this.el.hudTimerBox.classList.toggle(
        "hud-timer--urgent",
        this.level.timeLimit !== null && this.remainingTime <= 20
      );

      // Pips & progress
      const pips = this.el.hudBeamPips.children;
      for (let i = 0; i < pips.length; i++) {
        pips[i].classList.toggle("active", i < this.trace.alignedCount);
      }
      this.el.hudProgressText.textContent = `${this.trace.alignedCount} / ${this.trace.totalBeams}`;

      const lockPct = Physics.clamp((this.lockTimer / this.level.lockDuration) * 100, 0, 100);
      this.el.hudLockBar.style.width = `${lockPct}%`;

      // Contextual feedback banner
      const hints = this.level.tutorialHints;
      let msg = hints.initial;
      let cls = "";
      const anyBounced = this.trace.beams.some((b) => b.bounces > 0);

      if (this.trace.alignedCount === this.trace.totalBeams) {
        msg = hints.locking;
        cls = "state-success";
      } else if (this.trace.alignedCount > 0) {
        msg = hints.partialTarget;
        cls = "state-success";
      } else if (this.trace.anyDirectBlocked) {
        msg = hints.directBlocked;
        cls = "state-warn";
      } else if (this.trace.anySporeHit && !anyBounced) {
        msg = hints.sporeHit;
        cls = "state-warn";
      } else if (anyBounced) {
        msg = hints.hitFirstBumper;
      }

      this.el.hudFeedbackText.textContent = msg;
      this.el.hudFeedbackBanner.className = "hud-feedback-banner" + (cls ? " " + cls : "");
    }

    _finishVictory() {
      const timeSpent = Math.max(1, Math.round(this.elapsedTime));
      const timeBonus = this.level.timeLimit
        ? Math.round(this.remainingTime * 15)
        : Math.max(100, 750 - timeSpent * 8);
      const bounceBonus = this.trace.maxBounces * 150;
      const score = 1000 + timeBonus + bounceBonus;

      Levels.recordLevelWin(this.level.id, score, timeSpent);
      this.renderLevelCards();

      const isFinal = this.level.id >= Levels.LEVELS.length;
      this.el.victoryTitle.textContent = isFinal ? "Deep Mycelium Restored!" : "Level Complete!";
      this.el.victoryMessage.textContent = isFinal
        ? "You mastered the subterranean collimator network and completed all sectors!"
        : `All ${this.trace.totalBeams} parallel sporelight rays aligned into the Target Aperture.`;
      this.el.victoryScore.textContent = score.toLocaleString();
      this.el.victoryTime.textContent = this._formatTime(timeSpent);
      this.el.victoryBounces.textContent = String(this.trace.maxBounces);
      this.el.btnVictoryNext.textContent = isFinal ? "Replay From Level 1" : "Next Level →";

      this.showScreen("victory");
    }

    _formatTime(totalSec) {
      const s = Math.max(0, Math.floor(totalSec));
      const mins = Math.floor(s / 60);
      const secs = s % 60;
      return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
    }
  }

  global.MyceliumGame = MyceliumGame;
})(window);
