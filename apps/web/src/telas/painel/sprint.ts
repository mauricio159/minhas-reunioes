import { grafico, selo, topo } from "../../componentes/basicos.ts";
import { numero, tendencia } from "../../componentes/graficos.ts";
import { abrirCaptura } from "../../componentes/captura.ts";
import { glifo, linhaTarefa } from "../../componentes/linhas.ts";
import { blocoPrevisao, telaGargalos } from "../../componentes/previsao.ts";
import { quem } from "../../consultas/agenda.ts";
import { evolucaoEquipe, textoOrigens } from "../../consultas/evolucao.ts";
import { horasNa } from "../../consultas/pessoas.ts";
import { prever } from "../../consultas/previsao.ts";
import {
  SITUACOES,
  equipe,
  irSprint,
  notaMembro,
  novato,
  numeros,
  projetoDa,
  sprintAtual,
  sprintsDe,
} from "../../consultas/sprints.ts";
import { primeirosPassos } from "../../componentes/primeiros-passos.ts";
import { banco } from "../../dados.ts";
import { bt, h } from "../../nucleo/dom.ts";
import { ui } from "../../nucleo/estado.ts";
import { ir } from "../../nucleo/navegacao.ts";
import { conta, dataCurta, diaHora, hs, junta, nt } from "../../nucleo/texto.ts";
import { editarEquipe, verPessoa } from "../equipe.ts";
import { blocoRetro, objetivo } from "../retro.ts";
import { concluir, editarSprint } from "../sprint.ts";
import type { Card, Equipe, Membro, Reuniao, Sprint, Tarefa } from "@sprintos/regras";
import type { Numeros } from "../../consultas/sprints.ts";

export const semEquipe = () => [
  topo(
    "Sprint",
    "Cada equipe tem as próprias sprints, a capacidade e o painel.",
    bt("Criar equipe", () => editarEquipe(null)),
  ),
  primeirosPassos(true),
];

export const semSprint = (titulo: string, eq: Equipe) => [
  topo(
    titulo,
    eq.nome,
    bt("Criar sprint", () => editarSprint(null, eq)),
  ),
  primeirosPassos(true) || h("p.suave", "Nenhuma sprint aberta nesta equipe."),
];

/** O que mais acontece na sprint, além dos cards. */
export function dentroDaSprint(s: Sprint, n: Numeros) {
  const agora = Date.now(),
    vem = n.reunioes.filter((r) => r.fim > agora),
    foi = n.reunioes.filter((r) => r.fim <= agora).reverse(),
    abre = (r: Reuniao) => {
      ui.periodo = r.fim > agora ? "sprint" : "antes";
      ir({ v: "reunioes" }, { tipo: "reuniao", id: r.id });
    };
  const linha = (r: Reuniao) =>
    h(
      "div.linha-item",
      glifo("reuniao", "neutro"),
      h(
        "button.abre",
        { type: "button", onclick: () => abre(r) },
        h("b", r.titulo),
        h("small", junta(diaHora(r.inicio), r.tipo !== "Reunião" && r.tipo)),
      ),
    );
  const abreT = (t: Tarefa) =>
      ir(t.projeto ? { v: "projeto", id: t.projeto } : { v: "avulsas" }, { tipo: "tarefa", id: t.id }),
    ts = n.tarefas,
    ok = ts.filter((t) => t.estado === 1);
  return h(
    "div.dupla.topo-igual",
    h(
      "section",
      h("h2.sec", "Reuniões"),
      vem.length > 0 && h("div.lista", vem.slice(0, 4).map(linha)),
      !n.reunioes.length && h("p.suave", "Nenhuma reunião nesta sprint"),
      vem.length + foi.length > Math.min(4, vem.length) &&
        h(
          "details",
          h("summary", "Ver todas, " + n.reunioes.length),
          h("div.lista", [...vem.slice(4), ...foi].map(linha)),
        ),
    ),
    h(
      "section",
      h(
        "div.sec-acao",
        h("h2.sec", junta("Tarefas fora do plano", ts.length > 0 && ok.length + " de " + ts.length)),
        !s.encerrada &&
          bt("Nova tarefa", () => abrirCaptura({ tipo: "tarefa", projeto: s.projeto, sprint: s }), "suave"),
      ),
      ts.length > 0 &&
        h(
          "div.lista",
          ts
            .filter((t) => t.estado === 0)
            .map((t) => linhaTarefa(t, junta(quem(t), t.prazo ? diaHora(t.prazo) : "Sem prazo"), () => abreT(t))),
          ok.map((t) => linhaTarefa(t, quem(t), () => abreT(t))),
        ),
      !ts.length &&
        h(
          "p.suave",
          s.projeto
            ? "Sustentação, ações pontuais e o que sai das reuniões aparecem aqui, separados dos cards planejados."
            : "Ligue a sprint a um projeto para ver as tarefas dele aqui.",
        ),
    ),
  );
}

