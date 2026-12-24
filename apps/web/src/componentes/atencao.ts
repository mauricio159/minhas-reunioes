import { resolver } from "./combinados.ts";
import { botaoConcluir, glifo } from "./linhas.ts";
import { banco } from "../dados.ts";
import { bt, h } from "../nucleo/dom.ts";
import { ui } from "../nucleo/estado.ts";
import { escolher, ir } from "../nucleo/navegacao.ts";
import { irSprint } from "../consultas/sprints.ts";
import { abrirCard } from "../telas/card.ts";
import { editarRetro } from "../telas/retro.ts";
import { concluir } from "../telas/sprint.ts";
import { adiar } from "../telas/tarefas.ts";
import type { Pendencia } from "../consultas/atencao.ts";
import type { NomeIcone } from "../nucleo/icones.ts";

/** Cada situação com a decisão mais provável já no botão. Tocar no texto abre o detalhe. */
export function linhaPendencia(p: Pendencia) {
  const linha = (g: HTMLElement, abrir: () => void, ...acoes: (HTMLElement | false)[]) =>
      h(
        "div.linha-item" + (p.tipo === "tarefa" ? ".eh-tarefa" : ""),
        g,
        h("button.abre", { type: "button", onclick: abrir }, h("b", p.titulo), h("small.alerta", p.motivo)),
        acoes,
      ),
    ic = (n: NomeIcone, cor: string) => glifo(n, cor);
  if (p.tipo === "tarefa")
    return linha(
      botaoConcluir(p.tarefa),
      () => escolher("tarefa", p.tarefa.id),
      bt("Adiar", () => adiar(p.tarefa)),
    );
  if (p.tipo === "combinado") {
    const c = p.combinado;
    return linha(
      ic("combinado", "roxo"),
      () => {
        ui.membroId = c.membro;
        ir({ v: "feedback", tipo: "feedback" });
      },
      bt("Cumprido", () => resolver(c, 1)),
    );
  }
  if (p.tipo === "card")
    return linha(
      ic("card", "azul"),
      () => abrirCard(p.card.id),
      bt("Abrir", () => abrirCard(p.card.id)),
    );
  const s = p.sprint,
    eq = banco.um("equipe", s.equipe)!;
  if (p.tipo === "excesso") {
    const ver = () => {
      ui.filtroDev = p.dev;
      irSprint(s, "board");
    };
    return linha(ic("equipe", "neutro"), ver, bt("Ver cards", ver));
  }
  if (p.tipo === "retro")
    return linha(
      ic("retro", "neutro"),
      () => irSprint(s),
      bt("Fazer", () => editarRetro(s)),
    );
  return linha(
    ic("board", "neutro"),
    () => irSprint(s),
    bt("Concluir", () => concluir(s, eq)),
  );
}
