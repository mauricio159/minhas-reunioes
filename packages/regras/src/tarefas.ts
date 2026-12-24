import type { Tarefa } from "./tipos.ts";

export type Origem = "reuniao" | "sustentacao" | "pontual";
export const ORIGENS: Record<Origem, string> = {
  reuniao: "Reunião",
  sustentacao: "Sustentação",
  pontual: "Pontual",
};

/** De onde a tarefa veio. Sustentação escolhida à mão vale mais que a reunião em que ela apareceu. */
export const origem = (t: Pick<Tarefa, "tipo" | "reuniao">): Origem =>
  t.tipo === "sustentacao" ? "sustentacao" : t.reuniao ? "reuniao" : "pontual";
