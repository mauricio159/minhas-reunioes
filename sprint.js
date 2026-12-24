"use strict";
/* Telas da sprint: painel, board, linha do tempo, equipe e feedback. As contas ficam em regras.js. */
const ESTADOS = { TODO: "A fazer", DOING: "Fazendo", REVIEW: "Em QA", DONE: "Pronto" };
const SITUACOES = { ATIVO: "Ativo", FERIAS: "Férias", INATIVO: "Inativo" };
const FASES = [["dev", "Desenvolvimento"], ["qa", "QA"], ["pr", "Espera de PR ou deploy"], ["retrabalho", "Retrabalho"], ["bloqueio", "Bloqueado"]];
let equipeId = "", sprintId = "", membroId = "", filtroDev = "", filtroQa = "", escalaLinha = "";

// ---- consultas ----
const porNome = (a, b) => a.nome.localeCompare(b.nome, "pt-BR");
const equipes = () => banco.todos("equipe").sort(porNome);
const equipe = () => banco.um("equipe", equipeId) || equipes()[0] || null;
const membros = (eq) => banco.todos("membro").filter((m) => m.equipe === eq?.id).sort(porNome);
const sprintsDe = (eq) => banco.todos("sprint").filter((s) => s.equipe === eq?.id).sort((a, b) => a.inicio.localeCompare(b.inicio) || a.criado - b.criado);
const abertas = () => banco.todos("sprint").filter((s) => !s.encerrada && banco.um("equipe", s.equipe));
/** A sprint escolhida no menu; sem escolha, a mais recente aberta da equipe. */
const sprintAtual = (eq = equipe()) => { const l = sprintsDe(eq).filter((s) => !s.encerrada); return l.find((s) => s.id === sprintId) || l.pop() || null; };
const projetoDa = (s) => banco.um("projeto", s?.projeto);
const projetoDoCard = (c) => banco.um("projeto", c.projeto) || projetoDa(banco.um("sprint", c.sprint));
const nomeSprint = (s) => junta(projetoDa(s)?.nome, s.nome, equipes().length > 1 && banco.um("equipe", s.equipe)?.nome);
const irSprint = (s, v = "painel") => { equipeId = s.equipe; sprintId = s.id; ir({ v, id: v === "painel" ? s.id : undefined }); };
const cardsDe = (id) => banco.todos("card").filter((c) => c.sprint === id).sort((a, b) => (a.ordem ?? a.criado) - (b.ordem ?? b.criado));
const nomeMembro = (id) => banco.um("membro", id)?.nome || "";
const membroPorNome = (n) => (n && Regras.pessoa({ n, e: "" }, banco.todos("membro"))?.id) || "";
const metaDe = (s) => Number(s?.meta) || 8;
const reunioesDa = (eq, de, ate) => {
  const es = equipes(), ms = banco.todos("membro"), a = Regras.deChave(de), b = Regras.deChave(Regras.mais(ate, 1));
  return banco.todos("reuniao").filter((r) => r.fim > a && r.inicio < b && r.tipo !== "Compromisso" && Regras.equipeDa(r, es, ms) === eq.id);
};
/** Reuniões da sprint: as do projeto e as da equipe que não são de outro projeto, dentro das datas. */
function reunioesDaSprint(s, eq) {
  const a = Regras.deChave(s.inicio), b = Regras.deChave(Regras.mais(s.fim, 1)), daEquipe = new Set(reunioesDa(eq, s.inicio, s.fim).map((r) => r.id));
  return banco.todos("reuniao").filter((r) => r.fim > a && r.inicio < b && ((s.projeto && r.projeto === s.projeto) || (daEquipe.has(r.id) && (!s.projeto || !r.projeto)))).sort(porData("inicio"));
}
/** Tarefas da sprint: as do projeto com prazo dentro das datas e as que nasceram nas reuniões dela. */
function tarefasDaSprint(s, rs) {
  const a = Regras.deChave(s.inicio), b = Regras.deChave(Regras.mais(s.fim, 1)), ids = new Set(rs.map((r) => r.id));
  return tarefas((t) => t.estado !== 2 && ((s.projeto && t.projeto === s.projeto && t.prazo >= a && t.prazo < b) || ids.has(t.reuniao)));
}
const hs = (n) => (n == null ? "Sem dados" : n.toLocaleString("pt-BR", { maximumFractionDigits: n < 100 ? 1 : 0 }) + " h");
const nt = (n) => (n == null ? "Sem nota" : n.toLocaleString("pt-BR", { maximumFractionDigits: 1 }));
const dataCurta = (s) => curto(Regras.deChave(s, 12));
const novato = (m) => (m.sprints || 0) < 2;

