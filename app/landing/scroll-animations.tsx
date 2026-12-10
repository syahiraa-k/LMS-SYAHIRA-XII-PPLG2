"use client";

import { useEffect, useRef } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SplitText } from "gsap/SplitText";

export default function ScrollAnimations() {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const scope = root.current?.parentElement;
    if (!scope || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    gsap.registerPlugin(ScrollTrigger, SplitText);
    const context = gsap.context(() => {
      const hero = document.querySelector<HTMLElement>("[data-landing-hero]");
      const headline = hero?.querySelector<HTMLElement>("[data-hero-headline]");
      if (hero && headline) {
        const split = SplitText.create(headline, { type: "words", mask: "words", aria: "auto" });
        gsap.from(split.words, {
          yPercent: 72,
          autoAlpha: 0,
          duration: 0.62,
          stagger: 0.055,
          ease: "power3.out",
          delay: 0.12,
        });
        gsap.from(hero.querySelectorAll("[data-hero-step]"), {
          y: 14,
          autoAlpha: 0,
          duration: 0.55,
          stagger: 0.12,
          ease: "power2.out",
          delay: 0.62,
        });
      }

      scope.querySelectorAll<HTMLElement>("[data-word-reveal]").forEach((heading) => {
        SplitText.create(heading, {
          type: "words",
          mask: "words",
          aria: "auto",
          autoSplit: true,
          onSplit(self) {
            return gsap.from(self.words, {
              yPercent: 55,
              autoAlpha: 0,
              duration: 0.48,
              stagger: 0.035,
              ease: "power2.out",
              scrollTrigger: { trigger: heading, start: "top 86%", once: true },
            });
          },
        });
      });

      scope.querySelectorAll<HTMLElement>("[data-section-reveal]").forEach((section) => {
        gsap.from(section, {
          y: 20,
          autoAlpha: 0,
          duration: 0.64,
          ease: "power2.out",
          scrollTrigger: { trigger: section, start: "top 88%", once: true },
        });
      });
    }, scope);

    return () => context.revert();
  }, []);

  return <div ref={root} className="landing-animation-anchor" aria-hidden="true" />;
}
