import assert from "node:assert/strict";
import test from "node:test";
import { computeIndicatorGeometry } from "../../hooks/useSlidingIndicator.ts";
import { placeMenu } from "./dom.ts";

test("computeIndicatorGeometry computes GPU-only translate3d + scaleX geometry without width reflow", () => {
  const first = computeIndicatorGeometry(4, 120, 0);
  assert.deepEqual(first, { x: 4, width: 120, scaleX: 1, visible: true });

  const wider = computeIndicatorGeometry(132, 180, 120);
  assert.deepEqual(wider, { x: 132, width: 120, scaleX: 1.5, visible: true });

  const hidden = computeIndicatorGeometry(0, 0, 120);
  assert.equal(hidden.visible, false);
  assert.equal(hidden.scaleX, 0);
});

test("placeMenu preserves cursor-relative transform-origin inside viewport bounds", () => {
  const center = placeMenu(300, 200, 1280, 800);
  assert.deepEqual(center, { x: 300, y: 200, origin: "0px 0px" });

  const nearRightBottom = placeMenu(1250, 760, 1280, 800);
  assert.equal(nearRightBottom.x, 1032);
  assert.equal(nearRightBottom.y, 312);
  assert.equal(nearRightBottom.origin, "218px 448px");

  const topLeftClamp = placeMenu(-20, -10, 1280, 800);
  assert.deepEqual(topLeftClamp, { x: 8, y: 8, origin: "0px 0px" });
});
