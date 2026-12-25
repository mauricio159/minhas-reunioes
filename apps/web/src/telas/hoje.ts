import * as Regras from "@sprintos/regras";
import { linhaPendencia } from "../componentes/atencao.ts";
import { abas, topo } from "../componentes/basicos.ts";
import { captura } from "../componentes/captura.ts";
import { painel } from "../componentes/detalhe.ts";
import { infoTarefa, linhaCard, linhaReuniao, linhaTarefa } from "../componentes/linhas.ts";
import { linhaSprint, seloZona } from "../componentes/previsao.ts";
import { primeirosPassos } from "../componentes/primeiros-passos.ts";
import { PERIODOS, atrasada, intervalo, tarefas } from "../consultas/agenda.ts";
import { pendencias } from "../consultas/atencao.ts";
import { preverProjeto, textoPrevisao } from "../consultas/previsao.ts";
import { abertas, equipe } from "../consultas/sprints.ts";
import { banco } from "../dados.ts";
import { h } from "../nucleo/dom.ts";
import { ui } from "../nucleo/estado.ts";
import { escolherPeriodo, ir } from "../nucleo/navegacao.ts";
import { conta, curto, fmt, hs, junta } from "../nucleo/texto.ts";
import type { Intervalo } from "@sprintos/regras";
import type { Filho } from "../nucleo/dom.ts";

/** O dia em três perguntas: o que precisa de mim, o que tenho hoje e como estão as sprints. */
export function telaHoje() {
  const [de, ate] = intervalo("hoje"),
    rs = banco.todos("reuniao").filter((r) => r.inicio < ate && r.fim > de),
    ab = tarefas((t) => t.estado === 0),
    doDia = ab.filter((t) => !atrasada(t) && t.prazo >= de && t.prazo < ate),
    sem = ab.filter((t) => !t.prazo),
    ss = abertas(),
    ids = new Set(ss.map((s) => s.id)),
    daSprint = banco.todos("card").filter((c) => ids.has(c.sprint) && c.status !== "DONE" && !Regras.bloqueado(c)),
    comPrazo = daSprint.filter((c) => c.prazo > 0 && c.prazo < ate),
    andando = daSprint.filter((c) => (c.status === "DOING" || c.status === "REVIEW") && !comPrazo.includes(c)),
    pede = pendencias(),
    horas = Regras.horas(
      rs.map((r): Intervalo => [Math.max(de, r.inicio), Math.min(ate, r.fim)]),
      equipe() || {},
    );
  const dia = [
    ...rs.map((r) => ({ q: r.inicio, f: () => linhaReuniao(r) })),
    ...doDia.map((t) => ({ q: t.prazo, f: () => linhaTarefa(t, infoTarefa(t)) })),
    ...comPrazo.map((c) => ({ q: c.prazo, f: () => linhaCard(c) })),
  ].sort((a, b) => a.q - b.q);
  const bloco = (nome: string, n: number, l: Filho[]) =>
    h("section", h("h2.sec", nome, h("span", String(n))), h("div.lista", l));
  const ps = banco
    .todos("projeto")
    .filter((p) => !p.fim && p.prazo)
    .map((p) => ({ p, x: preverProjeto(p) }))
    .filter(({ x }) => !x.vazia || x.z !== "seguro");
  return [
    topo(
      "Hoje",
      junta(
        fmt(Date.now(), { weekday: "long", day: "numeric", month: "long" }).replace(/^./, (c) => c.toUpperCase()),
        rs.length > 0 && conta(rs.length, "reunião", "reuniões") + (horas > 0 ? ", " + hs(horas) : ""),
        doDia.length > 0 && conta(doDia.length, "tarefa", "tarefas"),
      ),
      abas(PERIODOS, ui.periodo, escolherPeriodo, "Período"),
    ),
    captura(),
    primeirosPassos(),
    h(
      "div.hoje",
      h(
        "div",
        pede.length > 0 && bloco("Precisa de você", pede.length, pede.map(linhaPendencia)),
        dia.length
          ? bloco(
              "Agenda do dia",
              dia.length,
              dia.map((x) => x.f()),
            )
          : h("section", h("h2.sec", "Agenda do dia"), h("p.vazio", "Nada marcado para hoje")),
        sem.length > 0 &&
          h(
            "details",
            h("summary", "Sem prazo, " + sem.length),
            h(
              "div.lista",
              sem.map((t) => linhaTarefa(t, infoTarefa(t))),
            ),
          ),
      ),
      (ss.length > 0 || ps.length > 0) &&
        h(
          "div",
          ss.length > 0 && bloco("Sprints", ss.length, ss.map(linhaSprint)),
          ps.length > 0 &&
            bloco(
              "Projetos",
              ps.length,
              ps.map(({ p, x }) =>
                h(
                  "button.linha-item.resumo",
                  { type: "button", onclick: () => ir({ v: "projeto", id: p.id }) },
                  h(
                    "span",
                    h("b", p.nome),
                    h(
                      "small",
                      junta(
                        "Entrega " + curto(p.prazo),
                        x.criados > 0 && x.feitos + " de " + conta(x.criados, "card", "cards"),
                        x.vazia ? x.motivos[0] : textoPrevisao(x),
                      ),
                    ),
                  ),
                  seloZona(x),
                ),
              ),
            ),
          andando.length > 0 && bloco("Em andamento", andando.length, andando.map(linhaCard)),
        ),
    ),
    painel(),
  ];
}
