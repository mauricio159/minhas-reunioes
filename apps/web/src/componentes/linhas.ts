import * as Regras from "@sprintos/regras";
import { atrasada, atraso, tarefas, vao } from "../consultas/agenda.ts";
import { ESTADOS, abertas, nomeMembro } from "../consultas/sprints.ts";
import { banco } from "../dados.ts";
import { bt, h } from "../nucleo/dom.ts";
import { ui } from "../nucleo/estado.ts";
import { escolher, ir } from "../nucleo/navegacao.ts";
import { conta, curto, diaHora, hora, junta, nomeDia } from "../nucleo/texto.ts";
import { abrirCard } from "../telas/card.ts";
import { adiar, mudarTarefa } from "../telas/tarefas.ts";
import { icone } from "../nucleo/icones.ts";
import type { NomeIcone } from "../nucleo/icones.ts";
import type { Card, Combinado, Origem, Reuniao, Tarefa } from "@sprintos/regras";

/** O desenho que diz o tipo antes de ler: card é um quadro azul; combinado e conversa, roxo. */
export const glifo = (nome: NomeIcone, cor: string) => h("span.glifo." + cor, icone(nome));

/** Só a tarefa tem círculo, porque só ela se conclui com um toque. */
export const botaoConcluir = (t: Tarefa) =>
  h(
    "button.marca-ok",
    {
      type: "button",
      "aria-label": (t.estado === 1 ? "Reabrir: " : "Concluir: ") + t.titulo,
      onclick: () => mudarTarefa(t, t.estado === 1 ? 0 : 1),
    },
    h("i"),
  );

const TIPO_TAREFA: Record<Origem, string> = {
  pontual: "Tarefa",
  reuniao: "Tarefa de reunião",
  sustentacao: "Sustentação",
  melhoria: "Melhoria",
};

/** Tipo em destaque e o resto da informação, na mesma linha. */
const meta = (tipo: string, info: string, ruim = false) =>
  h("small" + (ruim ? ".alerta" : ""), h("em", tipo), info && " · " + info);

export function linhaCard(c: Card) {
  const tr = Regras.bloqueado(c) && !!c.sprint;
  return h(
    "div.linha-item.eh-card",
    glifo("card", "azul"),
    h(
      "button.abre",
      { type: "button", onclick: () => abrirCard(c.id) },
      h("b", c.nome),
      meta(
        "Card",
        junta(
          tr ? "Bloqueado: " + c.bloqueios.find((b) => !b.f)?.m : ESTADOS[c.status],
          nomeMembro(c.dev),
          c.prazo > 0 && "prazo " + curto(c.prazo),
        ),
        tr,
      ),
    ),
  );
}

export function linhaTarefa(t: Tarefa, info: string, abrir?: () => void) {
  const o = Regras.origem(t);
  return h(
    "div.tarefa.linha-item.eh-tarefa" + (t.estado === 1 ? ".feita" : atrasada(t) ? ".atraso" : ""),
    botaoConcluir(t),
    h(
      "button.abre",
      { type: "button", onclick: () => (abrir ? abrir() : escolher("tarefa", t.id)) },
      h("b", t.titulo),
      meta(TIPO_TAREFA[o], info, atrasada(t)),
    ),
    atrasada(t) && bt("Adiar", () => adiar(t)),
  );
}

export function linhaCombinado(c: Combinado) {
  return h(
    "div.linha-item",
    glifo("combinado", "roxo"),
    h(
      "button.abre",
      {
        type: "button",
        onclick: () => {
          ui.membroId = c.membro;
          ir({ v: "feedback", tipo: "feedback" });
        },
      },
      h("b", c.texto),
      meta("Combinado", nomeMembro(c.membro)),
    ),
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
    "div.linha-item" + (r.fim <= Date.now() && !dia ? ".passou" : ""),
    h("span.hora", hora(r.inicio)),
    h(
      "button.abre",
      { type: "button", onclick: () => escolher("reuniao", r.id) },
      h("b", r.titulo),
      h(
        "small",
        junta(
          dia ? nomeDia(r.inicio) : "até " + hora(r.fim),
          r.tipo !== "Reunião" && r.tipo,
          vao(r) > 1 && conta(vao(r), "pessoa", "pessoas"),
          banco.um("projeto", r.projeto)?.nome,
        ),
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
    for (const c of banco.todos("combinado"))
      if (!c.estado && c.prazo >= Math.max(de, Date.now()) && c.prazo < ate) l.push([c.prazo, () => linhaCombinado(c)]);
  }
  const r: HTMLElement[] = [];
  let dia = "",
    grupo: HTMLElement | null = null;
  for (const [q, f] of l.sort((a, b) => a[0] - b[0])) {
    const d = nomeDia(q);
    if (d !== dia || !grupo) r.push(h("h3.dia", (dia = d)), (grupo = h("div.lista")));
    grupo.append(f());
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
