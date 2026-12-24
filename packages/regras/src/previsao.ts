import type { Card, Carga, Dia, Encerrada, Historico, Livre, Zona } from "./tipos.ts";
import { media } from "./cards.ts";
import { mais } from "./calendario.ts";

/** O que as sprints encerradas ensinam. l = [{ livre, extra, levou, horas: [horas de cada card pronto, já com as extras] }], as três últimas.
      melhor: tempo médio do card. provavel: nas sprints em que sobrou card, a capacidade gasta por card entregue, até o dobro da média;
      nas que fecharam tudo, a média com 15% de folga (o tempo livre delas não diz que o card custa mais). Extra entra no custo, nunca na capacidade. */
export function historico(l: Encerrada[], meta: number): Historico {
  const u = l.filter((x) => x.horas.length && x.livre > 0).slice(-3),
    horas = u.flatMap((x) => x.horas);
  if (!u.length) return { n: 0, melhor: meta, provavel: meta / 0.85 };
  const melhor = media(horas) || meta;
  return {
    n: u.length,
    melhor,
    provavel: media(
      u.map((x) =>
        Math.min(melhor * 2, Math.max(melhor / 0.85, x.levou > 0 ? (x.livre + x.extra) / x.horas.length : 0)),
      ),
    )!,
  };
}

/** Quantos cards cabem: seguro = o que a equipe já provou entregar; limite = tudo correndo sem parar. */
export const compromisso = (livre: number, hist: Historico) => ({
  seguro: Math.floor(livre / hist.provavel + 1e-9),
  limite: Math.floor(livre / hist.melhor + 1e-9),
});

/** Horas que faltam em um card, no custo dado. gasto = o que já foi trabalhado nele. */
export function resta(c: Pick<Card, "status" | "estimativa">, gasto: number, hist: Historico, provavel: boolean) {
  if (c.status === "DONE") return 0;
  const est = (Number(c.estimativa) || hist.melhor) * (provavel ? hist.provavel / hist.melhor : 1);
  if (c.status === "REVIEW") return provavel ? est / 4 : 0;
  return c.status === "TODO" ? est : Math.max(est / 4, est - gasto);
}

/** Dia em que o trabalho acaba. cargas = [{ h, quem }]; noDia(dia) = { total, por: Map(pessoa, horas) }. Vazio se não acaba em 200 dias.
      Vale o mais lento entre o total da equipe, a fila de cada pessoa e o maior card, que é feito por uma pessoa só. */
export function termino(cargas: Carga[], de: Dia, noDia: (dia: Dia) => Livre): Dia | "" {
  let total = cargas.reduce((a, x) => a + x.h, 0),
    maior = Math.max(0, ...cargas.map((x) => x.h));
  if (total <= 0) return de;
  const fila = new Map<string, number>();
  for (const x of cargas) if (x.quem) fila.set(x.quem, (fila.get(x.quem) || 0) + x.h);
  for (let d = de, n = 0; n < 200; d = mais(d, 1), n++) {
    const c = noDia(d);
    total -= c.total;
    maior -= Math.max(0, ...c.por.values());
    for (const [q, h] of fila) if (c.por.has(q)) fila.set(q, h - c.por.get(q)!);
    if (total <= 1e-6 && maior <= 1e-6 && [...fila.values()].every((h) => h <= 1e-6)) return d;
  }
  return "";
}

/** seguro, atencao ou risco. Só informa: nunca impede de incluir mais trabalho. */
export function zona(
  melhor: Dia | "",
  provavel: Dia | "",
  prazo: Dia,
  hoje: Dia,
  falta: number,
  travados: number,
): Zona {
  if (!falta) return "seguro";
  if (hoje > prazo || !melhor || melhor > prazo) return "risco";
  return !provavel || provavel > prazo || travados ? "atencao" : "seguro";
}
