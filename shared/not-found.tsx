import type { ReactNode } from "react";

export function NotFoundLayout({
  mascot,
  title,
  description,
  search,
  links,
}: {
  mascot: ReactNode;
  title: string;
  description: string;
  search: ReactNode;
  links: ReactNode;
}) {
  return (
    <div className="wrap page not-found grid max-w-[880px] grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] items-center gap-[clamp(24px,6vw,80px)] pt-[72px] pb-[96px] [@media(max-width:560px)]:grid-cols-[minmax(0,1fr)] [@media(max-width:560px)]:pt-[40px]">
      <div
        className="not-found-illustration flex flex-col items-center gap-[14px] [&>.mascot]:w-[180px] [@media(max-width:560px)]:[&>.mascot]:w-[140px]"
        aria-hidden="true"
      >
        {mascot}
        <p className="not-found-code font-site-display text-[120px] leading-none font-bold tracking-[-0.05em] text-site-link [@media(max-width:560px)]:text-[88px]">
          404
        </p>
      </div>
      <div className="not-found-content flex flex-col gap-[14px]">
        <h1 className="font-site-display text-[32px] tracking-[-0.02em] text-site-ink">{title}</h1>
        <p className="text-site-muted">{description}</p>
        {search}
        <div className="not-found-links flex flex-wrap gap-[10px]">{links}</div>
      </div>
    </div>
  );
}
