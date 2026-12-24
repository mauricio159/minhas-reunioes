"use strict";
/* Dados e sincronização. O site grava só o próprio arquivo (site.json) e lê o do celular (celular.json);
   em cada registro vale a mudança mais recente. Nada fica gravado neste computador. */
const TIPOS = ["projeto", "reuniao", "nota", "anexo", "tarefa"];
const APP = "minhas-reunioes", PASTA = "Minhas Reuniões", MEU = "site.json", OUTRO = "celular.json";
const API = "https://www.googleapis.com", ESCOPO = "https://www.googleapis.com/auth/drive.file";

class Falha extends Error { constructor(codigo, m) { super(m || "HTTP " + codigo); this.codigo = codigo; } }

const banco = {
  r: Object.fromEntries(TIPOS.map((t) => [t, new Map()])),
  sujo: false,
  todos(t) { return [...this.r[t].values()].filter((x) => !x.apagado); },
  um(t, id) { const x = id && this.r[t].get(id); return x && !x.apagado ? x : null; },
  gravar(t, x) {
    const antes = x.id && this.r[t].get(x.id), agora = Date.now();
    const novo = { apagado: 0, criado: agora, ...antes, ...x, id: x.id || crypto.randomUUID(), mudado: Math.max(agora, (antes?.mudado || 0) + 1) };
    this.r[t].set(novo.id, novo);
    this.sujo = true;
    nuvem.logo();
    return novo;
  },
  apagar(t, id) {
    const x = this.r[t].get(id);
    if (!x) return;
    if (t === "nota") for (const a of this.todos("anexo")) if (a.nota === id) this.apagar("anexo", a.id);
    if (t === "projeto") for (const f of ["reuniao", "nota", "tarefa"]) for (const y of this.todos(f)) if (y.projeto === id) this.gravar(f, { id: y.id, projeto: null });
    if (t === "reuniao") {
      for (const n of this.todos("nota")) if (n.reuniao === id) this.apagar("nota", n.id);
      for (const y of this.todos("tarefa")) if (y.reuniao === id) this.gravar("tarefa", { id: y.id, reuniao: null });
    }
    if (t === "anexo" && x.drive) nuvem.apagarArquivo(x.drive);
    this.r[t].set(id, { id, apagado: 1, mudado: Math.max(Date.now(), x.mudado + 1) });
    this.sujo = true;
    nuvem.logo();
  },
  juntar(de) {
    let mudou = false;
    for (const t of TIPOS) for (const x of de?.r?.[t] || []) {
      if (typeof x.id !== "string" || !/^[a-f0-9-]{36}$/.test(x.id)) continue;
      const aqui = this.r[t].get(x.id);
      if (aqui && aqui.mudado >= x.mudado) continue;
      // Apagado ou ocultado no celular: fica só a marca, sem o conteúdo.
      this.r[t].set(x.id, x.apagado ? { id: x.id, apagado: 1, mudado: x.mudado, ...(x.oculto ? { oculto: 1 } : {}) } : { ...x });
      mudou = true;
    }
    return mudou;
  },
  tudo() { return { v: 1, em: Date.now(), r: Object.fromEntries(TIPOS.map((t) => [t, [...this.r[t].values()]])) }; },
  limpar() { for (const t of TIPOS) this.r[t].clear(); this.sujo = false; },
};

