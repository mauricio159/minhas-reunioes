import { anexos } from "../consultas/agenda.ts";
import { banco, nuvem } from "../dados.ts";
import { avisar, confirmar, mensagem } from "../nucleo/avisos.ts";
import { bt, h } from "../nucleo/dom.ts";
import { ui } from "../nucleo/estado.ts";
import { desenhar } from "../nucleo/navegacao.ts";
import { pendentes } from "../nucleo/rascunhos.ts";
import { diaHora } from "../nucleo/texto.ts";
import type { Anexo, Nota } from "@sprintos/regras";

/** Foto ou arquivo anexado. */
export function peca(a: Anexo) {
  const ext = /\.([a-z0-9]{1,5})$/i.exec(a.nome)?.[1]?.toUpperCase() || "ARQUIVO",
    foto = a.mime?.startsWith("image/");
  const abrir = async () => {
    try {
      const u = await nuvem.abrir(a);
      // Só imagem, PDF e texto simples abrem aqui; o resto é baixado, para nada rodar dentro do site.
      if (/^image\/(png|jpeg|gif|webp|avif|bmp)$|^application\/pdf$|^text\/plain$/.test(a.mime))
        window.open(u, "_blank", "noopener");
      else h("a", { href: u, download: a.nome }).click();
    } catch (e) {
      avisar(mensagem(e));
    }
  };
  const c = h(
    "div.anexo",
    h("button", { type: "button", "aria-label": "Abrir " + a.nome, onclick: abrir }, h("b", ext), h("span", a.nome)),
    h(
      "button.x",
      {
        type: "button",
        "aria-label": "Remover " + a.nome,
        onclick: () =>
          confirmar("Remover este anexo?", a.nome, "Remover", () => {
            banco.apagar("anexo", a.id);
            desenhar();
          }),
      },
      "×",
    ),
  );
  if (foto)
    nuvem.abrir(a).then(
      (u) => c.firstElementChild?.append(h("img", { src: u, alt: "" })),
      () => {},
    );
  return c;
}

/** Texto da anotação, salvo enquanto a pessoa escreve, e os anexos. */
export function blocoNota(n: Nota) {
  const area = h("textarea", {
    rows: 5,
    "aria-label": "Anotação",
    placeholder: "Escreva o que foi combinado",
    value: n.texto || "",
    oninput: () => {
      clearTimeout(pendentes.get(n.id)?.t);
      const grava = () => {
        pendentes.delete(n.id);
        if (banco.um("nota", n.id)) banco.gravar("nota", { id: n.id, texto: area.value });
      };
      pendentes.set(n.id, { t: setTimeout(grava, 700), grava });
    },
    onblur: () => {
      const p = pendentes.get(n.id);
      if (p) {
        clearTimeout(p.t);
        p.grava();
      }
    },
    onpaste: (e) => {
      const f = [...(e.clipboardData?.files || [])];
      if (f.length) {
        e.preventDefault();
        anexar(n, f);
      }
    },
  });
  const campo: HTMLInputElement = h("input", {
    type: "file",
    multiple: true,
    hidden: true,
    onchange: () => anexar(n, [...(campo.files || [])]),
  });
  const solta = h(
    "div.solta",
    h("span", "Arraste fotos e arquivos para cá, ou cole uma imagem"),
    bt("Escolher", () => campo.click(), "suave"),
    campo,
  );
  const caixa = h(
    "div.nota",
    area,
    anexos(n.id).length > 0 && h("div.anexos", anexos(n.id).map(peca)),
    solta,
    h(
      "div.acoes",
      h("small.suave", { style: "flex:1;align-self:center" }, diaHora(n.criado)),
      bt("Apagar anotação", () =>
        confirmar("Apagar esta anotação?", "O texto e os anexos serão apagados.", "Apagar", () => {
          banco.apagar("nota", n.id);
          if (ui.sel?.tipo === "nota") ui.sel = null;
          desenhar();
        }),
      ),
    ),
  );
  for (const ev of ["dragover", "dragleave", "drop"] as const)
    caixa.addEventListener(ev, (e) => {
      if (![...(e.dataTransfer?.types || [])].includes("Files")) return;
      e.preventDefault();
      solta.classList.toggle("em", ev === "dragover");
      if (ev === "drop") anexar(n, [...(e.dataTransfer?.files || [])]);
    });
  return caixa;
}

export async function anexar(n: Nota, l: File[]) {
  for (const f of l) {
    if (f.size > 100e6) {
      avisar(f.name + " passa de 100 MB");
      continue;
    }
    avisar("Enviando " + f.name);
    try {
      await nuvem.anexar(n.id, f);
      avisar("Anexado: " + f.name);
    } catch (e) {
      avisar("Não consegui enviar " + f.name + ". " + mensagem(e));
    }
  }
  desenhar();
}
