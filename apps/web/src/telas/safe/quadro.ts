import type { Projeto } from "@sprintos/regras";
import { dependenciasDe, quadroDoPi } from "../../consultas/safe.ts";
import { h } from "../../nucleo/dom.ts";
import { dataCurta } from "../../nucleo/texto.ts";
import { cartaoFeature } from "./features.ts";

/** Quadro do PI: em que iteração cada equipe pretende entregar cada feature. */
export function quadro(p: Projeto) {
  const { colunas, equipes, celula, semLugar } = quadroDoPi(p);
  if (!colunas.length) return h("p.suave", "Crie as iterações do PI, em Andamento, para montar o quadro.");
  const chegam = (equipe: string, de: string, ate: string) =>
    dependenciasDe(p).filter((d) => !d.feita && d.equipe === equipe && d.ate >= de && d.ate <= ate);
  return h(
    "section",
    h("h2.sec", "Quadro do PI"),
    h(
      "div.quadro",
      { style: `grid-template-columns:140px repeat(${colunas.length},minmax(200px,1fr))` },
      h("div.cab", ""),
      colunas.map((s) => h("div.cab", s.nome, h("small", dataCurta(s.inicio) + " a " + dataCurta(s.fim)))),
      equipes.map((e) => [
        h("div.cab", e.nome),
        colunas.map((col) => {
          const c = celula(e.id, col.inicio);
          if (!c) return h("div.celula.vazia", "");
          return h(
            "div.celula",
            !!c.s.ip && h("p.suave", "Inovação e planejamento"),
            c.fs.map((f) => cartaoFeature(p, f, true)),
            chegam(e.id, c.s.inicio, c.s.fim).map((d) =>
              h("p.espera", "Precisa de " + d.nome + " até " + dataCurta(d.ate)),
            ),
          );
        }),
      ]),
    ),
    semLugar.length > 0 &&
      h("p.suave", { style: "margin-top:10px" }, "Ainda sem iteração: " + semLugar.map((f) => f.nome).join(", ") + "."),
  );
}