/** Todos os números da sprint, de uma vez. */
function numeros(s, eq) {
  const agora = Date.now(), hoje = Regras.chave(agora), cs = cardsDe(s.id), prontos = cs.filter((c) => c.status === "DONE"), meta = metaDe(s), ms = membros(eq);
  const au = banco.todos("ausencia"), todas = reunioesDaSprint(s, eq), daEquipe = new Set(reunioesDa(eq, s.inicio, s.fim).map((r) => r.id));
  // Na capacidade só pesam as que alguém da equipe participa.
  const rs = todas.filter((r) => daEquipe.has(r.id) || (r.equipe !== "-" && Regras.presentes(r, ms).length));
  const t = new Map(cs.map((c) => [c.id, Regras.tempos(c, eq, agora)]));
  const comTempo = prontos.filter((c) => t.get(c.id).conta > 0);
  const real = Regras.media(comTempo.map((c) => t.get(c.id).conta)), de = hoje > s.inicio ? hoje : s.inicio;
  const cap = Regras.capacidade(s.inicio, s.fim, eq, ms, au, rs), resta = Regras.capacidade(de, s.fim, eq, ms, au, rs.filter((r) => r.fim > agora));
  const total = Regras.diasUteis(s.inicio, s.fim, eq), faltam = hoje > s.fim ? 0 : Regras.diasUteis(de, s.fim, eq);
  const antes = sprintsDe(eq).filter((x) => x.encerrada).pop(), hist = antes ? mediaSprint(antes, eq) : null, ritmo = real ?? hist ?? meta;
  // Falta fazer: o ritmo por card, menos o que já foi gasto nele (nunca menos que um quarto).
  const falta = cs.filter((c) => c.status === "TODO" || c.status === "DOING").reduce((x, c) => x + Math.max(ritmo / 4, ritmo - t.get(c.id).conta), 0);
  const filaQa = cs.filter((c) => c.status === "REVIEW"), prs = prontos.filter((c) => c.qaFim).map((c) => t.get(c.id).pr);
  return { cs, prontos, meta, ms, t, real, lead: Regras.media(prontos.filter((c) => c.inicio).map((c) => t.get(c.id).lead)), cap, resta, total, faltam, passou: total ? (total - faltam) / total : 0,
    maximo: ritmo > 0 ? Math.floor(cap.livre / ritmo) : 0, risco: falta === 0 ? 0 : resta.livre > 0 ? falta / resta.livre : Infinity, filaQa, pr: Regras.media(prs), travados: cs.filter(Regras.bloqueado), rs, reunioes: todas, tarefas: tarefasDaSprint(s, todas) };
}
const gasto = (c, t) => t.conta + (Number(c.extra) || 0);
/** O que as sprints encerradas da equipe ensinam sobre custo por card. Iteração de IP não entra. */
function historicoDa(eq, antes, meta) {
  const ms = membros(eq), au = banco.todos("ausencia");
  return Regras.historico(sprintsDe(eq).filter((x) => x.encerrada && !x.ip && (!antes || x.inicio < antes)).slice(-3).map((x) => {
    const cs = cardsDe(x.id);
    return { livre: Regras.capacidade(x.inicio, x.fim, eq, ms, au, reunioesDa(eq, x.inicio, x.fim)).livre, extra: cs.reduce((a, c) => a + (Number(c.extra) || 0), 0), levou: x.levou || 0,
      horas: cs.filter((c) => c.status === "DONE").map((c) => gasto(c, Regras.tempos(c, eq))).filter((x) => x > 0) };
  }), meta);
}
/** Horas livres da equipe em cada dia, de hoje em diante, sem ausências e reuniões. */
function livrePorDia(eq, folga = () => false) {
  const agora = Date.now(), hoje = Regras.chave(agora), ms = membros(eq), au = banco.todos("ausencia"), sobra = Regras.sobraHoje(agora, eq), porDia = new Map(), feito = new Map();
  for (const r of reunioesDa(eq, hoje, Regras.mais(hoje, 300))) for (const d of Regras.dias(Regras.chave(r.inicio), Regras.chave(r.fim - 1))) porDia.set(d, [...(porDia.get(d) || []), r]);
  return (d) => {
    if (feito.has(d)) return feito.get(d);
    const c = folga(d) ? { livre: 0, porMembro: new Map() } : Regras.capacidade(d, d, eq, ms, au, porDia.get(d) || []), k = d === hoje ? sobra : 1;
    const r = { total: c.livre * k, por: new Map([...c.porMembro].map(([m, h]) => [m, h * k])) };
    feito.set(d, r);
    return r;
  };
}
/** Trabalho aberto: cards e as tarefas com horas previstas que são de um dev da equipe. */
function cargas(cs, ts, eq, hist, provavel) {
  const devs = membros(eq).filter((m) => m.papel === "DEV" && m.status === "ATIVO"), dono = (t) => t.responsavel && Regras.pessoa({ n: t.responsavel, e: t.contato }, devs);
  return [...cs.map((c) => ({ h: Regras.resta(c, gasto(c, Regras.tempos(c, eq)), hist, provavel), quem: c.status === "REVIEW" ? "" : c.dev })),
    ...ts.filter((t) => t.estado === 0 && t.minutos > 0 && dono(t)).map((t) => ({ h: t.minutos / 60, quem: dono(t).id }))].filter((x) => x.h > 0);
}
const ZONAS = { seguro: "Seguro", atencao: "Atenção", risco: "Em risco" };
function prever(s, eq, n = numeros(s, eq)) {
  const hoje = Regras.chave(Date.now()), de = hoje > s.inicio ? hoje : s.inicio, hist = historicoDa(eq, s.inicio, n.real ?? n.meta), noDia = livrePorDia(eq);
  const a = cargas(n.cs, n.tarefas, eq, hist, false), b = cargas(n.cs, n.tarefas, eq, hist, true), melhor = Regras.termino(a, de, noDia), provavel = Regras.termino(b, de, noDia);
  const abertos = n.cs.length - n.prontos.length, falta = a.reduce((x, y) => x + y.h, 0), z = Regras.zona(melhor, provavel, s.fim, hoje, abertos || falta, n.travados.length), c = Regras.compromisso(n.cap.livre, hist), motivos = [];
  const atrasadas = n.tarefas.filter(atrasada).length, ate = hoje > s.fim ? [] : Regras.dias(de, s.fim);
  for (const m of n.ms) {
    const tem = a.filter((x) => x.quem === m.id).reduce((x, y) => x + y.h, 0), pode = ate.reduce((x, d) => x + (noDia(d).por.get(m.id) || 0), 0);
    if (tem > pode + 0.05 && hoje <= s.fim) motivos.push(m.status === "ATIVO" ? `${m.nome} tem ${hs(tem)} de trabalho para ${hs(pode)} livres` : `${m.nome} não está ativo e tem ${hs(tem)} de trabalho`);
  }
  if (n.travados.length) motivos.push(conta(n.travados.length, "card bloqueado", "cards bloqueados"));
  if (n.cs.length > c.seguro) motivos.push(`${conta(n.cs.length, "card", "cards")} na sprint, ${n.cs.length > c.limite ? "acima do limite de " + c.limite : "acima do seguro, que é " + c.seguro}`);
  if (atrasadas) motivos.push(conta(atrasadas, "tarefa atrasada", "tarefas atrasadas"));
  if (hoje > s.fim && abertos) motivos.unshift("O prazo da sprint já passou");
  return { z, melhor, provavel, hist, ...c, falta, abertos, motivos, vazia: !n.cs.length && !falta };
}
const textoPrevisao = (p) => p.vazia ? "Sem cards para projetar" : !p.abertos && !p.falta ? "Tudo pronto" : !p.melhor ? "Sem horas livres para projetar" : p.melhor === p.provavel ? "Termina por volta de " + dataCurta(p.melhor) : p.provavel ? `Termina entre ${dataCurta(p.melhor)} e ${dataCurta(p.provavel)}` : "Termina a partir de " + dataCurta(p.melhor);
const seloZona = (p) => !p.vazia && h("span.zona." + p.z, {}, ZONAS[p.z]);
/** Projeto: soma o que as equipes dele têm aberto e o que ainda não virou card; vale a equipe que termina por último. */
function preverProjeto(p) {
  const ss = banco.todos("sprint").filter((s) => s.projeto === p.id && banco.um("equipe", s.equipe)), hoje = Regras.chave(Date.now()), cs = banco.todos("card").filter((c) => projetoDoCard(c)?.id === p.id), feitos = cs.filter((c) => c.status === "DONE").length;
  const ts = tarefas((t) => t.projeto === p.id && t.estado === 0), atrasadas = ts.filter(atrasada).length, travados = cs.filter(Regras.bloqueado).length, total = Math.max(cs.length, Number(p.escopo) || 0), porVir = total - cs.length, abertos = total - feitos, prazo = p.prazo ? Regras.chave(p.prazo) : "", motivos = [];
  const usadas = ss.some((s) => !s.encerrada) ? ss.filter((s) => !s.encerrada) : ss.slice(-1), es = [...new Set(usadas.map((s) => s.equipe))].map((id) => banco.um("equipe", id)), ip = ss.filter((s) => s.ip), fins = [[], []];
  let n = 0;
  for (const eq of es) {
    // A equipe divide o tempo entre tudo o que tem aberto, também de outros projetos.
    const ab = new Set(abertas().filter((s) => s.equipe === eq.id).map((s) => s.id)), dela = banco.todos("card").filter((c) => c.equipe === eq.id && c.status !== "DONE" && (ab.has(c.sprint) || projetoDoCard(c)?.id === p.id)), hist = historicoDa(eq, "", metaDe(usadas.find((s) => s.equipe === eq.id)));
    const noDia = livrePorDia(eq, (d) => ip.some((s) => s.equipe === eq.id && s.inicio <= d && d <= s.fim)), outros = dela.filter((c) => projetoDoCard(c)?.id !== p.id).length;
    n = Math.max(n, hist.n);
    if (outros) motivos.push(`${eq.nome} também tem ${conta(outros, "card", "cards")} de outros projetos`);
    [false, true].forEach((prov, i) => { const l = cargas(dela, ts, eq, hist, prov); for (let k = 0; k < Math.ceil(porVir / es.length); k++) l.push({ h: prov ? hist.provavel : hist.melhor, quem: "" }); fins[i].push(Regras.termino(l, hoje, noDia)); });
  }
  const [melhor, provavel] = fins.map((l) => (l.length && l.every(Boolean) ? l.sort().pop() : "")), vazia = !es.length || !total;
  if (travados) motivos.push(conta(travados, "card bloqueado", "cards bloqueados"));
  if (atrasadas) motivos.push(conta(atrasadas, "tarefa atrasada", "tarefas atrasadas"));
  if (!vazia && !p.escopo) motivos.push("Considera só os cards já criados. Informe o total previsto em Editar");
  const z = p.fim ? "seguro" : vazia ? (prazo && hoje > prazo && ts.length ? "risco" : atrasadas ? "atencao" : "seguro") : prazo ? Regras.zona(melhor, provavel, prazo, hoje, abertos, travados) : "";
  return { z, melhor, provavel, vazia, abertos, falta: abertos, feitos, total, motivos, prazo, n };
}
/** Para onde foi o tempo dos cards e o que fazer em cada ponto, do que pesa mais para o que pesa menos. */
function gargalos(n, eq, antes) {
  const soma = (cs, k) => cs.reduce((a, c) => a + Regras.tempos(c, eq)[k], 0), feitos = n.cs.filter((c) => c.inicio), velhos = antes ? cardsDe(antes.id).filter((c) => c.inicio) : [];
  const fases = FASES.map(([k, nome]) => ({ k, nome, h: soma(feitos, k), media: feitos.length ? soma(feitos, k) / feitos.length : 0, antes: velhos.length ? soma(velhos, k) / velhos.length : null })), total = fases.reduce((a, f) => a + f.h, 0), dicas = [];
  const f = Object.fromEntries(fases.map((x) => [x.k, x])), parte = (x) => (total ? x.h / total : 0), mais = (l) => { const m = new Map(); for (const x of l) m.set(x, (m.get(x) || 0) + 1); return [...m].sort((a, b) => b[1] - a[1])[0]; };
  const dica = (peso, titulo, texto) => dicas.push({ peso, titulo, texto });
  if (f.bloqueio.h > 0) { const l = feitos.flatMap((c) => (c.bloqueios || []).map((b) => [b.m, Regras.horas([[b.i, b.f || Date.now()]], eq)])).sort((a, b) => b[1] - a[1])[0]; dica(f.bloqueio.h, `Bloqueios pararam ${hs(f.bloqueio.h)}`, `O maior foi "${l[0]}", com ${hs(l[1])}. Confirme acessos e dependências no planejamento, antes de o card entrar na sprint.`); }
  if (f.retrabalho.h > 0 || feitos.some((c) => c.retrabalhos?.length)) { const b = feitos.reduce((a, c) => a + (c.retrabalhos?.length || 0), 0); dica(Math.max(1, f.retrabalho.h), `${conta(b, "bug voltou", "bugs voltaram")} do QA, com ${hs(f.retrabalho.h)} de retrabalho`, "Combine os critérios de aceite antes de começar e peça uma conferência do dev antes de mandar para o QA."); }
  if (parte(f.qa) > 0.25 || n.filaQa.length > 2) { const m = mais(n.cs.filter((c) => c.qa && c.status !== "TODO").map((c) => c.qa)), qas = n.ms.filter((x) => x.papel === "QA" && x.status === "ATIVO").length; dica(f.qa.h, `QA levou ${hs(f.qa.h)}, ${Math.round(parte(f.qa) * 100)}% do tempo`, (m && qas > 1 && m[1] > 2 ? `${nomeMembro(m[0])} está com ${m[1]} cards: divida com os outros QAs. ` : "") + "Mande cards menores e ao longo da sprint, para não acumular tudo no fim."); }
  if (f.pr.h > 0 && (parte(f.pr) > 0.15 || f.pr.media > 4)) dica(f.pr.h, `Espera de PR ou deploy somou ${hs(f.pr.h)}`, "Reserve um horário fixo por dia para revisar PR e publicar.");
  const reu = n.cap.total ? n.cap.reunioes / n.cap.total : 0, extra = n.cs.reduce((a, c) => a + (Number(c.extra) || 0), 0), veio = n.cs.filter((c) => c.transbordos > 0).length;
  if (reu > 0.15) dica(n.cap.reunioes, `Reuniões ocupam ${Math.round(reu * 100)}% das horas da equipe`, "Veja quais podem ser mais curtas ou ter só quem decide.");
  const cheio = n.ms.map((m) => [m, n.cs.filter((c) => c.dev === m.id && c.status === "DOING").length]).filter(([, k]) => k > 1).sort((a, b) => b[1] - a[1])[0];
  if (cheio) dica(4, `${cheio[0].nome} tem ${cheio[1]} cards em andamento`, "Terminar um antes de abrir outro reduz o tempo de cada card.");
  if (extra) dica(extra, `${hs(extra)} de hora extra na sprint`, "Elas entram no custo do card, mas não na capacidade. Se forem necessárias toda sprint, o compromisso está acima do que a equipe comporta.");
  if (veio) dica(3, conta(veio, "card veio da sprint anterior", "cards vieram da sprint anterior"), "Comece pelo que já veio e assuma menos cards novos.");
  return { fases, total, dicas: dicas.sort((a, b) => b.peso - a.peso).slice(0, 4) };
}
function telaGargalos(n, eq, antes) {
  const g = gargalos(n, eq, antes), max = Math.max(...g.fases.map((f) => f.h)) || 1;
  return h("section", {}, h("h2.sec", {}, "Onde o tempo foi"), !g.total && !g.dicas.length ? h("p.suave", {}, "Aparece quando o primeiro card começar.") : h("div.dupla.topo-igual", {},
    h("figure.grafico", {}, h("figcaption", {}, h("b", {}, "Horas dos cards por etapa"), h("small", {}, antes ? "Ao lado, a média por card e a da sprint anterior" : "Ao lado, a média por card")), g.fases.map((f) => h("div.barra.larga", { title: f.nome + ": " + hs(f.h) }, h("span", {}, f.nome), h("div", {}, h("i", { style: `width:${(f.h / max) * 100}%` })), h("b", {}, hs(f.h), h("small", {}, hs(f.media) + " por card"), f.antes != null && h("small", {}, "antes " + hs(f.antes)))))),
    h("div", {}, g.dicas.length ? g.dicas.map((d) => h("div.cartao.dica", {}, h("b", {}, d.titulo), h("small", {}, d.texto))) : h("p.suave", {}, "Nenhum gargalo até aqui."))));
}
/** Quantos cards cabem entre duas datas, pelo que a equipe já entregou. */
function cabem(eq, de, ate, meta) {
  if (!de || !ate || ate < de) return null;
  const hist = historicoDa(eq, "", meta), cap = Regras.capacidade(de, ate, eq, membros(eq), banco.todos("ausencia"), reunioesDa(eq, de, ate));
  return { ...Regras.compromisso(cap.livre, hist), hist, livre: cap.livre };
}
function dicaCompromisso(eq, meta, leva = 0) {
  const p = h("p.faixa", { "aria-live": "polite" }), pintar = () => {
    const f = p.closest("form"), c = f && cabem(eq, f.elements.inicio?.value, f.elements.fim?.value, Number(f.elements.meta?.value) || meta);
    if (!c) return;
    p.replaceChildren(!c.livre ? "Sem devs ativos ou horas livres nestas datas." : f.elements.ip?.checked ? "Iteração de IP: reserve para inovação, correções e o próximo planejamento, sem novos compromissos."
      : `${hs(c.livre)} livres. Compromisso seguro: até ${conta(c.seguro, "card", "cards")}; limite: ${c.limite}. ${c.hist.n ? "Pela média de " + conta(c.hist.n, "sprint encerrada", "sprints encerradas") + "." : "Ainda sem histórico: usa a meta de horas."}${leva ? ` ${conta(leva, "card já vem", "cards já vêm")} desta sprint.` : ""}`);
  };
  setTimeout(() => { p.closest("form")?.addEventListener("input", pintar); pintar(); });
  return p;
}
const mediaSprint = (s, eq) => Regras.media(cardsDe(s.id).filter((c) => c.status === "DONE").map((c) => Regras.tempos(c, eq).conta).filter((x) => x > 0));
const notaMembro = (cs, eq, meta) => Regras.media(cs.map((c) => Regras.notaCard(c, eq, meta)).filter((x) => x != null));

