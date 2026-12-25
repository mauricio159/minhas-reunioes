import * as Regras from "@sprintos/regras";
import { atrasada, tarefas } from "./agenda.ts";
import { fimDeHoje } from "./atencao.ts";
import { combinadosDe } from "./evolucao.ts";
import { pessoaDo } from "./pessoas.ts";
import { historicoDa } from "./previsao.ts";
import { cardsDe, membroPorNome, metaDe, nomeMembro, numeros } from "./sprints.ts";
import { banco } from "../dados.ts";
import { DIA, conta, hs, junta, nomeDia, nt, zero } from "../nucleo/texto.ts";
import type { Card, Combinado, Sprint, Tarefa } from "@sprintos/regras";

/* O que a pessoa fica sabendo logo depois de cada ação. As mesmas frases do app (consultas/Retorno.kt). */

/** Como fica a sprint com mais este card: quantos cabem ou quanto passou. */
export function daSprint(s: Sprint) {
  const eq = banco.um("equipe", s.equipe);
  if (!eq) return "";
  const n = numeros(s, eq),
    c = Regras.compromisso(n.cap.livre, historicoDa(eq, s.inicio, n.real ?? n.meta)),
    tem = `${s.nome} com ${conta(n.cs.length, "card", "cards")}`;
  if (n.cs.length > c.limite) return `${tem}, acima do limite de ${c.limite}`;
  if (n.cs.length > c.seguro) return `${tem}, passa do seguro, que é ${c.seguro}`;
  return n.cs.length === c.seguro
    ? `${tem}, no limite seguro`
    : `${tem}, cabem mais ${c.seguro - n.cs.length} com segurança`;
}

/** Quanto a pessoa responsável passa a ter, ou como fica o dia. */
export function daTarefa(t: Tarefa) {
  if (t.responsavel) {
    const l = tarefas((x) => x.estado === 0 && x.responsavel === t.responsavel),
      at = l.filter(atrasada).length;
    return junta(
      `${t.responsavel} com ${conta(l.length, "tarefa aberta", "tarefas abertas")}`,
      at > 0 && conta(at, "atrasada", "atrasadas"),
    );
  }
  if (!t.prazo) return "Sem prazo: não aparece em nenhum dia";
  const de = zero(t.prazo).getTime(),
    ate = zero(de + DIA + 7200000).getTime(),
    rs = banco.todos("reuniao").filter((r) => r.inicio >= de && r.inicio < ate).length,
    ts = tarefas((x) => x.estado === 0 && x.prazo >= de && x.prazo < ate).length;
  return `${nomeDia(t.prazo)} com ${junta(rs > 0 && conta(rs, "reunião", "reuniões"), conta(ts, "tarefa", "tarefas"))}`;
}

/** O que ainda falta hoje. */
export function doDia() {
  const n = tarefas((t) => t.estado === 0 && t.prazo > 0 && t.prazo < fimDeHoje()).length;
  return n ? conta(n, "tarefa ainda para hoje", "tarefas ainda para hoje") : "Nada mais para hoje";
}

/** O efeito de bloquear, desbloquear ou registrar um bug, comparado com o card de antes. */
export function daParada(c: Card, antes: Card) {
  const bugs = c.retrabalhos?.length || 0;
  if (bugs > (antes.retrabalhos?.length || 0))
    return junta("Voltou para Fazendo", bugs === 1 ? "primeiro bug deste card" : bugs + " bugs neste card");
  if (!Regras.bloqueado(c)) return junta("Desbloqueado", doCard(c));
  const n = cardsDe(c.sprint!).filter((x) => x.status !== "DONE" && Regras.bloqueado(x)).length;
  return junta("Bloqueado", conta(n, "card parado", "cards parados") + " na sprint");
}

/** O efeito de mudar a etapa do card. */
export function doCard(c: Card) {
  const s = banco.um("sprint", c.sprint),
    eq = banco.um("equipe", c.equipe);
  if (!s || !eq) return "";
  const cs = cardsDe(s.id);
  if (c.status === "DONE") {
    const falta = cs.filter((x) => x.status !== "DONE").length,
      h = Regras.tempos(c, eq).conta,
      n = Regras.notaCard(c, eq, metaDe(s));
    return junta(
      h > 0 && "Pronto em " + hs(h),
      n != null && "nota " + nt(n),
      falta ? conta(falta, "card falta", "cards faltam") : "Sprint completa",
    );
  }
  if (c.status === "REVIEW") return conta(cs.filter((x) => x.status === "REVIEW").length, "card", "cards") + " em QA";
  if (c.status === "DOING" && c.dev) {
    const n = cs.filter((x) => x.dev === c.dev && x.status === "DOING").length,
      max = Regras.limiteDe(eq);
    return `${nomeMembro(c.dev)} com ${conta(n, "card", "cards")} em andamento${n > max ? ", acima do limite de " + max : ""}`;
  }
  return "";
}

export function doCombinado(c: Combinado) {
  const p = pessoaDo(c.membro);
  if (!p) return "";
  const l = combinadosDe(p).filter((x) => x.estado);
  return l.length ? `${p.nome} cumpriu ${l.filter((x) => x.estado === 1).length} de ${l.length} combinados` : "";
}

/** O membro com esse nome, para ligar uma tarefa a quem faz. */
export const membroDe = (nome: string) => banco.um("membro", membroPorNome(nome));
