'use client';
import { useRouter } from 'next/navigation';
import { useViewTransitionNavigate } from 'jks-engine/react';

export default function TransitionLink({ href, children, onClick, ...props }) {
  const router = useRouter();
  const go = useViewTransitionNavigate((h) => router.push(h));

  return (
    <a
      href={href}
      {...props}
      onClick={(e) => {
        onClick?.(e);
        if (e.defaultPrevented) return;
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
        e.preventDefault();
        go(href);
      }}
    >
      {children}
    </a>
  );
}