// ---- peças ----
const selo = (texto, cor = "") => h("span.etiqueta" + (cor && "." + cor), {}, texto);
function linhaCard(c) {
  const tr = Regras.bloqueado(c);
  return h("button.cartao" + (tr ? ".travado" : ""), { type: "button", onclick: () => abrirCard(c.id) }, h("b", {}, c.nome),
    h("small", {}, junta("Card", tr ? "Bloqueado: " + c.bloqueios.find((b) => !b.f).m : ESTADOS[c.status], nomeMembro(c.dev), c.prazo > 0 && "prazo " + curto(c.prazo))));
}
function resumoSprint(s, curta) {
  const eq = banco.um("equipe", s.equipe), n = numeros(s, eq), p = !s.encerrada && prever(s, eq, n);
  return h("button.cartao.sprint", { type: "button", onclick: () => irSprint(s) }, h("b", {}, curta ? s.nome : nomeSprint(s)),
    h("small", {}, junta(s.encerrada ? "Encerrada" : conta(n.faltam, "dia útil restante", "dias úteis restantes"), n.prontos.length + " de " + conta(n.cs.length, "card pronto", "cards prontos"), n.travados.length > 0 && conta(n.travados.length, "bloqueado", "bloqueados"))),
    barra(n), !s.encerrada && h("div.previsto", {}, seloZona(p), h("small", {}, textoPrevisao(p))));
}
const barra = (n) => h("div.trilho", { role: "img", "aria-label": `${n.prontos.length} de ${n.cs.length} cards prontos, ${Math.round(n.passou * 100)}% do tempo decorrido` },
  h("i", { style: `width:${n.cs.length ? (n.prontos.length / n.cs.length) * 100 : 0}%` }), h("s", { style: `left:${n.passou * 100}%` }));
const semEquipe = () => [topo("Sprint", "Monte a equipe para começar", bt("Criar equipe", () => editarEquipe(null), "azul")),
  h("p.suave", {}, "Cada equipe tem as próprias sprints, a capacidade e o painel.")];
const semSprint = (titulo, eq) => [topo(titulo, eq.nome, bt("Criar sprint", () => editarSprint(null, eq), "azul")), h("p.suave", {}, "Nenhuma sprint aberta nesta equipe.")];

/** O que mais acontece na sprint, além dos cards. */
function dentroDaSprint(s, n) {
  const agora = Date.now(), vem = n.reunioes.filter((r) => r.fim > agora), foi = n.reunioes.filter((r) => r.fim <= agora).reverse(), abre = (r) => { periodo = r.fim > agora ? "sprint" : "antes"; ir({ v: "reunioes" }, { tipo: "reuniao", id: r.id }); };
  const linha = (r) => h("button.cartao", { type: "button", onclick: () => abre(r) }, h("b", {}, r.titulo), h("small", {}, junta(diaHora(r.inicio), r.tipo !== "Reunião" && r.tipo)));
  const abreT = (t) => ir(t.projeto ? { v: "projeto", id: t.projeto } : { v: "avulsas" }, { tipo: "tarefa", id: t.id }), ts = n.tarefas, ok = ts.filter((t) => t.estado === 1);
  return h("div.dupla.topo-igual", {},
    h("section", {}, h("h2.sec", {}, "Reuniões"), vem.slice(0, 4).map(linha), !n.reunioes.length && h("p.suave", {}, "Nenhuma reunião nesta sprint"),
      vem.length + foi.length > Math.min(4, vem.length) && h("details", {}, h("summary", {}, "Ver todas, " + n.reunioes.length), [...vem.slice(4), ...foi].map(linha))),
    h("section", {}, h("h2.sec", {}, junta("Tarefas", ts.length > 0 && ok.length + " de " + ts.length)), ts.filter((t) => t.estado === 0).map((t) => linhaTarefa(t, junta(quem(t), t.prazo ? diaHora(t.prazo) : "Sem prazo"), () => abreT(t))), ok.map((t) => linhaTarefa(t, quem(t), () => abreT(t))),
      !ts.length && h("p.suave", {}, s.projeto ? "Entram aqui as tarefas do projeto com prazo nesta sprint e as criadas nas reuniões dela." : "Ligue a sprint a um projeto para ver as tarefas dele aqui.")));
}
/** Reunião dentro da sprint: de qual equipe, com quem foi o 1:1 e quanto ela tira da capacidade. */
function ligacaoSprint(r) {
  const es = equipes(), todos = banco.todos("membro");
  if (!es.length) return null;
  const auto = Regras.equipeDa({ ...r, equipe: null }, es, todos), id = Regras.equipeDa(r, es, todos), eq = banco.um("equipe", id), ms = membros(eq);
  const m = eq && Regras.membroDa(r, ms), devs = ms.filter((x) => x.papel === "DEV" && x.status === "ATIVO"), la = Regras.presentes(r, ms), n = la.length ? la.filter((x) => devs.includes(x)).length : devs.length;
  const horas = eq ? Regras.horas([[r.inicio, r.fim]], eq) : 0;
  return h("div", {}, h("div.dupla", {},
    h("label", {}, "Equipe da sprint", h("select", { onchange: (e) => { banco.gravar("reuniao", { id: r.id, equipe: e.target.value || null, membro: null }); desenhar(); } },
      h("option", { value: "", selected: !r.equipe }, "Automático: " + (banco.um("equipe", auto)?.nome || "nenhuma")), es.map((e) => h("option", { value: e.id, selected: r.equipe === e.id }, e.nome)), h("option", { value: "-", selected: r.equipe === "-" }, "Nenhuma"))),
    eq && h("label", {}, "Conversa 1:1 com", h("select", { onchange: (e) => { banco.gravar("reuniao", { id: r.id, membro: e.target.value }); desenhar(); } }, h("option", { value: "-" }, "Não é 1:1"), ms.map((x) => h("option", { value: x.id, selected: m?.id === x.id }, x.nome))))),
  eq && h("p.suave", { style: "margin-top:8px" }, junta(horas > 0 && n > 0 ? `Tira ${hs(horas)} de ${conta(n, "dev", "devs")} na capacidade` : "Não muda a capacidade", m && "as anotações entram no feedback de " + m.nome)));
}

