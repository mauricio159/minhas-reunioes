import { colunas, numero, tabela, tendencia } from "../../componentes/graficos.ts";
import { seloZona } from "../../componentes/previsao.ts";
import { atrasada } from "../../consultas/agenda.ts";
import { escopoEm, evolucaoProjeto, textoOrigens } from "../../consultas/evolucao.ts";
import { faltaEscrever, preverProjeto, textoPrevisao } from "../../consultas/previsao.ts";
import { abertas, backlogDe, metaDe } from "../../consultas/sprints.ts";
import { banco } from "../../dados.ts";
import { bt, h } from "../../nucleo/dom.ts";
import { ui } from "../../nucleo/estado.ts";
import { ir } from "../../nucleo/navegacao.ts";
import { conta, curto, hs, junta } from "../../nucleo/texto.ts";
import { editarProjeto } from "../projeto.ts";
import type { Filho } from "../../nucleo/dom.ts";
import type { Projeto } from "@sprintos/regras";

const equipesNo = (p: Projeto) =>
  [
    ...new Set(
      abertas()
        .filter((s) => s.projeto === p.id)
        .map((s) => banco.um("equipe", s.equipe)?.nome),
    ),
  ].filter(Boolean);

/** Todos os projetos lado a lado, e a evolução do escolhido. */
export function painelProjetos(): Filho[] {
  const ps = banco
    .todos("projeto")
    .sort((a, b) => Number(!!a.fim) - Number(!!b.fim) || (a.prazo || Infinity) - (b.prazo || Infinity));
  if (!ps.length)
    return [
      h("p.suave", "Nenhum projeto ainda."),
      h(
        "div.acoes",
        bt("Criar projeto", () => editarProjeto(null), "azul"),
      ),
    ];
  const p = ps.find((x) => x.id === ui.tela.id) || ps[0]!;
  return [
    tabela(
      ["Projeto", "Situação", "Previsão", "Cards prontos", "Equipes", "Entrega"],
      ps,
      (x) => {
        const v = preverProjeto(x);
        return {
          atual: x.id === p.id,
          abre: () => ir({ v: "painel", tipo: "projetos", id: x.id }),
          valores: [
            x.nome,
            x.fim ? "Concluído" : seloZona(v) || "Sem dados",
            x.fim ? "" : textoPrevisao(v),
            v.criados ? `${v.feitos} de ${v.criados}` : "Nenhum",
            equipesNo(x).join(", ") || "Nenhuma sprint aberta",
            x.prazo ? curto(x.prazo) : "Sem prazo",
          ],
        };
      },
      "Projetos",
    ),
    umProjeto(p),
  ];
}

function umProjeto(p: Projeto) {
  const l = evolucaoProjeto(p),
    v = preverProjeto(p),
    ts = banco.todos("tarefa").filter((t) => t.projeto === p.id && t.estado !== 2),
    meta = metaDe(l.at(-1)?.s);
  let soma = 0;
  const escopo = escopoEm(p, l),
    acumulado = l.map((x, i) => ({ nome: x.s.nome, valor: (soma += x.feitos), outra: escopo[i]! })),
    cresceu = (escopo.at(-1) || 0) - (escopo[0] || 0),
    andou = soma - (l[0]?.feitos || 0);
  return h(
    "section.nivel",
    h(
      "div.nivel-topo",
      h("h2", p.nome),
      h(
        "div.acoes",
        bt("Abrir projeto", () => ir({ v: "projeto", id: p.id }), "suave"),
        bt("Backlog", () => ir({ v: "backlog", id: p.id })),
        bt("Linha do tempo", () => ir({ v: "linha", tipo: "projeto", id: p.id })),
      ),
    ),
    h(
      "div.numeros",
      numero(
        "Cards prontos",
        `${v.feitos} de ${v.criados}`,
        faltaEscrever(v) ||
          (v.criados ? Math.round((v.feitos / v.criados) * 100) + "% dos cards" : "nenhum card ainda"),
      ),
      numero("No backlog", String(backlogDe(p.id).length), "planejados, fora das sprints"),
      numero("Tarefas fora do plano", String(ts.length), textoOrigens(ts) || "nenhuma", ts.some(atrasada)),
    ),
    v.motivos.length > 0 && h("div.faixa", h("span", h("b", "O que pesa: "), v.motivos.slice(0, 3).join(". ") + ".")),
    h(
      "div.graficos",
      tendencia(
        "Avanço do projeto",
        cresceu > 0 && l.length > 1
          ? `Desde ${l[0]!.s.nome}, o escopo cresceu ${conta(cresceu, "card", "cards")} e ${andou === 1 ? "1 ficou pronto" : andou + " ficaram prontos"}`
          : "O escopo não mudou desde a primeira sprint mostrada",
        acumulado,
        String,
        Number(p.escopo) > 0 ? { valor: v.total, nome: junta("Total previsto", v.total) } : null,
        0,
        ["Cards prontos", "Total de cards"],
      ),
      colunas(
        "Entregas por sprint",
        "Cards planejados e tarefas que apareceram no caminho",
        l.map((x) => ({ nome: x.s.nome, valor: x.feitos, extra: x.fora.filter((t) => t.estado === 1).length })),
        String,
        ["Cards", "Tarefas"],
      ),
      tendencia(
        "Horas por card",
        "Média de cada sprint",
        l.map((x) => ({ nome: x.s.nome, valor: x.tempo })),
        hs,
        { valor: meta, nome: "Meta de " + hs(meta) },
      ),
      tendencia(
        "Entregue do que foi assumido",
        "Nas sprints encerradas. Perto de 100%, a previsão é confiável",
        l.filter((x) => x.s.encerrada).map((x) => ({ nome: x.s.nome, valor: x.entrega })),
        (n) => n + "%",
        null,
        100,
      ),
    ),
    l.length > 0 &&
      tabela(
        ["Sprint", "Equipe", "Cards", "Entregue", "Horas por card", "Bugs", "Fora do plano"],
        [...l].reverse(),
        (x) => ({
          abre: () => ir({ v: "painel", tipo: "sprint", id: x.s.id }),
          valores: [
            x.s.nome,
            x.eq.nome,
            `${x.feitos} de ${x.assumidos}`,
            x.entrega == null ? "Sem cards" : x.entrega + "%" + (x.s.encerrada ? "" : " até agora"),
            hs(x.tempo),
            String(x.bugs),
            conta(x.fora.length, "tarefa", "tarefas"),
          ],
        }),
        "Sprints de " + p.nome,
      ),
  );
}
