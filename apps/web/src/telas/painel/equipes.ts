import * as Regras from "@sprintos/regras";
import { colunas, numero, tabela, tendencia } from "../../componentes/graficos.ts";
import { evolucaoEquipe, projetosDaEquipe } from "../../consultas/evolucao.ts";
import { compromissos, pessoaDo } from "../../consultas/pessoas.ts";
import { SITUACOES, equipe, equipes, membros, metaDe, projetoDa, sprintsDe } from "../../consultas/sprints.ts";
import { bt, h } from "../../nucleo/dom.ts";
import { ui } from "../../nucleo/estado.ts";
import { ir } from "../../nucleo/navegacao.ts";
import { conta, hs, junta, nt } from "../../nucleo/texto.ts";
import { verPessoa } from "../equipe.ts";
import type { Filho } from "../../nucleo/dom.ts";
import type { Equipe } from "@sprintos/regras";
import type { Ponto } from "../../consultas/evolucao.ts";

const media = (l: Ponto[], f: (x: Ponto) => number | null) => Regras.media(l.map(f).filter((x) => x != null));

/** Todas as equipes lado a lado, e a evolução da escolhida. */
export function painelEquipes(): Filho[] {
  const es = equipes(),
    eq = es.find((e) => e.id === ui.tela.id) || equipe()!;
  return [
    tabela(
      ["Equipe", "Pessoas", "Projetos", "Sprints abertas", "Entrega o assumido", "Horas por card"],
      es,
      (e) => {
        const l = evolucaoEquipe(e, 4).filter((x) => x.s.encerrada),
          entrega = media(l, (x) => x.entrega);
        return {
          atual: e.id === eq.id,
          abre: () => {
            ui.equipeId = e.id;
            ui.sprintId = "";
            ir({ v: "painel", tipo: "equipes", id: e.id });
          },
          valores: [
            e.nome,
            String(membros(e).filter((m) => m.status !== "INATIVO").length),
            projetosDaEquipe(e)
              .filter((p) => !p.fim)
              .map((p) => p.nome)
              .join(", ") || "Nenhum",
            sprintsDe(e)
              .filter((s) => !s.encerrada)
              .map((s) => s.nome)
              .join(", ") || "Nenhuma",
            entrega == null ? "Sem histórico" : Math.round(entrega) + "%",
            hs(media(l, (x) => x.tempo)),
          ],
        };
      },
      "Equipes",
    ),
    umaEquipe(eq),
  ];
}

function umaEquipe(eq: Equipe) {
  const l = evolucaoEquipe(eq),
    fechadas = l.filter((x) => x.s.encerrada),
    meta = metaDe(l.at(-1)?.s),
    entrega = media(fechadas.slice(-3), (x) => x.entrega),
    ms = membros(eq).filter((m) => m.status !== "INATIVO"),
    fora = l.reduce((a, x) => a + x.fora.length, 0),
    cards = l.reduce((a, x) => a + x.assumidos, 0);
  return h(
    "section.nivel",
    h(
      "div.nivel-topo",
      h("h2", eq.nome),
      h(
        "div.acoes",
        bt("Pessoas e ausências", () => ir({ v: "equipe" }), "suave"),
        bt("Board", () => ir({ v: "board" })),
      ),
    ),
    h(
      "div.numeros",
      numero(
        "Entrega o que assume",
        entrega == null ? "Sem histórico" : Math.round(entrega) + "%",
        fechadas.length
          ? "média das últimas " + conta(Math.min(3, fechadas.length), "sprint", "sprints")
          : "aparece ao concluir a primeira sprint",
        entrega != null && entrega < 70,
      ),
      numero("Horas por card", hs(media(fechadas.slice(-3), (x) => x.tempo)), "meta de " + hs(meta)),
      numero(
        "Fora do plano",
        cards + fora ? Math.round((fora / (cards + fora)) * 100) + "%" : "Sem dados",
        conta(fora, "tarefa apareceu", "tarefas apareceram") + " durante as sprints",
      ),
    ),
    h(
      "div.graficos",
      tendencia(
        "Entregue do que foi assumido",
        "Nas sprints encerradas",
        fechadas.map((x) => ({ nome: x.s.nome, valor: x.entrega })),
        (n) => n + "%",
        null,
        100,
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
        "Nota média",
        "De 4 a 10, pelo tempo dos cards",
        l.map((x) => ({ nome: x.s.nome, valor: x.nota })),
        nt,
        null,
        10,
      ),
    ),
    h("h3.sub", "Quem está onde"),
    tabela(
      ["Pessoa", "Papel", "Horas por dia", "Sprints abertas"],
      ms,
      (m) => {
        const p = pessoaDo(m.id),
          c = p ? compromissos(p) : [],
          soma = c.reduce((a, x) => a + x.h, 0);
        return {
          abre: () => verPessoa(m.id),
          valores: [
            m.nome,
            junta(m.papel === "QA" ? "QA" : "Dev", m.status !== "ATIVO" && SITUACOES[m.status]),
            soma > Regras.JORNADA ? h("span.etiqueta.ruim", hs(soma) + ", acima de 8 h") : soma ? hs(soma) : "Livre",
            c.map((x) => `${hs(x.h)} em ${junta(projetoDa(x.s)?.nome || x.eq.nome, x.s.nome)}`).join(", ") || "Nenhuma",
          ],
        };
      },
      "Alocação das pessoas",
    ),
    fechadas.some((x) => x.s.ref) && [
      h("h3.sub", "Combinado no início e o que aconteceu"),
      tabela(
        ["Sprint", "Projeto", "Horas livres", "Seguro", "Assumido", "Entregue"],
        fechadas.filter((x) => x.s.ref).reverse(),
        (x) => ({
          abre: () => ir({ v: "painel", tipo: "sprint", id: x.s.id }),
          valores: [
            x.s.nome,
            projetoDa(x.s)?.nome || "Sem projeto",
            hs(x.s.ref!.livre),
            "até " + x.s.ref!.seguro,
            String(x.assumidos),
            String(x.feitos),
          ],
        }),
        "Referências das sprints",
      ),
    ],
  );
}
