import { expect, test } from "bun:test";
import { dropUnusedClasses } from "./unused-css";

const library = ".xused1{} .xdead1{} .xdead2{}";
const drop = (css: string, shipped = ['className:"xused1 card"']) => dropUnusedClasses(css, library, shipped);

test("drops rules whose generated class ships nowhere", () => {
  expect(drop(".xused1{color:red}.xdead1:hover{color:blue}.xdead2 .card{margin:0}")).toBe(".xused1{color:red}");
});

test("keeps the live half of a selector list", () => {
  expect(drop(".xdead1,.xused1:is(a,b),.card{color:red}")).toBe(".xused1:is(a,b),.card{color:red}");
});

test("keeps rules where the unused class is optional", () => {
  const css = ".xused1:not(.xdead1){color:red}.card:is(.xdead1,:hover:not(.xdead2)){color:blue}";
  expect(drop(css)).toBe(css);
});

test("leaves classes the library does not define", () => {
  expect(drop(".xlarge{width:1px}.card{width:2px}")).toBe(".xlarge{width:1px}.card{width:2px}");
});

test("removes emptied groups but keeps layer order and keyframes", () => {
  const css =
    "@layer a,b;@layer a{@media (hover:hover){@supports (color:red){.xdead1{color:red}}}}@keyframes k{0%{top:0}to{top:1px}}";
  expect(drop(css)).toBe("@layer a,b;@layer a{}@keyframes k{0%{top:0}to{top:1px}}");
});
