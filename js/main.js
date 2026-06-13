/* ============================================================
   STUDIO NOVA — scroll-driven book
   Lenis (smooth scroll) + GSAP ScrollTrigger (page flips)
   ============================================================ */
(function () {
  "use strict";

  gsap.registerPlugin(ScrollTrigger);

  /* ---------- Theme toggle (White / Black) ---------- */
  var root = document.documentElement;
  var toggle = document.getElementById("themeToggle");
  function paintToggle() {
    var light = root.classList.contains("light");
    toggle.setAttribute("aria-pressed", light ? "true" : "false");
    // show the mode you can switch TO
    toggle.querySelector(".theme-toggle__icon").textContent = light ? "☾" : "☀";
    toggle.querySelector(".theme-toggle__label").textContent = light ? "Dark" : "Light";
  }
  if (toggle) {
    paintToggle();
    toggle.addEventListener("click", function () {
      root.classList.toggle("light");
      try { localStorage.setItem("theme", root.classList.contains("light") ? "light" : "dark"); } catch (e) {}
      paintToggle();
    });
  }

  /* ---------- Smooth scrolling via Lenis ---------- */
  var lenis = new Lenis({ duration: 1.1, smoothWheel: true });
  lenis.on("scroll", ScrollTrigger.update);
  gsap.ticker.add(function (time) { lenis.raf(time * 1000); });
  gsap.ticker.lagSmoothing(0);

  /* ---------- Top progress bar (all viewports) ---------- */
  var bar = document.querySelector(".progress__bar");
  function setBar(p) { if (bar) bar.style.width = (p * 100).toFixed(2) + "%"; }
  lenis.on("scroll", function (e) {
    var max = document.documentElement.scrollHeight - window.innerHeight;
    setBar(max > 0 ? e.scroll / max : 0);
  });

  /* ---------- Inject lighting overlays into each leaf ---------- */
  var leaves = Array.prototype.slice.call(document.querySelectorAll(".leaf"));
  leaves.forEach(function (leaf) {
    var shade = document.createElement("div");
    shade.className = "leaf__shade";
    leaf.appendChild(shade);
  });

  var N = leaves.length;
  var clamp = function (v) { return v < 0 ? 0 : v > 1 ? 1 : v; };

  function applyFlip(progress) {
    for (var i = 0; i < N; i++) {
      var leaf = leaves[i];
      var local = clamp(progress * N - i);          // 0→1 over this leaf's segment
      leaf.style.transform = "rotateY(" + (-180 * local) + "deg)";

      // z-stack: unflipped on the right, flipping on top, flipped on the left
      var z;
      if (local <= 0)      z = N - i;               // right pile (leaf 0 on top)
      else if (local >= 1) z = N + i;               // left pile (latest on top)
      else                 z = 2 * N + 5;           // mid-flip: above everything
      leaf.style.zIndex = z;

      // physical dimming, peaks mid-flip
      var shade = leaf.querySelector(".leaf__shade");
      if (shade) shade.style.opacity = (Math.sin(local * Math.PI) * 0.45).toFixed(3);
    }
  }

  /* ---------- Desktop only: pin the scene and drive flips ---------- */
  var hint = document.getElementById("sceneHint");
  var bookEl = document.getElementById("book");
  var mm = gsap.matchMedia();

  // Scale the whole book (and its content) down to fit the viewport,
  // so a page's content never overflows — responsive inside the book.
  function fitBook() {
    var bw = bookEl.offsetWidth || 880;   // fixed design size (unaffected by scale)
    var bh = bookEl.offsetHeight || 660;
    var s = Math.min((window.innerWidth * 0.92) / bw,
                     (window.innerHeight * 0.90) / bh);
    s = Math.min(s, 1.2);                  // don't blow it up on huge monitors
    root.style.setProperty("--book-scale", s.toFixed(4));
  }

  mm.add("(min-width: 769px)", function () {
    fitBook();
    applyFlip(0);
    window.addEventListener("resize", fitBook);

    var st = ScrollTrigger.create({
      trigger: "#scene",
      start: "top top",
      end: function () { return "+=" + ((N + 0.6) * window.innerHeight); },
      pin: true,
      scrub: 0.6,
      onUpdate: function (self) {
        applyFlip(self.progress);
        if (hint) hint.style.opacity = self.progress > 0.02 ? "0" : "1";
      }
    });

    // cleanup when leaving this breakpoint (resize to mobile)
    return function () {
      st.kill();
      window.removeEventListener("resize", fitBook);
      root.style.setProperty("--book-scale", "1");
      leaves.forEach(function (leaf) {
        leaf.style.transform = "";
        leaf.style.zIndex = "";
        var s = leaf.querySelector(".leaf__shade");
        if (s) s.style.opacity = "";
      });
    };
  });

  /* ---------- Mobile (≤768px): single page, still flips on scroll ----------
     Each face is its own full-screen page; we turn one page at a time. */
  mm.add("(max-width: 768px)", function () {
    // Reading order: every leaf face (front→back, in leaf order), then the
    // right-base contact page last. (.page--right-base sits early in the DOM,
    // so we can't rely on querySelectorAll's document order here.)
    var pages = Array.prototype.slice.call(document.querySelectorAll(".leaf__face"));
    var rightBase = document.querySelector(".page--right-base .face");
    if (rightBase) pages.push(rightBase);
    var M = pages.length;     // total pages
    var F = M - 1;            // flips (the last page stays put)

    pages.forEach(function (p, i) {
      p.style.zIndex = M - i;             // page 0 on top, descending
      p.style.transform = "rotateY(0deg)";
    });

    function applyFlipMobile(progress) {
      for (var i = 0; i < M; i++) {
        if (i >= F) { pages[i].style.transform = "rotateY(0deg)"; continue; }
        var local = clamp(progress * F - i);
        pages[i].style.transform = "rotateY(" + (-180 * local) + "deg)";
      }
    }

    fitBook();
    applyFlipMobile(0);
    window.addEventListener("resize", fitBook);

    var stM = ScrollTrigger.create({
      trigger: "#scene",
      start: "top top",
      end: function () { return "+=" + ((F + 0.6) * window.innerHeight); },
      pin: true,
      scrub: 0.6,
      onUpdate: function (self) {
        applyFlipMobile(self.progress);
        if (hint) hint.style.opacity = self.progress > 0.02 ? "0" : "1";
      }
    });

    return function () {
      stM.kill();
      window.removeEventListener("resize", fitBook);
      root.style.setProperty("--book-scale", "1");
      pages.forEach(function (p) { p.style.transform = ""; p.style.zIndex = ""; });
    };
  });

  // Recalculate on load (fonts/images can shift layout)
  window.addEventListener("load", function () { ScrollTrigger.refresh(); });
})();
