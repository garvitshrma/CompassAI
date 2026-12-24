import { useEffect } from "react";

const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const finePointer = () => matchMedia("(pointer: fine)").matches;

/* All landing-page motion in one place. Everything here is decoration: the page
   works and reads the same with it off, and it is off for reduced motion. */
export function useLandingMotion(root) {
  useEffect(() => {
    const page = root.current;
    if (!page) return undefined;
    const cleanups = [];
    const on = (target, type, handler, options) => {
      target.addEventListener(type, handler, options);
      cleanups.push(() => target.removeEventListener(type, handler, options));
    };

    // ---- reveal on scroll -----------------------------------------------------
    const revealed = page.querySelectorAll("[data-reveal]");
    if (reducedMotion() || !("IntersectionObserver" in window)) {
      revealed.forEach((node) => node.classList.add("in"));
    } else {
      const observer = new IntersectionObserver((entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.classList.add("in");
          observer.unobserve(entry.target);
        }
      }, { threshold: 0.12, rootMargin: "0px 0px -40px 0px" });
      revealed.forEach((node) => observer.observe(node));
      cleanups.push(() => observer.disconnect());
    }
    requestAnimationFrame(() => page.classList.add("ready"));

    if (reducedMotion()) return () => cleanups.forEach((fn) => fn());

    // ---- scroll progress + scroll parallax -------------------------------------
    const hero = page.querySelector(".hero");
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const max = document.documentElement.scrollHeight - innerHeight;
        page.style.setProperty("--progress", max > 0 ? (scrollY / max).toFixed(4) : 0);
        if (hero && scrollY < innerHeight * 1.2) hero.style.setProperty("--sy", scrollY.toFixed(1));
      });
    };
    on(window, "scroll", onScroll, { passive: true });
    onScroll();

    // ---- sonar ping on click ----------------------------------------------------
    on(page, "pointerdown", (event) => {
      if (event.button !== 0 || event.target.closest("input, textarea, select, .chat-log")) return;
      const ping = document.createElement("span");
      ping.className = "ping";
      ping.style.left = `${event.clientX}px`;
      ping.style.top = `${event.clientY}px`;
      document.body.appendChild(ping);
      setTimeout(() => ping.remove(), 1000);
    });

    if (!finePointer()) return () => cleanups.forEach((fn) => fn());

    // ---- hero: mouse parallax + compass needle ----------------------------------
    const needle = page.querySelector(".needle-hub");
    if (hero) {
      let heroFrame = 0;
      on(hero, "pointermove", (event) => {
        cancelAnimationFrame(heroFrame);
        heroFrame = requestAnimationFrame(() => {
          const box = hero.getBoundingClientRect();
          hero.style.setProperty("--mx", ((event.clientX - box.left) / box.width - 0.5).toFixed(3));
          hero.style.setProperty("--my", ((event.clientY - box.top) / box.height - 0.5).toFixed(3));
          if (needle) {
            const hub = needle.getBoundingClientRect();
            const angle = Math.atan2(event.clientY - (hub.top + hub.height / 2), event.clientX - (hub.left + hub.width / 2));
            hero.style.setProperty("--needle", `${(angle * 180) / Math.PI + 90}deg`);
          }
        });
      });
      on(hero, "pointerleave", () => {
        hero.style.setProperty("--mx", 0);
        hero.style.setProperty("--my", 0);
      });
    }

    // ---- magnetic buttons -------------------------------------------------------
    page.querySelectorAll("[data-magnetic]").forEach((button) => {
      on(button, "pointermove", (event) => {
        const box = button.getBoundingClientRect();
        button.style.setProperty("--tx", `${(event.clientX - box.left - box.width / 2) * 0.18}px`);
        button.style.setProperty("--ty", `${(event.clientY - box.top - box.height / 2) * 0.28}px`);
      });
      on(button, "pointerleave", () => { button.style.setProperty("--tx", "0px"); button.style.setProperty("--ty", "0px"); });
    });

    // ---- tilt cards -------------------------------------------------------------
    page.querySelectorAll("[data-tilt]").forEach((card) => {
      on(card, "pointermove", (event) => {
        const box = card.getBoundingClientRect();
        const x = (event.clientX - box.left) / box.width;
        const y = (event.clientY - box.top) / box.height;
        card.style.setProperty("--rx", `${(0.5 - y) * 7}deg`);
        card.style.setProperty("--ry", `${(x - 0.5) * 9}deg`);
        card.style.setProperty("--gx", `${x * 100}%`);
        card.style.setProperty("--gy", `${y * 100}%`);
        card.classList.add("tilting");
      });
      on(card, "pointerleave", () => {
        card.style.setProperty("--rx", "0deg");
        card.style.setProperty("--ry", "0deg");
        card.classList.remove("tilting");
      });
    });

    return () => { cancelAnimationFrame(frame); cleanups.forEach((fn) => fn()); };
  }, [root]);
}

/* A burst of small sparks around a point, used when the map pin is clicked. */
export function sparks(x, y, colors = ["#E7B53C", "#17160F", "#5B7340", "#FFFDF8"]) {
  if (reducedMotion()) return;
  for (let i = 0; i < 14; i += 1) {
    const spark = document.createElement("i");
    spark.className = "spark";
    const angle = (Math.PI * 2 * i) / 14 + Math.random() * 0.4;
    const distance = 38 + Math.random() * 46;
    spark.style.left = `${x}px`;
    spark.style.top = `${y}px`;
    spark.style.setProperty("--dx", `${Math.cos(angle) * distance}px`);
    spark.style.setProperty("--dy", `${Math.sin(angle) * distance}px`);
    spark.style.background = colors[i % colors.length];
    document.body.appendChild(spark);
    spark.addEventListener("animationend", () => spark.remove(), { once: true });
  }
}
