/* Monta o site.
   npm run montar       grava o site pronto na raiz do repositório, de onde o GitHub Pages publica
   npm run olhar        serve em http://localhost:8080 e remonta a cada mudança
   --teste <pasta>      grava numa pasta à parte, com as funções à vista para os testes de tela */
import { createHash } from "node:crypto";
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import * as esbuild from "esbuild";

const AQUI = dirname(fileURLToPath(import.meta.url)),
  RAIZ = resolve(AQUI, "../.."),
  args = process.argv.slice(2),
  teste = args.includes("--teste"),
  destino = teste ? resolve(args[args.indexOf("--teste") + 1] || "publicado-teste") : RAIZ;

const opcoes = {
  entryPoints: {
    app: join(AQUI, teste ? "testes/expor.ts" : "src/main.ts"),
    tema: join(AQUI, "src/tema.ts"),
    estilo: join(AQUI, "estilos/index.css"),
  },
  outdir: join(destino, "publicado"),
  bundle: true,
  format: "iife",
  target: ["es2022", "chrome111", "edge111", "firefox113", "safari16.4"],
  minify: !teste,
  charset: "utf8",
  legalComments: "none",
  logLevel: "info",
};

/** As páginas pedem os arquivos pela versão, para o navegador não usar os antigos. */
async function paginas() {
  const hash = createHash("sha256");
  for (const f of ["app.js", "tema.js", "estilo.css"]) hash.update(await readFile(join(destino, "publicado", f)));
  const versao = hash.digest("hex").slice(0, 10);
  for (const f of ["index.html", "privacidade.html"])
    await writeFile(join(destino, f), (await readFile(join(AQUI, "publico", f), "utf8")).replaceAll("VERSAO", versao));
  await copyFile(join(AQUI, "publico/icone.svg"), join(destino, "icone.svg"));
}

await mkdir(destino, { recursive: true });
if (args.includes("--olhar")) {
  const c = await esbuild.context({ ...opcoes, plugins: [{ name: "paginas", setup: (b) => b.onEnd(paginas) }] });
  await c.watch();
  const { port } = await c.serve({ servedir: destino, port: 8080 });
  console.log(`Aberto em http://localhost:${port}`);
} else {
  await esbuild.build(opcoes);
  await paginas();
}
