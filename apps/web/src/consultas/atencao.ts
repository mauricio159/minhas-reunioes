import * as Regras from "@sprintos/regras";
import { atrasada, atraso, tarefas } from "./agenda.ts";
import { vencido } from "./evolucao.ts";
import { pessoaDo } from "./pessoas.ts";
import { abertas, cardsDe, nomeMembro, nomeSprint, projetoDa } from "./sprints.ts";
import { banco } from "../dados.ts";
import { DIA, conta, curto, junta, zero } from "../nucleo/texto.ts";
import type { Card, Combinado, Sprint, Tarefa } from "@sprintos/regras";

/** Uma situação que pede uma decisão agora. A mesma lista e a mesma ordem do app (consultas/Atencao.kt). */
export type Pendencia =
  | { tipo: "tarefa"; titulo: string; motivo: string; tarefa: Tarefa }
  | { tipo: "combinado"; titulo: string; motivo: string; combinado: Combinado }
  | { tipo: "card"; titulo: string; motivo: string; card: Card }
  | { tipo: "excesso"; titulo: string; motivo: string; sprint: Sprint; dev: string }
  | { tipo: "sprint" | "retro"; titulo: string; motivo: string; sprint: Sprint };

export const fimDeHoje = () => zero(Date.now() + DIA + 7200000).getTime();

export function pendencias(): Pendencia[] {
  const agora = Date.now(),
    hoje = Regras.chave(agora),
    l: Pendencia[] = [];
  for (const t of tarefas(atrasada))
    l.push({ tipo: "tarefa", titulo: t.titulo, motivo: junta(atraso(t), t.responsavel), tarefa: t });
  for (const c of banco
    .todos("combinado")
    .filter((c) => Regras.pedeAtencao(c, fimDeHoje()))
    .sort((a, b) => a.prazo - b.prazo))
    l.push({
      tipo: "combinado",
      titulo: c.texto,
      motivo: junta(pessoaDo(c.membro)?.nome, vencido(c) ? "venceu em " + curto(c.prazo) : "vence hoje"),
      combinado: c,
    });
  const ss = abertas();
  for (const s of ss)
    for (const c of cardsDe(s.id).filter(Regras.bloqueado))
      l.push({
        tipo: "card",
        titulo: c.nome,
        motivo: junta(c.bloqueios.find((b) => !b.f)?.m, nomeMembro(c.dev)),
        card: c,
      });
  for (const s of ss) {
    const max = Regras.limiteDe(banco.um("equipe", s.equipe));
    for (const x of Regras.acimaDoLimite(cardsDe(s.id), max))
      l.push({
        tipo: "excesso",
        titulo: `${nomeMembro(x.dev)} tem ${x.cards.length} cards em andamento`,
        motivo: junta("limite de " + max, "terminar um antes de abrir outro"),
        sprint: s,
        dev: x.dev,
      });
  }
  for (const s of ss)
    if (s.fim < hoje) {
      const n = cardsDe(s.id).filter((c) => c.status !== "DONE").length;
      l.push({
        tipo: "sprint",
        titulo: nomeSprint(s) + " já terminou",
        motivo: n ? conta(n, "card ficou aberto", "cards ficaram abertos") : "todos os cards prontos",
        sprint: s,
      });
    }
  for (const s of banco.todos("sprint"))
    if (Regras.semRetro(s, agora) && banco.um("equipe", s.equipe))
      l.push({
        tipo: "retro",
        titulo: "Retrospectiva de " + s.nome,
        motivo: junta(projetoDa(s)?.nome, "encerrada em " + curto(s.encerrada)),
        sprint: s,
      });
  return l;
}
