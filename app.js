/* Banco de Questões AOCP · app instalável (PWA)
   - Cada usuário entra com a própria chave de acesso (lista em dados/usuarios.json, guardada só como "hash").
   - O desempenho fica salvo separado por usuário, no próprio aparelho.
   - Para adicionar questões, edite dados/questoes.json (veja o LEIA-ME.md). */
"use strict";
/* Endereço e chave pública do Supabase (a chave "anon" é feita para ficar no app; as questões só saem com chave de usuário válida) */
const SUPABASE_URL = "https://muanpcefevthokltkpxx.supabase.co";
const SUPABASE_ANON = "sb_publishable_F10IB4ZEPHLPDUgi5EQbKA_a1H7WN2X";
const $app = document.getElementById("app");
const $topo = document.getElementById("topo");
const $abas = document.getElementById("abas");
let QUESTOES = [], usuario = null, chaveAtual = null, timerSync = null, prog = null, sessao = null, pedidoInstalar = null;

/* Disciplinas de cada edital (Soldado, AOCP 2026) e quantas questões caem na prova */
const CONCURSOS = {
  PM: { nome: "PM-PE", titulo: "Soldado PM-PE", lema: "Polícia Militar", prova: "21/02/2027", disc: [
    ["Língua Portuguesa", 10], ["História de Pernambuco", 10], ["Matemática e Raciocínio Lógico", 10, "Raciocínio Lógico"],
    ["Informática", 10], ["Direito Constitucional", 10], ["Direitos Humanos e Legislação Extravagante", 10]] },
  CBM: { nome: "CBM-PE", titulo: "Soldado CBM-PE", lema: "Corpo de Bombeiros Militar", prova: "28/02/2027", disc: [
    ["Língua Portuguesa", 10], ["Matemática e Raciocínio Lógico", 15], ["Direito Constitucional", 10],
    ["História de Pernambuco", 5], ["Informática", 5], ["Física", 5], ["Biologia", 5], ["Atualidades", 5]] },
};

if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); pedidoInstalar = e; document.querySelectorAll(".so-instalar").forEach(x => (x.hidden = false)); });
window.addEventListener("appinstalled", () => { pedidoInstalar = null; document.querySelectorAll(".so-instalar").forEach(x => (x.hidden = true)); });

