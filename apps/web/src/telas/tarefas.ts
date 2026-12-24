import * as Regras from "@sprintos/regras";
import { abas, topo } from "../componentes/basicos.ts";
import { abrirCaptura } from "../componentes/captura.ts";
import { painel } from "../componentes/detalhe.ts";
import { infoTarefa, linhaTarefa } from "../componentes/linhas.ts";
import { tarefas } from "../consultas/agenda.ts";
import { abertas, nomeSprint } from "../consultas/sprints.ts";
import { pessoas } from "../consultas/pessoas.ts";
import { daTarefa, doDia } from "../consultas/retorno.ts";
import { banco } from "../dados.ts";
import { avisar, dialogo } from "../nucleo/avisos.ts";
import { bt, h } from "../nucleo/dom.ts";
import { ui } from "../nucleo/estado.ts";
import { desenhar, escolher } from "../nucleo/navegacao.ts";
import { DIA, deCampo, junta, longo, paraCampo, zero } from "../nucleo/texto.ts";
import type { Tarefa } from "@sprintos/regras";
import type { Mudanca } from "@sprintos/dados";
import type { Formulario } from "../nucleo/avisos.ts";

export function mudarTarefa(t: Tarefa, e: number) {
  const antes = { id: t.id, estado: t.estado, fim: t.fim };
  banco.gravar("tarefa", { id: t.id, estado: e, fim: e ? Date.now() : 0 });
  desenhar();
  avisar(junta(["Tarefa reaberta", "Concluída", "Tarefa cancelada"][e], doDia()), "Desfazer", () => {
    banco.gravar("tarefa", antes);
    desenhar();
  });
}

export function adiar(t: Tarefa) {
  dialogo(
    "Adiar para",
    h(
      "label",
      "Novo prazo",
      h("input", {
        type: "datetime-local",
        name: "p",
        required: true,
        value: paraCampo(Math.max(Date.now(), t.prazo || 0) + DIA),
      }),
    ),
    "Adiar",
    (d) => {
      banco.gravar("tarefa", {
        id: t.id,
        prazo: deCampo(d.get("p")),
        estado: 0,
        fim: 0,
        adiamentos: (t.adiamentos || 0) + (t.prazo ? 1 : 0),
      });
      desenhar();
      avisar("Adiada. " + daTarefa(banco.um("tarefa", t.id)!));
    },
  );
}

export function novaTarefa(base: Mudanca<"tarefa"> = {}) {
  const amanha = zero(Date.now() + DIA).getTime() + 9 * 3600000;
  dialogo(
    "Nova tarefa",
    camposTarefa({ titulo: base.titulo || "", responsavel: "", prazo: amanha, aviso: 60, projeto: null, ...base }),
    "Criar tarefa",
    (d) => {
      const t = lerTarefa(d);
      if (!t.titulo) return false;
      const x = banco.gravar("tarefa", {
        reuniao: null,
        contato: contato(t.responsavel, base.reuniao),
        estado: 0,
        adiamentos: 0,
        fim: 0,
        ...base,
        ...t,
      });
      if (ui.tela.v === "projeto" || ui.sel) desenhar();
      else escolher("tarefa", x.id);
      avisar("Tarefa criada. " + daTarefa(x));
    },
  );
}

/** E-mail da pessoa, achado na reunião ou em outra tarefa dela. */
export function contato(nome: string, reuniao?: string | null | undefined) {
  const p = (banco.um("reuniao", reuniao)?.pessoas || []).find((x) => x.n === nome);
  return p?.e || banco.todos("tarefa").find((t) => t.responsavel === nome && t.contato)?.contato || "";
}

