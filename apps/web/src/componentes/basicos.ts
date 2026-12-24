import { h } from "../nucleo/dom.ts";
import { Tema } from "../nucleo/tema.ts";
import type { Filho } from "../nucleo/dom.ts";

export const selo = (texto: string, cor = "") => h("span.etiqueta" + (cor && "." + cor), texto);

/** Barras deitadas, com o valor escrito ao lado de cada uma. */
export function grafico(
  titulo: string,
  info: string,
  dados: [string, number | null][],
  texto: (n: number) => string,
  meta = 0,
) {
  const max = Math.max(...dados.map((d) => d[1] || 0), meta) || 1;
  return h(
    "figure.grafico",
    h("figcaption", h("b", titulo), h("small", info)),
    dados.length
      ? dados.map(([n, v]) =>
          h(
            "div.barra",
            { title: n + ": " + (v == null ? "sem dados" : texto(v)) },
            h("span", n),
            h(
              "div",
              h("i", { style: `width:${((v || 0) / max) * 100}%` }),
              meta > 0 && h("s", { style: `left:${(meta / max) * 100}%` }),
            ),
            h("b", v == null ? "Sem dados" : texto(v)),
          ),
        )
      : h("p.suave", "Sem dados"),
  );
}

/** Botões de escolha única. */
export const abas = <T extends string>(l: (readonly [T, string])[], atual: string, fn: (v: T) => void, nome: string) =>
  h(
    "div.abas",
    { role: "group", "aria-label": nome },
    l.map(([v, n]) => h("button", { type: "button", "aria-pressed": String(v === atual), onclick: () => fn(v) }, n)),
  );

/** Título da tela, explicação e ações. */
export function topo(titulo: string, info?: string, ...acoes: Filho[]) {
  return h("header.topo", h("div", h("h1", titulo), info && h("p", info)), h("div.acoes", acoes));
}

export const escolhaTema = () =>
  h(
    "select.curto.tema",
    { "aria-label": "Aparência", onchange: (e) => Tema.escolher(e.target.value) },
    [
      ["auto", "Tema automático"],
      ["claro", "Tema claro"],
      ["escuro", "Tema escuro"],
    ].map(([v, n]) => h("option", { value: v, selected: Tema.atual === v }, n)),
  );
