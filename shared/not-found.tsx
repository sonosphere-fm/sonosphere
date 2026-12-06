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
    <div className="wrap page not-found">
      <div className="not-found-illustration" aria-hidden="true">
        {mascot}
        <p className="not-found-code font-site-display">404</p>
      </div>
      <div className="not-found-content">
        <h1 className="font-site-display">{title}</h1>
        <p className="text-site-muted">{description}</p>
        {search}
        <div className="not-found-links">{links}</div>
      </div>
    </div>
  );
}
