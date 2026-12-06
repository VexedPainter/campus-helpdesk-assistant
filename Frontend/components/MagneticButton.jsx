'use client';
import { useRef } from 'react';
import TransitionLink from './TransitionLink';

export default function MagneticButton({ href, onClick, className = 'btn btn-primary', children, ...props }) {
  const ref = useRef(null);

  const handleMove = (e) => {
    if (typeof window === 'undefined') return;
    if (!window.matchMedia('(pointer: fine)').matches) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const dx = ((e.clientX - rect.left) / rect.width - 0.5) * 16;
    const dy = ((e.clientY - rect.top) / rect.height - 0.5) * 16;
    const cx = Math.max(-8, Math.min(8, dx));
    const cy = Math.max(-8, Math.min(8, dy));
    el.style.transform = `translate(${cx.toFixed(1)}px, ${cy.toFixed(1)}px)`;
  };

  const handleLeave = () => {
    if (ref.current) {
      ref.current.style.transform = '';
    }
  };

  if (href) {
    return (
      <TransitionLink
        ref={ref}
        href={href}
        className={className}
        onMouseMove={handleMove}
        onMouseLeave={handleLeave}
        {...props}
      >
        {children}
      </TransitionLink>
    );
  }

  return (
    <button
      ref={ref}
      type="button"
      className={className}
      onClick={onClick}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      {...props}
    >
      {children}
    </button>
  );
}
