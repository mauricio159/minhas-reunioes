import * as Regras from "@sprintos/regras";
import { compromissos, pessoaDo, pessoas } from "../consultas/pessoas.ts";
import { membros, sprintsDe } from "../consultas/sprints.ts";
import { banco } from "../dados.ts";
import { h } from "../nucleo/dom.ts";
import { hs, junta } from "../nucleo/texto.ts";
import type { Alocacao, Equipe, Membro, Sprint } from "@sprintos/regras";
import type { Formulario } from "../nucleo/avisos.ts";
import type { Pessoa } from "../consultas/pessoas.ts";

/** Quem entra na sprint e com quantas horas por dia. `anterior` = a que está sendo concluída agora, que não conta como ocupação. */
export function camposTime(eq: Equipe, s: Sprint | null, anterior?: Sprint) {
  const teto = Math.min(Regras.JORNADA, eq.horas),
    base = s?.time || anterior?.time || sprintsDe(eq).at(-1)?.time,
    lista = h("div.time"),
    resumo = h("p.suave", { "aria-live": "polite" });
  /** O que a pessoa já dá a outras sprints nas datas escolhidas. */
  const ocupada = (p: Pessoa | null) => {
    const f = lista.closest("form"),
      d = (n: string) => f?.querySelector<HTMLInputElement>(`[name=${n}]`)?.value;
    return p
      ? compromissos(p, d("inicio") || s?.inicio, d("fim") || s?.fim, s?.id).filter((x) => x.s.id !== anterior?.id)
      : [];
  };
  const linha = (nome: string, campo: string, p: Pessoa | null, m: Membro, marcado: boolean, horas: number) => {
    const c = h("input", { type: "checkbox", name: "t" + campo, checked: marcado }),
      n = h("input", {
        type: "number",
        name: "h" + campo,
        min: 0.5,
        max: 8,
        step: "0.5",
        value: horas,
        "aria-label": "Horas por dia de " + nome,
      }),
      info = h("small");
    const pintar = () => {
      const l = ocupada(p),
        soma = l.reduce((a, x) => a + x.h, 0),
        total = soma + (c.checked ? Number(n.value) || 0 : 0),
        demais = total > Regras.JORNADA + 0.01;
      n.disabled = !c.checked;
      info.className = demais ? "ruim" : "";
      info.textContent = junta(
        m.papel === "QA" ? "QA" : "Dev",
        l.length > 0 &&
          l
            .map((x) => `${hs(x.h)} em ${junta(banco.um("projeto", x.s.projeto)?.nome || x.eq.nome, x.s.nome)}`)
            .join(", "),
        demais && `soma ${hs(total)} por dia`,
      );
    };
    const r = h("label.alocado", c, h("span", h("b", nome), info), h("span.horas", n, "h/dia"));
    r.addEventListener("input", pintar);
    setTimeout(() => {
      lista.closest("form")?.addEventListener("change", pintar);
      pintar();
    });
    return r;
  };
  const ms = membros(eq).filter((m) => m.status !== "INATIVO" || s?.time?.some((x) => x.m === m.id));
  lista.append(
    ...ms.map((m) => {
      const era = base?.find((x) => x.m === m.id),
        p = pessoaDo(m.id),
        livre =
          s || !p
            ? teto
            : Math.max(
                0,
                Regras.JORNADA -
                  compromissos(p, undefined, "9999")
                    .filter((x) => x.s.id !== anterior?.id)
                    .reduce((a, x) => a + x.h, 0),
              ),
        entra = s
          ? !s.time?.length || !!era
          : m.status === "ATIVO" && (!base?.length || !!era || m.criado > (sprintsDe(eq).at(-1)?.criado || 0));
      return linha(m.nome, "_" + m.id, p, m, entra, era?.h ?? Math.min(teto, livre || teto));
    }),
  );
  const aqui = new Set(ms.map(Regras.chavePessoa)),
    fora = pessoas().filter((p) => !aqui.has(p.chave) && p.lugares.some((m) => m.status === "ATIVO"));
  const trazer =
    fora.length > 0 &&
    h(
      "select.curto",
      {
        "aria-label": "Trazer pessoa de outra equipe",
        onchange: (e) => {
          const p = fora.find((x) => x.chave === e.target.value);
          if (!p) return;
          const livre = Regras.JORNADA - ocupada(p).reduce((a, x) => a + x.h, 0);
          lista.append(
            linha(p.nome, "+" + p.lugares[0]!.id, p, p.lugares[0]!, true, Math.max(0.5, Math.min(teto, livre))),
          );
          e.target.querySelector(`option[value="${p.chave}"]`)?.remove();
          e.target.value = "";
          lista.closest("form")?.dispatchEvent(new Event("input", { bubbles: true }));
        },
      },
      h("option", { value: "" }, "Trazer de outra equipe"),
      fora.map((p) => h("option", { value: p.chave }, p.nome)),
    );
  return h(
    "fieldset",
    h("legend", "Time desta sprint"),
    lista,
    !ms.length && h("p.suave", "Ninguém na equipe ainda. Inclua as pessoas em Equipe ou traga de outra."),
    trazer,
    resumo,
  );
}

/** O que está marcado no formulário, sem gravar nada. */
export function lerTime(d: Formulario, eq: Equipe): Alocacao[] {
  return membros(eq)
    .filter((m) => d.get("t_" + m.id))
    .map((m) => ({ m: m.id, h: Math.min(8, Math.max(0.5, Number(d.get("h_" + m.id)) || eq.horas)) }));
}

/** Grava quem veio de outra equipe e devolve o time completo. */
export function firmarTime(d: Formulario, eq: Equipe): Alocacao[] {
  const time = lerTime(d, eq);
  for (const m of banco.todos("membro")) {
    if (!d.get("t+" + m.id)) continue;
    const novo = banco.gravar("membro", {
      equipe: eq.id,
      pessoa: Regras.chavePessoa(m),
      nome: m.nome,
      email: m.email,
      papel: m.papel,
      status: "ATIVO",
      sprints: 0,
    });
    time.push({ m: novo.id, h: Math.min(8, Math.max(0.5, Number(d.get("h+" + m.id)) || eq.horas)) });
  }
  return time;
}

/** Quantas horas por dia vêm de quem ainda não é da equipe; só para a dica do formulário. */
export const horasDeFora = (d: Formulario) =>
  banco
    .todos("membro")
    .filter((m) => m.papel === "DEV" && d.get("t+" + m.id))
    .reduce((a, m) => a + (Number(d.get("h+" + m.id)) || 0), 0);
