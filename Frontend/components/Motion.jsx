'use client';
import { MotionProvider, SmoothScroll, Cursor, IntroLoader } from 'jks-engine/react';

const afterFirstPaint = () =>
  new Promise((resolve) => {
    if (typeof window === 'undefined') return resolve();
    requestAnimationFrame(() => setTimeout(resolve, 0));
  });

const enable = {
  blurText: true,
  scrollfx: true,
  tilt: true,
  marquee: true,
  cursor: true,
  loader: true,
  gesture: true,
  shader: async () => {
    await afterFirstPaint();
    return true;
  },
  gsap: async () => {
    await afterFirstPaint();
    const g = await import('gsap');
    const st = await import('gsap/ScrollTrigger');
    return { gsap: g.gsap ?? g.default, ScrollTrigger: st.ScrollTrigger };
  },
  lenis: async () => ({ Lenis: (await import('lenis')).default }),
};

export default function Motion({ children }) {
  return (
    <MotionProvider enable={enable} onWarn={(m) => console.warn(m)}>
      <SmoothScroll />
      <Cursor />
      <IntroLoader opts={{ maxDuration: 1200 }} />
      {children}
    </MotionProvider>
  );
}
