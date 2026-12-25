import * as Regras from "@sprintos/regras";
import { daSprint, daTarefa, doCombinado } from "../consultas/retorno.ts";
import { naEquipe, pessoas } from "../consultas/pessoas.ts";
import { abertas, backlogDe } from "../consultas/sprints.ts";
import { banco } from "../dados.ts";
import { avisar } from "../nucleo/avisos.ts";
import { $, h } from "../nucleo/dom.ts";
import { ui } from "../nucleo/estado.ts";
import { desenhar, escolher, ir } from "../nucleo/navegacao.ts";
import { conta, curto, junta, diaHora, diaMais, nomeDia, hs } from "../nucleo/texto.ts";
import { abrirCard, gravarCard, gravarNoBacklog } from "../telas/card.ts";
import { contato } from "../telas/tarefas.ts";
import type { Captura, Sprint, TipoCaptura } from "@sprintos/regras";

const TIPOS: Record<TipoCaptura, string> = {
  tarefa: "Tarefa",
  card: "Card",
  reuniao: "Reunião",
  combinado: "Combinado",
};

/** De onde a captura foi aberta: já preenche o que a tela sabe. */
export interface Contexto {
  tipo?: TipoCaptura;
  projeto?: string | null;
  sprint?: Sprint | null;
  exemplo?: string;
}

/** Quem pode ser citado: as pessoas das equipes e quem já apareceu em tarefas. */
const nomes = () => [
  ...new Set([
    ...pessoas()
      .filter((p) => p.lugares.some((m) => m.status !== "INATIVO"))
      .map((p) => p.nome),
    ...banco
      .todos("tarefa")
      .map((t) => t.responsavel)
      .filter(Boolean),
  ]),
];

