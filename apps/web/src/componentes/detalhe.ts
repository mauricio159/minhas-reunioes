import * as Regras from "@sprintos/regras";
import { blocoNota } from "./anotacoes.ts";
import { linhaCard, linhaTarefa } from "./linhas.ts";
import { atrasada, atraso, entrega, notas, quem, tarefas, vao } from "../consultas/agenda.ts";
import { abertas, membroPorNome } from "../consultas/sprints.ts";
import { ligarAoProjeto } from "../consultas/projetos.ts";
import { banco } from "../dados.ts";
import { Formulario, avisar, confirmar, dialogo } from "../nucleo/avisos.ts";
import { bt, h } from "../nucleo/dom.ts";
import { ui } from "../nucleo/estado.ts";
import { icone } from "../nucleo/icones.ts";
import { desenhar, ir } from "../nucleo/navegacao.ts";
import { conta, diaHora, hora, junta, longo, nomeDia } from "../nucleo/texto.ts";
import { criarCard } from "../telas/card.ts";
import { editarReuniao } from "../telas/reunioes.ts";
import { ligacaoSprint } from "../telas/sprint.ts";
import { adiar, camposTarefa, contato, lerTarefa, mudarTarefa, novaTarefa } from "../telas/tarefas.ts";
import type { Reuniao, Tarefa } from "@sprintos/regras";

/** O item escolhido abre ao lado, por cima da tela, sem empurrar a lista. */
export function painel() {
  const { tipo, id } = ui.sel ?? { tipo: null, id: "" };
  const t = tipo === "tarefa" && banco.um("tarefa", id),
    n = tipo === "nota" && banco.um("nota", id),
    r = tipo === "reuniao" && banco.um("reuniao", id);
  const x = t
    ? painelTarefa(t)
    : r
      ? painelReuniao(r)
      : n && h("section.painel", { "aria-label": "Detalhe" }, h("h2", "Anotação"), blocoNota(n));
  if (!x) return null;
  x.classList.add("gaveta");
  x.prepend(
    h(
      "button.fechar",
      {
        type: "button",
        "aria-label": "Fechar detalhe",
        onclick: () => {
          ui.sel = null;
          desenhar();
        },
      },
      icone("fechar"),
    ),
  );
  return x;
}

function painelReuniao(x: Reuniao) {
  const projetos = banco.todos("projeto").filter((p) => !p.fim || p.id === x.projeto);
  const ligadas = notas((n) => n.reuniao === x.id),
    feitas = tarefas((t) => t.reuniao === x.id);
  const rapida = h("input", { "aria-label": "Criar tarefa desta reunião", placeholder: "O que ficou combinado?" });
  const criar = () => novaTarefa({ titulo: rapida.value.trim(), reuniao: x.id, projeto: x.projeto || null });
  const cards = banco.todos("card").filter((c) => c.reuniao === x.id);
  return h(
    "section.painel",
    { "aria-label": "Detalhe" },
    h(
      "div",
      h("h2", x.titulo),
      h(
        "p.suave",
        junta(
          nomeDia(x.inicio) + ", " + hora(x.inicio) + " às " + hora(x.fim),
          x.tipo !== "Reunião" && x.tipo,
          x.local,
        ),
      ),
    ),
    h(
      "label",
      "Projeto",
      h(
        "select",
        {
          onchange: (e) => {
            const p = e.target.value || null;
            ligarAoProjeto(x.id, p);
            desenhar();
          },
        },
        h("option", { value: "" }, "Sem projeto"),
        projetos.map((p) => h("option", { value: p.id, selected: p.id === x.projeto }, p.nome)),
      ),
    ),
    x.projeto &&
      bt("Ver linha do tempo do projeto", () => ir({ v: "linha", tipo: "projeto", id: x.projeto! }), "suave"),
    ligacaoSprint(x),
    x.pessoas?.length > 0 &&
      h(
        "details",
        h("summary", conta(vao(x), "pessoa", "pessoas")),
        h(
          "ul.pessoas",
          x.pessoas.map((p) =>
            h("li", p.n, h("span", p.o ? "Organiza" : ["", "Confirmou", "Talvez", "Recusou"][p.r || 0])),
          ),
        ),
      ),
    h(
      "div",
      h("h3", "Anotações"),
      ligadas.map(blocoNota),
      h(
        "div",
        { style: ligadas.length ? "margin-top:12px" : "" },
        bt(
          ligadas.length ? "Outra anotação" : "Anotar",
          () => {
            banco.gravar("nota", { projeto: x.projeto || null, reuniao: x.id, texto: "" });
            desenhar();
            [...document.querySelectorAll<HTMLTextAreaElement>(".painel textarea")].at(-1)?.focus();
          },
          "suave",
        ),
      ),
    ),
    h(
      "div",
      h("h3", "Tarefas desta reunião"),
      h(
        "form.junto",
        {
          onsubmit: (e) => {
            e.preventDefault();
            criar();
          },
        },
        rapida,
        h("button.bt.azul", { type: "submit" }, "Criar tarefa"),
        abertas().length > 0 &&
          bt(
            "Criar card",
            () => {
              if (!rapida.value.trim()) return rapida.focus();
              criarCard(
                { nome: rapida.value.trim(), reuniao: x.id, projeto: x.projeto || null },
                Regras.equipeDa(x, banco.todos("equipe"), banco.todos("membro")),
              );
            },
            "suave",
          ),
      ),
      feitas.map((t) => linhaTarefa(t, junta(quem(t), t.prazo ? diaHora(t.prazo) : "Sem prazo"))),
      cards.map((c) => linhaCard(c)),
    ),
    h(
      "div.acoes",
      !x.agenda && bt("Editar", () => editarReuniao(x)),
      x.agenda &&
        bt("Tirar do site", () =>
          confirmar(
            "Tirar esta reunião do site?",
            "Ela sai do site e do Google Drive, com as anotações e tarefas, que continuam no celular. Para mostrar de novo, use o app.",
            "Tirar do site",
            () => {
              banco.gravar("reuniao", { id: x.id, site: 0 });
              ui.sel = null;
              desenhar();
            },
          ),
        ),
      bt("Apagar", () =>
        confirmar(
          "Apagar esta reunião?",
          "Ela some do site e do histórico do celular, com as anotações. O evento da agenda não muda.",
          "Apagar",
          () => {
            banco.apagar("reuniao", x.id);
            ui.sel = null;
            desenhar();
          },
        ),
      ),
    ),
  );
}

