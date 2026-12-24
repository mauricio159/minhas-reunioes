import { banco } from "../dados.ts";

/** Põe a reunião no projeto (ou tira, com null), junto com as anotações e tarefas dela. */
export function ligarAoProjeto(reuniao: string, projeto: string | null) {
  banco.gravar("reuniao", { id: reuniao, projeto });
  for (const t of ["nota", "tarefa"] as const)
    for (const y of banco.todos(t)) if (y.reuniao === reuniao) banco.gravar(t, { id: y.id, projeto });
}
