import type { Card, Combinado, Equipe, Instante, Sprint } from "./tipos.ts";

/** Cards em andamento por pessoa, quando a equipe não escolheu outro número. */
export const LIMITE = 2;
export const limiteDe = (eq: Pick<Equipe, "limite"> | null | undefined) => Number(eq?.limite) || LIMITE;

/** Quem tem mais cards "Fazendo" do que o limite; bloqueado também conta, porque continua na mão da pessoa. */
export function acimaDoLimite(cs: Card[], limite: number) {
  const por = new Map<string, Card[]>();
  for (const c of cs) if (c.dev && c.status === "DOING") por.set(c.dev, [...(por.get(c.dev) || []), c]);
  return [...por].filter(([, l]) => l.length > limite).map(([dev, cards]) => ({ dev, cards }));
}

/** Desde quando o card existe: o que veio primeiro entre a criação, o começo e o início da sprint dele. */
export const nasceu = (c: Card, inicioDaSprint: Instante = 0) =>
  Math.min(c.criado, c.inicio || Infinity, inicioDaSprint || Infinity);

/** Combinado que pede atenção: vence hoje ou já venceu. */
export const pedeAtencao = (c: Pick<Combinado, "estado" | "prazo">, fimDeHoje: Instante) =>
  !c.estado && c.prazo > 0 && c.prazo < fimDeHoje;

/** O objetivo foi alcançado? */
export const ALCANCE: Record<number, string> = { 1: "Alcançado", 2: "Em parte", 3: "Não alcançado" };

/** A resposta que os cards já sugerem para "o objetivo foi alcançado?". A pessoa pode trocar. */
export const alcanceProvavel = (prontos: number, total: number): number =>
  prontos >= total ? 1 : prontos * 2 >= total ? 2 : 3;

/** Falta fazer a retrospectiva: sprint encerrada há até duas semanas, sem nada escrito. */
export const semRetro = (s: Pick<Sprint, "encerrada" | "retro">, agora: Instante) =>
  s.encerrada > 0 && agora - s.encerrada < 14 * 86400000 && !s.retro;
