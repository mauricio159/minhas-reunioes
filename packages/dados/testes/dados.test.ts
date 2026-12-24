import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { Banco, Falha, Sincronizador, type Armazem, type Copia, type Documento } from "../src/index.ts";

/** Um armazém em memória: prova que o resto do sistema não depende do Google Drive. */
class Memoria implements Armazem {
  ligado = true;
  precisa = false;
  cai = false;
  apagados: string[] = [];
  docs = new Map<string, { id: string; v: number; c: unknown }>();
  async entrar() {}
  sair() {
    this.ligado = false;
  }
  async listar() {
    if (this.cai) throw new Falha(503, "Fora do ar");
    const m: Record<string, Documento> = {};
    for (const [n, d] of this.docs) m[n] = { id: d.id, versao: d.id + d.v };
    return m;
  }
  async ler(id: string) {
    return structuredClone([...this.docs.values()].find((d) => d.id === id)?.c);
  }
  async gravar(nome: string, c: unknown) {
    this.docs.set(nome, { id: nome, v: (this.docs.get(nome)?.v || 0) + 1, c: structuredClone(c) });
  }
  async enviarArquivo() {
    return "arquivo1";
  }
  async baixarArquivo() {
    return new Blob();
  }
  async apagarArquivo(id: string) {
    this.apagados.push(id);
  }
}
const novo = (m = new Memoria()) => {
  const banco = new Banco(),
    sinc = new Sincronizador(banco, m);
  return { m, banco, sinc };
};

describe("banco", () => {
  test("apagar o projeto solta o que era dele e leva os objetivos", () => {
    const { banco, sinc } = novo();
    const p = banco.gravar("projeto", { nome: "P" }),
      t = banco.gravar("tarefa", { titulo: "T", projeto: p.id });
    banco.gravar("objetivo", { nome: "O", projeto: p.id });
    const f = banco.gravar("feature", { nome: "F", projeto: p.id }),
      c = banco.gravar("card", { nome: "C", projeto: p.id, feature: f.id });
    banco.apagar("projeto", p.id);
    assert.equal(banco.um("tarefa", t.id)?.projeto, null);
    assert.equal(banco.todos("objetivo").length + banco.todos("feature").length, 0);
    assert.equal(banco.um("card", c.id)?.feature, null, "o card fica, sem a feature");
    sinc.sair();
  });
  test("apagar a equipe leva pessoas, sprints e cards", () => {
    const { banco, sinc } = novo();
    const e = banco.gravar("equipe", { nome: "E" }),
      s = banco.gravar("sprint", { equipe: e.id });
    banco.gravar("card", { sprint: s.id });
    banco.gravar("membro", { equipe: e.id });
    banco.apagar("equipe", e.id);
    assert.deepEqual(
      [banco.todos("sprint").length, banco.todos("card").length, banco.todos("membro").length],
      [0, 0, 0],
    );
    sinc.sair();
  });
  test("conta desligada esconde a reunião e as tarefas dela, sem apagar", () => {
    const { banco, sinc } = novo();
    const c = banco.gravar("conta", { email: "a@b.com", ligada: 1 }),
      r = banco.gravar("reuniao", { titulo: "R", conta: "a@b.com" });
    banco.gravar("tarefa", { titulo: "T", reuniao: r.id });
    banco.gravar("conta", { id: c.id, ligada: 0 });
    assert.deepEqual([banco.todos("reuniao").length, banco.todos("tarefa").length], [0, 0]);
    banco.gravar("conta", { id: c.id, ligada: 1 });
    assert.deepEqual([banco.todos("reuniao").length, banco.todos("tarefa").length], [1, 1]);
    sinc.sair();
  });
  test("vale a mudança mais recente; ids estranhos são recusados", () => {
    const { banco, sinc } = novo();
    const p = banco.gravar("projeto", { nome: "Novo" });
    banco.juntar({
      r: {
        projeto: [
          { ...p, nome: "Velho", mudado: p.mudado - 1 },
          { id: "../x", mudado: 9 },
        ],
      },
    });
    assert.deepEqual(
      banco.todos("projeto").map((x) => x.nome),
      ["Novo"],
    );
    banco.juntar({ r: { projeto: [{ ...p, nome: "Mais novo", mudado: p.mudado + 1 }] } });
    assert.equal(banco.um("projeto", p.id)?.nome, "Mais novo");
    sinc.sair();
  });
});

describe("sincronização", () => {
  test("dois navegadores trocam dados", async () => {
    const a = novo(),
      b = novo(a.m);
    a.banco.gravar("projeto", { nome: "Do primeiro" });
    await a.sinc.sincronizar();
    await b.sinc.sincronizar();
    b.banco.gravar("sprint", { nome: "Do segundo" });
    await b.sinc.sincronizar();
    await a.sinc.sincronizar();
    assert.equal(b.banco.todos("projeto")[0]?.nome, "Do primeiro");
    assert.equal(a.banco.todos("sprint")[0]?.nome, "Do segundo");
    a.sinc.sair();
    b.sinc.sair();
  });
  test("a agenda e as sprints vão para arquivos separados", async () => {
    const { banco, sinc, m } = novo();
    banco.gravar("projeto", { nome: "P" });
    banco.gravar("card", { nome: "C" });
    await sinc.sincronizar();
    const r = (n: string) => Object.keys((m.docs.get(n)?.c as Copia).r);
    assert.ok(r("site.json").includes("projeto") && !r("site.json").includes("card"));
    assert.ok(r("sprintos.json").includes("card") && !r("sprintos.json").includes("projeto"));
    sinc.sair();
  });
  test("se o armazém cai, nada se perde e o aviso aparece", async () => {
    const { banco, sinc, m } = novo();
    m.cai = true;
    banco.gravar("projeto", { nome: "P" });
    await sinc.sincronizar();
    assert.equal(sinc.erro, "Fora do ar");
    assert.ok(banco.sujo);
    m.cai = false;
    await sinc.sincronizar();
    assert.equal(sinc.erro, "");
    assert.ok(!banco.sujo && m.docs.has("site.json"));
    sinc.sair();
  });
  test("apagar o anexo apaga o arquivo", async () => {
    const { banco, sinc, m } = novo();
    const a = await sinc.anexar(banco.gravar("nota", { texto: "" }).id, new File(["x"], "a.txt"));
    banco.apagar("anexo", a.id);
    assert.deepEqual(m.apagados, ["arquivo1"]);
    sinc.sair();
  });
  test("na demonstração nada é enviado", async () => {
    const { banco, sinc, m } = novo();
    sinc.demo = true;
    banco.gravar("projeto", { nome: "P" });
    await sinc.sincronizar();
    assert.equal(m.docs.size, 0);
    sinc.sair();
  });
});
