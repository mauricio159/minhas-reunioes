import { colunas, numero, tabela, tendencia } from "../../componentes/graficos.ts";
import { combinadosDe, participacoes, somar, tarefasDe, vencido } from "../../consultas/evolucao.ts";
import { metaDe } from "../../consultas/sprints.ts";
import { h } from "../../nucleo/dom.ts";
import { ir } from "../../nucleo/navegacao.ts";
import { conta, dataCurta, hs, junta, nt } from "../../nucleo/texto.ts";
import type { Filho } from "../../nucleo/dom.ts";
import type { Participacao } from "../../consultas/evolucao.ts";
import type { Pessoa } from "../../consultas/pessoas.ts";

function agrupar(l: Participacao[]) {
  const m = new Map<string, Participacao[]>();
  for (const x of l) {
    const k = (x.projeto?.id || "") + "/" + x.eq.id;
    m.set(k, [...(m.get(k) || []), x]);
  }
  return [...m.values()];
}

/** Números da pessoa ao longo das sprints, somando todas as equipes. */
export function evolucao(p: Pessoa): Filho[] {
  const l = participacoes(p),
    t = somar(l),
    co = combinadosDe(p),
    ts = tarefasDe(p).filter((x) => x.estado !== 2),
    ult = l.slice(-8),
    varias = new Set(ult.map((x) => x.eq.id)).size > 1,
    nome = (x: Participacao) => (varias ? junta(x.s.nome, x.eq.nome) : x.s.nome),
    meta = metaDe(ult.at(-1)?.s),
    testa = t.testados > 0,
    /** Cada projeto e equipe em que a pessoa participou. */
    grupos = agrupar([...l].reverse());
  if (!l.length)
    return [h("p.suave", "Os números aparecem quando a pessoa entrar numa sprint. Aloque em Editar sprint.")];
  return [
    h(
      "div.numeros",
      numero("Nota média", t.nota == null ? "Sem nota" : nt(t.nota), "pelo tempo dos cards prontos"),
      numero("Horas por card", hs(t.tempo), "meta de " + hs(meta)),
      numero("Cards prontos", `${t.prontos} de ${t.cards}`, "em " + conta(t.sprints, "sprint", "sprints")),
      numero("Bugs", String(t.bugs), t.prontos ? nt(t.bugs / t.prontos) + " por card pronto" : "nenhum card pronto"),
      testa
        ? numero("Testados", String(t.testados), conta(t.barrados, "bug barrado", "bugs barrados"))
        : numero("Tarefas", `${ts.filter((x) => x.estado === 1).length} de ${ts.length}`, "fora do plano, concluídas"),
      numero(
        "Combinados",
        `${co.filter((x) => x.estado === 1).length} de ${co.length}`,
        co.some(vencido) ? conta(co.filter(vencido).length, "vencido", "vencidos") : "cumpridos",
        co.some(vencido),
      ),
    ),
    h(
      "div.graficos",
      tendencia(
        "Nota",
        "De 4 a 10, por sprint",
        ult.map((x) => ({ nome: x.s.nome, dica: nome(x), valor: x.nota })),
        nt,
        null,
        10,
      ),
      tendencia(
        "Horas por card",
        "Desenvolvimento e retrabalho, por sprint",
        ult.map((x) => ({ nome: x.s.nome, dica: nome(x), valor: x.tempo })),
        hs,
        { valor: meta, nome: "Meta de " + hs(meta) },
      ),
      testa
        ? colunas(
            "Entregas",
            "Por sprint",
            ult.map((x) => ({ nome: x.s.nome, dica: nome(x), valor: x.prontos.length, extra: x.testados.length })),
            String,
            ["Cards prontos", "Testados"],
          )
        : colunas(
            "Cards prontos",
            "Por sprint",
            ult.map((x) => ({ nome: x.s.nome, dica: nome(x), valor: x.prontos.length })),
            String,
          ),
      colunas(
        "Bugs",
        "Correções pedidas nos cards da pessoa, por sprint",
        ult.map((x) => ({ nome: x.s.nome, dica: nome(x), valor: x.bugs })),
        String,
      ),
    ),
    h("h2.sec", "Projetos em que participou"),
    tabela(
      ["Projeto", "Equipe", "Período", "Sprints", "Cards prontos", "Horas", "Nota", "Bugs"],
      grupos,
      (g) => {
        const s = somar(g),
          x = g[0]!;
        return {
          abre: x.projeto ? () => ir({ v: "painel", tipo: "projetos", id: x.projeto!.id }) : undefined,
          valores: [
            x.projeto?.nome || "Sem projeto",
            x.eq.nome,
            dataCurta(g.at(-1)!.s.inicio) + " a " + dataCurta(x.s.fim),
            String(s.sprints),
            s.testados ? `${s.prontos}, e ${conta(s.testados, "testado", "testados")}` : `${s.prontos} de ${s.cards}`,
            hs(s.horas),
            s.nota == null ? "Sem nota" : nt(s.nota),
            String(s.bugs),
          ],
        };
      },
      "Projetos da pessoa",
    ),
    h("h2.sec", "Sprint a sprint"),
    tabela(
      ["Sprint", "Projeto", "Equipe", "Cards prontos", "Horas por card", "Nota", "Bugs"],
      [...l].reverse(),
      (x) => ({
        abre: () => ir({ v: "painel", tipo: "sprint", id: x.s.id }),
        valores: [
          x.s.nome,
          x.projeto?.nome || "Sem projeto",
          x.eq.nome,
          x.testados.length
            ? `${x.prontos.length}, e ${conta(x.testados.length, "testado", "testados")}`
            : `${x.prontos.length} de ${x.meus.length}`,
          hs(x.tempo),
          x.nota == null ? "Sem nota" : nt(x.nota),
          String(x.bugs),
        ],
      }),
      "Sprints da pessoa",
    ),
  ];
}
