/* motion.js — 羊毛情报局动效层（v5 简报版）。
   原生 JS、零外部库、零外部请求。只做表现层增强：
   开屏跳过与兜底移除、卡片入场 stagger。功能逻辑全在 app.js。
   prefers-reduced-motion 时：开屏直接移除、入场即终态。 */
(function () {
  "use strict";

  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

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
        window.setTimeout(removeSplash, 320);
      };
      splash.addEventListener("click", skip);
      window.addEventListener("keydown", skip, { once: true });
      /* 动画总长约 0.9s；1.4s 兜底，任何情况下不挡死页面 */
      window.setTimeout(removeSplash, 1400);
    }
  }

  /* ---------- 卡片入场 stagger ----------
     app.js 每次 render 全量替换卡片。用按钮 data-id 组成的签名区分：
     签名变了（筛选/搜索/排序/分区）→ stagger 入场；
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
      }, { threshold: 0.04, rootMargin: "0px 0px -24px 0px" });
    }

    function process() {
      var cards = cardsEl.querySelectorAll(".card");
      var ids = [];
      cards.forEach(function (card) {
        var btn = card.querySelector("[data-id]");
        ids.push(btn ? btn.getAttribute("data-id") : "");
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
        card.style.transitionDelay = Math.min(index, 11) * 40 + "ms";
        io.observe(card);
        /* 兜底：IO 异常时 3 秒后强制终态，绝不留 invisible 卡片 */
        window.setTimeout(function () {
          card.classList.add("in");
          card.style.transitionDelay = "";
        }, 3000);
        card.addEventListener("transitionend", function () {
          card.style.transitionDelay = "";
        }, { once: true });
      });
    }

    process();
    new MutationObserver(process).observe(cardsEl, { childList: true });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initCards);
  } else {
    initCards();
  }
})();
