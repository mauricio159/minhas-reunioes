import type { Intervalo } from "./tipos.ts";

export function uniao(l: Intervalo[]) {
  const r: Intervalo[] = [];
  for (const [a, b] of l.filter(([a, b]) => a && b > a).sort((x, y) => x[0] - y[0]))
    if (r.length && a <= r[r.length - 1][1]) r[r.length - 1][1] = Math.max(r[r.length - 1][1], b);
    else r.push([a, b]);
  return r;
}

export function menos(l: Intervalo[], tirar: Intervalo[]) {
  let r = uniao(l);
  for (const [a, b] of uniao(tirar))
    r = r.flatMap(([x, y]): Intervalo[] =>
      b <= x || a >= y
        ? [[x, y]]
        : (
            [
              [x, Math.min(a, y)],
              [Math.max(b, x), y],
            ] as Intervalo[]
          ).filter(([p, q]) => q > p),
    );
  return r;
}
