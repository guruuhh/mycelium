(function (global) {
  "use strict";

  window.addEventListener("DOMContentLoaded", () => {
    const canvas = document.getElementById("game-canvas");
    if (!canvas) return;
    global.myceliumGameInstance = new global.MyceliumGame(canvas);
  });
})(window);