// ---- painel ----
function telaPainel() {
  const eq = equipe();
  if (!eq) return semEquipe();
  const s = banco.um("sprint", tela.id) || sprintAtual(eq);
  if (!s) return semSprint("Painel", eq);
  const n = numeros(s, eq), hist = sprintsDe(eq).filter((x) => x.encerrada && x.id !== s.id && x.inicio <= s.inicio).slice(-5);
  const tile = (nome, valor, info, cor) => h("div.numero" + (cor ? "." + cor : ""), {}, h("span", {}, nome), h("b", {}, valor), h("small", {}, info));
  const pv = !s.encerrada && prever(s, eq, n);
  const por = (m) => n.cs.filter((c) => c.dev === m.id), feitos = (m) => por(m).filter((c) => c.status === "DONE" && n.t.get(c.id).conta > 0), soma = (m) => feitos(m).reduce((a, c) => a + n.t.get(c.id).conta, 0);
  const devs = n.ms.filter((m) => m.papel === "DEV" && (m.status !== "INATIVO" || por(m).length)), qas = n.ms.filter((m) => m.papel === "QA" && m.status !== "INATIVO");
  const bugs = (l) => l.reduce((a, c) => a + (c.retrabalhos?.length || 0), 0);
  const cs = sprintsDe(eq), juntas = s.encerrada ? [] : cs.filter((x) => !x.encerrada && x.id !== s.id && x.inicio <= s.fim && x.fim >= s.inicio);
  return [topo(junta(projetoDa(s)?.nome, s.nome), junta(eq.nome, dataCurta(s.inicio) + " a " + dataCurta(s.fim), s.encerrada ? "encerrada" : conta(n.faltam, "dia útil restante", "dias úteis restantes")),
      cs.length > 1 && h("select.curto", { "aria-label": "Sprint", onchange: (e) => irSprint(banco.um("sprint", e.target.value)) }, [...cs].reverse().map((x) => h("option", { value: x.id, selected: x.id === s.id }, junta(x.nome, x.projeto !== s.projeto && (projetoDa(x)?.nome || "sem projeto"))))),
      s.projeto && projetoDa(s) && bt("Projeto", () => ir({ v: "projeto", id: s.projeto })),
      bt("Linha do tempo", () => ir({ v: "linha", tipo: "sprint", id: s.id }), "suave"), bt("Editar", () => editarSprint(s, eq)), s.encerrada ? null : bt("Concluir sprint", () => concluir(s, eq), "escuro")),
    juntas.length > 0 && h("div.faixa", {}, "Esta equipe também está em " + juntas.map((x) => junta(projetoDa(x)?.nome, x.nome)).join(", ") + ". A capacidade abaixo considera a equipe inteira nesta sprint."),
    n.travados.length > 0 && h("div.faixa.ruim", {}, conta(n.travados.length, "card bloqueado", "cards bloqueados") + ": " + n.travados.map((c) => c.nome).join(", "), bt("Ver no board", () => ir({ v: "board" }))),
    pv && blocoPrevisao(pv, `A sprint acaba em ${dataCurta(s.fim)}`, s.ip ? "Iteração de IP: sem novos compromissos" : `${conta(n.cs.length, "card", "cards")} na sprint. Seguro até ${pv.seguro}, limite ${pv.limite}`, pv.hist.n ? "Pela média de " + conta(pv.hist.n, "sprint encerrada", "sprints encerradas") : "Ainda sem sprint encerrada: usa a meta de horas"),
    h("div.numeros", {},
      tile("Cards prontos", n.prontos.length + " de " + n.cs.length, `${n.cs.length ? Math.round((n.prontos.length / n.cs.length) * 100) : 0}% feito em ${Math.round(n.passou * 100)}% do tempo`),
      tile("Capacidade", hs(n.cap.livre), junta(n.cap.reunioes > 0 && "menos " + hs(n.cap.reunioes) + " de reunião", n.cap.ausencias > 0 && "menos " + hs(n.cap.ausencias) + " de ausência") || "sem reuniões nem ausências"),
      tile("Tempo por card", n.real == null ? "Sem dados" : hs(n.real), "meta de " + hs(n.meta), n.real > n.meta * 1.5 ? "ruim" : ""),
      tile("Fila de QA", String(n.filaQa.length), n.cs.length ? Math.round((n.filaQa.length / n.cs.length) * 100) + "% dos cards" : "nenhum card", n.cs.length && n.filaQa.length / n.cs.length > 0.3 ? "ruim" : ""),
      tile("Espera de PR ou deploy", n.pr == null ? "Sem dados" : hs(n.pr), "média depois do QA"),
      tile("Início ao fim", n.lead == null ? "Sem dados" : hs(n.lead), "tempo total médio por card")),
    telaGargalos(n, eq, hist[hist.length - 1]),
    dentroDaSprint(s, n),
    h("section", {}, h("h2.sec", {}, "Desenvolvedores"), devs.length ? h("div.grade", {}, devs.map((m) => {
      const ativo = por(m).find((c) => c.status === "DOING"), nota = notaMembro(por(m), eq, n.meta);
      return h("button.cartao", { type: "button", onclick: () => { membroId = m.id; ir({ v: "feedback" }); } }, h("b", {}, m.nome, " ", novato(m) && selo("Novato"), " ", m.status !== "ATIVO" && selo(SITUACOES[m.status])),
        h("small", {}, m.status !== "ATIVO" ? "Fora da capacidade" : ativo ? junta(ativo.nome, hs(n.t.get(ativo.id).conta) + " até agora") : "Sem card em andamento"),
        h("div.trio", {}, h("span", {}, h("b", {}, nota == null ? "Sem" : nt(nota)), "nota"), h("span", {}, h("b", {}, hs(soma(m))), "nos prontos"), h("span", {}, h("b", {}, String(bugs(por(m)))), "bugs")));
    })) : h("p.suave", {}, "Cadastre os desenvolvedores em Equipe.")),
    qas.length > 0 && h("section", {}, h("h2.sec", {}, "Qualidade"), h("div.grade", {}, qas.map((m) => {
      const l = n.cs.filter((c) => c.qa === m.id), at = l.filter((c) => c.status === "REVIEW"), ok = l.filter((c) => c.qaFim && c.status !== "REVIEW");
      return h("button.cartao", { type: "button", onclick: () => { membroId = m.id; ir({ v: "feedback" }); } }, h("b", {}, m.nome, " ", novato(m) && selo("Novato"), " ", m.status !== "ATIVO" && selo(SITUACOES[m.status])),
        h("small", {}, at.length ? junta(at[0].nome, hs(n.t.get(at[0].id).qa) + " em teste") : "Fila limpa"),
        h("div.trio", {}, h("span", {}, h("b", {}, String(ok.length)), "testados"), h("span", {}, h("b", {}, String(at.length)), "na fila"), h("span", {}, h("b", {}, String(bugs(l))), "bugs barrados")));
    }))),
    h("div.graficos", {},
      grafico("Horas por card, por sprint", "Desenvolvimento e retrabalho. A linha marca a meta atual.", [...hist, s].map((x) => [x.nome, mediaSprint(x, eq)]), hs, n.meta),
      grafico("Horas produzidas por dev", "Cards prontos nesta sprint", devs.map((m) => [m.nome, soma(m)]), hs),
      grafico("Média de horas por card, por dev", "A linha marca a meta", devs.map((m) => [m.nome, feitos(m).length ? soma(m) / feitos(m).length : null]), hs, n.meta),
      grafico("Bugs por dev", "Retrabalhos registrados nos cards", devs.map((m) => [m.nome, bugs(por(m))]), String)),
    h("details.ajuda", {}, h("summary", {}, "Como os números são calculados"), h("ul", {}, [
      "Horas contam só dias úteis, dentro da jornada da equipe, sem o almoço e os feriados.",
      "Tempo do card, que gera a nota: desenvolvimento até o QA mais retrabalho. QA, bloqueio e espera de PR ficam de fora.",
      "Nota: 10 até a meta, 7 até uma vez e meia a meta, 4 acima disso. Card sem tempo registrado não recebe nota.",
      "Capacidade: devs ativos, dias úteis e horas por dia, menos ausências e reuniões da equipe em que cada um está.",
      "Só entram as reuniões que estão no site: as da sua agenda e as que você registrar.",
      "Toda estimativa usa no máximo 8 h por dia e 40 h por semana. Hora extra entra no custo do card, nunca na capacidade.",
      "Previsão: a primeira data supõe todo card no tempo médio; a segunda usa o custo real das três últimas sprints. Se sobrou card, conta toda a capacidade gasta por card entregue, até o dobro da média; se a equipe fechou tudo, a média com 15% de folga.",
      "Seguro: as duas datas cabem no prazo e nada está bloqueado. Atenção: só a primeira cabe, ou há bloqueio. Em risco: nem a primeira cabe.",
      "Compromisso seguro: o que a equipe já provou entregar com essas horas. Limite: todos os cards no tempo médio, sem nenhuma parada. Passar disso não é impedido, só aumenta o risco.",
      "Card com estimativa usa a dele; tarefa só pesa quando tem horas previstas e é de um dev da equipe."].map((x) => h("li", {}, x))))];
}
function blocoPrevisao(p, prazo, compromisso, base, nome = "Compromisso") {
  return h("section.previsao" + (p.vazia ? "" : "." + p.z), { "aria-label": "Previsão" }, h("div", {}, seloZona(p), h("b", {}, textoPrevisao(p)), h("small", {}, prazo)),
    compromisso && h("div", {}, h("span", {}, nome), h("b", {}, compromisso), h("small", {}, base)),
    h("div", {}, h("span", {}, "O que pesa"), p.motivos.length ? h("ul", {}, p.motivos.slice(0, 4).map((m) => h("li", {}, m))) : h("small", {}, "Nada fora do esperado")));
}
/** Barras deitadas, com o valor escrito ao lado de cada uma. */
function grafico(titulo, info, dados, texto, meta) {
  const max = Math.max(...dados.map((d) => d[1] || 0), meta || 0) || 1;
  return h("figure.grafico", {}, h("figcaption", {}, h("b", {}, titulo), h("small", {}, info)),
    dados.length ? dados.map(([n, v]) => h("div.barra", { title: n + ": " + (v == null ? "sem dados" : texto(v)) }, h("span", {}, n),
      h("div", {}, h("i", { style: `width:${((v || 0) / max) * 100}%` }), meta > 0 && h("s", { style: `left:${(meta / max) * 100}%` })), h("b", {}, v == null ? "Sem dados" : texto(v)))) : h("p.suave", {}, "Sem dados"));
}

// ---- board ----
function telaBoard() {
  const eq = equipe();
  if (!eq) return semEquipe();
  const s = sprintAtual(eq);
  if (!s) return semSprint("Board", eq);
  const ms = membros(eq), n = numeros(s, eq), pv = prever(s, eq, n);
  const passa = (c) => (!filtroDev || (filtroDev === "-" ? !c.dev : c.dev === filtroDev)) && (!filtroQa || (filtroQa === "-" ? !c.qa : c.qa === filtroQa));
  const campo = h("input", { "aria-label": "Nome do novo card", placeholder: "O que precisa ser feito?" });
  const filtro = (nome, atual, l, fn) => h("select.curto", { "aria-label": nome, onchange: (e) => { fn(e.target.value); desenhar(); } }, h("option", { value: "" }, nome + ": todos"), h("option", { value: "-", selected: atual === "-" }, nome + ": ninguém"), l.map((m) => h("option", { value: m.id, selected: atual === m.id }, m.nome)));
  const coluna = (st) => {
    const l = n.cs.filter((c) => c.status === st && passa(c));
    const c = h("section.coluna", { "aria-label": ESTADOS[st] }, h("h2", {}, ESTADOS[st], h("span", {}, String(l.length))), l.map((x) => cardBoard(x, n, eq)), !l.length && h("p.suave", {}, "Nenhum card"));
    c.addEventListener("dragover", (e) => { if (e.dataTransfer.types.includes("text/card")) { e.preventDefault(); c.classList.add("em"); } });
    c.addEventListener("dragleave", () => c.classList.remove("em"));
    c.addEventListener("drop", (e) => { e.preventDefault(); const x = banco.um("card", e.dataTransfer.getData("text/card")); c.classList.remove("em"); if (x && x.status !== st) mudarStatus(x, st); });
    return c;
  };
  return [topo("Board", junta(nomeSprint(s), conta(n.faltam, "dia útil restante", "dias úteis restantes")), filtro("Dev", filtroDev, ms, (v) => (filtroDev = v)), filtro("QA", filtroQa, ms.filter((m) => m.papel === "QA"), (v) => (filtroQa = v))),
    h("button.previsto.faixa-previsao", { type: "button", onclick: () => ir({ v: "painel", id: s.id }) }, seloZona(pv), h("span", {}, junta(textoPrevisao(pv), pv.motivos[0]))),
    h("form.junto", { onsubmit: (e) => { e.preventDefault(); if (!campo.value.trim()) return; gravarCard({ nome: campo.value.trim() }, s); passou(s); desenhar(); $("form.junto input").focus(); } }, campo, h("button.bt.azul", { type: "submit" }, "Criar card")),
    h("div.board", {}, Object.keys(ESTADOS).map(coluna)), dentroDaSprint(s, n)];
}
function cardBoard(c, n, eq) {
  const t = n.t.get(c.id), tr = Regras.bloqueado(c), nota = Regras.notaCard(c, eq, n.meta), venceu = c.prazo > 0 && c.prazo < Date.now() && c.status !== "DONE";
  const b = h("button.card" + (tr ? ".travado" : ""), { type: "button", draggable: "true", onclick: () => abrirCard(c.id) }, h("b", {}, c.nome),
    h("small", {}, junta(nomeMembro(c.dev) || "Sem dev", c.qa && "QA " + nomeMembro(c.qa), c.projeto !== banco.um("sprint", c.sprint)?.projeto && projetoDoCard(c)?.nome)),
    h("div.selos", {}, tr && selo("Bloqueado", "ruim"), c.retrabalhos?.length > 0 && selo(conta(c.retrabalhos.length, "bug", "bugs")), c.transbordos > 0 && selo("Veio da sprint anterior"), venceu ? selo("Venceu " + curto(c.prazo), "ruim") : c.prazo > 0 && c.status !== "DONE" && selo("Prazo " + curto(c.prazo)),
      c.inicio > 0 && selo(hs(t.conta)), c.status === "DONE" && selo(nota == null ? "Sem nota" : "Nota " + nota, nota === 4 ? "ruim" : "")));
  b.addEventListener("dragstart", (e) => e.dataTransfer.setData("text/card", c.id));
  return b;
}
const gravarCard = (x, s) => banco.gravar("card", { sprint: s.id, equipe: s.equipe, dev: "", qa: "", reuniao: null, status: "TODO", inicio: 0, fim: 0, qaIni: 0, qaFim: 0, prazo: 0, bloqueios: [], retrabalhos: [], logs: [], transbordos: 0, ...x, projeto: x.projeto || s.projeto || null });
/** Avisa, sem impedir, quando o card novo passa do que é seguro. */
function passou(s) {
  const eq = banco.um("equipe", s.equipe), n = numeros(s, eq), c = Regras.compromisso(n.cap.livre, historicoDa(eq, s.inicio, n.real ?? n.meta));
  if (n.cs.length > c.seguro) avisar(`Card criado. A sprint tem ${n.cs.length}; ${n.cs.length > c.limite ? "o limite é " + c.limite : "o seguro é " + c.seguro}`);
}
/** Card vindo de uma reunião ou tarefa: vai para a sprint aberta da equipe; pergunta só se houver mais de uma. */
function criarCard(x, eqId, depois) {
  const l = abertas(), dono = banco.um("membro", x.dev)?.equipe, doProjeto = l.filter((y) => x.projeto && y.projeto === x.projeto), daEquipe = l.filter((y) => y.equipe === (dono || eqId));
  const s = l.length === 1 ? l[0] : doProjeto.length === 1 ? doProjeto[0] : !doProjeto.length && daEquipe.length === 1 ? daEquipe[0] : null;
  const fazer = (y) => { if (dono && dono !== y.equipe) x = { ...x, dev: "" }; const c = gravarCard(x, y); depois?.(); desenhar(); avisar("Card criado em " + y.nome, "Abrir", () => abrirCard(c.id)); };
  if (s) return fazer(s);
  dialogo("Criar card em qual sprint?", h("label", {}, "Sprint", h("select", { name: "s" }, l.map((y) => h("option", { value: y.id }, nomeSprint(y))))), "Criar card", (d) => fazer(banco.um("sprint", d.get("s"))));
}
function mudarStatus(c, st, depois = desenhar) {
  const antes = { ...c };
  const aplicar = (m) => { banco.gravar("card", m); depois(); avisar(ESTADOS[st], "Desfazer", () => { banco.gravar("card", antes); depois(); }); };
  if (st === "DOING" && (c.status === "REVIEW" || c.status === "DONE")) return registrarBug(c, depois, () => aplicar(Regras.mover(c, st)));
  if (st === "TODO" && c.inicio) return confirmar("Voltar para A fazer?", "As datas deste card serão apagadas.", "Voltar o card", () => aplicar(Regras.mover(c, st)));
  if (st === "DONE" && !c.qaIni) return confirmar("Fechar sem QA?", "Este card não passou pelo QA.", "Fechar sem QA", () => aplicar(Regras.mover(c, st)));
  aplicar(Regras.mover(c, st));
}
function registrarBug(c, depois, semBug) {
  dialogo("Reabrir o card", h("label", {}, "O que precisa ser corrigido?", h("input", { name: "m", required: true, maxlength: 300 })), "Registrar bug", (d) => {
    const m = d.get("m").trim();
    if (!m) return false;
    banco.gravar("card", { ...Regras.bug(c, m), logs: [...(c.logs || []), { q: Date.now(), t: "Bug: " + m }] });
    depois();
  }, semBug && ((fechar) => bt("Só voltar, sem bug", () => { fechar(); semBug(); })));
}
function bloquear(c, depois) {
  dialogo("Bloquear card", h("label", {}, "O que está impedindo?", h("input", { name: "m", required: true, maxlength: 300 })), "Bloquear", (d) => {
    const m = d.get("m").trim();
    if (!m) return false;
    banco.gravar("card", { id: c.id, bloqueios: [...(c.bloqueios || []), { i: Date.now(), f: 0, m }], logs: [...(c.logs || []), { q: Date.now(), t: "Bloqueado: " + m }] });
    depois();
  });
}

