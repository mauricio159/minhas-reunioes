import { chave, dependenciaAtrasada, mais } from "@sprintos/regras";
import type { Dependencia, Projeto } from "@sprintos/regras";
import { dependenciasDe } from "../../consultas/safe.ts";
import { equipes } from "../../consultas/sprints.ts";
import { banco } from "../../dados.ts";
import { dialogo } from "../../nucleo/avisos.ts";
import { bt, h } from "../../nucleo/dom.ts";
import { desenhar } from "../../nucleo/navegacao.ts";
import { dataCurta, junta } from "../../nucleo/texto.ts";

const nomeDe = (id: string) => banco.um("equipe", id)?.nome;

/** O que uma equipe espera de outra, com o dia combinado. */
export function dependencias(p: Projeto) {
  const l = dependenciasDe(p);
  return h(
    "section",
    h(
      "h2.sec",
      junta("Dependências", l.length > 0 && l.filter((d) => d.feita).length + " de " + l.length + " entregues"),
    ),
    l.map((d) => linha(p, d)),
    !l.length && h("p.suave", "O que uma equipe precisa receber de outra, e até quando."),
    h(
      "div.acoes",
      { style: "margin-top:10px" },
      bt("Registrar dependência", () => editar(p, null), "suave"),
    ),
  );
}

function linha(p: Projeto, d: Dependencia) {
  const tarde = dependenciaAtrasada(d);
  return h(
    "div.tarefa" + (d.feita ? ".feita" : tarde ? ".atraso" : ""),
    h(
      "button.marca-ok",
      {
        type: "button",
        "aria-label": (d.feita ? "Reabrir: " : "Entregue: ") + d.nome,
        onclick: () => {
          banco.gravar("dependencia", { id: d.id, feita: d.feita ? 0 : Date.now() });
          desenhar();
        },
      },
      h("i"),
    ),
    h(
      "button.abre",
      { type: "button", onclick: () => editar(p, d) },
      h("b", d.nome),
      h(
        "small",
        junta(
          `${nomeDe(d.equipe) || "Equipe"} precisa de ${nomeDe(d.de) || "alguém de fora"}`,
          d.ate && (tarde ? "era para " : "até ") + dataCurta(d.ate),
        ),
      ),
    ),
  );
}

function editar(p: Projeto, d: Dependencia | null) {
  const es = equipes(),
    escolha = (nome: string, campo: "equipe" | "de", vazio: string) =>
      h(
        "label",
        nome,
        h(
          "select",
          { name: campo },
          h("option", { value: "" }, vazio),
          es.map((e) => h("option", { value: e.id, selected: d?.[campo] === e.id }, e.nome)),
        ),
      );
  dialogo(
    d ? "Editar dependência" : "Nova dependência",
    [
      h(
        "label",
        "O que é preciso receber?",
        h("input", { name: "nome", required: true, maxlength: 300, value: d?.nome || "" }),
      ),
      h(
        "div.dupla",
        escolha("Quem precisa", "equipe", "Escolha a equipe"),
        escolha("Quem entrega", "de", "Alguém de fora"),
      ),
      h(
        "label",
        "Até quando",
        h("input", { type: "date", name: "ate", required: true, value: d?.ate || mais(chave(Date.now()), 7) }),
      ),
    ],
    d ? "Salvar" : "Registrar",
    (f) => {
      const x = { nome: f.get("nome").trim(), equipe: f.get("equipe"), de: f.get("de"), ate: f.get("ate") };
      if (!x.nome) return false;
      banco.gravar("dependencia", { ...(d ? { id: d.id } : { feita: 0 }), projeto: p.id, ...x });
      desenhar();
    },
    d &&
      ((fechar) =>
        bt(
          "Apagar",
          () => {
            banco.apagar("dependencia", d.id);
            fechar();
            desenhar();
          },
          "alerta",
        )),
  );
}
