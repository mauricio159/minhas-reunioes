import type { Tipo } from "@sprintos/regras";

export type NomeTela =
  "agenda" | "reunioes" | "linha" | "avulsas" | "contas" | "painel" | "board" | "equipe" | "feedback" | "projeto";

/** O que está aberto: a tela e, quando ela pede, de qual sprint ou projeto. */
export interface Tela {
  v: NomeTela;
  id?: string;
  /** Na linha do tempo: "sprint" ou "projeto". No projeto SAFe: "pi" para o planejamento. */
  tipo?: string;
}

export type NomePeriodo = "hoje" | "amanha" | "sete" | "trinta" | "sprint" | "antes";

/** Escolhas de quem usa, só enquanto a página está aberta. */
export const ui = {
  tela: { v: "agenda" } as Tela,
  /** Item aberto no painel de detalhe. */
  sel: null as { tipo: Tipo; id: string } | null,
  periodo: "hoje" as NomePeriodo,
  equipeId: "",
  sprintId: "",
  membroId: "",
  filtroDev: "",
  filtroQa: "",
};
