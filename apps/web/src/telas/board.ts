import * as Regras from "@sprintos/regras";
import { selo, topo } from "../componentes/basicos.ts";
import { seloZona } from "../componentes/previsao.ts";
import { prever, textoPrevisao } from "../consultas/previsao.ts";
import {
  ESTADOS,
  backlogDe,
  equipe,
  membros,
  nomeMembro,
  nomeSprint,
  numeros,
  projetoDoCard,
  sprintAtual,
} from "../consultas/sprints.ts";
import { banco } from "../dados.ts";
import { $, bt, h } from "../nucleo/dom.ts";
import { ui } from "../nucleo/estado.ts";
import { desenhar, ir } from "../nucleo/navegacao.ts";
import { conta, curto, hs, junta } from "../nucleo/texto.ts";
import { abrirCard, gravarCard, mudarStatus, passou } from "./card.ts";
import { dentroDaSprint, semEquipe, semSprint } from "./painel/sprint.ts";
import type { Card, Equipe, Membro, Status } from "@sprintos/regras";
import type { Numeros } from "../consultas/sprints.ts";

export function telaBoard() {
  const eq = equipe();
  if (!eq) return semEquipe();
  const s = sprintAtual(eq);
  if (!s) return semSprint("Board", eq);
  const ms = membros(eq),
    n = numeros(s, eq),
    pv = prever(s, eq, n);
  const passa = (c: Card) =>
    (!ui.filtroDev || (ui.filtroDev === "-" ? !c.dev : c.dev === ui.filtroDev)) &&
    (!ui.filtroQa || (ui.filtroQa === "-" ? !c.qa : c.qa === ui.filtroQa));
  const campo = h("input", { "aria-label": "Nome do novo card", placeholder: "O que precisa ser feito?" });
  const filtro = (nome: string, atual: string, l: Membro[], fn: (v: string) => void) =>
    h(
      "select.curto",
      {
        "aria-label": nome,
        onchange: (e) => {
          fn(e.target.value);
          desenhar();
        },
      },
      h("option", { value: "" }, nome + ": todos"),
      h("option", { value: "-", selected: atual === "-" }, nome + ": ninguém"),
      l.map((m) => h("option", { value: m.id, selected: atual === m.id }, m.nome)),
    );
  const coluna = (st: Status) => {
    const l = n.cs.filter((c) => c.status === st && passa(c));
    const c = h(
      "section.coluna",
      { "aria-label": ESTADOS[st] },
      h("h2", ESTADOS[st], h("span", String(l.length))),
      l.map((x) => cardBoard(x, n, eq)),
      !l.length && h("p.suave", "Nenhum card"),
    );
    c.addEventListener("dragover", (e) => {
      if (e.dataTransfer?.types.includes("text/card")) {
        e.preventDefault();
        c.classList.add("em");
      }
    });
    c.addEventListener("dragleave", () => c.classList.remove("em"));
    c.addEventListener("drop", (e) => {
      e.preventDefault();
      const x = banco.um("card", e.dataTransfer?.getData("text/card"));
      c.classList.remove("em");
      if (x && x.status !== st) mudarStatus(x, st);
    });
    return c;
  };
  return [
    topo(
      "Board",
      junta(nomeSprint(s), conta(n.faltam, "dia útil restante", "dias úteis restantes")),
      filtro("Dev", ui.filtroDev, ms, (v) => (ui.filtroDev = v)),
      filtro(
        "QA",
        ui.filtroQa,
        ms.filter((m) => m.papel === "QA"),
        (v) => (ui.filtroQa = v),
      ),
    ),
    h(
      "button.previsto.faixa-previsao",
      { type: "button", onclick: () => ir({ v: "painel", id: s.id }) },
      seloZona(pv),
      h("span", junta(textoPrevisao(pv), pv.motivos[0])),
    ),
    h(
      "form.junto",
      {
        onsubmit: (e) => {
          e.preventDefault();
          if (!campo.value.trim()) return;
          gravarCard({ nome: campo.value.trim() }, s);
          passou(s);
          desenhar();
          $("form.junto input")?.focus();
        },
      },
      campo,
      h("button.bt.azul", { type: "submit" }, "Criar card"),
      bt(
        junta("Backlog", backlogDe(s.projeto).length || ""),
        () => ir({ v: "backlog", id: s.projeto || undefined }),
        "suave",
      ),
    ),
    h("div.board", (Object.keys(ESTADOS) as Status[]).map(coluna)),
    dentroDaSprint(s, n),
  ];
}

export function cardBoard(c: Card, n: Numeros, eq: Equipe) {
  const t = n.t(c),
    tr = Regras.bloqueado(c),
    nota = Regras.notaCard(c, eq, n.meta),
    venceu = c.prazo > 0 && c.prazo < Date.now() && c.status !== "DONE";
  const b = h(
    "button.card" + (tr ? ".travado" : ""),
    { type: "button", draggable: "true", onclick: () => abrirCard(c.id) },
    h("b", c.nome),
    h(
      "small",
      junta(
        nomeMembro(c.dev) || "Sem dev",
        c.qa && "QA " + nomeMembro(c.qa),
        c.projeto !== banco.um("sprint", c.sprint)?.projeto && projetoDoCard(c)?.nome,
      ),
    ),
    h(
      "div.selos",
      h("span.etiqueta.tipo", "Card"),
      tr && selo("Bloqueado", "ruim"),
      c.retrabalhos?.length > 0 && selo(conta(c.retrabalhos.length, "bug", "bugs")),
      c.transbordos > 0 && selo("Veio da sprint anterior"),
      venceu
        ? selo("Venceu " + curto(c.prazo), "ruim")
        : c.prazo > 0 && c.status !== "DONE" && selo("Prazo " + curto(c.prazo)),
      c.inicio > 0 && selo(hs(t.conta)),
      c.status === "DONE" && selo(nota == null ? "Sem nota" : "Nota " + nota, nota === 4 ? "ruim" : ""),
    ),
  );
  b.addEventListener("dragstart", (e) => e.dataTransfer?.setData("text/card", c.id));
  return b;
}
