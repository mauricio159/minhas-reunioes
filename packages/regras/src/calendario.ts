import type { Dia, Jornada } from "./tipos.ts";

export const DIA = 86400000;

export const PADRAO: Jornada = { ini: 8, fim: 18, almoco: 12, horas: 8, meta: 8, feriados: [] };

export const zero = (ms: number) => {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d;
};

/** "2026-12-24" no fuso de quem usa, a qualquer hora do dia. */
export const chave = (ms: number | Date): Dia => {
  const d = new Date(ms),
    p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

const partes = (s: Dia) => s.split("-").map(Number) as [number, number, number];
export const deChave = (s: Dia, hora = 0) => {
  const [a, m, d] = partes(s);
  return new Date(a, m - 1, d, hora).getTime();
};

export const mais = (s: Dia, n: number) => {
  const [a, m, d] = partes(s);
  return chave(new Date(a, m - 1, d + n, 12));
};

export const util = (s: Dia, eq?: Partial<Jornada> | null) => {
  const n = new Date(deChave(s, 12)).getDay();
  return n !== 0 && n !== 6 && !(eq?.feriados || []).includes(s);
};

export function dias(de: Dia, ate: Dia) {
  const l: Dia[] = [];
  for (let s = de, n = 0; s <= ate && n < 800; s = mais(s, 1), n++) l.push(s);
  return l;
}

export const diasUteis = (de: Dia, ate: Dia, eq?: Partial<Jornada> | null) =>
  de && ate ? dias(de, ate).filter((s) => util(s, eq)).length : 0;

/** Feriados nacionais do ano; pontos facultativos ficam de fora. */
export function nacionais(ano: number) {
  // Páscoa pelo calendário gregoriano; a Sexta-Feira Santa é dois dias antes.
  const a = ano % 19,
    b = Math.floor(ano / 100),
    c = ano % 100,
    d = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30,
    e = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - d - (c % 4)) % 7,
    m = Math.floor((a + 11 * d + 22 * e) / 451),
    n = d + e - 7 * m + 114;
  const pascoa = `${ano}-${String(Math.floor(n / 31)).padStart(2, "0")}-${String((n % 31) + 1).padStart(2, "0")}`;
  return ["01-01", "04-21", "05-01", "09-07", "10-12", "11-02", "11-15", "11-20", "12-25"]
    .map((x) => ano + "-" + x)
    .concat(mais(pascoa, -2))
    .sort();
}