/** O card inteiro numa janela: cada mudança é salva na hora. */
function abrirCard(id) {
  const corpo = h("div.janela"), d = h("dialog.larga", { "aria-label": "Card", onclose: () => { d.remove(); desenhar(); } }, corpo);
  const pintar = () => {
    const c = banco.um("card", id);
    if (!c) return d.close();
    const s = banco.um("sprint", c.sprint), eq = banco.um("equipe", c.equipe), ms = membros(eq), t = Regras.tempos(c, eq), meta = metaDe(s), nota = Regras.notaCard(c, eq, meta), tr = Regras.bloqueado(c);
    const salvar = (x) => {
      const erro = Regras.conferir({ ...c, ...x });
      if (erro) { avisar(erro); return pintar(); }
      banco.gravar("card", { id, ...x });
      pintar();
    };
    const data = (nome, k) => h("label", {}, nome, h("input", { type: "datetime-local", value: paraCampo(c[k]), onchange: (e) => { const v = deCampo(e.target.value), x = { ...c, [k]: v };
      // A etapa acompanha as datas.
      salvar({ [k]: v, status: x.fim ? "DONE" : x.qaIni && !x.qaFim ? "REVIEW" : x.qaIni && c.status === "REVIEW" ? "REVIEW" : x.inicio ? (c.status === "DONE" || c.status === "TODO" || k === "qaIni" ? "DOING" : c.status) : "TODO" }); } }));
    const gente = (nome, k, l, vazio) => h("label", {}, nome, h("select", { onchange: (e) => salvar({ [k]: e.target.value }) }, h("option", { value: "" }, vazio), l.filter((m) => m.status !== "INATIVO" || m.id === c[k]).map((m) => h("option", { value: m.id, selected: c[k] === m.id }, m.nome))));
    const periodos = (k, vazio) => {
      const l = c[k] || [], muda = (i, x) => salvar({ [k]: l.map((y, j) => (j === i ? { ...y, ...x } : y)) });
      return l.length ? l.map((x, i) => h("div.periodo", {}, h("input", { "aria-label": "Motivo", value: x.m, onchange: (e) => muda(i, { m: e.target.value }) }),
        h("input", { type: "datetime-local", "aria-label": "Início", value: paraCampo(x.i), onchange: (e) => (deCampo(e.target.value) ? muda(i, { i: deCampo(e.target.value) }) : pintar()) }), h("input", { type: "datetime-local", "aria-label": "Fim", value: paraCampo(x.f), onchange: (e) => muda(i, { f: deCampo(e.target.value) }) }),
        bt("Apagar", () => salvar({ [k]: l.filter((_, j) => j !== i) })))) : h("p.suave", {}, vazio);
    };
    const novo = h("input", { "aria-label": "Novo comentário", placeholder: "Registrar acompanhamento" }), r = banco.um("reuniao", c.reuniao), y = corpo.scrollTop;
    corpo.replaceChildren(...[
      h("div.topo", {}, h("input.titulo", { "aria-label": "Nome do card", value: c.nome, onchange: (e) => (e.target.value.trim() ? salvar({ nome: e.target.value.trim() }) : pintar()) }), bt("Fechar", () => d.close())),
      h("div.abas", { role: "group", "aria-label": "Status" }, Object.entries(ESTADOS).map(([k, v]) => h("button", { type: "button", "aria-pressed": String(c.status === k), onclick: () => c.status !== k && mudarStatus(c, k, pintar) }, v))),
      h("div.acoes", {}, tr ? bt("Desbloquear", () => salvar({ bloqueios: c.bloqueios.map((b) => (b.f ? b : { ...b, f: Date.now() })) }), "azul") : c.status !== "DONE" && bt("Bloquear", () => bloquear(c, pintar), "alerta"),
        (c.status === "REVIEW" || c.status === "DONE") && bt("Registrar bug", () => registrarBug(c, pintar), "alerta")),
      h("div.numeros", {}, [["Conta na nota", hs(t.conta), nota == null ? "meta de " + hs(meta) : "nota " + nota], ["QA", hs(t.qa), "em teste"], ["Bloqueio", hs(t.bloqueio), "fora da nota"], ["PR ou deploy", hs(t.pr), "fora da nota"], ["Início ao fim", hs(t.lead), "tempo total"]].map(([a, b, x]) => h("div.numero", {}, h("span", {}, a), h("b", {}, b), h("small", {}, x)))),
      h("div.dupla", {}, gente("Dev", "dev", ms, "Sem dev"), gente("QA", "qa", ms.filter((m) => m.papel === "QA"), "Sem QA"),
        h("label", {}, "Projeto", h("select", { onchange: (e) => salvar({ projeto: e.target.value || null }) }, h("option", { value: "" }, "Sem projeto"), banco.todos("projeto").filter((p) => !p.fim || p.id === c.projeto).map((p) => h("option", { value: p.id, selected: p.id === c.projeto }, p.nome)))),
        h("label", {}, "Prazo", h("input", { type: "datetime-local", value: paraCampo(c.prazo), onchange: (e) => salvar({ prazo: deCampo(e.target.value) }) })),
        h("label", {}, "Estimativa em horas", h("input", { type: "number", min: 0, max: 400, step: "0.5", placeholder: "Usa a média da equipe", value: c.estimativa || "", onchange: (e) => { const v = Math.max(0, Number(e.target.value) || 0); salvar({ estimativa: v }); if (v > 40) avisar("Passa de uma semana de trabalho. Considere dividir em cards menores"); } })),
        h("label", {}, "Horas extras feitas neste card", h("input", { type: "number", min: 0, max: 400, step: "0.5", placeholder: "0", value: c.extra || "", onchange: (e) => salvar({ extra: Math.max(0, Number(e.target.value) || 0) }) }))),
      r && h("p.suave", {}, "Criado em " + r.titulo + ", " + nomeDia(r.inicio)),
      h("details", { open: aberto.datas, ontoggle: (e) => (aberto.datas = e.target.open) }, h("summary", {}, "Datas de cada etapa"), h("div.dupla", {}, data("Início do dev", "inicio"), data("Início do QA", "qaIni"), data("Fim do QA", "qaFim"), data("Card pronto", "fim"))),
      h("details", { open: aberto.reg || tr, ontoggle: (e) => (aberto.reg = e.target.open) }, h("summary", {}, junta("Bloqueios e bugs", (c.bloqueios?.length || 0) + (c.retrabalhos?.length || 0) || "")), h("h3", {}, "Bloqueios"), periodos("bloqueios", "Nenhum bloqueio"), h("h3", {}, "Bugs"), periodos("retrabalhos", "Nenhum bug")),
      h("section", {}, h("h3", {}, "Comentários"), (c.logs || []).map((l, i) => h("div.comentario", {}, h("div", {}, h("small.suave", {}, diaHora(l.q)), h("div", {}, l.t)), h("button", { type: "button", "aria-label": "Apagar comentário", onclick: () => salvar({ logs: c.logs.filter((_, j) => j !== i) }) }, "×"))),
        h("form.junto", { onsubmit: (e) => { e.preventDefault(); if (novo.value.trim()) salvar({ logs: [...(c.logs || []), { q: Date.now(), t: novo.value.trim() }] }); } }, novo, h("button.bt.suave", { type: "submit" }, "Comentar"))),
      h("div.acoes", {}, bt("Apagar card", () => confirmar("Apagar este card?", "Ele some do board, da linha do tempo e das métricas.", "Apagar", () => { banco.apagar("card", id); d.close(); })))].filter(Boolean));
    corpo.scrollTop = y;
  };
  document.body.append(d);
  pintar();
  d.showModal();
}
const aberto = { datas: false, reg: false };

