/* =========================================================================
   redesign.js — 方向 C「浅色精修」交互层
   与 main.js 并行加载，互不依赖；删掉 layout.ejs 里的引用即可回退。
   ========================================================================= */
(function () {
  "use strict";

  var reduceMotion = window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(sel));
  };

  /* =======================================================================
     1. 主题切换（浅色 / 深色，带圆形扩散转场）
     ======================================================================= */
  function initTheme() {
    var root = document.documentElement;
    var btn = $("#themeToggle");
    if (!btn) return;

    function current() {
      return root.getAttribute("data-theme") === "dark" ? "dark" : "light";
    }

    function paint(theme) {
      root.setAttribute("data-theme", theme);
      btn.setAttribute("aria-label", theme === "dark" ? "切换到浅色模式" : "切换到深色模式");
      var meta = $('meta[name="theme-color"]');
      if (meta) meta.setAttribute("content", theme === "dark" ? "#171426" : "#fdf6fb");
    }

    function apply(theme, originEvent) {
      var run = function () { paint(theme); };
      try { localStorage.setItem("site-theme", theme); } catch (e) {}

      if (!document.startViewTransition || reduceMotion || !originEvent) {
        run();
        return;
      }

      var x = originEvent.clientX || window.innerWidth - 60;
      var y = originEvent.clientY || 40;
      var r = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));

      root.style.setProperty("--vt-x", x + "px");
      root.style.setProperty("--vt-y", y + "px");
      root.style.setProperty("--vt-r", r + "px");
      root.classList.add("vt-theme");

      var t = document.startViewTransition(run);
      t.finished.finally(function () {
        root.classList.remove("vt-theme");
      });
    }

    paint(current());

    btn.addEventListener("click", function (e) {
      apply(current() === "dark" ? "light" : "dark", e);
    });

    /* 跟随系统变化，但仅当用户没手动选过 */
    if (window.matchMedia) {
      var mq = window.matchMedia("(prefers-color-scheme: dark)");
      var onChange = function (ev) {
        var saved = null;
        try { saved = localStorage.getItem("site-theme"); } catch (e) {}
        if (!saved) paint(ev.matches ? "dark" : "light");
      };
      if (mq.addEventListener) mq.addEventListener("change", onChange);
      else if (mq.addListener) mq.addListener(onChange);
    }
  }

  /* =======================================================================
     2. 移动端导航
     ======================================================================= */
  function initMobileNav() {
    var btn = $("#navMenuBtn");
    var links = $(".nav-links");
    if (!btn || !links) return;

    function close() {
      links.classList.remove("open");
      btn.setAttribute("aria-expanded", "false");
    }

    btn.addEventListener("click", function (e) {
      e.stopPropagation();
      var open = links.classList.toggle("open");
      btn.setAttribute("aria-expanded", open ? "true" : "false");
    });

    document.addEventListener("click", function (e) {
      if (!links.contains(e.target) && !btn.contains(e.target)) close();
    });

    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") close();
    });

    window.addEventListener("resize", function () {
      if (window.innerWidth > 880) close();
    });
  }

  /* =======================================================================
     3. 阅读进度条
     ======================================================================= */
  function initReadingProgress() {
    var bar = $("#readProgress");
    var fill = bar && bar.querySelector("i");
    if (!bar || !fill) return;

    var ticking = false;

    function update() {
      ticking = false;
      var h = document.documentElement.scrollHeight - window.innerHeight;
      var p = h > 0 ? Math.min(1, Math.max(0, window.pageYOffset / h)) : 0;
      fill.style.width = (p * 100).toFixed(2) + "%";
      bar.classList.toggle("on", window.pageYOffset > 40 && h > 200);
    }

    function onScroll() {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(update);
    }

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    update();
  }

  /* =======================================================================
     4. 代码块复制
     ======================================================================= */
  function initCodeCopy() {
    /* Hexo highlight 输出的是 figure.highlight > table > td.code > pre > span.line，
       里面并没有 <code>，所以按这个结构单独取文本；独立的 <pre> 仍走通用分支。 */
    var blocks = $$(".post-content figure.highlight, .post-content pre").filter(function (b) {
      return b.tagName === "FIGURE" || !b.closest("figure.highlight");
    });
    blocks.forEach(function (block) {
      if (block.querySelector(".code-copy")) return;

      var code = block.querySelector("pre code") ||
        block.querySelector("code") ||
        block.querySelector("td.code pre") ||
        block.querySelector("pre");
      if (!code) return;

      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "code-copy";
      btn.textContent = "复制";
      btn.setAttribute("aria-label", "复制代码");

      var host = block;
      if (getComputedStyle(host).position === "static") host.style.position = "relative";

      btn.addEventListener("click", function () {
        var text = code.innerText;
        var settle = function (label, cls) {
          btn.textContent = label;
          btn.classList.add(cls);
          setTimeout(function () {
            btn.textContent = "复制";
            btn.classList.remove(cls);
          }, 1600);
        };
        var done = function () { settle("已复制", "is-done"); };
        var fail = function () { settle("复制失败", "is-fail"); };
        var legacy = function () {
          var ta = document.createElement("textarea");
          ta.value = text;
          ta.style.position = "fixed";
          ta.style.opacity = "0";
          document.body.appendChild(ta);
          ta.select();
          var ok = false;
          try { ok = document.execCommand("copy"); } catch (e) {}
          document.body.removeChild(ta);
          ok ? done() : fail();
        };

        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(done, legacy);
        } else {
          legacy();
        }
      });

      host.appendChild(btn);
    });
  }

  /* =======================================================================
     5. 图片灯箱
     ======================================================================= */
  function initLightbox() {
    var imgs = $$(".post-content img");
    if (!imgs.length) return;

    var box = $(".lightbox");
    var isNewBox = !box;
    if (isNewBox) {
      box = document.createElement("div");
      box.className = "lightbox";
      box.setAttribute("role", "dialog");
      box.setAttribute("aria-modal", "true");
      box.setAttribute("aria-label", "图片预览");
      box.innerHTML = '<button class="lightbox-close" type="button" aria-label="关闭">×</button><img alt="">';
      document.body.appendChild(box);
    }

    var pic = box.querySelector("img");
    var lastFocus = null;

    function open(src, alt) {
      lastFocus = document.activeElement;
      pic.src = src;
      pic.alt = alt || "";
      box.classList.add("on");
      document.documentElement.style.overflow = "hidden";
      box.querySelector(".lightbox-close").focus();
    }

    function close() {
      box.classList.remove("on");
      document.documentElement.style.overflow = "";
      if (lastFocus && lastFocus.focus) lastFocus.focus();
    }

    imgs.forEach(function (img) {
      if (img.dataset.lbBound) return;
      img.dataset.lbBound = "1";
      img.addEventListener("click", function () {
        if (img.closest("a")) return;
        open(img.currentSrc || img.src, img.alt);
      });
    });

    if (isNewBox) {
      box.addEventListener("click", function (e) {
        if (e.target === box || e.target.classList.contains("lightbox-close")) close();
      });

      document.addEventListener("keydown", function (e) {
        if (e.key === "Escape" && box.classList.contains("on")) close();
      });
    }
  }

  /* =======================================================================
     6. 卡片跟随光斑
     ======================================================================= */
  function initCardSpotlight() {
    if (reduceMotion || window.matchMedia("(hover: none)").matches) return;
    var cards = $$(".post-card, .card-grid .mini-card, .work-card");
    cards.forEach(function (card) {
      card.addEventListener("pointermove", function (e) {
        var r = card.getBoundingClientRect();
        card.style.setProperty("--mx", (e.clientX - r.left) + "px");
        card.style.setProperty("--my", (e.clientY - r.top) + "px");
      });
    });
  }

  /* =======================================================================
     7. 搜索
     ======================================================================= */
  function initSearch() {
    var overlay = $("#searchOverlay");
    var input = $("#searchInput");
    var results = $("#searchResults");
    var status = $("#searchStatus");
    if (!overlay || !input || !results) return;

    var index = null;
    var loading = false;
    var cursor = -1;
    var hits = [];

    function esc(s) {
      return String(s == null ? "" : s)
        .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
    }

    function mark(text, terms) {
      var out = esc(text);
      terms.forEach(function (t) {
        if (!t) return;
        var re = new RegExp("(" + t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + ")", "gi");
        out = out.replace(re, "<em>$1</em>");
      });
      return out;
    }

    function snippet(content, terms) {
      var plain = String(content || "")
        /* 索引里带的是渲染前的 Markdown，摘要里不该出现 ####、表格竖线和代码围栏 */
        .replace(/```[\s\S]*?```/g, " ")
        .replace(/`([^`]*)`/g, "$1")
        .replace(/<[^>]+>/g, " ")
        .replace(/&[a-z]+;/gi, " ")
        .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
        .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
        .replace(/^\s{0,3}#{1,6}\s+/gm, "")
        .replace(/^\s{0,3}[-*+]\s+/gm, "")
        .replace(/^\s{0,3}>\s?/gm, "")
        .replace(/\|/g, " ")
        .replace(/-{3,}/g, " ")
        .replace(/[*_~]{1,3}/g, "")
        .replace(/\s+/g, " ")
        .trim();
      var at = -1;
      for (var i = 0; i < terms.length; i++) {
        var p = plain.toLowerCase().indexOf(terms[i].toLowerCase());
        if (p > -1 && (at === -1 || p < at)) at = p;
      }
      if (at < 0) return plain.slice(0, 110);
      var start = Math.max(0, at - 34);
      return (start > 0 ? "…" : "") + plain.slice(start, start + 118) + "…";
    }

    function load(cb) {
      if (index) return cb(index);
      if (loading) return;
      loading = true;
      fetch("/search.json")
        .then(function (r) { return r.json(); })
        .then(function (data) {
          index = Array.isArray(data) ? data : (data.posts || []);
          loading = false;
          cb(index);
        })
        .catch(function () {
          loading = false;
          index = [];
          cb(index);
        });
    }

    function render(terms) {
      var q = terms.join(" ").trim();
      if (!q) {
        hits = [];
        results.innerHTML =
          '<div class="search-empty">输入标题、标签或正文里的关键词</div>';
        if (status) status.textContent = "";
        return;
      }

      var scored = [];
      index.forEach(function (p) {
        var title = p.title || "";
        var body = p.content || "";
        var tags = (p.tags || []).join(" ") + " " + (p.categories || []).join(" ");
        var score = 0;

        terms.forEach(function (t) {
          var tl = t.toLowerCase();
          if (title.toLowerCase().indexOf(tl) > -1) score += 12;
          if (tags.toLowerCase().indexOf(tl) > -1) score += 6;
          if (body.toLowerCase().indexOf(tl) > -1) score += 2;
        });

        if (score > 0) scored.push({ p: p, s: score });
      });

      scored.sort(function (a, b) { return b.s - a.s; });
      hits = scored.slice(0, 20);
      cursor = -1;

      if (!hits.length) {
        results.innerHTML = '<div class="search-empty">没有找到和「' + esc(q) + '」相关的文章</div>';
        if (status) status.textContent = "0 条";
        return;
      }

      results.innerHTML = hits.map(function (h, i) {
        var p = h.p;
        return '<a class="search-hit" href="' + esc(p.url || p.path || "#") + '" data-i="' + i + '">' +
          "<b>" + mark(p.title || "(无标题)", terms) + "</b>" +
          "<span>" + mark(snippet(p.content, terms), terms) + "</span>" +
          "</a>";
      }).join("");

      if (status) status.textContent = hits.length + " 条结果";
    }

    function open() {
      overlay.classList.add("on");
      document.documentElement.style.overflow = "hidden";
      setTimeout(function () { input.focus(); input.select(); }, 40);
      load(function () {
        if (input.value.trim()) render(input.value.trim().split(/\s+/));
      });
    }

    function close() {
      overlay.classList.remove("on");
      document.documentElement.style.overflow = "";
      input.blur();
    }

    function move(delta) {
      if (!hits.length) return;
      cursor = (cursor + delta + hits.length) % hits.length;
      $$(".search-hit", results).forEach(function (el, i) {
        el.classList.toggle("is-cursor", i === cursor);
        if (i === cursor) el.scrollIntoView({ block: "nearest" });
      });
    }

    var timer = null;
    input.addEventListener("input", function () {
      clearTimeout(timer);
      timer = setTimeout(function () {
        var terms = input.value.trim().split(/\s+/).filter(Boolean);
        load(function () { render(terms); });
      }, 90);
    });

    input.addEventListener("keydown", function (e) {
      if (e.key === "ArrowDown") { e.preventDefault(); move(1); }
      else if (e.key === "ArrowUp") { e.preventDefault(); move(-1); }
      else if (e.key === "Enter") {
        var target = cursor > -1 ? hits[cursor] : hits[0];
        if (target) window.location.href = target.p.url || target.p.path;
      } else if (e.key === "Escape") close();
    });

    $$("[data-search-open]").forEach(function (b) {
      b.addEventListener("click", open);
    });

    overlay.addEventListener("click", function (e) {
      if (e.target === overlay) close();
    });

    document.addEventListener("keydown", function (e) {
      var tag = (e.target.tagName || "").toLowerCase();
      var typing = tag === "input" || tag === "textarea" || e.target.isContentEditable;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        overlay.classList.contains("on") ? close() : open();
      } else if (e.key === "/" && !typing && !overlay.classList.contains("on")) {
        e.preventDefault();
        open();
      } else if (e.key === "Escape" && overlay.classList.contains("on")) {
        close();
      }
    });

    /* 预热索引：空闲时抓一次，打开面板即可秒搜 */
    var preload = function () { load(function () {}); };
    if ("requestIdleCallback" in window) window.requestIdleCallback(preload, { timeout: 4000 });
    else setTimeout(preload, 2600);
  }

  /* =======================================================================
     7.5 友人帐头像兜底：外链挂了就退回首字
     ======================================================================= */
  function initFriendAvatars() {
    $$(".friend-avatar-img").forEach(function (img) {
      var fail = function () {
        if (img.dataset.fellBack) return;
        img.dataset.fellBack = "1";
        var card = img.closest(".friend-card");
        var nameEl = card && card.querySelector(".friend-name");
        var ch = (nameEl && nameEl.textContent.trim().charAt(0)) || "友";
        img.style.display = "none";
        var span = document.createElement("div");
        span.className = "friend-avatar-text";
        span.textContent = ch;
        if (img.parentNode) img.parentNode.appendChild(span);
      };
      img.addEventListener("error", fail);
      if (img.complete && img.naturalWidth === 0) fail();
      /* 外链被墙时会一直 pending 不报 error，给个超时兜底 */
      setTimeout(function () {
        if (!img.dataset.fellBack && img.naturalWidth === 0) fail();
      }, 2600);
    });
  }

  /* =======================================================================
     启动
     ======================================================================= */
  function reinitRedesignPage() {
    initCodeCopy();
    initLightbox();
    initCardSpotlight();
    initFriendAvatars();
  }
  window.__reinitRedesignPage = reinitRedesignPage;

  function boot() {
    initTheme();
    initMobileNav();
    initReadingProgress();
    reinitRedesignPage();
    initSearch();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
