export const sidebarColumnTracks = "upto-1100:grid-cols-[minmax(0,1fr)_280px] upto-900:[&.cols]:grid-cols-1";

export const columnGap = "upto-1100:gap-[28px] upto-900:[&.cols]:gap-[8px]";

export const sidebarColumns = `cols ${sidebarColumnTracks} ${columnGap}`;

export const evenColumnTracks =
  "upto-900:grid-cols-1 [@media(min-width:701px)_and_(max-width:900px)]:[&.even]:grid-cols-2";
export const evenColumns =
  `cols even ${evenColumnTracks} ${columnGap} ` +
  "[@media(min-width:701px)_and_(max-width:900px)]:[&.cols.even]:gap-[28px]";
