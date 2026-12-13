/* =========================================================================
   playful.js — 北塔の二次元小站互动与樱花氛围脚本层
   增量功能：删掉 layout.ejs 里的引用即可完整回退。
   ========================================================================= */
(function () {
  "use strict";

  var reduceMotion = window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(sel));
  };

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function storeGet(key, fallback) {
    try {
      var v = localStorage.getItem(key);
      return v === null ? fallback : v;
    } catch (e) {
      return fallback;
    }
  }

  function storeSet(key, val) {
    try { localStorage.setItem(key, String(val)); } catch (e) {}
  }

  function showToast(msg) {
    var el = $(".cute-toast");
    if (!el) {
      el = document.createElement("div");
      el.className = "cute-toast";
      el.setAttribute("role", "status");
      el.setAttribute("aria-live", "polite");
      document.body.appendChild(el);
    }
    el.textContent = msg;
    void el.offsetWidth;
    el.classList.add("on");
    clearTimeout(el.__t);
    el.__t = setTimeout(function () { el.classList.remove("on"); }, 1800);
  }

  function copyText(text, onDone) {
    var legacy = function () {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      var ok = false;
      try { ok = document.execCommand("copy"); } catch (e) {}
      document.body.removeChild(ta);
      if (ok) {
        onDone && onDone();
      } else {
        try { window.prompt("请按 Ctrl+C 复制：", text); } catch (e2) {}
      }
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        onDone && onDone();
      }, legacy);
    } else {
      legacy();
    }
  }

  function burstSparkles(x, y, count) {
    if (reduceMotion) return;
    var colors = ["#ff7eb3", "#78c6ff", "#a78bfa", "#fff1a8"];
    var n = count || 8;
    for (var i = 0; i < n; i++) {
      (function (idx) {
        var sp = document.createElement("span");
        var angle = (Math.PI * 2 * idx) / n + Math.random() * 0.4;
        var dist = 28 + Math.random() * 44;
        var c = colors[idx % colors.length];
        sp.style.cssText =
          "position:fixed;left:" + x + "px;top:" + y + "px;width:9px;height:9px;" +
          "pointer-events:none;z-index:9999;background:" + c + ";" +
          "clip-path:polygon(50% 0%,62% 38%,100% 50%,62% 62%,50% 100%,38% 62%,0% 50%,38% 38%);" +
          "transform:translate(-50%,-50%);transition:transform 0.65s cubic-bezier(.22,1,.36,1),opacity 0.65s ease;";
        document.body.appendChild(sp);
        requestAnimationFrame(function () {
          sp.style.transform =
            "translate(calc(-50% + " + (Math.cos(angle) * dist).toFixed(1) + "px),calc(-50% + " +
            (Math.sin(angle) * dist - 14).toFixed(1) + "px)) rotate(120deg) scale(0.4)";
          sp.style.opacity = "0";
        });
        setTimeout(function () { sp.remove(); }, 680);
      })(i);
    }
  }

  /* =======================================================================
     1. 全站樱花飘落 Canvas（轻量流畅 + 工具坞一键开关）
     ======================================================================= */
  function initSakuraPetals() {
    var canvas = $("#sakuraCanvas");
    if (!canvas || reduceMotion) return;

    if (storeGet("sakura-off", "0") === "1") {
      document.body.classList.add("sakura-off");
    }

    /* 在左下角工具坞注入樱花开关按钮 */
    setTimeout(function () {
      var dock = $(".cute-dock");
      if (!dock || $("#dockSakuraToggle")) return;
      var btn = document.createElement("button");
      btn.type = "button";
      btn.id = "dockSakuraToggle";
      btn.title = "开启/暂停飘落樱花";
      btn.setAttribute("aria-label", "切换飘落樱花特效");
      btn.innerHTML =
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3c2 2.5 3.5 4.8 3.5 7A3.5 3.5 0 0 1 12 13.5 3.5 3.5 0 0 1 8.5 10C8.5 7.8 10 5.5 12 3Z"/><path d="M12 13.5c2.2 0 5.5 1.2 7 3.8-2.6 1.5-5.3 1.2-7-.6-1.7 1.8-4.4 2.1-7 .6 1.5-2.6 4.8-3.8 7-3.8Z"/></svg>';
      btn.addEventListener("click", function () {
        var off = document.body.classList.toggle("sakura-off");
        storeSet("sakura-off", off ? "1" : "0");
        showToast(off ? "已暂停樱花飘落" : "已开启樱花飘落");
      });
      dock.appendChild(btn);
    }, 160);

    var ctx = canvas.getContext("2d");
    if (!ctx) return;

    var w = 0, h = 0, dpr = 1;
    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    resize();
    window.addEventListener("resize", resize, { passive: true });

    var count = window.innerWidth < 760 ? 14 : 24;
    var petals = [];
    function spawn(randomY) {
      return {
        x: Math.random() * (w + 160) - 80,
        y: randomY ? Math.random() * h : -20 - Math.random() * 80,
        size: 6 + Math.random() * 6,
        vy: 0.65 + Math.random() * 0.75,
        vx: -0.35 - Math.random() * 0.45,
        swayAmp: 0.4 + Math.random() * 0.6,
        swayFreq: 0.012 + Math.random() * 0.014,
        phase: Math.random() * Math.PI * 2,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.024,
        alpha: 0.35 + Math.random() * 0.4,
        tint: Math.random() < 0.72 ? "rgba(255,168,205," : "rgba(255,204,226,"
      };
    }
    for (var i = 0; i < count; i++) petals.push(spawn(true));

    var rafId = 0;
    function draw() {
      rafId = requestAnimationFrame(draw);
      if (document.hidden || document.body.classList.contains("sakura-off")) return;

      ctx.clearRect(0, 0, w, h);
      for (var i = 0; i < petals.length; i++) {
        var p = petals[i];
        p.phase += p.swayFreq;
        p.x += p.vx + Math.sin(p.phase) * p.swayAmp;
        p.y += p.vy;
        p.rot += p.vRot;

        if (p.y > h + 24 || p.x < -60) {
          petals[i] = spawn(false);
          petals[i].x = Math.random() * (w + 180);
          continue;
        }

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.tint + p.alpha + ")";
        ctx.beginPath();
        var s = p.size;
        ctx.moveTo(0, -s * 0.65);
        ctx.bezierCurveTo(s * 0.75, -s * 0.45, s * 0.65, s * 0.45, 0, s * 0.72);
        ctx.bezierCurveTo(-s * 0.65, s * 0.45, -s * 0.75, -s * 0.45, 0, -s * 0.65);
        ctx.fill();
        ctx.restore();
      }
    }
    rafId = requestAnimationFrame(draw);
    document.addEventListener("visibilitychange", function () {
      if (!document.hidden && !rafId) rafId = requestAnimationFrame(draw);
    });
  }

  /* =======================================================================
     2. Hero 主视觉 3D 鼠标分层视差、交互标签、随机逛一篇 & Miku 统计按钮
     ======================================================================= */
  function initHeroTilt() {
    var stage = $("#heroParallaxStage") || $(".hero-stage[data-tilt]");
    var heroScope = $(".hero") || stage;
    if (stage && !reduceMotion && !window.matchMedia("(hover: none)").matches) {
      var depthNodes = $$("[data-depth]", stage);
      var targetX = 0;
      var targetY = 0;
      var curX = 0;
      var curY = 0;
      var rafId = 0;

      function tick() {
        curX += (targetX - curX) * 0.14;
        curY += (targetY - curY) * 0.14;

        stage.style.transform =
          "perspective(1000px) rotateY(" + (curX * 8.5).toFixed(2) + "deg) rotateX(" + (-curY * 6.5).toFixed(2) + "deg)";

        for (var i = 0; i < depthNodes.length; i++) {
          var node = depthNodes[i];
          var d = parseFloat(node.getAttribute("data-depth") || "0");
          node.style.setProperty("--px", (curX * d * 22).toFixed(2) + "px");
          node.style.setProperty("--py", (curY * d * 18).toFixed(2) + "px");
        }

        if (Math.abs(targetX - curX) > 0.002 || Math.abs(targetY - curY) > 0.002) {
          rafId = window.requestAnimationFrame(tick);
        } else {
          rafId = 0;
        }
      }

      function scheduleTick() {
        if (!rafId) rafId = window.requestAnimationFrame(tick);
      }

      heroScope.addEventListener("pointermove", function (e) {
        var r = heroScope.getBoundingClientRect();
        targetX = Math.max(-0.6, Math.min(0.6, (e.clientX - r.left) / r.width - 0.5));
        targetY = Math.max(-0.6, Math.min(0.6, (e.clientY - r.top) / r.height - 0.5));
        scheduleTick();
      });

      heroScope.addEventListener("pointerleave", function () {
        targetX = 0;
        targetY = 0;
        scheduleTick();
      });
    }

    $$(".hero-float-chip", stage || document).forEach(function (chip) {
      chip.addEventListener("click", function (e) {
        var action = chip.getAttribute("data-hero-action");
        var r = chip.getBoundingClientRect();
        burstSparkles(r.left + r.width / 2, r.top + r.height / 2, 8);
        if (action === "music") {
          var musicBtn = $("#musicToggle");
          if (musicBtn) musicBtn.click();
        } else {
          var msg = chip.getAttribute("data-toast");
          if (msg) showToast(msg);
        }
        e.stopPropagation();
      });
    });

    var pokeBtn = $("#statPokeMiku");
    if (pokeBtn) {
      pokeBtn.addEventListener("click", function (e) {
        var api = window.__mikuCompanion;
        if (api && api.isReady()) {
          api.setExpression("比心", "收到你的召唤啦！今天也要元气满满哦 ♥");
          var r = pokeBtn.getBoundingClientRect();
          burstSparkles(r.left + r.width / 2, r.top + r.height / 2, 10);
        } else if (window.innerWidth < 1340) {
          if (typeof window.__pjaxGo === "function") window.__pjaxGo("/about/");
          else window.location.href = "/about/";
        } else {
          showToast("初音还在换装准备中，马上就来～");
        }
        e.stopPropagation();
      });
    }

    var roamBtn = $("#heroRoamBtn");
    var roamData = $("#homeRoamUrls");
    if (roamBtn && roamData) {
      var urls = [];
      try { urls = JSON.parse(roamData.textContent || "[]"); } catch (e) {}
      roamBtn.addEventListener("click", function () {
        var nextUrl = urls.length ? urls[Math.floor(Math.random() * urls.length)] : "/archives/";
        if (typeof window.__pjaxGo === "function") window.__pjaxGo(nextUrl);
        else window.location.href = nextUrl;
      });
    }
  }

  /* =======================================================================
     3. 首页拍立得贴纸角色浮卡 & 工具坞收起开关
     ======================================================================= */
  var activeStickerPop = null;
  var stickerDocBound = false;
  function closeActiveStickerPopover() {
    if (!activeStickerPop) return;
    activeStickerPop.remove();
    activeStickerPop = null;
  }

  function initStickerPopover() {
    closeActiveStickerPopover();
    var stickers = $$(".deco-polaroid");
    if (!stickers.length) return;

    if (storeGet("stickers-hidden", "0") === "1") {
      document.body.classList.add("stickers-hidden");
    }

    function attachDockToggle() {
      var dock = $(".cute-dock");
      if (!dock || $("#dockStickerToggle")) return;
      if (window.innerWidth < 1520) return;

      var btn = document.createElement("button");
      btn.type = "button";
      btn.id = "dockStickerToggle";
      btn.className = "dock-sticker-btn";
      btn.title = "隐藏/显示两侧角色贴纸";
      btn.setAttribute("aria-label", "切换两侧角色贴纸显示");
      btn.innerHTML =
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="1.5"/><path d="m21 15-4.5-4.5L7 20"/></svg>';
      btn.addEventListener("click", function () {
        var hidden = document.body.classList.toggle("stickers-hidden");
        storeSet("stickers-hidden", hidden ? "1" : "0");
        showToast(hidden ? "已收起两侧角色贴纸" : "已展开两侧角色贴纸");
      });
      dock.appendChild(btn);
    }
    setTimeout(attachDockToggle, 120);

    function closePopover() {
      closeActiveStickerPopover();
    }

    function openPopover(btn) {
      closePopover();

      var name = btn.getAttribute("data-sticker-name") || "";
      var anime = btn.getAttribute("data-sticker-anime") || "";
      var quote = btn.getAttribute("data-sticker-quote") || "";
      var img = btn.getAttribute("data-sticker-img") || "";
      var baike = btn.getAttribute("data-sticker-baike") || "";
      var postUrl = btn.getAttribute("data-sticker-post") || "";

      var pop = document.createElement("div");
      activeStickerPop = pop;
      pop.className = "sticker-popover";
      pop.setAttribute("role", "dialog");
      pop.setAttribute("aria-label", name + " 角色档案");

      var actionsHtml = "";
      if (postUrl) {
        actionsHtml += '<a class="is-primary" href="' + esc(postUrl) + '">读相关长评 →</a>';
      }
      if (baike) {
        actionsHtml +=
          '<a class="is-secondary" href="' + esc(baike) + '" target="_blank" rel="noopener noreferrer">查看百科 ↗</a>';
      }

      pop.innerHTML =
        '<div class="sticker-pop-head">' +
          '<img class="sticker-pop-thumb" src="' + esc(img) + '" alt="' + esc(name) + '">' +
          '<div class="sticker-pop-meta"><h4>' + esc(name) + '</h4><span>' + esc(anime) + '</span></div>' +
          '<button type="button" class="sticker-pop-close" aria-label="关闭">×</button>' +
        '</div>' +
        '<p class="sticker-pop-quote">“' + esc(quote) + '”</p>' +
        '<div class="sticker-pop-actions">' + actionsHtml + '</div>';

      document.body.appendChild(pop);

      var rect = btn.getBoundingClientRect();
      var pw = 320;
      var left = rect.left < window.innerWidth / 2 ? rect.right + 14 : rect.left - pw - 14;
      left = Math.max(16, Math.min(window.innerWidth - pw - 16, left));
      var top = Math.max(76, Math.min(window.innerHeight - 250, rect.top));
      pop.style.left = left + "px";
      pop.style.top = top + "px";

      requestAnimationFrame(function () {
        if (pop) pop.classList.add("is-open");
      });

      pop.querySelector(".sticker-pop-close").addEventListener("click", closePopover);
    }

    stickers.forEach(function (btn) {
      btn.addEventListener("click", function (e) {
        e.stopPropagation();
        openPopover(btn);
      });
    });

    if (!stickerDocBound) {
      stickerDocBound = true;
      document.addEventListener("click", function (e) {
        if (activeStickerPop && !activeStickerPop.contains(e.target) && !e.target.closest(".deco-polaroid")) {
          closeActiveStickerPopover();
        }
      });

      document.addEventListener("keydown", function (e) {
        if (e.key === "Escape") closeActiveStickerPopover();
      });
    }
  }

  /* =======================================================================
     4. 推荐作品页：3D 翻面卡片、随机抽一部、游戏卡带展柜、角色吐槽气泡
     ======================================================================= */
  function initWorksPage() {
    var grid = $("#worksFlipGrid");
    if (!grid) return;

    var cards = $$(".work-flip-card", grid);

    function toggleFlip(card, force) {
      var inner = card.querySelector(".work-flip-inner");
      var next = typeof force === "boolean" ? force : !card.classList.contains("is-flipped");
      card.classList.toggle("is-flipped", next);
      if (inner) inner.setAttribute("aria-pressed", next ? "true" : "false");
    }

    cards.forEach(function (card) {
      var inner = card.querySelector(".work-flip-inner");
      if (!inner) return;

      inner.addEventListener("click", function (e) {
        if (e.target.closest("a")) return;
        toggleFlip(card);
      });

      inner.addEventListener("keydown", function (e) {
        if (e.key === "Enter" || e.key === " ") {
          if (e.target.closest("a")) return;
          e.preventDefault();
          toggleFlip(card);
        }
      });
    });

    var randomBtn = $("#worksRandomBtn");
    if (randomBtn && cards.length) {
      var lastPick = -1;
      randomBtn.addEventListener("click", function () {
        cards.forEach(function (c) {
          c.classList.remove("is-picked");
          toggleFlip(c, false);
        });
        var idx = Math.floor(Math.random() * cards.length);
        if (cards.length > 1 && idx === lastPick) idx = (idx + 1) % cards.length;
        lastPick = idx;
        var chosen = cards[idx];
        chosen.classList.add("is-picked");
        chosen.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "center" });
        setTimeout(function () {
          toggleFlip(chosen, true);
          var r = chosen.getBoundingClientRect();
          burstSparkles(r.left + r.width / 2, r.top + 80, 10);
        }, reduceMotion ? 20 : 320);
      });
    }

    var cartridges = $$("#gameCartridgeList .game-cartridge");
    cartridges.forEach(function (item) {
      var head = item.querySelector(".game-cartridge-head");
      if (!head) return;
      head.addEventListener("click", function () {
        var open = item.classList.toggle("is-open");
        head.setAttribute("aria-expanded", open ? "true" : "false");
      });
    });

    var artBtns = $$(".works-art[data-art-lines]");
    var artBubble = null;
    function closeArtBubble() {
      if (artBubble) { artBubble.remove(); artBubble = null; }
    }
    artBtns.forEach(function (btn) {
      var lineIdx = 0;
      btn.addEventListener("click", function (e) {
        e.stopPropagation();
        closeArtBubble();
        var name = btn.getAttribute("data-art-name") || "";
        var baike = btn.getAttribute("data-art-baike") || "";
        var lines = [];
        try { lines = JSON.parse(btn.getAttribute("data-art-lines") || "[]"); } catch (err) {}
        var line = lines[lineIdx % Math.max(1, lines.length)] || "来看我喜欢的作品吧～";
        lineIdx++;

        artBubble = document.createElement("div");
        artBubble.className = "art-bubble";
        artBubble.innerHTML =
          "<strong>" + esc(name) + "</strong>" +
          "<span>" + esc(line) + "</span>" +
          (baike ? '<br><a href="' + esc(baike) + '" target="_blank" rel="noopener noreferrer">查看百科 ↗</a>' : "");
        document.body.appendChild(artBubble);

        var r = btn.getBoundingClientRect();
        var left = r.left < window.innerWidth / 2 ? r.right + 10 : r.left - 256;
        left = Math.max(16, Math.min(window.innerWidth - 264, left));
        var top = Math.max(78, Math.min(window.innerHeight - 160, r.top + 12));
        artBubble.style.left = left + "px";
        artBubble.style.top = top + "px";
      });
    });
    document.addEventListener("click", function (e) {
      if (artBubble && !artBubble.contains(e.target) && !e.target.closest(".works-art")) {
        closeArtBubble();
      }
    });
  }

  /* =======================================================================
     5. 关于我页：兴趣手账抽屉 + 双偶像点击切台词
     ======================================================================= */
  function initAboutPage() {
    var dataEl = $("#aboutInterestsData");
    var tabs = $$("#interestTabs .interest-tab");
    if (dataEl && tabs.length) {
      var list = [];
      try { list = JSON.parse(dataEl.textContent || "[]"); } catch (e) {}
      var titleEl = $("#interestNoteTitle");
      var bodyEl = $("#interestNoteBody");
      var chipsEl = $("#interestNoteChips");

      tabs.forEach(function (tab) {
        tab.addEventListener("click", function () {
          var idx = parseInt(tab.getAttribute("data-interest-idx"), 10);
          var item = list[idx];
          if (!item) return;

          tabs.forEach(function (t) {
            var active = t === tab;
            t.classList.toggle("is-active", active);
            t.setAttribute("aria-selected", active ? "true" : "false");
          });
          if (titleEl) titleEl.textContent = item.title || "";
          if (bodyEl) bodyEl.textContent = item.note || "";
          if (chipsEl) {
            chipsEl.innerHTML = (item.chips || []).map(function (c) {
              return '<span class="interest-chip">' + esc(c) + "</span>";
            }).join("");
          }
        });
      });
    }

    var units = $$("#idolStage .idol-unit");
    units.forEach(function (unit) {
      var lines = [];
      try { lines = JSON.parse(unit.getAttribute("data-idol-lines") || "[]"); } catch (e) {}
      var idx = 0;

      var avatarBtn = unit.querySelector(".idol-avatar-btn");
      var speechText = unit.querySelector(".idol-speech-text");
      if (!avatarBtn || !speechText) return;

      avatarBtn.addEventListener("click", function () {
        if (!lines.length) return;
        idx = (idx + 1) % lines.length;
        speechText.textContent = lines[idx];
        unit.classList.remove("is-bouncing");
        void unit.offsetWidth;
        unit.classList.add("is-bouncing");
      });
    });
  }

  /* =======================================================================
     6. 友人帐：点击夜空召唤萤火虫 + 空白契约纸一键复制
     ======================================================================= */
  function initFriendsPage() {
    var nyanko = $("#friendsNyanko");
    if (nyanko) {
      var nyankoLines = [
        "喵哈哈！想把名字写进友人帐吗？记得带上七辻屋的馒头～",
        "夏目那家伙不在，这里的空白契约就由本大爷暂时代管啦！",
        "点下面任意一张契约纸，就可以一键复制北塔的友链名片哦。"
      ];
      var nIdx = 0;
      nyanko.addEventListener("click", function (e) {
        showToast(nyankoLines[nIdx % nyankoLines.length]);
        nIdx++;
        var r = nyanko.getBoundingClientRect();
        burstSparkles(r.left + r.width / 2, r.top + r.height / 2, 7);
        e.stopPropagation();
      });
    }

    var hero = $(".friends-hero");
    if (hero && !reduceMotion) {
      hero.style.cursor = "pointer";
      hero.addEventListener("click", function (e) {
        var r = hero.getBoundingClientRect();
        var bx = e.clientX - r.left;
        var by = e.clientY - r.top;
        for (var i = 0; i < 6; i++) {
          var ff = document.createElement("span");
          ff.className = "friends-firefly-burst";
          ff.style.left = bx + "px";
          ff.style.top = by + "px";
          ff.style.setProperty("--fx", ((Math.random() - 0.5) * 140).toFixed(0) + "px");
          ff.style.setProperty("--fy", (-30 - Math.random() * 80).toFixed(0) + "px");
          hero.appendChild(ff);
          setTimeout((function (node) { return function () { node.remove(); }; })(ff), 2300);
        }
      });
    }

    var drawer = $("#contractDrawer");
    var codeEl = $("#contractCode");
    var copyBtn = $("#contractCopyBtn");
    var closeBtn = $("#contractCloseBtn");
    var fmtBtns = $$(".contract-fmt");
    var openBtns = $$("[data-open-contract]");
    if (!drawer || !codeEl) return;

    var CARD = {
      yaml:
        "- name: 北塔の二次元小站\n" +
        '  url: "https://JJDBT.github.io/"\n' +
        "  desc: 记录我喜欢的动画、角色与技术折腾\n" +
        '  avatar: "https://JJDBT.github.io/tupian/avatar-96.png"',
      json: JSON.stringify({
        name: "北塔の二次元小站",
        url: "https://JJDBT.github.io/",
        desc: "记录我喜欢的动画、角色与技术折腾",
        avatar: "https://JJDBT.github.io/tupian/avatar-96.png"
      }, null, 2),
      text:
        "站点名称：北塔の二次元小站\n" +
        "站点链接：https://JJDBT.github.io/\n" +
        "站点简介：记录我喜欢的动画、角色与技术折腾\n" +
        "站点头像：https://JJDBT.github.io/tupian/avatar-96.png"
    };

    var curFmt = "yaml";
    function paintCode(fmt) {
      curFmt = CARD[fmt] ? fmt : "yaml";
      codeEl.textContent = CARD[curFmt];
      fmtBtns.forEach(function (b) {
        b.classList.toggle("is-active", b.getAttribute("data-fmt") === curFmt);
      });
    }
    paintCode("yaml");

    openBtns.forEach(function (btn) {
      btn.addEventListener("click", function () {
        drawer.hidden = false;
        drawer.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "nearest" });
      });
    });

    if (closeBtn) {
      closeBtn.addEventListener("click", function () { drawer.hidden = true; });
    }

    fmtBtns.forEach(function (btn) {
      btn.addEventListener("click", function () {
        paintCode(btn.getAttribute("data-fmt"));
      });
    });

    if (copyBtn) {
      copyBtn.addEventListener("click", function () {
        copyText(CARD[curFmt], function () {
          showToast("已复制 " + curFmt.toUpperCase() + " 格式友链名片 ✓");
          var r = copyBtn.getBoundingClientRect();
          burstSparkles(r.left + r.width / 2, r.top, 8);
        });
      });
    }
  }

  /* =======================================================================
     7. 文章页文末回应贴纸
     ======================================================================= */
  function initPostReactions() {
    var box = $("#postReactions");
    if (!box) return;
    var key = "post-reacts:" + (box.getAttribute("data-post-key") || window.location.pathname);
    var saved = {};
    try { saved = JSON.parse(storeGet(key, "{}")) || {}; } catch (e) {}

    var btns = $$(".reaction-btn", box);
    btns.forEach(function (btn) {
      var type = btn.getAttribute("data-react");
      var countEl = btn.querySelector("[data-react-count]");
      var n = parseInt(saved[type] || 0, 10) || 0;
      if (countEl) countEl.textContent = n;
      if (n > 0) btn.classList.add("is-active");

      btn.addEventListener("click", function () {
        n++;
        saved[type] = n;
        storeSet(key, JSON.stringify(saved));
        if (countEl) countEl.textContent = n;
        btn.classList.add("is-active");
        var r = btn.getBoundingClientRect();
        burstSparkles(r.left + r.width / 2, r.top, 6);
        if (n === 1) showToast("谢谢你的回应贴纸 ♥");
      });
    });
  }

  /* =======================================================================
     8. 归档页：随机漫游一篇
     ======================================================================= */
  function initArchiveRandom() {
    var btn = $("#archiveRandomBtn");
    var dataEl = $("#allPostsData");
    if (!btn || !dataEl) return;
    var posts = [];
    try { posts = JSON.parse(dataEl.textContent || "[]"); } catch (e) {}
    if (!posts.length) return;

    btn.addEventListener("click", function () {
      var pick = posts[Math.floor(Math.random() * posts.length)];
      if (pick && pick.u) {
        if (typeof window.__pjaxGo === "function") window.__pjaxGo(pick.u);
        else window.location.href = pick.u;
      }
    });
  }

  /* =======================================================================
     9. 初音未来悬浮互动菜单（7 种表情 + 摸摸头 + 初音荐文）
     ======================================================================= */
  function initMikuMenu() {
    var wrap = $("#mikuMenuWrap");
    if (!wrap || window.innerWidth < 1340) return;

    var built = false;
    var cachedSearch = null;

    function buildMenu(api) {
      if (built) return;
      built = true;

      var exprs = api.expressions || [];
      var exprButtonsHtml = exprs.map(function (ex) {
        return '<button type="button" class="miku-expr-btn" data-miku-expr="' + esc(ex.name) + '">' + esc(ex.label) + "</button>";
      }).join("") +
        '<button type="button" class="miku-expr-btn is-active" data-miku-expr="默认">默认</button>';

      wrap.innerHTML =
        '<div class="miku-menu-panel" id="mikuMenuPanel">' +
          '<div class="miku-panel-title"><span>初音小助手</span><small>换个表情</small></div>' +
          '<div class="miku-expr-grid">' + exprButtonsHtml + "</div>" +
          '<div class="miku-quick-row">' +
            '<button type="button" class="miku-quick-btn" id="mikuPatBtn">摸摸头</button>' +
            '<button type="button" class="miku-quick-btn" id="mikuRecBtn">初音荐文</button>' +
          "</div>" +
        "</div>" +
        '<button type="button" class="miku-menu-toggle" id="mikuMenuToggle" aria-expanded="false" aria-controls="mikuMenuPanel">' +
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>' +
          "<span>互动</span>" +
        "</button>";

      wrap.classList.add("is-ready");

      var toggleBtn = $("#mikuMenuToggle");
      toggleBtn.addEventListener("click", function (e) {
        e.stopPropagation();
        var open = wrap.classList.toggle("is-open");
        toggleBtn.setAttribute("aria-expanded", open ? "true" : "false");
      });

      document.addEventListener("click", function (e) {
        if (!wrap.contains(e.target) && wrap.classList.contains("is-open")) {
          wrap.classList.remove("is-open");
          toggleBtn.setAttribute("aria-expanded", "false");
        }
      });

      var exprBtns = $$(".miku-expr-btn", wrap);
      exprBtns.forEach(function (btn) {
        btn.addEventListener("click", function (e) {
          e.stopPropagation();
          var name = btn.getAttribute("data-miku-expr");
          exprBtns.forEach(function (b) { b.classList.toggle("is-active", b === btn); });
          api.setExpression(name === "默认" ? "" : name);
        });
      });

      var patBtn = $("#mikuPatBtn");
      if (patBtn) {
        patBtn.addEventListener("click", function (e) {
          e.stopPropagation();
          exprBtns.forEach(function (b) {
            b.classList.toggle("is-active", b.getAttribute("data-miku-expr") === "脸红");
          });
          api.setExpression("脸红", "唔…突然摸头什么的，头发会乱掉啦！(//▽//)");
          var sr = api.getStageRect && api.getStageRect();
          if (sr) burstSparkles(sr.left + sr.width * 0.5, sr.top + sr.height * 0.28, 9);
        });
      }

      var recBtn = $("#mikuRecBtn");
      if (recBtn) {
        recBtn.addEventListener("click", function (e) {
          e.stopPropagation();
          var recommend = function (list) {
            if (!list || !list.length) {
              api.say("站里文章还藏着好多故事，点击「文章」去看看吧！");
              return;
            }
            var pick = list[Math.floor(Math.random() * list.length)];
            var url = pick.url || pick.path || "/archives/";
            var title = pick.title || "一篇有趣的文章";
            api.setExpression("前倾");
            api.say(
              '我帮你挑了一篇，快来看看吧：<br><a class="moe-bubble-rec" href="' + esc(url) + '">' + esc(title) + " →</a>",
              { allowHtml: true, duration: 7600 }
            );
          };

          if (cachedSearch) {
            recommend(cachedSearch);
          } else {
            fetch("/search.json")
              .then(function (r) { return r.json(); })
              .then(function (data) {
                cachedSearch = Array.isArray(data) ? data : (data.posts || []);
                recommend(cachedSearch);
              })
              .catch(function () {
                recommend([]);
              });
          }
        });
      }
    }

    document.addEventListener("miku:ready", function () {
      if (window.__mikuCompanion) buildMenu(window.__mikuCompanion);
    });

    var tries = 0;
    var poll = setInterval(function () {
      if (window.__mikuCompanion && window.__mikuCompanion.isReady()) {
        clearInterval(poll);
        buildMenu(window.__mikuCompanion);
      } else if (++tries > 40) {
        clearInterval(poll);
      }
    }, 350);
  }

  /* =======================================================================
     10. 首页双开门角色互动橱窗
     ======================================================================= */
  function initShowcaseWindow() {
    var stage = $("#showcaseStage");
    var dataEl = $("#homeShowcaseData");
    var doorsBtn = $("#showcaseDoorsBtn");
    if (!stage || !dataEl || !doorsBtn) return;

    var chars = [];
    try { chars = JSON.parse(dataEl.textContent || "[]"); } catch (e) {}
    if (!chars.length) return;

    var charWrap = $("#showcaseCharWrap");
    var charImg = $("#showcaseCharImg");
    var nameEl = $("#showcaseName");
    var animeEl = $("#showcaseAnime");
    var greetingEl = $("#showcaseGreeting");
    var postLinkEl = $("#showcasePostLink");
    var nextBtn = $("#showcaseNextBtn");
    var closeBtn = $("#showcaseCloseBtn");
    var idx = 0;

    function renderChar(i) {
      idx = (i + chars.length) % chars.length;
      var c = chars[idx];
      if (charImg) { charImg.src = c.img; charImg.alt = c.name || ""; }
      if (nameEl) nameEl.textContent = c.name || "";
      if (animeEl) animeEl.textContent = c.anime || "";
      if (greetingEl) greetingEl.textContent = c.greeting || "";
      if (postLinkEl) postLinkEl.href = c.postUrl || "/works/";
      if (charWrap) {
        charWrap.classList.remove("is-pop");
        void charWrap.offsetWidth;
        charWrap.classList.add("is-pop");
      }
    }

    doorsBtn.addEventListener("click", function () {
      var isOpen = stage.classList.contains("is-open");
      if (isOpen) return;
      stage.classList.add("is-open");
      doorsBtn.setAttribute("aria-expanded", "true");
      renderChar(idx);
      var r = stage.getBoundingClientRect();
      burstSparkles(r.left + r.width / 2, r.top + r.height / 2, 10);
    });

    if (nextBtn) {
      nextBtn.addEventListener("click", function () {
        renderChar(idx + 1);
        var r = nextBtn.getBoundingClientRect();
        burstSparkles(r.left + r.width / 2, r.top, 7);
      });
    }

    if (closeBtn) {
      closeBtn.addEventListener("click", function () {
        stage.classList.remove("is-open");
        doorsBtn.setAttribute("aria-expanded", "false");
        idx = (idx + 1) % chars.length;
      });
    }
  }

  /* =======================================================================
     10b. 首页右侧：二次元便签墙（角色种子便签 + 临时便利贴 + 贴星点赞）
     ======================================================================= */
  function initGuestbook() {
    var listEl = $("#gbList");
    var formEl = $("#gbForm");
    var seedsEl = $("#homeGuestbookSeeds");
    if (!listEl || !formEl) return;

    var STORAGE_KEY = "beita-guestbook-v1";
    var STARS_KEY = "beita-guestbook-stars-v1";
    var seeds = [];
    try { seeds = JSON.parse((seedsEl && seedsEl.textContent) || "[]"); } catch (e) {}

    function loadJson(key, fallback) {
      try {
        var raw = localStorage.getItem(key);
        return raw ? JSON.parse(raw) : fallback;
      } catch (e) {
        return fallback;
      }
    }

    function saveJson(key, val) {
      try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) {}
    }

    function esc(str) {
      return String(str || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
    }

    var countEl = $("#gbCount");
    var composer = $("#gbComposer");
    var toggleBtn = $("#gbToggleFormBtn");
    var cancelBtn = $("#gbCancelBtn");
    var nickEl = $("#gbNick");
    var msgEl = $("#gbMsg");
    var moodBtns = $$(".gb-mood-btn", formEl);
    var colorBtns = $$(".gb-color-btn", formEl);
    var currentMood = "路过打卡";
    var currentColor = "pink";

    function setComposerOpen(open) {
      if (!composer || !toggleBtn) return;
      composer.hidden = !open;
      toggleBtn.setAttribute("aria-expanded", open ? "true" : "false");
      if (open && msgEl) {
        setTimeout(function () { msgEl.focus(); }, 40);
      }
    }

    if (toggleBtn) {
      toggleBtn.addEventListener("click", function () {
        setComposerOpen(composer ? composer.hidden : true);
      });
    }

    if (cancelBtn) {
      cancelBtn.addEventListener("click", function () {
        setComposerOpen(false);
      });
    }

    colorBtns.forEach(function (btn) {
      btn.addEventListener("click", function () {
        colorBtns.forEach(function (b) { b.classList.remove("is-active"); });
        btn.classList.add("is-active");
        currentColor = btn.getAttribute("data-color") || "pink";
        if (composer) {
          composer.classList.remove("note-pink", "note-yellow", "note-mint", "note-violet");
          composer.classList.add("note-" + currentColor);
        }
      });
    });

    moodBtns.forEach(function (btn) {
      btn.addEventListener("click", function () {
        moodBtns.forEach(function (b) { b.classList.remove("is-active"); });
        btn.classList.add("is-active");
        currentMood = btn.getAttribute("data-mood") || "路过打卡";
      });
    });

    function renderNotes() {
      var userNotes = loadJson(STORAGE_KEY, []);
      if (!Array.isArray(userNotes)) userNotes = [];
      var starsMap = loadJson(STARS_KEY, {});
      if (!starsMap || typeof starsMap !== "object") starsMap = {};

      var palette = ["pink", "yellow", "mint", "violet"];
      var all = userNotes.map(function (n, i) {
        return {
          id: n.id,
          nick: n.nick,
          mood: n.mood,
          color: n.color || palette[i % palette.length],
          pin: n.pin || (i % 2 === 0 ? "tape" : "tack"),
          time: n.time,
          msg: n.msg,
          isOwn: true
        };
      }).concat(seeds.map(function (s, i) {
        return {
          id: s.id,
          nick: s.nick,
          mood: s.mood,
          color: s.color || palette[i % palette.length],
          pin: s.pin || (i % 2 === 0 ? "tape" : "tack"),
          time: s.time,
          msg: s.msg,
          isOwn: false
        };
      }));

      if (countEl) countEl.textContent = all.length + " 张";

      if (!all.length) {
        listEl.innerHTML = '<p class="gb-empty">便签墙还是空的，点击上方按钮贴第一张吧～</p>';
        return;
      }

      listEl.innerHTML = all.map(function (item, i) {
        var noteId = String(item.id);
        var starState = starsMap[noteId] || { count: (i === 0 ? 5 : (i === 1 ? 3 : 2)), liked: false };
        var pinHtml = item.pin === "tack"
          ? '<span class="note-tack" aria-hidden="true"></span>'
          : '<span class="note-tape" aria-hidden="true"></span>';
        var tempBadge = item.isOwn ? '<span class="note-temp-tag">临时</span>' : "";
        var delBtn = item.isOwn
          ? '<button type="button" class="gb-del-btn" data-id="' + esc(noteId) + '" title="撕下这张临时便签" aria-label="撕下临时便签">×</button>'
          : "";
        return (
          '<article class="sticky-note note-' + esc(item.color) + (item.isOwn ? " is-own" : "") + '">' +
            pinHtml +
            '<div class="sticky-note-head">' +
              '<strong class="sticky-note-nick">' + esc(item.nick || "路过旅人") + "</strong>" +
              tempBadge +
              '<span class="sticky-note-mood">' + esc(item.mood || "路过打卡") + "</span>" +
              delBtn +
            "</div>" +
            '<p class="sticky-note-msg">' + esc(item.msg) + "</p>" +
            '<div class="sticky-note-foot">' +
              '<span class="sticky-note-time">' + esc(item.time || "") + "</span>" +
              '<button type="button" class="note-star-btn' + (starState.liked ? " is-liked" : "") + '" data-star-id="' + esc(noteId) + '">' +
                '<span>' + (starState.liked ? "★" : "☆") + "</span> " +
                '<span class="note-star-num">' + starState.count + "</span>" +
              "</button>" +
            "</div>" +
          "</article>"
        );
      }).join("");
    }

    listEl.addEventListener("click", function (e) {
      var delBtn = e.target.closest(".gb-del-btn");
      if (delBtn) {
        var id = delBtn.getAttribute("data-id");
        var notes = loadJson(STORAGE_KEY, []);
        if (!Array.isArray(notes)) notes = [];
        notes = notes.filter(function (n) { return String(n.id) !== String(id); });
        saveJson(STORAGE_KEY, notes);
        renderNotes();
        showToast("已撕下这张临时便签");
        return;
      }

      var starBtn = e.target.closest(".note-star-btn");
      if (starBtn) {
        var sid = String(starBtn.getAttribute("data-star-id") || "");
        var starsMap = loadJson(STARS_KEY, {});
        if (!starsMap || typeof starsMap !== "object") starsMap = {};
        var curNum = parseInt((starBtn.querySelector(".note-star-num") || {}).textContent || "0", 10) || 0;
        var cur = starsMap[sid] || { count: curNum, liked: false };
        if (cur.liked) {
          cur.liked = false;
          cur.count = Math.max(0, cur.count - 1);
        } else {
          cur.liked = true;
          cur.count += 1;
          var r = starBtn.getBoundingClientRect();
          burstSparkles(r.left + r.width / 2, r.top, 6);
        }
        starsMap[sid] = cur;
        saveJson(STARS_KEY, starsMap);
        renderNotes();
      }
    });

    formEl.addEventListener("submit", function (e) {
      e.preventDefault();
      var text = (msgEl && msgEl.value || "").trim();
      if (!text) return;
      var nick = (nickEl && nickEl.value || "").trim() || "路过旅人";
      var now = new Date();
      var mm = String(now.getMonth() + 1).padStart(2, "0");
      var dd = String(now.getDate()).padStart(2, "0");
      var hh = String(now.getHours()).padStart(2, "0");
      var mi = String(now.getMinutes()).padStart(2, "0");
      var notes = loadJson(STORAGE_KEY, []);
      if (!Array.isArray(notes)) notes = [];
      notes.unshift({
        id: "u-" + Date.now(),
        nick: nick,
        mood: currentMood,
        color: currentColor,
        pin: Math.random() > 0.5 ? "tape" : "tack",
        time: mm + "-" + dd + " " + hh + ":" + mi,
        msg: text
      });
      if (notes.length > 24) notes = notes.slice(0, 24);
      saveJson(STORAGE_KEY, notes);
      if (msgEl) msgEl.value = "";
      setComposerOpen(false);
      renderNotes();
      var r = listEl.getBoundingClientRect();
      burstSparkles(r.left + r.width / 2, r.top + 30, 10);
      showToast("临时便签已贴上墙 ✨");
    });

    renderNotes();
  }

  /* =======================================================================
     11. 右上角「旋转瓷碟」二次元音乐播放器
     ======================================================================= */
  function initMusicPlayer() {
    var toggle = $("#musicToggle");
    var pop = $("#musicPopover");
    var dataEl = $("#siteMusicData");
    if (!toggle || !pop || !dataEl) return;

    var tracks = [];
    try { tracks = JSON.parse(dataEl.textContent || "[]"); } catch (e) {}
    if (!tracks.length) return;

    var curIdx = Math.max(0, Math.min(tracks.length - 1, parseInt(storeGet("music-idx", "0"), 10) || 0));
    var vol = parseFloat(storeGet("music-vol", "0.75"));
    if (isNaN(vol) || vol < 0 || vol > 1) vol = 0.75;

    var audio = new Audio();
    audio.preload = "none";
    audio.volume = vol;
    try { audio.setAttribute("referrerpolicy", "no-referrer"); } catch (e) {}

    var isPlaying = false;

    function fmtTime(sec) {
      if (!isFinite(sec) || sec < 0) return "0:00";
      var m = Math.floor(sec / 60);
      var s = Math.floor(sec % 60);
      return m + ":" + (s < 10 ? "0" + s : s);
    }

    function trackUrl(t) {
      if (t.src) return t.src;
      if (t.neteaseId) return "https://music.163.com/song/media/outer/url?id=" + encodeURIComponent(t.neteaseId) + ".mp3";
      return "";
    }

    pop.innerHTML =
      '<div class="music-pop-head" id="musicPopHead">' +
        '<span class="music-pop-title"><span class="music-mini-disc" aria-hidden="true"></span>二次元歌单</span>' +
        '<button type="button" class="music-close-btn" id="musicCloseBtn" aria-label="收起播放器">×</button>' +
      '</div>' +
      '<div class="music-now-box">' +
        '<strong class="music-now-name" id="musicNowName"></strong>' +
        '<span class="music-now-sub" id="musicNowSub"></span>' +
      '</div>' +
      '<div class="music-progress-row">' +
        '<span class="music-time" id="musicTimeCur">0:00</span>' +
        '<div class="music-seek" id="musicSeek" role="slider" aria-label="播放进度" tabindex="0"><div class="music-seek-track"><div class="music-seek-fill" id="musicSeekFill"></div></div></div>' +
        '<span class="music-time" id="musicTimeDur">0:00</span>' +
      '</div>' +
      '<div class="music-controls">' +
        '<div class="music-ctrl-group">' +
          '<button type="button" class="music-ctrl-btn" id="musicPrevBtn" aria-label="上一首" title="上一首">' +
            '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 6h2v12H6zm3.5 6 8.5 6V6z"/></svg>' +
          '</button>' +
          '<button type="button" class="music-ctrl-btn is-main" id="musicPlayBtn" aria-label="播放或暂停" title="播放 / 暂停">' +
            '<svg class="icon-play" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>' +
          '</button>' +
          '<button type="button" class="music-ctrl-btn" id="musicNextBtn" aria-label="下一首" title="下一首">' +
            '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M16 6h2v12h-2zm-10 12 8.5-6L6 6z"/></svg>' +
          '</button>' +
        '</div>' +
        '<div class="music-vol-wrap">' +
          '<button type="button" class="music-mute-btn" id="musicMuteBtn" aria-label="静音或取消静音" title="静音 / 取消静音"></button>' +
          '<input class="music-vol" id="musicVol" type="range" min="0" max="1" step="0.05" value="' + vol + '" style="--vol-pct:' + Math.round(vol * 100) + '%" aria-label="音量">' +
        '</div>' +
      '</div>' +
      '<ul class="music-list" id="musicList">' +
        tracks.map(function (t, i) {
          return '<li><button type="button" class="music-track-btn" data-track-idx="' + i + '">' +
            '<span class="music-track-title">' + esc(t.title) + '</span>' +
            '<span class="music-track-from">' + esc(t.from || "") + '</span>' +
          '</button></li>';
        }).join("") +
      '</ul>';

    var popHead = $("#musicPopHead");
    var nowName = $("#musicNowName");
    var nowSub = $("#musicNowSub");
    var curEl = $("#musicTimeCur");
    var durEl = $("#musicTimeDur");
    var seekEl = $("#musicSeek");
    var seekFill = $("#musicSeekFill");
    var playBtn = $("#musicPlayBtn");
    var listBtns = $$(".music-track-btn", pop);

    function paintTrackInfo() {
      var t = tracks[curIdx] || {};
      nowName.textContent = t.title || "";
      nowSub.textContent = (t.artist ? t.artist + " · " : "") + (t.from || "");
      listBtns.forEach(function (b, i) { b.classList.toggle("is-active", i === curIdx); });
    }

    function paintPlayState(playing) {
      isPlaying = playing;
      toggle.classList.toggle("is-playing", playing);
      popHead.classList.toggle("is-playing", playing);
      playBtn.innerHTML = playing
        ? '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 5h4v14H6zm8 0h4v14h-4z"/></svg>'
        : '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>';
    }

    function loadAndPlay(idx, autoplay) {
      curIdx = (idx + tracks.length) % tracks.length;
      storeSet("music-idx", curIdx);
      paintTrackInfo();
      seekFill.style.width = "0%";
      curEl.textContent = "0:00";
      durEl.textContent = "0:00";

      var t = tracks[curIdx];
      var url = trackUrl(t);
      if (!url) return;
      audio.src = url;
      if (autoplay) {
        var p = audio.play();
        if (p && typeof p.then === "function") {
          p.then(function () {
            paintPlayState(true);
          }).catch(function () {
            paintPlayState(false);
            if (t.localHint) {
              showToast("该曲目需将 MP3 放到 source/music/ 目录哦～");
            } else {
              showToast("这首外链暂时无法播放，可试试切下一首");
            }
          });
        }
      }
    }

    audio.addEventListener("timeupdate", function () {
      var d = audio.duration || 0;
      var c = audio.currentTime || 0;
      curEl.textContent = fmtTime(c);
      durEl.textContent = fmtTime(d);
      if (d > 0) seekFill.style.width = ((c / d) * 100).toFixed(1) + "%";
    });

    audio.addEventListener("ended", function () {
      loadAndPlay(curIdx + 1, true);
    });

    audio.addEventListener("error", function () {
      if (!isPlaying && !audio.src) return;
      paintPlayState(false);
      var t = tracks[curIdx] || {};
      if (t.localHint) {
        showToast("这首暂未放入本地 MP3（见 source/music/README.txt）");
      } else {
        showToast("当前曲目资源加载失败，试试下一首吧");
      }
    });

    paintTrackInfo();
    paintPlayState(false);

    toggle.addEventListener("click", function (e) {
      e.stopPropagation();
      var willOpen = pop.hidden;
      pop.hidden = !willOpen;
      toggle.setAttribute("aria-expanded", willOpen ? "true" : "false");
    });

    $("#musicCloseBtn").addEventListener("click", function (e) {
      e.stopPropagation();
      pop.hidden = true;
      toggle.setAttribute("aria-expanded", "false");
    });

    pop.addEventListener("click", function (e) {
      e.stopPropagation();
    });

    document.addEventListener("click", function (e) {
      if (!pop.hidden && !pop.contains(e.target) && !toggle.contains(e.target)) {
        pop.hidden = true;
        toggle.setAttribute("aria-expanded", "false");
      }
    });

    playBtn.addEventListener("click", function () {
      if (isPlaying) {
        audio.pause();
        paintPlayState(false);
      } else if (!audio.src) {
        loadAndPlay(curIdx, true);
      } else {
        audio.play().then(function () {
          paintPlayState(true);
        }).catch(function () {
          loadAndPlay(curIdx, true);
        });
      }
    });

    $("#musicPrevBtn").addEventListener("click", function () { loadAndPlay(curIdx - 1, true); });
    $("#musicNextBtn").addEventListener("click", function () { loadAndPlay(curIdx + 1, true); });

    var volEl = $("#musicVol");
    var muteBtn = $("#musicMuteBtn");
    var iosVolTipShown = false;

    function paintVolState() {
      var effectiveVol = audio.muted ? 0 : vol;
      if (volEl) {
        volEl.value = String(effectiveVol);
        volEl.style.setProperty("--vol-pct", Math.round(effectiveVol * 100) + "%");
      }
      if (muteBtn) {
        var muted = audio.muted || effectiveVol <= 0;
        muteBtn.classList.toggle("is-muted", muted);
        muteBtn.innerHTML = muted
          ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H2v6h4l5 4V5z"/><line x1="22" y1="9" x2="16" y2="15"/><line x1="16" y1="9" x2="22" y2="15"/></svg>'
          : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>';
      }
    }

    paintVolState();

    if (muteBtn) {
      muteBtn.addEventListener("click", function () {
        if (audio.muted || vol === 0) {
          audio.muted = false;
          if (vol === 0) { vol = 0.75; storeSet("music-vol", vol); }
          audio.volume = vol;
        } else {
          audio.muted = true;
        }
        paintVolState();
      });
    }

    if (volEl) {
      volEl.addEventListener("input", function (e) {
        var v = parseFloat(e.target.value);
        vol = isNaN(v) ? 0.75 : Math.max(0, Math.min(1, v));
        audio.volume = vol;
        audio.muted = (vol === 0);
        storeSet("music-vol", vol);
        paintVolState();
        if (v > 0.05 && v < 0.85 && audio.volume === 1 && !iosVolTipShown) {
          iosVolTipShown = true;
          showToast("iOS 限制网页改音量，可用手机侧键调节或点喇叭静音");
        }
      });
    }

    function seekToClientX(clientX) {
      var d = audio.duration || 0;
      if (!d) return;
      var r = seekEl.getBoundingClientRect();
      var ratio = Math.max(0, Math.min(1, (clientX - r.left) / r.width));
      audio.currentTime = d * ratio;
      seekFill.style.width = (ratio * 100).toFixed(1) + "%";
      curEl.textContent = fmtTime(audio.currentTime);
    }

    var seeking = false;
    seekEl.addEventListener("pointerdown", function (e) {
      seeking = true;
      try { seekEl.setPointerCapture(e.pointerId); } catch (err) {}
      seekToClientX(e.clientX);
    });
    seekEl.addEventListener("pointermove", function (e) {
      if (seeking) seekToClientX(e.clientX);
    });
    seekEl.addEventListener("pointerup", function () { seeking = false; });
    seekEl.addEventListener("pointercancel", function () { seeking = false; });
    seekEl.addEventListener("click", function (e) { seekToClientX(e.clientX); });

    listBtns.forEach(function (btn) {
      btn.addEventListener("click", function () {
        var idx = parseInt(btn.getAttribute("data-track-idx"), 10);
        loadAndPlay(idx, true);
      });
    });
  }

  /* =======================================================================
     12. 萌宅底栏：动态运行天数 + 萌宅备案彩蛋
     ======================================================================= */
  function initSiteMetaFooter() {
    var daysEl = $("#siteRunDays");
    if (daysEl) {
      var start = new Date("2026-06-06T00:00:00+08:00").getTime();
      var days = Math.max(1, Math.floor((Date.now() - start) / 86400000));
      daysEl.textContent = String(days);
    }

    var badge = $("#moeIcpBadge");
    if (badge) {
      badge.addEventListener("click", function (e) {
        showToast("萌宅备 20260606 号 · 北塔の二次元住民证验证成功 ✨");
        var r = badge.getBoundingClientRect();
        burstSparkles(r.left + r.width / 2, r.top, 8);
        e.stopPropagation();
      });
    }
  }

  /* =======================================================================
     13. 跨页无缝切换（PJAX 内部路由：切页不断开音乐与看板娘）
     ======================================================================= */
  function reinitPlayfulPage() {
    initHeroTilt();
    initStickerPopover();
    initShowcaseWindow();
    initGuestbook();
    initWorksPage();
    initAboutPage();
    initFriendsPage();
    initPostReactions();
    initArchiveRandom();
  }

  function initPjaxNavigation() {
    if (!window.fetch || !window.DOMParser || !window.history || !window.history.pushState) return;
    var navSeq = 0;

    function updateNavActive(pathname) {
      var norm = String(pathname || "/").toLowerCase();
      $$("#siteNavLinks a").forEach(function (a) {
        var aPath = "/";
        try { aPath = new URL(a.href, window.location.origin).pathname.toLowerCase(); } catch (e) {}
        var isOn = aPath === "/"
          ? (norm === "/" || norm === "/index.html")
          : norm.indexOf(aPath) === 0;
        a.classList.toggle("active", isOn);
      });
    }

    function isInternalHtmlLink(a) {
      if (!a || !a.href) return false;
      if (a.target && a.target !== "_self") return false;
      if (a.hasAttribute("download")) return false;
      var raw = a.getAttribute("href") || "";
      if (!raw || raw.charAt(0) === "#" || /^(mailto:|tel:|javascript:)/i.test(raw)) return false;
      var url;
      try { url = new URL(a.href, window.location.origin); } catch (e) { return false; }
      if (url.origin !== window.location.origin) return false;
      if (url.pathname === window.location.pathname && url.search === window.location.search && url.hash) return false;
      if (/\.(mp3|webp|png|jpe?g|gif|svg|pdf|zip|rar|json|xml)$/i.test(url.pathname)) return false;
      return true;
    }

    function navigate(urlStr, pushState) {
      var seq = ++navSeq;
      var targetUrl = new URL(urlStr, window.location.origin).href;

      fetch(targetUrl, { credentials: "same-origin" })
        .then(function (res) {
          if (!res.ok) throw new Error("HTTP " + res.status);
          return res.text();
        })
        .then(function (html) {
          if (seq !== navSeq) return;
          var doc = new DOMParser().parseFromString(html, "text/html");
          var nextMain = doc.querySelector("main.page-shell");
          var curMain = document.querySelector("main.page-shell");
          if (!nextMain || !curMain) {
            window.location.href = targetUrl;
            return;
          }

          curMain.replaceWith(nextMain);
          if (doc.title) document.title = doc.title;

          var parsedUrl = new URL(targetUrl);
          if (pushState !== false) {
            window.history.pushState({ pjax: true, url: targetUrl }, "", parsedUrl.pathname + parsedUrl.search + parsedUrl.hash);
          }

          updateNavActive(parsedUrl.pathname);

          var navLinks = $("#siteNavLinks");
          var navMenuBtn = $("#navMenuBtn");
          if (navLinks && navLinks.classList.contains("open")) {
            navLinks.classList.remove("open");
            if (navMenuBtn) navMenuBtn.setAttribute("aria-expanded", "false");
          }

          var searchOverlay = $("#searchOverlay");
          if (searchOverlay && searchOverlay.classList.contains("open")) {
            searchOverlay.classList.remove("open");
          }

          if (parsedUrl.hash) {
            var hashTarget = document.getElementById(decodeURIComponent(parsedUrl.hash.slice(1)));
            if (hashTarget) hashTarget.scrollIntoView({ behavior: "auto" });
            else window.scrollTo(0, 0);
          } else {
            window.scrollTo(0, 0);
          }

          if (typeof window.__reinitMainPage === "function") window.__reinitMainPage();
          if (typeof window.__reinitRedesignPage === "function") window.__reinitRedesignPage();
          if (typeof window.__reinitCutePage === "function") window.__reinitCutePage();
          reinitPlayfulPage();
          window.dispatchEvent(new Event("scroll"));
        })
        .catch(function () {
          window.location.href = targetUrl;
        });
    }

    window.__pjaxGo = function (url) { navigate(url, true); };

    document.addEventListener("click", function (e) {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      var a = e.target.closest("a");
      if (!isInternalHtmlLink(a)) return;
      e.preventDefault();
      navigate(a.href, true);
    });

    window.addEventListener("popstate", function () {
      navigate(window.location.href, false);
    });
  }

  /* =======================================================================
     启动
     ======================================================================= */
  function boot() {
    initSakuraPetals();
    initMusicPlayer();
    initSiteMetaFooter();
    initMikuMenu();
    initPjaxNavigation();
    reinitPlayfulPage();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
