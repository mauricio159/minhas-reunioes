import * as Regras from "@sprintos/regras";
import { selo, topo } from "../componentes/basicos.ts";
import {
  SITUACOES,
  cardsDe,
  equipe,
  equipes,
  irSprint,
  membros,
  nomeMembro,
  novato,
  projetoDa,
  sprintAtual,
  sprintsDe,
} from "../consultas/sprints.ts";
import { compromissos, pessoaDo, pessoas } from "../consultas/pessoas.ts";
import { banco } from "../dados.ts";
import { avisar, confirmar, dialogo } from "../nucleo/avisos.ts";
import { bt, h } from "../nucleo/dom.ts";
import { ui } from "../nucleo/estado.ts";
import { desenhar, ir } from "../nucleo/navegacao.ts";
import { conta, dataCurta, hs, junta } from "../nucleo/texto.ts";
import { semEquipe } from "./painel/sprint.ts";
import { editarSprint } from "./sprint.ts";
import type { Dia, Equipe, Membro, Papel, Situacao } from "@sprintos/regras";

export function telaEquipe() {
  const eq = equipe();
  if (!eq) return semEquipe();
  const ms = membros(eq),
    s = sprintAtual(eq),
    au = banco
      .todos("ausencia")
      .filter((a) => ms.some((m) => m.id === a.membro))
      .sort((a, b) => b.de.localeCompare(a.de));
  return [
    topo(
      eq.nome,
      junta(`Jornada das ${eq.ini} h às ${eq.fim} h`, eq.horas + " h úteis por dia"),
      bt("Editar equipe", () => editarEquipe(eq)),
      bt("Outra equipe", () => editarEquipe(null)),
      bt("Adicionar pessoa", () => editarMembro(null, eq), "azul"),
    ),
    h(
      "div.colunas",
      h(
        "section",
        h("h2.sec", "Pessoas"),
        ms.length
          ? ms.map((m) =>
              h(
                "div.cartao.lugar",
                h(
                  "div",
                  h("b", m.nome, " ", novato(m) && selo("Novato")),
                  h("small", junta(m.papel === "QA" ? "QA" : "Dev", SITUACOES[m.status], m.email)),
                  h("small", ondeEsta(m)),
                ),
                h(
                  "div.acoes",
                  bt("Ver evolução", () => verPessoa(m.id), "suave"),
                  bt("Editar", () => editarMembro(m, eq)),
                ),
              ),
            )
          : h("p.suave", "Ninguém ainda"),
      ),
      h(
        "section",
        h("h2.sec", "Ausências"),
        h("div.acoes", ms.length > 0 && bt("Registrar ausência", () => novaAusencia(ms, eq), "suave")),
        au.map((a) =>
          h(
            "div.cartao",
            h("b", nomeMembro(a.membro)),
            h(
              "small",
              junta(
                dataCurta(a.de) + (a.ate && a.ate !== a.de ? " a " + dataCurta(a.ate) : ""),
                a.horas + " h por dia",
              ),
            ),
            h(
              "div",
              bt("Apagar", () => {
                const x = { ...a };
                banco.apagar("ausencia", a.id);
                desenhar();
                avisar("Ausência apagada", "Desfazer", () => {
                  banco.gravar("ausencia", x);
                  desenhar();
                });
              }),
            ),
          ),
        ),
        h("h2.sec", { style: "margin-top:28px" }, "Sprints"),
        !s && bt("Criar sprint", () => editarSprint(null, eq), "azul"),
        [...sprintsDe(eq)]
          .reverse()
          .map((x) =>
            h(
              "button.cartao",
              { type: "button", onclick: () => irSprint(x) },
              h("b", junta(projetoDa(x)?.nome, x.nome)),
              h(
                "small",
                junta(
                  dataCurta(x.inicio) + " a " + dataCurta(x.fim),
                  x.encerrada ? "encerrada" : "aberta",
                  conta(cardsDe(x.id).length, "card", "cards"),
                ),
              ),
            ),
          ),
      ),
    ),
  ];
}

/** As sprints abertas em que a pessoa está, em qualquer equipe. */
function ondeEsta(m: Membro) {
  const p = pessoaDo(m.id),
    l = p ? compromissos(p) : [];
  return l.length
    ? l.map((x) => `${hs(x.h)} por dia em ${junta(projetoDa(x.s)?.nome || x.eq.nome, x.s.nome)}`).join(", ")
    : "Fora das sprints abertas";
}

export function verPessoa(membro: string, tipo?: string) {
  ui.membroId = membro;
  ir({ v: "feedback", tipo });
}

