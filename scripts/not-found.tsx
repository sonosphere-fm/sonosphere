import { renderToStaticMarkup } from "react-dom/server";
import { NotFoundLayout } from "../shared/not-found";

export function notFoundTemplate() {
  return renderToStaticMarkup(
    <main>
      <NotFoundLayout
        mascot={<img className="mascot" src="@@mascot@@" alt="" width={400} height={519} />}
        title="@@pageNotFound@@"
        description="@@notFoundBody@@"
        search={
          <form className="mt-[10px] w-full" action="/search" role="search">
            <input
              className="not-found-search w-full border border-site-line bg-site-panel p-[8px_12px]"
              type="search"
              name="q"
              aria-label="@@searchMusic@@"
              placeholder="@@searchMusicPlaceholder@@"
            />
          </form>
        }
        links={
          <>
            <a className="btn" href="/">
              @@navHome@@
            </a>
            <a className="btn ghost" href="/charts">
              @@navCharts@@
            </a>
          </>
        }
      />
    </main>
  );
}