// ---- linha do tempo ----
function telaLinha() {
  const ss = abertas(), ps = banco.todos("projeto").filter((p) => !p.fim).sort(porData("prazo"));
  const s = tela.tipo === "sprint" && banco.um("sprint", tela.id), p = tela.tipo === "projeto" && banco.um("projeto", tela.id);
  if (!s && !p) { const um = ss.find((x) => x.equipe === equipe()?.id) || ss[0]; if (um) { tela = { v: "linha", tipo: "sprint", id: um.id }; return telaLinha(); } if (ps[0]) { tela = { v: "linha", tipo: "projeto", id: ps[0].id }; return telaLinha(); } }
  const l = [...ss, ...(s && s.encerrada ? [s] : [])].map((x) => ["sprint/" + x.id, nomeSprint(x)]).concat([...ps, ...(p && p.fim ? [p] : [])].map((x) => ["projeto/" + x.id, x.nome]));
  const alto = [topo("Linha do tempo", "", s && bt("Abrir painel", () => irSprint(s), "suave"), s && projetoDa(s) && bt("Abrir projeto", () => ir({ v: "projeto", id: s.projeto }), "suave"), p && bt("Gerar PDF", () => pdf(p), "escuro"), p && bt("Abrir projeto", () => ir({ v: "projeto", id: p.id }), "suave")),
    l.length > 0 && abas(l, tela.tipo + "/" + tela.id, (v) => { const [tipo, id] = v.split("/"); ir({ v: "linha", tipo, id }); }, "Sprints e projetos")];
  if (s) return [...alto, gantt(s)];
  if (p) return [...alto, h("div.colunas", {}, h("section", {}, h("div.linha", {}, montar(p).map(item))), painel())];
  return [...alto, h("p.suave", {}, "Crie um projeto ou uma sprint para ver a linha do tempo.")];
}
function gantt(s) {
  const eq = banco.um("equipe", s.equipe), dd = Regras.dias(s.inicio, s.fim), hoje = Regras.chave(Date.now()), cs = cardsDe(s.id), rs = reunioesDaSprint(s, eq), ts = tarefasDaSprint(s, rs);
  const nomes = Object.fromEntries(FASES), classe = (d) => (d === hoje ? ".hoje" : "") + (Regras.util(d, eq) ? "" : ".folga");
  const corpo = [h("div.cab", {}, ""), dd.map((d) => h("div.cab" + classe(d), {}, h("small", {}, fmt(Regras.deChave(d, 12), { weekday: "short" }).slice(0, 3)), String(Number(d.slice(8)))))];
  corpo.push(h("div.nome", {}, "Reuniões"), dd.map((d) => {
    const l = rs.filter((r) => Regras.chave(r.inicio) === d);
    return h("div.dia" + classe(d), {}, l.length > 0 && h("button.reunioes", { type: "button", title: l.map((r) => hora(r.inicio) + " " + r.titulo).join("\n"), "aria-label": conta(l.length, "reunião", "reuniões") + " em " + dataCurta(d), onclick: () => verReunioes(d, l) }, String(l.length)));
  }));
  if (ts.length) corpo.push(h("div.nome", {}, "Tarefas"), dd.map((d) => {
    const l = ts.filter((t) => t.prazo && Regras.chave(t.prazo) === d), abertas = l.filter((t) => t.estado === 0).length;
    return h("div.dia" + classe(d), {}, l.length > 0 && h("button.reunioes" + (l.some(atrasada) ? ".tarde" : ""), { type: "button", title: l.map((t) => (t.estado ? "Feita: " : "") + t.titulo).join("\n"), "aria-label": conta(l.length, "tarefa", "tarefas") + " em " + dataCurta(d) + ", " + abertas + " em aberto", onclick: () => verTarefas(d, l) }, String(l.length)));
  }));
  for (const c of cs) {
    const t = Regras.trechos(c);
    corpo.push(h("button.nome", { type: "button", onclick: () => abrirCard(c.id) }, c.nome, h("small", {}, junta(nomeMembro(c.dev), ESTADOS[c.status]))), dd.map((d) => {
      const a = Regras.deChave(d), b = Regras.deChave(Regras.mais(d, 1)), f = FASES.filter(([k]) => t[k].some(([x, y]) => x < b && y > a)).map(([k]) => k);
      return h("div.dia" + classe(d), {}, f.length > 0 && h("button.fases", { type: "button", title: dataCurta(d) + ": " + f.map((k) => nomes[k]).join(", "), "aria-label": c.nome + ", " + dataCurta(d) + ": " + f.map((k) => nomes[k]).join(", "), onclick: () => abrirCard(c.id) }, f.map((k) => h("i." + k))));
    }));
  }
  return h("section", {}, h("div.legenda", {}, FASES.map(([k, n]) => h("span", {}, h("i." + k), n))),
    h("div.gantt", { style: `grid-template-columns:minmax(150px,220px) repeat(${dd.length},minmax(38px,1fr))` }, corpo), !cs.length && h("p.suave", {}, "Nenhum card nesta sprint"));
}
function verTarefas(d, l) {
  const j = h("dialog", { onclose: () => j.remove() }, h("div.janela", {}, h("h2", {}, "Tarefas de " + dataCurta(d)), l.map((t) => h("button.cartao", { type: "button", onclick: () => { j.close(); ir(t.projeto ? { v: "projeto", id: t.projeto } : { v: "avulsas" }, { tipo: "tarefa", id: t.id }); } }, h("b", {}, t.titulo), h("small", {}, junta(quem(t), t.estado ? "Feita" : atrasada(t) ? atraso(t) : hora(t.prazo))))), h("div.acoes", {}, bt("Fechar", () => j.close()))));
  document.body.append(j);
  j.showModal();
}
function verReunioes(d, l) {
  const j = h("dialog", { onclose: () => j.remove() }, h("div.janela", {}, h("h2", {}, "Reuniões de " + dataCurta(d)), l.map((r) => h("button.cartao", { type: "button", onclick: () => { j.close(); periodo = "sprint"; ir({ v: "reunioes" }, { tipo: "reuniao", id: r.id }); } }, h("b", {}, r.titulo), h("small", {}, junta(hora(r.inicio) + " às " + hora(r.fim), r.tipo)))), h("div.acoes", {}, bt("Fechar", () => j.close()))));
  document.body.append(j);
  j.showModal();
}

