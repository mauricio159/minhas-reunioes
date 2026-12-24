import type { Tipo } from "@sprintos/regras";

export type NomeTela =
  | "agenda"
  | "reunioes"
  | "linha"
  | "avulsas"
  | "contas"
  | "painel"
  | "board"
  | "backlog"
  | "equipe"
  | "feedback"
  | "projeto";

/** O que está aberto: a tela e, quando ela pede, de qual sprint ou projeto. */
export interface Tela {
  v: NomeTela;
  id?: string;
  /** A parte aberta: na linha do tempo, "sprint" ou "projeto"; no projeto SAFe, "pi"; no painel, o nível; na pessoa, a aba. */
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
  /** Linha do tempo da pessoa: o que mostrar e quantos itens. */
  fatos: "tudo" as "tudo" | "cards" | "tarefas" | "conversas" | "ausencias",
  quantos: 40,
  /** Lista de tarefas: de onde vieram. */
  origem: "" as "" | "avulsas" | "reuniao" | "sustentacao" | "melhoria" | "pontual",
};
