"use strict";
const $ = (s) => document.querySelector(s);
/** Cria um elemento. Texto entra sempre como texto, nunca como HTML. */
function h(tag, a = {}, ...f) {
  const [nome, ...classes] = tag.split(".");
  const e = document.createElement(nome || "div");
  if (classes.length) e.className = classes.join(" ");
  for (const [k, v] of Object.entries(a || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (k === "value" || k === "checked") e[k] = v;
    else e.setAttribute(k, v === true ? "" : v);
  }
  e.append(...f.flat(9).filter((x) => x != null && x !== false && x !== ""));
  return e;
}
const bt = (texto, fn, cor = "") => h("button.bt" + (cor && "." + cor), { type: "button", onclick: fn }, texto);

// ---- datas e textos ----
const DIA = 86400000;
const zero = (ms) => { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d; };
const dias = (a, b) => Math.round((zero(b) - zero(a)) / DIA);
const fmt = (ms, o) => new Intl.DateTimeFormat("pt-BR", o).format(ms).replaceAll(".", "");
const hora = (ms) => fmt(ms, { hour: "2-digit", minute: "2-digit" });
const curto = (ms) => fmt(ms, { day: "numeric", month: "short", ...(Math.abs(dias(Date.now(), ms)) > 180 && { year: "numeric" }) }).replaceAll(" de ", " ");
const comAno = (ms) => fmt(ms, { day: "numeric", month: "short", year: "numeric" }).replaceAll(" de ", " ");
const longo = (ms) => fmt(ms, { day: "numeric", month: "long" });
const nomeDia = (ms) => { const n = dias(Date.now(), ms); if (n >= -1 && n <= 1) return ["Ontem", "Hoje", "Amanhã"][n + 1]; const s = fmt(ms, { weekday: "short" }); return s[0].toUpperCase() + s.slice(1) + ", " + curto(ms); };
const diaHora = (ms) => nomeDia(ms) + ", " + hora(ms);
const conta = (n, um, varios) => n + " " + (n === 1 ? um : varios);
const junta = (...p) => p.filter(Boolean).join(" · ");
const paraCampo = (ms) => { if (!ms) return ""; const d = new Date(ms); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
const deCampo = (s) => (s ? new Date(s).getTime() : 0);
const deData = (s, hr) => (s ? new Date(s + "T" + hr).getTime() : 0);

const quem = (t) => t.responsavel || "Você";
const atrasada = (t) => t.estado === 0 && t.prazo > 0 && t.prazo < Date.now();
const atraso = (t) => { const n = dias(t.prazo, Date.now()); return n <= 0 ? "Venceu hoje" : conta(n, "dia de atraso", "dias de atraso"); };
const entrega = (prazo, fim) => { const n = dias(fim, prazo); return n === 0 ? "no prazo" : conta(Math.abs(n), "dia", "dias") + (n > 0 ? " antes" : " depois"); };
const vao = (r) => (r.pessoas || []).filter((p) => p.r !== 3).length;
const porData = (c) => (a, b) => (a[c] || Infinity) - (b[c] || Infinity) || a.criado - b.criado;
const tarefas = (f) => banco.todos("tarefa").filter(f).sort(porData("prazo"));
const notas = (f) => banco.todos("nota").filter(f).sort(porData("criado"));
const anexos = (n) => banco.todos("anexo").filter((a) => a.nota === n).sort(porData("criado"));

// ---- estado da tela ----
let tela = { v: "agenda" }, sel = null, periodo = "hoje";
const PERIODOS = [["hoje", "Hoje"], ["amanha", "Amanhã"], ["sete", "7 dias"], ["trinta", "30 dias"], ["sprint", "Sprint atual"]];
/** Início e fim do período. Os mesmos do celular e do widget. */
function intervalo(p) {
  const d = (n) => zero(Date.now() + n * DIA + (n ? 7200000 : 0)).getTime();
  if (p === "sprint") { const f = abertas().map((s) => s.fim).sort().pop(); return f ? [d(0), Math.max(d(1), Regras.deChave(Regras.mais(f, 1)))] : [d(0), d(0)]; }
  return { hoje: [d(0), d(1)], amanha: [d(1), d(2)], sete: [d(0), d(8)], trinta: [d(0), d(31)], antes: [d(-30), Date.now()] }[p];
}
const abas = (l, atual, fn, nome) => h("div.abas", { role: "group", "aria-label": nome }, l.map(([v, n]) => h("button", { type: "button", "aria-pressed": String(v === atual), onclick: () => fn(v) }, n)));
const ir = (t, s = null) => { tela = t; sel = s; desenhar(); window.scrollTo(0, 0); };
const escolher = (tipo, id) => { sel = { tipo, id }; desenhar(); const p = $(".painel"); if (p && innerWidth < 900) p.scrollIntoView({ block: "start" }); };

function avisar(texto, acao, fn) {
  const d = h("div", {}, h("span", {}, texto), acao && h("button", { type: "button", onclick: () => { d.remove(); fn(); } }, acao));
  $("#avisos").replaceChildren(d);
  setTimeout(() => d.remove(), 7000);
}

function dialogo(titulo, campos, ok, fn, extra) {
  const f = h("form", { method: "dialog", onsubmit: (e) => { e.preventDefault(); if (fn(new FormData(f)) !== false) d.close(); } },
    h("h2", {}, titulo), campos, h("div.acoes", {}, h("button.bt.azul", { type: "submit" }, ok), bt("Voltar", () => d.close()), extra && extra(() => d.close())));
  const d = h("dialog", { onclose: () => d.remove() }, f);
  document.body.append(d);
  d.showModal();
}
const confirmar = (titulo, texto, sim, fn) => dialogo(titulo, h("p", {}, texto), sim, fn);

// ---- mudanças ----
function estado(t, e) {
  const antes = { id: t.id, estado: t.estado, fim: t.fim };
  banco.gravar("tarefa", { id: t.id, estado: e, fim: e ? Date.now() : 0 });
  desenhar();
  avisar(["Tarefa reaberta", "Tarefa concluída", "Tarefa cancelada"][e], "Desfazer", () => { banco.gravar("tarefa", antes); desenhar(); });
}
function adiar(t) {
  dialogo("Adiar para", h("label", {}, "Novo prazo", h("input", { type: "datetime-local", name: "p", required: true, value: paraCampo(Math.max(Date.now(), t.prazo || 0) + DIA) })), "Adiar", (d) => {
    banco.gravar("tarefa", { id: t.id, prazo: deCampo(d.get("p")), estado: 0, fim: 0, adiamentos: (t.adiamentos || 0) + (t.prazo ? 1 : 0) });
    desenhar();
  });
}
function novaTarefa(base = {}) {
  const amanha = zero(Date.now() + DIA).getTime() + 9 * 3600000;
  dialogo("Nova tarefa", camposTarefa({ titulo: base.titulo || "", responsavel: "", prazo: amanha, aviso: 60, projeto: null, ...base }), "Criar tarefa", (d) => {
    const t = lerTarefa(d);
    if (!t.titulo) return false;
    const x = banco.gravar("tarefa", { reuniao: null, contato: contato(t.responsavel, base.reuniao), estado: 0, adiamentos: 0, fim: 0, ...base, ...t });
    if (tela.v === "projeto" || sel) desenhar(); else escolher("tarefa", x.id);
    avisar("Tarefa criada");
  });
}
function contato(nome, reuniao) {
  const p = (banco.um("reuniao", reuniao)?.pessoas || []).find((x) => x.n === nome);
  return p?.e || banco.todos("tarefa").find((t) => t.responsavel === nome && t.contato)?.contato || "";
}
function camposTarefa(t) {
  const gente = new Set([...(banco.um("reuniao", t.reuniao)?.pessoas || []).map((p) => p.n), ...banco.todos("tarefa").map((x) => x.responsavel)].filter(Boolean));
  const projetos = banco.todos("projeto").filter((p) => !p.fim || p.id === t.projeto);
  return [
    h("label", {}, "O que precisa ser feito?", h("input", { name: "titulo", required: true, maxlength: 300, value: t.titulo })),
    h("div.dupla", {},
      h("label", {}, "Prazo", h("input", { type: "datetime-local", name: "prazo", value: paraCampo(t.prazo) })),
      h("label", {}, "Avisar no celular", h("select", { name: "aviso" }, [[0, "Na hora"], [60, "1 hora antes"], [1440, "1 dia antes"], [-1, "Não avisar"]].map(([v, n]) => h("option", { value: v, selected: Number(t.aviso) === v }, n))))),
    h("label", {}, "Horas previstas (opcional)", h("input", { type: "number", name: "horas", min: 0, max: 400, step: "0.5", placeholder: "Entram na previsão da sprint", value: t.minutos ? t.minutos / 60 : "" })),
    h("div.dupla", {},
      h("label", {}, "Responsável", h("input", { name: "responsavel", list: "gente", placeholder: "Você", value: t.responsavel || "" }), h("datalist", { id: "gente" }, [...gente].map((n) => h("option", { value: n })))),
      h("label", {}, "Projeto", h("select", { name: "projeto" }, h("option", { value: "" }, "Tarefa avulsa"), projetos.map((p) => h("option", { value: p.id, selected: p.id === t.projeto }, p.nome))))),
  ];
}
const lerTarefa = (d) => ({ titulo: d.get("titulo").trim(), prazo: deCampo(d.get("prazo")), aviso: Number(d.get("aviso")), responsavel: d.get("responsavel").trim(), projeto: d.get("projeto") || null, minutos: Math.max(0, Math.round(Number(d.get("horas")) * 60) || 0) });

function editarProjeto(p) {
  dialogo(p ? "Editar projeto" : "Novo projeto", [
    h("label", {}, "Nome", h("input", { name: "nome", required: true, maxlength: 200, value: p?.nome || "" })),
    h("label", {}, "Objetivo", h("textarea", { name: "descricao", rows: 3, value: p?.descricao || "" })),
    h("div.dupla", {},
      h("label", {}, "Início", h("input", { type: "date", name: "inicio", value: paraCampo(p ? p.inicio : Date.now()).slice(0, 10) })),
      h("label", {}, "Entrega", h("input", { type: "date", name: "prazo", value: paraCampo(p?.prazo).slice(0, 10) })),
      h("label", {}, "Modelo", h("select", { name: "modelo" }, [["", "Projeto com sprints"], ["safe", "SAFe: um PI, de 8 a 12 semanas"]].map(([v, n]) => h("option", { value: v, selected: (p?.modelo || "") === v }, n)))),
      h("label", {}, "Total de cards previsto (opcional)", h("input", { type: "number", name: "escopo", min: 0, max: 9999, placeholder: "Melhora a previsão de entrega", value: p?.escopo || "" }))),
  ], p ? "Salvar" : "Criar projeto", (d) => {
    const x = { nome: d.get("nome").trim(), descricao: d.get("descricao").trim(), inicio: deData(d.get("inicio"), "00:00"), prazo: deData(d.get("prazo"), "18:00"), modelo: d.get("modelo"), escopo: Math.max(0, Math.round(Number(d.get("escopo")) || 0)) };
    if (!x.nome) return false;
    if (x.prazo && x.inicio && x.prazo < x.inicio) { avisar("A entrega está antes do início"); return false; }
    const n = banco.gravar("projeto", p ? { id: p.id, ...x } : { fim: 0, ...x });
    p ? desenhar() : ir({ v: "projeto", id: n.id });
  }, p && ((fechar) => [
    bt(p.fim ? "Reabrir projeto" : "Concluir projeto", () => { banco.gravar("projeto", { id: p.id, fim: p.fim ? 0 : Date.now() }); fechar(); desenhar(); }, "suave"),
    bt("Apagar", () => { fechar(); confirmar("Apagar este projeto?", "As reuniões, anotações e tarefas continuam, sem projeto.", "Apagar", () => { banco.apagar("projeto", p.id); ir({ v: "agenda" }); }); }, "alerta"),
  ]));
}
const TIPOS_REUNIAO = ["Reunião", "Daily", "Planejamento", "Revisão", "Retrospectiva", "1:1", "Alinhamento", "Acompanhamento", "Apresentação", "Treinamento", "Entrevista", "Equipe", "Externa", "Compromisso"];
function editarReuniao(r, base = {}) {
  const ini = r?.inicio || zero(Date.now()).getTime() + 9 * 3600000;
  dialogo(r ? "Editar reunião" : "Registrar reunião", [
    h("label", {}, "Título", h("input", { name: "titulo", required: true, maxlength: 300, value: r?.titulo || "" })),
    h("div.dupla", {},
      h("label", {}, "Início", h("input", { type: "datetime-local", name: "inicio", required: true, value: paraCampo(ini) })),
      h("label", {}, "Fim", h("input", { type: "datetime-local", name: "fim", required: true, value: paraCampo(r?.fim || ini + 3600000) }))),
    h("div.dupla", {}, h("label", {}, "Tipo", h("select", { name: "tipo" }, TIPOS_REUNIAO.map((n) => h("option", { value: n, selected: (r?.tipo || "Reunião") === n }, n)))),
      h("label", {}, "Participantes, separados por vírgula", h("input", { name: "pessoas", list: "gente", value: (r?.pessoas || []).map((p) => p.n).join(", ") }))),
  ], r ? "Salvar" : "Registrar", (d) => {
    const x = { titulo: d.get("titulo").trim(), inicio: deCampo(d.get("inicio")), fim: deCampo(d.get("fim")), tipo: d.get("tipo") };
    if (!x.titulo) return false;
    if (x.fim < x.inicio) { avisar("O fim está antes do início"); return false; }
    const velhas = r?.pessoas || [];
    x.pessoas = d.get("pessoas").split(",").map((s) => s.trim()).filter(Boolean).map((n) => velhas.find((p) => p.n === n) || { n, e: "", r: 0, o: false });
    const n = banco.gravar("reuniao", r ? { id: r.id, ...x } : { projeto: null, local: "", ...base, ...x });
    escolher("reuniao", n.id);
  });
}

// ---- peças ----
function linhaTarefa(t, info, abrir) {
  const c = t.estado === 1 ? "feita" : atrasada(t) ? "atraso" : "";
  return h("div.tarefa" + (c && "." + c), {},
    h("button.marca-ok", { type: "button", "aria-label": (t.estado === 1 ? "Reabrir: " : "Concluir: ") + t.titulo, onclick: () => estado(t, t.estado === 1 ? 0 : 1) }, h("i")),
    h("button.abre", { type: "button", onclick: () => (abrir ? abrir() : escolher("tarefa", t.id)) }, h("b", {}, t.titulo), h("small", {}, info)),
    atrasada(t) && bt("Adiar", () => adiar(t)));
}
const infoTarefa = (t, dia) => junta(atrasada(t) ? atraso(t) : t.estado === 2 ? "Cancelada" : t.prazo ? (dia ? diaHora(t.prazo) : hora(t.prazo)) : "Sem prazo", t.responsavel, banco.um("projeto", t.projeto)?.nome || (t.projeto ? "" : "Avulsa"));
const linhaReuniao = (r, dia) => h("button.cartao", { type: "button", onclick: () => escolher("reuniao", r.id) }, h("b", {}, r.titulo),
  h("small", {}, junta(dia ? diaHora(r.inicio) : hora(r.inicio) + " às " + hora(r.fim), r.tipo !== "Reunião" && r.tipo, vao(r) > 1 && conta(vao(r), "pessoa", "pessoas"), banco.um("projeto", r.projeto)?.nome)));

function peca(a) {
  const ext = /\.([a-z0-9]{1,5})$/i.exec(a.nome)?.[1].toUpperCase() || "ARQUIVO", foto = a.mime?.startsWith("image/");
  const abrir = async () => {
    try {
      const u = await nuvem.abrir(a);
      // Só imagem, PDF e texto simples abrem aqui; o resto é baixado, para nada rodar dentro do site.
      if (/^image\/(png|jpeg|gif|webp|avif|bmp)$|^application\/pdf$|^text\/plain$/.test(a.mime)) window.open(u, "_blank", "noopener");
      else h("a", { href: u, download: a.nome }).click();
    } catch (e) { avisar(e.message); }
  };
  const c = h("div.anexo", {}, h("button", { type: "button", "aria-label": "Abrir " + a.nome, onclick: abrir }, h("b", {}, ext), h("span", {}, a.nome)),
    h("button.x", { type: "button", "aria-label": "Remover " + a.nome, onclick: () => confirmar("Remover este anexo?", a.nome, "Remover", () => { banco.apagar("anexo", a.id); desenhar(); }) }, "×"));
  if (foto) nuvem.abrir(a).then((u) => c.firstChild.append(h("img", { src: u, alt: "" })), () => {});
  return c;
}

const pendentes = new Map();
function blocoNota(n) {
  const area = h("textarea", { rows: 5, "aria-label": "Anotação", placeholder: "Escreva o que foi combinado", value: n.texto || "",
    oninput: () => { clearTimeout(pendentes.get(n.id)?.t); const grava = () => { pendentes.delete(n.id); if (banco.um("nota", n.id)) banco.gravar("nota", { id: n.id, texto: area.value }); }; pendentes.set(n.id, { t: setTimeout(grava, 700), grava }); },
    onblur: () => { const p = pendentes.get(n.id); if (p) { clearTimeout(p.t); p.grava(); } },
    onpaste: (e) => { const f = [...(e.clipboardData?.files || [])]; if (f.length) { e.preventDefault(); anexar(n, f); } } });
  const campo = h("input", { type: "file", multiple: true, hidden: true, onchange: () => anexar(n, [...campo.files]) });
  const solta = h("div.solta", {}, h("span", {}, "Arraste fotos e arquivos para cá, ou cole uma imagem"), bt("Escolher", () => campo.click(), "suave"), campo);
  const caixa = h("div.nota", {}, area, anexos(n.id).length > 0 && h("div.anexos", {}, anexos(n.id).map(peca)), solta,
    h("div.acoes", {}, h("small.suave", { style: "flex:1;align-self:center" }, diaHora(n.criado)), bt("Apagar anotação", () => confirmar("Apagar esta anotação?", "O texto e os anexos serão apagados.", "Apagar", () => { banco.apagar("nota", n.id); if (sel?.tipo === "nota") sel = null; desenhar(); }))));
  for (const ev of ["dragover", "dragleave", "drop"]) caixa.addEventListener(ev, (e) => {
    if (![...(e.dataTransfer?.types || [])].includes("Files")) return;
    e.preventDefault();
    solta.classList.toggle("em", ev === "dragover");
    if (ev === "drop") anexar(n, [...e.dataTransfer.files]);
  });
  return caixa;
}
async function anexar(n, l) {
  for (const f of l) {
    if (f.size > 100e6) { avisar(f.name + " passa de 100 MB"); continue; }
    avisar("Enviando " + f.name);
    try { await nuvem.anexar(n.id, f); avisar("Anexado: " + f.name); } catch (e) { avisar("Não consegui enviar " + f.name + ". " + e.message); }
  }
  desenhar();
}

// ---- painel de detalhe ----
function painel() {
  const x = sel && banco.um(sel.tipo, sel.id);
  if (!x) return h("section.painel", { "aria-label": "Detalhe" }, h("p.suave", {}, "Escolha um item para ver, anotar ou editar."));
  if (sel.tipo === "tarefa") return painelTarefa(x);
  if (sel.tipo === "nota") return h("section.painel", { "aria-label": "Detalhe" }, h("h2", {}, "Anotação"), blocoNota(x));
  const projetos = banco.todos("projeto").filter((p) => !p.fim || p.id === x.projeto);
  const ligadas = notas((n) => n.reuniao === x.id), feitas = tarefas((t) => t.reuniao === x.id);
  const rapida = h("input", { "aria-label": "Criar tarefa desta reunião", placeholder: "O que ficou combinado?" });
  const criar = () => novaTarefa({ titulo: rapida.value.trim(), reuniao: x.id, projeto: x.projeto || null });
  const cards = banco.todos("card").filter((c) => c.reuniao === x.id);
  return h("section.painel", { "aria-label": "Detalhe" },
    h("div", {}, h("h2", {}, x.titulo), h("p.suave", {}, junta(nomeDia(x.inicio) + ", " + hora(x.inicio) + " às " + hora(x.fim), x.tipo !== "Reunião" && x.tipo, x.local))),
    h("label", {}, "Projeto", h("select", { onchange: (e) => { const p = e.target.value || null; banco.gravar("reuniao", { id: x.id, projeto: p }); for (const t of ["nota", "tarefa"]) for (const y of banco.todos(t)) if (y.reuniao === x.id) banco.gravar(t, { id: y.id, projeto: p }); desenhar(); } },
      h("option", { value: "" }, "Sem projeto"), projetos.map((p) => h("option", { value: p.id, selected: p.id === x.projeto }, p.nome)))),
    x.projeto && bt("Ver linha do tempo do projeto", () => ir({ v: "linha", tipo: "projeto", id: x.projeto }), "suave"),
    ligacaoSprint(x),
    x.pessoas?.length > 0 && h("details", {}, h("summary", {}, conta(vao(x), "pessoa", "pessoas")), h("ul.pessoas", {}, x.pessoas.map((p) => h("li", {}, p.n, h("span", {}, p.o ? "Organiza" : ["", "Confirmou", "Talvez", "Recusou"][p.r]))))),
    h("div", {}, h("h3", {}, "Anotações"), ligadas.map(blocoNota), h("div", { style: ligadas.length ? "margin-top:12px" : "" }, bt(ligadas.length ? "Outra anotação" : "Anotar", () => { banco.gravar("nota", { projeto: x.projeto || null, reuniao: x.id, texto: "" }); desenhar(); const a = document.querySelectorAll(".painel textarea"); a[a.length - 1]?.focus(); }, "suave"))),
    h("div", {}, h("h3", {}, "Tarefas desta reunião"), h("form.junto", { onsubmit: (e) => { e.preventDefault(); criar(); } }, rapida, h("button.bt.azul", { type: "submit" }, "Criar tarefa"),
        abertas().length > 0 && bt("Criar card", () => { if (!rapida.value.trim()) return rapida.focus(); criarCard({ nome: rapida.value.trim(), reuniao: x.id, projeto: x.projeto || null }, Regras.equipeDa(x, banco.todos("equipe"), banco.todos("membro"))); }, "suave")),
      feitas.map((t) => linhaTarefa(t, junta(quem(t), t.prazo ? diaHora(t.prazo) : "Sem prazo"))), cards.map((c) => linhaCard(c))),
    h("div.acoes", {}, !x.agenda && bt("Editar", () => editarReuniao(x)),
      x.agenda && bt("Tirar do site", () => confirmar("Tirar esta reunião do site?", "Ela sai do site e do Google Drive, com as anotações e tarefas, que continuam no celular. Para mostrar de novo, use o app.", "Tirar do site", () => { banco.gravar("reuniao", { id: x.id, site: 0 }); sel = null; desenhar(); })), bt("Apagar", () => confirmar("Apagar esta reunião?", "Ela some do site e do histórico do celular, com as anotações. O evento da agenda não muda.", "Apagar", () => { banco.apagar("reuniao", x.id); sel = null; desenhar(); }))));
}
function painelTarefa(t) {
  const r = banco.um("reuniao", t.reuniao);
  const f = h("form", { style: "display:contents", onsubmit: (e) => e.preventDefault(), onchange: () => {
    const n = lerTarefa(new FormData(f));
    if (!n.titulo) return;
    banco.gravar("tarefa", { id: t.id, ...n, contato: n.responsavel === t.responsavel ? t.contato || "" : contato(n.responsavel, t.reuniao), adiamentos: (t.adiamentos || 0) + (t.prazo && n.prazo > t.prazo ? 1 : 0) });
    desenhar();
  } }, camposTarefa(t));
  return h("section.painel", { "aria-label": "Detalhe" },
    h("div", {}, h("h2", {}, t.estado === 1 ? "Tarefa concluída" : t.estado === 2 ? "Tarefa cancelada" : "Tarefa"),
      h("p.suave", {}, junta(t.estado === 1 ? (t.prazo ? "Entregue " + entrega(t.prazo, t.fim) : "Concluída em " + longo(t.fim)) : atrasada(t) ? atraso(t) : "", t.adiamentos > 0 && "adiada " + conta(t.adiamentos, "vez", "vezes"), r && "criada em " + r.titulo))),
    f,
    h("div.acoes", {}, t.estado === 0 ? [bt("Concluir", () => estado(t, 1), "azul"), bt("Adiar", () => adiar(t), "suave"), bt("Cancelar tarefa", () => estado(t, 2), "alerta")] : bt("Reabrir", () => estado(t, 0), "suave"),
      t.estado === 0 && t.responsavel && bt("Verificar", () => verificar(t)),
      t.estado === 0 && abertas().length > 0 && bt("Virar card", () => criarCard({ nome: t.titulo, reuniao: t.reuniao || null, projeto: t.projeto || null, prazo: t.prazo || 0, dev: membroPorNome(t.responsavel) }, null, () => { banco.apagar("tarefa", t.id); sel = null; })),
      t.projeto && bt("Linha do tempo", () => ir({ v: "linha", tipo: "projeto", id: t.projeto })),
      bt("Apagar", () => confirmar("Apagar esta tarefa?", "Ela some também da linha do tempo. Para manter o registro, use Cancelar tarefa.", "Apagar", () => { banco.apagar("tarefa", t.id); sel = null; desenhar(); }))));
}
async function verificar(t) {
  const n = t.responsavel.split(/[\s,]+/)[0];
  const m = `Oi, ${n}! Tudo bem? Passando para saber como está a tarefa "${t.titulo}"${t.prazo ? ", prevista para " + longo(t.prazo) : ""}. Precisa de algo para concluir?`;
  const area = h("textarea", { name: "m", rows: 4, value: m });
  dialogo("Verificar com " + n, h("label", {}, "Mensagem", area), "Copiar mensagem", () => { navigator.clipboard.writeText(area.value).then(() => avisar("Mensagem copiada"), () => avisar("O navegador não deixou copiar")); });
}

// ---- linha do tempo ----
function montar(p) {
  const l = [];
  for (const r of banco.todos("reuniao")) if (r.projeto === p.id) {
    const ns = notas((n) => n.reuniao === r.id), na = ns.reduce((s, n) => s + anexos(n.id).length, 0);
    l.push({ q: r.inicio, tipo: "reuniao", id: r.id, titulo: r.titulo, cls: "forte", no: "reuniao", fim: vao(r) > 1 ? conta(vao(r), "pessoa", "pessoas") : "",
      info: junta(r.inicio > Date.now() && hora(r.inicio), ns.length && conta(ns.length, "anotação", "anotações"), na && conta(na, "anexo", "anexos")), notas: ns });
  }
  for (const n of notas((x) => !x.reuniao && x.projeto === p.id)) l.push({ q: n.criado, tipo: "nota", id: n.id, titulo: "Anotação", cls: "", no: "nota", info: "", fim: "", notas: [n] });
  for (const t of banco.todos("tarefa")) if (t.projeto === p.id) {
    const a = atrasada(t);
    l.push({ q: t.estado ? t.fim : t.prazo || t.criado, tipo: "tarefa", id: t.id, titulo: t.titulo, cls: a ? "atraso" : ["", "feita", "cancelada"][t.estado], no: a ? "atraso" : t.estado === 1 ? "feita" : "",
      info: junta(quem(t), t.prazo ? "prazo " + curto(t.prazo) + ", " + hora(t.prazo) : "sem prazo", t.adiamentos > 0 && "adiada " + conta(t.adiamentos, "vez", "vezes")),
      fim: t.estado === 1 ? (t.prazo ? "Entregue " + entrega(t.prazo, t.fim) : "Concluída") : t.estado === 2 ? "Cancelada" : a ? atraso(t) : "A fazer", notas: [] });
  }
  for (const c of banco.todos("card")) if (projetoDoCard(c)?.id === p.id) {
    const ok = c.status === "DONE", tr = Regras.bloqueado(c);
    l.push({ q: c.fim || c.prazo || c.inicio || c.criado, tipo: "card", id: c.id, titulo: c.nome, cls: tr ? "atraso" : ok ? "feita" : "", no: tr ? "atraso" : ok ? "feita" : "",
      info: junta("Card", nomeMembro(c.dev), banco.um("sprint", c.sprint)?.nome), fim: tr ? "Bloqueado" : ESTADOS[c.status], notas: [] });
  }
  l.sort((a, b) => a.q - b.q);
  const marco = (q, titulo, info = "") => ({ q, tipo: "marco", titulo, info, fim: "", cls: "forte", no: "marco", notas: [] });
  for (const s of banco.todos("sprint")) if (s.projeto === p.id) {
    const m = { ...marco(Regras.deChave(s.inicio), s.nome, junta("até " + dataCurta(s.fim), banco.um("equipe", s.equipe)?.nome, s.encerrada ? "encerrada" : "aberta")), tipo: "sprint", id: s.id }, i = l.findIndex((x) => x.q >= m.q);
    i < 0 ? l.push(m) : l.splice(i, 0, m);
  }
  if (p.inicio) l.unshift(marco(p.inicio, "Início do projeto", p.descricao));
  if (p.fim) l.push(marco(p.fim, "Projeto concluído", p.prazo ? "Entregue " + entrega(p.prazo, p.fim) : ""));
  else if (p.prazo) l.push(marco(p.prazo, "Entrega prevista"));
  return l;
}
function item(i) {
  const texto = i.tipo === "nota" ? (i.notas[0].texto || "Sem texto").slice(0, 140) : i.tipo === "reuniao" ? junta(i.fim, i.info) : i.info;
  const dentro = [h("span.quando", {}, dias(Date.now(), i.q) === 0 ? "Hoje" : curto(i.q)), h("span.no" + (i.no && "." + i.no), { "aria-hidden": "true" }),
    h("span.t", {}, h("b", {}, i.titulo), texto && h("small", {}, texto), (i.tipo === "tarefa" || i.tipo === "card") && i.fim !== "A fazer" && h("small.fim", {}, i.fim))];
  const c = ".item" + (i.cls && "." + i.cls);
  return i.tipo === "marco" ? h("div" + c, {}, dentro) : h("button" + c, { type: "button", "aria-pressed": String(sel?.id === i.id), onclick: () => (i.tipo === "card" ? abrirCard(i.id) : i.tipo === "sprint" ? irSprint(banco.um("sprint", i.id)) : escolher(i.tipo, i.id)) }, dentro);
}

// ---- PDF ----
async function pdf(p) {
  const l = montar(p), ts = banco.todos("tarefa").filter((t) => t.projeto === p.id && t.estado !== 2);
  avisar("Preparando o PDF");
  const nota = async (n) => {
    const fotos = [], nomes = [];
    for (const a of anexos(n.id)) {
      const u = a.mime?.startsWith("image/") && fotos.length < 6 ? await nuvem.abrir(a).catch(() => null) : null;
      const img = u && h("img", { src: u, alt: a.nome });
      if (img && (await img.decode().then(() => true, () => false))) fotos.push(img); else nomes.push(a.nome);
    }
    return [n.texto && h("div.n", {}, n.texto), fotos.length > 0 && h("div.fotos", {}, fotos), nomes.length > 0 && h("div.i", {}, "Anexos: " + nomes.join(", "))];
  };
  const linhas = [];
  for (const i of l) linhas.push(h("div.li" + (i.cls && "." + i.cls), {}, h("span.q", {}, curto(i.q)), h("span.no" + (i.no && "." + i.no)),
    h("div", {}, h("div.cab", {}, h("b", {}, (i.tipo === "reuniao" ? "Reunião: " : "") + i.titulo), i.info && h("div.i", {}, i.info)), await Promise.all(i.notas.map(nota))), h("span.f", {}, i.fim)));
  const res = (a, b) => h("div", {}, h("span", {}, a), h("b", {}, b));
  $("#papel").replaceChildren(h("div.pre", {}, "Histórico do projeto"), h("h1", {}, p.nome),
    h("div.res", {}, res("Início", p.inicio ? comAno(p.inicio) : "Sem data"), res(p.fim ? "Concluído" : "Entrega", p.fim || p.prazo ? comAno(p.fim || p.prazo) : "Sem prazo"),
      res("Reuniões", String(l.filter((i) => i.tipo === "reuniao").length)), res("Tarefas prontas", ts.filter((t) => t.estado === 1).length + " de " + ts.length)),
    ...linhas, h("div.ge", {}, "Gerado em " + comAno(Date.now())));
  const antes = document.title;
  document.title = "Historico " + p.nome;
  $("#avisos").replaceChildren();
  window.print();
  document.title = antes;
  avisar("Para salvar, escolha \"Salvar como PDF\" na janela de impressão");
}

// ---- telas ----
function topo(titulo, info, ...acoes) {
  return h("header.topo", {}, h("div", {}, h("h1", {}, titulo), info && h("p", {}, info)), h("div.acoes", {}, acoes));
}
const escolherPeriodo = (p) => { periodo = p; sel = null; desenhar(); };
/** Reuniões, tarefas e cards com prazo dentro do período, em ordem e separados por dia. */
function porDia(de, ate, comTarefas, fora = []) {
  const l = banco.todos("reuniao").filter((r) => r.inicio >= de && r.inicio < ate).map((r) => [r.inicio, () => linhaReuniao(r)]);
  if (comTarefas) {
    for (const t of tarefas((t) => t.estado === 0 && !atrasada(t) && t.prazo >= de && t.prazo < ate)) l.push([t.prazo, () => linhaTarefa(t, infoTarefa(t))]);
    for (const c of banco.todos("card")) if (c.status !== "DONE" && c.prazo >= de && c.prazo < ate && !fora.includes(c)) l.push([c.prazo, () => linhaCard(c)]);
  }
  const r = [];
  let dia = "";
  for (const [q, f] of l.sort((a, b) => a[0] - b[0])) { const d = nomeDia(q); if (d !== dia) r.push(h("h3.dia", {}, (dia = d))); r.push(f()); }
  return r;
}
const vazioPeriodo = () => periodo === "sprint" && !abertas().length ? "Nenhuma sprint aberta" : { hoje: "Nada marcado para hoje", amanha: "Nada marcado para amanhã", sete: "Nada nos próximos 7 dias", trinta: "Nada nos próximos 30 dias", sprint: "Nada até o fim da sprint", antes: "Nenhuma reunião nos últimos 30 dias" }[periodo];
/** O dia numa olhada: reuniões, cards em andamento e tarefas, com a situação de cada sprint. */
function telaHoje() {
  const [de, ate] = intervalo("hoje"), rs = banco.todos("reuniao").filter((r) => r.inicio < ate && r.fim > de).sort(porData("inicio")), ab = tarefas((t) => t.estado === 0), ss = abertas(), ids = new Set(ss.map((s) => s.id));
  const peso = (c) => (Regras.bloqueado(c) ? 0 : c.prazo && c.prazo < Date.now() ? 1 : c.status === "REVIEW" ? 3 : 2), cs = banco.todos("card").filter((c) => ids.has(c.sprint) && (Regras.bloqueado(c) || c.status === "DOING" || c.status === "REVIEW" || (c.status !== "DONE" && c.prazo > 0 && c.prazo < ate))).sort((a, b) => peso(a) - peso(b));
  const ts = [...ab.filter(atrasada), ...ab.filter((t) => !atrasada(t) && t.prazo >= de && t.prazo < ate)], sem = ab.filter((t) => !t.prazo), horas = Regras.horas(rs.map((r) => [Math.max(de, r.inicio), Math.min(ate, r.fim)]), equipe() || {});
  const col = (nome, info, l, vazio) => h("section", {}, h("h2.sec", {}, junta(nome, info)), l.length ? l : h("p.suave", {}, vazio));
  const ps = banco.todos("projeto").filter((p) => !p.fim && p.prazo).map((p) => [p, preverProjeto(p)]).filter(([, x]) => !x.vazia || x.z !== "seguro");
  return [topo("Hoje", fmt(Date.now(), { weekday: "long", day: "numeric", month: "long" }).replace(/^./, (c) => c.toUpperCase()), bt("Reunião", () => editarReuniao(null)), bt("Nova tarefa", () => novaTarefa(), "azul")),
    abas(PERIODOS, periodo, escolherPeriodo, "Período"),
    (ss.length > 0 || ps.length > 0) && h("div.grade.situacoes", {}, ss.map((s) => resumoSprint(s)), ps.map(([p, x]) => h("button.cartao.sprint", { type: "button", onclick: () => ir({ v: "projeto", id: p.id }) }, h("b", {}, p.nome), h("small", {}, junta("Projeto", "entrega " + curto(p.prazo), x.total > 0 && x.feitos + " de " + conta(x.total, "card pronto", "cards prontos"))), h("div.previsto", {}, h("span.zona." + x.z, {}, ZONAS[x.z]), h("small", {}, x.vazia ? x.motivos[0] : textoPrevisao(x)))))),
    h("div.dia-todo" + (sel ? ".com-painel" : ""), {}, h("div.tres", {},
      col("Reuniões", rs.length > 0 && junta(String(rs.length), horas > 0 && hs(horas)), rs.map((r) => linhaReuniao(r)), "Nenhuma reunião hoje"),
      col("Cards", cs.length || "", cs.map(linhaCard), ss.length ? "Nenhum card em andamento" : "Nenhuma sprint aberta"),
      col("Tarefas", ts.length || "", [...ts.map((t) => linhaTarefa(t, infoTarefa(t))), sem.length > 0 && h("h3.dia", {}, "Sem prazo"), ...sem.map((t) => linhaTarefa(t, infoTarefa(t)))].filter(Boolean), "Nenhuma tarefa para hoje")), sel && painel())];
}
function telaAgenda() {
  if (periodo === "antes") periodo = "hoje";
  if (periodo === "hoje") return telaHoje();
  const [de, ate] = intervalo(periodo), ab = tarefas((t) => t.estado === 0), at = periodo === "amanha" ? [] : ab.filter(atrasada), sem = periodo === "hoje" ? ab.filter((t) => !t.prazo) : [];
  const travados = periodo === "sprint" || periodo === "hoje" ? banco.todos("card").filter((c) => Regras.bloqueado(c) && abertas().some((s) => s.id === c.sprint)) : [], dentro = porDia(de, ate, true, travados);
  return [topo("Agenda", fmt(Date.now(), { weekday: "long", day: "numeric", month: "long" }).replace(/^./, (c) => c.toUpperCase()), bt("Nova tarefa", () => novaTarefa(), "azul")),
    abas(PERIODOS, periodo, escolherPeriodo, "Período"),
    periodo === "sprint" && abertas().map((s) => resumoSprint(s)),
    h("div.colunas", {}, h("section", {},
      at.length > 0 && [h("h3.dia", {}, "Atrasadas"), at.map((t) => linhaTarefa(t, infoTarefa(t)))],
      travados.length > 0 && [h("h3.dia", {}, "Cards bloqueados"), travados.map((c) => linhaCard(c))],
      dentro.length ? dentro : h("p.suave", { style: "margin-top:12px" }, vazioPeriodo()),
      sem.length > 0 && [h("h3.dia", {}, "Sem prazo"), sem.map((t) => linhaTarefa(t, infoTarefa(t)))]), painel())];
}
function telaReunioes() {
  const [de, ate] = intervalo(periodo), l = periodo === "antes" ? banco.todos("reuniao").filter((r) => r.inicio < ate).sort((a, b) => b.inicio - a.inicio) : [];
  const dentro = periodo === "antes" ? l.slice(0, 200).map((r) => linhaReuniao(r, true)) : porDia(de, ate, false);
  return [topo("Reuniões", "As da agenda do celular chegam sozinhas. Você também pode registrar uma aqui.", bt("Registrar reunião", () => editarReuniao(null), "azul")),
    abas([...PERIODOS, ["antes", "Passadas"]], periodo, escolherPeriodo, "Período"),
    h("div.colunas", {}, h("section", {}, dentro.length ? dentro : h("p.suave", { style: "margin-top:12px" }, vazioPeriodo())), painel())];
}
function telaContas() {
  const l = banco.todos("conta").sort((a, b) => a.email.localeCompare(b.email));
  const chave = (c) => h("label.chave", {}, h("span", {}, h("b", {}, c.email), h("small", {}, c.ligada ? "Reuniões aparecem no site, no app e no widget" : "Reuniões escondidas em todos os lugares")),
    h("input", { type: "checkbox", role: "switch", checked: !!c.ligada, onchange: (e) => { banco.gravar("conta", { id: c.id, ligada: e.target.checked ? 1 : 0 }); desenhar(); avisar(e.target.checked ? "Conta ligada. As reuniões voltam quando o celular sincronizar" : "Conta desligada"); } }));
  return [topo("Contas de e-mail", "Desligar uma conta esconde as reuniões dela, com as anotações e tarefas. Nada é apagado: ao religar, tudo volta."),
    h("section", { style: "max-width:640px" }, l.length ? l.map(chave) : h("p.suave", {}, "As contas aparecem aqui depois que o celular sincronizar."))];
}
function telaAvulsas() {
  const l = tarefas((t) => !t.projeto), ab = l.filter((t) => t.estado === 0), ou = l.filter((t) => t.estado).sort((a, b) => b.fim - a.fim).slice(0, 30);
  return [topo("Tarefas avulsas", "Sem projeto", bt("Nova tarefa", () => novaTarefa(), "azul")),
    h("div.colunas", {}, h("section", {}, ab.length ? ab.map((t) => linhaTarefa(t, infoTarefa(t, true))) : h("p.suave", {}, "Nenhuma tarefa aberta"), ou.length > 0 && [h("h3.dia", {}, "Encerradas"), ou.map((t) => linhaTarefa(t, t.estado === 1 ? "Concluída em " + longo(t.fim) : "Cancelada"))]), painel())];
}
function telaProjeto(p) {
  const ts = banco.todos("tarefa").filter((t) => t.projeto === p.id && t.estado !== 2), ok = ts.filter((t) => t.estado === 1).length, at = ts.filter(atrasada).length, pv = preverProjeto(p), safe = p.modelo === "safe";
  return [topo(p.nome, junta(p.fim ? "Concluído em " + longo(p.fim) : p.prazo ? longo(p.inicio) + " a " + longo(p.prazo) : "Sem prazo", ts.length ? ok + " de " + conta(ts.length, "tarefa pronta", "tarefas prontas") : "Sem tarefas", at > 0 && conta(at, "atrasada", "atrasadas")),
    bt("Editar", () => editarProjeto(p)), bt("Reunião", () => incluirReuniao(p)), bt("Anotação", () => { const n = banco.gravar("nota", { projeto: p.id, reuniao: null, texto: "" }); escolher("nota", n.id); $(".painel textarea")?.focus(); }),
    bt("Gerar PDF", () => pdf(p), "escuro"), bt("Nova tarefa", () => novaTarefa({ projeto: p.id }), "azul")),
  !p.fim && (!pv.vazia || pv.motivos.length > 0) && blocoPrevisao(pv, p.prazo ? "Entrega combinada para " + curto(p.prazo) : "Defina a entrega para ver se está seguro", !pv.vazia && `${pv.feitos} de ${conta(pv.total, "card pronto", "cards prontos")}`, pv.n ? "Pela média de " + conta(pv.n, "sprint encerrada", "sprints encerradas") : "Ainda sem sprint encerrada: usa a meta de horas", "Andamento"),
  p.modelo === "safe" && objetivos(p),
  ts.length > 0 && ts.length <= 24 && h("div.progresso", { role: "img", "aria-label": ok + " de " + ts.length + " tarefas prontas" }, ts.map((_, i) => h("i" + (i < ok ? ".s" : "")))),
  h("section", {}, h("h2.sec", {}, safe ? "Iterações" : "Sprints"), h("div.grade", {}, banco.todos("sprint").filter((s) => s.projeto === p.id && banco.um("equipe", s.equipe)).sort((a, b) => b.inicio.localeCompare(a.inicio)).map((s) => resumoSprint(s, true))),
    h("div.acoes", { style: "margin-top:10px" }, bt(safe ? "Criar iteração" : "Criar sprint", () => sprintNoProjeto(p), "suave"))),
  h("div.colunas", {}, h("section", {}, h("h2.sec", {}, "Linha do tempo"), h("div.linha", {}, montar(p).map(item))), painel())];
}
/** SAFe: objetivos do PI, com o valor combinado e o entregue. Os não comprometidos somam no entregue, mas não no combinado. */
function objetivos(p) {
  const l = banco.todos("objetivo").filter((o) => o.projeto === p.id).sort((a, b) => !!a.extra - !!b.extra || a.criado - b.criado), plano = l.filter((o) => !o.extra).reduce((a, o) => a + o.valor, 0), real = l.reduce((a, o) => a + (o.real || 0), 0);
  return h("section", {}, h("h2.sec", {}, junta("Objetivos do PI", l.some((o) => o.real > 0) && plano > 0 && "previsibilidade de " + Math.round((real / plano) * 100) + "%")),
    l.length ? h("div.grade", {}, l.map((o) => h("button.cartao", { type: "button", onclick: () => editarObjetivo(p, o) }, h("b", {}, o.nome), h("small", {}, junta("valor " + o.valor, o.real > 0 ? "entregue " + o.real : "ainda não avaliado", o.extra ? "não comprometido" : ""))))) : h("p.suave", {}, "O que o PI precisa entregar, com o valor de negócio de cada objetivo."),
    h("div.acoes", { style: "margin-top:10px" }, bt("Criar objetivo", () => editarObjetivo(p, null), "suave")));
}
function editarObjetivo(p, o) {
  dialogo(o ? "Editar objetivo" : "Novo objetivo", [h("label", {}, "Objetivo", h("input", { name: "nome", required: true, maxlength: 300, value: o?.nome || "" })),
    h("div.dupla", {}, h("label", {}, "Valor de negócio, de 1 a 10", h("input", { type: "number", name: "valor", min: 1, max: 10, required: true, value: o?.valor || 5 })), h("label", {}, "Valor entregue, ao fim do PI", h("input", { type: "number", name: "real", min: 0, max: 10, value: o?.real || "" }))),
    h("label.linha-marca", {}, h("input", { type: "checkbox", name: "extra", checked: !!o?.extra }), "Não comprometido: está no plano, mas o resultado é incerto")], o ? "Salvar" : "Criar objetivo", (d) => {
    const x = { nome: d.get("nome").trim(), valor: Number(d.get("valor")), real: Number(d.get("real")) || 0, extra: d.get("extra") ? 1 : 0 };
    if (!x.nome) return false;
    banco.gravar("objetivo", { ...(o && { id: o.id }), projeto: p.id, ...x });
    desenhar();
  }, o && ((fechar) => bt("Apagar", () => { banco.apagar("objetivo", o.id); fechar(); desenhar(); }, "alerta")));
}
function incluirReuniao(p) {
  const l = banco.todos("reuniao").filter((r) => r.projeto !== p.id).sort((a, b) => b.inicio - a.inicio);
  if (!l.length) return editarReuniao(null, { projeto: p.id });
  dialogo("Reunião do projeto", h("label", {}, "Escolha", h("select", { name: "r" }, l.map((r) => h("option", { value: r.id }, diaHora(r.inicio) + " - " + r.titulo)))), "Adicionar", (d) => {
    const id = d.get("r");
    banco.gravar("reuniao", { id, projeto: p.id });
    for (const t of ["nota", "tarefa"]) for (const y of banco.todos(t)) if (y.reuniao === id) banco.gravar(t, { id: y.id, projeto: p.id });
    escolher("reuniao", id);
  }, (fechar) => bt("Registrar outra", () => { fechar(); editarReuniao(null, { projeto: p.id }); }, "suave"));
}

function situacao() {
  if (nuvem.demo) return "Demonstração: nada é salvo";
  if (banco.sujo || nuvem.ocupado) return "Salvando";
  return nuvem.em ? "Salvo no seu Google Drive às " + hora(nuvem.em) : "Carregando";
}
function entrada(erro) {
  const falta = !window.CLIENTE;
  const entrar = async () => {
    try { await nuvem.entrar(false); iniciar(); } catch (e) { entrada(e.message); }
  };
  $("#app").replaceChildren(h("div.entrada", {}, h("div", {}, h("h1", {}, "SprintOS"),
    h("p", {}, "Sprints, equipe e feedback junto das reuniões, projetos e tarefas do seu celular."),
    falta && h("div.faixa.ruim", {}, "Falta preencher o ID do cliente do Google no arquivo config.js."),
    erro && h("div.faixa.ruim", { role: "alert" }, erro),
    h("div.acoes", {}, !falta && bt("Entrar com Google", entrar, "azul"), bt("Ver demonstração", demonstrar, falta ? "azul" : "")),
    h("p.suave", {}, "O site só enxerga os arquivos que ele e o app criaram no seu Drive. Nenhum dado seu fica gravado neste computador: ao fechar a página, é preciso entrar de novo."),
    h("p.suave", {}, h("a", { href: "privacidade.html" }, "Política de privacidade")), escolhaTema())));
}
const escolhaTema = () => h("select.curto.tema", { "aria-label": "Aparência", onchange: (e) => Tema.escolher(e.target.value) }, [["auto", "Tema automático"], ["claro", "Tema claro"], ["escuro", "Tema escuro"]].map(([v, n]) => h("option", { value: v, selected: Tema.atual === v }, n)));
const TELAS = { agenda: telaAgenda, reunioes: telaReunioes, linha: telaLinha, avulsas: telaAvulsas, contas: telaContas, painel: telaPainel, board: telaBoard, equipe: telaEquipe, feedback: telaFeedback };
function desenhar() {
  if (!nuvem.token && !nuvem.demo) return entrada();
  if (tela.v === "projeto" && !banco.um("projeto", tela.id)) { tela = { v: "agenda" }; sel = null; }
  const p = tela.v === "projeto" && banco.um("projeto", tela.id), ab = banco.todos("tarefa").filter((t) => t.estado === 0);
  const nav = (nome, v, n) => h("button", { type: "button", "aria-current": tela.v === v && "page", onclick: () => ir({ v }) }, nome, n > 0 && h("b", {}, String(n)));
  const ps = banco.todos("projeto").sort((a, b) => !!a.fim - !!b.fim || porData("prazo")(a, b)), es = equipes(), s = sprintAtual();
  const opcoes = [...abertas().map((x) => [x.id, nomeSprint(x)]), ...es.filter((e) => !sprintAtual(e)).map((e) => [e.id, junta(e.nome, "sem sprint aberta")])];
  const y = scrollY;
  $("#app").replaceChildren(h("div", { id: "casca" },
    h("nav", { "aria-label": "Principal" }, h("div.marca", {}, "SprintOS"),
      nav("Agenda", "agenda", ab.filter((t) => t.prazo && dias(Date.now(), t.prazo) <= 0).length), nav("Reuniões", "reunioes"), nav("Linha do tempo", "linha"), nav("Tarefas avulsas", "avulsas", ab.filter((t) => !t.projeto).length),
      h("h2", {}, "Sprint"),
      opcoes.length > 1 && h("select", { "aria-label": "Sprint em uso", onchange: (e) => { const x = banco.um("sprint", e.target.value); equipeId = x ? x.equipe : e.target.value; sprintId = x ? x.id : ""; membroId = ""; if (["painel", "feedback"].includes(tela.v)) tela = { v: tela.v }; desenhar(); } }, opcoes.map(([v, n]) => h("option", { value: v, selected: v === (s?.id || equipe()?.id) }, n))),
      nav("Painel", "painel"), nav("Board", "board", s ? cardsDe(s.id).filter((c) => c.status !== "DONE").length : 0), nav("Equipe", "equipe"), nav("Feedback", "feedback"),
      h("h2", {}, "Projetos"), ps.map((x) => h("button", { type: "button", "aria-current": p?.id === x.id && "page", onclick: () => ir({ v: "projeto", id: x.id }) }, x.nome, x.fim > 0 && h("span.suave.selo", {}, "Concluído"))),
      h("button.criar", { type: "button", onclick: () => editarProjeto(null) }, "Criar projeto"),
      h("h2", {}, "Ajustes"), nav("Contas de e-mail", "contas"), escolhaTema(), h("button", { type: "button", onclick: copia }, "Cópia de segurança"),
      h("div.pe", {}, h("div", { id: "situacao" }, situacao()), h("button", { type: "button", onclick: sair }, nuvem.demo ? "Sair da demonstração" : "Sair"))),
    h("main", {}, faixa(), p ? telaProjeto(p) : TELAS[tela.v]())));
  scrollTo(0, y);
}
function faixa() {
  if (nuvem.precisa) return h("div.faixa", {}, "O acesso ao Google dura 1 hora. Entre de novo para continuar salvando.", bt("Continuar", renovar, "azul"));
  if (nuvem.erro) return h("div.faixa.ruim", { role: "alert" }, nuvem.erro, bt("Tentar agora", () => nuvem.sincronizar()));
  return null;
}
async function renovar() {
  try { await nuvem.entrar(true); await nuvem.sincronizar(); desenhar(); } catch (e) { avisar(e.message); }
}
async function sair() {
  for (const p of pendentes.values()) { clearTimeout(p.t); p.grava(); }
  if (banco.sujo && !nuvem.demo) { await nuvem.sincronizar(); if (banco.sujo) return confirmar("Sair sem salvar?", "As últimas mudanças não chegaram ao Drive.", "Sair assim mesmo", () => { nuvem.sair(); entrada(); }); }
  clearInterval(relogio);
  nuvem.sair();
  tela = { v: "agenda" }; sel = null;
  entrada();
}

let relogio = 0;
/** Não redesenha por cima de quem está digitando ou com uma janela aberta. */
const digitando = () => $("dialog[open]") || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || "");
let atrasado = false;
nuvem.aoMudar = (chegou) => {
  const s = $("#situacao");
  if (s) s.textContent = situacao();
  if (!chegou && !nuvem.erro && !nuvem.precisa && !$(".faixa")) return;
  if (digitando()) atrasado = true; else if (s) desenhar();
};
document.addEventListener("focusout", () => setTimeout(() => { if (atrasado && !digitando()) { atrasado = false; desenhar(); } }, 200));
addEventListener("beforeunload", (e) => { for (const p of pendentes.values()) { clearTimeout(p.t); p.grava(); } if (banco.sujo && !nuvem.demo) e.preventDefault(); });
document.addEventListener("visibilitychange", () => { if (!document.hidden) nuvem.sincronizar(); });

async function iniciar() {
  desenhar();
  await nuvem.sincronizar();
  desenhar();
  clearInterval(relogio);
  relogio = setInterval(() => { if (!document.hidden && !nuvem.precisa) nuvem.sincronizar(); }, 20000);
}
function demonstrar() {
  nuvem.demo = true;
  const d = (n, hr, m = 0) => zero(Date.now() + n * DIA).getTime() + hr * 3600000 + m * 60000, g = (t, x) => banco.gravar(t, x).id, gente = (...n) => n.map((x, i) => ({ n: x, e: "", r: 1, o: i === 0 }));
  for (const [email, ligada] of [["voce@empresa.com.br", 1], ["voce@gmail.com", 1]]) g("conta", { email, ligada });
  const p = g("projeto", { nome: "Novo sistema de estoque", descricao: "Trocar a planilha por um sistema até o fim do próximo mês.", inicio: d(-16, 0), prazo: d(37, 18), fim: 0 });
  const r1 = g("reuniao", { projeto: p, agenda: 1, conta: "voce@empresa.com.br", tipo: "Apresentação", titulo: "Kick-off", inicio: d(-15, 10), fim: d(-15, 11), local: "Teams", pessoas: gente("Ana Souza", "Bruno Lima", "Carla Dias", "Eu") });
  const r2 = g("reuniao", { projeto: p, agenda: 1, conta: "voce@empresa.com.br", tipo: "Alinhamento", titulo: "Alinhamento com TI", inicio: d(-7, 14), fim: d(-7, 15), local: "Teams", pessoas: gente("Ana Souza", "Bruno Lima", "Eu") });
  g("reuniao", { projeto: p, agenda: 1, conta: "voce@empresa.com.br", tipo: "Apresentação", titulo: "Apresentação do protótipo", inicio: d(0, 17), fim: d(0, 17, 30), local: "Teams", pessoas: gente("Carla Dias", "Ana Souza", "Eu") });
  g("nota", { projeto: p, reuniao: r1, texto: "Definidos objetivo, prazo e responsáveis.", criado: d(-15, 11) });
  g("nota", { projeto: p, reuniao: r2, texto: "A migração começa pela planilha atual. Bruno envia os acessos antes do teste, e a Ana confere os itens críticos.", criado: d(-7, 15) });
  const t = (titulo, responsavel, prazo, mais) => g("tarefa", { projeto: p, reuniao: null, titulo, responsavel, contato: "", prazo, aviso: 60, estado: 0, adiamentos: 0, fim: 0, ...mais });
  t("Levantar itens críticos", "Ana Souza", d(-8, 18), { reuniao: r1, estado: 1, fim: d(-9, 16) });
  t("Enviar lista de acessos", "Bruno Lima", d(-1, 18), { reuniao: r2 });
  t("Validar planilha de migração", "", d(0, 23, 30), { reuniao: r2 });
  t("Preparar treinamento", "Carla Dias", d(16, 9));
  t("Renovar certificado digital", "", d(1, 9), { projeto: null });
  demoSprint(p, d, g, gente);
  tela = { v: "painel" };
  sel = null;
  desenhar();
}
entrada();