// ---- equipe e sprint ----
function telaEquipe() {
  const eq = equipe();
  if (!eq) return semEquipe();
  const ms = membros(eq), s = sprintAtual(eq), au = banco.todos("ausencia").filter((a) => ms.some((m) => m.id === a.membro)).sort((a, b) => b.de.localeCompare(a.de));
  return [topo(eq.nome, junta(`Jornada das ${eq.ini} h às ${eq.fim} h`, eq.horas + " h úteis por dia"), bt("Editar equipe", () => editarEquipe(eq)), bt("Outra equipe", () => editarEquipe(null)), bt("Adicionar pessoa", () => editarMembro(null, eq), "azul")),
    h("div.colunas", {}, h("section", {}, h("h2.sec", {}, "Pessoas"), ms.length ? ms.map((m) => h("button.cartao", { type: "button", onclick: () => editarMembro(m, eq) }, h("b", {}, m.nome, " ", novato(m) && selo("Novato")), h("small", {}, junta(m.papel === "QA" ? "QA" : "Dev", SITUACOES[m.status], m.email)))) : h("p.suave", {}, "Ninguém ainda")),
      h("section", {}, h("h2.sec", {}, "Ausências"), h("div.acoes", {}, ms.length > 0 && bt("Registrar ausência", () => novaAusencia(ms, eq), "suave")),
        au.map((a) => h("div.cartao", {}, h("b", {}, nomeMembro(a.membro)), h("small", {}, junta(dataCurta(a.de) + (a.ate && a.ate !== a.de ? " a " + dataCurta(a.ate) : ""), a.horas + " h por dia")), h("div", {}, bt("Apagar", () => { const x = { ...a }; banco.apagar("ausencia", a.id); desenhar(); avisar("Ausência apagada", "Desfazer", () => { banco.gravar("ausencia", x); desenhar(); }); })))),
        h("h2.sec", { style: "margin-top:28px" }, "Sprints"), !s && bt("Criar sprint", () => editarSprint(null, eq), "azul"),
        [...sprintsDe(eq)].reverse().map((x) => h("button.cartao", { type: "button", onclick: () => irSprint(x) }, h("b", {}, junta(projetoDa(x)?.nome, x.nome)), h("small", {}, junta(dataCurta(x.inicio) + " a " + dataCurta(x.fim), x.encerrada ? "encerrada" : "aberta", conta(cardsDe(x.id).length, "card", "cards")))))))];
}
function editarEquipe(eq) {
  const ano = new Date().getFullYear(), x = { ...Regras.PADRAO, feriados: [ano, ano + 1].flatMap(Regras.nacionais), ...eq };
  dialogo(eq ? "Editar equipe" : "Nova equipe", [h("label", {}, "Nome", h("input", { name: "nome", required: true, maxlength: 80, value: eq?.nome || "" })),
    h("div.dupla", {}, h("label", {}, "Começa às", h("input", { type: "number", name: "ini", min: 0, max: 22, value: x.ini })), h("label", {}, "Termina às", h("input", { type: "number", name: "fim", min: 1, max: 24, value: x.fim })),
      h("label", {}, "Almoço às", h("input", { type: "number", name: "almoco", min: 0, max: 23, value: x.almoco })), h("label", {}, "Horas úteis por dia, até 8", h("input", { type: "number", name: "horas", min: 1, max: 8, step: "0.5", value: Math.min(8, x.horas) }))),
    h("label", {}, "Feriados, um por linha (dia/mês/ano)", h("textarea", { name: "feriados", rows: 3, placeholder: "25/12/2026" }, x.feriados.map((f) => f.split("-").reverse().join("/")).join("\n")))], eq ? "Salvar" : "Criar equipe", (d) => {
    const y = { nome: d.get("nome").trim() };
    for (const k of ["ini", "fim", "almoco", "horas"]) y[k] = Number(d.get(k));
    if (!y.nome) return false;
    if (y.fim <= y.ini) { avisar("O fim da jornada precisa ser depois do início"); return false; }
    y.feriados = [];
    for (const f of d.get("feriados").split(/[\n,;]+/).map((s) => s.trim()).filter(Boolean)) {
      const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(f), k = m && `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
      if (!k || Regras.chave(Regras.deChave(k, 12)) !== k) { avisar("Não entendi a data " + f); return false; }
      if (!y.feriados.includes(k)) y.feriados.push(k);
    }
    y.feriados.sort();
    if (equipes().some((e) => e.id !== eq?.id && Regras.norma(e.nome) === Regras.norma(y.nome))) { avisar("Já existe uma equipe com esse nome"); return false; }
    equipeId = banco.gravar("equipe", eq ? { id: eq.id, ...y } : y).id;
    eq ? desenhar() : ir({ v: "equipe" });
  }, eq && ((fechar) => bt("Apagar", () => { fechar(); confirmar("Apagar a equipe " + eq.nome + "?", "As sprints, os cards, as pessoas e os feedbacks dela também serão apagados.", "Apagar tudo", () => { banco.apagar("equipe", eq.id); equipeId = ""; desenhar(); }); }, "alerta")));
}
function editarMembro(m, eq) {
  dialogo(m ? "Editar pessoa" : "Adicionar pessoa", [h("label", {}, "Nome", h("input", { name: "nome", required: true, maxlength: 80, list: "gente", value: m?.nome || "" })),
    h("label", {}, "E-mail usado nas reuniões (opcional)", h("input", { type: "email", name: "email", value: m?.email || "" })),
    h("div.dupla", {}, h("label", {}, "Papel", h("select", { name: "papel" }, [["DEV", "Dev"], ["QA", "QA"]].map(([v, n]) => h("option", { value: v, selected: m?.papel === v }, n)))),
      h("label", {}, "Situação", h("select", { name: "status" }, Object.entries(SITUACOES).map(([v, n]) => h("option", { value: v, selected: m?.status === v }, n))))),
    h("label", {}, "Sprints já feitas na equipe", h("input", { type: "number", min: 0, max: 999, name: "sprints", value: m ? m.sprints || 0 : 0 })), h("p.suave", {}, "Com menos de duas, a pessoa aparece como novata.")], m ? "Salvar" : "Adicionar", (d) => {
    const x = { nome: d.get("nome").trim(), email: d.get("email").trim(), papel: d.get("papel"), status: d.get("status"), sprints: Number(d.get("sprints")) || 0 };
    if (!x.nome) return false;
    if (membros(eq).some((y) => y.id !== m?.id && Regras.norma(y.nome) === Regras.norma(x.nome))) { avisar("Já existe alguém com esse nome na equipe"); return false; }
    banco.gravar("membro", { equipe: eq.id, ...(m && { id: m.id }), ...x });
    desenhar();
  }, m && ((fechar) => bt("Apagar", () => {
    fechar();
    if (banco.todos("card").some((c) => c.dev === m.id || c.qa === m.id)) return confirmar("Tirar " + m.nome + " da equipe?", "Esta pessoa tem cards no histórico. Ela fica como inativa, para os números das sprints passadas não mudarem.", "Deixar inativa", () => { banco.gravar("membro", { id: m.id, status: "INATIVO" }); desenhar(); });
    confirmar("Apagar " + m.nome + "?", "As ausências e os feedbacks dela também serão apagados.", "Apagar", () => { banco.apagar("membro", m.id); desenhar(); });
  }, "alerta")));
}
function novaAusencia(ms, eq) {
  dialogo("Registrar ausência", [h("label", {}, "Quem", h("select", { name: "m" }, ms.map((m) => h("option", { value: m.id }, m.nome)))),
    h("div.dupla", {}, h("label", {}, "De", h("input", { type: "date", name: "de", required: true, value: Regras.chave(Date.now()) })), h("label", {}, "Até", h("input", { type: "date", name: "ate", required: true, value: Regras.chave(Date.now()) })), h("label", {}, "Horas por dia", h("input", { type: "number", name: "h", min: 0.5, max: 24, step: "0.5", required: true, value: eq.horas })))], "Registrar", (d) => {
    if (d.get("ate") < d.get("de")) { avisar("O fim está antes do início"); return false; }
    banco.gravar("ausencia", { membro: d.get("m"), de: d.get("de"), ate: d.get("ate"), horas: Number(d.get("h")) });
    desenhar();
  });
}
const ehSafe = (id) => banco.um("projeto", id)?.modelo === "safe";
const camposSprint = (x) => [h("label", {}, "Projeto", h("select", { name: "projeto", onchange: (e) => { e.target.closest("form").querySelector(".ip").hidden = !ehSafe(e.target.value); } }, h("option", { value: "" }, "Sem projeto"), banco.todos("projeto").filter((p) => !p.fim || p.id === x.projeto).map((p) => h("option", { value: p.id, selected: p.id === x.projeto }, p.nome)))), h("label", {}, "Nome", h("input", { name: "nome", required: true, maxlength: 80, value: x.nome })),
  h("div.dupla", {}, h("label", {}, "Início", h("input", { type: "date", name: "inicio", required: true, value: x.inicio })), h("label", {}, "Fim", h("input", { type: "date", name: "fim", required: true, value: x.fim }))),
  h("label", {}, "Meta de horas por card", h("input", { type: "number", name: "meta", min: 0.5, step: "0.5", required: true, value: x.meta })),
  h("label.ip.linha-marca", { hidden: !ehSafe(x.projeto) }, h("input", { type: "checkbox", name: "ip", checked: !!x.ip }), "Iteração de inovação e planejamento (IP) do SAFe")];
function lerSprint(d) {
  const x = { nome: d.get("nome").trim(), inicio: d.get("inicio"), fim: d.get("fim"), meta: Number(d.get("meta")), projeto: d.get("projeto") || null };
  x.ip = d.get("ip") && ehSafe(x.projeto) ? 1 : 0;
  if (!x.nome) return null;
  if (x.fim < x.inicio) { avisar("O fim está antes do início"); return null; }
  if (Regras.dias(x.inicio, x.fim).length > 120) { avisar("A sprint passa de 120 dias. Confira as datas"); return null; }
  return x;
}
function editarSprint(s, eq, projeto) {
  const h0 = Regras.chave(Date.now()), ultima = sprintsDe(eq).filter((x) => projeto === undefined || x.projeto === projeto).pop();
  const x = s || (ultima ? { ...Regras.proxima(ultima, eq), meta: metaDe(ultima), projeto: ultima.projeto } : { nome: ehSafe(projeto) ? "Iteração 1" : "Sprint 1", inicio: h0, fim: Regras.mais(h0, 13), meta: 8, projeto });
  dialogo(s ? "Editar sprint" : equipes().length > 1 ? "Nova sprint de " + eq.nome : "Nova sprint", [...camposSprint(x), dicaCompromisso(eq, x.meta)], s ? "Salvar" : "Criar sprint", (d) => {
    const y = lerSprint(d);
    if (!y) return false;
    // Os cards acompanham o projeto da sprint, menos os que a pessoa pôs em outro.
    if (s) for (const c of cardsDe(s.id)) if ((c.projeto || null) === (s.projeto || null)) banco.gravar("card", { id: c.id, projeto: y.projeto });
    const nova = banco.gravar("sprint", s ? { id: s.id, ...y } : { equipe: eq.id, encerrada: 0, ...y });
    s ? desenhar() : irSprint(nova, "board");
  }, s && ((fechar) => bt("Apagar", () => { fechar(); confirmar("Apagar " + s.nome + "?", conta(cardsDe(s.id).length, "card", "cards") + " e os feedbacks desta sprint também serão apagados.", "Apagar", () => { banco.apagar("sprint", s.id); ir({ v: "equipe" }); }); }, "alerta")));
}
/** Sprint criada de dentro do projeto: pede a equipe só quando há dúvida. */
function sprintNoProjeto(p) {
  const es = equipes();
  if (!es.length) { avisar("Primeiro, crie a equipe que vai fazer as sprints"); return editarEquipe(null); }
  if (es.length === 1) return editarSprint(null, es[0], p.id);
  dialogo("Qual equipe faz esta sprint?", h("label", {}, "Equipe", h("select", { name: "e" }, es.map((e) => h("option", { value: e.id }, e.nome)))), "Continuar", (d) => setTimeout(() => editarSprint(null, banco.um("equipe", d.get("e")), p.id)));
}
/** Encerra, leva o que não ficou pronto e guarda os cards prontos na sprint antiga. */
function concluir(s, eq) {
  const cs = cardsDe(s.id), leva = cs.filter((c) => c.status !== "DONE"), real = mediaSprint(s, eq), sem = membros(eq).filter((m) => m.status === "ATIVO" && !feedbackDe(m.id, s.id)?.texto);
  const x = { ...Regras.proxima(s, eq), projeto: s.projeto, meta: real ? Math.round(real * 2) / 2 || 0.5 : metaDe(s) };
  dialogo("Concluir " + s.nome, [h("p", {}, `${conta(cs.length - leva.length, "card pronto fica", "cards prontos ficam")} no histórico. ${leva.length ? conta(leva.length, "card vai", "cards vão") + " para a próxima sprint, com todo o registro." : ""}`),
    sem.length > 0 && h("div.faixa", {}, "Ainda sem feedback: " + sem.map((m) => m.nome).join(", ")), h("h3", {}, "Próxima sprint"), camposSprint(x), dicaCompromisso(eq, x.meta, leva.length), real && h("p.suave", {}, "A meta sugerida é a média desta sprint.")], "Concluir e iniciar a próxima", (d) => {
    const y = lerSprint(d);
    if (!y) return false;
    const n = banco.gravar("sprint", { equipe: eq.id, encerrada: 0, ...y });
    for (const c of leva) banco.gravar("card", { id: c.id, sprint: n.id, projeto: (c.projeto || null) === (s.projeto || null) ? n.projeto : c.projeto, transbordos: (c.transbordos || 0) + 1 });
    for (const m of membros(eq)) if (m.status === "ATIVO") banco.gravar("membro", { id: m.id, sprints: (m.sprints || 0) + 1 });
    banco.gravar("sprint", { id: s.id, encerrada: Date.now(), levou: leva.length });
    irSprint(n);
  });
}

// ---- feedback ----
const feedbackDe = (m, s) => banco.todos("feedback").find((f) => f.membro === m && f.sprint === s);
function telaFeedback() {
  const eq = equipe();
  if (!eq) return semEquipe();
  const ms = membros(eq), m = ms.find((x) => x.id === membroId) || ms.find((x) => x.status === "ATIVO") || ms[0], ss = sprintsDe(eq), s = (tela.id && ss.find((x) => x.id === tela.id)) || sprintAtual(eq) || ss[ss.length - 1];
  if (!m) return [topo("Feedback", eq.nome, bt("Adicionar pessoa", () => editarMembro(null, eq), "azul"))];
  if (!s) return semSprint("Feedback", eq);
  const r = resultado(m, s, eq), f = feedbackDe(m.id, s.id);
  const uns = banco.todos("reuniao").filter((x) => Regras.chave(x.inicio) >= s.inicio && Regras.chave(x.inicio) <= s.fim && Regras.membroDa(x, ms)?.id === m.id).sort(porData("inicio"));
  const area = h("textarea", { rows: 9, "aria-label": "Feedback", placeholder: "Pontos fortes, o que evoluir e combinados", value: f?.texto || "" });
  let t = 0;
  const grava = () => { clearTimeout(t); pendentes.delete("fb"); const x = feedbackDe(m.id, s.id); if ((x?.texto || "") !== area.value) banco.gravar("feedback", { ...(x && { id: x.id }), membro: m.id, sprint: s.id, texto: area.value }); };
  area.addEventListener("input", () => { clearTimeout(t); t = setTimeout(grava, 700); pendentes.set("fb", { t, grava }); });
  area.addEventListener("blur", grava);
  const passadas = ss.filter((x) => x.id !== s.id).reverse().map((x) => [x, resultado(m, x, eq), feedbackDe(m.id, x.id)]).filter(([, a, b]) => a.cards.length || b?.texto);
  return [topo("Feedback", junta(projetoDa(s)?.nome, s.nome, eq.nome), ss.length > 1 && h("select.curto", { "aria-label": "Sprint", onchange: (e) => ir({ v: "feedback", id: e.target.value }) }, [...ss].reverse().map((x) => h("option", { value: x.id, selected: x.id === s.id }, x.nome)))),
    abas(ms.filter((x) => x.status !== "INATIVO" || x.id === m.id).map((x) => [x.id, x.nome]), m.id, (v) => { membroId = v; desenhar(); }, "Pessoa"),
    h("div.numeros", {}, r.tiles.map(([a, b, x]) => h("div.numero", {}, h("span", {}, a), h("b", {}, b), h("small", {}, x)))),
    h("div.colunas", {}, h("section", {}, h("h2.sec", {}, "Cards"), r.cards.length ? r.cards.map(([c, papel]) => { const tt = Regras.tempos(c, eq), n = Regras.notaCard(c, eq, metaDe(s));
      return h("button.cartao", { type: "button", onclick: () => abrirCard(c.id) }, h("b", {}, c.nome), h("small", {}, junta(papel, ESTADOS[c.status], papel === "QA" ? hs(tt.qa) + " em teste" : hs(tt.conta), papel !== "QA" && n != null && "nota " + n, c.retrabalhos?.length > 0 && conta(c.retrabalhos.length, "bug", "bugs"))), (c.logs || []).slice(-3).map((l) => h("small.log", {}, curto(l.q) + ": " + l.t))); }) : h("p.suave", {}, "Nenhum card nesta sprint"),
      h("h2.sec", { style: "margin-top:28px" }, "Conversas 1:1"), uns.length ? uns.map((x) => h("button.cartao", { type: "button", onclick: () => { periodo = x.inicio < Date.now() ? "antes" : "sprint"; ir({ v: "reunioes" }, { tipo: "reuniao", id: x.id }); } }, h("b", {}, x.titulo), h("small", {}, diaHora(x.inicio)), notas((n) => n.reuniao === x.id && n.texto).map((n) => h("p.trecho", {}, n.texto)))) : h("p.suave", {}, "As anotações das reuniões 1:1 com " + m.nome + " aparecem aqui.")),
      h("section.painel", { "aria-label": "Feedback" }, h("h2", {}, m.nome), h("label", {}, "Feedback desta sprint", area), h("small.suave", {}, "Salvo enquanto você escreve"),
        passadas.length > 0 && [h("h3", {}, "Sprints anteriores"), passadas.map(([x, a, b]) => h("details", {}, h("summary", {}, junta(x.nome, a.resumo)), h("p.trecho", {}, b?.texto || "Sem feedback registrado")))]))];
}
function resultado(m, s, eq) {
  const cs = cardsDe(s.id), meus = cs.filter((c) => c.dev === m.id), prontos = meus.filter((c) => c.status === "DONE"), tt = (c) => Regras.tempos(c, eq);
  const h1 = prontos.map((c) => tt(c).conta).filter((x) => x > 0), nota = notaMembro(meus, eq, metaDe(s)), bugs = (l) => l.reduce((a, c) => a + (c.retrabalhos?.length || 0), 0);
  const tst = cs.filter((c) => c.qa === m.id && c.qaIni), ok = tst.filter((c) => c.qaFim), qh = ok.map((c) => tt(c).qa);
  const deDev = [["Nota", nt(nota), prontos.length + " de " + conta(meus.length, "card pronto", "cards prontos")], ["Tempo por card", hs(Regras.media(h1)), "meta de " + hs(metaDe(s))], ["Horas produzidas", hs(h1.reduce((a, b) => a + b, 0)), "nos cards prontos"]];
  if (m.papel === "QA") return { cards: [...tst.map((c) => [c, "QA"]), ...meus.map((c) => [c, "Dev"])], resumo: conta(ok.length, "card testado", "cards testados"),
    tiles: [["Testados", String(ok.length), hs(qh.reduce((a, b) => a + b, 0)) + " em teste"], ["Tempo por teste", hs(Regras.media(qh)), "média por card"], ["Bugs barrados", String(bugs(tst)), "nos cards testados"], ...(meus.length ? [["Como dev", hs(h1.reduce((a, b) => a + b, 0)), conta(prontos.length, "card pronto", "cards prontos")]] : [])] };
  return { cards: meus.map((c) => [c, ""]), resumo: junta(nota != null && "nota " + nt(nota), conta(prontos.length, "card pronto", "cards prontos")), tiles: [...deDev, ["Bugs", String(bugs(meus)), "retrabalhos registrados"]] };
}

// ---- cópia de segurança ----
function copia() {
  const campo = h("input", { type: "file", accept: ".json,application/json", hidden: true, onchange: () => restaurar(campo.files[0]) });
  dialogo("Cópia de segurança", [h("p", {}, "O arquivo leva sprints, equipe, feedbacks, projetos, reuniões, tarefas e anotações. As fotos e os arquivos anexados ficam só no Drive."), campo], "Baixar cópia", () => {
    const u = URL.createObjectURL(new Blob([JSON.stringify(banco.tudo())], { type: "application/json" }));
    h("a", { href: u, download: "sprintos-" + Regras.chave(Date.now()) + ".json" }).click();
    setTimeout(() => URL.revokeObjectURL(u), 5000);
  }, () => bt("Restaurar de um arquivo", () => campo.click(), "suave"));
}
async function restaurar(f) {
  let o;
  try { o = JSON.parse(await f.text()); if (!o?.r) throw 0; } catch (e) { return avisar("Esse arquivo não é uma cópia do SprintOS"); }
  const l = TIPOS.flatMap((t) => (Array.isArray(o.r[t]) ? o.r[t] : []).filter((x) => /^[a-f0-9-]{36}$/.test(x?.id) && !x.apagado).map((x) => [t, x]));
  confirmar("Restaurar esta cópia?", `${conta(l.length, "registro volta", "registros voltam")} ao que era na cópia. O que foi criado depois dela continua.`, "Restaurar", () => { for (const [t, x] of l) banco.gravar(t, x); document.querySelectorAll("dialog").forEach((d) => d.close()); desenhar(); avisar("Cópia restaurada"); });
}

function demoSprint(projeto, d, g, gente) {
  const w = (n, hr, m = 0) => { let k = 0, passo = Math.sign(n), falta = Math.abs(n); const util = () => Regras.util(Regras.chave(d(k, 12))); while (!util()) k -= 1; while (falta) { k += passo; if (util()) falta--; } return d(k, hr, m); };
  const k = (n) => Regras.chave(w(n, 12)), eq = equipeId = g("equipe", { nome: "Plataforma", ini: 8, fim: 18, almoco: 12, horas: 8, feriados: [0, 1].flatMap((n) => Regras.nacionais(new Date().getFullYear() + n)) });
  const m = (nome, papel, x) => g("membro", { equipe: eq, nome, papel, status: "ATIVO", sprints: 4, email: "", ...x }), ana = m("Ana Souza", "DEV"), bruno = m("Bruno Lima", "DEV"), davi = m("Davi Rocha", "DEV", { sprints: 1 }), carla = m("Carla Dias", "QA");
  const s0 = g("sprint", { projeto, equipe: eq, nome: "Sprint 11", inicio: k(-15), fim: k(-6), meta: 12, encerrada: w(-6, 18), levou: 1 }), s = g("sprint", { projeto, equipe: eq, nome: "Sprint 12", inicio: k(-5), fim: k(4), meta: 12, encerrada: 0 });
  banco.gravar("projeto", { id: projeto, inicio: w(-15, 8) });
  const c = (sp, nome, dev, x) => g("card", { sprint: sp, equipe: eq, projeto, reuniao: null, nome, dev, qa: carla, status: "TODO", inicio: 0, fim: 0, qaIni: 0, qaFim: 0, prazo: 0, bloqueios: [], retrabalhos: [], logs: [], transbordos: 0, ...x });
  c(s0, "Tela de login", ana, { status: "DONE", inicio: w(-15, 9), qaIni: w(-14, 10), qaFim: w(-14, 15), fim: w(-14, 16) });
  c(s0, "Cadastro de itens", bruno, { status: "DONE", inicio: w(-12, 9), qaIni: w(-11, 10), qaFim: w(-10, 11), fim: w(-9, 9) });
  c(s, "API de estoque", ana, { projeto, status: "DONE", inicio: w(-5, 9), qaIni: w(-4, 14), qaFim: w(-3, 11), fim: w(-2, 10) });
  c(s, "Importar planilha", bruno, { projeto, status: "DONE", inicio: w(-5, 9), qaIni: w(-4, 14), qaFim: w(-2, 12), fim: w(-2, 15), retrabalhos: [{ i: w(-3, 9), f: w(-3, 16), m: "Data no formato errado" }], logs: [{ q: w(-3, 9), t: "Bug: Data no formato errado" }] });
  c(s, "Relatório de saldo", ana, { projeto, status: "REVIEW", inicio: w(-2, 9), qaIni: w(-1, 14) });
  c(s, "Permissões por perfil", bruno, { projeto, status: "DOING", inicio: w(-2, 9), prazo: w(1, 18), bloqueios: [{ i: w(-1, 14), f: 0, m: "Aguardando acesso ao servidor" }] });
  c(s, "Filtro por categoria", davi, { status: "DOING", inicio: w(-1, 9), transbordos: 1 });
  c(s, "Exportar para Excel", "", {});
  c(s, "Tela de histórico", davi, { prazo: w(3, 18) });
  g("ausencia", { membro: davi, de: k(2), ate: k(2), horas: 8 });
  for (let i = -5; i <= 4; i++) g("reuniao", { agenda: 1, conta: "voce@empresa.com.br", projeto: null, titulo: "Daily Plataforma", tipo: "Daily", inicio: w(i, 9), fim: w(i, 9, 30), local: "Teams", pessoas: gente("Ana Souza", "Bruno Lima", "Davi Rocha", "Carla Dias") });
  const u = g("reuniao", { agenda: 1, conta: "voce@empresa.com.br", projeto: null, titulo: "1:1 com Ana", tipo: "1:1", inicio: w(-2, 15), fim: w(-2, 15, 30), local: "Teams", pessoas: gente("Você", "Ana Souza") });
  g("nota", { projeto: null, reuniao: u, texto: "Quer liderar a próxima integração. Combinamos que ela apresenta o desenho da API para o time.", criado: w(-2, 16) });
  g("feedback", { membro: ana, sprint: s0, texto: "Entregou o login sem bugs e ajudou o Davi a começar." });
}
