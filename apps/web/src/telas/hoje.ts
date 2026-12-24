import * as Regras from "@sprintos/regras";
import { abas, topo } from "../componentes/basicos.ts";
import { painel } from "../componentes/detalhe.ts";
import { infoTarefa, linhaCard, linhaReuniao, linhaTarefa } from "../componentes/linhas.ts";
import { primeirosPassos } from "../componentes/primeiros-passos.ts";
import { resumoSprint } from "../componentes/previsao.ts";
import { PERIODOS, atrasada, intervalo, porData, tarefas } from "../consultas/agenda.ts";
import { ZONAS, preverProjeto, textoPrevisao } from "../consultas/previsao.ts";
import { abertas, equipe } from "../consultas/sprints.ts";
import { banco } from "../dados.ts";
import { bt, h } from "../nucleo/dom.ts";
import { ui } from "../nucleo/estado.ts";
import { escolherPeriodo, ir } from "../nucleo/navegacao.ts";
import { conta, curto, fmt, hs, junta } from "../nucleo/texto.ts";
import { editarReuniao } from "./reunioes.ts";
import { novaTarefa } from "./tarefas.ts";

import type { Card, Intervalo } from "@sprintos/regras";
import type { Filho } from "../nucleo/dom.ts";

/** O dia numa olhada: reuniões, cards em andamento e tarefas, com a situação de cada sprint. */
export function telaHoje() {
  const [de, ate] = intervalo("hoje"),
    rs = banco
      .todos("reuniao")
      .filter((r) => r.inicio < ate && r.fim > de)
      .sort(porData("inicio")),
    ab = tarefas((t) => t.estado === 0),
    ss = abertas(),
    ids = new Set(ss.map((s) => s.id));
  const peso = (c: Card) =>
      Regras.bloqueado(c) ? 0 : c.prazo && c.prazo < Date.now() ? 1 : c.status === "REVIEW" ? 3 : 2,
    cs = banco
      .todos("card")
      .filter(
        (c) =>
          ids.has(c.sprint) &&
          (Regras.bloqueado(c) ||
            c.status === "DOING" ||
            c.status === "REVIEW" ||
            (c.status !== "DONE" && c.prazo > 0 && c.prazo < ate)),
      )
      .sort((a, b) => peso(a) - peso(b));
  const ts = [...ab.filter(atrasada), ...ab.filter((t) => !atrasada(t) && t.prazo >= de && t.prazo < ate)],
    sem = ab.filter((t) => !t.prazo),
    horas = Regras.horas(
      rs.map((r): Intervalo => [Math.max(de, r.inicio), Math.min(ate, r.fim)]),
      equipe() || {},
    );
  const col = (nome: string, info: Filho, l: Filho[], vazio: string) =>
    h("section", h("h2.sec", junta(nome, info)), l.length ? l : h("p.suave", vazio));
  const ps = banco
    .todos("projeto")
    .filter((p) => !p.fim && p.prazo)
    .map((p) => ({ p, x: preverProjeto(p) }))
    .filter(({ x }) => !x.vazia || x.z !== "seguro");
  return [
    topo(
      "Hoje",
      fmt(Date.now(), { weekday: "long", day: "numeric", month: "long" }).replace(/^./, (c) => c.toUpperCase()),
      bt("Reunião", () => editarReuniao(null)),
      bt("Nova tarefa", () => novaTarefa(), "azul"),
    ),
    primeirosPassos(),
    abas(PERIODOS, ui.periodo, escolherPeriodo, "Período"),
    (ss.length > 0 || ps.length > 0) &&
      h(
        "div.grade.situacoes",
        ss.map((s) => resumoSprint(s)),
        ps.map(({ p, x }) =>
          h(
            "button.cartao.sprint",
            { type: "button", onclick: () => ir({ v: "projeto", id: p.id }) },
            h("b", p.nome),
            h(
              "small",
              junta(
                "Projeto",
                "entrega " + curto(p.prazo),
                x.total > 0 && x.feitos + " de " + conta(x.total, "card pronto", "cards prontos"),
              ),
            ),
            h(
              "div.previsto",
              x.z !== "" && h("span.zona." + x.z, ZONAS[x.z]),
              h("small", x.vazia ? x.motivos[0] : textoPrevisao(x)),
            ),
          ),
        ),
      ),
    h(
      "div.dia-todo" + (ui.sel ? ".com-painel" : ""),
      h(
        "div.tres",
        col(
          "Reuniões",
          rs.length > 0 && junta(String(rs.length), horas > 0 && hs(horas)),
          rs.map((r) => linhaReuniao(r)),
          "Nenhuma reunião hoje",
        ),
        col(
          "Cards",
          cs.length || "",
          cs.map(linhaCard),
          ss.length ? "Nenhum card em andamento" : "Nenhuma sprint aberta",
        ),
        col(
          "Tarefas",
          ts.length || "",
          [
            ...ts.map((t) => linhaTarefa(t, infoTarefa(t))),
            sem.length > 0 && h("h3.dia", "Sem prazo"),
            ...sem.map((t) => linhaTarefa(t, infoTarefa(t))),
          ].filter(Boolean),
          "Nenhuma tarefa para hoje",
        ),
      ),
      ui.sel && painel(),
    ),
  ];
}
