import { riscoAberto } from "@sprintos/regras";
import type { Projeto, Risco, Tratamento } from "@sprintos/regras";
import { TRATAMENTOS, riscosDe } from "../../consultas/safe.ts";
import { banco } from "../../dados.ts";
import { dialogo } from "../../nucleo/avisos.ts";
import { bt, h } from "../../nucleo/dom.ts";
import { desenhar } from "../../nucleo/navegacao.ts";
import { conta, junta } from "../../nucleo/texto.ts";

/** Riscos do PI e o que foi decidido sobre cada um (ROAM). */
export function riscos(p: Projeto) {
  const l = riscosDe(p),
    abertos = l.filter(riscoAberto).length;
  return h(
    "section",
    h("h2.sec", junta("Riscos", abertos > 0 && conta(abertos, "sem tratamento", "sem tratamento"))),
    l.map((r) =>
      h(
        "button.cartao" + (riscoAberto(r) ? ".travado" : ""),
        { type: "button", onclick: () => editar(p, r) },
        h("b", r.nome),
        h("small", junta(TRATAMENTOS[r.tratamento] || TRATAMENTOS[""], r.dono)),
      ),
    ),
    !l.length &&
      h("p.suave", "O que pode atrapalhar o PI. Cada risco é resolvido, ganha responsável, é aceito ou mitigado."),
    h(
      "div.acoes",
      { style: "margin-top:10px" },
      bt("Registrar risco", () => editar(p, null), "suave"),
    ),
  );
}

function editar(p: Projeto, r: Risco | null) {
  dialogo(
    r ? "Editar risco" : "Novo risco",
    [
      h(
        "label",
        "O que pode dar errado?",
        h("input", { name: "nome", required: true, maxlength: 300, value: r?.nome || "" }),
      ),
      h(
        "div.dupla",
        h(
          "label",
          "Tratamento",
          h(
            "select",
            { name: "tratamento" },
            Object.entries(TRATAMENTOS).map(([v, n]) =>
              h("option", { value: v, selected: (r?.tratamento || "") === v }, n),
            ),
          ),
        ),
        h("label", "Responsável", h("input", { name: "dono", maxlength: 80, value: r?.dono || "" })),
      ),
    ],
    r ? "Salvar" : "Registrar",
    (d) => {
      const x = {
        nome: d.get("nome").trim(),
        tratamento: d.get("tratamento") as Tratamento,
        dono: d.get("dono").trim(),
      };
      if (!x.nome) return false;
      banco.gravar("risco", { ...(r && { id: r.id }), projeto: p.id, ...x });
      desenhar();
    },
    r &&
      ((fechar) =>
        bt(
          "Apagar",
          () => {
            banco.apagar("risco", r.id);
            fechar();
            desenhar();
          },
          "alerta",
        )),
  );
}
