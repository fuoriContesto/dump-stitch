// @ts-nocheck
// The stitch engine is stitchKit.js at the repository root.
// Load it with globalThis so an ES module import still works.
import source from "../../../stitchKit.js?raw";

const patched = source.replace(/\)\(this\);\s*$/, ")(globalThis);");
new Function(patched)();
const kit = globalThis.StitchKit;
export default kit;
