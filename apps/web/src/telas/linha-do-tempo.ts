import * as Regras from "@sprintos/regras";
import { abas, topo } from "../componentes/basicos.ts";
import { painel } from "../componentes/detalhe.ts";
import { anexos, atrasada, atraso, entrega, notas, porData, quem, vao } from "../consultas/agenda.ts";
import {
  ESTADOS,
  abertas,
  equipe,
  irSprint,
  nomeMembro,
  nomeSprint,
  projetoDa,
  projetoDoCard,
} from "../consultas/sprints.ts";
import { banco } from "../dados.ts";
import { janela } from "../nucleo/avisos.ts";
import { bt, h } from "../nucleo/dom.ts";
import { ui } from "../nucleo/estado.ts";
import { escolher, ir } from "../nucleo/navegacao.ts";
import { conta, curto, dataCurta, dias, hora, junta } from "../nucleo/texto.ts";
import { abrirCard } from "./card.ts";
import { gantt } from "./gantt.ts";
import { pdf } from "./pdf.ts";
import type { Dia, Nota, Projeto, Reuniao, Tarefa, Tipo } from "@sprintos/regras";

export function telaLinha() {
  const ss = abertas(),
    ps = banco
      .todos("projeto")
      .filter((p) => !p.fim)
      .sort(porData("prazo"));
  const s = ui.tela.tipo === "sprint" && banco.um("sprint", ui.tela.id),
    p = ui.tela.tipo === "projeto" && banco.um("projeto", ui.tela.id);
  if (!s && !p) {
    const um = ss.find((x) => x.equipe === equipe()?.id) || ss[0];
    if (um) {
      ui.tela = { v: "linha", tipo: "sprint", id: um.id };
      return telaLinha();
    }
    if (ps[0]) {
      ui.tela = { v: "linha", tipo: "projeto", id: ps[0].id };
      return telaLinha();
    }
  }
  const l = [...ss, ...(s && s.encerrada ? [s] : [])]
    .map((x): [string, string] => ["sprint/" + x.id, nomeSprint(x)])
    .concat([...ps, ...(p && p.fim ? [p] : [])].map((x) => ["projeto/" + x.id, x.nome]));
  const alto = [
    topo(
      "Linha do tempo",
      "",
      s && bt("Abrir painel", () => irSprint(s), "suave"),
      s && projetoDa(s) && bt("Abrir projeto", () => ir({ v: "projeto", id: s.projeto! }), "suave"),
      p && bt("Gerar PDF", () => pdf(p), "escuro"),
      p && bt("Abrir projeto", () => ir({ v: "projeto", id: p.id }), "suave"),
    ),
    l.length > 0 &&
      abas(
        l,
        ui.tela.tipo + "/" + ui.tela.id,
        (v) => {
          const [tipo, id] = v.split("/");
          ir({ v: "linha", tipo, id });
        },
        "Sprints e projetos",
      ),
  ];
  if (s) return [...alto, gantt(s)];
  if (p) return [...alto, h("div.colunas", h("section", h("div.linha", montar(p).map(item))), painel())];
  return [...alto, h("p.suave", "Crie um projeto ou uma sprint para ver a linha do tempo.")];
}

export function verTarefas(d: Dia, l: Tarefa[]) {
  janela("Tarefas de " + dataCurta(d), (fechar) =>
    l.map((t) =>
      h(
        "button.cartao",
        {
          type: "button",
          onclick: () => {
            fechar();
            ir(t.projeto ? { v: "projeto", id: t.projeto } : { v: "avulsas" }, { tipo: "tarefa", id: t.id });
          },
        },
        h("b", t.titulo),
        h("small", junta(quem(t), t.estado ? "Feita" : atrasada(t) ? atraso(t) : hora(t.prazo))),
      ),
    ),
  );
}

export function verReunioes(d: Dia, l: Reuniao[]) {
  janela("Reuniões de " + dataCurta(d), (fechar) =>
    l.map((r) =>
      h(
        "button.cartao",
        {
          type: "button",
          onclick: () => {
            fechar();
            ui.periodo = "sprint";
            ir({ v: "reunioes" }, { tipo: "reuniao", id: r.id });
          },
        },
        h("b", r.titulo),
        h("small", junta(hora(r.inicio) + " às " + hora(r.fim), r.tipo)),
      ),
    ),
  );
}

/** Um ponto da linha do tempo. */
export interface ItemLinha {
  q: number;
  /** Sem tipo de registro (marco) não abre nada. */
  tipo: Tipo | "marco";
  id?: string;
  titulo: string;
  info: string;
  /** Situação, escrita embaixo ou à direita no PDF. */
  fim: string;
  cls: string;
  no: string;
  notas: Nota[];
}

