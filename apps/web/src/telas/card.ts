import * as Regras from "@sprintos/regras";
import { daParada, daSprint, doCard } from "../consultas/retorno.ts";
import { ESTADOS, abertas, membros, metaDe, nomeSprint } from "../consultas/sprints.ts";
import { featuresDoCard } from "../consultas/safe.ts";
import { naEquipe } from "../consultas/pessoas.ts";
import { banco } from "../dados.ts";
import { avisar, confirmar, dialogo } from "../nucleo/avisos.ts";
import { bt, h } from "../nucleo/dom.ts";
import { desenhar } from "../nucleo/navegacao.ts";
import { deCampo, diaHora, hs, junta, nomeDia, paraCampo } from "../nucleo/texto.ts";
import type { Card, Membro, Periodo, Sprint, Status } from "@sprintos/regras";
import type { Mudanca } from "@sprintos/dados";

/** Quais partes do card a pessoa deixou abertas. */
const aberto = { datas: false, reg: false };

const EM_BRANCO = {
  dev: "",
  qa: "",
  reuniao: null,
  status: "TODO",
  inicio: 0,
  fim: 0,
  qaIni: 0,
  qaFim: 0,
  prazo: 0,
  bloqueios: [],
  retrabalhos: [],
  logs: [],
  transbordos: 0,
} satisfies Mudanca<"card">;

/** Cria um card na sprint, com o que não foi informado em branco. */
export const gravarCard = (x: Mudanca<"card">, s: Sprint) =>
  banco.gravar("card", {
    ...EM_BRANCO,
    sprint: s.id,
    equipe: s.equipe,
    ...x,
    projeto: x.projeto || s.projeto || null,
  });

/** Card planejado, ainda sem sprint nem equipe. */
export const gravarNoBacklog = (x: Mudanca<"card">) =>
  banco.gravar("card", { ...EM_BRANCO, sprint: "", equipe: "", projeto: null, ...x });

/** Card vindo de uma reunião ou tarefa: vai para a sprint aberta da equipe; pergunta só se houver mais de uma. */
export function criarCard(x: Mudanca<"card">, eqId?: string | null | undefined, depois?: () => void) {
  const l = abertas(),
    dono = banco.um("membro", x.dev)?.equipe,
    doProjeto = l.filter((y) => x.projeto && y.projeto === x.projeto),
    daEquipe = l.filter((y) => y.equipe === (dono || eqId));
  const s =
    l.length === 1
      ? l[0]
      : doProjeto.length === 1
        ? doProjeto[0]
        : !doProjeto.length && daEquipe.length === 1
          ? daEquipe[0]
          : null;
  const fazer = (y: Sprint) => {
    // A pessoa pode estar nas duas equipes: vale o lugar dela na da sprint.
    if (dono && dono !== y.equipe) x = { ...x, dev: naEquipe(x.dev, y.equipe)?.id || "" };
    const c = gravarCard(x, y);
    depois?.();
    desenhar();
    avisar("Card criado. " + daSprint(y), "Abrir", () => abrirCard(c.id));
  };
  if (s) return fazer(s);
  dialogo(
    "Criar card em qual sprint?",
    h(
      "label",
      "Sprint",
      h(
        "select",
        { name: "s" },
        l.map((y) => h("option", { value: y.id }, nomeSprint(y))),
      ),
    ),
    "Criar card",
    (d) => {
      const y = l.find((y) => y.id === d.get("s"));
      if (y) fazer(y);
    },
  );
}

export function mudarStatus(c: Card, st: Status, depois: () => void = desenhar) {
  const antes = { ...c };
  const aplicar = (m: Mudanca<"card">) => {
    banco.gravar("card", m);
    depois();
    avisar(junta(ESTADOS[st], doCard(banco.um("card", c.id)!)), "Desfazer", () => {
      banco.gravar("card", antes);
      depois();
    });
  };
  if (st === "DOING" && (c.status === "REVIEW" || c.status === "DONE"))
    return registrarBug(c, depois, () => aplicar(Regras.mover(c, st)));
  if (st === "TODO" && c.inicio)
    return confirmar("Voltar para A fazer?", "As datas deste card serão apagadas.", "Voltar o card", () =>
      aplicar(Regras.mover(c, st)),
    );
  if (st === "DONE" && !c.qaIni)
    return confirmar("Fechar sem QA?", "Este card não passou pelo QA.", "Fechar sem QA", () =>
      aplicar(Regras.mover(c, st)),
    );
  aplicar(Regras.mover(c, st));
}

