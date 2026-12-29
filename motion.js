/* motion.js — 羊毛情报局动效层（v3 羊绒高级感换肤，动效逻辑不变）。
   原生 JS、零外部库、零外部请求。只做表现层增强：
   开屏跳过、统计 count-up、快讯 ticker、卡片入场 stagger、
   tabs 滑动 pill、Hero 视差。功能逻辑全在 app.js，本文件不碰数据。
   prefers-reduced-motion 时：开屏直接移除、ticker 静止、入场即终态、视差关。 */
(function () {
  "use strict";

  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var finePointer = window.matchMedia("(pointer: fine)").matches;

  /* ---------- 开屏：跳过与兜底移除（CSS 动画是第一保险，这里是第二保险） ---------- */
  var splash = document.getElementById("splash");
  function removeSplash() {
    if (splash && splash.parentNode) splash.parentNode.removeChild(splash);
    splash = null;
  }
  if (splash) {
    if (reduced) {
      removeSplash();
    } else {
      var skip = function () {
        if (!splash) return;
        splash.classList.add("splash-skip");
        document.documentElement.classList.add("splash-done");
        window.setTimeout(removeSplash, 380);
      };
      splash.addEventListener("click", skip);
      window.addEventListener("keydown", skip, { once: true });
      /* 动画总长约 1.3s；2s 兜底，任何情况下不挡死页面 */
      window.setTimeout(removeSplash, 2000);
    }
  }

  function ready(fn) {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", fn);
    } else {
      fn();
    }
  }

  ready(function () {
    try { initTicker(); } catch (e) { /* 动效失败不影响功能 */ }
    try { initCards(); } catch (e) {}
    try { initCountUp(); } catch (e) {}
    try { initTabIndicator(); } catch (e) {}
    try { initParallax(); } catch (e) {}
  });

  /* ---------- 快讯 ticker：标题取自页面已有卡片，textContent 写入防注入 ---------- */
  function initTicker() {
    var track = document.getElementById("ticker-track");
    if (!track) return;
    var fallback = [
      "免费福利先核官方页，再按 S/A/B/C 分级",
      "绑卡、实名、自动续费逐项标注，临期提醒、过期归档",
      "只提供信息与官方链接，不代领、不绑卡、不填个人信息",
    ];
    var built = false;

    function build(titles) {
      if (built) return;
      built = true;
      var list = titles.length ? titles : fallback;
      /* 两份相同内容首尾相接，translateX(-50%) 无缝循环 */
      for (var copy = 0; copy < 2; copy++) {
        list.forEach(function (title) {
          var item = document.createElement("span");
          item.className = "ticker-item";
          item.textContent = title;
          track.appendChild(item);
          var dot = document.createElement("span");
          dot.className = "ticker-dot";
          dot.textContent = "◆";
          dot.setAttribute("aria-hidden", "true");
          track.appendChild(dot);
        });
      }
      if (reduced) track.classList.add("ticker-static");
    }

    function collect() {
      var cards = document.querySelectorAll("#cards .card");
      if (!cards.length) return false;
      var hot = [];
      var rest = [];
      cards.forEach(function (card) {
        var h = card.querySelector("h3");
        if (!h || !h.textContent.trim()) return;
        var badge = card.querySelector(".grade-badge");
        var grade = badge ? badge.textContent.trim() : "";
        var expiring = card.querySelector(".expiring-badge");
        var label = (expiring ? "临期 · " : grade ? grade + " 级 · " : "") + h.textContent.trim();
        if (expiring || grade === "S" || grade === "A") hot.push(label);
        else rest.push(label);
      });
      build(hot.concat(rest).slice(0, 12));
      return true;
    }

    if (collect()) return;
    var cardsEl = document.getElementById("cards");
    if (!cardsEl) { build([]); return; }
    var observer = new MutationObserver(function () {
      if (collect()) observer.disconnect();
    });
    observer.observe(cardsEl, { childList: true });
    /* 3 秒还没数据就用固定文案，不留空条 */
    window.setTimeout(function () {
      observer.disconnect();
      build([]);
    }, 3000);
  }

  /* ---------- 卡片入场 stagger + 等级水印 ----------
     app.js 每次 render 全量替换卡片。用按钮 data-id 组成的签名区分：
     签名变了（筛选/搜索/排序）→ stagger 入场；
     签名没变（标记已领取/收藏）→ 直接终态，不重播。 */
  function initCards() {
    var cardsEl = document.getElementById("cards");
    if (!cardsEl) return;
    var lastSignature = null;
    var io = null;
    if (!reduced && "IntersectionObserver" in window) {
      io = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add("in");
            io.unobserve(entry.target);
          }
        });
      }, { threshold: 0.06, rootMargin: "0px 0px -32px 0px" });
    }

    function process() {
      var cards = cardsEl.querySelectorAll(".card");
      var ids = [];
      cards.forEach(function (card) {
        var btn = card.querySelector("[data-id]");
        ids.push(btn ? btn.getAttribute("data-id") : "");
        var badge = card.querySelector(".grade-badge");
        if (badge) card.setAttribute("data-grade", badge.textContent.trim());
      });
      var signature = ids.join("|");
      var sameSet = signature === lastSignature;
      lastSignature = signature;

      cards.forEach(function (card, index) {
        if (reduced || sameSet || !io) {
          card.classList.add("in");
          return;
        }
        card.classList.add("will-reveal");
        card.style.transitionDelay = Math.min(index, 14) * 45 + "ms";
        io.observe(card);
        /* 兜底：IO 异常时 4 秒后强制终态，绝不留 invisible 卡片 */
        window.setTimeout(function () {
          card.classList.add("in");
          card.style.transitionDelay = "";
        }, 4000);
        card.addEventListener("transitionend", function () {
          card.style.transitionDelay = "";
        }, { once: true });
      });
    }

    process();
    new MutationObserver(process).observe(cardsEl, { childList: true });
  }

  /* ---------- 统计 count-up：终值严格等于真实统计 ---------- */
  function initCountUp() {
    var statsEl = document.getElementById("stats");
    if (!statsEl) return;
    var lastTargets = null;
    var rafId = null;

    function animate() {
      var dds = statsEl.querySelectorAll(".stat dd");
      if (!dds.length) return;
      var targets = [];
      dds.forEach(function (dd) {
        var n = parseInt(dd.textContent, 10);
        targets.push(isNaN(n) ? 0 : n);
      });
      var key = targets.join(",");
      if (key === lastTargets) return;
      var first = lastTargets === null;
      lastTargets = key;
      if (reduced) return; /* DOM 里已是真实值，直接呈现 */

      var starts = targets.map(function () { return first ? 0 : null; });
      if (!first) {
        /* 后续变化从当前显示值滚到新值；读不到就直接落终值 */
        dds.forEach(function (dd, i) {
          var cur = parseInt(dd.textContent, 10);
          starts[i] = isNaN(cur) ? targets[i] : cur;
        });
      }
      var duration = first ? 900 : 450;
      var t0 = null;
      if (rafId) cancelAnimationFrame(rafId);
      function frame(ts) {
        if (t0 === null) t0 = ts;
        var p = Math.min((ts - t0) / duration, 1);
        var eased = 1 - Math.pow(1 - p, 3); /* easeOutCubic */
        dds.forEach(function (dd, i) {
          dd.textContent = String(Math.round(starts[i] + (targets[i] - starts[i]) * eased));
        });
        if (p < 1) {
          rafId = requestAnimationFrame(frame);
        } else {
          dds.forEach(function (dd, i) { dd.textContent = String(targets[i]); });
          rafId = null;
        }
      }
      rafId = requestAnimationFrame(frame);
    }

    animate();
    new MutationObserver(animate).observe(statsEl, { childList: true });
  }

  /* ---------- tabs 滑动 pill 指示条 ---------- */
  function initTabIndicator() {
    var tabsEl = document.getElementById("tabs");
    if (!tabsEl) return;
    var indicator = document.createElement("span");
    indicator.className = "tab-indicator";
    indicator.setAttribute("aria-hidden", "true");
    tabsEl.appendChild(indicator);

    function place() {
      var active = tabsEl.querySelector('.tab[aria-pressed="true"]');
      if (!active) { indicator.style.opacity = "0"; return; }
      indicator.style.opacity = "1";
      indicator.style.width = active.offsetWidth + "px";
      indicator.style.transform = "translateX(" + active.offsetLeft + "px)";
    }
    place();
    /* tabs 每次 render 重建（indicator 也会被清掉），重建后补回并定位 */
    new MutationObserver(function () {
      if (!indicator.parentNode) tabsEl.appendChild(indicator);
      requestAnimationFrame(place);
    }).observe(tabsEl, { childList: true });
    window.addEventListener("resize", place);
  }

  /* ---------- 报头视差（桌面端，rAF 节流，幅度小） ---------- */
  function initParallax() {
    if (reduced || !finePointer) return;
    var header = document.querySelector(".site-header");
    if (!header) return;
    var ticking = false;
    window.addEventListener("mousemove", function (event) {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(function () {
        var x = event.clientX / window.innerWidth - 0.5;
        var y = event.clientY / window.innerHeight - 0.5;
        header.style.setProperty("--px", x.toFixed(3));
        header.style.setProperty("--py", y.toFixed(3));
        ticking = false;
      });
    }, { passive: true });
  }
})();
