import type { Registro, Registros, Tipo } from "@sprintos/regras";
import { TIPOS, arquivoDe } from "./arquivos.ts";

/** Registro como viaja: pode ser só a marca de apagado, sem o conteúdo. */
type Guardado<T extends Tipo> = Registros[T] & { oculto?: number };
type Tabelas = { [T in Tipo]: Map<string, Guardado<T>> };
export type Copia = { v: number; em: number; r: Partial<Record<Tipo, unknown[]>> };
/** O que se grava: campos novos ou mudados; o resto vem do registro que já existe. */
export type Mudanca<T extends Tipo> = Partial<Registros[T]>;

/** Todos os dados em memória. Nada fica gravado neste computador; em cada registro vale a mudança mais recente. */
export class Banco {
  readonly r = Object.fromEntries(TIPOS.map((t) => [t, new Map()])) as unknown as Tabelas;
  /** Arquivos com mudanças ainda não enviadas. */
  readonly sujos = new Set<string>();
  private desligadas: Set<string | undefined> | null = null;
  /** Avisa quem sincroniza. */
  aoMudar: () => void = () => {};
  aoApagarAnexo: (arquivo: string) => void = () => {};

  get sujo() {
    return this.sujos.size > 0;
  }

  private tabela<T extends Tipo>(t: T) {
    return this.r[t] as Map<string, Guardado<T>>;
  }

  /** Conta de e-mail desligada, ou reunião tirada do site: some com as anotações e tarefas dela, sem apagar nada. */
  oculto(t: Tipo, x: Registro): boolean {
    let r = x as Registros["reuniao"];
    if (t === "tarefa" || t === "nota") {
      const dona = (x as Registros["tarefa"]).reuniao;
      const achada = dona ? this.r.reuniao.get(dona) : undefined;
      if (!achada || achada.apagado) return false;
      r = achada;
    } else if (t !== "reuniao") return false;
    this.desligadas ??= new Set([...this.r.conta.values()].filter((c) => !c.apagado && !c.ligada).map((c) => c.email));
    return r.site === 0 || this.desligadas.has(r.conta);
  }

  todos<T extends Tipo>(t: T): Registros[T][] {
    return [...this.tabela(t).values()].filter((x) => !x.apagado && !this.oculto(t, x));
  }

  um<T extends Tipo>(t: T, id?: string | null | false): Registros[T] | null {
    const x = id ? this.tabela(t).get(id) : undefined;
    return x && !x.apagado && !this.oculto(t, x) ? x : null;
  }

  gravar<T extends Tipo>(t: T, x: Mudanca<T>): Registros[T] {
    const antes = x.id ? this.tabela(t).get(x.id) : undefined,
      agora = Date.now();
    const novo = {
      apagado: 0,
      criado: agora,
      ...antes,
      ...x,
      id: x.id || crypto.randomUUID(),
      mudado: Math.max(agora, (antes?.mudado || 0) + 1),
    } as Guardado<T>;
    this.tabela(t).set(novo.id, novo);
    this.marcar(t);
    return novo;
  }

  /** Apaga e leva junto o que não faz sentido sozinho; o resto fica, sem o vínculo. */
  apagar(t: Tipo, id: string) {
    const x = this.r[t].get(id);
    if (!x) return;
    const ligados = <F extends Tipo>(f: F, campo: keyof Registros[F]) => this.todos(f).filter((y) => y[campo] === id);
    if (t === "nota") for (const a of ligados("anexo", "nota")) this.apagar("anexo", a.id);
    if (t === "projeto") {
      for (const f of ["reuniao", "nota", "tarefa", "sprint", "card"] as const)
        for (const y of ligados(f, "projeto")) this.gravar(f, { id: y.id, projeto: null });
      for (const f of ["objetivo", "feature", "dependencia", "risco"] as const)
        for (const y of ligados(f, "projeto")) this.apagar(f, y.id);
    }
    if (t === "reuniao") {
      for (const n of ligados("nota", "reuniao")) this.apagar("nota", n.id);
      for (const y of ligados("tarefa", "reuniao")) this.gravar("tarefa", { id: y.id, reuniao: null });
    }
    if (t === "equipe")
      for (const f of ["membro", "sprint"] as const) for (const y of ligados(f, "equipe")) this.apagar(f, y.id);
    if (t === "sprint")
      for (const f of ["card", "feedback"] as const) for (const y of ligados(f, "sprint")) this.apagar(f, y.id);
    if (t === "sprint")
      for (const f of ["tarefa", "combinado"] as const)
        for (const y of ligados(f, "sprint")) this.gravar(f, { id: y.id, sprint: null });
    if (t === "membro")
      for (const f of ["ausencia", "feedback", "combinado"] as const)
        for (const y of ligados(f, "membro")) this.apagar(f, y.id);
    if (t === "feature") for (const y of ligados("card", "feature")) this.gravar("card", { id: y.id, feature: null });
    if (t === "sprint")
      for (const y of ligados("feature", "sprint")) this.gravar("feature", { id: y.id, sprint: null });
    if (t === "equipe")
      for (const y of this.todos("dependencia"))
        if (y.equipe === id || y.de === id)
          this.gravar("dependencia", { id: y.id, ...(y.equipe === id ? { equipe: "" } : { de: "" }) });
    if (t === "anexo") {
      const { drive } = x as Registros["anexo"];
      if (drive) this.aoApagarAnexo(drive);
    }
    (this.r[t] as Map<string, unknown>).set(id, { id, apagado: 1, mudado: Math.max(Date.now(), x.mudado + 1) });
    this.marcar(t);
  }

  private marcar(t: Tipo) {
    this.desligadas = null;
    this.sujos.add(arquivoDe(t));
    this.aoMudar();
  }

  /** Junta o que veio de fora. Responde se algo mudou. */
  juntar(de: unknown): boolean {
    const veio = (de as Copia | null)?.r;
    let mudou = false;
    for (const t of TIPOS)
      for (const x of (veio?.[t] || []) as Guardado<typeof t>[]) {
        if (typeof x.id !== "string" || !/^[a-f0-9-]{36}$/.test(x.id)) continue;
        const aqui = this.r[t].get(x.id);
        if (aqui && aqui.mudado >= x.mudado) continue;
        // Apagado ou ocultado no celular: fica só a marca, sem o conteúdo.
        const novo = x.apagado
          ? { id: x.id, apagado: 1, mudado: x.mudado, ...(x.oculto ? { oculto: 1 } : {}) }
          : { ...x };
        (this.r[t] as Map<string, unknown>).set(x.id, novo);
        mudou = true;
      }
    this.desligadas = null;
    return mudou;
  }

  tudo(tipos: Tipo[] = TIPOS): Copia {
    return { v: 2, em: Date.now(), r: Object.fromEntries(tipos.map((t) => [t, [...this.r[t].values()]])) };
  }

  limpar() {
    for (const t of TIPOS) this.r[t].clear();
    this.sujos.clear();
    this.desligadas = null;
  }
}
