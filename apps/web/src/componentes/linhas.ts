import * as Regras from "@sprintos/regras";
import { atrasada, atraso, tarefas, vao } from "../consultas/agenda.ts";
import { ESTADOS, abertas, nomeMembro } from "../consultas/sprints.ts";
import { banco } from "../dados.ts";
import { bt, h } from "../nucleo/dom.ts";
import { ui } from "../nucleo/estado.ts";
import { escolher } from "../nucleo/navegacao.ts";
import { conta, curto, diaHora, hora, junta, nomeDia } from "../nucleo/texto.ts";
import { abrirCard } from "../telas/card.ts";
import { adiar, mudarTarefa } from "../telas/tarefas.ts";
import type { Card, Reuniao, Tarefa } from "@sprintos/regras";

export function linhaCard(c: Card) {
  const tr = Regras.bloqueado(c);
  return h(
    "button.cartao.eh-card" + (tr ? ".travado" : ""),
    { type: "button", onclick: () => abrirCard(c.id) },
    h("div.selos", h("span.etiqueta.tipo", "Card"), tr && h("span.etiqueta.ruim", "Bloqueado")),
    h("b", c.nome),
    h(
      "small",
      junta(
        tr ? c.bloqueios.find((b) => !b.f)?.m : ESTADOS[c.status],
        nomeMembro(c.dev),
        c.prazo > 0 && "prazo " + curto(c.prazo),
      ),
    ),
  );
}

export function linhaTarefa(t: Tarefa, info: string, abrir?: () => void) {
  const c = t.estado === 1 ? "feita" : atrasada(t) ? "atraso" : "";
  return h(
    "div.tarefa.eh-tarefa" + (c && "." + c),
    h(
      "button.marca-ok",
      {
        type: "button",
        "aria-label": (t.estado === 1 ? "Reabrir: " : "Concluir: ") + t.titulo,
        onclick: () => mudarTarefa(t, t.estado === 1 ? 0 : 1),
      },
      h("i"),
    ),
    h(
      "button.abre",
      { type: "button", onclick: () => (abrir ? abrir() : escolher("tarefa", t.id)) },
      h(
        "div.selos",
        h("span.etiqueta.tipo", junta("Tarefa", Regras.ORIGENS[Regras.origem(t)].toLowerCase())),
        atrasada(t) && h("span.etiqueta.ruim", "Atrasada"),
      ),
      h("b", t.titulo),
      h("small", info),
    ),
    atrasada(t) && bt("Adiar", () => adiar(t)),
  );
}

export const infoTarefa = (t: Tarefa, dia?: boolean) =>
  junta(
    atrasada(t)
      ? atraso(t)
      : t.estado === 2
        ? "Cancelada"
        : t.prazo
          ? dia
            ? diaHora(t.prazo)
            : hora(t.prazo)
          : "Sem prazo",
    t.responsavel,
    banco.um("projeto", t.projeto)?.nome || (t.projeto ? "" : "Avulsa"),
  );

export const linhaReuniao = (r: Reuniao, dia?: boolean) =>
  h(
    "button.cartao",
    { type: "button", onclick: () => escolher("reuniao", r.id) },
    h("b", r.titulo),
    h(
      "small",
      junta(
        dia ? diaHora(r.inicio) : hora(r.inicio) + " às " + hora(r.fim),
        r.tipo !== "Reunião" && r.tipo,
        vao(r) > 1 && conta(vao(r), "pessoa", "pessoas"),
        banco.um("projeto", r.projeto)?.nome,
      ),
    ),
  );

type Ponto = [quando: number, linha: () => HTMLElement];

/** Reuniões, tarefas e cards com prazo dentro do período, em ordem e separados por dia. */
export function porDia(de: number, ate: number, comTarefas: boolean, fora: Card[] = []) {
  const l = banco
    .todos("reuniao")
    .filter((r) => r.inicio >= de && r.inicio < ate)
    .map((r): Ponto => [r.inicio, () => linhaReuniao(r)]);
  if (comTarefas) {
    for (const t of tarefas((t) => t.estado === 0 && !atrasada(t) && t.prazo >= de && t.prazo < ate))
      l.push([t.prazo, () => linhaTarefa(t, infoTarefa(t))]);
    for (const c of banco.todos("card"))
      if (c.status !== "DONE" && c.prazo >= de && c.prazo < ate && !fora.includes(c))
        l.push([c.prazo, () => linhaCard(c)]);
  }
  const r: HTMLElement[] = [];
  let dia = "";
  for (const [q, f] of l.sort((a, b) => a[0] - b[0])) {
    const d = nomeDia(q);
    if (d !== dia) r.push(h("h3.dia", (dia = d)));
    r.push(f());
  }
  return r;
}

export const vazioPeriodo = () =>
  ui.periodo === "sprint" && !abertas().length
    ? "Nenhuma sprint aberta"
    : {
        hoje: "Nada marcado para hoje",
        amanha: "Nada marcado para amanhã",
        sete: "Nada nos próximos 7 dias",
        trinta: "Nada nos próximos 30 dias",
        sprint: "Nada até o fim da sprint",
        antes: "Nenhuma reunião nos últimos 30 dias",
      }[ui.periodo];
