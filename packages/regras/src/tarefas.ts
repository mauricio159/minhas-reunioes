import type { Tarefa } from "./tipos.ts";

export type Origem = "reuniao" | "sustentacao" | "melhoria" | "pontual";
export const ORIGENS: Record<Origem, string> = {
  reuniao: "Reunião",
  sustentacao: "Sustentação",
  melhoria: "Melhoria",
  pontual: "Pontual",
};

/** De onde a tarefa veio. O tipo escolhido à mão vale mais que a reunião em que ela apareceu. */
export const origem = (t: Pick<Tarefa, "tipo" | "reuniao">): Origem =>
  t.tipo ? t.tipo : t.reuniao ? "reuniao" : "pontual";