/* ---------- utilidades ---------- */
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const md = s => esc(s).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/\n/g, "<br>");
const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);
const embaralhar = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const normalizar = c => c.trim().toUpperCase().replace(/\s+/g, "");
const hoje = () => new Date().toLocaleDateString("sv-SE");
const ehCE = q => Object.keys(q.alternativas || {}).length === 2;
const instalado = () => window.matchMedia("(display-mode: standalone)").matches || navigator.standalone;
const ehIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent);
async function rpc(fn, corpo) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, { method: "POST", headers: { apikey: SUPABASE_ANON, "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
  if (!r.ok) { const e = new Error((await r.text()) || r.status); e.status = r.status; throw e; }
  return r.status === 204 ? null : r.json();
}
const chaveProg = id => "bq_prog_" + id;
function normProg(p) { p = p || {}; p.respostas = p.respostas || {}; p.dias = p.dias || {}; return p; }
function carregarProg(id) { try { return JSON.parse(localStorage.getItem(chaveProg(id))); } catch { return null; } }
function salvarProg() {
  prog.atualizado = Date.now();
  localStorage.setItem(chaveProg(usuario.id), JSON.stringify(prog));
  clearTimeout(timerSync); timerSync = setTimeout(sincronizar, 1500);
}
async function sincronizar() { try { await rpc("salvar_progresso", { chave: chaveAtual, dados: prog }); } catch {} }
window.addEventListener("online", () => usuario && sincronizar());

const conc = () => CONCURSOS[prog.concurso] || CONCURSOS.PM;
const discEdital = () => conc().disc.map(d => d[0]);
const discFora = () => [...new Set(QUESTOES.map(q => q.disciplina))].filter(d => !discEdital().includes(d));
const doConcurso = q => discEdital().includes(q.disciplina);
const estat = qs => { const r = qs.filter(q => prog.respostas[q.id]); const a = r.filter(q => prog.respostas[q.id].acertou).length; return { total: qs.length, feitas: r.length, acertos: a, pct: pct(a, r.length) }; };
function aplicarTema() { document.body.dataset.tema = prog && prog.concurso ? prog.concurso : ""; }

/* ---------- início ---------- */
async function iniciar() {
  const salva = localStorage.getItem("bq_chave");
  if (!salva) return telaLogin();
  $app.innerHTML = `<p class="carregando">Carregando questões…</p>`;
  const r = await login(salva);
  if (r !== true) telaLogin(r);
}

/* Confere a chave no servidor e baixa as questões. Sem internet, usa a última cópia baixada neste aparelho. */
async function login(chave) {
  let dados;
  try { dados = await rpc("entrar", { chave }); localStorage.setItem("bq_cache", JSON.stringify({ chave, dados })); }
  catch (e) {
    if (e.status) { localStorage.removeItem("bq_chave"); localStorage.removeItem("bq_cache"); return /chave invalida/.test(e.message) ? "Chave não encontrada ou desativada. Confira as letras e os traços." : "O servidor recusou o acesso. Tente de novo."; }
    try { const c = JSON.parse(localStorage.getItem("bq_cache")); if (c && c.chave === chave) dados = c.dados; } catch {}
    if (!dados) return "Sem conexão com a internet. Conecte-se e tente de novo.";
  }
  chaveAtual = chave; localStorage.setItem("bq_chave", chave);
  QUESTOES = dados.questoes || [];
  const local = carregarProg(dados.id), remoto = dados.progresso;
  const p = normProg(local && (!remoto || (local.atualizado || 0) > (remoto.atualizado || 0)) ? local : remoto);
  entrarComo({ id: dados.id, nome: dados.nome }, p);
  if (local && p === local) sincronizar();
  return true;
}

function entrarComo(u, p) {
  usuario = u; prog = p;
  localStorage.setItem(chaveProg(u.id), JSON.stringify(prog));
  if (!prog.concurso) return telaConcurso(true);
  mostrarMenus(true);
  telaInicio();
}
function mostrarMenus(v) { $topo.hidden = !v; $abas.hidden = !v; aplicarTema(); if (v) document.getElementById("selo").textContent = conc().nome + " ▾"; }

/* ---------- capa e login ---------- */
function telaLogin(msg) {
  mostrarMenus(false); document.body.dataset.tema = "";
  $app.innerHTML = `
  <div class="capa">
    <div class="duas-artes">${ARTE.PM}${ARTE.CBM}</div>
    <h1>Banco de Questões AOCP</h1>
    <p>Soldado PM-PE e CBM-PE · questões comentadas</p>
  </div>
  <form class="card" id="f">
    <label for="ch">Sua chave de acesso</label>
    <input id="ch" autocomplete="off" autocapitalize="characters" placeholder="PMPE-XXXX-XXXX" required>
    ${msg ? `<p class="erro">${esc(msg)}</p>` : ""}
    <button class="btn">Entrar</button>
    <p class="dica">Cada pessoa tem a própria chave, e o desempenho de cada uma fica separado.</p>
  </form>
  ${blocoInstalar()}`;
  ligarInstalar();
  document.getElementById("f").onsubmit = async ev => {
    ev.preventDefault();
    const b = ev.target.querySelector(".btn"); b.disabled = true; b.textContent = "Conferindo…";
    const r = await login(normalizar(document.getElementById("ch").value));
    if (r !== true) telaLogin(r);
  };
}

/* ---------- escolher concurso ---------- */
function telaConcurso(primeira) {
  mostrarMenus(!primeira);
  marcarNav("");
  const cartao = k => {
    const c = CONCURSOS[k]; const n = QUESTOES.filter(q => c.disc.some(d => d[0] === q.disciplina)).length;
    return `<button class="concurso c-${k} ${prog.concurso === k ? "ativo" : ""}" data-c="${k}">
      ${ARTE[k]}
      <span class="ct"><span class="sigla">${c.nome}</span><span class="nome">${c.lema}</span>
      <span class="det">Prova em ${c.prova} · ${c.disc.length} disciplinas · ${n} questões no app</span></span></button>`;
  };
  $app.innerHTML = `
  <h1>${primeira ? `Bem-vindo, ${esc(usuario.nome)}!` : "Trocar de concurso"}</h1>
  <p class="sub">Para qual concurso você vai estudar? Dá para trocar depois, e o seu desempenho não se perde.</p>
  ${cartao("PM")}${cartao("CBM")}`;
  $app.querySelectorAll(".concurso").forEach(b => b.onclick = () => {
    prog.concurso = b.dataset.c; salvarProg(); mostrarMenus(true); telaInicio();
  });
}

/* ---------- instalar no celular ---------- */
function blocoInstalar() {
  if (instalado()) return "";
  if (ehIOS()) return `<div class="card instalar"><b>📲 Instalar no iPhone</b><p>No Safari, toque em <b>Compartilhar</b> (quadrado com seta para cima) e depois em <b>Adicionar à Tela de Início</b>.</p></div>`;
  return `<div class="card instalar so-instalar" ${pedidoInstalar ? "" : "hidden"}><b>📲 Instale o app no celular</b><p>Fica com ícone na tela inicial e abre mais rápido, até sem internet.</p><button class="btn" id="instalar">Instalar no celular</button></div>`;
}
function ligarInstalar() {
  const b = document.getElementById("instalar");
  if (b) b.onclick = async () => { if (!pedidoInstalar) return; pedidoInstalar.prompt(); await pedidoInstalar.userChoice; pedidoInstalar = null; b.closest(".instalar").hidden = true; };
}

/* ---------- navegação ---------- */
$abas.addEventListener("click", ev => {
  const t = ev.target.closest("button[data-tela]"); if (!t) return;
  ({ inicio: telaInicio, treinar: () => telaTreinar(), desempenho: telaDesempenho, conta: telaConta })[t.dataset.tela]();
});
document.getElementById("selo").onclick = () => telaConcurso(false);
function marcarNav(t) { $abas.querySelectorAll("button").forEach(b => b.classList.toggle("ativo", b.dataset.tela === t)); window.scrollTo(0, 0); }

/* ---------- tela inicial ---------- */
function telaInicio() {
  marcarNav("inicio");
  const qs = QUESTOES.filter(doConcurso); const e = estat(qs);
  const dHoje = prog.dias[hoje()] || [0, 0];
  const cartaoDisc = ([d, peso, rotulo], fora) => {
    const s = estat(QUESTOES.filter(q => q.disciplina === d));
    const cor = !s.feitas ? "" : s.pct >= 70 ? "bom" : s.pct >= 50 ? "medio" : "fraco";
    return `<button class="disc" data-d="${esc(d)}" ${s.total ? "" : "disabled"}>
      <span class="dn">${esc(rotulo || d)}</span>
      <span class="dp">${fora ? "Oficial e outros estados" : peso + " questões na prova"}</span>
      ${s.total ? `<span class="barra"><i style="width:${pct(s.feitas, s.total)}%"></i></span>
      <span class="dl"><span>${s.feitas}/${s.total} feitas</span><span class="nota ${cor}">${s.feitas ? s.pct + "%" : "—"}</span></span>`
      : `<span class="dl"><span>Questões em breve</span></span>`}
    </button>`;
  };
  $app.innerHTML = `
  <div class="banner">
    ${ARTE[prog.concurso]}
    <div><p>Olá, ${esc(usuario.nome)}</p><h1>${conc().titulo}</h1><p>Prova em ${conc().prova}</p></div>
  </div>
  <div class="resumo">
    <div><b>${e.feitas}</b><span>de ${e.total} feitas</span></div>
    <div><b>${e.feitas ? e.pct + "%" : "—"}</b><span>de acerto</span></div>
    <div><b>${dHoje[0]}</b><span>feitas hoje</span></div>
  </div>
  <button class="btn" id="rapido">▶ Treino rápido: 10 questões</button>
  ${blocoInstalar()}
  <h2>Disciplinas do edital</h2>
  <div class="grade">${conc().disc.map(d => cartaoDisc(d)).join("")}</div>
  ${discFora().length ? `<details class="fora"><summary>Outras disciplinas (fora do edital de Soldado)</summary>
    <div class="grade">${discFora().map(d => cartaoDisc([d, 0], true)).join("")}</div></details>` : ""}`;
  ligarInstalar();
  document.getElementById("rapido").onclick = () => {
    const nao = qs.filter(q => !prog.respostas[q.id]);
    iniciarSessao(embaralhar(nao.length ? nao : qs).slice(0, 10));
  };
  $app.querySelectorAll(".disc").forEach(b => b.onclick = () => telaTreinar(b.dataset.d));
}

/* ---------- montar treino ---------- */
function telaTreinar(discInicial) {
  marcarNav("treinar");
  const opt = arr => arr.map(d => `<option ${d === discInicial ? "selected" : ""}>${esc(d)}</option>`).join("");
  $app.innerHTML = `
  <h1>Montar treino</h1>
  <p class="sub">${conc().titulo}</p>
  <form class="card" id="f">
    <label>Disciplina</label>
    <select id="disc"><option value="">Todas do edital</option>${opt(discEdital().filter(d => QUESTOES.some(q => q.disciplina === d)))}
      ${discFora().length ? `<optgroup label="Fora do edital">${opt(discFora())}</optgroup>` : ""}</select>
    <div class="linha">
      <div><label>Nível</label><select id="niv"><option value="">Todos</option><option>Fácil</option><option>Intermediário</option><option>Difícil</option></select></div>
      <div><label>Origem</label><select id="ori"><option value="">Todas</option><option value="real">Prova real</option><option value="inedita">Inédita</option></select></div>
    </div>
    <div class="linha">
      <div><label>Quais</label><select id="modo"><option value="nao">Ainda não feitas</option><option value="todas">Todas</option><option value="erradas">Só as que errei</option></select></div>
      <div><label>Quantas</label><select id="qtd"><option>10</option><option>20</option><option>30</option><option value="0">Todas</option></select></div>
    </div>
    <p class="dica" id="cont"></p>
    <button class="btn" id="ir">Começar</button>
  </form>`;
  const f = document.getElementById("f");
  const filtrar = () => {
    const d = f.disc.value, n = f.niv.value, o = f.ori.value, m = f.modo.value;
    return QUESTOES.filter(q => (d ? q.disciplina === d : doConcurso(q)) && (!n || q.nivel === n) && (!o || q.origem === o) &&
      (m === "todas" || (m === "nao" && !prog.respostas[q.id]) || (m === "erradas" && prog.respostas[q.id] && !prog.respostas[q.id].acertou)));
  };
  const atualizar = () => { const k = filtrar().length; document.getElementById("cont").textContent = `${k} questões disponíveis com esses filtros.`; document.getElementById("ir").disabled = !k; };
  f.onchange = atualizar; atualizar();
  f.onsubmit = ev => {
    ev.preventDefault();
    let lista = embaralhar(filtrar()); const q = +f.qtd.value; if (q) lista = lista.slice(0, q);
    iniciarSessao(lista);
  };
}

/* ---------- resolver questões ---------- */
function iniciarSessao(lista) { if (!lista.length) return; sessao = { lista, i: 0, acertos: 0, feitas: 0 }; mostrarQuestao(); }

function mostrarQuestao() {
  marcarNav("treinar");
  const q = sessao.lista[sessao.i];
  const nivelCls = q.nivel === "Fácil" ? "facil" : q.nivel === "Difícil" ? "dificil" : "";
  const alts = Object.entries(q.alternativas || {});
  $app.innerHTML = `
  <div class="navq"><span>Questão ${sessao.i + 1} de ${sessao.lista.length}</span><button class="chip" id="sair">Encerrar</button></div>
  <div class="progresso"><i style="width:${pct(sessao.i, sessao.lista.length)}%"></i></div>
  <div class="card">
    <div class="chips">
      <span class="chip">${esc(q.disciplina)}</span>
      <span class="chip ${nivelCls}">${esc(q.nivel)}</span>
      ${q.origem === "real" ? `<span class="chip real">Prova real${q.fonte ? ": " + esc(q.fonte) : ""}</span>` : `<span class="chip">Inédita</span>`}
      <span class="chip">${esc(q.id)}</span>
    </div>
    ${q.texto ? `<div class="texto-base">${md(q.texto)}</div>` : ""}
    <div class="enunciado">${md(q.enunciado)}</div>
    <div id="alts">${alts.map(([l, t]) => `<button class="alt" data-l="${l}">${ehCE(q) ? "" : `<b>${l}</b>`}<span>${md(t)}</span></button>`).join("")}</div>
    <div id="fim"></div>
    ${alts.length ? `<button class="btn" id="resp" disabled>Responder</button>` : `<button class="btn" id="ver">Ver resposta</button>`}
  </div>`;
  document.getElementById("sair").onclick = fimSessao;
  let escolha = null;
  document.querySelectorAll(".alt").forEach(b => b.onclick = () => {
    if (b.closest("#alts").dataset.feito) return;
    document.querySelectorAll(".alt").forEach(x => x.classList.remove("marcada"));
    b.classList.add("marcada"); escolha = b.dataset.l; document.getElementById("resp").disabled = false;
  });
  const r = document.getElementById("resp");
  if (r) r.onclick = () => {
    document.getElementById("alts").dataset.feito = 1;
    document.querySelectorAll(".alt").forEach(x => { if (x.dataset.l === q.gabarito) x.classList.add("certa"); else if (x.dataset.l === escolha) x.classList.add("errada"); });
    registrar(q, escolha, escolha === q.gabarito);
    r.remove();
  };
  const v = document.getElementById("ver");
  if (v) v.onclick = () => {
    v.remove();
    document.getElementById("fim").innerHTML = `<div class="comentario"><b>Resposta: ${esc(q.gabarito)}</b><br>${md(q.comentario)}</div>
      <p class="dica">Você acertou?</p><div class="linha"><button class="btn" id="sim">Acertei</button><button class="btn sec" id="nao">Errei</button></div>`;
    document.getElementById("sim").onclick = () => registrar(q, "auto", true, true);
    document.getElementById("nao").onclick = () => registrar(q, "auto", false, true);
  };
}

function registrar(q, escolha, ok, aberta) {
  const ant = prog.respostas[q.id] || { tentativas: 0, acertos: 0 };
  prog.respostas[q.id] = { ultima: escolha, acertou: ok, tentativas: ant.tentativas + 1, acertos: ant.acertos + (ok ? 1 : 0), quando: Date.now() };
  const d = prog.dias[hoje()] || [0, 0]; d[0]++; if (ok) d[1]++; prog.dias[hoje()] = d;
  salvarProg();
  sessao.feitas++; if (ok) sessao.acertos++;
  const ultima = sessao.i === sessao.lista.length - 1;
  document.getElementById("fim").innerHTML = `
    <p class="resultado ${ok ? "ok" : "no"}">${ok ? "✔ Você acertou!" : "✘ Você errou."}${!aberta && !ok ? ` Gabarito: ${esc(ehCE(q) ? q.alternativas[q.gabarito] : q.gabarito)}` : ""}</p>
    ${aberta ? "" : `<div class="comentario">${md(q.comentario)}</div>`}
    <button class="btn" id="prox">${ultima ? "Ver resultado" : "Próxima questão"}</button>`;
  document.getElementById("prox").onclick = () => { if (ultima) fimSessao(); else { sessao.i++; mostrarQuestao(); window.scrollTo(0, 0); } };
}

function fimSessao() {
  const s = sessao; sessao = null;
  if (!s.feitas) return telaInicio();
  const p = pct(s.acertos, s.feitas);
  $app.innerHTML = `
  <div class="card" style="text-align:center">
    <p class="sub">Resultado do treino</p>
    ${anel(p, 140)}
    <p><b>${s.acertos}</b> acertos em <b>${s.feitas}</b> questões</p>
    <p class="sub">${p >= 70 ? "Excelente! Continue assim." : p >= 50 ? "Bom caminho. Revise os comentários das que errou." : "Vale revisar a teoria e refazer as que errou."}</p>
    <button class="btn" id="novo">Novo treino</button>
    <button class="btn sec" id="des">Ver gráficos de desempenho</button>
  </div>`;
  document.getElementById("novo").onclick = () => telaTreinar();
  document.getElementById("des").onclick = telaDesempenho;
}

/* ---------- gráficos (SVG simples) ---------- */
function anel(p, tam) {
  const r = 52, c = 2 * Math.PI * r;
  return `<svg class="anel" width="${tam}" height="${tam}" viewBox="0 0 120 120" role="img" aria-label="${p}% de acerto">
    <circle cx="60" cy="60" r="${r}" class="anel-fundo"/>
    <circle cx="60" cy="60" r="${r}" class="anel-valor" stroke-dasharray="${(c * p) / 100} ${c}" transform="rotate(-90 60 60)"/>
    <text x="60" y="60" text-anchor="middle" class="anel-num">${p}%</text><text x="60" y="78" text-anchor="middle" class="anel-rot">de acerto</text></svg>`;
}
function barras(linhas) { // linhas: [rotulo, estat]
  return `<div class="barras">${linhas.map(([n, s]) => `
    <div class="bl" title="${esc(n)}: ${s.feitas ? s.pct + "% de acerto em " + s.feitas + " questões" : "nenhuma feita"}">
      <div class="bn"><span>${esc(n)}</span><b>${s.feitas ? s.pct + "%" : "—"}</b></div>
      <div class="bt"><i style="width:${s.feitas ? Math.max(s.pct, 2) : 0}%"></i><u></u></div>
      <div class="bs">${s.feitas}/${s.total} feitas</div>
    </div>`).join("")}<p class="dica">A linha tracejada marca 70% de acerto, uma boa meta para a prova.</p></div>`;
}
function linhaTempo() {
  const dias = []; for (let i = 29; i >= 0; i--) { const d = new Date(); d.setDate(d.getDate() - i); dias.push(d.toLocaleDateString("sv-SE")); }
  const dados = dias.map(d => ({ d, v: prog.dias[d] }));
  if (!dados.some(x => x.v)) return `<p class="dica">O gráfico aparece depois do primeiro dia de treino.</p>`;
  const W = 340, H = 170, L = 34, R = 10, T = 10, B = 24, x = i => L + (i * (W - L - R)) / 29, y = p => T + ((100 - p) * (H - T - B)) / 100;
  const maxQ = Math.max(...dados.map(z => (z.v ? z.v[0] : 0)));
  const pontos = dados.map((z, i) => (z.v ? { i, p: pct(z.v[1], z.v[0]), n: z.v[0], d: z.d } : null)).filter(Boolean);
  const caminho = pontos.map((p, k) => `${k ? "L" : "M"}${x(p.i).toFixed(1)},${y(p.p).toFixed(1)}`).join(" ");
  const fmt = d => d.slice(8, 10) + "/" + d.slice(5, 7);
  return `<svg class="tempo" viewBox="0 0 ${W} ${H}" role="img" aria-label="Acerto por dia nos últimos 30 dias">
    ${[0, 50, 100].map(g => `<line x1="${L}" x2="${W - R}" y1="${y(g)}" y2="${y(g)}" class="grade-l"/><text x="${L - 6}" y="${y(g) + 4}" text-anchor="end" class="eixo">${g}%</text>`).join("")}
    ${dados.map((z, i) => (z.v ? `<rect x="${x(i) - 3}" y="${H - B - (z.v[0] / maxQ) * 30}" width="6" height="${(z.v[0] / maxQ) * 30}" rx="2" class="vol"/>` : "")).join("")}
    <path d="${caminho}" class="linha-v"/>
    ${pontos.map(p => `<g class="pt"><circle cx="${x(p.i)}" cy="${y(p.p)}" r="4.5"/><circle cx="${x(p.i)}" cy="${y(p.p)}" r="14" class="alvo" data-t="${fmt(p.d)}: ${p.p}% de acerto em ${p.n} questões"><title>${fmt(p.d)}: ${p.p}% de acerto em ${p.n} questões</title></circle></g>`).join("")}
    <text x="${L}" y="${H - 6}" class="eixo">${fmt(dias[0])}</text><text x="${W - R}" y="${H - 6}" text-anchor="end" class="eixo">hoje</text>
  </svg><p class="dica" id="dica-tempo">Linha: % de acerto do dia. Barrinhas: quantas questões você fez. Toque num ponto para ver o valor.</p>`;
}

/* ---------- desempenho ---------- */
function telaDesempenho() {
  marcarNav("desempenho");
  const qs = QUESTOES.filter(doConcurso); const e = estat(qs);
  const erradas = qs.filter(q => prog.respostas[q.id] && !prog.respostas[q.id].acertou);
  const porDisc = conc().disc.filter(([d]) => QUESTOES.some(q => q.disciplina === d)).map(([d, , r]) => [r || d, estat(QUESTOES.filter(q => q.disciplina === d))]);
  const fracas = porDisc.filter(([, s]) => s.feitas >= 3).sort((a, b) => a[1].pct - b[1].pct)[0];
  $app.innerHTML = `
  <h1>Meu desempenho</h1>
  <p class="sub">${conc().titulo} · só você vê estes números</p>
  <div class="card topo-des">
    ${anel(e.pct, 120)}
    <div><p><b>${e.feitas}</b> de ${e.total} questões feitas</p><p><b>${e.acertos}</b> acertos</p><p><b>${erradas.length}</b> para revisar</p>
    ${fracas ? `<p class="dica">Ponto fraco: <b>${esc(fracas[0])}</b> (${fracas[1].pct}%)</p>` : ""}</div>
  </div>
  ${erradas.length ? `<button class="btn" id="rev">Refazer as ${erradas.length} que errei</button>` : ""}
  <h2>Acerto por disciplina</h2><div class="card">${barras(porDisc)}</div>
  <h2>Evolução nos últimos 30 dias</h2><div class="card">${linhaTempo()}</div>
  <h2>Acerto por nível</h2><div class="card">${barras(["Fácil", "Intermediário", "Difícil"].map(n => [n, estat(qs.filter(q => q.nivel === n))]))}</div>`;
  const b = document.getElementById("rev"); if (b) b.onclick = () => iniciarSessao(embaralhar(erradas));
  $app.querySelectorAll(".alvo").forEach(c => c.onclick = () => (document.getElementById("dica-tempo").textContent = c.dataset.t));
}

/* ---------- conta: concurso, backup, zerar, sair ---------- */
function telaConta() {
  marcarNav("conta");
  $app.innerHTML = `
  <h1>Conta</h1>
  <div class="card"><p class="sub">Usuário</p><b>${esc(usuario.nome)}</b>
    <p class="sub" style="margin-top:12px">Concurso</p><b>${conc().titulo}</b>
    <button class="btn sec" id="trocar">Trocar de concurso</button></div>
  ${blocoInstalar()}
  <div class="card"><b>☁ Desempenho salvo na nuvem</b><p class="sub">Seu desempenho fica guardado junto com a sua chave. Entre com ela em qualquer celular e continue de onde parou.</p></div>
  <button class="btn sec perigo" id="zerar">Zerar meu desempenho</button>
  <button class="btn" id="sair">Sair (trocar de usuário)</button>
  <p class="dica" style="text-align:center">${QUESTOES.length} questões no banco</p>`;
  ligarInstalar();
  document.getElementById("trocar").onclick = () => telaConcurso(false);
  document.getElementById("zerar").onclick = () => {
    const b = document.getElementById("zerar");
    if (b.dataset.conf) { prog = { respostas: {}, dias: {}, concurso: prog.concurso }; salvarProg(); telaInicio(); }
    else { b.dataset.conf = 1; b.textContent = "Toque de novo para confirmar"; }
  };
  document.getElementById("sair").onclick = async () => { clearTimeout(timerSync); await sincronizar(); ["bq_chave", "bq_cache", chaveProg(usuario.id)].forEach(k => localStorage.removeItem(k)); usuario = null; prog = null; chaveAtual = null; QUESTOES = []; telaLogin(); };
}

iniciar();
