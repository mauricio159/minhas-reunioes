import * as Regras from "@sprintos/regras";
import { abertas } from "./sprints.ts";
import { banco } from "../dados.ts";
import { DIA, conta, dias, zero } from "../nucleo/texto.ts";
import type { Nota, Reuniao, Tarefa } from "@sprintos/regras";
import type { NomePeriodo } from "../nucleo/estado.ts";

export const quem = (t: Tarefa) => t.responsavel || "Você";

export const atrasada = (t: Tarefa) => t.estado === 0 && t.prazo > 0 && t.prazo < Date.now();

export const atraso = (t: Tarefa) => {
  const n = dias(t.prazo, Date.now());
  return n <= 0 ? "Venceu hoje" : conta(n, "dia de atraso", "dias de atraso");
};

export const entrega = (prazo: number, fim: number) => {
  const n = dias(fim, prazo);
  return n === 0 ? "no prazo" : conta(Math.abs(n), "dia", "dias") + (n > 0 ? " antes" : " depois");
};

export const vao = (r: Reuniao) => (r.pessoas || []).filter((p) => p.r !== 3).length;

/** Ordena pelo campo de data; o que não tem data vai para o fim. */
export const porData =
  <C extends string>(campo: C) =>
  (a: { criado: number } & Record<C, number>, b: { criado: number } & Record<C, number>) =>
    (a[campo] || Infinity) - (b[campo] || Infinity) || a.criado - b.criado;

export const tarefas = (f: (t: Tarefa) => unknown) => banco.todos("tarefa").filter(f).sort(porData("prazo"));

export const notas = (f: (n: Nota) => unknown) => banco.todos("nota").filter(f).sort(porData("criado"));

export const anexos = (n: string) =>
  banco
    .todos("anexo")
    .filter((a) => a.nota === n)
    .sort(porData("criado"));

export const PERIODOS: [NomePeriodo, string][] = [
  ["hoje", "Hoje"],
  ["amanha", "Amanhã"],
  ["sete", "7 dias"],
  ["trinta", "30 dias"],
  ["sprint", "Sprint atual"],
];

/** Início e fim do período. Os mesmos do celular e do widget. */
export function intervalo(p: NomePeriodo): [number, number] {
  const d = (n: number) => zero(Date.now() + n * DIA + (n ? 7200000 : 0)).getTime();
  if (p === "sprint") {
    const f = abertas()
      .map((s) => s.fim)
      .sort()
      .pop();
    return f ? [d(0), Math.max(d(1), Regras.deChave(Regras.mais(f, 1)))] : [d(0), d(0)];
  }
  const fixos: Record<Exclude<NomePeriodo, "sprint">, [number, number]> = {
    hoje: [d(0), d(1)],
    amanha: [d(1), d(2)],
    sete: [d(0), d(8)],
    trinta: [d(0), d(31)],
    antes: [d(-30), Date.now()],
  };
  return fixos[p];
}
