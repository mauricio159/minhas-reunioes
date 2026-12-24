import type { Instante, Intervalo, Jornada } from "./tipos.ts";
import { PADRAO, dias, chave, util, deChave, mais } from "./calendario.ts";
import { uniao } from "./intervalos.ts";

/** Base de toda estimativa: 8 h por dia, de segunda a sexta (40 h por semana). Hora extra nunca aumenta a capacidade. */
export const JORNADA = 8;
/** Uma hora, em milissegundos. */
export const H = 3600000;

/** Horas de trabalho: só dias úteis, dentro da jornada, sem o almoço, com o teto diário da equipe. */
export function horas(l: Intervalo[], equipe?: Partial<Jornada> | null) {
  const eq = { ...PADRAO, ...equipe };
  let total = 0;
  const porDia = new Map<string, number>();
  for (const [a, b] of uniao(l))
    for (const s of dias(chave(a), chave(b - 1))) {
      if (!util(s, eq)) continue;
      const turnos =
        eq.almoco > eq.ini && eq.almoco < eq.fim
          ? [
              [eq.ini, eq.almoco],
              [eq.almoco + 1, eq.fim],
            ]
          : [[eq.ini, eq.fim]];
      for (const [i, f] of turnos) {
        const ms = Math.min(b, deChave(s, f)) - Math.max(a, deChave(s, i));
        if (ms > 0) porDia.set(s, (porDia.get(s) || 0) + ms);
      }
    }
  for (const ms of porDia.values()) total += Math.min(JORNADA, eq.horas, ms / H);
  return total;
}

/** Parte da jornada de hoje que ainda não passou, de 0 a 1. */
export function sobraHoje(agora: Instante, eq?: Partial<Jornada> | null) {
  const d = chave(agora),
    a = deChave(d),
    b = deChave(mais(d, 1)),
    todo = horas([[a, b]], eq);
  return todo > 0 ? Math.min(1, horas([[agora, b]], eq) / todo) : 0;
}
