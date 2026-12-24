import { abas, topo } from "../../componentes/basicos.ts";
import { primeirosPassos } from "../../componentes/primeiros-passos.ts";
import { banco } from "../../dados.ts";
import { bt, h } from "../../nucleo/dom.ts";
import { editarEquipe } from "../equipe.ts";
import { equipe } from "../../consultas/sprints.ts";
import { ui } from "../../nucleo/estado.ts";
import { ir } from "../../nucleo/navegacao.ts";
import { painelEquipes } from "./equipes.ts";
import { painelPessoas } from "./pessoas.ts";
import { painelProjetos } from "./projetos.ts";
import { painelSprint } from "./sprint.ts";
import type { Filho } from "../../nucleo/dom.ts";

type Nivel = "projetos" | "sprint" | "equipes" | "pessoas";
const NIVEIS: [Nivel, string, string][] = [
  ["projetos", "Projetos", "Quanto falta e se a entrega está segura"],
  ["sprint", "Sprint", "O que está acontecendo agora"],
  ["equipes", "Equipes", "Como cada equipe evolui e quem está onde"],
  ["pessoas", "Pessoas", "Como cada pessoa evolui, somando todas as equipes"],
];

/** Um painel por nível: projeto, sprint, equipe e pessoa, sem misturar os assuntos. */
export function telaPainel(): Filho[] {
  const id = ui.tela.id,
    n = (ui.tela.tipo || (id && banco.um("projeto", id) ? "projetos" : "sprint")) as Nivel,
    menu = abas(
      NIVEIS.map(([v, nome]) => [v, nome] as const),
      n,
      (v) => ir({ v: "painel", tipo: v }),
      "Nível do painel",
    );
  const alto = [topo("Painel", NIVEIS.find((x) => x[0] === n)?.[2]), menu];
  if (n === "projetos") return [...alto, ...painelProjetos()];
  if (!equipe())
    return [
      ...alto,
      h(
        "div.acoes",
        bt("Criar equipe", () => editarEquipe(null), "suave"),
      ),
      primeirosPassos(true),
    ];
  if (n === "equipes") return [...alto, ...painelEquipes()];
  if (n === "pessoas") return [...alto, ...painelPessoas()];
  return [...alto, ...painelSprint()];
}
