import * as Regras from "@sprintos/regras";
import { abas, topo } from "../componentes/basicos.ts";
import { notas, porData } from "../consultas/agenda.ts";
import {
  ESTADOS,
  cardsDe,
  equipe,
  membros,
  metaDe,
  notaMembro,
  projetoDa,
  sprintAtual,
  sprintsDe,
} from "../consultas/sprints.ts";
import { banco } from "../dados.ts";
import { bt, h } from "../nucleo/dom.ts";
import { ui } from "../nucleo/estado.ts";
import { desenhar, ir } from "../nucleo/navegacao.ts";
import { pendentes } from "../nucleo/rascunhos.ts";
import { conta, curto, diaHora, hs, junta, nt } from "../nucleo/texto.ts";
import { abrirCard } from "./card.ts";
import { editarMembro } from "./equipe.ts";
import { semEquipe, semSprint } from "./painel.ts";
import type { Card, Equipe, Membro, Sprint } from "@sprintos/regras";

export const feedbackDe = (m: string, s: string) =>
  banco.todos("feedback").find((f) => f.membro === m && f.sprint === s);

export function telaFeedback() {
  const eq = equipe();
  if (!eq) return semEquipe();
  const ms = membros(eq),
    m = ms.find((x) => x.id === ui.membroId) || ms.find((x) => x.status === "ATIVO") || ms[0],
    ss = sprintsDe(eq),
    s = (ui.tela.id && ss.find((x) => x.id === ui.tela.id)) || sprintAtual(eq) || ss[ss.length - 1];
  if (!m)
    return [
      topo(
        "Feedback",
        eq.nome,
        bt("Adicionar pessoa", () => editarMembro(null, eq), "azul"),
      ),
    ];
  if (!s) return semSprint("Feedback", eq);
  const r = resultado(m, s, eq),
    f = feedbackDe(m.id, s.id);
  const uns = banco
    .todos("reuniao")
    .filter(
      (x) =>
        Regras.chave(x.inicio) >= s.inicio && Regras.chave(x.inicio) <= s.fim && Regras.membroDa(x, ms)?.id === m.id,
    )
    .sort(porData("inicio"));
  const area = h("textarea", {
    rows: 9,
    "aria-label": "Feedback",
    placeholder: "Pontos fortes, o que evoluir e combinados",
    value: f?.texto || "",
  });
  let t: ReturnType<typeof setTimeout> | undefined;
  const grava = () => {
    clearTimeout(t);
    pendentes.delete("fb");
    const x = feedbackDe(m.id, s.id);
    if ((x?.texto || "") !== area.value)
      banco.gravar("feedback", { ...(x && { id: x.id }), membro: m.id, sprint: s.id, texto: area.value });
  };
  area.addEventListener("input", () => {
    clearTimeout(t);
    t = setTimeout(grava, 700);
    pendentes.set("fb", { t, grava });
  });
  area.addEventListener("blur", grava);
  const passadas = ss
    .filter((x) => x.id !== s.id)
    .reverse()
    .map((x) => ({ x, r: resultado(m, x, eq), f: feedbackDe(m.id, x.id) }))
    .filter(({ r, f }) => r.cards.length || f?.texto);
  return [
    topo(
      "Feedback",
      junta(projetoDa(s)?.nome, s.nome, eq.nome),
      ss.length > 1 &&
        h(
          "select.curto",
          { "aria-label": "Sprint", onchange: (e) => ir({ v: "feedback", id: e.target.value }) },
          [...ss].reverse().map((x) => h("option", { value: x.id, selected: x.id === s.id }, x.nome)),
        ),
    ),
    abas(
      ms.filter((x) => x.status !== "INATIVO" || x.id === m.id).map((x) => [x.id, x.nome]),
      m.id,
      (v) => {
        ui.membroId = v;
        desenhar();
      },
      "Pessoa",
    ),
    h(
      "div.numeros",
      r.tiles.map(([a, b, x]) => h("div.numero", h("span", a), h("b", b), h("small", x))),
    ),
    h(
      "div.colunas",
      h(
        "section",
        h("h2.sec", "Cards"),
        r.cards.length
          ? r.cards.map(([c, papel]) => {
              const tt = Regras.tempos(c, eq),
                n = Regras.notaCard(c, eq, metaDe(s));
              return h(
                "button.cartao",
                { type: "button", onclick: () => abrirCard(c.id) },
                h("b", c.nome),
                h(
                  "small",
                  junta(
                    papel,
                    ESTADOS[c.status],
                    papel === "QA" ? hs(tt.qa) + " em teste" : hs(tt.conta),
                    papel !== "QA" && n != null && "nota " + n,
                    c.retrabalhos?.length > 0 && conta(c.retrabalhos.length, "bug", "bugs"),
                  ),
                ),
                (c.logs || []).slice(-3).map((l) => h("small.log", curto(l.q) + ": " + l.t)),
              );
            })
          : h("p.suave", "Nenhum card nesta sprint"),
        h("h2.sec", { style: "margin-top:28px" }, "Conversas 1:1"),
        uns.length
          ? uns.map((x) =>
              h(
                "button.cartao",
                {
                  type: "button",
                  onclick: () => {
                    ui.periodo = x.inicio < Date.now() ? "antes" : "sprint";
                    ir({ v: "reunioes" }, { tipo: "reuniao", id: x.id });
                  },
                },
                h("b", x.titulo),
                h("small", diaHora(x.inicio)),
                notas((n) => n.reuniao === x.id && n.texto).map((n) => h("p.trecho", n.texto)),
              ),
            )
          : h("p.suave", "As anotações das reuniões 1:1 com " + m.nome + " aparecem aqui."),
      ),
      h(
        "section.painel",
        { "aria-label": "Feedback" },
        h("h2", m.nome),
        h("label", "Feedback desta sprint", area),
        h("small.suave", "Salvo enquanto você escreve"),
        passadas.length > 0 && [
          h("h3", "Sprints anteriores"),
          passadas.map(({ x, r, f }) =>
            h("details", h("summary", junta(x.nome, r.resumo)), h("p.trecho", f?.texto || "Sem feedback registrado")),
          ),
        ],
      ),
    ),
  ];
}

