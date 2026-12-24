import * as Regras from "@sprintos/regras";
import { abas } from "../../componentes/basicos.ts";
import { fatosDe } from "../../consultas/evolucao.ts";
import { banco } from "../../dados.ts";
import { h } from "../../nucleo/dom.ts";
import { ui } from "../../nucleo/estado.ts";
import { desenhar, ir } from "../../nucleo/navegacao.ts";
import { curto, fmt, hora, hs, junta } from "../../nucleo/texto.ts";
import { abrirCard } from "../card.ts";
import type { Filho } from "../../nucleo/dom.ts";
import type { Fato, NomeFiltro } from "../../consultas/evolucao.ts";
import type { Pessoa } from "../../consultas/pessoas.ts";

const FILTROS: [NomeFiltro, string][] = [
  ["tudo", "Tudo"],
  ["cards", "Cards e testes"],
  ["tarefas", "Tarefas"],
  ["conversas", "Feedback e combinados"],
  ["ausencias", "Ausências"],
];

function abrir(f: Fato) {
  if (f.filtro === "cards") return abrirCard(f.id);
  if (f.tipo === "tarefa") {
    const t = banco.um("tarefa", f.id);
    return ir(t?.projeto ? { v: "projeto", id: t.projeto } : { v: "avulsas" }, { tipo: "tarefa", id: f.id });
  }
  if (f.tipo === "conversa") {
    ui.periodo = "antes";
    return ir({ v: "reunioes" }, { tipo: "reuniao", id: f.id });
  }
  if (f.tipo === "feedback") return ir({ v: "feedback", tipo: "feedback", id: banco.um("feedback", f.id)?.sprint });
  if (f.tipo === "combinado") return ir({ v: "feedback", tipo: "feedback" });
}

const momento = (q: number) => curto(q) + ", " + hora(q);

/** "22 dez, 09:00 a 23 dez, 10:00 · 9 h de trabalho" */
function quando(f: Fato) {
  if (f.tipo === "ausencia")
    return Regras.chave(f.de) === Regras.chave(f.ate) ? curto(f.de) : curto(f.de) + " a " + curto(f.ate);
  if (f.tipo === "feedback") return f.ate ? "Atualizado em " + curto(f.ate) : "";
  if (f.tipo === "combinado")
    return junta(
      "Combinado em " + curto(f.de),
      f.ate > 0 && (f.aberto ? "até " + curto(f.ate) : "encerrado em " + curto(f.ate)),
    );
  if (f.tipo === "tarefa")
    return junta(
      "Criada em " + curto(f.de),
      f.aberto ? f.ate > f.de && "prazo " + momento(f.ate) : "encerrada em " + momento(f.ate),
    );
  const fim = f.aberto
    ? "ainda em andamento"
    : Regras.chave(f.de) === Regras.chave(f.ate)
      ? hora(f.ate)
      : momento(f.ate);
  return junta(
    momento(f.de) + (f.aberto ? ", " : " a ") + fim,
    f.horas != null && f.tipo !== "conversa" && hs(f.horas) + " de trabalho",
  );
}

/** Tudo o que envolveu a pessoa, do mais novo para o mais antigo, com início e fim de cada ação. */
export function linhaDaPessoa(p: Pessoa): Filho[] {
  const todos = fatosDe(p),
    l = todos.filter((f) => ui.fatos === "tudo" || f.filtro === ui.fatos),
    mostra = l.slice(0, ui.quantos),
    r: Filho[] = [];
  let mes = "";
  for (const f of mostra) {
    const m = fmt(f.de, { month: "long", year: "numeric" });
    if (m !== mes)
      r.push(
        h(
          "h3.mes",
          (mes = m).replace(/^./, (c) => c.toUpperCase()),
        ),
      );
    r.push(
      h(
        "button.fato.f-" + f.tipo,
        { type: "button", onclick: () => abrir(f), disabled: f.tipo === "ausencia" },
        h("span.dia-f", h("b", fmt(f.de, { day: "numeric" })), fmt(f.de, { weekday: "short" })),
        h(
          "span.corpo",
          h(
            "span.selos",
            h("span.etiqueta.tipo", f.nome),
            f.situacao && h("span.etiqueta" + (f.ruim ? ".ruim" : ".neutra"), f.situacao),
          ),
          h("b", f.titulo),
          quando(f) && h("small", quando(f)),
          f.onde && h("small", f.onde),
          f.textos.map((t) => h("p.trecho", t)),
        ),
      ),
    );
  }
  return [
    abas(
      FILTROS.filter(([v]) => v === "tudo" || todos.some((f) => f.filtro === v)),
      ui.fatos,
      (v) => {
        ui.fatos = v;
        ui.quantos = 40;
        desenhar();
      },
      "O que mostrar",
    ),
    h("section.fatos", r.length ? r : h("p.suave", "Nada registrado ainda.")),
    l.length > mostra.length &&
      h(
        "button.bt",
        {
          type: "button",
          onclick: () => {
            ui.quantos += 40;
            desenhar();
          },
        },
        "Ver mais antigos",
      ),
  ];
}
