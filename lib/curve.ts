/**
 * A smooth line through points, as an SVG path. It bends between them but never past
 * them (a monotone cubic), so a wave on the chart is always a wave in the numbers.
 * Points must run left to right.
 */
export function smoothPath(points: [number, number][]): string {
  const n = points.length;
  if (n === 0) return "";
  const f = (v: number) => v.toFixed(2);
  let d = `M${f(points[0][0])},${f(points[0][1])}`;
  if (n === 1) return d;

  const slope = points.slice(1).map(([x, y], i) => (y - points[i][1]) / Math.max(x - points[i][0], 1e-6));
  const tangent = points.map((_, i) => {
    if (i === 0) return slope[0];
    if (i === n - 1) return slope[n - 2];
    const [a, b] = [slope[i - 1], slope[i]];
    // A peak or a dip is flat at its top. Elsewhere, the gentler of the two sides leads.
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  });
  for (let i = 0; i < n - 1; i++) {
    const [x0, y0] = points[i];
    const [x1, y1] = points[i + 1];
    const third = (x1 - x0) / 3;
    d += `C${f(x0 + third)},${f(y0 + tangent[i] * third)} ${f(x1 - third)},${f(y1 - tangent[i + 1] * third)} ${f(x1)},${f(y1)}`;
  }
  return d;
}