export function editarEquipe(eq: Equipe | null) {
  const ano = new Date().getFullYear(),
    x = { ...Regras.PADRAO, feriados: [ano, ano + 1].flatMap(Regras.nacionais), ...eq };
  dialogo(
    eq ? "Editar equipe" : "Nova equipe",
    [
      h("label", "Nome", h("input", { name: "nome", required: true, maxlength: 80, value: eq?.nome || "" })),
      h(
        "div.dupla",
        h("label", "Começa às", h("input", { type: "number", name: "ini", min: 0, max: 22, value: x.ini })),
        h("label", "Termina às", h("input", { type: "number", name: "fim", min: 1, max: 24, value: x.fim })),
        h("label", "Almoço às", h("input", { type: "number", name: "almoco", min: 0, max: 23, value: x.almoco })),
        h(
          "label",
          "Horas úteis por dia, até 8",
          h("input", { type: "number", name: "horas", min: 1, max: 8, step: "0.5", value: Math.min(8, x.horas) }),
        ),
        h(
          "label",
          "Cards em andamento por pessoa",
          h("input", { type: "number", name: "limite", min: 1, max: 20, value: Regras.limiteDe(eq) }),
        ),
      ),
      h(
        "label",
        "Feriados, um por linha (dia/mês/ano)",
        h(
          "textarea",
          { name: "feriados", rows: 3, placeholder: "25/12/2026" },
          x.feriados.map((f) => f.split("-").reverse().join("/")).join("\n"),
        ),
      ),
    ],
    eq ? "Salvar" : "Criar equipe",
    (d) => {
      const y = {
        nome: d.get("nome").trim(),
        ini: Number(d.get("ini")),
        fim: Number(d.get("fim")),
        almoco: Number(d.get("almoco")),
        horas: Number(d.get("horas")),
        limite: Math.max(1, Math.round(Number(d.get("limite")) || Regras.LIMITE)),
        feriados: [] as Dia[],
      };
      if (!y.nome) return false;
      if (y.fim <= y.ini) {
        avisar("O fim da jornada precisa ser depois do início");
        return false;
      }
      for (const f of d
        .get("feriados")
        .split(/[\n,;]+/)
        .map((s) => s.trim())
        .filter(Boolean)) {
        const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(f),
          k = m && `${m[3]}-${m[2]!.padStart(2, "0")}-${m[1]!.padStart(2, "0")}`;
        if (!k || Regras.chave(Regras.deChave(k, 12)) !== k) {
          avisar("Não entendi a data " + f);
          return false;
        }
        if (!y.feriados.includes(k)) y.feriados.push(k);
      }
      y.feriados.sort();
      if (equipes().some((e) => e.id !== eq?.id && Regras.norma(e.nome) === Regras.norma(y.nome))) {
        avisar("Já existe uma equipe com esse nome");
        return false;
      }
      ui.equipeId = banco.gravar("equipe", eq ? { id: eq.id, ...y } : y).id;
      if (eq) desenhar();
      else ir({ v: "equipe" });
    },
    eq &&
      ((fechar) =>
        bt(
          "Apagar",
          () => {
            fechar();
            confirmar(
              "Apagar a equipe " + eq.nome + "?",
              "As sprints, os cards, as pessoas e os feedbacks dela também serão apagados.",
              "Apagar tudo",
              () => {
                banco.apagar("equipe", eq.id);
                ui.equipeId = "";
                desenhar();
              },
            );
          },
          "alerta",
        )),
  );
}

