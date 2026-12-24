import * as Regras from "@sprintos/regras";
import { TIPOS } from "@sprintos/dados";
import { banco } from "../dados.ts";
import { avisar, confirmar, dialogo } from "../nucleo/avisos.ts";
import { bt, h } from "../nucleo/dom.ts";
import { desenhar } from "../nucleo/navegacao.ts";
import { conta } from "../nucleo/texto.ts";
import type { Registro } from "@sprintos/regras";
import type { Copia } from "@sprintos/dados";

export function copia() {
  const campo: HTMLInputElement = h("input", {
    type: "file",
    accept: ".json,application/json",
    hidden: true,
    onchange: () => restaurar(campo.files?.[0]),
  });
  dialogo(
    "Cópia de segurança",
    [
      h(
        "p",
        "O arquivo leva sprints, equipe, feedbacks, projetos, reuniões, tarefas e anotações. As fotos e os arquivos anexados ficam só no Drive.",
      ),
      campo,
    ],
    "Baixar cópia",
    () => {
      const u = URL.createObjectURL(new Blob([JSON.stringify(banco.tudo())], { type: "application/json" }));
      h("a", { href: u, download: "sprintos-" + Regras.chave(Date.now()) + ".json" }).click();
      setTimeout(() => URL.revokeObjectURL(u), 5000);
    },
    () => bt("Restaurar de um arquivo", () => campo.click(), "suave"),
  );
}

export async function restaurar(f: File | undefined) {
  if (!f) return;
  let o: Copia | null = null;
  try {
    o = JSON.parse(await f.text()) as Copia | null;
  } catch {
    /* tratado abaixo, junto com o arquivo de outro formato */
  }
  const r = o?.r;
  if (!r) return avisar("Esse arquivo não é uma cópia do SprintOS");
  const l = TIPOS.flatMap((t) => {
    const lista = r[t];
    return (Array.isArray(lista) ? (lista as Registro[]) : [])
      .filter((x) => /^[a-f0-9-]{36}$/.test(x?.id) && !x.apagado)
      .map((x) => ({ t, x }));
  });
  confirmar(
    "Restaurar esta cópia?",
    `${conta(l.length, "registro volta", "registros voltam")} ao que era na cópia. O que foi criado depois dela continua.`,
    "Restaurar",
    () => {
      for (const { t, x } of l) banco.gravar(t, x);
      document.querySelectorAll("dialog").forEach((d) => d.close());
      desenhar();
      avisar("Cópia restaurada");
    },
  );
}
