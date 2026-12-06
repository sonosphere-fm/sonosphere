export const sidebarColumnTracks =
  "[@media(max-width:1100px)]:grid-cols-[minmax(0,1fr)_280px] [@media(max-width:900px)]:[&.cols]:grid-cols-1";

export const columnGap = "[@media(max-width:1100px)]:gap-[28px] [@media(max-width:900px)]:[&.cols]:gap-[8px]";

export const sidebarColumns = `cols ${sidebarColumnTracks} ${columnGap}`;

export const evenColumnTracks =
  "[@media(max-width:900px)]:grid-cols-1 [@media(min-width:701px)_and_(max-width:900px)]:[&.even]:grid-cols-2";
export const evenColumns =
  `cols even ${evenColumnTracks} ${columnGap} ` +
  "[@media(min-width:701px)_and_(max-width:900px)]:[&.cols.even]:gap-[28px]";
