import { ui } from "../nucleo/estado.ts";
import { abas, topo } from "../componentes/basicos.ts";
import { abrirCaptura } from "../componentes/captura.ts";
import { painel } from "../componentes/detalhe.ts";
import { blocoPrevisao, resumoSprint } from "../componentes/previsao.ts";
import { atrasada } from "../consultas/agenda.ts";
import { faltaEscrever, preverProjeto } from "../consultas/previsao.ts";
import { ligarAoProjeto } from "../consultas/projetos.ts";
import { banco } from "../dados.ts";
import { avisar, confirmar, dialogo } from "../nucleo/avisos.ts";
import { $, bt, h } from "../nucleo/dom.ts";
import { desenhar, escolher, ir } from "../nucleo/navegacao.ts";
import { conta, curto, deData, diaHora, junta, longo, paraCampo } from "../nucleo/texto.ts";
import { item, montar } from "./linha-do-tempo.ts";
import { pdf } from "./pdf.ts";
import { editarReuniao } from "./reunioes.ts";
import { planoDoPi } from "./safe/index.ts";
import { sprintNoProjeto } from "./sprint.ts";
import type { Filho } from "../nucleo/dom.ts";
import type { Projeto, Tarefa } from "@sprintos/regras";

export function editarProjeto(p: Projeto | null) {
  dialogo(
    p ? "Editar projeto" : "Novo projeto",
    [
      h("label", "Nome", h("input", { name: "nome", required: true, maxlength: 200, value: p?.nome || "" })),
      h("label", "Objetivo", h("textarea", { name: "descricao", rows: 3, value: p?.descricao || "" })),
      h(
        "div.dupla",
        h(
          "label",
          "Início",
          h("input", { type: "date", name: "inicio", value: paraCampo(p ? p.inicio : Date.now()).slice(0, 10) }),
        ),
        h("label", "Entrega", h("input", { type: "date", name: "prazo", value: paraCampo(p?.prazo).slice(0, 10) })),
        h(
          "label",
          "Modelo",
          h(
            "select",
            { name: "modelo" },
            [
              ["", "Projeto com sprints"],
              ["safe", "SAFe: um PI, de 8 a 12 semanas"],
            ].map(([v, n]) => h("option", { value: v, selected: (p?.modelo || "") === v }, n)),
          ),
        ),
        h(
          "label",
          "Total de cards previsto (opcional)",
          h("input", {
            type: "number",
            name: "escopo",
            min: 0,
            max: 9999,
            placeholder: "Melhora a previsão de entrega",
            value: p?.escopo || "",
          }),
        ),
      ),
    ],
    p ? "Salvar" : "Criar projeto",
    (d) => {
      const x = {
        nome: d.get("nome").trim(),
        descricao: d.get("descricao").trim(),
        inicio: deData(d.get("inicio"), "00:00"),
        prazo: deData(d.get("prazo"), "18:00"),
        modelo: d.get("modelo") as Projeto["modelo"],
        escopo: Math.max(0, Math.round(Number(d.get("escopo")) || 0)),
      };
      if (!x.nome) return false;
      if (x.prazo && x.inicio && x.prazo < x.inicio) {
        avisar("A entrega está antes do início");
        return false;
      }
      const n = banco.gravar("projeto", p ? { id: p.id, ...x } : { fim: 0, ...x });
      if (p) desenhar();
      else ir({ v: "projeto", id: n.id });
    },
    p &&
      ((fechar) => [
        bt(
          p.fim ? "Reabrir projeto" : "Concluir projeto",
          () => {
            banco.gravar("projeto", { id: p.id, fim: p.fim ? 0 : Date.now() });
            fechar();
            desenhar();
          },
          "suave",
        ),
        bt(
          "Apagar",
          () => {
            fechar();
            confirmar(
              "Apagar este projeto?",
              "As reuniões, anotações e tarefas continuam, sem projeto.",
              "Apagar",
              () => {
                banco.apagar("projeto", p.id);
                ir({ v: "agenda" });
              },
            );
          },
          "alerta",
        ),
      ]),
  );
}

