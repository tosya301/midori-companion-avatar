// Preserve the current single-readback R8 optimization. Transparent legacy
// windows retain RGBA and the browser's premultiplied edge behavior.
export function maskRedIfOpaque(image) {
  const canvas = document.createElement('canvas');
  canvas.width = image.width; canvas.height = image.height;
  const context = canvas.getContext('2d');
  context.drawImage(image, 0, 0);
  const data = context.getImageData(0, 0, canvas.width, canvas.height).data;
  const red = new Uint8Array(canvas.width * canvas.height);
  for (let index = 0; index < red.length; index++) {
    if (data[index * 4 + 3] !== 255) return null;
    red[index] = data[index * 4];
  }
  return red;
}
