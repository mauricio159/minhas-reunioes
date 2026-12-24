import { abas, topo } from "../../componentes/basicos.ts";
import { compromissos, pessoaDo, pessoas } from "../../consultas/pessoas.ts";
import { equipe, membros, projetoDa } from "../../consultas/sprints.ts";
import { banco } from "../../dados.ts";
import { bt, h } from "../../nucleo/dom.ts";
import { ui } from "../../nucleo/estado.ts";
import { ir } from "../../nucleo/navegacao.ts";
import { hs, junta } from "../../nucleo/texto.ts";
import { pauta } from "../../consultas/pauta.ts";
import { pdfPessoa } from "../pdf-pessoa.ts";
import { editarMembro } from "../equipe.ts";
import { semEquipe } from "../painel/sprint.ts";
import { evolucao } from "./evolucao.ts";
import { feedback } from "./feedback.ts";
import { linhaDaPessoa } from "./linha.ts";
import type { Filho } from "../../nucleo/dom.ts";

const PARTES: [string, string][] = [
  ["", "Evolução"],
  ["linha", "Linha do tempo"],
  ["feedback", "Feedback e combinados"],
];

/** Uma pessoa por vez: como evoluiu, tudo o que fez e o que foi combinado. */
export function telaPessoa(): Filho[] {
  const eq = equipe();
  if (!eq) return semEquipe();
  const l = pessoas(),
    p = pessoaDo(ui.membroId) || pessoaDo(membros(eq).find((m) => m.status === "ATIVO")?.id) || l[0];
  if (!p)
    return [
      topo(
        "Pessoas",
        eq.nome,
        bt("Adicionar pessoa", () => editarMembro(null, eq), "azul"),
      ),
    ];
  const parte = ui.tela.tipo || "",
    ativos = p.lugares.filter((m) => m.status !== "INATIVO"),
    agora = compromissos(p),
    assuntos = pauta(p);
  return [
    topo(
      p.nome,
      junta(
        ativos.map((m) => `${m.papel === "QA" ? "QA" : "Dev"} em ${banco.um("equipe", m.equipe)?.nome}`).join(", ") ||
          "Inativa",
        agora.map((x) => `${hs(x.h)} por dia em ${projetoDa(x.s)?.nome || x.s.nome}`).join(", "),
      ),
      bt("Folha do 1:1 em PDF", () => pdfPessoa(p)),
      l.length > 1 &&
        h(
          "select.curto",
          {
            "aria-label": "Pessoa",
            onchange: (e) => {
              ui.membroId = e.target.value;
              ir({ v: "feedback", tipo: parte });
            },
          },
          l.map((x) => h("option", { value: x.lugares[0]!.id, selected: x.chave === p.chave }, x.nome)),
        ),
    ),
    abas(PARTES, parte, (v) => ir({ v: "feedback", tipo: v }), "Parte da pessoa"),
    parte !== "linha" &&
      assuntos.length > 0 &&
      h(
        "section.pauta",
        h("h2", "Para a próxima conversa"),
        h(
          "ul",
          assuntos.map((x) => h("li", x)),
        ),
      ),
    ...(parte === "linha" ? linhaDaPessoa(p) : parte === "feedback" ? feedback(p) : evolucao(p)),
  ];
}