/** Tudo o que aconteceu e está previsto no projeto, em ordem. */
export function montar(p: Projeto): ItemLinha[] {
  const l: ItemLinha[] = [];
  for (const r of banco.todos("reuniao"))
    if (r.projeto === p.id) {
      const ns = notas((n) => n.reuniao === r.id),
        na = ns.reduce((s, n) => s + anexos(n.id).length, 0);
      l.push({
        q: r.inicio,
        tipo: "reuniao",
        id: r.id,
        titulo: r.titulo,
        cls: "forte",
        no: "reuniao",
        fim: vao(r) > 1 ? conta(vao(r), "pessoa", "pessoas") : "",
        info: junta(
          r.inicio > Date.now() && hora(r.inicio),
          ns.length && conta(ns.length, "anotação", "anotações"),
          na && conta(na, "anexo", "anexos"),
        ),
        notas: ns,
      });
    }
  for (const n of notas((x) => !x.reuniao && x.projeto === p.id))
    l.push({
      q: n.criado,
      tipo: "nota",
      id: n.id,
      titulo: "Anotação",
      cls: "",
      no: "nota",
      info: "",
      fim: "",
      notas: [n],
    });
  for (const t of banco.todos("tarefa"))
    if (t.projeto === p.id) {
      const a = atrasada(t);
      l.push({
        q: t.estado ? t.fim : t.prazo || t.criado,
        tipo: "tarefa",
        id: t.id,
        titulo: t.titulo,
        cls: a ? "atraso" : ["", "feita", "cancelada"][t.estado] || "",
        no: a ? "atraso" : t.estado === 1 ? "feita" : "",
        info: junta(
          quem(t),
          t.prazo ? "prazo " + curto(t.prazo) + ", " + hora(t.prazo) : "sem prazo",
          t.adiamentos > 0 && "adiada " + conta(t.adiamentos, "vez", "vezes"),
        ),
        fim:
          t.estado === 1
            ? t.prazo
              ? "Entregue " + entrega(t.prazo, t.fim)
              : "Concluída"
            : t.estado === 2
              ? "Cancelada"
              : a
                ? atraso(t)
                : "A fazer",
        notas: [],
      });
    }
  for (const c of banco.todos("card"))
    if (projetoDoCard(c)?.id === p.id && (c.sprint || c.prazo)) {
      const ok = c.status === "DONE",
        tr = !!c.sprint && Regras.bloqueado(c);
      l.push({
        q: c.fim || c.prazo || c.inicio || c.criado,
        tipo: "card",
        id: c.id,
        titulo: c.nome,
        cls: tr ? "atraso" : ok ? "feita" : "",
        no: tr ? "atraso" : ok ? "feita" : "",
        info: junta("Card", nomeMembro(c.dev), banco.um("sprint", c.sprint)?.nome),
        fim: tr ? "Bloqueado" : c.sprint ? ESTADOS[c.status] : "No backlog",
        notas: [],
      });
    }
  l.sort((a, b) => a.q - b.q);
  const marco = (q: number, titulo: string, info = ""): ItemLinha => ({
    q,
    tipo: "marco",
    titulo,
    info,
    fim: "",
    cls: "forte",
    no: "marco",
    notas: [],
  });
  for (const s of banco.todos("sprint"))
    if (s.projeto === p.id) {
      const m: ItemLinha = {
          ...marco(
            Regras.deChave(s.inicio),
            s.nome,
            junta("até " + dataCurta(s.fim), banco.um("equipe", s.equipe)?.nome, s.encerrada ? "encerrada" : "aberta"),
          ),
          tipo: "sprint",
          id: s.id,
        },
        i = l.findIndex((x) => x.q >= m.q);
      l.splice(i < 0 ? l.length : i, 0, m);
    }
  if (p.inicio) l.unshift(marco(p.inicio, "Início do projeto", p.descricao));
  if (p.fim) l.push(marco(p.fim, "Projeto concluído", p.prazo ? "Entregue " + entrega(p.prazo, p.fim) : ""));
  else if (p.prazo) l.push(marco(p.prazo, "Entrega prevista"));
  return l;
}

function abrirItem(i: ItemLinha) {
  if (i.tipo === "marco" || !i.id) return;
  if (i.tipo === "card") return abrirCard(i.id);
  const s = i.tipo === "sprint" && banco.um("sprint", i.id);
  if (s) irSprint(s);
  else escolher(i.tipo, i.id);
}

export function item(i: ItemLinha) {
  const texto =
    i.tipo === "nota"
      ? (i.notas[0]?.texto || "Sem texto").slice(0, 140)
      : i.tipo === "reuniao"
        ? junta(i.fim, i.info)
        : i.info;
  const dentro = [
    h("span.quando", dias(Date.now(), i.q) === 0 ? "Hoje" : curto(i.q)),
    h("span.no" + (i.no && "." + i.no), { "aria-hidden": "true" }),
    h(
      "span.t",
      i.tipo === "card" && h("span.etiqueta.tipo.eh-card", "Card"),
      i.tipo === "tarefa" && h("span.etiqueta.tipo.eh-tarefa", "Tarefa"),
      h("b", i.titulo),
      texto && h("small", texto),
      (i.tipo === "tarefa" || i.tipo === "card") && i.fim !== "A fazer" && h("small.fim", i.fim),
    ),
  ];
  const c = ".item" + (i.cls && "." + i.cls);
  return i.tipo === "marco"
    ? h("div" + c, dentro)
    : h(
        "button" + c,
        {
          type: "button",
          "aria-pressed": String(ui.sel?.id === i.id),
          onclick: () => abrirItem(i),
        },
        dentro,
      );
}
