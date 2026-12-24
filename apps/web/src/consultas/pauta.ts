import * as Regras from "@sprintos/regras";
import { atrasada } from "./agenda.ts";
import { combinadosDe, fatosDe, participacoes, tarefasDe, vencido } from "./evolucao.ts";
import { compromissos } from "./pessoas.ts";
import { abertas, cardsDe } from "./sprints.ts";
import { banco } from "../dados.ts";
import { conta, curto, hs, nt } from "../nucleo/texto.ts";
import type { Pessoa } from "./pessoas.ts";

/** Assuntos para a próxima conversa com a pessoa, tirados do que já está registrado. Iguais aos do app (consultas/Pauta.kt). */
export function pauta(p: Pessoa): string[] {
  const l: string[] = [],
    co = combinadosDe(p),
    ab = co.filter((c) => !c.estado),
    partes = participacoes(p).filter((x) => x.nota != null),
    a = partes.at(-1),
    b = partes.at(-2),
    ids = new Set(p.lugares.map((m) => m.id));
  for (const c of ab.filter(vencido)) l.push(`Combinado vencido em ${curto(c.prazo)}: ${c.texto}`);
  const outros = ab.filter((c) => !vencido(c)).length;
  if (outros) l.push("Acompanhar " + conta(outros, "combinado em aberto", "combinados em aberto"));
  for (const s of abertas()) {
    const meus = cardsDe(s.id).filter((c) => ids.has(c.dev));
    for (const c of meus.filter(Regras.bloqueado))
      l.push(`Card bloqueado, ${c.nome}: ${c.bloqueios.find((x) => !x.f)?.m || "sem motivo"}`);
    const max = Regras.limiteDe(banco.um("equipe", s.equipe)),
      n = meus.filter((c) => c.status === "DOING").length;
    if (n > max) l.push(`${n} cards em andamento em ${s.nome}; o limite é ${max}`);
  }
  if (a && b && a.nota! >= b.nota! + 1)
    l.push(`Reconhecer: a nota subiu de ${nt(b.nota)} para ${nt(a.nota)} em ${a.s.nome}`);
  if (a && b && a.nota! <= b.nota! - 1)
    l.push(`Entender por que a nota caiu de ${nt(b.nota)} para ${nt(a.nota)} em ${a.s.nome}`);
  if (a && a.bugs >= 2) l.push(`${a.bugs} correções pedidas em ${a.s.nome}: rever critérios de aceite`);
  const h = compromissos(p).reduce((x, y) => x + y.h, 0);
  if (h > Regras.JORNADA) l.push(`Está com ${hs(h)} por dia somando as sprints; a jornada é de ${hs(Regras.JORNADA)}`);
  const at = tarefasDe(p).filter(atrasada).length;
  if (at) l.push(conta(at, "tarefa atrasada", "tarefas atrasadas"));
  const ultima = fatosDe(p).find((f) => f.tipo === "conversa" || f.tipo === "feedback");
  if (!ultima) l.push("Ainda sem conversa ou feedback registrado");
  else {
    const n = Math.floor((Date.now() - ultima.de) / 86400000);
    if (n > 30) l.push(`Última conversa há ${n} dias`);
  }
  return l;
}
