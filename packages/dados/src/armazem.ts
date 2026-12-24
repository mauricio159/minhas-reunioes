/** Documento guardado fora. A versão muda a cada gravação. */
export interface Documento {
  id: string;
  versao: string;
}

/**
 * Onde os dados ficam. Hoje é o Google Drive da pessoa; para trocar por um servidor,
 * basta outra classe com estas funções: o resto do sistema não sabe a diferença.
 */
export interface Armazem {
  /** Há um acesso válido agora. */
  readonly ligado: boolean;
  /** O acesso venceu e a pessoa precisa entrar de novo. */
  readonly precisa: boolean;
  entrar(silencioso: boolean): Promise<void>;
  sair(): void;
  /** Os documentos, pelo nome. */
  listar(): Promise<Record<string, Documento>>;
  ler(id: string): Promise<unknown>;
  /** Cria (sem id) ou substitui um documento. */
  gravar(nome: string, conteudo: unknown, id?: string): Promise<void>;
  /** Guarda uma foto ou arquivo e devolve onde ficou. */
  enviarArquivo(arquivo: File): Promise<string>;
  baixarArquivo(id: string): Promise<Blob>;
  apagarArquivo(id: string): Promise<void>;
}

/** Recusa do armazém, já explicada para a pessoa. */
export class Falha extends Error {
  readonly codigo: number;
  constructor(codigo: number, mensagem?: string) {
    super(mensagem || "HTTP " + codigo);
    this.codigo = codigo;
  }
}
