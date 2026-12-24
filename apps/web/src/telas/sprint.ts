import * as Regras from "@sprintos/regras";
import { dicaCompromisso } from "../componentes/previsao.ts";
import { cardsDe, ehSafe, equipes, irSprint, mediaSprint, membros, metaDe, sprintsDe } from "../consultas/sprints.ts";
import { banco } from "../dados.ts";
import { avisar, confirmar, dialogo } from "../nucleo/avisos.ts";
import { bt, h } from "../nucleo/dom.ts";
import { desenhar, ir } from "../nucleo/navegacao.ts";
import { conta, hs, junta } from "../nucleo/texto.ts";
import { editarEquipe } from "./equipe.ts";
import { feedbackDe } from "./feedback.ts";
import type { Equipe, Projeto, Reuniao, Sprint } from "@sprintos/regras";
import type { Formulario } from "../nucleo/avisos.ts";

/** Reunião dentro da sprint: de qual equipe, com quem foi o 1:1 e quanto ela tira da capacidade. */
export function ligacaoSprint(r: Reuniao) {
  const es = equipes(),
    todos = banco.todos("membro");
  if (!es.length) return null;
  const auto = Regras.equipeDa({ ...r, equipe: null }, es, todos),
    id = Regras.equipeDa(r, es, todos),
    eq = banco.um("equipe", id),
    ms = membros(eq);
  const m = eq && Regras.membroDa(r, ms),
    devs = ms.filter((x) => x.papel === "DEV" && x.status === "ATIVO"),
    la = Regras.presentes(r, ms),
    n = la.length ? la.filter((x) => devs.includes(x)).length : devs.length;
  const horas = eq ? Regras.horas([[r.inicio, r.fim]], eq) : 0;
  return h(
    "div",
    h(
      "div.dupla",
      h(
        "label",
        "Equipe da sprint",
        h(
          "select",
          {
            onchange: (e) => {
              banco.gravar("reuniao", { id: r.id, equipe: e.target.value || null, membro: null });
              desenhar();
            },
          },
          h(
            "option",
            { value: "", selected: !r.equipe },
            "Automático: " + (banco.um("equipe", auto)?.nome || "nenhuma"),
          ),
          es.map((e) => h("option", { value: e.id, selected: r.equipe === e.id }, e.nome)),
          h("option", { value: "-", selected: r.equipe === "-" }, "Nenhuma"),
        ),
      ),
      eq &&
        h(
          "label",
          "Conversa 1:1 com",
          h(
            "select",
            {
              onchange: (e) => {
                banco.gravar("reuniao", { id: r.id, membro: e.target.value });
                desenhar();
              },
            },
            h("option", { value: "-" }, "Não é 1:1"),
            ms.map((x) => h("option", { value: x.id, selected: m?.id === x.id }, x.nome)),
          ),
        ),
    ),
    eq &&
      h(
        "p.suave",
        { style: "margin-top:8px" },
        junta(
          horas > 0 && n > 0
            ? `Tira ${hs(horas)} de ${conta(n, "dev", "devs")} na capacidade`
            : "Não muda a capacidade",
          m && "as anotações entram no feedback de " + m.nome,
        ),
      ),
  );
}

/** Uma sprint ainda não salva. */
export type RascunhoSprint = Pick<Sprint, "nome" | "inicio" | "fim" | "meta" | "ip"> & {
  projeto?: string | null;
};

export const camposSprint = (x: RascunhoSprint) => [
  h(
    "label",
    "Projeto",
    h(
      "select",
      {
        name: "projeto",
        onchange: (e) => {
          const ip = e.target.closest("form")?.querySelector<HTMLElement>(".ip");
          if (ip) ip.hidden = !ehSafe(e.target.value);
        },
      },
      h("option", { value: "" }, "Sem projeto"),
      banco
        .todos("projeto")
        .filter((p) => !p.fim || p.id === x.projeto)
        .map((p) => h("option", { value: p.id, selected: p.id === x.projeto }, p.nome)),
    ),
  ),
  h("label", "Nome", h("input", { name: "nome", required: true, maxlength: 80, value: x.nome })),
  h(
    "div.dupla",
    h("label", "Início", h("input", { type: "date", name: "inicio", required: true, value: x.inicio })),
    h("label", "Fim", h("input", { type: "date", name: "fim", required: true, value: x.fim })),
  ),
  h(
    "label",
    "Meta de horas por card",
    h("input", { type: "number", name: "meta", min: 0.5, step: "0.5", required: true, value: x.meta }),
  ),
  h(
    "label.ip.linha-marca",
    { hidden: !ehSafe(x.projeto) },
    h("input", { type: "checkbox", name: "ip", checked: !!x.ip }),
    "Iteração de inovação e planejamento (IP) do SAFe",
  ),
];

/** O que foi preenchido; null (com aviso) se algo não está certo. */
export function lerSprint(d: Formulario) {
  const projeto = d.get("projeto") || null;
  const x = {
    nome: d.get("nome").trim(),
    inicio: d.get("inicio"),
    fim: d.get("fim"),
    meta: Number(d.get("meta")),
    projeto,
    ip: d.get("ip") && ehSafe(projeto) ? 1 : 0,
  };
  if (!x.nome) return null;
  if (x.fim < x.inicio) {
    avisar("O fim está antes do início");
    return null;
  }
  if (Regras.dias(x.inicio, x.fim).length > 120) {
    avisar("A sprint passa de 120 dias. Confira as datas");
    return null;
  }
  return x;
}

