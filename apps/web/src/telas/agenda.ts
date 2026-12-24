import * as Regras from "@sprintos/regras";
import { abas, topo } from "../componentes/basicos.ts";
import { painel } from "../componentes/detalhe.ts";
import { infoTarefa, linhaCard, linhaTarefa, porDia, vazioPeriodo } from "../componentes/linhas.ts";
import { linhaSprint } from "../componentes/previsao.ts";
import { PERIODOS, atrasada, intervalo, tarefas } from "../consultas/agenda.ts";
import { abertas } from "../consultas/sprints.ts";
import { banco } from "../dados.ts";
import { h } from "../nucleo/dom.ts";
import { ui } from "../nucleo/estado.ts";
import { escolherPeriodo } from "../nucleo/navegacao.ts";
import { conta, junta } from "../nucleo/texto.ts";
import { telaHoje } from "./hoje.ts";

export function telaAgenda() {
  if (ui.periodo === "antes") ui.periodo = "hoje";
  if (ui.periodo === "hoje") return telaHoje();
  const [de, ate] = intervalo(ui.periodo),
    ab = tarefas((t) => t.estado === 0),
    at = ui.periodo === "amanha" ? [] : ab.filter(atrasada);
  const travados =
      ui.periodo === "sprint"
        ? banco.todos("card").filter((c) => Regras.bloqueado(c) && abertas().some((s) => s.id === c.sprint))
        : [],
    dentro = porDia(de, ate, true, travados);
  const nome = PERIODOS.find(([p]) => p === ui.periodo)![1];
  return [
    topo(nome, resumo(de, ate), abas(PERIODOS, ui.periodo, escolherPeriodo, "Período")),
    ui.periodo === "sprint" &&
      h(
        "div.lista",
        abertas().map((s) => linhaSprint(s)),
      ),
    h(
      "section",
      at.length > 0 && [
        h("h3.dia", "Atrasadas"),
        h(
          "div.lista",
          at.map((t) => linhaTarefa(t, infoTarefa(t))),
        ),
      ],
      travados.length > 0 && [
        h("h3.dia", "Cards bloqueados"),
        h(
          "div.lista",
          travados.map((c) => linhaCard(c)),
        ),
      ],
      dentro.length ? dentro : h("p.vazio", vazioPeriodo()),
    ),
    painel(),
  ];
}

const resumo = (de: number, ate: number) => {
  const rs = banco.todos("reuniao").filter((r) => r.inicio >= de && r.inicio < ate).length,
    ts = tarefas((t) => t.estado === 0 && t.prazo >= de && t.prazo < ate).length;
  return junta(rs > 0 && conta(rs, "reunião", "reuniões"), ts > 0 && conta(ts, "tarefa", "tarefas")) || "Nada marcado";
};
