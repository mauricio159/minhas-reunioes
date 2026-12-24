import type { Anexo } from "@sprintos/regras";
import { DO_CELULAR, DO_SITE } from "./arquivos.ts";
import { Falha, type Armazem } from "./armazem.ts";
import type { Banco } from "./banco.ts";

const ESPERA = 1500,
  NOVA_TENTATIVA = 15000;

/** Leva as mudanças do banco para o armazém e traz as do celular e de outros navegadores. */
export class Sincronizador {
  /** Demonstração: tudo funciona, nada é salvo. */
  demo = false;
  erro = "";
  /** Hora da última rodada completa. */
  em = 0;
  ocupado: Promise<void> | null = null;
  /** chegou = vieram dados novos de fora. */
  aoMudar: (chegou: boolean) => void = () => {};
  private vistos: Record<string, string> = {};
  private alarme: ReturnType<typeof setTimeout> | undefined;
  private readonly imagens = new Map<string, string>();
  private readonly banco: Banco;
  private readonly armazem: Armazem;

  constructor(banco: Banco, armazem: Armazem) {
    this.banco = banco;
    this.armazem = armazem;
    banco.aoMudar = () => this.logo();
    banco.aoApagarAnexo = (id) => void this.apagarArquivo(id);
  }

  get ligado() {
    return this.armazem.ligado;
  }
  get precisa() {
    return this.armazem.precisa;
  }

  entrar(silencioso: boolean) {
    return this.armazem.entrar(silencioso);
  }

  sair() {
    this.armazem.sair();
    for (const u of this.imagens.values()) URL.revokeObjectURL(u);
    this.imagens.clear();
    clearTimeout(this.alarme);
    this.demo = false;
    this.vistos = {};
    this.em = 0;
    this.erro = "";
    this.banco.limpar();
  }

  private logo() {
    clearTimeout(this.alarme);
    this.alarme = setTimeout(() => void this.sincronizar(), ESPERA);
    this.aoMudar(false);
  }

  /** Uma rodada por vez; quem chega no meio espera a atual e faz outra. */
  async sincronizar() {
    if (this.demo) {
      this.banco.sujos.clear();
      this.em = Date.now();
      this.aoMudar(false);
      return;
    }
    if (!this.ligado) return;
    if (this.ocupado) {
      await this.ocupado;
      if (!this.banco.sujo) return;
    }
    this.ocupado = this.rodada();
    try {
      await this.ocupado;
    } finally {
      this.ocupado = null;
      this.aoMudar(false);
    }
  }

  private async rodada() {
    const { banco, armazem } = this;
    let chegou = false;
    try {
      const l = await armazem.listar();
      // Relê também os próprios arquivos: outro navegador pode ter escrito neles.
      for (const n of [DO_CELULAR, ...Object.keys(DO_SITE)]) {
        const f = l[n];
        if (!f || this.vistos[n] === f.versao) continue;
        chegou = banco.juntar(await armazem.ler(f.id)) || chegou;
        this.vistos[n] = f.versao;
      }
      for (const [n, tipos] of Object.entries(DO_SITE)) {
        if (!banco.sujos.has(n) && l[n]) continue;
        banco.sujos.delete(n);
        try {
          await armazem.gravar(n, banco.tudo(tipos), l[n]?.id);
        } catch (e) {
          banco.sujos.add(n);
          throw e;
        }
      }
      this.em = Date.now();
      this.erro = "";
    } catch (e) {
      this.erro =
        e instanceof Falha ? e.message : "Sem conexão com o Drive. Suas mudanças serão enviadas quando voltar.";
      if (banco.sujo && !this.precisa) {
        clearTimeout(this.alarme);
        this.alarme = setTimeout(() => void this.sincronizar(), NOVA_TENTATIVA);
      }
    }
    this.aoMudar(chegou);
  }

  async anexar(nota: string, arquivo: File): Promise<Anexo> {
    const id = crypto.randomUUID();
    let drive: string | null = null;
    if (this.demo) this.imagens.set(id, URL.createObjectURL(arquivo));
    else drive = await this.armazem.enviarArquivo(arquivo);
    return this.banco.gravar("anexo", {
      id,
      nota,
      nome: arquivo.name,
      mime: arquivo.type || "application/octet-stream",
      tamanho: arquivo.size,
      drive,
    });
  }

  /** Endereço local do anexo, baixado uma vez por visita. */
  async abrir(a: Anexo): Promise<string> {
    const pronta = this.imagens.get(a.id);
    if (pronta) return pronta;
    if (!a.drive) throw new Error("O celular ainda não enviou este arquivo.");
    const u = URL.createObjectURL(new Blob([await this.armazem.baixarArquivo(a.drive)], { type: a.mime }));
    this.imagens.set(a.id, u);
    return u;
  }

  private async apagarArquivo(id: string) {
    if (this.demo) return;
    try {
      await this.armazem.apagarArquivo(id);
    } catch {
      /* o celular limpa na próxima rodada */
    }
  }
}
