import { combinadosDe, vencido } from "../consultas/evolucao.ts";
import { doCombinado } from "../consultas/retorno.ts";
import { banco } from "../dados.ts";
import { avisar, confirmar } from "../nucleo/avisos.ts";
import { bt, h } from "../nucleo/dom.ts";
import { desenhar } from "../nucleo/navegacao.ts";
import { curto, deData, junta, zero } from "../nucleo/texto.ts";
import type { Pessoa } from "../consultas/pessoas.ts";
import type { Combinado } from "@sprintos/regras";

export function resolver(c: Combinado, estado: number) {
  const antes = { id: c.id, estado: c.estado, fim: c.fim };
  banco.gravar("combinado", { id: c.id, estado, fim: estado ? Date.now() : 0 });
  desenhar();
  avisar(
    junta(["Combinado reaberto", "Cumprido", "Não cumprido"][estado], estado && doCombinado(c)),
    "Desfazer",
    () => {
      banco.gravar("combinado", antes);
      desenhar();
    },
  );
}

const linha = (c: Combinado) =>
  h(
    "div.combinado" + (vencido(c) ? ".atraso" : c.estado === 1 ? ".feita" : ""),
    h(
      "div",
      h("b", c.texto),
      h(
        "small",
        junta(
          c.estado === 1
            ? "Cumprido em " + curto(c.fim)
            : c.estado === 2
              ? "Não cumprido"
              : c.prazo
                ? vencido(c)
                  ? "Venceu em " + curto(c.prazo)
                  : zero(c.prazo).getTime() === zero(Date.now()).getTime()
                    ? "Vence hoje"
                    : "Até " + curto(c.prazo)
                : "Sem prazo",
          "combinado em " + curto(c.criado),
          banco.um("sprint", c.sprint)?.nome,
        ),
      ),
    ),
    h(
      "div.acoes",
      c.estado
        ? bt("Reabrir", () => resolver(c, 0))
        : [bt("Cumprido", () => resolver(c, 1), "suave"), bt("Não cumprido", () => resolver(c, 2))],
      h(
        "button.x",
        {
          type: "button",
          "aria-label": "Apagar combinado: " + c.texto,
          onclick: () =>
            confirmar("Apagar este combinado?", "Ele some do histórico da pessoa.", "Apagar", () => {
              banco.apagar("combinado", c.id);
              desenhar();
            }),
        },
        "×",
      ),
    ),
  );

/** O que foi acordado com a pessoa: em aberto primeiro, e o histórico inteiro logo abaixo. */
export function combinados(p: Pessoa, membro: string, sprint: string | null) {
  const l = combinadosDe(p),
    ab = l.filter((c) => !c.estado),
    ok = l.filter((c) => c.estado).sort((a, b) => b.fim - a.fim),
    texto = h("input", { "aria-label": "Novo combinado", placeholder: "O que ficou combinado?", maxlength: 500 }),
    prazo = h("input", { type: "date", "aria-label": "Até quando" });
  return h(
    "div",
    h(
      "form.junto",
      {
        onsubmit: (e) => {
          e.preventDefault();
          if (!texto.value.trim()) return texto.focus();
          banco.gravar("combinado", {
            membro,
            sprint,
            texto: texto.value.trim(),
            prazo: deData(prazo.value, "18:00"),
            estado: 0,
            fim: 0,
          });
          desenhar();
        },
      },
      texto,
      prazo,
      h("button.bt.azul", { type: "submit" }, "Combinar"),
    ),
    ab.length ? ab.map(linha) : h("p.suave", { style: "margin-top:12px" }, "Nada em aberto."),
    ok.length > 0 && [h("h3.dia", "Já encerrados"), ok.map(linha)],
  );
}
