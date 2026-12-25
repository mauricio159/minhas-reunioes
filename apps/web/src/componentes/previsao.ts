import { gargalos } from "../consultas/gargalos.ts";
import { ZONAS, cabem, prever, textoPrevisao } from "../consultas/previsao.ts";
import { irSprint, nomeSprint, numeros } from "../consultas/sprints.ts";
import { banco } from "../dados.ts";
import { Formulario } from "../nucleo/avisos.ts";
import { h } from "../nucleo/dom.ts";
import { conta, hs, junta } from "../nucleo/texto.ts";
import { horasDeFora, lerTime } from "./time-da-sprint.ts";
import type { Equipe, Sprint } from "@sprintos/regras";
import type { Numeros } from "../consultas/sprints.ts";
import type { PrevisaoSprint, PrevisaoProjeto, Situavel } from "../consultas/previsao.ts";

export const seloZona = (p: Situavel) => !p.vazia && p.z !== "" && h("span.zona." + p.z, ZONAS[p.z]);

export function telaGargalos(n: Numeros, eq: Equipe, antes: Sprint | undefined) {
  const g = gargalos(n, eq, antes),
    max = Math.max(...g.fases.map((f) => f.h)) || 1;
  return h(
    "section",
    h("h2.sec", "Onde o tempo foi"),
    !g.total && !g.dicas.length
      ? h("p.suave", "Aparece quando o primeiro card começar.")
      : h(
          "div.dupla.topo-igual",
          h(
            "figure.grafico",
            h(
              "figcaption",
              h("b", "Horas dos cards por etapa"),
              h("small", antes ? "Ao lado, a média por card e a da sprint anterior" : "Ao lado, a média por card"),
            ),
            g.fases.map((f) =>
              h(
                "div.barra.larga",
                { title: f.nome + ": " + hs(f.h) },
                h("span", f.nome),
                h("div", h("i", { style: `width:${(f.h / max) * 100}%` })),
                h(
                  "b",
                  hs(f.h),
                  h("small", hs(f.media) + " por card"),
                  f.antes != null && h("small", "antes " + hs(f.antes)),
                ),
              ),
            ),
          ),
          h(
            "div",
            g.dicas.length
              ? g.dicas.map((d) => h("div.cartao.dica", h("b", d.titulo), h("small", d.texto)))
              : h("p.suave", "Nenhum gargalo até aqui."),
          ),
        ),
  );
}

/** Quantos cards cabem, refeito a cada mudança nas datas do formulário em volta. */
export function dicaCompromisso(eq: Equipe, meta: number, leva = 0) {
  const p = h("p.faixa", { "aria-live": "polite" }),
    pintar = () => {
      const f = p.closest("form"),
        d = f && new Formulario(f),
        time = d ? lerTime(d, eq) : [],
        c =
          d &&
          cabem(
            eq,
            d.get("inicio"),
            d.get("fim"),
            Number(d.get("meta")) || meta,
            time.length ? time : [{ m: "", h: 0 }],
            horasDeFora(d),
          );
      if (!c) return;
      p.replaceChildren(
        !c.livre
          ? "Sem devs no time ou sem horas livres nestas datas."
          : d.get("ip")
            ? "Iteração de IP: reserve para inovação, correções e o próximo planejamento, sem novos compromissos."
            : `${hs(c.livre)} livres. Compromisso seguro: até ${conta(c.seguro, "card", "cards")}; limite: ${c.limite}. ${c.hist.n ? "Pela média de " + conta(c.hist.n, "sprint encerrada", "sprints encerradas") + "." : "Ainda sem histórico: usa a meta de horas."}${leva ? ` ${conta(leva, "card já vem", "cards já vêm")} desta sprint.` : ""}`,
      );
    };
  setTimeout(() => {
    p.closest("form")?.addEventListener("input", pintar);
    pintar();
  });
  return p;
}

/** A sprint num cartão: progresso, dias e situação. */
export function resumoSprint(s: Sprint, curta?: boolean) {
  const eq = banco.um("equipe", s.equipe);
  if (!eq) return null;
  const n = numeros(s, eq),
    // Na encerrada, conta também o que passou para outra sprint.
    levou = s.encerrada ? s.levou || 0 : 0,
    p = !s.encerrada && prever(s, eq, n);
  return h(
    "button.cartao.sprint",
    { type: "button", onclick: () => irSprint(s) },
    h("b", curta ? s.nome : nomeSprint(s)),
    h(
      "small",
      junta(
        s.encerrada ? "Encerrada" : conta(n.faltam, "dia útil restante", "dias úteis restantes"),
        n.prontos.length + " de " + conta(n.cs.length + levou, "card pronto", "cards prontos"),
        levou > 0 && conta(levou, "seguiu para depois", "seguiram para depois"),
        n.travados.length > 0 && conta(n.travados.length, "bloqueado", "bloqueados"),
      ),
    ),
    barra(n),
    p && h("div.previsto", seloZona(p), h("small", textoPrevisao(p))),
  );
}

/** A sprint numa linha: situação, quanto falta e quando termina. */
export function linhaSprint(s: Sprint) {
  const eq = banco.um("equipe", s.equipe);
  if (!eq) return null;
  const n = numeros(s, eq),
    p = prever(s, eq, n);
  return h(
    "button.linha-item.resumo",
    { type: "button", onclick: () => irSprint(s, "board") },
    h(
      "span",
      h("b", nomeSprint(s)),
      h(
        "small",
        junta(
          n.prontos.length + " de " + conta(n.cs.length, "card", "cards"),
          conta(n.faltam, "dia útil", "dias úteis"),
          textoPrevisao(p),
        ),
      ),
      barra(n),
    ),
    seloZona(p),
  );
}

export const barra = (n: Numeros) =>
  h(
    "div.trilho",
    {
      role: "img",
      "aria-label": `${n.prontos.length} de ${n.cs.length} cards prontos, ${Math.round(n.passou * 100)}% do tempo decorrido`,
    },
    h("i", { style: `width:${n.cs.length ? (n.prontos.length / n.cs.length) * 100 : 0}%` }),
    h("s", { style: `left:${n.passou * 100}%` }),
  );

export function blocoPrevisao(
  p: PrevisaoSprint | PrevisaoProjeto,
  prazo: string,
  compromisso: string | false,
  base?: string,
  nome = "Compromisso",
) {
  return h(
    "section.previsao" + (p.vazia ? "" : "." + p.z),
    { "aria-label": "Previsão" },
    h("div", seloZona(p), h("b", textoPrevisao(p)), h("small", prazo)),
    compromisso && h("div", h("span", nome), h("b", compromisso), h("small", base)),
    h(
      "div",
      h("span", "O que pesa"),
      p.motivos.length
        ? h(
            "ul",
            p.motivos.slice(0, 4).map((m) => h("li", m)),
          )
        : h("small", "Nada fora do esperado"),
    ),
  );
}
