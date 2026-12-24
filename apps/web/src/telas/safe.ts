import { banco } from "../dados.ts";
import { dialogo } from "../nucleo/avisos.ts";
import { bt, h } from "../nucleo/dom.ts";
import { desenhar } from "../nucleo/navegacao.ts";
import { junta } from "../nucleo/texto.ts";
import type { Objetivo, Projeto } from "@sprintos/regras";

/** SAFe: objetivos do PI, com o valor combinado e o entregue. Os não comprometidos somam no entregue, mas não no combinado. */
export function objetivos(p: Projeto) {
  const l = banco
      .todos("objetivo")
      .filter((o) => o.projeto === p.id)
      .sort((a, b) => a.extra - b.extra || a.criado - b.criado),
    plano = l.filter((o) => !o.extra).reduce((a, o) => a + o.valor, 0),
    real = l.reduce((a, o) => a + (o.real || 0), 0);
  return h(
    "section",
    h(
      "h2.sec",
      junta(
        "Objetivos do PI",
        l.some((o) => o.real > 0) && plano > 0 && "previsibilidade de " + Math.round((real / plano) * 100) + "%",
      ),
    ),
    l.length
      ? h(
          "div.grade",
          l.map((o) =>
            h(
              "button.cartao",
              { type: "button", onclick: () => editarObjetivo(p, o) },
              h("b", o.nome),
              h(
                "small",
                junta(
                  "valor " + o.valor,
                  o.real > 0 ? "entregue " + o.real : "ainda não avaliado",
                  o.extra ? "não comprometido" : "",
                ),
              ),
            ),
          ),
        )
      : h("p.suave", "O que o PI precisa entregar, com o valor de negócio de cada objetivo."),
    h(
      "div.acoes",
      { style: "margin-top:10px" },
      bt("Criar objetivo", () => editarObjetivo(p, null), "suave"),
    ),
  );
}

export function editarObjetivo(p: Projeto, o: Objetivo | null) {
  dialogo(
    o ? "Editar objetivo" : "Novo objetivo",
    [
      h("label", "Objetivo", h("input", { name: "nome", required: true, maxlength: 300, value: o?.nome || "" })),
      h(
        "div.dupla",
        h(
          "label",
          "Valor de negócio, de 1 a 10",
          h("input", { type: "number", name: "valor", min: 1, max: 10, required: true, value: o?.valor || 5 }),
        ),
        h(
          "label",
          "Valor entregue, ao fim do PI",
          h("input", { type: "number", name: "real", min: 0, max: 10, value: o?.real || "" }),
        ),
      ),
      h(
        "label.linha-marca",
        h("input", { type: "checkbox", name: "extra", checked: !!o?.extra }),
        "Não comprometido: está no plano, mas o resultado é incerto",
      ),
    ],
    o ? "Salvar" : "Criar objetivo",
    (d) => {
      const x = {
        nome: d.get("nome").trim(),
        valor: Number(d.get("valor")),
        real: Number(d.get("real")) || 0,
        extra: d.get("extra") ? 1 : 0,
      };
      if (!x.nome) return false;
      banco.gravar("objetivo", { ...(o && { id: o.id }), projeto: p.id, ...x });
      desenhar();
    },
    o &&
      ((fechar) =>
        bt(
          "Apagar",
          () => {
            banco.apagar("objetivo", o.id);
            fechar();
            desenhar();
          },
          "alerta",
        )),
  );
}
