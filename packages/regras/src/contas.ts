import type { Conta } from "./tipos.ts";

const PESSOAL = /^(gmail|googlemail|outlook|hotmail|live|msn|icloud|yahoo)\./;

/** As reuniões desta conta vão para o site? Sem escolha da pessoa, só as de conta de empresa. */
export function contaNoSite(c: Pick<Conta, "email" | "site">): boolean {
  if (c.site !== undefined) return !!c.site;
  const dominio = c.email.includes("@") ? c.email.slice(c.email.lastIndexOf("@") + 1).toLowerCase() : "";
  return dominio !== "" && !PESSOAL.test(dominio);
}
