import { chave } from "./calendario.ts";
import type { Dependencia, Feature, Instante, Objetivo, Risco } from "./tipos.ts";

/** Prioridade WSJF: o custo de esperar dividido pelo tamanho. Maior vem primeiro. */
export const wsjf = (f: Pick<Feature, "valor" | "urgencia" | "reducao" | "tamanho">) =>
  f.tamanho > 0 ? (f.valor + f.urgencia + f.reducao) / f.tamanho : 0;

/** Valor entregue sobre o combinado, em %. Os não comprometidos somam no entregue, mas não no combinado. */
export function previsibilidade(l: Pick<Objetivo, "valor" | "real" | "extra">[]): number | null {
  const plano = l.filter((o) => !o.extra).reduce((a, o) => a + o.valor, 0),
    real = l.reduce((a, o) => a + (o.real || 0), 0);
  return plano > 0 && real > 0 ? Math.round((real / plano) * 100) : null;
}

/** Passou do dia combinado e ainda não chegou. */
export const dependenciaAtrasada = (d: Pick<Dependencia, "ate" | "feita">, agora: Instante = Date.now()) =>
  !d.feita && d.ate !== "" && d.ate < chave(agora);

/** Ainda não foi discutido na equipe. */
export const riscoAberto = (r: Pick<Risco, "tratamento">) => !r.tratamento;