/** Bloqueio, desbloqueio e bug: grava, conta o efeito e deixa desfazer. */
function comRetorno(c: Card, muda: Mudanca<"card">, depois: () => void) {
  const antes = { ...c };
  banco.gravar("card", muda);
  depois();
  avisar(daParada(banco.um("card", c.id)!, antes), "Desfazer", () => {
    banco.gravar("card", antes);
    depois();
  });
}

export function registrarBug(c: Card, depois: () => void, semBug?: () => void) {
  dialogo(
    "Reabrir o card",
    h("label", "O que precisa ser corrigido?", h("input", { name: "m", required: true, maxlength: 300 })),
    "Registrar bug",
    (d) => {
      const m = d.get("m").trim();
      if (!m) return false;
      comRetorno(c, { ...Regras.bug(c, m), logs: [...(c.logs || []), { q: Date.now(), t: "Bug: " + m }] }, depois);
    },
    semBug &&
      ((fechar) =>
        bt("Só voltar, sem bug", () => {
          fechar();
          semBug();
        })),
  );
}

export function bloquear(c: Card, depois: () => void) {
  dialogo(
    "Bloquear card",
    h("label", "O que está impedindo?", h("input", { name: "m", required: true, maxlength: 300 })),
    "Bloquear",
    (d) => {
      const m = d.get("m").trim();
      if (!m) return false;
      comRetorno(
        c,
        {
          id: c.id,
          bloqueios: [...(c.bloqueios || []), { i: Date.now(), f: 0, m }],
          logs: [...(c.logs || []), { q: Date.now(), t: "Bloqueado: " + m }],
        },
        depois,
      );
    },
  );
}

function statusPelasDatas(x: Card, atual: Status, mexeuNoQa: boolean): Status {
  if (x.fim) return "DONE";
  if (x.qaIni && (!x.qaFim || atual === "REVIEW")) return "REVIEW";
  if (!x.inicio) return "TODO";
  return atual === "DONE" || atual === "TODO" || mexeuNoQa ? "DOING" : atual;
}