export function editarSprint(s: Sprint | null, eq: Equipe, projeto?: string | null | undefined) {
  const h0 = Regras.chave(Date.now()),
    ultima = sprintsDe(eq)
      .filter((x) => projeto === undefined || x.projeto === projeto)
      .pop();
  // Sem escolha e com um só projeto aberto, a primeira sprint é dele.
  const unico = banco.todos("projeto").filter((p) => !p.fim);
  projeto ??= unico.length === 1 ? unico[0]!.id : null;
  const x: RascunhoSprint =
    s ||
    (ultima
      ? { ...Regras.proxima(ultima, eq), meta: metaDe(ultima), projeto: ultima.projeto }
      : { nome: ehSafe(projeto) ? "Iteração 1" : "Sprint 1", inicio: h0, fim: Regras.mais(h0, 13), meta: 8, projeto });
  dialogo(
    s ? "Editar sprint" : equipes().length > 1 ? "Nova sprint de " + eq.nome : "Nova sprint",
    [...camposSprint(x), dicaCompromisso(eq, x.meta)],
    s ? "Salvar" : "Criar sprint",
    (d) => {
      const y = lerSprint(d);
      if (!y) return false;
      // Os cards acompanham o projeto da sprint, menos os que a pessoa pôs em outro.
      if (s)
        for (const c of cardsDe(s.id))
          if ((c.projeto || null) === (s.projeto || null)) banco.gravar("card", { id: c.id, projeto: y.projeto });
      const nova = banco.gravar("sprint", s ? { id: s.id, ...y } : { equipe: eq.id, encerrada: 0, ...y });
      if (s) desenhar();
      else irSprint(nova, "board");
    },
    s &&
      ((fechar) =>
        bt(
          "Apagar",
          () => {
            fechar();
            confirmar(
              "Apagar " + s.nome + "?",
              conta(cardsDe(s.id).length, "card", "cards") + " e os feedbacks desta sprint também serão apagados.",
              "Apagar",
              () => {
                banco.apagar("sprint", s.id);
                ir({ v: "equipe" });
              },
            );
          },
          "alerta",
        )),
  );
}

/** Sprint criada de dentro do projeto: pede a equipe só quando há dúvida. */
export function sprintNoProjeto(p: Projeto) {
  const es = equipes();
  if (!es.length) {
    avisar("Primeiro, crie a equipe que vai fazer as sprints");
    return editarEquipe(null);
  }
  if (es.length === 1) return editarSprint(null, es[0]!, p.id);
  dialogo(
    "Qual equipe faz esta sprint?",
    h(
      "label",
      "Equipe",
      h(
        "select",
        { name: "e" },
        es.map((e) => h("option", { value: e.id }, e.nome)),
      ),
    ),
    "Continuar",
    (d) => {
      const eq = es.find((e) => e.id === d.get("e"));
      if (eq) setTimeout(() => editarSprint(null, eq, p.id));
    },
  );
}

/** Encerra, leva o que não ficou pronto e guarda os cards prontos na sprint antiga. */
export function concluir(s: Sprint, eq: Equipe) {
  const cs = cardsDe(s.id),
    leva = cs.filter((c) => c.status !== "DONE"),
    real = mediaSprint(s, eq),
    sem = membros(eq).filter((m) => m.status === "ATIVO" && !feedbackDe(m.id, s.id)?.texto);
  const x: RascunhoSprint = {
    ...Regras.proxima(s, eq),
    projeto: s.projeto,
    meta: real ? Math.round(real * 2) / 2 || 0.5 : metaDe(s),
  };
  dialogo(
    "Concluir " + s.nome,
    [
      h(
        "p",
        `${conta(cs.length - leva.length, "card pronto fica", "cards prontos ficam")} no histórico. ${leva.length ? conta(leva.length, "card vai", "cards vão") + " para a próxima sprint, com todo o registro." : ""}`,
      ),
      sem.length > 0 && h("div.faixa", "Ainda sem feedback: " + sem.map((m) => m.nome).join(", ")),
      h("h3", "Próxima sprint"),
      camposSprint(x),
      dicaCompromisso(eq, x.meta, leva.length),
      real && h("p.suave", "A meta sugerida é a média desta sprint."),
    ],
    "Concluir e iniciar a próxima",
    (d) => {
      const y = lerSprint(d);
      if (!y) return false;
      const n = banco.gravar("sprint", { equipe: eq.id, encerrada: 0, ...y });
      for (const c of leva)
        banco.gravar("card", {
          id: c.id,
          sprint: n.id,
          projeto: (c.projeto || null) === (s.projeto || null) ? n.projeto : c.projeto,
          transbordos: (c.transbordos || 0) + 1,
        });
      for (const m of membros(eq))
        if (m.status === "ATIVO") banco.gravar("membro", { id: m.id, sprints: (m.sprints || 0) + 1 });
      banco.gravar("sprint", { id: s.id, encerrada: Date.now(), levou: leva.length });
      irSprint(n);
    },
  );
}
