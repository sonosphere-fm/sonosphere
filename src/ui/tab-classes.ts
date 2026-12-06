const tabFrame = "tabs flex border-b-0";
const tabControls =
  "[&_:is(a,button,.astryx-button)]:h-auto [&_:is(a,button,.astryx-button)]:rounded-none " +
  "[&_:is(a,button,.astryx-button)]:border-0 [&_:is(a,button,.astryx-button)]:font-medium " +
  "[&_:is(a,button):hover]:no-underline " +
  "[&_:is(a,button).active]:bg-site-sun [&_:is(a,button).active]:text-site-on-sun";

const mainTabsClass =
  `${tabFrame} gap-[2px] [.toolbar_&]:flex-1 [.toolbar_&]:mb-0 ` +
  "[@media(max-width:700px)]:flex-nowrap [@media(max-width:700px)]:overflow-x-auto " +
  "[@media(max-width:700px)]:[&:not(:is(.hero-tabs,.top-tabs)_*)]:gap-x-[22px] " +
  "[@media(max-width:700px)]:overflow-y-hidden [@media(max-width:700px)]:[scrollbar-width:none] " +
  "[@media(max-width:700px)]:[&::-webkit-scrollbar]:hidden [@media(max-width:700px)]:[&>*]:flex-none " +
  "[@media(max-width:700px)]:[&>*]:whitespace-nowrap [@media(max-width:700px)]:[.toolbar_&]:max-w-full " +
  `${tabControls} [&_:is(a,button,.astryx-button)]:m-0 [&_:where(a,button,.astryx-button)]:bg-transparent ` +
  "[&_:is(a,button,.astryx-button)]:px-[10px] [&_:is(a,button,.astryx-button)]:py-[6px] " +
  "[&_:is(a,button,.astryx-button)]:text-[16px] [&_:where(a,button,.astryx-button)]:text-site-ink-2 " +
  "[&_:is(a,button):hover:not(.active)]:bg-(--tint) [&_:is(a,button):hover:not(.active)]:text-site-ink " +
  "[&_:is(a,button).active]:font-bold";

export const tabsClass =
  `${mainTabsClass} flex-wrap ` +
  "[@media(max-width:860px)]:[.hero-tabs_&]:flex-nowrap [@media(max-width:860px)]:[.hero-tabs_&]:overflow-x-auto " +
  "[@media(max-width:860px)]:[.hero-tabs_&]:[scrollbar-width:none] " +
  "[@media(max-width:860px)]:[.hero-tabs_&_a]:whitespace-nowrap";
export const topTabsClass = `${mainTabsClass} flex-nowrap`;

export const subTabsClass =
  `${tabFrame} sub flex-wrap gap-[4px] [.toolbar_&]:flex-1 [.toolbar_&]:mb-0 ` +
  "[@media(max-width:700px)]:[.toolbar_&]:max-w-full " +
  `${tabControls} [&_:is(a,button)]:m-0 [&_:is(a,button)]:bg-(--fill) [&_:is(a,button)]:text-site-ink ` +
  "[&_:is(a,button)]:px-[11px] [&_:is(a,button)]:py-[5px] [&_:is(a,button)]:text-[11px] " +
  "[&_:is(a,button):not(.capitalize)]:uppercase [&_:is(a,button)]:tracking-[0.05em] [&_:is(a,button)]:[font-family:var(--mono)] " +
  "[&_:is(a,button):hover:not(.active)]:bg-(--fill-hover)";
