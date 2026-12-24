/** Evento de um campo: e.target.value é sempre texto. */
export type EventoCampo = Event & { target: HTMLInputElement; currentTarget: HTMLElement };
type Eventos = {
  onclick?: (e: MouseEvent) => unknown;
  onclose?: (e: Event) => unknown;
  onsubmit?: (e: SubmitEvent) => unknown;
  onpaste?: (e: ClipboardEvent) => unknown;
  onchange?: (e: EventoCampo) => unknown;
  oninput?: (e: EventoCampo) => unknown;
  onblur?: (e: FocusEvent) => unknown;
  ontoggle?: (e: Event & { target: HTMLDetailsElement }) => unknown;
};
type Atributos = Eventos & { [nome: string]: unknown };
/** Conteúdo: texto, elementos e listas. false e null somem, para usar com &&. */
export type Filho = Node | string | number | boolean | null | undefined | Filho[];
type Elementos = HTMLElementTagNameMap;

const ehAtributos = (a: unknown): a is Atributos =>
  typeof a === "object" && a !== null && !Array.isArray(a) && !(a instanceof Node);

/** Cria um elemento: h("div.classe", { atributos }, conteúdo). Texto entra sempre como texto, nunca como HTML. */
export function h<N extends keyof Elementos>(tag: N | `${N}.${string}`, a: Atributos, ...f: Filho[]): Elementos[N];
export function h<N extends keyof Elementos>(tag: N | `${N}.${string}`, ...f: Filho[]): Elementos[N];
export function h(tag: string, a: Atributos, ...f: Filho[]): HTMLElement;
export function h(tag: string, ...f: Filho[]): HTMLElement;
export function h(tag: string, ...tudo: unknown[]): HTMLElement {
  const [nome, ...classes] = tag.split(".");
  const e = document.createElement(nome || "div");
  if (classes.length) e.className = classes.join(" ");
  if (ehAtributos(tudo[0])) {
    for (const [k, v] of Object.entries(tudo.shift() as Atributos)) {
      if (v == null || v === false) continue;
      if (k.startsWith("on")) e.addEventListener(k.slice(2), v as EventListener);
      else if (k === "value" || k === "checked") Object.assign(e, { [k]: v });
      else e.setAttribute(k, v === true ? "" : String(v));
    }
  }
  e.append(
    ...(tudo as Filho[])
      .flat(9)
      .filter((x) => x != null && x !== false && x !== "")
      .map((x) => (x instanceof Node ? x : String(x))),
  );
  return e;
}

export const $ = <E extends HTMLElement = HTMLElement>(seletor: string) => document.querySelector<E>(seletor);

export const bt = (texto: string, fn: (e: MouseEvent) => unknown, cor = "") =>
  h(`button.bt${cor && "." + cor}`, { type: "button", onclick: fn }, texto);
