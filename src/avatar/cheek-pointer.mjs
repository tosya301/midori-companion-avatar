// The host supplies viewport CSS coordinates. Each rig maps backing pixels
// into its own portrait, including its crop, zoom and current deformed pose.
export function createCheekPointer(canvas, cheeks) {
  let grip = null;

  function canvasBox() {
    const box = canvas.getBoundingClientRect();
    return box.width > 0 && box.height > 0 && canvas.width > 0 && canvas.height > 0 ? box : null;
  }
  function imagePoint(x, y, captured) {
    if (!cheeks || !Number.isFinite(x) || !Number.isFinite(y)) return null;
    const box = canvasBox();
    if (!box || (!captured && (x < box.left || y < box.top || x >= box.right || y >= box.bottom))) return null;
    return cheeks.toImage((x - box.left) * canvas.width / box.width, (y - box.top) * canvas.height / box.height);
  }
  return {
    get grip() { return grip; },
    begin(x, y) {
      if (grip) return null;
      const point = imagePoint(x, y, false);
      const side = point && cheeks.begin(...point);
      if (side) grip = point;
      return side;
    },
    move(x, y) {
      if (!grip) return;
      const point = imagePoint(x, y, true);
      if (point) { grip = point; cheeks.move(...point); }
    },
    end() {
      if (!grip) return;
      grip = null;
      cheeks.end();
    },
    cancel() { grip = null; cheeks?.cancel(); },
    cheekPoint(side) {
      if (!cheeks) return null;
      const point = cheeks.cheekPoint(side);
      const box = point && canvasBox();
      const px = box && cheeks.toBuffer(...point);
      return px && [box.left + px[0] * box.width / canvas.width, box.top + px[1] * box.height / canvas.height];
    },
  };
}
