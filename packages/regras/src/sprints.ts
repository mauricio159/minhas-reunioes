import type { Jornada, Sprint } from "./tipos.ts";
import { mais, util, dias } from "./calendario.ts";

/** Sugestão para a próxima: começa no dia útil seguinte e dura o mesmo que a atual. */
export function proxima(s: Pick<Sprint, "nome" | "inicio" | "fim">, eq?: Partial<Jornada> | null) {
  let de = mais(s.fim, 1);
  while (!util(de, eq)) de = mais(de, 1);
  const n = dias(s.inicio, s.fim).length - 1;
  return { nome: s.nome.replace(/(\d+)(?!.*\d)/, (x) => String(Number(x) + 1)), inicio: de, fim: mais(de, n) };
}
