/* =========================================================================
   cute.js — 粉嫩皮肤的功能层
   只加功能，不改版式：
     1. 左下角悬浮工具坞：返回顶部（带进度环）+ 正文字号调节
     2. 文章阅读时长
     3. 标题锚点：点一下复制该节链接
     4. 轻提示 toast
   删掉 layout.ejs 里的 <script> 引用即可完全移除。
   ========================================================================= */
(function () {
  "use strict";

  var reduceMotion = window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(sel));
  };

  function store(key, val) {
    try {
      if (val === undefined) return localStorage.getItem(key);
      localStorage.setItem(key, val);
    } catch (e) {}
    return null;
  }

  /* =======================================================================
     轻提示
     ======================================================================= */
  var toastEl = null;
  var toastTimer = null;

  function toast(text) {
    if (!toastEl) {
      toastEl = document.createElement("div");
      toastEl.className = "cute-toast";
      toastEl.setAttribute("role", "status");
      toastEl.setAttribute("aria-live", "polite");
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = text;
    /* 强制回流，保证连续两次 toast 也能重放动画 */
    void toastEl.offsetWidth;
    toastEl.classList.add("on");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toastEl.classList.remove("on");
    }, 1700);
  }

  /* =======================================================================
     1. 正文字号调节（记忆到 localStorage）
     ======================================================================= */
  var SCALES = [0.92, 1, 1.08, 1.16];
  var scaleIdx = 1;

  function applyScale(idx, announce) {
    scaleIdx = Math.max(0, Math.min(SCALES.length - 1, idx));
    document.documentElement.style.setProperty("--read-scale", SCALES[scaleIdx]);
    store("read-scale", String(scaleIdx));
    if (announce) {
      var pct = Math.round(SCALES[scaleIdx] * 100);
      toast(pct === 100 ? "正文字号：默认" : "正文字号：" + pct + "%");
    }
    var minus = $("#dockFontMinus");
    var plus = $("#dockFontPlus");
    if (minus) minus.disabled = scaleIdx === 0;
    if (plus) plus.disabled = scaleIdx === SCALES.length - 1;
  }

  function initFontScale() {
    var saved = parseInt(store("read-scale"), 10);
    applyScale(isNaN(saved) ? 1 : saved, false);
  }

  /* =======================================================================
     2. 返回顶部 + 进度环
     ======================================================================= */
  function initDock() {
    if ($(".cute-dock")) return;

    var dock = document.createElement("div");
    dock.className = "cute-dock";
    dock.innerHTML =
      '<button type="button" class="dock-top" id="dockTop" aria-label="返回顶部" title="返回顶部">' +
        '<svg class="dock-ring" viewBox="0 0 52 52" aria-hidden="true">' +
          '<circle class="ring-track" cx="26" cy="26" r="23"></circle>' +
          '<circle class="ring-bar" cx="26" cy="26" r="23"></circle>' +
        "</svg>" +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
          '<path d="M12 19V5M5.5 11.5 12 5l6.5 6.5"/>' +
        "</svg>" +
      "</button>" +
      '<button type="button" class="dock-font" id="dockFontPlus" aria-label="放大正文字号" title="放大字号">A<small>+</small></button>' +
      '<button type="button" class="dock-font" id="dockFontMinus" aria-label="缩小正文字号" title="缩小字号">A<small>−</small></button>';

    document.body.appendChild(dock);

    var topBtn = $("#dockTop");
    var ring = dock.querySelector(".ring-bar");
    var LEN = 2 * Math.PI * 23;

    ring.style.strokeDasharray = LEN;
    ring.style.strokeDashoffset = LEN;

    var ticking = false;

    function update() {
      ticking = false;
      var h = document.documentElement.scrollHeight - window.innerHeight;
      var p = h > 0 ? Math.min(1, Math.max(0, window.pageYOffset / h)) : 0;
      ring.style.strokeDashoffset = LEN * (1 - p);
      dock.classList.toggle("on", window.pageYOffset > 220 && h > 300);
    }

    function onScroll() {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(update);
    }

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });

    topBtn.addEventListener("click", function () {
      window.scrollTo({
        top: 0,
        behavior: reduceMotion ? "auto" : "smooth"
      });
    });

    $("#dockFontPlus").addEventListener("click", function () {
      applyScale(scaleIdx + 1, true);
    });

    $("#dockFontMinus").addEventListener("click", function () {
      applyScale(scaleIdx - 1, true);
    });

    update();
  }

  /* =======================================================================
     3. 阅读时长：中文按字、英文按词，250 字/分钟
     ======================================================================= */
  function initReadingTime() {
    var content = $(".post-content");
    var meta = $(".post-meta");
    if (!content || !meta || $(".post-read-time")) return;

    var text = content.innerText || content.textContent || "";
    var cjk = (text.match(/[一-龥]/g) || []).length;
    var words = (text.match(/[A-Za-z0-9]+/g) || []).length;
    var minutes = Math.max(1, Math.round((cjk + words * 1.6) / 250));

    var span = document.createElement("span");
    span.className = "post-read-time";
    span.textContent = "约 " + minutes + " 分钟读完";
    meta.appendChild(span);
  }

  /* =======================================================================
     4. 标题锚点：点一下复制该节链接
     ======================================================================= */
  function initHeadingAnchors() {
    var content = $(".post-content");
    if (!content) return;

    $$("h2, h3, h4", content).forEach(function (h) {
      if (!h.id) return;
      if (h.querySelector(".anchor-btn")) return;

      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "anchor-btn";
      btn.textContent = "#";
      btn.setAttribute("aria-label", "复制这一节的链接");
      btn.title = "复制这一节的链接";

      btn.addEventListener("click", function (e) {
        e.preventDefault();
        e.stopPropagation();

        var url = window.location.origin + window.location.pathname + "#" + h.id;
        var done = function () {
          btn.classList.add("is-done");
          btn.textContent = "✓";
          toast("链接已复制");
          setTimeout(function () {
            btn.classList.remove("is-done");
            btn.textContent = "#";
          }, 1600);
        };

        /* 老浏览器 / 非安全上下文兜底：临时 textarea + execCommand */
        var legacy = function () {
          var ta = document.createElement("textarea");
          ta.value = url;
          ta.setAttribute("readonly", "");
          ta.style.position = "fixed";
          ta.style.opacity = "0";
          document.body.appendChild(ta);
          ta.select();
          var ok = false;
          try { ok = document.execCommand("copy"); } catch (err) {}
          document.body.removeChild(ta);
          if (ok) done();
          else {
            /* 浏览器彻底禁了剪贴板时，弹框让用户自己复制 */
            try { window.prompt("这一节的链接，按 Ctrl+C 复制：", url); } catch (err2) {}
            toast("请手动复制链接");
          }
        };

        if (navigator.clipboard && navigator.clipboard.writeText) {
          /* 权限被拒时不要直接报错，退回 execCommand 再试一次 */
          navigator.clipboard.writeText(url).then(done, legacy);
        } else {
          legacy();
        }
      });

      h.appendChild(btn);
    });
  }

  /* =======================================================================
     5. 灯箱翻页：多图文章可以左右切换
     redesign.js 先建好 .lightbox 并绑定单图打开，这里只做增强：
     记录点开的是第几张，再往灯箱里补左右按钮、计数和方向键。
     ======================================================================= */
  var lbImgs = [];
  var lbAt = 0;
  var lbBound = false;
  var lbCounter = null;
  var lbPrev = null;
  var lbNext = null;

  function initLightboxNav() {
    var box = $(".lightbox");
    var pic = box && box.querySelector("img");
    if (!box || !pic) return;

    lbImgs = $$(".post-content img").filter(function (img) {
      return !img.closest("a");
    });

    if (!lbBound) {
      lbBound = true;
      lbCounter = document.createElement("span");
      lbCounter.className = "lightbox-count";

      lbPrev = document.createElement("button");
      lbPrev.type = "button";
      lbPrev.className = "lightbox-nav prev";
      lbPrev.setAttribute("aria-label", "上一张");
      lbPrev.textContent = "‹";

      lbNext = document.createElement("button");
      lbNext.type = "button";
      lbNext.className = "lightbox-nav next";
      lbNext.setAttribute("aria-label", "下一张");
      lbNext.textContent = "›";

      box.appendChild(lbCounter);
      box.appendChild(lbPrev);
      box.appendChild(lbNext);

      function show(i) {
        if (!lbImgs.length) return;
        lbAt = (i + lbImgs.length) % lbImgs.length;
        var img = lbImgs[lbAt];
        pic.src = img.currentSrc || img.src;
        pic.alt = img.alt || "";
        lbCounter.textContent = lbAt + 1 + " / " + lbImgs.length;
      }

      lbPrev.addEventListener("click", function (e) { e.stopPropagation(); show(lbAt - 1); });
      lbNext.addEventListener("click", function (e) { e.stopPropagation(); show(lbAt + 1); });

      pic.addEventListener("click", function (e) {
        if (lbImgs.length < 2) return;
        e.stopPropagation();
        var r = pic.getBoundingClientRect();
        show(e.clientX > r.left + r.width / 2 ? lbAt + 1 : lbAt - 1);
      });

      document.addEventListener("keydown", function (e) {
        if (!box.classList.contains("on") || lbImgs.length < 2) return;
        if (e.key === "ArrowLeft") { e.preventDefault(); show(lbAt - 1); }
        else if (e.key === "ArrowRight") { e.preventDefault(); show(lbAt + 1); }
      });
    }

    var multi = lbImgs.length >= 2;
    lbCounter.style.display = multi ? "" : "none";
    lbPrev.style.display = multi ? "" : "none";
    lbNext.style.display = multi ? "" : "none";

    if (multi) {
      lbImgs.forEach(function (img, i) {
        if (img.dataset.lbNavBound) return;
        img.dataset.lbNavBound = "1";
        img.addEventListener("click", function () {
          lbAt = i;
          lbCounter.textContent = lbAt + 1 + " / " + lbImgs.length;
        });
      });
    }
  }

  /* =======================================================================
     启动
     ======================================================================= */
  function reinitCutePage() {
    initReadingTime();
    initHeadingAnchors();
    initLightboxNav();
  }
  window.__reinitCutePage = reinitCutePage;

  function boot() {
    initFontScale();
    initDock();
    reinitCutePage();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
