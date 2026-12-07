import { renderToStaticMarkup } from "react-dom/server";
import { MASCOT_PLACEHOLDER } from "../shared/mascot";
import { NotFoundLayout } from "../shared/not-found";

export function notFoundTemplate() {
  return renderToStaticMarkup(
    <main>
      <NotFoundLayout
        mascot={<img className="mascot outline-none" src={MASCOT_PLACEHOLDER} alt="" width={439} height={567} />}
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
