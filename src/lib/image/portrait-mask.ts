/** Keep the main subject of a single-person passport photo. Scores are P(person). */
export function portraitAlpha(scores: Float32Array, width: number, height: number) {
  const count = width * height;
  const visited = new Uint8Array(count);
  const queue = new Int32Array(count);
  let tail = 0;
  let largestStart = 0;
  let largestSize = 0;

  // Store each connected core in a contiguous run of the queue. A weak
  // halo between a speck and an ear should not join the two cores.
  for (let seed = 0; seed < count; seed++) {
    if (visited[seed] || scores[seed] < 0.55) continue;
    const start = tail;
    visited[seed] = 1;
    queue[tail++] = seed;
    for (let head = start; head < tail; head++) {
      const pixel = queue[head];
      const x = pixel % width;
      const y = Math.floor(pixel / width);
      for (let row = Math.max(0, y - 1); row <= Math.min(height - 1, y + 1); row++) {
        for (let col = Math.max(0, x - 1); col <= Math.min(width - 1, x + 1); col++) {
          const neighbor = row * width + col;
          if (!visited[neighbor] && scores[neighbor] >= 0.55) {
            visited[neighbor] = 1;
            queue[tail++] = neighbor;
          }
        }
      }
    }
    if (tail - start > largestSize) {
      largestStart = start;
      largestSize = tail - start;
    }
  }
  if (!largestSize) throw new Error("No portrait detected");

  const alpha = new Uint8ClampedArray(count);
  // Keep a soft one-pixel fringe on this silhouette only. Canvas interpolates
  // it at print resolution without spreading background color into the edge.
  for (let i = largestStart; i < largestStart + largestSize; i++) {
    const pixel = queue[i];
    const x = pixel % width;
    const y = Math.floor(pixel / width);
    for (let row = Math.max(0, y - 1); row <= Math.min(height - 1, y + 1); row++) {
      for (let col = Math.max(0, x - 1); col <= Math.min(width - 1, x + 1); col++) {
        const neighbor = row * width + col;
        const t = Math.min(1, Math.max(0, (scores[neighbor] - 0.32) / (0.8 - 0.32)));
        alpha[neighbor] = 255 * t * t * (3 - 2 * t);
      }
    }
  }
  return alpha;
}