interface Resultado {
  /** O card e o papel da pessoa nele; vazio quando ela só tem um papel. */
  cards: [Card, string][];
  resumo: string;
  tiles: [nome: string, valor: string, info: string][];
}

/** O que a pessoa entregou na sprint. */
export function resultado(m: Membro, s: Sprint, eq: Equipe): Resultado {
  const cs = cardsDe(s.id),
    meus = cs.filter((c) => c.dev === m.id),
    prontos = meus.filter((c) => c.status === "DONE"),
    tt = (c: Card) => Regras.tempos(c, eq);
  const h1 = prontos.map((c) => tt(c).conta).filter((x) => x > 0),
    nota = notaMembro(meus, eq, metaDe(s)),
    bugs = (l: Card[]) => l.reduce((a, c) => a + (c.retrabalhos?.length || 0), 0);
  const tst = cs.filter((c) => c.qa === m.id && c.qaIni),
    ok = tst.filter((c) => c.qaFim),
    qh = ok.map((c) => tt(c).qa);
  const deDev: Resultado["tiles"] = [
    ["Nota", nt(nota), prontos.length + " de " + conta(meus.length, "card pronto", "cards prontos")],
    ["Tempo por card", hs(Regras.media(h1)), "meta de " + hs(metaDe(s))],
    ["Horas produzidas", hs(h1.reduce((a, b) => a + b, 0)), "nos cards prontos"],
  ];
  if (m.papel === "QA")
    return {
      cards: [...tst.map((c): [Card, string] => [c, "QA"]), ...meus.map((c): [Card, string] => [c, "Dev"])],
      resumo: conta(ok.length, "card testado", "cards testados"),
      tiles: [
        ["Testados", String(ok.length), hs(qh.reduce((a, b) => a + b, 0)) + " em teste"],
        ["Tempo por teste", hs(Regras.media(qh)), "média por card"],
        ["Bugs barrados", String(bugs(tst)), "nos cards testados"],
        ...(meus.length
          ? ([
              ["Como dev", hs(h1.reduce((a, b) => a + b, 0)), conta(prontos.length, "card pronto", "cards prontos")],
            ] as Resultado["tiles"])
          : []),
      ],
    };
  return {
    cards: meus.map((c) => [c, ""]),
    resumo: junta(nota != null && "nota " + nt(nota), conta(prontos.length, "card pronto", "cards prontos")),
    tiles: [...deDev, ["Bugs", String(bugs(meus)), "retrabalhos registrados"]],
  };
}
