import * as Regras from "@sprintos/regras";
import { tabela } from "../../componentes/graficos.ts";
import { combinadosDe, participacoes, somar, vencido } from "../../consultas/evolucao.ts";
import { compromissos, pessoas } from "../../consultas/pessoas.ts";
import { projetoDa } from "../../consultas/sprints.ts";
import { banco } from "../../dados.ts";
import { h } from "../../nucleo/dom.ts";
import { conta, hs, nt } from "../../nucleo/texto.ts";
import { verPessoa } from "../equipe.ts";
import type { Filho } from "../../nucleo/dom.ts";

/** Cada pessoa uma vez, somando todas as equipes e projetos. Abre a evolução dela. */
export function painelPessoas(): Filho[] {
  const l = pessoas().filter((p) => p.lugares.some((m) => m.status !== "INATIVO"));
  if (!l.length) return [h("p.suave", "Inclua as pessoas em Equipe para acompanhar a evolução de cada uma.")];
  return [
    tabela(
      [
        "Pessoa",
        "Equipes",
        "Projetos agora",
        "Horas por dia",
        "Cards prontos",
        "Horas por card",
        "Nota",
        "Bugs",
        "Combinados",
      ],
      l,
      (p) => {
        const t = somar(participacoes(p)),
          c = compromissos(p),
          h0 = c.reduce((a, x) => a + x.h, 0),
          co = combinadosDe(p).filter((x) => !x.estado),
          at = co.filter(vencido).length;
        return {
          abre: () => verPessoa(p.lugares[0]!.id),
          valores: [
            p.nome,
            p.lugares
              .filter((m) => m.status !== "INATIVO")
              .map((m) => banco.um("equipe", m.equipe)?.nome)
              .join(", "),
            [...new Set(c.map((x) => projetoDa(x.s)?.nome || x.s.nome))].join(", ") || "Nenhum",
            h0 > Regras.JORNADA ? h("span.etiqueta.ruim", hs(h0)) : h0 ? hs(h0) : "Livre",
            t.testados ? `${t.prontos}, e ${conta(t.testados, "testado", "testados")}` : String(t.prontos),
            t.tempo == null ? "Sem dados" : hs(t.tempo),
            t.nota == null ? "Sem nota" : nt(t.nota),
            String(t.bugs),
            at
              ? h("span.etiqueta.ruim", conta(at, "vencido", "vencidos"))
              : co.length
                ? conta(co.length, "em aberto", "em aberto")
                : "Em dia",
          ],
        };
      },
      "Pessoas",
    ),
    h(
      "p.suave",
      "Os números somam todas as equipes e projetos da pessoa. Toque no nome para ver a evolução e a linha do tempo dela.",
    ),
  ];
}
