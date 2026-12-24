import * as Regras from "@sprintos/regras";
import { abas, topo } from "../componentes/basicos.ts";
import { painel } from "../componentes/detalhe.ts";
import { infoTarefa, linhaCard, linhaTarefa, porDia, vazioPeriodo } from "../componentes/linhas.ts";
import { resumoSprint } from "../componentes/previsao.ts";
import { PERIODOS, atrasada, intervalo, tarefas } from "../consultas/agenda.ts";
import { abertas } from "../consultas/sprints.ts";
import { banco } from "../dados.ts";
import { bt, h } from "../nucleo/dom.ts";
import { ui } from "../nucleo/estado.ts";
import { escolherPeriodo } from "../nucleo/navegacao.ts";
import { fmt } from "../nucleo/texto.ts";
import { telaHoje } from "./hoje.ts";
import { novaTarefa } from "./tarefas.ts";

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
  return [
    topo(
      "Agenda",
      fmt(Date.now(), { weekday: "long", day: "numeric", month: "long" }).replace(/^./, (c) => c.toUpperCase()),
      bt("Nova tarefa", () => novaTarefa(), "azul"),
    ),
    abas(PERIODOS, ui.periodo, escolherPeriodo, "Período"),
    ui.periodo === "sprint" && abertas().map((s) => resumoSprint(s)),
    h(
      "div.colunas",
      h(
        "section",
        at.length > 0 && [h("h3.dia", "Atrasadas"), at.map((t) => linhaTarefa(t, infoTarefa(t)))],
        travados.length > 0 && [h("h3.dia", "Cards bloqueados"), travados.map((c) => linhaCard(c))],
        dentro.length ? dentro : h("p.suave", { style: "margin-top:12px" }, vazioPeriodo()),
      ),
      painel(),
    ),
  ];
}
