import * as Regras from "@sprintos/regras";
import { FASES, cardsDe, nomeMembro } from "./sprints.ts";
import { conta, hs } from "../nucleo/texto.ts";
import type { Card, Equipe, Intervalo, Sprint } from "@sprintos/regras";
import type { NomeFase, Numeros } from "./sprints.ts";

interface Dica {
  /** Horas que o problema custou: define a ordem. */
  peso: number;
  titulo: string;
  texto: string;
  /** O que fazer, numa frase que vira tarefa. */
  acao: string;
}

/** Para onde foi o tempo dos cards e o que fazer em cada ponto, do que pesa mais para o que pesa menos. */
export function gargalos(n: Numeros, eq: Equipe, antes: Sprint | undefined) {
  const soma = (cs: Card[], k: NomeFase) => cs.reduce((a, c) => a + Regras.tempos(c, eq)[k], 0),
    feitos = n.cs.filter((c) => c.inicio),
    velhos = antes ? cardsDe(antes.id).filter((c) => c.inicio) : [];
  const fases = FASES.map(([k, nome]) => ({
      k,
      nome,
      h: soma(feitos, k),
      media: feitos.length ? soma(feitos, k) / feitos.length : 0,
      antes: velhos.length ? soma(velhos, k) / velhos.length : null,
    })),
    total = fases.reduce((a, f) => a + f.h, 0),
    dicas: Dica[] = [];
  const f = Object.fromEntries(fases.map((x) => [x.k, x])) as Record<NomeFase, (typeof fases)[number]>,
    parte = (x: { h: number }) => (total ? x.h / total : 0),
    maisComum = (l: string[]) => {
      const m = new Map<string, number>();
      for (const x of l) m.set(x, (m.get(x) || 0) + 1);
      return [...m].sort((a, b) => b[1] - a[1])[0];
    };
  const dica = (peso: number, titulo: string, texto: string, acao: string) => dicas.push({ peso, titulo, texto, acao });
  if (f.bloqueio.h > 0) {
    const maior = feitos
      .flatMap((c) => c.bloqueios || [])
      .map((b) => ({ m: b.m, h: Regras.horas([[b.i, b.f || Date.now()] as Intervalo], eq) }))
      .sort((a, b) => b.h - a.h)[0];
    dica(
      f.bloqueio.h,
      `Bloqueios pararam ${hs(f.bloqueio.h)}`,
      `O maior foi "${maior?.m}", com ${hs(maior?.h ?? 0)}. Confirme acessos e dependências no planejamento, antes de o card entrar na sprint.`,
      "Confirmar acessos e dependências antes de o card entrar na sprint",
    );
  }
  if (f.retrabalho.h > 0 || feitos.some((c) => c.retrabalhos?.length)) {
    const b = feitos.reduce((a, c) => a + (c.retrabalhos?.length || 0), 0);
    dica(
      Math.max(1, f.retrabalho.h),
      `${conta(b, "bug voltou", "bugs voltaram")} do QA, com ${hs(f.retrabalho.h)} de retrabalho`,
      "Combine os critérios de aceite antes de começar e peça uma conferência do dev antes de mandar para o QA.",
      "Combinar os critérios de aceite antes de começar cada card",
    );
  }
  if (parte(f.qa) > 0.25 || n.filaQa.length > 2) {
    const m = maisComum(n.cs.filter((c) => c.qa && c.status !== "TODO").map((c) => c.qa)),
      qas = n.ms.filter((x) => x.papel === "QA" && x.status === "ATIVO").length;
    dica(
      f.qa.h,
      `QA levou ${hs(f.qa.h)}, ${Math.round(parte(f.qa) * 100)}% do tempo`,
      (m && qas > 1 && m[1] > 2 ? `${nomeMembro(m[0])} está com ${m[1]} cards: divida com os outros QAs. ` : "") +
        "Mande cards menores e ao longo da sprint, para não acumular tudo no fim.",
      "Mandar cards menores para o QA ao longo da sprint",
    );
  }
  if (f.pr.h > 0 && (parte(f.pr) > 0.15 || f.pr.media > 4))
    dica(
      f.pr.h,
      `Espera de PR ou deploy somou ${hs(f.pr.h)}`,
      "Reserve um horário fixo por dia para revisar PR e publicar.",
      "Reservar um horário fixo por dia para revisar PR",
    );
  const reu = n.cap.total ? n.cap.reunioes / n.cap.total : 0,
    extra = n.cs.reduce((a, c) => a + (Number(c.extra) || 0), 0),
    veio = n.cs.filter((c) => c.transbordos > 0).length;
  if (reu > 0.15)
    dica(
      n.cap.reunioes,
      `Reuniões ocupam ${Math.round(reu * 100)}% das horas da equipe`,
      "Veja quais podem ser mais curtas ou ter só quem decide.",
      "Encurtar ou reduzir as reuniões da equipe",
    );
  const cheio = n.ms
    .map((m) => ({ nome: m.nome, cards: n.cs.filter((c) => c.dev === m.id && c.status === "DOING").length }))
    .filter((x) => x.cards > Regras.limiteDe(eq))
    .sort((a, b) => b.cards - a.cards)[0];
  if (cheio)
    dica(
      4,
      `${cheio.nome} tem ${cheio.cards} cards em andamento`,
      "Terminar um antes de abrir outro reduz o tempo de cada card.",
      "Terminar um card antes de abrir outro",
    );
  if (extra)
    dica(
      extra,
      `${hs(extra)} de hora extra na sprint`,
      "Elas entram no custo do card, mas não na capacidade. Se forem necessárias toda sprint, o compromisso está acima do que a equipe comporta.",
      "Assumir menos cards para não depender de hora extra",
    );
  if (veio)
    dica(
      3,
      conta(veio, "card veio da sprint anterior", "cards vieram da sprint anterior"),
      "Comece pelo que já veio e assuma menos cards novos.",
      "Começar pelos cards que vieram da sprint anterior",
    );
  return { fases, total, dicas: dicas.sort((a, b) => b.peso - a.peso).slice(0, 4) };
}
