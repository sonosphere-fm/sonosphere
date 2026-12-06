import { renderToStaticMarkup } from "react-dom/server";
import { NotFoundLayout } from "../shared/not-found";
import type { Locale } from "../shared/i18n/core";
import { commonText } from "./i18n";

export async function notFoundContent(mascot: string, locale: Locale) {
  const [title, description, label, placeholder, home, charts] = await Promise.all([
    commonText(locale, "pageNotFound"),
    commonText(locale, "notFoundBody"),
    commonText(locale, "searchMusic"),
    commonText(locale, "searchMusicPlaceholder"),
    commonText(locale, "navHome"),
    commonText(locale, "navCharts"),
  ] as const);
  return renderToStaticMarkup(
    <main>
      <NotFoundLayout
        mascot={<img className="mascot" src={mascot} alt="" width={400} height={519} />}
        title={title}
        description={description}
        search={
          <form action="/search" role="search">
            <input className="not-found-search" type="search" name="q" aria-label={label} placeholder={placeholder} />
          </form>
        }
        links={
          <>
            <a className="btn" href="/">
              {home}
            </a>
            <a className="btn ghost" href="/charts">
              {charts}
            </a>
          </>
        }
      />
    </main>
  );
}