/** Uma frase basta: o tipo, a data, a pessoa e o projeto são entendidos e mostrados antes de salvar. */
export function captura(x: Contexto = {}, depois?: () => void) {
  const gente = nomes(),
    projetos = banco.todos("projeto").filter((p) => !p.fim),
    campo = h("input", {
      name: "captura",
      autocomplete: "off",
      maxlength: 300,
      "aria-label": "O que precisa ser registrado?",
      placeholder: x.exemplo || "Enviar proposta amanhã 15h @Bruno #Estoque",
    }),
    entendido = h("div.entendido", { "aria-live": "polite", hidden: true });
  /** O que a pessoa escolheu nos botões vale mais que a frase. */
  const mao: { tipo?: TipoCaptura; quando?: number; pessoa?: string; projeto?: string } = {};

  const ler = () => {
    const c: Captura = Regras.capturar(
      campo.value,
      Date.now(),
      gente,
      projetos.map((p) => p.nome),
      mao.tipo || x.tipo,
    );
    return {
      ...c,
      tipo: mao.tipo || c.tipo,
      quando: mao.quando ?? c.quando,
      nome: mao.pessoa ?? gente[c.pessoa] ?? "",
      projeto: mao.projeto ?? projetos[c.projeto]?.id ?? x.projeto ?? x.sprint?.projeto ?? "",
    };
  };
  const opcoes = (rotulo: string, atual: string, l: [string, string][], usar: (v: string) => void, cheio = true) =>
    h(
      "select" + (cheio ? ".cheio" : ""),
      {
        "aria-label": rotulo,
        onchange: (e) => {
          usar(e.target.value);
          pintar();
          campo.focus();
        },
      },
      l.map(([v, n]) => h("option", { value: v, selected: v === atual }, n)),
    );
  const pintar = () => {
    const c = ler();
    entendido.hidden = !campo.value.trim();
    if (entendido.hidden) return;
    const dia = (n: number) => diaMais(Date.now(), n) + 18 * 3600000,
      ate = 5 - new Date().getDay(),
      sexta = dia(ate > 0 ? ate : ate + 7);
    const quando: [string, string][] = [
      ...(c.quando
        ? [[String(c.quando), c.comHora || mao.quando ? diaHora(c.quando) : nomeDia(c.quando)] as [string, string]]
        : []),
      ["0", c.tipo === "reuniao" ? "Diga quando" : "Sem prazo"],
      ...([dia(0), dia(1), sexta, dia(7)] as number[])
        .filter((q, i, l) => q > Date.now() && l.indexOf(q) === i && q !== c.quando)
        .map((q): [string, string] => [String(q), nomeDia(q)]),
    ];
    entendido.replaceChildren(
      opcoes("Tipo", c.tipo, Object.entries(TIPOS), (v) => (mao.tipo = v as TipoCaptura)),
      opcoes("Quando", String(c.quando), quando, (v) => (mao.quando = Number(v)), c.quando > 0),
      opcoes(
        "Quem",
        c.nome,
        [
          ["", c.tipo === "combinado" ? "Com quem?" : c.tipo === "card" ? "Sem dev" : "Você"],
          ...gente.map((n): [string, string] => [n, n]),
        ],
        (v) => (mao.pessoa = v),
        !!c.nome,
      ),
      ...(c.tipo === "combinado"
        ? []
        : [
            opcoes(
              "Projeto",
              c.projeto,
              [["", "Sem projeto"], ...projetos.map((p): [string, string] => [p.id, p.nome])],
              (v) => (mao.projeto = v),
              !!c.projeto,
            ),
          ]),
      ...(c.minutos > 0 ? [h("span.selo", hs(c.minutos / 60))] : []),
    );
  };
  campo.addEventListener("input", pintar);

  const salvar = () => {
    const c = ler();
    if (!c.titulo) return campo.focus();
    const m = pessoas().find((p) => p.nome === c.nome),
      projeto = c.projeto || null;
    if (c.tipo === "reuniao" && !c.quando) return avisar('Diga quando é a reunião, como "amanhã 15h"');
    if (c.tipo === "combinado" && !m) {
      entendido.querySelector<HTMLSelectElement>("select[aria-label=Quem]")?.focus();
      return avisar("Com quem ficou combinado? Escolha a pessoa");
    }
    let dito = "",
      acao = "Abrir",
      abrir = () => {};
    if (c.tipo === "reuniao") {
      const r = banco.gravar("reuniao", {
        projeto,
        titulo: c.titulo,
        tipo: tipoDaReuniao(c.titulo),
        inicio: c.quando,
        fim: c.quando + (c.minutos || 60) * 60000,
        local: "",
        pessoas: m ? [{ n: m.nome, e: m.email, r: 0, o: false }] : [],
      });
      dito = "Reunião " + diaHora(r.inicio).toLowerCase();
      abrir = () => {
        ir({ v: "reunioes" }, { tipo: "reuniao", id: r.id });
      };
    } else if (c.tipo === "combinado") {
      const y = banco.gravar("combinado", {
        membro: m!.lugares[0]!.id,
        sprint: abertas().find((s) => m!.lugares.some((l) => l.equipe === s.equipe))?.id || null,
        texto: c.titulo,
        prazo: c.quando,
        estado: 0,
        fim: 0,
      });
      dito = junta("Combinado com " + m!.nome, c.quando ? "até " + curto(c.quando) : "sem prazo", doCombinado(y));
      abrir = () => {
        ui.membroId = m!.lugares[0]!.id;
        ir({ v: "feedback", tipo: "feedback" });
      };
    } else if (c.tipo === "card") {
      // Com dev definido ou aberto de dentro da sprint, já entra nela; sem isso, é planejamento e vai para o backlog.
      const ss = abertas().filter(
          (s) => (s.projeto || null) === projeto && (!m || m.lugares.some((l) => l.equipe === s.equipe)),
        ),
        s = x.sprint && (x.sprint.projeto || null) === projeto ? x.sprint : m && ss.length === 1 ? ss[0]! : null,
        base = { nome: c.titulo, projeto, prazo: c.quando, ...(c.minutos && { estimativa: c.minutos / 60 }) };
      const y = s
        ? gravarCard({ ...base, dev: (m && naEquipe(m.lugares[0]!.id, s.equipe)?.id) || "" }, s)
        : gravarNoBacklog({ ...base, ordem: backlogDe(projeto).length + 1 });
      dito = s ? daSprint(s) : "No backlog, em " + conta(backlogDe(projeto).length, "card", "cards");
      acao = "Detalhar";
      abrir = () => abrirCard(y.id);
    } else {
      const t = banco.gravar("tarefa", {
        titulo: c.titulo,
        projeto,
        reuniao: null,
        responsavel: c.nome,
        contato: c.nome ? m?.email || contato(c.nome) : "",
        prazo: c.quando,
        aviso: 60,
        estado: 0,
        adiamentos: 0,
        fim: 0,
        minutos: c.minutos,
        tipo: c.sustentacao ? "sustentacao" : "",
        sprint: x.sprint?.id || null,
      });
      dito = "Tarefa criada. " + daTarefa(t);
      abrir = () => escolher("tarefa", t.id);
    }
    for (const k of Object.keys(mao)) delete mao[k as keyof typeof mao];
    campo.value = "";
    desenhar();
    avisar(dito, acao, abrir);
    if (depois) depois();
    else $<HTMLInputElement>("main input[name=captura]")?.focus();
  };
  return h(
    "form.captura",
    {
      onsubmit: (e) => {
        e.preventDefault();
        salvar();
      },
    },
    h("div.captura-linha", campo, h("button.bt.azul", { type: "submit" }, "Salvar")),
    entendido,
  );
}

const tipoDaReuniao = (titulo: string) => {
  const t = Regras.norma(titulo);
  return t.startsWith("1:1")
    ? "1:1"
    : t.startsWith("daily")
      ? "Daily"
      : t.startsWith("alinhamento")
        ? "Alinhamento"
        : "Reunião";
};

/** A mesma captura numa janela, para usar de qualquer tela. */
export function abrirCaptura(x: Contexto = {}) {
  if ($("dialog[open]")) return;
  const d: HTMLDialogElement = h("dialog.larga.rapida", {
    onclose: () => d.remove(),
    onclick: (e) => e.target === d && d.close(),
  });
  d.append(
    h("h2", "Registrar"),
    captura(x, () => d.close()),
    h(
      "p.suave",
      "Escreva como falaria: a data, a hora, @pessoa e #projeto são entendidos. Comece com card, reunião ou combinado para mudar o tipo.",
    ),
  );
  document.body.append(d);
  d.showModal();
  d.querySelector("input")?.focus();
}
