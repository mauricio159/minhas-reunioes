import { $, bt, h } from "./dom.ts";
import type { Filho } from "./dom.ts";

/** O que dizer à pessoa quando algo falha. */
export const mensagem = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Campos de um formulário, sempre como texto. */
export class Formulario {
  private readonly d: FormData;
  constructor(f: HTMLFormElement) {
    this.d = new FormData(f);
  }
  get(nome: string): string {
    const v = this.d.get(nome);
    return typeof v === "string" ? v : "";
  }
}

/** Aviso curto embaixo da tela, com uma ação opcional, como Desfazer. */
export function avisar(texto: string, acao?: string, fn?: () => void) {
  const d: HTMLElement = h(
    "div",
    h("span", texto),
    acao &&
      h(
        "button",
        {
          type: "button",
          onclick: () => {
            d.remove();
            fn?.();
          },
        },
        acao,
      ),
  );
  $("#avisos")?.replaceChildren(d);
  setTimeout(() => d.remove(), 7000);
}

/** Janela com formulário. fn recebe os campos; se responder false, a janela continua aberta. */
export function dialogo(
  titulo: string,
  campos: Filho,
  ok: string,
  fn: (d: Formulario) => unknown,
  extra?: ((fechar: () => void) => Filho) | false | null,
) {
  const f = h(
    "form",
    {
      method: "dialog",
      onsubmit: (e) => {
        e.preventDefault();
        if (fn(new Formulario(f)) !== false) d.close();
      },
    },
    h("h2", titulo),
    campos,
    h(
      "div.acoes",
      h("button.bt.azul", { type: "submit" }, ok),
      bt("Voltar", () => d.close()),
      extra && extra(() => d.close()),
    ),
  );
  const d: HTMLDialogElement = h("dialog", { onclose: () => d.remove() }, f);
  document.body.append(d);
  d.showModal();
}

/** Janela só de leitura, com o botão Fechar. */
export function janela(titulo: string, conteudo: (fechar: () => void) => Filho) {
  const d: HTMLDialogElement = h("dialog", { onclose: () => d.remove() });
  const fechar = () => d.close();
  d.append(h("div.janela", h("h2", titulo), conteudo(fechar), h("div.acoes", bt("Fechar", fechar))));
  document.body.append(d);
  d.showModal();
}

export const confirmar = (titulo: string, texto: string, sim: string, fn: () => unknown) =>
  dialogo(titulo, h("p", texto), sim, fn);