export function painelSprint() {
  const eq = equipe();
  if (!eq) return semEquipe();
  const s = banco.um("sprint", ui.tela.id) || sprintAtual(eq);
  if (!s)
    return [
      h(
        "div.nivel-topo",
        h("h2", eq.nome),
        h(
          "div.acoes",
          bt("Criar sprint", () => editarSprint(null, eq)),
        ),
      ),
      primeirosPassos(true) || h("p.suave", "Nenhuma sprint aberta nesta equipe."),
    ];
  const n = numeros(s, eq),
    hist = sprintsDe(eq)
      .filter((x) => x.encerrada && x.id !== s.id && x.inicio <= s.inicio)
      .slice(-5);
  const tile = (nome: string, valor: string, info: string, cor = "") => numero(nome, valor, info, cor === "ruim");
  const pv = !s.encerrada && prever(s, eq, n);
  const por = (m: Membro) => n.cs.filter((c) => c.dev === m.id),
    feitos = (m: Membro) => por(m).filter((c) => c.status === "DONE" && n.t(c).conta > 0),
    soma = (m: Membro) => feitos(m).reduce((a, c) => a + n.t(c).conta, 0);
  const devs = n.ms.filter((m) => m.papel === "DEV" && (m.status !== "INATIVO" || por(m).length)),
    qas = n.ms.filter((m) => m.papel === "QA" && m.status !== "INATIVO");
  const bugs = (l: Card[]) => l.reduce((a, c) => a + (c.retrabalhos?.length || 0), 0);
  const projeto = projetoDa(s),
    cs = sprintsDe(eq),
    juntas = s.encerrada
      ? []
      : cs.filter((x) => !x.encerrada && x.id !== s.id && x.inicio <= s.fim && x.fim >= s.inicio);
  // O que não ficou pronto foi para outra sprint, mas fazia parte desta.
  const previstos = n.cs.length + (s.encerrada ? s.levou || 0 : 0);
  return [
    h(
      "div.nivel-topo",
      h(
        "div",
        h("h2", junta(projeto?.nome, s.nome)),
        h(
          "p.suave",
          junta(
            eq.nome,
            dataCurta(s.inicio) + " a " + dataCurta(s.fim),
            s.encerrada ? "encerrada" : conta(n.faltam, "dia útil restante", "dias úteis restantes"),
          ),
        ),
      ),
      h(
        "div.acoes",
        cs.length > 1 &&
          h(
            "select.curto",
            { "aria-label": "Sprint", onchange: (e) => irSprint(cs.find((x) => x.id === e.target.value) ?? s) },
            [...cs]
              .reverse()
              .map((x) =>
                h(
                  "option",
                  { value: x.id, selected: x.id === s.id },
                  junta(x.nome, x.projeto !== s.projeto && (projetoDa(x)?.nome || "sem projeto")),
                ),
              ),
          ),
        projeto && bt("Projeto", () => ir({ v: "projeto", id: projeto.id })),
        bt("Linha do tempo", () => ir({ v: "linha", tipo: "sprint", id: s.id }), "suave"),
        bt("Editar", () => editarSprint(s, eq)),
        s.encerrada ? null : bt("Concluir sprint", () => concluir(s, eq), "escuro"),
      ),
    ),
    objetivo(s),
    juntas.length > 0 &&
      h(
        "div.faixa",
        "Esta equipe também está em " +
          juntas.map((x) => junta(projetoDa(x)?.nome, x.nome)).join(", ") +
          (s.time?.length
            ? ". A capacidade abaixo usa só as horas alocadas nesta sprint."
            : ". Aloque o time em Editar para dividir as horas entre elas."),
      ),
    n.travados.length > 0 &&
      h(
        "div.faixa.ruim",
        conta(n.travados.length, "card bloqueado", "cards bloqueados") +
          ": " +
          n.travados.map((c) => c.nome).join(", "),
        bt("Ver no board", () => ir({ v: "board" })),
      ),
    pv &&
      blocoPrevisao(
        pv,
        `A sprint acaba em ${dataCurta(s.fim)}`,
        s.ip
          ? "Iteração de IP: sem novos compromissos"
          : `${conta(n.cs.length, "card", "cards")} na sprint. Seguro até ${pv.seguro}, limite ${pv.limite}`,
        s.ref
          ? `No início: ${hs(s.ref.livre)} livres, seguro até ${s.ref.seguro}`
          : pv.hist.n
            ? "Pela média de " + conta(pv.hist.n, "sprint encerrada", "sprints encerradas")
            : "Ainda sem horas medidas em sprint encerrada: usa a meta",
      ),
    h(
      "div.numeros",
      tile(
        "Cards prontos",
        n.prontos.length + " de " + previstos,
        s.encerrada && s.levou
          ? conta(s.levou, "seguiu para depois", "seguiram para depois")
          : `${previstos ? Math.round((n.prontos.length / previstos) * 100) : 0}% feito em ${Math.round(n.passou * 100)}% do tempo`,
      ),
      tile(
        "Capacidade",
        hs(n.cap.livre),
        junta(
          n.cap.reunioes > 0 && "menos " + hs(n.cap.reunioes) + " de reunião",
          n.cap.ausencias > 0 && "menos " + hs(n.cap.ausencias) + " de ausência",
        ) || "sem reuniões nem ausências",
      ),
      tile(
        "Tempo por card",
        n.real == null ? "Sem dados" : hs(n.real),
        "meta de " + hs(n.meta),
        (n.real ?? 0) > n.meta * 1.5 ? "ruim" : "",
      ),
      tile(
        "Fila de QA",
        String(n.filaQa.length),
        n.cs.length ? Math.round((n.filaQa.length / n.cs.length) * 100) + "% dos cards" : "nenhum card",
        n.cs.length && n.filaQa.length / n.cs.length > 0.3 ? "ruim" : "",
      ),
      tile("Espera de PR ou deploy", n.pr == null ? "Sem dados" : hs(n.pr), "média depois do QA"),
      tile(
        "Fora do plano",
        conta(n.tarefas.length, "tarefa", "tarefas"),
        textoOrigens(n.tarefas) || "nada apareceu no caminho",
      ),
    ),
    telaGargalos(n, eq, hist[hist.length - 1]),
    blocoRetro(s, eq),
    dentroDaSprint(s, n),
    h(
      "section",
      h("h2.sec", "Desenvolvedores"),
      devs.length
        ? h(
            "div.grade",
            devs.map((m) => {
              const ativo = por(m).find((c) => c.status === "DOING"),
                nota = notaMembro(por(m), eq, n.meta);
              return h(
                "button.cartao",
                {
                  type: "button",
                  onclick: () => verPessoa(m.id),
                },
                h(
                  "b",
                  m.nome,
                  " ",
                  novato(m) && selo("Novato"),
                  " ",
                  m.status !== "ATIVO" && selo(SITUACOES[m.status]),
                ),
                h(
                  "small",
                  !horasNa(s, m, eq)
                    ? "Fora da capacidade"
                    : ativo
                      ? junta(ativo.nome, hs(n.t(ativo).conta) + " até agora")
                      : `Sem card em andamento, ${hs(horasNa(s, m, eq))} por dia`,
                ),
                h(
                  "div.trio",
                  h("span", h("b", nota == null ? "Sem" : nt(nota)), "nota"),
                  h("span", h("b", hs(soma(m))), "nos prontos"),
                  h("span", h("b", String(bugs(por(m)))), "bugs"),
                ),
              );
            }),
          )
        : h("p.suave", "Cadastre os desenvolvedores em Equipe."),
    ),
    qas.length > 0 &&
      h(
        "section",
        h("h2.sec", "Qualidade"),
        h(
          "div.grade",
          qas.map((m) => {
            const l = n.cs.filter((c) => c.qa === m.id),
              at = l.filter((c) => c.status === "REVIEW"),
              ok = l.filter((c) => c.qaFim && c.status !== "REVIEW");
            return h(
              "button.cartao",
              {
                type: "button",
                onclick: () => verPessoa(m.id),
              },
              h("b", m.nome, " ", novato(m) && selo("Novato"), " ", m.status !== "ATIVO" && selo(SITUACOES[m.status])),
              h("small", at[0] ? junta(at[0].nome, hs(n.t(at[0]).qa) + " em teste") : "Fila limpa"),
              h(
                "div.trio",
                h("span", h("b", String(ok.length)), "testados"),
                h("span", h("b", String(at.length)), "na fila"),
                h("span", h("b", String(bugs(l))), "bugs barrados"),
              ),
            );
          }),
        ),
      ),
    h(
      "div.graficos",
      tendencia(
        "Horas por card",
        "Desenvolvimento e retrabalho, nas últimas sprints da equipe",
        evolucaoEquipe(eq, 6).map((x) => ({ nome: x.s.nome, valor: x.tempo })),
        hs,
        { valor: n.meta, nome: "Meta de " + hs(n.meta) },
      ),
      grafico(
        "Horas produzidas por dev",
        "Cards prontos nesta sprint",
        devs.map((m) => [m.nome, soma(m)]),
        hs,
      ),
      grafico(
        "Média de horas por card, por dev",
        "A linha marca a meta",
        devs.map((m) => [m.nome, feitos(m).length ? soma(m) / feitos(m).length : null]),
        hs,
        n.meta,
      ),
      grafico(
        "Bugs por dev",
        "Retrabalhos registrados nos cards",
        devs.map((m) => [m.nome, bugs(por(m))]),
        String,
      ),
    ),
    h(
      "details.ajuda",
      h("summary", "Como os números são calculados"),
      h(
        "ul",
        [
          "Horas contam só dias úteis, dentro da jornada da equipe, sem o almoço e os feriados.",
          "Tempo do card, que gera a nota: desenvolvimento até o QA mais retrabalho. QA, bloqueio e espera de PR ficam de fora.",
          "Nota: 10 até a meta, 7 até uma vez e meia a meta, 4 acima disso. Card sem tempo registrado não recebe nota.",
          "Capacidade: devs ativos, dias úteis e horas por dia, menos ausências e reuniões da equipe em que cada um está.",
          "Só entram as reuniões que estão no site: as da sua agenda e as que você registrar.",
          "Toda estimativa usa no máximo 8 h por dia e 40 h por semana. Hora extra entra no custo do card, nunca na capacidade.",
          "Previsão: a primeira data supõe todo card no tempo médio; a segunda usa o custo real das três últimas sprints. Se sobrou card, conta toda a capacidade gasta por card entregue, até o dobro da média; se a equipe fechou tudo, a média com 15% de folga.",
          "Seguro: as duas datas cabem no prazo e nada está bloqueado. Atenção: só a primeira cabe, ou há bloqueio. Em risco: nem a primeira cabe.",
          "Compromisso seguro: o que a equipe já provou entregar com essas horas. Limite: todos os cards no tempo médio, sem nenhuma parada. Passar disso não é impedido, só aumenta o risco.",
          "Card com estimativa usa a dele; tarefa só pesa quando tem horas previstas e é de um dev da equipe.",
        ].map((x) => h("li", x)),
      ),
    ),
  ];
}