export function camposTarefa(t: Mudanca<"tarefa">) {
  const gente = new Set(
    [
      ...(banco.um("reuniao", t.reuniao)?.pessoas || []).map((p) => p.n),
      ...pessoas().map((p) => p.nome),
      ...banco.todos("tarefa").map((x) => x.responsavel),
    ].filter(Boolean),
  );
  const projetos = banco.todos("projeto").filter((p) => !p.fim || p.id === t.projeto),
    ss = abertas(),
    daSprint = banco.um("sprint", t.sprint);
  if (daSprint && !ss.includes(daSprint)) ss.push(daSprint);
  return [
    h(
      "label",
      "O que precisa ser feito?",
      h("input", { name: "titulo", required: true, maxlength: 300, value: t.titulo }),
    ),
    h(
      "div.dupla",
      h(
        "label",
        "Tipo",
        h(
          "select",
          { name: "tipo" },
          h("option", { value: "" }, t.reuniao ? "Veio de uma reunião" : "Ação pontual"),
          h("option", { value: "sustentacao", selected: t.tipo === "sustentacao" }, "Sustentação"),
        ),
      ),
      ss.length > 0 &&
        h(
          "label",
          "Conta na sprint",
          h(
            "select",
            { name: "sprint" },
            h("option", { value: "" }, "Pelo projeto e pelo prazo"),
            ss.map((s) => h("option", { value: s.id, selected: s.id === t.sprint }, nomeSprint(s))),
          ),
        ),
    ),
    h(
      "div.dupla",
      h("label", "Prazo", h("input", { type: "datetime-local", name: "prazo", value: paraCampo(t.prazo) })),
      h(
        "label",
        "Avisar no celular",
        h(
          "select",
          { name: "aviso" },
          [
            [0, "Na hora"],
            [60, "1 hora antes"],
            [1440, "1 dia antes"],
            [-1, "Não avisar"],
          ].map(([v, n]) => h("option", { value: v, selected: Number(t.aviso) === v }, n)),
        ),
      ),
    ),
    h(
      "label",
      "Horas previstas (opcional)",
      h("input", {
        type: "number",
        name: "horas",
        min: 0,
        max: 400,
        step: "0.5",
        placeholder: "Entram na previsão da sprint",
        value: t.minutos ? t.minutos / 60 : "",
      }),
    ),
    h(
      "div.dupla",
      h(
        "label",
        "Responsável",
        h("input", { name: "responsavel", list: "gente", placeholder: "Você", value: t.responsavel || "" }),
        h(
          "datalist",
          { id: "gente" },
          [...gente].map((n) => h("option", { value: n })),
        ),
      ),
      h(
        "label",
        "Projeto",
        h(
          "select",
          { name: "projeto" },
          h("option", { value: "" }, "Tarefa avulsa"),
          projetos.map((p) => h("option", { value: p.id, selected: p.id === t.projeto }, p.nome)),
        ),
      ),
    ),
  ];
}

/** O que foi preenchido em camposTarefa. */
export const lerTarefa = (d: Formulario) => ({
  titulo: d.get("titulo").trim(),
  prazo: deCampo(d.get("prazo")),
  aviso: Number(d.get("aviso")),
  responsavel: d.get("responsavel").trim(),
  projeto: d.get("projeto") || null,
  tipo: d.get("tipo") as Tarefa["tipo"],
  sprint: d.get("sprint") || null,
  minutos: Math.max(0, Math.round(Number(d.get("horas")) * 60) || 0),
});

export function telaAvulsas() {
  const o = ui.origem,
    l = tarefas((t) => (o === "avulsas" ? !t.projeto : !o || Regras.origem(t) === o)),
    ab = l.filter((t) => t.estado === 0),
    ou = l
      .filter((t) => t.estado)
      .sort((a, b) => b.fim - a.fim)
      .slice(0, 30);
  return [
    topo(
      "Tarefas",
      "O que apareceu fora do backlog: ações pontuais, sustentação e o que saiu das reuniões",
      bt("Nova tarefa", () => abrirCaptura(), "azul"),
    ),
    abas(
      [
        ["", "Todas"],
        ["reuniao", "De reunião"],
        ["sustentacao", "Sustentação"],
        ["melhoria", "Melhorias"],
        ["pontual", "Pontuais"],
        ["avulsas", "Sem projeto"],
      ],
      o,
      (v) => {
        ui.origem = v;
        ui.sel = null;
        desenhar();
      },
      "De onde vieram",
    ),
    h(
      "section",
      ab.length
        ? h(
            "div.lista",
            ab.map((t) => linhaTarefa(t, infoTarefa(t, true))),
          )
        : h("p.vazio", "Nenhuma tarefa aberta"),
      ou.length > 0 &&
        h(
          "details",
          h("summary", "Encerradas, " + ou.length),
          h(
            "div.lista",
            ou.map((t) => linhaTarefa(t, t.estado === 1 ? "Concluída em " + longo(t.fim) : "Cancelada")),
          ),
        ),
    ),
    painel(),
  ];
}
