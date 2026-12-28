import * as Regras from "@sprintos/regras";
import type { Dia } from "@sprintos/regras";

export const hs = (n: number | null) =>
  n == null ? "Sem dados" : n.toLocaleString("pt-BR", { maximumFractionDigits: n < 100 ? 1 : 0 }) + " h";

export const nt = (n: number | null) =>
  n == null ? "Sem nota" : n.toLocaleString("pt-BR", { maximumFractionDigits: 1 });

export const dataCurta = (s: Dia) => curto(Regras.deChave(s, 12));

export const DIA = 86400000;

export const zero = (ms: number | Date) => {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d;
};

/** Meia-noite de `n` dias depois. Conta no calendário: somar 24 horas erra perto da meia-noite e no horário de verão. */
export const diaMais = (ms: number, n: number) => {
  const d = zero(ms);
  d.setDate(d.getDate() + n);
  return d.getTime();
};

export const dias = (a: number | Date, b: number | Date) => Math.round((zero(b).getTime() - zero(a).getTime()) / DIA);

export const fmt = (ms: number, o: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("pt-BR", o).format(ms).replaceAll(".", "");

export const hora = (ms: number) => fmt(ms, { hour: "2-digit", minute: "2-digit" });

export const curto = (ms: number) =>
  fmt(ms, {
    day: "numeric",
    month: "short",
    ...(Math.abs(dias(Date.now(), ms)) > 180 && { year: "numeric" }),
  }).replaceAll(" de ", " ");

export const comAno = (ms: number) =>
  fmt(ms, { day: "numeric", month: "short", year: "numeric" }).replaceAll(" de ", " ");

export const longo = (ms: number) => fmt(ms, { day: "numeric", month: "long" });

export const nomeDia = (ms: number) => {
  const n = dias(Date.now(), ms);
  if (n >= -1 && n <= 1) return ["Ontem", "Hoje", "Amanhã"][n + 1];
  const s = fmt(ms, { weekday: "short" });
  return s[0].toUpperCase() + s.slice(1) + ", " + curto(ms);
};

export const diaHora = (ms: number) => nomeDia(ms) + ", " + hora(ms);

export const conta = (n: number, um: string, varios: string) => n + " " + (n === 1 ? um : varios);

/** Pontos do card, como "1 ponto" ou "3 pontos". */
export const pts = (n: number) => nt(n) + (n === 1 ? " ponto" : " pontos");

export const junta = (...p: unknown[]) => p.filter(Boolean).join(" · ");

export const paraCampo = (ms: number | undefined) => {
  if (!ms) return "";
  const d = new Date(ms);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};

export const deCampo = (s: string) => (s ? new Date(s).getTime() : 0);

export const deData = (s: string, hr: string) => (s ? new Date(s + "T" + hr).getTime() : 0);
