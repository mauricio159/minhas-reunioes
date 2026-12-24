import { abas, topo } from "../componentes/basicos.ts";
import { painel } from "../componentes/detalhe.ts";
import { linhaReuniao, porDia, vazioPeriodo } from "../componentes/linhas.ts";
import { PERIODOS, intervalo } from "../consultas/agenda.ts";
import { banco } from "../dados.ts";
import { avisar, dialogo } from "../nucleo/avisos.ts";
import { bt, h } from "../nucleo/dom.ts";
import { ui } from "../nucleo/estado.ts";
import { escolher, escolherPeriodo } from "../nucleo/navegacao.ts";
import { deCampo, paraCampo, zero } from "../nucleo/texto.ts";
import type { Reuniao } from "@sprintos/regras";
import type { Mudanca } from "@sprintos/dados";

export const TIPOS_REUNIAO = [
  "Reunião",
  "Daily",
  "Planejamento",
  "Revisão",
  "Retrospectiva",
  "1:1",
  "Alinhamento",
  "Acompanhamento",
  "Apresentação",
  "Treinamento",
  "Entrevista",
  "Equipe",
  "Externa",
  "Compromisso",
];

export function editarReuniao(r: Reuniao | null, base: Mudanca<"reuniao"> = {}) {
  const ini = r?.inicio || zero(Date.now()).getTime() + 9 * 3600000;
  dialogo(
    r ? "Editar reunião" : "Registrar reunião",
    [
      h("label", "Título", h("input", { name: "titulo", required: true, maxlength: 300, value: r?.titulo || "" })),
      h(
        "div.dupla",
        h(
          "label",
          "Início",
          h("input", { type: "datetime-local", name: "inicio", required: true, value: paraCampo(ini) }),
        ),
        h(
          "label",
          "Fim",
          h("input", {
            type: "datetime-local",
            name: "fim",
            required: true,
            value: paraCampo(r?.fim || ini + 3600000),
          }),
        ),
      ),
      h(
        "div.dupla",
        h(
          "label",
          "Tipo",
          h(
            "select",
            { name: "tipo" },
            TIPOS_REUNIAO.map((n) => h("option", { value: n, selected: (r?.tipo || "Reunião") === n }, n)),
          ),
        ),
        h(
          "label",
          "Participantes, separados por vírgula",
          h("input", { name: "pessoas", list: "gente", value: (r?.pessoas || []).map((p) => p.n).join(", ") }),
        ),
      ),
    ],
    r ? "Salvar" : "Registrar",
    (d) => {
      const velhas = r?.pessoas || [];
      const x = {
        titulo: d.get("titulo").trim(),
        inicio: deCampo(d.get("inicio")),
        fim: deCampo(d.get("fim")),
        tipo: d.get("tipo"),
        pessoas: d
          .get("pessoas")
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
          .map((n) => velhas.find((p) => p.n === n) || { n, e: "", r: 0, o: false }),
      };
      if (!x.titulo) return false;
      if (x.fim < x.inicio) {
        avisar("O fim está antes do início");
        return false;
      }
      const n = banco.gravar("reuniao", r ? { id: r.id, ...x } : { projeto: null, local: "", ...base, ...x });
      escolher("reuniao", n.id);
    },
  );
}

export function telaReunioes() {
  const [de, ate] = intervalo(ui.periodo),
    l =
      ui.periodo === "antes"
        ? banco
            .todos("reuniao")
            .filter((r) => r.inicio < ate)
            .sort((a, b) => b.inicio - a.inicio)
        : [];
  const dentro = ui.periodo === "antes" ? l.slice(0, 200).map((r) => linhaReuniao(r, true)) : porDia(de, ate, false);
  return [
    topo(
      "Reuniões",
      "As da agenda do celular chegam sozinhas, menos as pessoais. Você também pode registrar uma aqui.",
      bt("Registrar reunião", () => editarReuniao(null), "azul"),
    ),
    abas([...PERIODOS, ["antes", "Passadas"]], ui.periodo, escolherPeriodo, "Período"),
    h(
      "section",
      !dentro.length ? h("p.vazio", vazioPeriodo()) : ui.periodo === "antes" ? h("div.lista", dentro) : dentro,
    ),
    painel(),
  ];
}
