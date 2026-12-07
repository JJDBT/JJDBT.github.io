(function () {
  "use strict";

  var COLORS = ["#ff7eb3", "#78c6ff", "#a78bfa", "#fff1a8", "#9ff3c8", "#ffd1e3"];

  /* =========================================================
     1. 加载进度条（不等大图，快速完成）
     ========================================================= */
  /* =========================================================
     滚动淡入：元素进入视口时淡入并轻微上浮
     ========================================================= */
  function initReveal() {
    var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var hasIO = "IntersectionObserver" in window;

    /* 收集所有要淡入的元素：显式标记的 + 正文标题 */
    var all = Array.prototype.slice.call(document.querySelectorAll("[data-reveal]"));
    var body = document.querySelector(".post-content, .page-content");
    if (body) {
      var heads = body.querySelectorAll("h2, h3");
      Array.prototype.forEach.call(heads, function (h) {
        h.setAttribute("data-reveal", "");
        all.push(h);
      });
    }

    if (!all.length) return;

    if (hasIO && !reduce) {
      var io = new IntersectionObserver(
        function (entries) {
          entries.forEach(function (e) {
            if (!e.isIntersecting) return;
            e.target.classList.add("is-in");
            io.unobserve(e.target);
          });
        },
        { rootMargin: "0px 0px -8% 0px" }
      );
      all.forEach(function (el) { io.observe(el); });
    } else {
      all.forEach(function (el) { el.classList.add("is-in"); });
    }
  }
  /* 关于页：点击复制邮箱 */
  function initCopyMail() {
    var btn = document.querySelector("[data-copy-mail]");
    if (!btn) return;
    var hint = btn.querySelector("[data-copy-hint]");
    var mail = btn.getAttribute("data-copy-mail");
    var timer = null;

    btn.addEventListener("click", function () {
      var done = function () {
        btn.classList.add("is-copied");
        if (hint) hint.textContent = "已复制 ✓";
        clearTimeout(timer);
        timer = setTimeout(function () {
          btn.classList.remove("is-copied");
          if (hint) hint.textContent = "点击复制";
        }, 1800);
      };
      var fallback = function () {
        var ta = document.createElement("textarea");
        ta.value = mail;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand("copy"); done(); } catch (e) {}
        document.body.removeChild(ta);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(mail).then(done, fallback);
      } else {
        fallback();
      }
    });
  }
  /* =========================================================
     图片点击放大（仅正文内，不碰装饰图/头像）
     ========================================================= */
  function initImageZoom() {
    var scope = document.querySelector(".post-content");
    if (!scope) return;

    var imgs = scope.querySelectorAll("img");
    if (!imgs.length) return;

    var box = null;
    var cur = null;
    var scale = 1;
    var MIN = 1, MAX = 6;

    function build() {
      box = document.createElement("div");
      box.className = "img-zoom";
      box.innerHTML =
        '<div class="iz-bar">' +
        '  <span class="iz-name"></span>' +
        '  <span class="iz-tools">' +
        '    <button type="button" data-act="out" title="缩小">−</button>' +
        '    <span class="iz-scale">100%</span>' +
        '    <button type="button" data-act="in" title="放大">+</button>' +
        '    <button type="button" data-act="reset" title="原始大小">1:1</button>' +
        '    <button type="button" data-act="close" title="关闭 (Esc)">✕</button>' +
        '  </span>' +
        '</div>' +
        '<div class="iz-stage"><img alt=""></div>';
      document.body.appendChild(box);

      var img = box.querySelector(".iz-stage img");
      var scaleEl = box.querySelector(".iz-scale");

      function apply() {
        img.style.transform = "scale(" + scale + ")";
        scaleEl.textContent = Math.round(scale * 100) + "%";
      }

      box.addEventListener("click", function (e) {
        var act = e.target.getAttribute && e.target.getAttribute("data-act");
        if (!act) {
          if (e.target === box || e.target.classList.contains("iz-stage")) close();
          return;
        }
        if (act === "close") return close();
        if (act === "in") scale = Math.min(MAX, scale + 0.25);
        if (act === "out") scale = Math.max(MIN, scale - 0.25);
        if (act === "reset") scale = 1;
        apply();
      });

      /* 点击图片本身：在放大态和原始态之间切换 */
      img.addEventListener("click", function (e) {
        e.stopPropagation();
        scale = scale > 1.2 ? 1 : 2;
        apply();
      });

      /* 滚轮缩放 */
      box.querySelector(".iz-stage").addEventListener("wheel", function (e) {
        e.preventDefault();
        scale = Math.max(MIN, Math.min(MAX, scale + (e.deltaY < 0 ? 0.2 : -0.2)));
        apply();
      }, { passive: false });

      /* 拖动平移（放大后看局部） */
      var drag = null;
      img.addEventListener("pointerdown", function (e) {
        if (scale <= 1.02) return;
        drag = { x: e.clientX, y: e.clientY, tx: img._tx || 0, ty: img._ty || 0 };
        img.setPointerCapture(e.pointerId);
        img.style.cursor = "grabbing";
      });
      img.addEventListener("pointermove", function (e) {
        if (!drag) return;
        img._tx = drag.tx + (e.clientX - drag.x);
        img._ty = drag.ty + (e.clientY - drag.y);
        img.style.transform = "translate(" + img._tx + "px," + img._ty + "px) scale(" + scale + ")";
      });
      img.addEventListener("pointerup", function () {
        drag = null;
        img.style.cursor = "";
      });

      box._apply = apply;
      return box;
    }

    function open(src, alt) {
      if (!box) build();
      cur = src;
      scale = 1;
      var img = box.querySelector(".iz-stage img");
      img.src = src;
      img.alt = alt || "";
      img._tx = 0; img._ty = 0;
      img.style.transform = "none";
      box.querySelector(".iz-name").textContent = alt || "";
      box._apply();
      box.classList.add("on");
      document.body.style.overflow = "hidden";
    }

    function close() {
      if (!box) return;
      box.classList.remove("on");
      document.body.style.overflow = "";
      setTimeout(function () {
        var img = box.querySelector(".iz-stage img");
        if (img && !box.classList.contains("on")) { img.src = ""; img.style.transform = "none"; img._tx = 0; img._ty = 0; }
      }, 260);
    }

    Array.prototype.forEach.call(imgs, function (img) {
      /* 小图标（如表情）不参与放大 */
      if (img.naturalWidth && img.naturalWidth < 120) return;
      img.classList.add("zoomable");
      img.setAttribute("tabindex", "0");
      img.addEventListener("click", function (e) {
        e.preventDefault();
        open(img.currentSrc || img.src, img.alt);
      });
      img.addEventListener("keydown", function (e) {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(img.currentSrc || img.src, img.alt); }
      });
    });

    document.addEventListener("keydown", function (e) {
      if (!box || !box.classList.contains("on")) return;
      if (e.key === "Escape") close();
      if (e.key === "+" || e.key === "=") { scale = Math.min(MAX, scale + 0.25); box._apply(); }
      if (e.key === "-") { scale = Math.max(MIN, scale - 0.25); box._apply(); }
      if (e.key === "0") { scale = 1; box._apply(); }
    });
  }
  function initLoadingScreen() {
    var screen = document.getElementById("loading-screen");
    var bar = document.getElementById("loading-bar");
    var percentEl = document.getElementById("loading-percent");
    if (!screen || !bar || !percentEl) return;

    var progress = 0;
    var done = false;

    function updateBar(p) {
      progress = Math.max(progress, Math.min(100, p));
      bar.style.width = progress + "%";
      percentEl.textContent = Math.round(progress) + "%";
    }

    function finish() {
      if (done) return;
      done = true;
      updateBar(100);
      setTimeout(function () {
        screen.classList.add("loaded");
        document.body.classList.add("loaded");
      }, 140);
    }

    /* 首屏必须要的图：头图和前几张装饰立绘 */
    var wanted = [];
    var hero = document.querySelector('img[fetchpriority="high"]') || document.querySelector(".hero img");
    if (hero && hero.getAttribute("src")) wanted.push(hero.getAttribute("src"));
    var deco = document.querySelectorAll(".deco-photo img");
    for (var i = 0; i < deco.length && i < 6; i++) {
      var s = deco[i].getAttribute("src");
      if (s) wanted.push(s);
    }
    /* 去重 */
    var seen = {};
    var list = [];
    for (var k = 0; k < wanted.length; k++) {
      if (!seen[wanted[k]]) { seen[wanted[k]] = 1; list.push(wanted[k]); }
    }

    var total = list.length;
    if (!total) { finish(); return; }

    var loaded = 0;
    updateBar(6);

    function tick() {
      loaded++;
      /* 图片占 6%~94% */
      updateBar(6 + (loaded / total) * 88);
      if (loaded >= total) setTimeout(finish, 180);
    }

    for (var n = 0; n < list.length; n++) {
      var img = new Image();
      img.onload = tick;
      img.onerror = tick;
      img.src = list[n];
    }

    /* 图片慢时进度条也别停着 */
    var fake = setInterval(function () {
      if (!done && progress < 88) updateBar(progress + Math.random() * 3 + 1);
    }, 220);

    /* 硬上限 5 秒，到点无条件放行 */
    setTimeout(function () {
      clearInterval(fake);
      finish();
    }, 5000);
  }

  initLoadingScreen();

  /* =========================================================
     2. 点击粒子特效
     ========================================================= */
  function createParticleLayer() {
    var layer = document.createElement("div");
    layer.className = "particle-layer";
    document.body.appendChild(layer);
    return layer;
  }

  function createClickParticle(layer, x, y) {
    var particle = document.createElement("span");
    var size = Math.random() * 9 + 5;
    var angle = Math.random() * Math.PI * 2;
    var distance = Math.random() * 90 + 42;
    var color = COLORS[Math.floor(Math.random() * COLORS.length)];

    particle.style.position = "absolute";
    particle.style.left = x + "px";
    particle.style.top = y + "px";
    particle.style.width = size + "px";
    particle.style.height = size + "px";
    particle.style.borderRadius = "999px";
    particle.style.background = color;
    particle.style.boxShadow = "0 0 14px " + color;
    particle.style.transform = "translate(-50%, -50%)";
    particle.style.opacity = "0.9";

    layer.appendChild(particle);

    var startedAt = performance.now();
    var duration = 900 + Math.random() * 600;

    function animate(now) {
      var progress = Math.min((now - startedAt) / duration, 1);
      var ease = 1 - Math.pow(1 - progress, 3);
      var offsetX = Math.cos(angle) * distance * ease;
      var offsetY = Math.sin(angle) * distance * ease + 70 * progress * progress;
      particle.style.transform =
        "translate(calc(-50% + " + offsetX + "px), calc(-50% + " + offsetY + "px)) scale(" + (1 - progress * 0.45) + ")";
      particle.style.opacity = String(0.9 * (1 - progress));

      if (progress < 1) {
        requestAnimationFrame(animate);
      } else {
        particle.remove();
      }
    }

    requestAnimationFrame(animate);
  }

  function initClickParticles() {
    var layer = createParticleLayer();
    document.addEventListener("click", function (event) {
      for (var i = 0; i < 12; i++) {
        createClickParticle(layer, event.clientX, event.clientY);
      }
    });
  }

  /* =========================================================
     3. 表格包裹：让宽表格可以横向滚动
     ========================================================= */
  function wrapTables() {
    var tables = document.querySelectorAll(".post-content > table");
    Array.prototype.forEach.call(tables, function (table) {
      if (table.parentElement && table.parentElement.classList.contains("table-wrap")) return;
      var wrap = document.createElement("div");
      wrap.className = "table-wrap";
      table.parentNode.insertBefore(wrap, table);
      wrap.appendChild(table);
    });
  }

  /* =========================================================
     4. 看板娘：自托管 oh-my-live2d + 点击说话 + 立绘兜底
     ========================================================= */
  var MOE_LINES = [
    "要来一首歌吗？只唱给你一个人听哦～",
    "呐呐，你觉得我的双马尾好看吗？",
    "哼——我可是世界第一的公主殿下哦。",
    "唱歌的时候，要一直看着我哦！",
    "唔…被摸头了，头发会乱掉的啦。",
    "有点困了…可以靠一下吗？就一下下。",
    "别一直盯着我看啦，会害羞的…",
    "今天也要元气满满，一起加油吧！",
    "偷偷告诉你，我最近也在学写代码呢。",
    "累了就听首歌吧，我给你推荐～",
    "刚才那个页面，你觉得怎么样？",
    "要不要一起去「推荐作品」看看你喜欢的东西？",
    "葱…葱才不是我喜欢的呢，哼。",
    "你都在这里待这么久啦，休息一下嘛。",
    "我正在练新曲，要不要听第一句？",
    "谢谢你来看我，今天也很开心！",
    "这个博客的主人，是个还在努力的小朋友哦。",
    "早点睡啦，不然明天嗓子会哑掉的。"
  ];

  /* 看板娘：初音未来模型 11.5MB，等首屏全部加载完再开始，绝不参与竞争 */
  var PETS = {
    /* 默认：初音未来（VTube Studio 版，贴图已降到 1024） */
    miku: {
      path: "/live2d/miku/miku.model3.json",
      scale: 0.062,
      position: [-32, 14],
      height: 360,
      mobileScale: 0.040,
      mobileHeight: 270,
      mobilePosition: [-10, 6]
    },
    /* 备用：DeepSeek 鲸鱼娘，访问 ?pet=whale 切换 */
    whale: {
      path: "/live2d/ds-whale-girl/c_0120.model3.json",
      scale: 0.048,
      position: [0, 8],
      height: 258
    }
  };

  function pickPet() {
    var key = "";
    try {
      var m = /[?&]pet=([a-z0-9_-]+)/i.exec(window.location.search);
      if (m) key = m[1].toLowerCase();
    } catch (e) { /* ignore */ }
    return PETS[key] ? key : "miku";
  }

  var companionStarted = false;
  var deferredForWidth = false;
  var stageBound = false;

  function initCompanion() {
    if (companionStarted) return;
    /* 窄屏下 CSS 已把看板娘隐藏，就别再白下 11.5MB 的 Core + 模型；
       窗口拉宽到 1340 以上再补加载一次。deferredForWidth 防止
       initCompanion 被多次触发时挂上一堆 resize 监听。 */
    if (window.innerWidth < 1340) {
      if (!deferredForWidth) {
        deferredForWidth = true;
        window.addEventListener("resize", function onGrow() {
          if (window.innerWidth >= 1340) {
            window.removeEventListener("resize", onGrow);
            deferredForWidth = false;
            initCompanion();
          }
        });
      }
      return;
    }
    companionStarted = true;

    var bubble = document.getElementById("moeBubble");
    if (!bubble) return;

    var hideTimer = null;
    var booted = false;
    var failed = false;

    function randomLine() {
      return MOE_LINES[Math.floor(Math.random() * MOE_LINES.length)];
    }

    /* 按时段打招呼（库自带气泡已隐藏，这里自己说） */
    function greetingByHour() {
      var h = new Date().getHours();
      if (h < 5) return "这个点还不睡？我要生气咯…";
      if (h < 9) return "早上好～今天也要元气满满地唱歌哦！";
      if (h < 12) return "上午好！一起认真做点事情吧。";
      if (h < 14) return "中午啦，先吃饭！饿肚子可唱不好歌。";
      if (h < 18) return "下午最容易犯困…要我给你唱首歌提提神吗？";
      if (h < 23) return "晚上好！今天有好好努力吗？";
      return "这么晚了还不睡，当心明天嗓子哑掉哦。";
    }

    function say(text) {
      bubble.textContent = text;
      bubble.classList.add("show");
      clearTimeout(hideTimer);
      hideTimer = setTimeout(function () {
        bubble.classList.remove("show");
      }, 4600);
    }

    /* 找到看板娘的宿主元素。
       渲染库可能把内容塞进 Shadow DOM，所以不能只靠 querySelector */
    function findStage() {
      var el = document.getElementById("oml2d-stage") || document.querySelector(".oml2d-stage");
      if (el) return el;

      var kids = document.body.children;
      for (var i = kids.length - 1; i >= 0; i--) {
        var n = kids[i];
        if (n.shadowRoot) return n;

        var inner = n.querySelectorAll ? n.querySelectorAll("*") : [];
        for (var j = 0; j < inner.length; j++) {
          if (inner[j].shadowRoot) return inner[j];
        }
      }
      return null;
    }

    /* 点模型 → 说话。
       用「点击坐标是否落在模型区域内」判断，绕开 Shadow DOM 拿不到内部元素的问题 */
    /* 等模型真正渲染出来再显示舞台。
       判断依据：画布有非零尺寸 + 已经画过至少一帧（通过 requestAnimationFrame 采样
       画布内容是否有非透明像素）。
       超时 20 秒则强制显示，避免网络慢时永远不出现。 */
    function waitStageReady() {
      var start = Date.now();
      var TIMEOUT = 20000;
      var shown = false;

      function show() {
        if (shown) return;
        shown = true;
        var st = document.getElementById("oml2d-stage") || document.querySelector(".oml2d-stage");
        if (st) st.classList.add("is-ready");
      }

      function canvasHasInk(canvas) {
        try {
          var w = canvas.width, h = canvas.height;
          if (!w || !h) return false;
          /* 只采样中间一小块，避免每帧读全图 */
          var ctx = canvas.getContext("2d", { willReadFrequently: true });
          if (!ctx) {
            /* WebGL 上下文拿不到 2d，退化为"有尺寸就算就绪" */
            return w > 40 && h > 40;
          }
          var sx = Math.floor(w / 2) - 20, sy = Math.floor(h / 3);
          var d = ctx.getImageData(sx, sy, 40, 40).data;
          for (var i = 3; i < d.length; i += 4) {
            if (d[i] > 8) return true;   /* 有非透明像素 */
          }
          return false;
        } catch (e) {
          /* 跨域或上下文类型不匹配，退回尺寸判断 */
          return canvas.width > 40 && canvas.height > 40;
        }
      }

      (function poll() {
        if (shown) return;

        var st = document.getElementById("oml2d-stage") || document.querySelector(".oml2d-stage");
        if (st) {
          var cv = st.querySelector ? st.querySelector("canvas") : null;
          var r = st.getBoundingClientRect();

          var sized = r.width > 40 && r.height > 40;
          var inked = cv ? canvasHasInk(cv) : false;

          if (sized && (inked || Date.now() - start > 6000)) {
            show();
            return;
          }
        }

        if (Date.now() - start > TIMEOUT) {
          show();
          return;
        }
        setTimeout(poll, 250);
      })();
    }
    function bindStage() {
      if (stageBound) return;
      stageBound = true;

      document.addEventListener(
        "click",
        function (event) {
          var host = findStage();
          if (!host) return;

          var r = host.getBoundingClientRect();
          if (r.width < 20 || r.height < 20) return;
          if (event.clientX < r.left || event.clientX > r.right) return;
          if (event.clientY < r.top || event.clientY > r.bottom) return;

          /* 点在菜单按钮上就不说话（菜单已关，防万一） */
          var t = event.target;
          if (t && t.closest && t.closest(".oml2d-menus")) return;

          say(randomLine());

          /* 顺手让模型做个动作，点起来更有反馈 */
          try {
            var rt = window.OML2D;
            if (rt && rt.getModel && rt.getModel()) {
              var m = rt.getModel();
              if (m && typeof m.motion === "function") m.motion();
            }
          } catch (e) {
            /* 动作失败不影响说话 */
          }
        },
        true
      );
    }

    /* 彻底干掉落库自带的气泡。
       它在 Shadow DOM 里会反复重建，所以不能只改 style，
       要往 Shadow DOM 里注入一条常驻样式，再顺手兜底隐藏 */
    function killLibraryTips() {
      function inject(root) {
        if (!root || root.__moeTipStyled) return;
        try {
          var st = document.createElement("style");
          st.textContent =
            "#oml2d-tips,#oml2d-tips-content,.oml2d-tips,.oml2d-tips-content{display:none!important;opacity:0!important;visibility:hidden!important;pointer-events:none!important;}";
          (root === document ? document.head : root).appendChild(st);
          root.__moeTipStyled = true;
        } catch (e) {}
      }

      function scan(root) {
        if (!root.querySelectorAll) return;
        inject(root);

        var hit = root.querySelectorAll('[id*="oml2d-tips"], [class*="oml2d-tips"]');
        for (var i = 0; i < hit.length; i++) {
          hit[i].style.setProperty("display", "none", "important");
          hit[i].style.setProperty("opacity", "0", "important");
          hit[i].style.setProperty("visibility", "hidden", "important");
        }

        var all = root.querySelectorAll("*");
        for (var k = 0; k < all.length; k++) {
          if (all[k].shadowRoot) scan(all[k].shadowRoot);
        }
      }
      try { scan(document); } catch (e) {}
    }

    var tipGuardStarted = false;
    function startTipGuard() {
      if (tipGuardStarted) return;
      tipGuardStarted = true;

      killLibraryTips();

      /* 关键：库一插入气泡元素就同步隐藏，赶在下一帧绘制之前，所以不会闪 */
      try {
        var mo = new MutationObserver(function () { killLibraryTips(); });
        mo.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ["style", "class"] });
      } catch (e) {}

      /* 兜底，防止某些情况下 observer 没覆盖到 */
      setInterval(killLibraryTips, 1500);
    }

    function boot(runtime) {
      if (booted || failed) return;
      if (!runtime || typeof runtime.loadOml2d !== "function") {
        /* 没有兜底立绘：加载不到就保持清爽，不再换静态图 */
        failed = true;
        return;
      }
      /* 必须在 loadOml2d 之前启动，否则第一个气泡会先画出来再被藏 */
      startTipGuard();

      try {
        var petKey = pickPet();
        var pet = PETS[petKey];
            /* 手机端不加载初音：模型 11.5MB 太大，也会挡住正文 */
            var isMobile = window.matchMedia && window.matchMedia("(max-width: 768px)").matches;
            if (isMobile) {
              /* 手机上什么都不做，右下角保持清爽 */
              booted = true;
              return;
            }
        runtime.loadOml2d({
          models: [
            {
              path: pet.path,
              scale: pet.scale,
              position: pet.position,
              stageStyle: { height: pet.height, left: "auto", right: 0, bottom: 0 }
            }
          ],
          /* 关掉库自带气泡：它的位置会被模型头部压住，改用我们自己的 .moe-bubble */
          tips: {
            messageLine: 0,
            idleTips: { message: [], duration: 0, interval: 0 },
            welcomeTips: { message: {}, duration: 0 },
            copyTips: { message: [], duration: 0 }
          },
          /* 关掉右下角那排圆形按钮（换装 / 切换模型 / 关于 / 信息） */
          menus: { disable: true },
          statusBar: { disable: true },
          /* 鼠标跟随（默认开，这里显式写上，避免版本差异把它关掉） */
          autoInteract: true,
          primaryColor: "#ff7eb3",
          /* 手机端不显示初音（模型太大，挡内容） */
          mobileDisplay: false
        });
        booted = true;

        setTimeout(bindStage, 1200);

        /* 等模型真正画出来再显示舞台。
           库自带 slide-in 动画 1 秒就结束，但 9MB 模型要好几秒才渲染完，
           动画结束时舞台停在半位置，看起来就是"无头"的初音。
           这里轮询画布是否已画出内容，就绪后才让舞台淡入。 */
        waitStageReady();
        /* 库自带气泡已关闭，进站问候改用自己的气泡 */
        setTimeout(function () {
          say(greetingByHour());
        }, 1500);
      } catch (e) {
        /* 初始化失败就静默结束，不再挂静态立绘 */
      }
    }

    function loadScript(src, onload, onerror) {
      var s = document.createElement("script");
      s.src = src;
      s.async = true;
      s.onload = onload;
      s.onerror = onerror;
      document.head.appendChild(s);
    }

    function loadRuntime() {
      function loadModel() {
        loadScript("/libs/oh-my-live2d.min.js", function () {
          /* 脚本 onload 时全局可能还没挂上，轮询最多 6 秒再放弃 */
          var _tries = 0;
          (function waitRuntime() {
            if (window.OML2D && typeof window.OML2D.loadOml2d === "function") {
              boot(window.OML2D);
              return;
            }
            if (++_tries > 40) return;
            setTimeout(waitRuntime, 150);
          })();
        }, function () {
          /* 脚本加载失败：不显示任何替代立绘 */
        });
      }

      /* model3 模型必须先有 Cubism Core，再加载渲染库 */
      loadScript("/libs/live2dcubismcore.min.js", loadModel, function () {
        /* Core 加载失败也试一次，model2 模型不依赖它 */
        loadModel();
      });

    }

    /* 初音延迟加载：首屏先把文章交给用户，网络空闲时再拉 11MB 的模型 */
    (function scheduleLive2D() {
      var started = false;
      function start() {
        if (started) return;
        started = true;
        loadRuntime();
      }
      /* 等首屏资源（大图）走完再开始，避免抢带宽 */
      if (document.readyState === "complete") {
        setTimeout(start, 400);
      } else {
        window.addEventListener("load", function () { setTimeout(start, 400); }, { once: true });
      }
      /* 兜底：最多等 6 秒 */
      setTimeout(start, 6000);
    })();
  }

  /* =========================================================
     5. 去掉正文里与文章标题重复的一级标题
     （markdown 里写了 "# 标题"，会和页面大标题重复显示）
     ========================================================= */
  function dedupeTitle() {
    var content = document.querySelector(".post-content");
    var titleEl = document.querySelector(".post-title");
    if (!content || !titleEl) return;

    var h1 = content.querySelector("h1");
    if (!h1) return;

    function norm(s) {
      return String(s || "")
        .replace(/[\s\u3000「」『』《》〈〉—\-－·…、，,。.!！?？:：;；"'“”‘’()（）\[\]【】]/g, "")
        .toLowerCase();
    }

    var a = norm(h1.textContent);
    var b = norm(titleEl.textContent);
    if (!a || !b) return;

    if (a === b || (a.length > 8 && b.length > 8 && (a.indexOf(b) > -1 || b.indexOf(a) > -1))) {
      h1.style.display = "none";
    }
  }

  /* =========================================================
     6. 文章列表页「快速筛选栏」（纯前端过滤，不刷新）
     ========================================================= */
  function initArchiveFilter() {
    var bar = document.getElementById("filterBar");
    var list = document.getElementById("archiveList");
    var empty = document.getElementById("filterEmpty");
    var pager = document.getElementById("archivePager");
    var dataEl = document.getElementById("allPostsData");
    if (!bar || !list || !dataEl) return;

    var posts = [];
    try { posts = JSON.parse(dataEl.textContent || "[]"); } catch (e) { return; }
    if (!posts.length) return;

    var chips = Array.prototype.slice.call(bar.querySelectorAll(".filter-chip"));
    if (!chips.length) return;

    function esc(s) {
      return String(s == null ? "" : s)
        .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
    }

    /* 用完整数据重建列表，保证任何分类都显示全部文章 */
    function render(filter) {
      var out = [];
      var lastYear = null;

      posts.forEach(function (p) {
        var ok = !filter || p.c.indexOf(filter) > -1;
        if (!ok) return;

        if (p.y !== lastYear) {
          lastYear = p.y;
          out.push('<h2 class="archive-year">' + esc(p.y) + "</h2>");
        }

        var tagHtml = "";
        if (p.s.length) {
          tagHtml = '<span class="archive-tags">' +
            p.s.map(function (t) { return '<span class="archive-tag">#' + esc(t) + "</span>"; }).join("") +
            "</span>";
        }
        var catHtml = p.c.length ? '<span class="archive-cat">' + esc(p.c[0]) + "</span>" : "";

        out.push(
          '<a class="archive-item" href="' + esc(p.u) + '">' +
            '<span class="archive-date">' + esc(p.m) + "</span>" +
            '<span class="archive-title">' + esc(p.t) + "</span>" +
            '<span class="archive-meta">' + tagHtml + catHtml + "</span>" +
          "</a>"
        );
      });

      list.innerHTML = out.join("");
      if (empty) empty.hidden = out.length !== 0;

      /* 筛选时隐藏整站分页；全部时显示 */
      if (pager) pager.style.display = filter ? "none" : "";
    }

    chips.forEach(function (chip) {
      chip.addEventListener("click", function () {
        var filter = chip.getAttribute("data-filter") || "";
        var clickingActive = chip.classList.contains("is-active") && filter !== "";

        chips.forEach(function (c) { c.classList.remove("is-active"); });

        if (clickingActive) {
          chip = chips[0];
          filter = "";
        }
        chip.classList.add("is-active");

        render(filter);
      });
    });

    render("");
  }

  /* =========================================================
     7. 文章目录（TOC）滚动高亮
     ========================================================= */
  function initPostToc() {
    var floating = document.getElementById("postToc");
    var content = document.querySelector(".post-content");
    if (!content) return;

    var links = Array.prototype.slice.call(
      document.querySelectorAll(".post-toc .toc-link, .post-toc-inline .toc-link")
    );
    if (!links.length) return;

    /* 把链接和真实标题对应起来。
       注意：Hexo 的 toc() 输出的是 URL 编码后的 fragment（%E4%B8%80...），
       而标题 id 是原始中文，必须先解码才能 getElementById */
    var targets = [];
    links.forEach(function (a) {
      var href = a.getAttribute("href") || "";
      if (href.charAt(0) !== "#") return;

      var raw = href.slice(1);
      var id = raw;
      try {
        id = decodeURIComponent(raw);
      } catch (e) {
        id = raw;
      }

      var el = document.getElementById(id) || document.getElementById(raw);
      if (!el) return;

      a.setAttribute("data-toc-id", id);
      targets.push({ id: id, el: el });
    });
    if (!targets.length) return;

    /* 同一标题可能出现两次（浮动 + 折叠），一起高亮 */
    function setActive(id) {
      links.forEach(function (a) {
        a.classList.toggle("is-active", a.getAttribute("data-toc-id") === id);
      });

      if (!floating) return;
      var active = floating.querySelector(".toc-link.is-active");
      var box = floating.querySelector(".post-toc-body");
      if (!active || !box) return;

      var ar = active.getBoundingClientRect();
      var br = box.getBoundingClientRect();
      if (ar.top < br.top + 6 || ar.bottom > br.bottom - 6) {
        box.scrollTop += ar.top - br.top - br.height / 2 + ar.height / 2;
      }
    }

    /* 视口上方留出多少像素算「已经在看这一节」 */
    var OFFSET = 140;
    var ticking = false;
    var currentId = targets[0].id;

    function update() {
      ticking = false;
      var current = targets[0];
      for (var i = 0; i < targets.length; i++) {
        if (targets[i].el.getBoundingClientRect().top <= OFFSET) {
          current = targets[i];
        } else {
          break;
        }
      }
      /* 滚到底部时，强制选最后一项 */
      if (window.innerHeight + window.pageYOffset >= document.documentElement.scrollHeight - 4) {
        current = targets[targets.length - 1];
      }
      if (current.id !== currentId) {
        currentId = current.id;
        setActive(currentId);
      }
    }

    function onScroll() {
      if (ticking) return;
      ticking = true;
      if (window.requestAnimationFrame) {
        window.requestAnimationFrame(update);
      } else {
        setTimeout(update, 60);
      }
    }

    /* 点击目录后立刻高亮，不等滚动事件（锚点跳转是瞬间的） */
    links.forEach(function (a) {
      a.addEventListener("click", function () {
        var id = a.getAttribute("data-toc-id");
        if (!id) return;
        currentId = id;
        setActive(id);
        /* 浏览器平滑滚动结束后再校正一次 */
        setTimeout(update, 420);
      });
    });

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    window.addEventListener("hashchange", function () {
      setTimeout(update, 120);
    });
    update();
  }

  /* =========================================================
     启动
     ========================================================= */
  document.addEventListener("DOMContentLoaded", function () {

    /* 这几件事很轻，立即做 */
    initReveal();
    initCopyMail();
    initImageZoom();
    initClickParticles();
    wrapTables();
    dedupeTitle();
    initArchiveFilter();
    initPostToc();

    /* 看板娘要下 11.5MB（Core + 运行时 + 模型），绝不参与首屏竞争：
       等 window.load 之后（首屏资源全部下完）再延迟 3 秒才开始，
       期间右下角是空的。用户一有操作则提前开始。 */
    function scheduleCompanion() {
      function start() {
        setTimeout(initCompanion, 3000);
      }
      if (document.readyState === "complete") {
        start();
      } else {
        window.addEventListener("load", start, { once: true });
      }
    }

    /* 用户在页面上一有真实操作，也立刻开始加载（说明他愿意等） */
    var eager = false;
    function onFirstIntent() {
      if (eager) return;
      eager = true;
      initCompanion();
    }
    /* 安全网：万一 load 事件被某个卡住的资源拖住，最多 8 秒也要开始 */
    setTimeout(function () {
      if (!eager) { eager = true; initCompanion(); }
    }, 8000);

    /* 安全网：万一 load 事件被某个卡住的资源拖住，最多 8 秒也要开始 */    ["pointerdown", "scroll", "keydown"].forEach(function (evt) {
      window.addEventListener(evt, onFirstIntent, { once: true, passive: true });
    });

    scheduleCompanion();
  });
})();
