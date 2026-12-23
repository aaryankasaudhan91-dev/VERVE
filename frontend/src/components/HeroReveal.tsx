import React, { useEffect, useRef } from "react";

interface HeroRevealProps {
  hero: React.RefObject<HTMLElement | null>;
  onDone: () => void;
}

const GLIDE = "cubic-bezier(0.76, 0, 0.18, 1)";

/** Opening moment: the logo appears in a small frame, which then grows to fill the screen while the logo moves to the header. */
export const HeroReveal: React.FC<HeroRevealProps> = ({ hero, onDone }) => {
  const curtain = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const mark = useRef<HTMLImageElement>(null);

  useEffect(() => {
    const [c, f, m] = [curtain.current, frame.current, mark.current];
    const to = hero.current?.getBoundingClientRect();
    const rest = document.querySelector("header img")?.getBoundingClientRect();
    if (!c || !f || !m || !to || !rest || !rest.width) return onDone();

    const cx = window.innerWidth / 2;
    const cy = window.innerHeight / 2;
    const w = Math.min(300, window.innerWidth * 0.62);
    const h = w * 0.86;
    const box = (left: number, top: number, width: number, height: number) => ({ left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` });
    const small = box(cx - w / 2, cy - h / 2, w, h);
    const lw = w * 0.68;
    const lh = (lw * rest.height) / rest.width;

    const running = [
      f.animate([{ ...small, opacity: 0, transform: "translateY(16px)" }, { ...small, opacity: 1, transform: "none" }], { duration: 450, easing: "ease-out", fill: "both" }),
      m.animate(
        [
          { clipPath: "polygon(-40% 0, -40% 0, -70% 100%, -70% 100%)" },
          { clipPath: "polygon(-40% 0, 140% 0, 110% 100%, -70% 100%)" }
        ],
        { delay: 250, duration: 850, easing: "cubic-bezier(0.3, 0, 0.2, 1)", fill: "both" }
      ),
      f.animate([small, box(to.left, to.top, to.width, to.height)], { delay: 1350, duration: 1000, easing: GLIDE, fill: "forwards" }),
      m.animate([box(cx - lw / 2, cy - lh / 2, lw, lh), box(rest.left, rest.top, rest.width, rest.height)], { delay: 1350, duration: 1000, easing: GLIDE, fill: "both" }),
      c.animate([{ opacity: 1 }, { opacity: 0 }], { delay: 2350, duration: 450, easing: "ease-out", fill: "both" })
    ];
    const finish = window.setTimeout(onDone, 2850);
    return () => {
      window.clearTimeout(finish);
      running.forEach((a) => a.cancel());
    };
  }, []);

  return (
    <div ref={curtain} onClick={onDone} aria-hidden="true" className="fixed inset-0 z-[60] verve-light-bg">
      <div ref={frame} className="tile !p-0 fixed" />
      <img ref={mark} src="/verve-logo.svg" alt="" className="fixed" />
    </div>
  );
};
