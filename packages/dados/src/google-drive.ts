/// <reference path="./google.d.ts" />
import { Falha, type Armazem, type Documento } from "./armazem.ts";

const APP = "minhas-reunioes",
  PASTA = "Minhas Reuniões",
  API = "https://www.googleapis.com",
  /** Alcança só os arquivos que o site e o app criaram. */
  ESCOPO = "https://www.googleapis.com/auth/drive.file",
  LIMITE_SIMPLES = 5e6;

type ArquivoDrive = { id: string; name: string; modifiedTime: string };

/** Guarda os dados numa pasta do Google Drive da própria pessoa. */
export class GoogleDrive implements Armazem {
  precisa = false;
  private token: string | null = null;
  private vence = 0;
  private pasta: string | null = null;
  private readonly cliente: string;

  constructor(cliente: string) {
    this.cliente = cliente;
  }

  get ligado() {
    return this.token !== null;
  }

  async entrar(silencioso: boolean) {
    const oauth = window.google?.accounts?.oauth2;
    if (!oauth)
      throw new Error("A tela de login do Google não carregou. Confira se a rede libera accounts.google.com.");
    await new Promise<void>((sim, nao) => {
      const c = oauth.initTokenClient({
        client_id: this.cliente,
        scope: ESCOPO,
        callback: (r) => {
          if (r.error || !oauth.hasGrantedAllScopes(r, ESCOPO))
            return nao(new Error("Faltou permitir o acesso ao Google Drive."));
          this.token = r.access_token;
          this.vence = Date.now() + (Number(r.expires_in) - 60) * 1000;
          this.precisa = false;
          sim();
        },
        error_callback: (e) =>
          nao(
            new Error(
              e.type === "popup_failed_to_open"
                ? "O navegador bloqueou a janela do Google. Libere pop-ups para este site."
                : "O login foi fechado antes do fim.",
            ),
          ),
      });
      c.requestAccessToken(silencioso ? { prompt: "" } : {});
    });
  }

  sair() {
    if (this.token) window.google?.accounts.oauth2.revoke(this.token, () => {});
    this.token = this.pasta = null;
    this.vence = 0;
    this.precisa = false;
  }

  private async pedir(url: string, op: RequestInit = {}): Promise<Response> {
    const vencido = () => {
      this.precisa = true;
      return new Falha(401, "Entre de novo para continuar");
    };
    if (!this.token || Date.now() > this.vence) throw vencido();
    const r = await fetch(url, { ...op, headers: { ...op.headers, Authorization: "Bearer " + this.token } });
    if (r.status === 401) throw vencido();
    if (!r.ok)
      throw new Falha(
        r.status,
        r.status === 403
          ? "O Google recusou o acesso ao Drive. Confira se a API do Drive está ativada."
          : "O Drive respondeu com erro " + r.status,
      );
    return r;
  }

  private async arquivos(): Promise<Record<string, ArquivoDrive>> {
    const q = encodeURIComponent(`trashed=false and appProperties has { key='app' and value='${APP}' }`);
    const r = await this.pedir(
      `${API}/drive/v3/files?spaces=drive&pageSize=50&orderBy=createdTime&fields=files(id,name,modifiedTime)&q=${q}`,
    );
    const m: Record<string, ArquivoDrive> = {};
    for (const f of ((await r.json()) as { files: ArquivoDrive[] }).files) m[f.name] ??= f;
    return m;
  }

  async listar() {
    const l = await this.arquivos();
    await this.garantirPasta(l);
    const m: Record<string, Documento> = {};
    for (const n in l) if (n !== PASTA) m[n] = { id: l[n]!.id, versao: l[n]!.id + l[n]!.modifiedTime };
    return m;
  }

  private async garantirPasta(l?: Record<string, ArquivoDrive>): Promise<string> {
    if (this.pasta && !l) return this.pasta;
    const achada = (l ?? (await this.arquivos()))[PASTA]?.id;
    if (achada) return (this.pasta = achada);
    const r = await this.pedir(`${API}/drive/v3/files?fields=id`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: PASTA,
        mimeType: "application/vnd.google-apps.folder",
        appProperties: { app: APP },
      }),
    });
    return (this.pasta = ((await r.json()) as { id: string }).id);
  }

  /** Até 5 MB vai num pedido só; acima disso, pelo envio em etapas do Google. */
  private async enviar(meta: object, corpo: Blob, id?: string): Promise<string> {
    let r: Response;
    if (corpo.size <= LIMITE_SIMPLES) {
      const x = "corte" + crypto.randomUUID();
      const b = new Blob([
        `--${x}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n`,
        `--${x}\r\nContent-Type: ${corpo.type || "application/octet-stream"}\r\n\r\n`,
        corpo,
        `\r\n--${x}--`,
      ]);
      r = await this.pedir(`${API}/upload/drive/v3/files${id ? "/" + id : ""}?uploadType=multipart&fields=id`, {
        method: id ? "PATCH" : "POST",
        headers: { "Content-Type": "multipart/related; boundary=" + x },
        body: b,
      });
    } else {
      const etapa = await this.pedir(
        `${API}/upload/drive/v3/files${id ? "/" + id : ""}?uploadType=resumable&fields=id`,
        {
          method: id ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json; charset=UTF-8" },
          body: JSON.stringify(meta),
        },
      );
      r = await this.pedir(etapa.headers.get("Location")!, { method: "PUT", body: corpo });
    }
    return ((await r.json()) as { id: string }).id;
  }

  async ler(id: string): Promise<unknown> {
    return (await this.pedir(`${API}/drive/v3/files/${id}?alt=media`)).json();
  }

  async gravar(nome: string, conteudo: unknown, id?: string) {
    const meta = id
      ? {}
      : {
          name: nome,
          mimeType: "application/json",
          parents: [await this.garantirPasta()],
          appProperties: { app: APP },
        };
    await this.enviar(meta, new Blob([JSON.stringify(conteudo)], { type: "application/json" }), id);
  }

  async enviarArquivo(f: File) {
    const meta = {
      name: f.name,
      mimeType: f.type || "application/octet-stream",
      parents: [await this.garantirPasta()],
    };
    return this.enviar(meta, f);
  }

  async baixarArquivo(id: string) {
    return (await this.pedir(`${API}/drive/v3/files/${id}?alt=media`)).blob();
  }

  async apagarArquivo(id: string) {
    await this.pedir(`${API}/drive/v3/files/${id}`, { method: "DELETE" });
  }
}
