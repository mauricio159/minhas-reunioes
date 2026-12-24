import * as Regras from "@sprintos/regras";
import { linhaTarefa } from "../componentes/linhas.ts";
import { gargalos } from "../consultas/gargalos.ts";
import { pessoas } from "../consultas/pessoas.ts";
import { cardsDe, numeros, sprintsDe } from "../consultas/sprints.ts";
import { banco } from "../dados.ts";
import { avisar, dialogo } from "../nucleo/avisos.ts";
import { bt, h } from "../nucleo/dom.ts";
import { desenhar } from "../nucleo/navegacao.ts";
import { conta, junta, nomeDia } from "../nucleo/texto.ts";
import { contato } from "./tarefas.ts";
import type { Equipe, Sprint, Tarefa } from "@sprintos/regras";

const acoesDe = (s: Sprint): Tarefa[] => (s.retro?.acoes || []).flatMap((id) => banco.um("tarefa", id) || []);

/** Onde a ação de melhoria pesa: a sprint seguinte da mesma equipe; sem ela, a própria. */
const seguinte = (s: Sprint, eq: Equipe) => sprintsDe(eq).find((x) => !x.encerrada && x.inicio > s.inicio) || s;

/** O que foi bem, o que mudar e o que fazer a respeito. Os números sugerem as ações. */
export function editarRetro(s: Sprint) {
  const eq = banco.um("equipe", s.equipe);
  if (!eq) return;
  const r = s.retro,
    antes = sprintsDe(eq)
      .filter((x) => x.encerrada && x.inicio < s.inicio)
      .at(-1),
    prontos = cardsDe(s.id).filter((c) => c.status === "DONE").length,
    provavel = r?.alcance || Regras.alcanceProvavel(prontos, cardsDe(s.id).length + (s.levou || 0)),
    dicas = gargalos(numeros(s, eq), eq, antes).dicas;
  dialogo(
    "Retrospectiva de " + s.nome,
    [
      s.objetivo && [
        h("div", h("small.suave", "Objetivo"), h("p", s.objetivo)),
        h(
          "label",
          "Foi alcançado?",
          h(
            "select",
            { name: "alcance" },
            Object.entries(Regras.ALCANCE).map(([v, n]) =>
              h("option", { value: v, selected: Number(v) === provavel }, n),
            ),
          ),
        ),
      ],
      dicas.length > 0 &&
        h(
          "fieldset",
          h("legend", "Os números sugerem"),
          dicas.map((d, i) =>
            h(
              "label.sugestao",
              h("input", { type: "checkbox", name: "d" + i }),
              h("span", h("b", d.titulo), h("small", d.texto)),
            ),
          ),
          h("small.suave", "O que você marcar vira ação."),
        ),
      h("label", "O que funcionou", h("textarea", { name: "bem", rows: 2, value: r?.bem || "" })),
      h("label", "O que mudar", h("textarea", { name: "mudar", rows: 2, value: r?.mudar || "" })),
      h(
        "label",
        "Outras ações, uma por linha",
        h("textarea", { name: "acoes", rows: 3, placeholder: "Revisar PR todo dia às 11h @Ana" }),
      ),
    ],
    "Salvar",
    (d) => {
      const alvo = seguinte(s, eq),
        gente = pessoas(),
        novas = [
          ...dicas.filter((_, i) => d.get("d" + i)).map((x) => ({ titulo: x.acao, quando: 0, nome: "", email: "" })),
          ...d
            .get("acoes")
            .split("\n")
            .map((x) => x.trim())
            .filter(Boolean)
            .map((x) => {
              const c = Regras.capturar(
                  x,
                  Date.now(),
                  gente.map((p) => p.nome),
                ),
                p = gente[c.pessoa];
              return { titulo: c.titulo, quando: c.quando, nome: p?.nome || "", email: p?.email || "" };
            }),
        ];
      const ids = novas.map(
        (x) =>
          banco.gravar("tarefa", {
            titulo: x.titulo,
            projeto: alvo.projeto,
            reuniao: null,
            responsavel: x.nome,
            contato: x.nome ? x.email || contato(x.nome) : "",
            prazo: x.quando || Regras.deChave(alvo.fim, 18),
            aviso: 60,
            estado: 0,
            adiamentos: 0,
            fim: 0,
            tipo: "melhoria",
            sprint: alvo.id,
          }).id,
      );
      banco.gravar("sprint", {
        id: s.id,
        retro: {
          alcance: s.objetivo ? Number(d.get("alcance")) || 1 : 0,
          bem: d.get("bem").trim(),
          mudar: d.get("mudar").trim(),
          acoes: [...(r?.acoes || []), ...ids],
          em: Date.now(),
        },
      });
      desenhar();
      avisar(
        ids.length ? conta(ids.length, "ação criada", "ações criadas") + " em " + alvo.nome : "Retrospectiva salva",
      );
    },
  );
}

/** O objetivo, o que se aprendeu e em que pé estão as ações, inclusive as da retrospectiva anterior. */
export function blocoRetro(s: Sprint, eq: Equipe) {
  const antes = sprintsDe(eq)
      .filter((x) => x.encerrada && x.inicio < s.inicio && x.retro)
      .at(-1),
    r = s.retro,
    lista = (l: Tarefa[]) =>
      l.map((t) => linhaTarefa(t, junta(t.responsavel || "Você", t.prazo > 0 && nomeDia(t.prazo)))),
    feitas = (l: Tarefa[]) => l.filter((t) => t.estado === 1).length,
    minhas = acoesDe(s),
    velhas = antes ? acoesDe(antes) : [];
  if (!r && !velhas.length && !s.encerrada) return null;
  return h(
    "section",
    h(
      "div.sec-acao",
      h("h2.sec", "Melhoria contínua"),
      (s.encerrada > 0 || r) && bt(r ? "Editar retrospectiva" : "Fazer retrospectiva", () => editarRetro(s), "suave"),
    ),
    velhas.length > 0 && [
      h("h3.dia", `Ações de ${antes!.nome}, ${feitas(velhas)} de ${velhas.length}`),
      h("div.lista", lista(velhas)),
    ],
    r && [
      h(
        "div.dupla.aprendizado",
        r.bem && h("div", h("small", "Funcionou"), h("p", r.bem)),
        r.mudar && h("div", h("small", "Mudar"), h("p", r.mudar)),
      ),
      minhas.length > 0 && [
        h("h3.dia", `Ações desta sprint, ${feitas(minhas)} de ${minhas.length}`),
        h("div.lista", lista(minhas)),
      ],
    ],
    !r && s.encerrada > 0 && h("p.suave", "O que funcionou, o que mudar e as ações que vão para a próxima sprint."),
  );
}

/** O objetivo da sprint numa linha, com o resultado quando já se sabe. */
export const objetivo = (s: Sprint) =>
  s.objetivo
    ? h(
        "p.objetivo",
        h("b", "Objetivo: "),
        s.objetivo,
        s.retro?.alcance
          ? h("span.etiqueta" + (s.retro.alcance === 3 ? ".ruim" : ""), Regras.ALCANCE[s.retro.alcance]!)
          : "",
      )
    : null;
