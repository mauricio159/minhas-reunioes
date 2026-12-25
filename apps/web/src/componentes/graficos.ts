import { h } from "../nucleo/dom.ts";
import { junta } from "../nucleo/texto.ts";

export interface Barra {
  nome: string;
  /** Nome completo, ao passar o mouse. */
  dica?: string;
  valor: number | null;
  /** Segunda parte da coluna, empilhada: o que não estava planejado. */
  extra?: number;
  /** Na linha: uma segunda medida, na mesma escala. */
  outra?: number;
}

const figura = (
  titulo: string,
  info: string,
  dados: Barra[],
  corpo: () => HTMLElement,
  legenda?: [string, string],
  comLegenda = true,
) =>
  h(
    "figure.grafico",
    h("figcaption", h("b", titulo), info && h("small", info)),
    legenda && comLegenda && h("div.legenda", h("span.um", legenda[0]), h("span.dois", legenda[1])),
    dados.some((d) => d.valor != null) ? corpo() : h("p.suave", "Aparece quando houver card pronto com horas medidas."),
  );

/** Uma coluna por sprint, da mais antiga para a mais nova. Com `legenda`, a coluna soma duas partes. */
export function colunas(
  titulo: string,
  info: string,
  dados: Barra[],
  texto: (n: number) => string,
  legenda?: [string, string],
) {
  const max = Math.max(...dados.map((d) => (d.valor || 0) + (d.extra || 0))) || 1;
  return figura(
    titulo,
    info,
    dados,
    () =>
      h(
        "div.colunas-g",
        dados.map((d) => {
          const tem = d.valor != null,
            dica = tem
              ? junta(
                  texto(d.valor!) + (legenda ? " " + legenda[0].toLowerCase() : ""),
                  d.extra ? texto(d.extra) + " " + legenda?.[1].toLowerCase() : "",
                )
              : "sem dados";
          return h(
            "div",
            { title: (d.dica || d.nome) + ": " + dica },
            h("b", tem ? texto(d.valor! + (d.extra || 0)) : "–"),
            h(
              "div.haste",
              (d.extra || 0) > 0 && h("i.dois", { style: `height:${(d.extra! / max) * 100}%` }),
              h("i", { style: `height:${((d.valor || 0) / max) * 100}%` }),
            ),
            h("span", d.nome),
          );
        }),
      ),
    legenda,
  );
}

/** A mesma medida ao longo das sprints, ligada por uma linha. A linha tracejada marca a referência. */
export function tendencia(
  titulo: string,
  info: string,
  dados: Barra[],
  texto: (n: number) => string,
  alvo?: { valor: number; nome: string } | null,
  teto = 0,
  legenda?: [string, string],
) {
  const v = dados.map((d) => d.valor),
    max =
      Math.max(teto, alvo?.valor || 0, ...v.map((x) => x || 0), ...dados.map((d) => d.outra || 0)) *
        (teto ? 1 : 1.15) || 1,
    x = (i: number) => (dados.length === 1 ? 50 : 4 + (i / (dados.length - 1)) * 92),
    y = (n: number) => 100 - (n / max) * 100,
    pontos = v.flatMap((n, i) => (n == null ? [] : [{ i, n }])),
    ultimo = pontos.at(-1),
    primeiro = pontos[0];
  return figura(
    titulo,
    info,
    dados,
    () => {
      // Um ponto só não é evolução: o número diz mais que o gráfico.
      if (dados.length === 1)
        return h(
          "div",
          h("b.unico", texto(v[0]!)),
          h(
            "p.suave",
            `${legenda ? legenda[0] + " em" : "Em"} ${dados[0]!.nome}. A linha aparece a partir da segunda sprint.`,
          ),
        );
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("viewBox", "0 0 100 100");
      svg.setAttribute("preserveAspectRatio", "none");
      svg.setAttribute("aria-hidden", "true");
      const linha = (d: string, c: string) => {
        const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
        p.setAttribute("d", d);
        p.setAttribute("class", c);
        svg.append(p);
      };
      if (alvo) linha(`M0 ${y(alvo.valor)}H100`, "alvo");
      if (legenda) linha("M" + dados.map((d, i) => `${x(i)} ${y(d.outra || 0)}`).join("L"), "traco dois");
      if (pontos.length > 1) linha("M" + pontos.map((p) => `${x(p.i)} ${y(p.n)}`).join("L"), "traco");
      return h(
        "div.tendencia",
        h(
          "div.area",
          svg,
          alvo && h("span.alvo", { style: `top:${y(alvo.valor)}%` }, alvo.nome),
          legenda &&
            dados.map((d, i) =>
              h(
                "span.ponto.dois" + (i === 0 || i === dados.length - 1 ? ".dito" : ""),
                {
                  style: `left:${x(i)}%;top:${y(d.outra || 0)}%`,
                  title: `${d.nome}: ${texto(d.outra || 0)} ${legenda[1].toLowerCase()}`,
                },
                h("b", texto(d.outra || 0)),
              ),
            ),
          pontos.map((p) =>
            h(
              "span.ponto" + (p === ultimo || p === primeiro ? ".dito" : ""),
              {
                style: `left:${x(p.i)}%;top:${y(p.n)}%`,
                tabindex: 0,
                title: (dados[p.i]!.dica || dados[p.i]!.nome) + ": " + texto(p.n),
                "aria-label": (dados[p.i]!.dica || dados[p.i]!.nome) + ": " + texto(p.n),
              },
              h("b", texto(p.n)),
            ),
          ),
        ),
        h(
          "div.eixo",
          dados.map((d, i) =>
            h("span", { style: `left:${x(i)}%` }, dados.length > 6 ? d.nome.replace(/^\D*(?=\d)/, "") : d.nome),
          ),
        ),
      );
    },
    legenda,
    dados.length > 1,
  );
}

/** Tabela de leitura; a primeira coluna abre o item. */
export function tabela<T>(
  colunas: string[],
  itens: T[],
  linha: (x: T) => { abre?: () => void; atual?: boolean; valores: (string | HTMLElement | false | null)[] },
  nome: string,
) {
  return h(
    "div.tabela",
    { tabindex: 0, role: "region", "aria-label": nome },
    h(
      "table",
      h(
        "thead",
        h(
          "tr",
          colunas.map((c) => h("th", { scope: "col" }, c)),
        ),
      ),
      h(
        "tbody",
        itens.map((i) => {
          const { abre, atual, valores } = linha(i);
          return h(
            "tr" + (atual ? ".atual" : ""),
            valores.map((v, k) =>
              k ? h("td", v) : h("th", { scope: "row" }, abre ? h("button", { type: "button", onclick: abre }, v) : v),
            ),
          );
        }),
      ),
    ),
  );
}

export const numero = (nome: string, valor: string, info: string | false | null = "", ruim = false) =>
  h("div.numero" + (ruim ? ".ruim" : ""), h("span", nome), h("b", valor), info && h("small", info));
