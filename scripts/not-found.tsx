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
          <form action="/search" role="search">
            <input
              className="not-found-search"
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