const nuvem = {
  token: null, vence: 0, cliente: null, demo: false, estado: "", erro: "", em: 0, precisa: false,
  pasta: null, meu: null, ocupado: null, alarme: 0, aoMudar: () => {}, imagens: new Map(),

  async entrar(silencioso) {
    if (!window.google?.accounts?.oauth2) throw new Error("A tela de login do Google não carregou. Confira se a rede libera accounts.google.com.");
    await new Promise((sim, nao) => {
      this.cliente = google.accounts.oauth2.initTokenClient({
        client_id: window.CLIENTE, scope: ESCOPO,
        callback: (r) => {
          if (r.error || !google.accounts.oauth2.hasGrantedAllScopes(r, ESCOPO)) return nao(new Error("Faltou permitir o acesso ao Google Drive."));
          this.token = r.access_token;
          this.vence = Date.now() + (Number(r.expires_in) - 60) * 1000;
          this.precisa = false;
          sim();
        },
        error_callback: (e) => nao(new Error(e.type === "popup_failed_to_open" ? "O navegador bloqueou a janela do Google. Libere pop-ups para este site." : "O login foi fechado antes do fim.")),
      });
      this.cliente.requestAccessToken(silencioso ? { prompt: "" } : {});
    });
  },
  sair() {
    if (this.token) google.accounts.oauth2.revoke(this.token, () => {});
    for (const u of this.imagens.values()) URL.revokeObjectURL(u);
    this.imagens.clear();
    Object.assign(this, { token: null, vence: 0, demo: false, pasta: null, meu: null, ["v" + MEU]: "", ["v" + OUTRO]: "", em: 0, precisa: false, erro: "" });
    banco.limpar();
  },

  async pedir(url, op = {}) {
    if (!this.token || Date.now() > this.vence) { this.precisa = true; throw new Falha(401, "Entre de novo para continuar"); }
    const r = await fetch(url, { ...op, headers: { ...op.headers, Authorization: "Bearer " + this.token } });
    if (r.status === 401) { this.precisa = true; throw new Falha(401, "Entre de novo para continuar"); }
    if (!r.ok) throw new Falha(r.status, r.status === 403 ? "O Google recusou o acesso ao Drive. Confira se a API do Drive está ativada." : "O Drive respondeu com erro " + r.status);
    return r;
  },
  async lista() {
    const q = `trashed=false and appProperties has { key='app' and value='${APP}' }`;
    const { files } = await (await this.pedir(`${API}/drive/v3/files?spaces=drive&pageSize=50&orderBy=createdTime&fields=files(id,name,modifiedTime)&q=${encodeURIComponent(q)}`)).json();
    const m = {};
    for (const f of files) m[f.name] ??= f;
    return m;
  },
  async enviar(meta, corpo, id) {
    // Até 5 MB vai num pedido só; acima disso, pelo envio em etapas do Google.
    if (corpo.size <= 5e6) {
      const x = "corte" + crypto.randomUUID();
      const b = new Blob([`--${x}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${x}\r\nContent-Type: ${corpo.type || "application/octet-stream"}\r\n\r\n`, corpo, `\r\n--${x}--`]);
      return (await this.pedir(`${API}/upload/drive/v3/files${id ? "/" + id : ""}?uploadType=multipart&fields=id`, { method: id ? "PATCH" : "POST", headers: { "Content-Type": "multipart/related; boundary=" + x }, body: b })).json();
    }
    const r = await this.pedir(`${API}/upload/drive/v3/files?uploadType=resumable&fields=id`, { method: "POST", headers: { "Content-Type": "application/json; charset=UTF-8" }, body: JSON.stringify(meta) });
    return (await this.pedir(r.headers.get("Location"), { method: "PUT", body: corpo })).json();
  },
  async garantirPasta(l) {
    if (this.pasta && !l) return this.pasta;
    l ??= await this.lista();
    this.pasta = l[PASTA]?.id ?? (await (await this.pedir(`${API}/drive/v3/files?fields=id`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: PASTA, mimeType: "application/vnd.google-apps.folder", appProperties: { app: APP } }),
    })).json()).id;
    return this.pasta;
  },

  logo() {
    clearTimeout(this.alarme);
    this.alarme = setTimeout(() => this.sincronizar(), 1500);
    this.aoMudar(false);
  },
  /** Uma rodada por vez; quem chega no meio espera a atual e faz outra. */
  async sincronizar() {
    if (this.demo) { banco.sujo = false; this.em = Date.now(); this.aoMudar(false); return; }
    if (!this.token) return;
    if (this.ocupado) { await this.ocupado; if (!banco.sujo) return; }
    this.ocupado = this.rodada();
    try { await this.ocupado; } finally { this.ocupado = null; this.aoMudar(false); }
  },
  async rodada() {
    let chegou = false;
    try {
      const l = await this.lista();
      await this.garantirPasta(l);
      for (const n of [OUTRO, MEU]) {
        const f = l[n];
        // Relê também o próprio arquivo: outro navegador pode ter escrito nele.
        if (!f || this["v" + n] === f.id + f.modifiedTime) continue;
        chegou = banco.juntar(await (await this.pedir(`${API}/drive/v3/files/${f.id}?alt=media`)).json()) || chegou;
        this["v" + n] = f.id + f.modifiedTime;
      }
      if (!l[MEU]) this.meu = null;
      else this.meu = l[MEU].id;
      if (banco.sujo || !this.meu) {
        banco.sujo = false;
        try {
          const corpo = new Blob([JSON.stringify(banco.tudo())], { type: "application/json" });
          const meta = this.meu ? {} : { name: MEU, mimeType: "application/json", parents: [this.pasta], appProperties: { app: APP } };
          this.meu = (await this.enviar(meta, corpo, this.meu)).id;
        } catch (e) { banco.sujo = true; throw e; }
      }
      this.em = Date.now();
      this.erro = "";
    } catch (e) {
      this.erro = e instanceof Falha ? e.message : "Sem conexão com o Drive. Suas mudanças serão enviadas quando voltar.";
      if (banco.sujo && !this.precisa) { clearTimeout(this.alarme); this.alarme = setTimeout(() => this.sincronizar(), 15000); }
    }
    this.aoMudar(chegou);
  },

  async anexar(nota, arquivo) {
    const id = crypto.randomUUID(), mime = arquivo.type || "application/octet-stream";
    let drive = null;
    if (!this.demo) drive = (await this.enviar({ name: arquivo.name, mimeType: mime, parents: [await this.garantirPasta()] }, arquivo)).id;
    else this.imagens.set(id, URL.createObjectURL(arquivo));
    return banco.gravar("anexo", { id, nota, nome: arquivo.name, mime, tamanho: arquivo.size, drive });
  },
  /** Endereço local do anexo, baixado uma vez por visita. */
  async abrir(a) {
    if (this.imagens.has(a.id)) return this.imagens.get(a.id);
    if (!a.drive) throw new Error("O celular ainda não enviou este arquivo.");
    const b = await (await this.pedir(`${API}/drive/v3/files/${a.drive}?alt=media`)).blob();
    const u = URL.createObjectURL(new Blob([b], { type: a.mime }));
    this.imagens.set(a.id, u);
    return u;
  },
  async apagarArquivo(id) {
    if (this.demo) return;
    try { await this.pedir(`${API}/drive/v3/files/${id}`, { method: "DELETE" }); } catch (e) { /* o celular limpa na próxima rodada */ }
  },
};