export function editarMembro(m: Membro | null, eq: Equipe) {
  const eu = m && pessoaDo(m.id),
    outras = pessoas().filter((p) => p.chave !== eu?.chave && !p.lugares.some((x) => x.equipe === eq.id));
  dialogo(
    m ? "Editar pessoa" : "Adicionar pessoa",
    [
      eu && eu.lugares.length > 1
        ? h(
            "p.suave",
            "Também está em " +
              eu.lugares
                .filter((x) => x.id !== m.id)
                .map((x) => banco.um("equipe", x.equipe)?.nome)
                .join(", ") +
              ". Os números dela aparecem juntos.",
          )
        : outras.length > 0 &&
          h(
            "label",
            "Já está em outra equipe?",
            h(
              "select",
              {
                name: "pessoa",
                onchange: (e) => {
                  const p = outras.find((x) => x.chave === e.target.value),
                    f = e.target.closest("form");
                  if (!p || !f) return;
                  f.querySelector<HTMLInputElement>("[name=nome]")!.value = p.nome;
                  f.querySelector<HTMLInputElement>("[name=email]")!.value ||= p.email;
                  f.querySelector<HTMLSelectElement>("[name=papel]")!.value = p.lugares[0]!.papel;
                },
              },
              h("option", { value: "" }, "Não, só nesta"),
              outras.map((p) =>
                h(
                  "option",
                  { value: p.chave },
                  junta(p.nome, p.lugares.map((x) => banco.um("equipe", x.equipe)?.nome).join(", ")),
                ),
              ),
            ),
          ),
      h(
        "label",
        "Nome",
        h("input", { name: "nome", required: true, maxlength: 80, list: "gente", value: m?.nome || "" }),
      ),
      h(
        "label",
        "E-mail usado nas reuniões (opcional)",
        h("input", { type: "email", name: "email", value: m?.email || "" }),
      ),
      h(
        "div.dupla",
        h(
          "label",
          "Papel",
          h(
            "select",
            { name: "papel" },
            [
              ["DEV", "Dev"],
              ["QA", "QA"],
            ].map(([v, n]) => h("option", { value: v, selected: m?.papel === v }, n)),
          ),
        ),
        h(
          "label",
          "Situação",
          h(
            "select",
            { name: "status" },
            Object.entries(SITUACOES).map(([v, n]) => h("option", { value: v, selected: m?.status === v }, n)),
          ),
        ),
      ),
      h(
        "label",
        "Sprints já feitas na equipe",
        h("input", { type: "number", min: 0, max: 999, name: "sprints", value: m ? m.sprints || 0 : 0 }),
      ),
      h("p.suave", "Com menos de duas, a pessoa aparece como novata."),
    ],
    m ? "Salvar" : "Adicionar",
    (d) => {
      const x = {
        nome: d.get("nome").trim(),
        email: d.get("email").trim(),
        papel: d.get("papel") as Papel,
        status: d.get("status") as Situacao,
        sprints: Number(d.get("sprints")) || 0,
      };
      if (!x.nome) return false;
      if (membros(eq).some((y) => y.id !== m?.id && Regras.norma(y.nome) === Regras.norma(x.nome))) {
        avisar("Já existe alguém com esse nome na equipe");
        return false;
      }
      const chave = d.get("pessoa");
      banco.gravar("membro", { equipe: eq.id, ...(m && { id: m.id }), ...x, ...(chave && { pessoa: chave }) });
      // Nome e e-mail são da pessoa: valem em todas as equipes dela.
      for (const y of pessoaDo(m?.id)?.lugares || [])
        if (y.id !== m?.id && (y.nome !== x.nome || y.email !== x.email))
          banco.gravar("membro", { id: y.id, nome: x.nome, email: x.email });
      desenhar();
    },
    m &&
      ((fechar) =>
        bt(
          "Apagar",
          () => {
            fechar();
            const temHistorico =
              banco.todos("card").some((c) => c.dev === m.id || c.qa === m.id) ||
              banco.todos("feedback").some((f) => f.membro === m.id && f.texto) ||
              banco.todos("combinado").some((c) => c.membro === m.id);
            if (temHistorico)
              return confirmar(
                "Tirar " + m.nome + " da equipe?",
                "Esta pessoa tem histórico na equipe. Ela fica como inativa, para os números e os combinados não se perderem.",
                "Deixar inativa",
                () => {
                  banco.gravar("membro", { id: m.id, status: "INATIVO" });
                  desenhar();
                },
              );
            confirmar(
              "Apagar " + m.nome + "?",
              "As ausências dela nesta equipe também serão apagadas.",
              "Apagar",
              () => {
                banco.apagar("membro", m.id);
                desenhar();
              },
            );
          },
          "alerta",
        )),
  );
}

export function novaAusencia(ms: Membro[], eq: Equipe) {
  dialogo(
    "Registrar ausência",
    [
      h(
        "label",
        "Quem",
        h(
          "select",
          { name: "m" },
          ms.map((m) => h("option", { value: m.id }, m.nome)),
        ),
      ),
      h(
        "div.dupla",
        h("label", "De", h("input", { type: "date", name: "de", required: true, value: Regras.chave(Date.now()) })),
        h("label", "Até", h("input", { type: "date", name: "ate", required: true, value: Regras.chave(Date.now()) })),
        h(
          "label",
          "Horas por dia",
          h("input", { type: "number", name: "h", min: 0.5, max: 24, step: "0.5", required: true, value: eq.horas }),
        ),
      ),
    ],
    "Registrar",
    (d) => {
      if (d.get("ate") < d.get("de")) {
        avisar("O fim está antes do início");
        return false;
      }
      banco.gravar("ausencia", { membro: d.get("m"), de: d.get("de"), ate: d.get("ate"), horas: Number(d.get("h")) });
      desenhar();
    },
  );
}
