(function () {
  var statusEl = document.getElementById("status-text");
  var mapMaskLabel = document.getElementById("map-mask-label");

  function setStatus(msg, state) {
    statusEl.textContent = msg;
    statusEl.className = "status" + (state ? " " + state : "");
  }

  function hasCEP() {
    return typeof window.__adobe_cep__ !== "undefined";
  }

  function ensureHostLoaded(cb) {
    if (!hasCEP()) {
      cb();
      return;
    }
    window.__adobe_cep__.evalScript("typeof SCToolkit !== 'undefined' ? '1' : '0'", function (res) {
      if (res === "1") {
        cb();
        return;
      }
      try {
        var extPath = window.__adobe_cep__.getSystemPath("extension");
        var jsxPath = extPath.replace(/\\/g, "/") + "/host/sc_toolkit.jsx";
        window.__adobe_cep__.evalScript('$.evalFile("' + jsxPath + '")', function () {
          cb();
        });
      } catch (e) {
        cb();
      }
    });
  }

  function callHost(fnCall, onDone) {
    if (!hasCEP()) {
      setStatus("Open inside After Effects (Window > Extensions > SC Toolkit).", "err");
      return;
    }
    ensureHostLoaded(function () {
      window.__adobe_cep__.evalScript(fnCall, function (raw) {
        if (!raw || raw === "EvalScript error.") {
          setStatus("ExtendScript error running command.", "err");
          if (onDone) onDone({ ok: false, msg: "ExtendScript error." });
          return;
        }
        try {
          var data = JSON.parse(raw);
          setStatus(data.msg || (data.ok ? "Done." : "Error."), data.ok ? "ok" : "err");
          if (onDone) onDone(data);
        } catch (e) {
          setStatus(String(raw), "err");
          if (onDone) onDone({ ok: false, msg: String(raw) });
        }
      });
    });
  }

  function numVal(id, fallback) {
    var el = document.getElementById(id);
    var v = parseFloat(String(el.value).replace(",", "."));
    return isNaN(v) ? fallback : v;
  }

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  // ==================== HEADER TABS ====================
  var navBtns = document.querySelectorAll(".nav-btn");
  var tabPanes = document.querySelectorAll(".tab-pane");

  function switchTab(tabId) {
    for (var i = 0; i < navBtns.length; i++) {
      navBtns[i].classList.toggle("active", navBtns[i].getAttribute("data-tab") === tabId);
    }
    for (var j = 0; j < tabPanes.length; j++) {
      tabPanes[j].classList.toggle("active", tabPanes[j].id === "tab-" + tabId);
    }
    if (tabId === "map") {
      refreshMapMaskStatus();
    } else if (tabId === "ability") {
      setStatus("Ready. Built-in Deadlock HUD masks.");
    }
  }

  for (var n = 0; n < navBtns.length; n++) {
    navBtns[n].addEventListener("click", function () {
      switchTab(this.getAttribute("data-tab"));
    });
  }

  // ==================== TAB 1: HEROES ====================
  var heroPills = document.querySelectorAll(".hero-pill");
  for (var h = 0; h < heroPills.length; h++) {
    heroPills[h].addEventListener("click", function () {
      this.classList.toggle("active");
    });
  }

  document.getElementById("hero-sel-left").addEventListener("click", function () {
    for (var i = 0; i < heroPills.length; i++) {
      var id = Number(heroPills[i].getAttribute("data-id"));
      heroPills[i].classList.toggle("active", id <= 6);
    }
  });
  document.getElementById("hero-sel-right").addEventListener("click", function () {
    for (var i = 0; i < heroPills.length; i++) {
      var id = Number(heroPills[i].getAttribute("data-id"));
      heroPills[i].classList.toggle("active", id >= 7);
    }
  });
  document.getElementById("hero-sel-all").addEventListener("click", function () {
    for (var i = 0; i < heroPills.length; i++) heroPills[i].classList.add("active");
  });
  document.getElementById("hero-sel-clear").addEventListener("click", function () {
    for (var i = 0; i < heroPills.length; i++) heroPills[i].classList.remove("active");
  });

  function bindStrokeToggle(chkId, ctrlId, styleRowId) {
    var chk = document.getElementById(chkId);
    var ctrl = document.getElementById(ctrlId);
    var row = document.getElementById(styleRowId);
    chk.addEventListener("change", function () {
      ctrl.classList.toggle("disabled", !chk.checked);
      if (row) row.classList.toggle("disabled", !chk.checked);
    });
  }
  bindStrokeToggle("hero-stroke-on", "hero-stroke-controls", "hero-stroke-style-row");
  bindStrokeToggle("score-stroke-on", "score-stroke-controls", "score-stroke-style-row");
  bindStrokeToggle("item-outline", "item-outline-controls", null);
  bindStrokeToggle("time-outline", "time-outline-controls", null);
  bindStrokeToggle("time-glow", "time-glow-controls", null);
  bindStrokeToggle("life-outline", "life-outline-controls", null);
  bindStrokeToggle("life-glow", "life-glow-controls", null);

  function bindOutAtEndToggle(chkId, holdFieldId) {
    var chk = document.getElementById(chkId);
    var holdField = document.getElementById(holdFieldId);
    chk.addEventListener("change", function () {
      holdField.classList.toggle("disabled", chk.checked);
    });
  }
  bindOutAtEndToggle("time-out-end", "time-hold-field");
  bindOutAtEndToggle("life-out-end", "life-hold-field");

  document.getElementById("btn-hero-apply").addEventListener("click", function () {
    var ids = [];
    for (var i = 0; i < heroPills.length; i++) {
      if (heroPills[i].classList.contains("active")) {
        ids.push(Number(heroPills[i].getAttribute("data-id")));
      }
    }
    var payload = {
      ids: ids,
      muteAudio: document.getElementById("hero-mute").checked,
      adaptResolution: document.getElementById("hero-adapt").checked,
      separateLayers: document.getElementById("hero-separate").checked,
      applyStroke: document.getElementById("hero-stroke-on").checked,
      stroke: {
        color: document.getElementById("hero-stroke-color").value,
        brushSize: Math.max(0, numVal("hero-stroke-size", 2.95)),
        hardness: clamp(numVal("hero-stroke-hard", 95), 0, 100) / 100,
        paintStyle: Number(document.getElementById("hero-stroke-style").value) || 1
      }
    };
    callHost("SCToolkit.applyHeroes(" + JSON.stringify(payload) + ")");
  });

  // ==================== TAB 2: SCORE ====================
  var scoreLeftBtn = document.getElementById("score-left");
  var scoreRightBtn = document.getElementById("score-right");
  scoreLeftBtn.addEventListener("click", function () { this.classList.toggle("active"); });
  scoreRightBtn.addEventListener("click", function () { this.classList.toggle("active"); });

  document.getElementById("btn-score-apply").addEventListener("click", function () {
    var payload = {
      left: scoreLeftBtn.classList.contains("active"),
      right: scoreRightBtn.classList.contains("active"),
      muteAudio: document.getElementById("score-mute").checked,
      adaptResolution: document.getElementById("score-adapt").checked,
      applyStroke: document.getElementById("score-stroke-on").checked,
      stroke: {
        color: document.getElementById("score-stroke-color").value,
        brushSize: Math.max(0, numVal("score-stroke-size", 2.95)),
        hardness: clamp(numVal("score-stroke-hard", 95), 0, 100) / 100,
        paintStyle: Number(document.getElementById("score-stroke-style").value) || 1
      }
    };
    callHost("SCToolkit.applyScore(" + JSON.stringify(payload) + ")");
  });

  // ==================== TAB 3: ITEM ====================
  document.getElementById("btn-item-apply").addEventListener("click", function () {
    var payload = {
      enlarge: Math.max(1, numVal("item-enlarge", 173)),
      inFrames: Math.max(1, numVal("item-in", 67)),
      holdSec: Math.max(0, numVal("item-hold", 1.73)),
      outFrames: Math.max(1, numVal("item-out", 67)),
      dim: clamp(numVal("item-dim", 0), 0, 100),
      outline: document.getElementById("item-outline").checked,
      outlineWidth: Math.max(0.1, numVal("item-width", 2.95)),
      hardness: clamp(numVal("item-hard", 95), 0, 100) / 100,
      color: document.getElementById("item-color").value,
      trimToAnim: document.getElementById("item-trim").checked,
      muteAudio: document.getElementById("item-mute").checked
    };
    callHost("SCToolkit.applyItemZoom(" + JSON.stringify(payload) + ")");
  });

  // ==================== TAB 4: MAP (Minimap Zoom) ====================
  function refreshMapMaskStatus() {
    if (!hasCEP()) return;
    ensureHostLoaded(function () {
      window.__adobe_cep__.evalScript("SCToolkit.getMapMaskStatus()", function (raw) {
        try {
          var d = JSON.parse(raw);
          if (d && d.msg) mapMaskLabel.textContent = d.msg;
        } catch (e) {}
      });
    });
  }

  document.getElementById("btn-map-zoom").addEventListener("click", function () {
    var payload = {
      enlarge: Math.max(1, numVal("map-enlarge", 140)),
      inFrames: Math.max(1, numVal("map-in", 12)),
      holdSec: Math.max(0, numVal("map-hold", 3)),
      outFrames: Math.max(1, numVal("map-out", 12)),
      dim: clamp(numVal("map-dim", 0), 0, 100),
      outline: document.getElementById("map-outline").checked,
      outlineWidth: Math.max(0, numVal("map-ow", 3))
    };
    callHost("SCToolkit.zoomMap(" + JSON.stringify(payload) + ")");
  });

  document.getElementById("btn-map-save").addEventListener("click", function () {
    callHost("SCToolkit.saveMapMask()", function (res) {
      if (res && res.ok) mapMaskLabel.textContent = "Using: your saved mask";
    });
  });

  document.getElementById("btn-map-reset").addEventListener("click", function () {
    if (!confirm("Forget your saved mask and go back to the built-in one?")) return;
    callHost("SCToolkit.resetMapMask()", function (res) {
      if (res && res.ok) mapMaskLabel.textContent = "Using: built-in mask";
    });
  });

  // ==================== TAB 5: ABILITY (Ability Highlight) ====================
  var abilityBtns = document.querySelectorAll(".ability-btn");
  for (var a = 0; a < abilityBtns.length; a++) {
    abilityBtns[a].addEventListener("click", function () {
      var ab = Number(this.getAttribute("data-ability"));
      var omitLabel = document.getElementById("ability-without-label").checked;
      callHost("SCToolkit.createAbilityHighlight(" + ab + ", " + (omitLabel ? "true" : "false") + ")");
    });
  }

  document.getElementById("btn-ability-out").addEventListener("click", function () {
    callHost("SCToolkit.setAbilityOutAtPlayhead()");
  });

  // ==================== TAB 6: TIME (test 1) ====================
  document.getElementById("btn-time-apply").addEventListener("click", function () {
    var payload = {
      enlarge: Math.max(1, numVal("time-enlarge", 230)),
      yOffset: numVal("time-yoff", 192),
      inFrames: Math.max(1, numVal("time-in", 15)),
      holdSec: Math.max(0, numVal("time-hold", 1.3)),
      outFrames: Math.max(0, numVal("time-out", 15)),
      outAtEnd: document.getElementById("time-out-end").checked,
      dim: clamp(numVal("time-dim", 0), 0, 100),
      bounce: document.getElementById("time-bounce").checked,
      outline: document.getElementById("time-outline").checked,
      color: document.getElementById("time-color").value,
      outlineWidth: Math.max(0.1, numVal("time-width", 2)),
      hardness: clamp(numVal("time-hard", 95), 0, 100) / 100,
      glow: document.getElementById("time-glow").checked,
      glowColor: document.getElementById("time-glow-color").value,
      glowExposure: Math.max(0, numVal("time-glow-exp", 0.025)),
      glowRadius: Math.max(0, numVal("time-glow-rad", 112)),
      trimToAnim: document.getElementById("time-trim").checked,
      muteAudio: document.getElementById("time-mute").checked
    };
    callHost("SCToolkit.applyTimeZoom(" + JSON.stringify(payload) + ")");
  });

  // ==================== TAB 7: LIFE (test 2) ====================
  document.getElementById("btn-life-apply").addEventListener("click", function () {
    var payload = {
      enlarge: Math.max(1, numVal("life-enlarge", 174)),
      yOffset: 0,
      inFrames: Math.max(1, numVal("life-in", 34)),
      holdSec: Math.max(0, numVal("life-hold", 1.5)),
      outFrames: Math.max(0, numVal("life-out", 34)),
      outAtEnd: document.getElementById("life-out-end").checked,
      dim: clamp(numVal("life-dim", 0), 0, 100),
      bounce: false,
      outline: document.getElementById("life-outline").checked,
      color: document.getElementById("life-color").value,
      outlineWidth: Math.max(0.1, numVal("life-width", 2)),
      hardness: clamp(numVal("life-hard", 75), 0, 100) / 100,
      glow: document.getElementById("life-glow").checked,
      glowColor: document.getElementById("life-glow-color").value,
      glowExposure: Math.max(0, numVal("life-glow-exp", 0.026)),
      glowRadius: Math.max(0, numVal("life-glow-rad", 118)),
      trimToAnim: document.getElementById("life-trim").checked,
      muteAudio: document.getElementById("life-mute").checked
    };
    callHost("SCToolkit.applyLifeZoom(" + JSON.stringify(payload) + ")");
  });

  // ==================== TAB 8: SHAPES ====================
  var SHAPE_PRESETS = {
    red:    { color: "#ff0000", fillColor: "#fc1919", size: 105, width: 2, style: "solid",  fill: true,  spin: false },
    cyan:   { color: "#00eaff", fillColor: "#199efc", size: 105, width: 2, style: "solid",  fill: true,  spin: false },
    dashed: { color: "#ffffff", fillColor: "#ffffff", size: 105, width: 3, style: "dashed", fill: false, spin: true  },
    dots:   { color: "#ffffff", fillColor: "#ffffff", size: 105, width: 3, style: "dots",   fill: false, spin: true  },
    cream:  { color: "#f6efde", fillColor: "#f6efde", size: 120, width: 3, style: "solid",  fill: false, spin: false }
  };

  var presetBtns = document.querySelectorAll(".preset-btn");
  for (var pb = 0; pb < presetBtns.length; pb++) {
    presetBtns[pb].addEventListener("click", function () {
      var p = SHAPE_PRESETS[this.getAttribute("data-preset")];
      if (!p) return;
      document.getElementById("sh-color").value = p.color;
      document.getElementById("sh-size").value = p.size;
      document.getElementById("sh-width").value = p.width;
      document.getElementById("sh-style").value = p.style;
      document.getElementById("sh-fill").checked = p.fill;
      document.getElementById("sh-spin").checked = p.spin;
      setStatus("Preset loaded: " + this.textContent + ".");
    });
  }

  document.getElementById("btn-sh-circle").addEventListener("click", function () {
    var payload = {
      color: document.getElementById("sh-color").value,
      size: Math.max(4, numVal("sh-size", 105)),
      strokeWidth: Math.max(0.5, numVal("sh-width", 2)),
      style: document.getElementById("sh-style").value,
      fillOn: document.getElementById("sh-fill").checked,
      fillOpacity: 12,
      bounce: document.getElementById("sh-bounce").checked,
      spin: document.getElementById("sh-spin").checked,
      glow: document.getElementById("sh-glow").checked,
      dash: Math.max(0, numVal("sh-dash", 10)),
      gap: Math.max(1, numVal("sh-gap", 12)),
      spinSpeed: numVal("sh-spin-spd", 60)
    };
    callHost("SCToolkit.createCircleShape(" + JSON.stringify(payload) + ")");
  });

  document.getElementById("btn-sh-trim").addEventListener("click", function () {
    var payload = {
      mode: document.getElementById("sh-trim-mode").value,
      durationFrames: Math.max(2, numVal("sh-trim-dur", 25)),
      staggerFrames: Math.max(0, numVal("sh-trim-stg", 0))
    };
    callHost("SCToolkit.batchTrimPaths(" + JSON.stringify(payload) + ")");
  });

  function sendStrokeStyle(mode) {
    var payload = {
      mode: mode,
      dash: Math.max(0, numVal("sh-dash", 10)),
      gap: Math.max(1, numVal("sh-gap", 12)),
      spinSpeed: numVal("sh-spin-spd", 60)
    };
    callHost("SCToolkit.batchStrokeStyle(" + JSON.stringify(payload) + ")");
  }

  document.getElementById("btn-sh-dashed").addEventListener("click", function () { sendStrokeStyle("dashed"); });
  document.getElementById("btn-sh-dots").addEventListener("click", function () { sendStrokeStyle("dots"); });
  document.getElementById("btn-sh-solid").addEventListener("click", function () { sendStrokeStyle("solid"); });
  document.getElementById("btn-sh-spin").addEventListener("click", function () { sendStrokeStyle("spin"); });

  document.getElementById("btn-sh-glow").addEventListener("click", function () {
    callHost("SCToolkit.batchShapeFX(" + JSON.stringify({ fx: "deepGlow" }) + ")");
  });
  document.getElementById("btn-sh-roughen").addEventListener("click", function () {
    callHost("SCToolkit.batchShapeFX(" + JSON.stringify({ fx: "roughen" }) + ")");
  });
  document.getElementById("btn-sh-bounce").addEventListener("click", function () {
    var stg = Math.max(0, numVal("sh-trim-stg", 0));
    callHost("SCToolkit.batchShapeFX(" + JSON.stringify({ fx: "bounce", staggerFrames: stg }) + ")");
  });

  // ==================== AUTO-UPDATER (Private GitHub via Git) ====================
  var updBtn = document.getElementById("btn-check-update");
  var isUpdating = false;

  function getNodeRequire() {
    if (typeof window.cep_node !== "undefined" && typeof window.cep_node.require === "function") {
      return window.cep_node.require;
    }
    if (typeof window.require === "function") {
      return window.require;
    }
    if (typeof require === "function") {
      return require;
    }
    return null;
  }

  function getExtensionDir() {
    if (hasCEP()) {
      try {
        var p = window.__adobe_cep__.getSystemPath("extension");
        if (p) return p.replace(/^file:\/\//i, "").replace(/^\/([A-Za-z]:)/, "$1");
      } catch (e) {}
    }
    return null;
  }

  function reloadHostJsx(extDir, cb) {
    if (!hasCEP()) {
      if (cb) cb();
      return;
    }
    var jsxPath = extDir.replace(/\\/g, "/") + "/host/sc_toolkit.jsx";
    window.__adobe_cep__.evalScript('$.evalFile("' + jsxPath + '")', function () {
      if (cb) cb();
    });
  }

  function checkForUpdates(manual) {
    if (isUpdating) return;
    var nodeReq = getNodeRequire();
    var extDir = getExtensionDir();
    if (!nodeReq || !extDir) {
      if (manual) setStatus("Auto-update requires After Effects CEP runtime.", "err");
      return;
    }

    var fs, path, cp;
    try {
      fs = nodeReq("fs");
      path = nodeReq("path");
      cp = nodeReq("child_process");
    } catch (e) {
      if (manual) setStatus("Node.js unavailable for auto-update.", "err");
      return;
    }

    if (!fs.existsSync(path.join(extDir, ".git"))) {
      if (manual) setStatus("Not a Git install. Run install.ps1 to enable auto-updates.", "err");
      return;
    }

    isUpdating = true;
    if (updBtn) updBtn.classList.add("spinning");
    if (manual) setStatus("Checking for updates...");

    var execOpts = {
      cwd: extDir,
      timeout: 15000,
      windowsHide: true,
      env: Object.assign({}, process.env, { GIT_TERMINAL_PROMPT: "0" })
    };

    function finish(msg, state) {
      isUpdating = false;
      if (updBtn) updBtn.classList.remove("spinning");
      if (msg) setStatus(msg, state);
    }

    cp.execFile("git", ["fetch", "origin", "main", "--quiet"], execOpts, function (fetchErr) {
      if (fetchErr) {
        finish(manual ? "Could not reach GitHub (offline or auth required)." : null, manual ? "err" : "");
        return;
      }
      cp.execFile("git", ["rev-parse", "HEAD"], execOpts, function (hErr, localOut) {
        if (hErr) { finish(manual ? "Git check failed." : null, manual ? "err" : ""); return; }
        cp.execFile("git", ["rev-parse", "origin/main"], execOpts, function (rErr, remoteOut) {
          if (rErr) { finish(manual ? "Remote branch origin/main not found." : null, manual ? "err" : ""); return; }

          var localHash = String(localOut).trim();
          var remoteHash = String(remoteOut).trim();
          if (!remoteHash || localHash === remoteHash) {
            finish(manual ? ("Up to date (" + localHash.substring(0, 7) + ").") : null, manual ? "ok" : "");
            return;
          }

          setStatus("Updating SC Toolkit...");
          cp.execFile("git", ["reset", "--hard", "origin/main"], execOpts, function (resetErr) {
            if (resetErr) {
              finish("Update failed: " + resetErr.message, "err");
              return;
            }
            var shortHash = remoteHash.substring(0, 7);
            try {
              window.sessionStorage.setItem("sc_toolkit_updated", shortHash);
            } catch (eS) {}
            reloadHostJsx(extDir, function () {
              isUpdating = false;
              window.location.reload();
            });
          });
        });
      });
    });
  }

  if (updBtn) {
    updBtn.addEventListener("click", function () {
      checkForUpdates(true);
    });
  }

  // Show confirmation banner if we just auto-updated, otherwise check silently on open
  var justUpdated = null;
  try {
    justUpdated = window.sessionStorage.getItem("sc_toolkit_updated");
    if (justUpdated) window.sessionStorage.removeItem("sc_toolkit_updated");
  } catch (eU) {}

  if (justUpdated) {
    setStatus("Updated to " + justUpdated + "!", "ok");
  } else {
    setTimeout(function () {
      checkForUpdates(false);
    }, 800);
  }

  // Init map mask status quietly
  refreshMapMaskStatus();
})();
