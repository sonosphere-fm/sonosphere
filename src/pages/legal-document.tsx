import { pageTitleClass } from "../ui/page-title";
import { Children, isValidElement, type ReactElement, type ReactNode } from "react";

const UPDATED = "November 24, 2026";
const CONTACT = "legal@sonosphere.fm";
export const Mail = () => <a href={`mailto:${CONTACT}`}>{CONTACT}</a>;
export const D = ({ children }: { children: ReactNode }) => <b>"{children}"</b>;

export function LegalDocument({
  title,
  contentsLabel,
  children,
}: {
  title: string;
  contentsLabel: string;
  children: ReactNode;
}) {
  const headings = Children.toArray(children).filter(
    (child): child is ReactElement<{ id: string; children: ReactNode }> =>
      isValidElement<{ id?: string }>(child) && child.type === "h2" && typeof child.props.id === "string"
  );
  return (
    <div className="wrap page">
      <div
        className="docs legal mx-auto max-w-[82ch] text-[14px] leading-[1.5] whitespace-normal [&_p]:[margin:0_0_8px] [&_h2]:[margin:22px_0_6px] [&_h2]:text-[16px] [&_h2[id]]:scroll-mt-[80px] [&_code]:wrap-anywhere [&_pre]:whitespace-pre [&_ul:not(.legal-contents-list)]:[margin:0_0_12px] [&_ul:not(.legal-contents-list)]:list-disc [&_ul:not(.legal-contents-list)]:ps-[1.4em] [&_li>ul:not(.legal-contents-list)]:[margin:6px_0_0] [&_li]:[margin:6px_0] [&_ol]:[margin:0_0_8px] [&_ol]:ps-[28px] [&_ol]:list-none [&_ol]:[counter-reset:cl] [&_ol_li]:relative [&_ol_li]:[margin:2px_0] [&_ol_li]:[counter-increment:cl] [&_ol_li]:before:absolute [&_ol_li]:before:start-[-28px] [&_ol_li]:before:content-['('_counter(cl,lower-alpha)_')']"
        dir="ltr"
        lang="en"
      >
        <h1 className={`${pageTitleClass} mb-[18px]`}>{title}</h1>
        <p className="muted">Effective and last updated {UPDATED}</p>
        {headings.length > 0 && (
          <details className="legal-contents my-[16px] bg-site-panel px-[12px]">
            <summary className="cursor-pointer py-[10px] font-semibold">{contentsLabel}</summary>
            <ul className="legal-contents-list m-0 list-none p-[0_0_10px]">
              {headings.map(({ props: { id, children: label } }) => (
                <li key={id}>
                  <a className="block py-[4px]" href={`#${id}`}>
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </details>
        )}
        {children}
      </div>
    </div>
  );
}
