import * as Regras from "@sprintos/regras";
import { atrasada } from "../consultas/agenda.ts";
import { ESTADOS, FASES, cardsDe, nomeMembro, reunioesDaSprint, tarefasDaSprint } from "../consultas/sprints.ts";
import { banco } from "../dados.ts";
import { h } from "../nucleo/dom.ts";
import { conta, dataCurta, fmt, hora, junta } from "../nucleo/texto.ts";
import { abrirCard } from "./card.ts";
import { verReunioes, verTarefas } from "./linha-do-tempo.ts";
import type { Filho } from "../nucleo/dom.ts";
import type { NomeFase } from "../consultas/sprints.ts";
import type { Dia, Sprint } from "@sprintos/regras";

/** Um dia por coluna: reuniões, tarefas e em que etapa cada card estava. */
export function gantt(s: Sprint) {
  const eq = banco.um("equipe", s.equipe);
  if (!eq) return null;
  const dd = Regras.dias(s.inicio, s.fim),
    hoje = Regras.chave(Date.now()),
    cs = cardsDe(s.id),
    rs = reunioesDaSprint(s, eq),
    ts = tarefasDaSprint(s, rs);
  const nomes = Object.fromEntries(FASES) as Record<NomeFase, string>,
    classe = (d: Dia) => (d === hoje ? ".hoje" : "") + (Regras.util(d, eq) ? "" : ".folga");
  const corpo: Filho[] = [
    h("div.cab", ""),
    dd.map((d) =>
      h(
        "div.cab" + classe(d),
        h("small", fmt(Regras.deChave(d, 12), { weekday: "short" }).slice(0, 3)),
        String(Number(d.slice(8))),
      ),
    ),
  ];
  corpo.push(
    h("div.nome", "Reuniões"),
    dd.map((d) => {
      const l = rs.filter((r) => Regras.chave(r.inicio) === d);
      return h(
        "div.dia" + classe(d),
        l.length > 0 &&
          h(
            "button.reunioes",
            {
              type: "button",
              title: l.map((r) => hora(r.inicio) + " " + r.titulo).join("\n"),
              "aria-label": conta(l.length, "reunião", "reuniões") + " em " + dataCurta(d),
              onclick: () => verReunioes(d, l),
            },
            String(l.length),
          ),
      );
    }),
  );
  if (ts.length)
    corpo.push(
      h("div.nome", "Tarefas"),
      dd.map((d) => {
        const l = ts.filter((t) => t.prazo && Regras.chave(t.prazo) === d),
          abertas = l.filter((t) => t.estado === 0).length;
        return h(
          "div.dia" + classe(d),
          l.length > 0 &&
            h(
              "button.reunioes" + (l.some(atrasada) ? ".tarde" : ""),
              {
                type: "button",
                title: l.map((t) => (t.estado ? "Feita: " : "") + t.titulo).join("\n"),
                "aria-label":
                  conta(l.length, "tarefa", "tarefas") + " em " + dataCurta(d) + ", " + abertas + " em aberto",
                onclick: () => verTarefas(d, l),
              },
              String(l.length),
            ),
        );
      }),
    );
  for (const c of cs) {
    const t = Regras.trechos(c);
    corpo.push(
      h(
        "button.nome",
        { type: "button", onclick: () => abrirCard(c.id) },
        c.nome,
        h("small", junta(nomeMembro(c.dev), ESTADOS[c.status])),
      ),
      dd.map((d) => {
        const a = Regras.deChave(d),
          b = Regras.deChave(Regras.mais(d, 1)),
          f = FASES.filter(([k]) => t[k].some(([x, y]) => x < b && y > a)).map(([k]) => k);
        return h(
          "div.dia" + classe(d),
          f.length > 0 &&
            h(
              "button.fases",
              {
                type: "button",
                title: dataCurta(d) + ": " + f.map((k) => nomes[k]).join(", "),
                "aria-label": c.nome + ", " + dataCurta(d) + ": " + f.map((k) => nomes[k]).join(", "),
                onclick: () => abrirCard(c.id),
              },
              f.map((k) => h("i." + k)),
            ),
        );
      }),
    );
  }
  return h(
    "section",
    h(
      "div.legenda",
      FASES.map(([k, n]) => h("span", h("i." + k), n)),
    ),
    h("div.gantt", { style: `grid-template-columns:minmax(150px,220px) repeat(${dd.length},minmax(38px,1fr))` }, corpo),
    !cs.length && h("p.suave", "Nenhum card nesta sprint"),
  );
}
