import { combinados } from "../../componentes/combinados.ts";
import { notas, porData } from "../../consultas/agenda.ts";
import { participacoes, somar } from "../../consultas/evolucao.ts";
import { projetoDa, sprintAtual, sprintsDe } from "../../consultas/sprints.ts";
import * as Regras from "@sprintos/regras";
import { banco } from "../../dados.ts";
import { h } from "../../nucleo/dom.ts";
import { ui } from "../../nucleo/estado.ts";
import { ir } from "../../nucleo/navegacao.ts";
import { pendentes } from "../../nucleo/rascunhos.ts";
import { conta, curto, diaHora, hs, junta, nt } from "../../nucleo/texto.ts";
import type { Filho } from "../../nucleo/dom.ts";
import type { Pessoa } from "../../consultas/pessoas.ts";

const feedbackDe = (m: string, s: string) => banco.todos("feedback").find((f) => f.membro === m && f.sprint === s);

/** O feedback da sprint, o que foi combinado e todo o histórico. */
export function feedback(p: Pessoa): Filho[] {
  const ss = p.lugares
      .flatMap((m) => sprintsDe(banco.um("equipe", m.equipe)).map((s) => ({ s, m })))
      .sort((a, b) => b.s.inicio.localeCompare(a.s.inicio) || b.s.criado - a.s.criado),
    atual = sprintAtual(),
    x =
      ss.find((y) => y.s.id === ui.tela.id) ||
      ss.find((y) => y.s.id === atual?.id) ||
      ss.find((y) => !y.s.encerrada) ||
      ss[0],
    parts = participacoes(p);
  if (!x)
    return [
      h("section.painel", h("h2", "Combinados"), combinados(p, p.lugares[0]!.id, null)),
      h("p.suave", "O feedback de cada sprint aparece quando a equipe abrir a primeira."),
    ];
  const { s, m } = x,
    f = feedbackDe(m.id, s.id),
    r = parts.find((y) => y.s.id === s.id),
    t = r && somar([r]);
  const area = h("textarea", {
    rows: 8,
    "aria-label": "Feedback",
    placeholder: "Pontos fortes e o que evoluir",
    value: f?.texto || "",
  });
  let espera: ReturnType<typeof setTimeout> | undefined;
  const grava = () => {
    clearTimeout(espera);
    pendentes.delete("fb");
    const y = feedbackDe(m.id, s.id);
    if ((y?.texto || "") !== area.value)
      banco.gravar("feedback", { ...(y && { id: y.id }), membro: m.id, sprint: s.id, texto: area.value });
  };
  area.addEventListener("input", () => {
    clearTimeout(espera);
    espera = setTimeout(grava, 700);
    pendentes.set("fb", { t: espera, grava });
  });
  area.addEventListener("blur", grava);
  const uns = banco
    .todos("reuniao")
    .filter(
      (y) => Regras.chave(y.inicio) >= s.inicio && Regras.chave(y.inicio) <= s.fim && Regras.membroDa(y, p.lugares),
    )
    .sort(porData("inicio"));
  const antes = ss
    .filter((y) => y.s.id !== s.id)
    .map((y) => ({ ...y, f: feedbackDe(y.m.id, y.s.id), r: parts.find((z) => z.s.id === y.s.id) }))
    .filter((y) => y.f?.texto || y.r);
  return [
    h(
      "div.colunas",
      h(
        "section.painel",
        { "aria-label": "Feedback" },
        h(
          "div.sec-acao",
          h("h2", "Feedback"),
          h(
            "select.curto",
            { "aria-label": "Sprint", onchange: (e) => ir({ v: "feedback", tipo: "feedback", id: e.target.value }) },
            ss.map((y) =>
              h("option", { value: y.s.id, selected: y.s.id === s.id }, junta(projetoDa(y.s)?.nome, y.s.nome)),
            ),
          ),
        ),
        t &&
          h(
            "div.trio",
            h(
              "span",
              h("b", t.testados ? String(t.testados) : `${t.prontos} de ${t.cards}`),
              t.testados ? "testados" : "cards prontos",
            ),
            h("span", h("b", t.nota == null ? "Sem nota" : nt(t.nota)), "nota"),
            h("span", h("b", t.tempo == null ? "Sem dados" : hs(t.tempo)), "por card"),
          ),
        area,
        h(
          "small.suave",
          f?.texto
            ? "Atualizado em " + curto(f.mudado) + ". Salvo enquanto você escreve"
            : "Salvo enquanto você escreve",
        ),
        h("h3", "Conversas 1:1 desta sprint"),
        uns.length
          ? uns.map((y) =>
              h(
                "button.cartao",
                {
                  type: "button",
                  onclick: () => {
                    ui.periodo = y.inicio < Date.now() ? "antes" : "sprint";
                    ir({ v: "reunioes" }, { tipo: "reuniao", id: y.id });
                  },
                },
                h("b", y.titulo),
                h("small", diaHora(y.inicio)),
                notas((n) => n.reuniao === y.id && n.texto).map((n) => h("p.trecho", n.texto)),
              ),
            )
          : h("p.suave", "As anotações das reuniões 1:1 com " + p.nome + " aparecem aqui."),
      ),
      h("section.painel", { "aria-label": "Combinados" }, h("h2", "Combinados"), combinados(p, m.id, s.id)),
    ),
    antes.length > 0 &&
      h(
        "section",
        h("h2.sec", "Feedbacks anteriores"),
        antes.map((y) => {
          const z = y.r && somar([y.r]);
          return h(
            "div.cartao",
            h("b", junta(y.s.nome, projetoDa(y.s)?.nome)),
            h(
              "small",
              junta(
                y.f?.texto && "escrito em " + curto(y.f.mudado),
                z &&
                  (z.testados
                    ? conta(z.testados, "card testado", "cards testados")
                    : conta(z.prontos, "card pronto", "cards prontos")),
                z?.nota != null && "nota " + nt(z.nota),
              ),
            ),
            h("p.trecho" + (y.f?.texto ? "" : ".suave"), y.f?.texto || "Sem feedback registrado"),
          );
        }),
      ),
  ];
}