export function telaProjeto(p: Projeto) {
  const ts = banco.todos("tarefa").filter((t) => t.projeto === p.id && t.estado !== 2),
    ok = ts.filter((t) => t.estado === 1).length,
    at = ts.filter(atrasada).length,
    pv = preverProjeto(p),
    safe = p.modelo === "safe";
  return [
    topo(
      p.nome,
      junta(
        p.fim ? "Concluído em " + longo(p.fim) : p.prazo ? longo(p.inicio) + " a " + longo(p.prazo) : "Sem prazo",
        ts.length ? ok + " de " + conta(ts.length, "tarefa pronta", "tarefas prontas") : "Sem tarefas",
        at > 0 && conta(at, "atrasada", "atrasadas"),
      ),
      bt("Editar", () => editarProjeto(p)),
      bt("Reunião", () => incluirReuniao(p)),
      bt("Backlog", () => ir({ v: "backlog", id: p.id })),
      bt("Anotação", () => {
        const n = banco.gravar("nota", { projeto: p.id, reuniao: null, texto: "" });
        escolher("nota", n.id);
        $(".painel textarea")?.focus();
      }),
      bt("Gerar PDF", () => pdf(p), "escuro"),
      bt("Registrar", () => abrirCaptura({ projeto: p.id }), "azul"),
    ),
    !p.fim &&
      (!pv.vazia || pv.motivos.length > 0) &&
      blocoPrevisao(
        pv,
        p.prazo ? "Entrega combinada para " + curto(p.prazo) : "Defina a entrega para ver se está seguro",
        !pv.vazia &&
          junta(
            pv.criados ? `${pv.feitos} de ${conta(pv.criados, "card pronto", "cards prontos")}` : "Nenhum card ainda",
            faltaEscrever(pv),
          ),
        pv.n
          ? "Pela média de " + conta(pv.n, "sprint encerrada", "sprints encerradas")
          : "Ainda sem horas medidas em sprint encerrada: usa a meta",
        "Andamento",
      ),
    safe &&
      abas(
        [
          ["", "Andamento"],
          ["pi", "Planejamento do PI"],
        ],
        ui.tela.tipo || "",
        (v) => ir({ v: "projeto", id: p.id, tipo: v }),
        "Parte do projeto",
      ),
    ...(safe && ui.tela.tipo === "pi" ? planoDoPi(p) : andamento(p, ts, ok)),
  ];
}

/** Tarefas, sprints e linha do tempo do projeto. */
function andamento(p: Projeto, ts: Tarefa[], ok: number): Filho[] {
  const safe = p.modelo === "safe";
  return [
    ts.length > 0 &&
      ts.length <= 24 &&
      h(
        "div.progresso",
        { role: "img", "aria-label": ok + " de " + ts.length + " tarefas prontas" },
        ts.map((_, i) => h("i" + (i < ok ? ".s" : ""))),
      ),
    h(
      "section",
      h("h2.sec", safe ? "Iterações" : "Sprints"),
      h(
        "div.grade",
        banco
          .todos("sprint")
          .filter((s) => s.projeto === p.id && banco.um("equipe", s.equipe))
          .sort((a, b) => b.inicio.localeCompare(a.inicio))
          .map((s) => resumoSprint(s, true)),
      ),
      h(
        "div.acoes",
        { style: "margin-top:10px" },
        bt(safe ? "Criar iteração" : "Criar sprint", () => sprintNoProjeto(p), "suave"),
      ),
    ),
    h("section", h("h2.sec", "Linha do tempo"), h("div.linha", montar(p).map(item))),
    painel(),
  ];
}

export function incluirReuniao(p: Projeto) {
  const l = banco
    .todos("reuniao")
    .filter((r) => r.projeto !== p.id)
    .sort((a, b) => b.inicio - a.inicio);
  if (!l.length) return editarReuniao(null, { projeto: p.id });
  dialogo(
    "Reunião do projeto",
    h(
      "label",
      "Escolha",
      h(
        "select",
        { name: "r" },
        l.map((r) => h("option", { value: r.id }, diaHora(r.inicio) + " - " + r.titulo)),
      ),
    ),
    "Adicionar",
    (d) => {
      const id = d.get("r");
      ligarAoProjeto(id, p.id);
      escolher("reuniao", id);
    },
    (fechar) =>
      bt(
        "Registrar outra",
        () => {
          fechar();
          editarReuniao(null, { projeto: p.id });
        },
        "suave",
      ),
  );
}
