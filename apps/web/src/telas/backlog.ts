import * as Regras from "@sprintos/regras";
import { abas, topo } from "../componentes/basicos.ts";
import { naEquipe } from "../consultas/pessoas.ts";
import { prever } from "../consultas/previsao.ts";
import { abertas, backlogDe, nomeSprint } from "../consultas/sprints.ts";
import { banco } from "../dados.ts";
import { avisar } from "../nucleo/avisos.ts";
import { $, bt, h } from "../nucleo/dom.ts";
import { ui } from "../nucleo/estado.ts";
import { desenhar, ir } from "../nucleo/navegacao.ts";
import { conta, curto, hs, junta } from "../nucleo/texto.ts";
import { abrirCard, gravarNoBacklog, passou } from "./card.ts";
import { editarProjeto } from "./projeto.ts";
import type { Card, Sprint } from "@sprintos/regras";
import type { Filho } from "../nucleo/dom.ts";

/** Traz o card para a sprint, no fim da fila dela. */
function puxar(c: Card, s: Sprint) {
  const antes = { ...c, ordem: c.ordem },
    la = (m: string) => naEquipe(m, s.equipe)?.id || "";
  banco.gravar("card", Regras.paraSprint(c, s, la(c.dev), la(c.qa)));
  passou(s);
  desenhar();
  avisar("Card em " + s.nome, "Desfazer", () => {
    banco.gravar("card", antes);
    desenhar();
  });
}

/** Troca de lugar com o de cima, renumerando a fila. */
function subir(l: Card[], i: number) {
  const n = [...l];
  [n[i - 1], n[i]] = [n[i]!, n[i - 1]!];
  n.forEach((c, k) => c.ordem !== k + 1 && banco.gravar("card", { id: c.id, ordem: k + 1 }));
  desenhar();
}

/** Cards planejados que não estão em nenhuma sprint, por ordem de prioridade. */
export function telaBacklog(): Filho[] {
  const ps = banco.todos("projeto").filter((p) => !p.fim),
    soltos = backlogDe(null).length;
  if (!ps.length && !soltos)
    return [
      topo("Backlog", "Os cards planejados do projeto, antes de entrarem numa sprint"),
      h("p.suave", "O backlog fica dentro de um projeto."),
      h(
        "div.acoes",
        bt("Criar projeto", () => editarProjeto(null), "azul"),
      ),
    ];
  const id = ui.tela.id ?? (ps[0]?.id || ""),
    p = banco.um("projeto", id),
    l = backlogDe(p?.id || null),
    ss = abertas().filter((s) => !p || !s.projeto || s.projeto === p.id),
    campo = h("input", { "aria-label": "Nome do novo card", placeholder: "O que precisa ser entregue?" });
  return [
    topo("Backlog", "Cards planejados que não estão em nenhuma sprint. O primeiro é o mais importante"),
    (ps.length > 1 || soltos > 0) &&
      abas(
        [...ps.map((x) => [x.id, x.nome] as const), ...(soltos ? [["", "Sem projeto"] as const] : [])],
        id,
        (v) => ir({ v: "backlog", id: v }),
        "Projeto",
      ),
    ss.length > 0 &&
      h(
        "div.faixa",
        ss
          .map((s) => {
            const eq = banco.um("equipe", s.equipe),
              v = eq && prever(s, eq),
              cards = banco.todos("card").filter((c) => c.sprint === s.id).length;
            return v
              ? `${nomeSprint(s)} tem ${conta(cards, "card", "cards")}; ${v.seguro > cards ? "cabem mais " + (v.seguro - cards) + " com segurança" : cards > v.seguro ? "passa do seguro, que é " + v.seguro : "está no limite seguro"}.`
              : "";
          })
          .join(" "),
      ),
    h(
      "form.junto",
      {
        onsubmit: (e) => {
          e.preventDefault();
          if (!campo.value.trim()) return;
          gravarNoBacklog({ nome: campo.value.trim(), projeto: p?.id || null, ordem: l.length + 1 });
          desenhar();
          $("form.junto input")?.focus();
        },
      },
      campo,
      h("button.bt.azul", { type: "submit" }, "Criar card"),
    ),
    h(
      "section",
      l.length
        ? l.map((c, i) =>
            h(
              "div.cartao.eh-card.fila",
              h("span.ordem", { "aria-label": "Prioridade " + (i + 1) }, String(i + 1)),
              h(
                "button.abre",
                { type: "button", onclick: () => abrirCard(c.id) },
                h("b", c.nome),
                h(
                  "small",
                  junta(
                    banco.um("feature", c.feature)?.nome,
                    Number(c.estimativa) > 0 ? hs(Number(c.estimativa)) : "sem estimativa",
                    c.prazo > 0 && "prazo " + curto(c.prazo),
                    c.inicio > 0
                      ? "começou em " + curto(c.inicio) + ", parado"
                      : c.transbordos > 0 && "já esteve em sprint",
                  ),
                ),
              ),
              h(
                "div.acoes",
                i > 0 && bt("Subir", () => subir(l, i)),
                ss.length === 1 && bt("Pôr em " + ss[0]!.nome, () => puxar(c, ss[0]!), "suave"),
                ss.length > 1 &&
                  h(
                    "select.curto",
                    {
                      "aria-label": "Pôr na sprint",
                      onchange: (e) => {
                        const s = ss.find((x) => x.id === e.target.value);
                        if (s) puxar(c, s);
                      },
                    },
                    h("option", { value: "" }, "Pôr na sprint"),
                    ss.map((s) => h("option", { value: s.id }, nomeSprint(s))),
                  ),
              ),
            ),
          )
        : h("p.suave", "Nada no backlog. Escreva acima o que ainda precisa ser entregue."),
    ),
  ];
}
