"use strict";
/* Contas da sprint, sem tela: horas úteis, fases do card, nota, capacidade e risco. Testadas em separado com o Node. */
const Regras = (() => {
  const DIA = 86400000, H = 3600000;
  /** Base de toda estimativa: 8 h por dia, de segunda a sexta (40 h por semana). Hora extra nunca aumenta a capacidade. */
  const JORNADA = 8;
  const PADRAO = { ini: 8, fim: 18, almoco: 12, horas: 8, meta: 8, feriados: [] };
  const zero = (ms) => { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d; };
  /** "2026-12-24" no fuso de quem usa, a qualquer hora do dia. */
  const chave = (ms) => { const d = new Date(ms), p = (n) => String(n).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
  const deChave = (s, hora = 0) => { const [a, m, d] = s.split("-").map(Number); return new Date(a, m - 1, d, hora).getTime(); };
  const mais = (s, n) => { const [a, m, d] = s.split("-").map(Number); return chave(new Date(a, m - 1, d + n, 12)); };
  const util = (s, eq) => { const n = new Date(deChave(s, 12)).getDay(); return n !== 0 && n !== 6 && !(eq?.feriados || []).includes(s); };
  function dias(de, ate) { const l = []; for (let s = de, n = 0; s <= ate && n < 800; s = mais(s, 1), n++) l.push(s); return l; }
  const diasUteis = (de, ate, eq) => (de && ate ? dias(de, ate).filter((s) => util(s, eq)).length : 0);

  // ---- intervalos [início, fim] em milissegundos ----
  function uniao(l) {
    const r = [];
    for (const [a, b] of l.filter(([a, b]) => a && b > a).sort((x, y) => x[0] - y[0]))
      if (r.length && a <= r[r.length - 1][1]) r[r.length - 1][1] = Math.max(r[r.length - 1][1], b); else r.push([a, b]);
    return r;
  }
  function menos(l, tirar) {
    let r = uniao(l);
    for (const [a, b] of uniao(tirar)) r = r.flatMap(([x, y]) => (b <= x || a >= y ? [[x, y]] : [[x, Math.min(a, y)], [Math.max(b, x), y]].filter(([p, q]) => q > p)));
    return r;
  }
  /** Horas de trabalho: só dias úteis, dentro da jornada, sem o almoço, com o teto diário da equipe. */
  function horas(l, equipe) {
    const eq = { ...PADRAO, ...equipe };
    let total = 0;
    const porDia = new Map();
    for (const [a, b] of uniao(l)) for (const s of dias(chave(a), chave(b - 1))) {
      if (!util(s, eq)) continue;
      const turnos = eq.almoco > eq.ini && eq.almoco < eq.fim ? [[eq.ini, eq.almoco], [eq.almoco + 1, eq.fim]] : [[eq.ini, eq.fim]];
      for (const [i, f] of turnos) {
        const ms = Math.min(b, deChave(s, f)) - Math.max(a, deChave(s, i));
        if (ms > 0) porDia.set(s, (porDia.get(s) || 0) + ms);
      }
    }
    for (const ms of porDia.values()) total += Math.min(JORNADA, eq.horas, ms / H);
    return total;
  }

  // ---- card ----
  function trechos(c, agora = Date.now()) {
    if (!c.inicio) return { dev: [], retrabalho: [], qa: [], pr: [], bloqueio: [], lead: [] };
    const fim = c.fim || agora, ate = (l) => (l || []).map((x) => [x.i, x.f || fim]);
    const bloqueio = uniao(ate(c.bloqueios)), rw = uniao(ate(c.retrabalhos));
    const retrabalho = menos(rw, bloqueio);
    const dev = menos([[c.inicio, c.qaIni || fim]], [...bloqueio, ...rw]);
    const qa = c.qaIni ? menos([[c.qaIni, c.qaFim || fim]], [...bloqueio, ...rw]) : [];
    // Depois do teste aprovado: espera de PR e deploy. Não entra na nota do dev.
    const pr = c.qaIni && c.qaFim ? menos([[c.qaFim, fim]], [...bloqueio, ...rw, ...qa]) : [];
    return { dev, retrabalho, qa, pr, bloqueio, lead: [[c.inicio, fim]] };
  }
  function tempos(c, eq, agora = Date.now()) {
    const t = trechos(c, agora), r = {};
    for (const k in t) r[k] = horas(t[k], eq);
    /** O que gera a nota: desenvolvimento até o QA mais retrabalho. */
    r.conta = horas([...t.dev, ...t.retrabalho], eq);
    return r;
  }
  const nota = (h, meta) => (h <= meta ? 10 : h <= meta * 1.5 ? 7 : 4);
  /** Nota do card pronto; null quando não há tempo registrado. */
  function notaCard(c, eq, meta) {
    if (c.status !== "DONE" || !c.fim) return null;
    const h = tempos(c, eq).conta;
    return h > 0 ? nota(h, meta) : null;
  }
  const media = (l) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : null);
  const bloqueado = (c) => c.status !== "DONE" && (c.bloqueios || []).some((b) => !b.f);

  /** Muda o status e cuida das datas: cada etapa ganha a hora em que aconteceu. */
  function mover(c, para, agora = Date.now()) {
    const m = { id: c.id, status: para };
    const fechar = (l) => (l || []).map((x) => (x.f ? x : { ...x, f: Math.max(agora, x.i) }));
    if (para === "TODO") Object.assign(m, { inicio: 0, fim: 0, qaIni: 0, qaFim: 0 });
    else if (!c.inicio) m.inicio = agora;
    if (para === "DOING") {
      m.fim = 0;
      // Voltou do QA sem bug registrado: o teste ainda não valeu.
      if (c.status === "REVIEW" && c.qaIni && !c.qaFim) Object.assign(m, { qaIni: 0, qaFim: 0 });
    }
    if (para === "REVIEW") Object.assign(m, { fim: 0, qaIni: c.qaIni || agora, qaFim: 0, retrabalhos: fechar(c.retrabalhos) });
    if (para === "DONE") {
      m.fim = c.fim || agora;
      m.retrabalhos = fechar(c.retrabalhos);
      m.bloqueios = fechar(c.bloqueios);
      if (c.qaIni && !c.qaFim) m.qaFim = m.fim;
    }
    return m;
  }
  function bug(c, motivo, agora = Date.now()) {
    return { id: c.id, status: "DOING", fim: 0, ...(c.qaIni && !c.qaFim ? { qaFim: agora } : {}), retrabalhos: [...(c.retrabalhos || []), { i: agora, f: 0, m: motivo }] };
  }
  /** Datas fora de ordem, em palavras; vazio quando está tudo certo. */
  function conferir(c) {
    if (c.fim && !c.inicio) return "Falta o início";
    if (c.qaIni && !c.inicio) return "O QA precisa de um início do dev";
    if (c.qaIni && c.qaIni < c.inicio) return "O QA começa antes do dev";
    if (c.qaFim && !c.qaIni) return "Falta o início do QA";
    if (c.qaFim && c.qaFim < c.qaIni) return "O fim do QA está antes do início";
    if (c.fim && c.fim < Math.max(c.inicio, c.qaIni || 0, c.qaFim || 0)) return "O fim está antes de uma etapa anterior";
    for (const x of [...(c.bloqueios || []), ...(c.retrabalhos || [])]) if (x.f && x.f < x.i) return "Um registro termina antes de começar";
    return "";
  }

  // ---- reuniões da equipe ----
  const normas = new Map();
  const norma = (s) => {
    let r = normas.get((s ||= ""));
    if (r === undefined) { if (normas.size > 5000) normas.clear(); normas.set(s, (r = s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim().replace(/\s+/g, " "))); }
    return r;
  };
  function pessoa(p, membros) {
    const e = norma(p.e), n = norma(p.n);
    return membros.find((m) => m.email && norma(m.email) === e) || membros.find((m) => norma(m.nome) === n)
      || (() => { const l = membros.filter((m) => { const x = norma(m.nome); return x && (n.startsWith(x + " ") || x.startsWith(n + " ")) && n; }); return l.length === 1 ? l[0] : null; })() || null;
  }
  const presentes = (r, membros) => [...new Set((r.pessoas || []).filter((p) => p.r !== 3).map((p) => pessoa(p, membros)).filter(Boolean))];
  /** Equipe da reunião: a escolhida, ou a que tem mais gente nela (duas pessoas, ou uma em 1:1). "-" = nenhuma. */
  function equipeDa(r, equipes, membros) {
    if (r.equipe === "-") return null;
    if (r.equipe) return equipes.some((e) => e.id === r.equipe) ? r.equipe : null;
    let melhor = null, n = r.tipo === "1:1" ? 0 : 1;
    for (const e of equipes) { const k = presentes(r, membros.filter((m) => m.equipe === e.id)).length; if (k > n) { n = k; melhor = e.id; } }
    return melhor;
  }
  /** Em 1:1, com quem foi: o escolhido, ou o único da equipe que participou. */
  function membroDa(r, membros) {
    if (r.membro) return r.membro === "-" ? null : membros.find((m) => m.id === r.membro) || null;
    if (r.tipo !== "1:1") return null;
    const l = presentes(r, membros);
    return l.length === 1 ? l[0] : null;
  }

  /** Horas de dev disponíveis entre dois dias, já sem ausências e reuniões. reunioes = só as da equipe. */
  function capacidade(de, ate, eq, membros, ausencias, reunioes) {
    const e = { ...PADRAO, ...eq };
    e.horas = Math.min(JORNADA, e.horas);
    const r = { total: 0, ausencias: 0, reunioes: 0, livre: 0, porMembro: new Map() };
    if (!de || !ate || ate < de) return r;
    const a = deChave(de), b = deChave(mais(ate, 1)), uteis = dias(de, ate).filter((s) => util(s, e));
    for (const m of membros) {
      if (m.papel !== "DEV" || m.status !== "ATIVO") continue;
      const bruto = uteis.length * e.horas;
      let falta = 0;
      for (const s of uteis) falta += Math.min(e.horas, ausencias.filter((x) => x.membro === m.id && x.de <= s && s <= (x.ate || x.de)).reduce((t, x) => t + x.horas, 0));
      const suas = reunioes.filter((x) => { const l = presentes(x, membros); return l.length ? l.includes(m) : true; }).map((x) => [Math.max(a, x.inicio), Math.min(b, x.fim)]);
      const reu = Math.min(bruto - falta, horas(suas, e)), livre = Math.max(0, bruto - falta - reu);
      r.total += bruto; r.ausencias += falta; r.reunioes += reu; r.livre += livre;
      r.porMembro.set(m.id, livre);
    }
    return r;
  }
  // ---- previsão ----
  /** O que as sprints encerradas ensinam. l = [{ livre, extra, levou, horas: [horas de cada card pronto, já com as extras] }], as três últimas.
      melhor: tempo médio do card. provavel: nas sprints em que sobrou card, a capacidade gasta por card entregue, até o dobro da média;
      nas que fecharam tudo, a média com 15% de folga (o tempo livre delas não diz que o card custa mais). Extra entra no custo, nunca na capacidade. */
  function historico(l, meta) {
    const u = l.filter((x) => x.horas.length && x.livre > 0).slice(-3), horas = u.flatMap((x) => x.horas);
    if (!u.length) return { n: 0, melhor: meta, provavel: meta / 0.85 };
    const melhor = media(horas) || meta;
    return { n: u.length, melhor, provavel: media(u.map((x) => Math.min(melhor * 2, Math.max(melhor / 0.85, x.levou > 0 ? (x.livre + x.extra) / x.horas.length : 0)))) };
  }
  /** Quantos cards cabem: seguro = o que a equipe já provou entregar; limite = tudo correndo sem parar. */
  const compromisso = (livre, hist) => ({ seguro: Math.floor(livre / hist.provavel + 1e-9), limite: Math.floor(livre / hist.melhor + 1e-9) });
  /** Horas que faltam em um card, no custo dado. gasto = o que já foi trabalhado nele. */
  function resta(c, gasto, hist, provavel) {
    if (c.status === "DONE") return 0;
    const est = (Number(c.estimativa) || hist.melhor) * (provavel ? hist.provavel / hist.melhor : 1);
    if (c.status === "REVIEW") return provavel ? est / 4 : 0;
    return c.status === "TODO" ? est : Math.max(est / 4, est - gasto);
  }
  /** Dia em que o trabalho acaba. cargas = [{ h, quem }]; noDia(dia) = { total, por: Map(pessoa, horas) }. Vazio se não acaba em 200 dias.
      Vale o mais lento entre o total da equipe, a fila de cada pessoa e o maior card, que é feito por uma pessoa só. */
  function termino(cargas, de, noDia) {
    let total = cargas.reduce((a, x) => a + x.h, 0), maior = Math.max(0, ...cargas.map((x) => x.h));
    if (total <= 0) return de;
    const fila = new Map();
    for (const x of cargas) if (x.quem) fila.set(x.quem, (fila.get(x.quem) || 0) + x.h);
    for (let d = de, n = 0; n < 200; d = mais(d, 1), n++) {
      const c = noDia(d);
      total -= c.total;
      maior -= Math.max(0, ...c.por.values());
      for (const [q, h] of fila) if (c.por.has(q)) fila.set(q, h - c.por.get(q));
      if (total <= 1e-6 && maior <= 1e-6 && [...fila.values()].every((h) => h <= 1e-6)) return d;
    }
    return "";
  }
  /** seguro, atencao ou risco. Só informa: nunca impede de incluir mais trabalho. */
  function zona(melhor, provavel, prazo, hoje, falta, travados) {
    if (!falta) return "seguro";
    if (hoje > prazo || !melhor || melhor > prazo) return "risco";
    return !provavel || provavel > prazo || travados ? "atencao" : "seguro";
  }
  /** Parte da jornada de hoje que ainda não passou, de 0 a 1. */
  function sobraHoje(agora, eq) {
    const d = chave(agora), a = deChave(d), b = deChave(mais(d, 1)), todo = horas([[a, b]], eq);
    return todo > 0 ? Math.min(1, horas([[agora, b]], eq) / todo) : 0;
  }

  /** Feriados nacionais do ano; pontos facultativos ficam de fora. */
  function nacionais(ano) {
    // Páscoa pelo calendário gregoriano; a Sexta-Feira Santa é dois dias antes.
    const a = ano % 19, b = Math.floor(ano / 100), c = ano % 100, d = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30, e = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - d - (c % 4)) % 7, m = Math.floor((a + 11 * d + 22 * e) / 451), n = d + e - 7 * m + 114;
    const pascoa = `${ano}-${String(Math.floor(n / 31)).padStart(2, "0")}-${String((n % 31) + 1).padStart(2, "0")}`;
    return ["01-01", "04-21", "05-01", "09-07", "10-12", "11-02", "11-15", "11-20", "12-25"].map((x) => ano + "-" + x).concat(mais(pascoa, -2)).sort();
  }

  /** Sugestão para a próxima: começa no dia útil seguinte e dura o mesmo que a atual. */
  function proxima(s, eq) {
    let de = mais(s.fim, 1);
    while (!util(de, eq)) de = mais(de, 1);
    const n = dias(s.inicio, s.fim).length - 1;
    return { nome: s.nome.replace(/(\d+)(?!.*\d)/, (x) => String(Number(x) + 1)), inicio: de, fim: mais(de, n) };
  }
  return { DIA, H, PADRAO, zero, chave, deChave, mais, util, dias, diasUteis, uniao, menos, horas, trechos, tempos, nota, notaCard, media, bloqueado, mover, bug, conferir, norma, pessoa, presentes, equipeDa, membroDa, capacidade, JORNADA, historico, compromisso, resta, termino, zona, sobraHoje, nacionais, proxima };
})();
if (typeof module !== "undefined") module.exports = Regras;