export function painelTarefa(t: Tarefa) {
  const r = banco.um("reuniao", t.reuniao);
  const f: HTMLFormElement = h(
    "form",
    {
      style: "display:contents",
      onsubmit: (e) => e.preventDefault(),
      onchange: () => {
        const n = lerTarefa(new Formulario(f));
        if (!n.titulo) return;
        banco.gravar("tarefa", {
          id: t.id,
          ...n,
          contato: n.responsavel === t.responsavel ? t.contato || "" : contato(n.responsavel, t.reuniao),
          adiamentos: (t.adiamentos || 0) + (t.prazo && n.prazo > t.prazo ? 1 : 0),
        });
        desenhar();
      },
    },
    camposTarefa(t),
  );
  return h(
    "section.painel",
    { "aria-label": "Detalhe" },
    h(
      "div",
      h("h2", t.estado === 1 ? "Tarefa concluída" : t.estado === 2 ? "Tarefa cancelada" : "Tarefa"),
      h(
        "p.suave",
        junta(
          t.estado === 1
            ? t.prazo
              ? "Entregue " + entrega(t.prazo, t.fim)
              : "Concluída em " + longo(t.fim)
            : atrasada(t)
              ? atraso(t)
              : "",
          t.adiamentos > 0 && "adiada " + conta(t.adiamentos, "vez", "vezes"),
          r && "criada em " + r.titulo,
        ),
      ),
    ),
    f,
    h(
      "div.acoes",
      t.estado === 0
        ? [
            bt("Concluir", () => mudarTarefa(t, 1), "azul"),
            bt("Adiar", () => adiar(t), "suave"),
            bt("Cancelar tarefa", () => mudarTarefa(t, 2), "alerta"),
          ]
        : bt("Reabrir", () => mudarTarefa(t, 0), "suave"),
      t.estado === 0 && t.responsavel && bt("Verificar", () => verificar(t)),
      t.estado === 0 &&
        abertas().length > 0 &&
        bt("Virar card", () =>
          criarCard(
            {
              nome: t.titulo,
              reuniao: t.reuniao || null,
              projeto: t.projeto || null,
              prazo: t.prazo || 0,
              dev: membroPorNome(t.responsavel),
            },
            null,
            () => {
              banco.apagar("tarefa", t.id);
              ui.sel = null;
            },
          ),
        ),
      t.projeto && bt("Linha do tempo", () => ir({ v: "linha", tipo: "projeto", id: t.projeto! })),
      bt("Apagar", () =>
        confirmar(
          "Apagar esta tarefa?",
          "Ela some também da linha do tempo. Para manter o registro, use Cancelar tarefa.",
          "Apagar",
          () => {
            banco.apagar("tarefa", t.id);
            ui.sel = null;
            desenhar();
          },
        ),
      ),
    ),
  );
}

/** Mensagem pronta para perguntar, com gentileza, como está a tarefa. */
export async function verificar(t: Tarefa) {
  const n = t.responsavel.split(/[\s,]+/)[0] || "";
  const m = `Oi, ${n}! Tudo bem? Passando para saber como está a tarefa "${t.titulo}"${t.prazo ? ", prevista para " + longo(t.prazo) : ""}. Precisa de algo para concluir?`;
  const area = h("textarea", { name: "m", rows: 4, value: m });
  dialogo("Verificar com " + n, h("label", "Mensagem", area), "Copiar mensagem", () => {
    navigator.clipboard.writeText(area.value).then(
      () => avisar("Mensagem copiada"),
      () => avisar("O navegador não deixou copiar"),
    );
  });
}
