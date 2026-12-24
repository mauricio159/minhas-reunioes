import { escolhaTema } from "./componentes/basicos.ts";
import { porData } from "./consultas/agenda.ts";
import { abertas, cardsDe, equipe, equipes, nomeSprint, sprintAtual } from "./consultas/sprints.ts";
import { banco, nuvem } from "./dados.ts";
import { $, bt, h } from "./nucleo/dom.ts";
import { ui } from "./nucleo/estado.ts";
import { desenhar, ir } from "./nucleo/navegacao.ts";
import { dias, hora, junta } from "./nucleo/texto.ts";
import { renovar, sair } from "./sessao.ts";
import { telaAgenda } from "./telas/agenda.ts";
import { telaBacklog } from "./telas/backlog.ts";
import { telaBoard } from "./telas/board.ts";
import { telaContas } from "./telas/contas.ts";
import { copia } from "./telas/copia.ts";
import { telaEquipe } from "./telas/equipe.ts";
import { telaLinha } from "./telas/linha-do-tempo.ts";
import { telaPainel } from "./telas/painel/index.ts";
import { telaPessoa } from "./telas/pessoa/index.ts";
import { editarProjeto, telaProjeto } from "./telas/projeto.ts";
import { telaReunioes } from "./telas/reunioes.ts";
import { telaAvulsas } from "./telas/tarefas.ts";
import { entrada } from "./telas/entrada.ts";
import type { Filho } from "./nucleo/dom.ts";
import type { NomeTela } from "./nucleo/estado.ts";

/** Se está tudo salvo, em uma frase. */
export function situacao() {
  if (nuvem.demo) return "Demonstração: nada é salvo";
  if (banco.sujo || nuvem.ocupado) return "Salvando";
  return nuvem.em ? "Salvo no seu Google Drive às " + hora(nuvem.em) : "Carregando";
}

const TELAS: Record<Exclude<NomeTela, "projeto">, () => Filho> = {
  agenda: telaAgenda,
  reunioes: telaReunioes,
  linha: telaLinha,
  avulsas: telaAvulsas,
  contas: telaContas,
  painel: telaPainel,
  board: telaBoard,
  backlog: telaBacklog,
  equipe: telaEquipe,
  feedback: telaPessoa,
};

/** O menu e a tela aberta. Refaz tudo: simples, e rápido o bastante. */
export function pintarTela() {
  if (!nuvem.ligado && !nuvem.demo) return entrada();
  if (ui.tela.v === "projeto" && !banco.um("projeto", ui.tela.id)) {
    ui.tela = { v: "agenda" };
    ui.sel = null;
  }
  const p = ui.tela.v === "projeto" && banco.um("projeto", ui.tela.id),
    ab = banco.todos("tarefa").filter((t) => t.estado === 0);
  const nav = (nome: string, v: NomeTela, n = 0) =>
    h(
      "button",
      { type: "button", "aria-current": ui.tela.v === v && "page", onclick: () => ir({ v }) },
      nome,
      n > 0 && h("b", String(n)),
    );
  const ps = banco.todos("projeto").sort((a, b) => Number(!!a.fim) - Number(!!b.fim) || porData("prazo")(a, b)),
    es = equipes(),
    s = sprintAtual();
  const opcoes = [
    ...abertas().map((x): [string, string] => [x.id, nomeSprint(x)]),
    ...es.filter((e) => !sprintAtual(e)).map((e): [string, string] => [e.id, junta(e.nome, "sem sprint aberta")]),
  ];
  const y = scrollY;
  $("#app")?.replaceChildren(
    h(
      "div",
      { id: "casca" },
      h(
        "nav",
        { "aria-label": "Principal" },
        h("div.marca", "SprintOS"),
        nav("Agenda", "agenda", ab.filter((t) => t.prazo && dias(Date.now(), t.prazo) <= 0).length),
        nav("Reuniões", "reunioes"),
        nav("Linha do tempo", "linha"),
        nav("Tarefas", "avulsas", ab.length),
        nav("Painel", "painel"),
        h("h2", "Sprint"),
        opcoes.length > 1 &&
          h(
            "select",
            {
              "aria-label": "Sprint em uso",
              onchange: (e) => {
                const x = banco.um("sprint", e.target.value);
                ui.equipeId = x ? x.equipe : e.target.value;
                ui.sprintId = x ? x.id : "";
                ui.membroId = "";
                if (["painel", "feedback"].includes(ui.tela.v)) ui.tela = { v: ui.tela.v, tipo: ui.tela.tipo };
                desenhar();
              },
            },
            opcoes.map(([v, n]) => h("option", { value: v, selected: v === (s?.id || equipe()?.id) }, n)),
          ),
        nav("Backlog", "backlog", banco.todos("card").filter((c) => !c.sprint && c.status !== "DONE").length),
        nav("Board", "board", s ? cardsDe(s.id).filter((c) => c.status !== "DONE").length : 0),
        nav("Equipe", "equipe"),
        nav("Pessoas e feedback", "feedback"),
        h("h2", "Projetos"),
        ps.map((x) =>
          h(
            "button",
            {
              type: "button",
              "aria-current": p && p.id === x.id && "page",
              onclick: () => ir({ v: "projeto", id: x.id }),
            },
            x.nome,
            x.fim > 0 && h("span.suave.selo", "Concluído"),
          ),
        ),
        h("button.criar", { type: "button", onclick: () => editarProjeto(null) }, "Criar projeto"),
        h("h2", "Ajustes"),
        nav("Contas de e-mail", "contas"),
        escolhaTema(),
        h("button", { type: "button", onclick: copia }, "Cópia de segurança"),
        h(
          "div.pe",
          h("div", { id: "situacao" }, situacao()),
          h("button", { type: "button", onclick: sair }, nuvem.demo ? "Sair da demonstração" : "Sair"),
        ),
      ),
      h("main", faixa(), p ? telaProjeto(p) : ui.tela.v !== "projeto" && TELAS[ui.tela.v]()),
    ),
  );
  scrollTo(0, y);
}

/** Aviso no topo quando o acesso venceu ou o Drive não respondeu. */
function faixa() {
  if (nuvem.precisa)
    return h(
      "div.faixa",
      "O acesso ao Google dura 1 hora. Entre de novo para continuar salvando.",
      bt("Continuar", renovar, "azul"),
    );
  if (nuvem.erro)
    return h(
      "div.faixa.ruim",
      { role: "alert" },
      nuvem.erro,
      bt("Tentar agora", () => nuvem.sincronizar()),
    );
  return null;
}
