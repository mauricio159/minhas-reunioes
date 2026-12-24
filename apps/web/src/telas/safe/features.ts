import * as Regras from "@sprintos/regras";
import type { Feature, Projeto } from "@sprintos/regras";
import { linhaCard } from "../../componentes/linhas.ts";
import { NOTAS, cardsDaFeature, featuresDe, iteracoesDe } from "../../consultas/safe.ts";
import { abertas } from "../../consultas/sprints.ts";
import { banco } from "../../dados.ts";
import { avisar, dialogo } from "../../nucleo/avisos.ts";
import { bt, h } from "../../nucleo/dom.ts";
import { desenhar } from "../../nucleo/navegacao.ts";
import { conta, junta } from "../../nucleo/texto.ts";
import { criarCard, gravarCard } from "../card.ts";

/** Nome da iteração e da equipe em que a feature está prevista. */
const previstaEm = (f: Feature) => {
  const s = banco.um("sprint", f.sprint);
  return s ? junta(s.nome, banco.um("equipe", s.equipe)?.nome) : "";
};
const nota = (n: number) => n.toLocaleString("pt-BR", { maximumFractionDigits: 1 });

/** Quanto da feature está pronto, pelos cards dela. */
export function andamento(f: Feature) {
  const cs = cardsDaFeature(f);
  return { cs, prontos: cs.filter((c) => c.status === "DONE").length };
}

/** Features em ordem de prioridade, cada uma com o andamento dos cards. */
export function features(p: Projeto) {
  const l = featuresDe(p);
  return h(
    "section",
    h("h2.sec", junta("Features", l.length > 0 && "da mais prioritária para a menos")),
    l.length
      ? h(
          "div.grade",
          l.map((f) => cartaoFeature(p, f)),
        )
      : h("p.suave", "O que o PI entrega para quem usa. Cada feature se divide em cards."),
    h(
      "div.acoes",
      { style: "margin-top:10px" },
      bt("Criar feature", () => editarFeature(p, null), "suave"),
    ),
  );
}

/** `noQuadro`: a posição já diz a iteração e a equipe. */
export function cartaoFeature(p: Projeto, f: Feature, noQuadro = false) {
  const { cs, prontos } = andamento(f);
  return h(
    "button.cartao",
    { type: "button", onclick: () => abrirFeature(p, f.id) },
    h("b", f.nome),
    h(
      "small",
      junta(
        "prioridade " + nota(Regras.wsjf(f)),
        cs.length ? prontos + " de " + conta(cs.length, "card pronto", "cards prontos") : "sem cards",
        !noQuadro && previstaEm(f),
      ),
    ),
    cs.length > 0 && h("div.trilho", h("i", { style: `width:${(prontos / cs.length) * 100}%` })),
  );
}

/** Benefício, aceite e cards da feature. */
function abrirFeature(p: Projeto, id: string) {
  const f = banco.um("feature", id);
  if (!f) return;
  const { cs } = andamento(f),
    campo = h("input", { name: "nome", maxlength: 300, placeholder: "O que precisa ser feito?" });
  dialogo(
    f.nome,
    [
      h("p.suave", junta("prioridade " + nota(Regras.wsjf(f)), previstaEm(f) || "sem iteração prevista")),
      f.beneficio && h("p", h("b", "Benefício: "), f.beneficio),
      f.aceite && h("p", { style: "white-space:pre-line" }, h("b", "Aceite: "), f.aceite),
      cs.length > 0 && h("div", h("h3", "Cards"), cs.map(linhaCard)),
      h("label", "Novo card desta feature", campo),
    ],
    "Criar card",
    () => {
      const nome = campo.value.trim();
      if (!nome) {
        campo.focus();
        return false;
      }
      const s = banco.um("sprint", f.sprint),
        x = { nome, projeto: p.id, feature: f.id };
      if (s && !s.encerrada) {
        gravarCard(x, s);
        desenhar();
        avisar("Card criado em " + s.nome);
      } else if (abertas().length) criarCard(x);
      else avisar("Crie uma iteração antes de criar cards");
    },
    (fechar) =>
      bt("Editar feature", () => {
        fechar();
        editarFeature(p, f);
      }),
  );
}

export function editarFeature(p: Projeto, f: Feature | null) {
  const escolha = (nome: string, campo: "valor" | "urgencia" | "reducao" | "tamanho", ajuda: string) =>
    h(
      "label",
      nome,
      h(
        "select",
        { name: campo, title: ajuda },
        NOTAS.map((n) => h("option", { value: n, selected: (f?.[campo] ?? 3) === n }, String(n))),
      ),
    );
  dialogo(
    f ? "Editar feature" : "Nova feature",
    [
      h("label", "Nome", h("input", { name: "nome", required: true, maxlength: 200, value: f?.nome || "" })),
      h(
        "label",
        "Benefício esperado",
        h("textarea", {
          name: "beneficio",
          rows: 2,
          placeholder: "O que melhora, e para quem",
          value: f?.beneficio || "",
        }),
      ),
      h(
        "label",
        "Critérios de aceite",
        h("textarea", { name: "aceite", rows: 2, placeholder: "Como saber que está pronta", value: f?.aceite || "" }),
      ),
      h(
        "div.dupla",
        escolha("Valor", "valor", "Quanto vale para quem usa e para o negócio"),
        escolha("Urgência", "urgencia", "Quanto se perde ao esperar"),
        escolha("Reduz risco", "reducao", "Quanto evita problemas ou abre caminhos"),
        escolha("Tamanho", "tamanho", "Esforço comparado às outras"),
      ),
      h("p.suave", "Prioridade = (valor + urgência + redução de risco) ÷ tamanho. Compare as features entre si."),
      h(
        "label",
        "Iteração prevista",
        h(
          "select",
          { name: "sprint" },
          h("option", { value: "" }, "Ainda sem iteração"),
          iteracoesDe(p)
            .filter((s) => !s.encerrada || s.id === f?.sprint)
            .map((s) =>
              h(
                "option",
                { value: s.id, selected: s.id === f?.sprint },
                junta(s.nome, banco.um("equipe", s.equipe)?.nome),
              ),
            ),
        ),
      ),
    ],
    f ? "Salvar" : "Criar feature",
    (d) => {
      const x = {
        nome: d.get("nome").trim(),
        beneficio: d.get("beneficio").trim(),
        aceite: d.get("aceite").trim(),
        valor: Number(d.get("valor")),
        urgencia: Number(d.get("urgencia")),
        reducao: Number(d.get("reducao")),
        tamanho: Number(d.get("tamanho")),
        sprint: d.get("sprint") || null,
      };
      if (!x.nome) return false;
      banco.gravar("feature", { ...(f && { id: f.id }), projeto: p.id, ...x });
      desenhar();
    },
    f &&
      ((fechar) =>
        bt(
          "Apagar",
          () => {
            banco.apagar("feature", f.id);
            fechar();
            desenhar();
            avisar("Feature apagada. Os cards dela continuam");
          },
          "alerta",
        )),
  );
}
