import type { Tipo } from "@sprintos/regras";

/* O site grava só os próprios arquivos e lê o do celular. As sprints ficam separadas da agenda:
   ocultar uma reunião apaga e refaz o site.json, e não pode levar as sprints junto. */
export const DA_AGENDA: Tipo[] = ["projeto", "reuniao", "nota", "anexo", "tarefa", "conta"];
export const DA_SPRINT: Tipo[] = [
  "equipe",
  "membro",
  "sprint",
  "card",
  "ausencia",
  "feedback",
  "combinado",
  "objetivo",
  "feature",
  "dependencia",
  "risco",
];
export const TIPOS: Tipo[] = [...DA_AGENDA, ...DA_SPRINT];

export const DO_CELULAR = "celular.json";
export const DO_SITE: Record<string, Tipo[]> = { "site.json": DA_AGENDA, "sprintos.json": DA_SPRINT };
export const arquivoDe = (t: Tipo) => (DA_SPRINT.includes(t) ? "sprintos.json" : "site.json");