/** O card inteiro numa janela: cada mudança é salva na hora. */
export function abrirCard(id: string) {
  const corpo = h("div.janela"),
    d: HTMLDialogElement = h(
      "dialog.larga",
      {
        "aria-label": "Card",
        onclose: () => {
          d.remove();
          desenhar();
        },
      },
      corpo,
    );
  const pintar = () => {
    const c = banco.um("card", id);
    if (!c) return d.close();
    const s = banco.um("sprint", c.sprint),
      eq = banco.um("equipe", c.equipe),
      ms = membros(eq),
      t = Regras.tempos(c, eq),
      meta = metaDe(s),
      nota = Regras.notaCard(c, eq, meta),
      tr = Regras.bloqueado(c);
    const salvar = (x: Mudanca<"card">) => {
      const erro = Regras.conferir({ ...c, ...x });
      if (erro) {
        avisar(erro);
        return pintar();
      }
      banco.gravar("card", { id, ...x });
      pintar();
    };
    const data = (nome: string, k: "inicio" | "qaIni" | "qaFim" | "fim") =>
      h(
        "label",
        nome,
        h("input", {
          type: "datetime-local",
          value: paraCampo(c[k]),
          onchange: (e) => {
            const v = deCampo(e.target.value),
              x = { ...c, [k]: v };
            // A etapa acompanha as datas.
            salvar({ [k]: v, status: statusPelasDatas(x, c.status, k === "qaIni") });
          },
        }),
      );
    const gente = (nome: string, k: "dev" | "qa", l: Membro[], vazio: string) =>
      h(
        "label",
        nome,
        h(
          "select",
          { onchange: (e) => salvar({ [k]: e.target.value }) },
          h("option", { value: "" }, vazio),
          l
            .filter((m) => m.status !== "INATIVO" || m.id === c[k])
            .map((m) => h("option", { value: m.id, selected: c[k] === m.id }, m.nome)),
        ),
      );
    const periodos = (k: "bloqueios" | "retrabalhos", vazio: string) => {
      const l = c[k] || [],
        muda = (i: number, x: Partial<Periodo>) => salvar({ [k]: l.map((y, j) => (j === i ? { ...y, ...x } : y)) });
      return l.length
        ? l.map((x, i) =>
            h(
              "div.periodo",
              h("input", { "aria-label": "Motivo", value: x.m, onchange: (e) => muda(i, { m: e.target.value }) }),
              h("input", {
                type: "datetime-local",
                "aria-label": "Início",
                value: paraCampo(x.i),
                onchange: (e) => (deCampo(e.target.value) ? muda(i, { i: deCampo(e.target.value) }) : pintar()),
              }),
              h("input", {
                type: "datetime-local",
                "aria-label": "Fim",
                value: paraCampo(x.f),
                onchange: (e) => muda(i, { f: deCampo(e.target.value) }),
              }),
              bt("Apagar", () => salvar({ [k]: l.filter((_, j) => j !== i) })),
            ),
          )
        : h("p.suave", vazio);
    };
    const novo = h("input", { "aria-label": "Novo comentário", placeholder: "Registrar acompanhamento" }),
      r = banco.um("reuniao", c.reuniao),
      fs = featuresDoCard(c),
      y = corpo.scrollTop;
    corpo.replaceChildren(
      ...[
        h(
          "div.topo",
          h("input.titulo", {
            "aria-label": "Nome do card",
            value: c.nome,
            onchange: (e) => (e.target.value.trim() ? salvar({ nome: e.target.value.trim() }) : pintar()),
          }),
          bt("Fechar", () => d.close()),
        ),
        c.sprint &&
          h(
            "div.abas",
            { role: "group", "aria-label": "Status" },
            (Object.keys(ESTADOS) as Status[]).map((k) =>
              h(
                "button",
                {
                  type: "button",
                  "aria-pressed": String(c.status === k),
                  onclick: () => c.status !== k && mudarStatus(c, k, pintar),
                },
                ESTADOS[k],
              ),
            ),
          ),
        h(
          "div.acoes",
          tr
            ? bt(
                "Desbloquear",
                () =>
                  comRetorno(c, { id, bloqueios: c.bloqueios.map((b) => (b.f ? b : { ...b, f: Date.now() })) }, pintar),
                "azul",
              )
            : c.sprint && c.status !== "DONE" && bt("Bloquear", () => bloquear(c, pintar), "alerta"),
          (c.status === "REVIEW" || c.status === "DONE") &&
            bt("Registrar bug", () => registrarBug(c, pintar), "alerta"),
        ),
        c.sprint &&
          h(
            "div.numeros",
            [
              ["Conta na nota", hs(t.conta), nota == null ? "meta de " + hs(meta) : "nota " + nota],
              ["QA", hs(t.qa), "em teste"],
              ["Bloqueio", hs(t.bloqueio), "fora da nota"],
              ["PR ou deploy", hs(t.pr), "fora da nota"],
              ["Início ao fim", hs(t.lead), "tempo total"],
            ].map(([a, b, x]) => h("div.numero", h("span", a), h("b", b), h("small", x))),
          ),
        h(
          "div.dupla",
          c.sprint && gente("Dev", "dev", ms, "Sem dev"),
          c.sprint &&
            gente(
              "QA",
              "qa",
              ms.filter((m) => m.papel === "QA"),
              "Sem QA",
            ),
          h(
            "label",
            "Projeto",
            h(
              "select",
              { onchange: (e) => salvar({ projeto: e.target.value || null }) },
              h("option", { value: "" }, "Sem projeto"),
              banco
                .todos("projeto")
                .filter((p) => !p.fim || p.id === c.projeto)
                .map((p) => h("option", { value: p.id, selected: p.id === c.projeto }, p.nome)),
            ),
          ),
          fs.length > 0 &&
            h(
              "label",
              "Feature",
              h(
                "select",
                { onchange: (e) => salvar({ feature: e.target.value || null }) },
                h("option", { value: "" }, "Sem feature"),
                fs.map((f) => h("option", { value: f.id, selected: f.id === c.feature }, f.nome)),
              ),
            ),
          h(
            "label",
            "Prazo",
            h("input", {
              type: "datetime-local",
              value: paraCampo(c.prazo),
              onchange: (e) => salvar({ prazo: deCampo(e.target.value) }),
            }),
          ),
          h(
            "label",
            "Estimativa em horas",
            h("input", {
              type: "number",
              min: 0,
              max: 400,
              step: "0.5",
              placeholder: "Usa a média da equipe",
              value: c.estimativa || "",
              onchange: (e) => {
                const v = Math.max(0, Number(e.target.value) || 0);
                salvar({ estimativa: v });
                if (v > 40) avisar("Passa de uma semana de trabalho. Considere dividir em cards menores");
              },
            }),
          ),
          h(
            "label",
            "Pontos",
            h("input", {
              type: "number",
              min: 0,
              max: 100,
              step: "0.5",
              placeholder: "Sem pontos",
              value: c.pontos || "",
              onchange: (e) => salvar({ pontos: Math.max(0, Number(e.target.value) || 0) }),
            }),
          ),
          h(
            "label",
            "Horas extras feitas neste card",
            h("input", {
              type: "number",
              min: 0,
              max: 400,
              step: "0.5",
              placeholder: "0",
              value: c.extra || "",
              onchange: (e) => salvar({ extra: Math.max(0, Number(e.target.value) || 0) }),
            }),
          ),
        ),
        r && h("p.suave", "Criado em " + r.titulo + ", " + nomeDia(r.inicio)),
        !c.sprint &&
          h(
            "p.suave",
            c.inicio
              ? "No backlog, com o tempo parado. Continua de onde parou quando entrar numa sprint."
              : "No backlog. Dev e QA se escolhem quando ele entrar numa sprint.",
          ),
        h(
          "details",
          { open: aberto.datas, ontoggle: (e) => (aberto.datas = e.target.open) },
          h("summary", "Datas de cada etapa"),
          h(
            "div.dupla",
            data("Início do dev", "inicio"),
            data("Início do QA", "qaIni"),
            data("Fim do QA", "qaFim"),
            data("Card pronto", "fim"),
          ),
        ),
        h(
          "details",
          { open: aberto.reg || tr, ontoggle: (e) => (aberto.reg = e.target.open) },
          h("summary", junta("Bloqueios e bugs", (c.bloqueios?.length || 0) + (c.retrabalhos?.length || 0) || "")),
          h("h3", "Bloqueios"),
          periodos("bloqueios", "Nenhum bloqueio"),
          h("h3", "Bugs"),
          periodos("retrabalhos", "Nenhum bug"),
        ),
        h(
          "section",
          h("h3", "Comentários"),
          (c.logs || []).map((l, i) =>
            h(
              "div.comentario",
              h("div", h("small.suave", diaHora(l.q)), h("div", l.t)),
              h(
                "button",
                {
                  type: "button",
                  "aria-label": "Apagar comentário",
                  onclick: () => salvar({ logs: c.logs.filter((_, j) => j !== i) }),
                },
                "×",
              ),
            ),
          ),
          h(
            "form.junto",
            {
              onsubmit: (e) => {
                e.preventDefault();
                if (novo.value.trim()) salvar({ logs: [...(c.logs || []), { q: Date.now(), t: novo.value.trim() }] });
              },
            },
            novo,
            h("button.bt.suave", { type: "submit" }, "Comentar"),
          ),
        ),
        h(
          "div.acoes",
          c.sprint &&
            c.status !== "DONE" &&
            bt("Voltar para o backlog", () => {
              const antes = { ...c };
              banco.gravar("card", Regras.paraBacklog(c));
              d.close();
              avisar("Card no backlog", "Desfazer", () => {
                banco.gravar("card", antes);
                desenhar();
              });
            }),
          bt("Apagar card", () =>
            confirmar("Apagar este card?", "Ele some do board, da linha do tempo e das métricas.", "Apagar", () => {
              banco.apagar("card", id);
              d.close();
            }),
          ),
        ),
      ].filter((x) => x instanceof Node),
    );
    corpo.scrollTop = y;
  };
  document.body.append(d);
  pintar();
  d.showModal();
}
