// Garden Studio Upgreen: estado, toques e pintura da tela. Cada toque muda so o que foi tocado.
import { criarCena } from './cena.js';
import { D } from './dados.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const brl = v => 'R$ ' + Math.round(v).toLocaleString('pt-BR');
const CHAVE = 'upgreen.gardenstudio.v1';
const PADRAO = ['UG021', 'UG015', 'UG010', 'UG018', 'UG005'];
const LUZ_NOME = { sol: 'sol', meia: 'meia-sombra', sombra: 'sombra' };
const calmo = matchMedia('(prefers-reduced-motion: reduce)').matches;
const largo = matchMedia('(min-width: 960px)');

/* ---------- catalogo ---------- */
const VASOS = {}, PLANTAS = {};
D.familias.forEach(f => f.itens.forEach(it => { VASOS[it.id] = { ...it, fam: f }; }));
D.plantas.forEach(p => { PLANTAS[p.id] = p; });
const nomeVaso = v => /^\d/.test(v.tam) ? `${v.fam.nome}, ${v.tam}` : `${v.fam.nome} ${v.tam}`;
const medida = v => v.c ? `${v.c} × ${v.l} × ${v.a} cm` : `${v.l} × ${v.a} cm`;
const litros = v => v.c ? v.c * v.l * v.a * .8 / 1000 : Math.PI * (v.l / 2) ** 2 * v.a * .6 / 1000;
function kitTam(v) {
  if (/^(PP|P|M|G)$/.test(v.tam)) return v.tam === 'PP' ? 'P' : v.tam;
  const l = litros(v), r = D.regraLitros;
  return l < r.P ? 'P' : l < r.M ? 'M' : l < r.G ? 'G' : 'GG';
}
const mudasPadrao = v => v.c ? Math.max(2, Math.round(v.c / 20)) : v.l < 60 ? 1 : 3;
const cabe = (p, v) => { const o = D.porte[p.porte]; return v.l >= o.bocaMin && v.l <= o.bocaMax; };
const naLuz = p => p.luz.includes(E.luz);

/* ---------- estado ---------- */
const novoSlot = i => ({ vaso: PADRAO[i], acab: 'n', cor: 0, fin: 'f', planta: null, qtd: 1, kit: false });
const inicial = () => ({ n: 1, ativo: 0, slots: [0, 1, 2, 3, 4].map(novoSlot), luz: 'meia', semLuz: false, modoPlanta: 'vasos', avulsas: {}, instalacao: false, tocado: false });
let E = inicial();
let secAtiva = 'inicio', camSel = null, girou = false, ultimoTotal = -1, ultimoResumo = '';

const b36 = (n, t = 2) => n.toString(36).toUpperCase().padStart(t, '0');
const numId = id => parseInt(id.slice(2), 10);
const idNum = n => 'UG' + String(n).padStart(3, '0');
function codigo() {
  const L = { sol: 'S', meia: 'M', sombra: 'O' }[E.luz];
  const partes = ['GS1', L + (E.instalacao ? 1 : 0) + (E.semLuz ? 1 : 0)];
  E.slots.slice(0, E.n).forEach(s => partes.push(b36(numId(s.vaso)) + s.acab.toUpperCase() + s.cor + s.fin.toUpperCase() + (s.planta ? b36(numId(s.planta)) : '00') + s.qtd + (s.kit ? 1 : 0)));
  const av = Object.entries(E.avulsas).filter(([, q]) => q > 0);
  if (av.length) partes.push('A' + av.map(([id, q]) => b36(numId(id)) + q).join(''));
  return partes.join('-');
}
function lerCodigo(txt) {
  const p = String(txt || '').trim().toUpperCase().split('-');
  if (p[0] !== 'GS1' || !/^[SMO][01][01]$/.test(p[1] || '')) return null;
  const e = inicial();
  e.luz = { S: 'sol', M: 'meia', O: 'sombra' }[p[1][0]]; e.instalacao = p[1][1] === '1'; e.semLuz = p[1][2] === '1';
  e.n = 0;
  for (const seg of p.slice(2)) {
    if (seg[0] === 'A' && (seg.length - 1) % 3 === 0 && seg.length > 1 && !/^[0-9A-Z]{2}[NP]/.test(seg)) {
      for (let k = 1; k < seg.length; k += 3) {
        const id = idNum(parseInt(seg.slice(k, k + 2), 36)), q = +seg[k + 2];
        if (!PLANTAS[id] || !(q >= 1 && q <= 9)) return null;
        e.avulsas[id] = q;
      }
      continue;
    }
    const m = /^([0-9A-Z]{2})([NP])([0-5])([FA])([0-9A-Z]{2})([1-9])([01])$/.exec(seg);
    if (!m || e.n >= 5) return null;
    const vaso = idNum(parseInt(m[1], 36)), planta = m[5] === '00' ? null : idNum(parseInt(m[5], 36));
    if (!VASOS[vaso] || (planta && !PLANTAS[planta])) return null;
    e.slots[e.n++] = { vaso, acab: m[2].toLowerCase(), cor: +m[3], fin: m[4].toLowerCase(), planta, qtd: +m[6], kit: m[7] === '1' };
  }
  if (!e.n && !Object.keys(e.avulsas).length) return null;
  if (!e.n) e.modoPlanta = 'avulsas';
  e.tocado = true;
  return e;
}
function salvar() { try { localStorage.setItem(CHAVE, JSON.stringify({ c: codigo(), a: E.ativo, t: E.tocado, m: E.modoPlanta })); } catch (_) { /* sem armazenamento, segue sem salvar */ } }
function carregar() {
  try {
    const g = JSON.parse(localStorage.getItem(CHAVE) || 'null');
    if (!g || !g.t) return;
    const e = lerCodigo(g.c); if (!e) return;
    e.ativo = Math.min(Math.max(0, g.a | 0), Math.max(0, e.n - 1));
    if (e.n && g.m === 'avulsas') e.modoPlanta = 'avulsas';
    E = e;
  } catch (_) { /* dado antigo ou ilegivel: comeca do zero */ }
}

/* ---------- contas ---------- */
const slotsOn = () => E.slots.slice(0, E.n);
const avLista = () => Object.entries(E.avulsas).filter(([, q]) => q > 0).map(([id, q]) => ({ p: PLANTAS[id], q }));
const subSlot = s => VASOS[s.vaso].preco + (s.planta ? PLANTAS[s.planta].preco * s.qtd : 0);
const precoInst = () => (E.instalacao && E.n ? D.instalacao[E.n] : 0);
const total = () => slotsOn().reduce((t, s) => t + subSlot(s), 0) + avLista().reduce((t, a) => t + a.p.preco * a.q, 0) + precoInst();
const acabTxt = s => s.acab === 'p' ? `pintado em ${D.cores[s.cor].nome.toLowerCase()}, ${s.fin === 'a' ? 'acetinado' : 'fosco'}` : 'concreto natural';

/* ---------- cena 3D ---------- */
const palco = $('#palco');
const nada = new Proxy({}, { get: () => () => {} });
const cena = criarCena($('#cena'), { calmo }) || nada;
if (cena === nada) { palco.classList.add('sem-3d'); $('#palco-foto').hidden = false; }
const VITRINE = [['UG028', 'UG039'], ['UG015', 'UG037'], ['UG010', 'UG031']].map(([v, p], i) => ({ chave: 'v' + i, ...forma(VASOS[v]), cor: null, acet: false, planta: PLANTAS[p], qtd: 1, kit: false }));
function forma(v) { return { forma: v.fam.forma, c: v.c, l: v.l, a: v.a }; }
const naVitrine = () => secAtiva === 'inicio' && !E.tocado;
function pintarCena() {
  let lista;
  if (naVitrine()) lista = VITRINE;
  else if (E.n) lista = slotsOn().map((s, i) => ({ chave: 's' + i, ...forma(VASOS[s.vaso]), cor: s.acab === 'p' ? D.cores[s.cor].hex : null, acet: s.fin === 'a', planta: s.planta ? PLANTAS[s.planta] : null, qtd: s.qtd, kit: s.kit }));
  else {
    lista = avLista().slice(0, 5).map(a => ({ chave: 'a' + a.p.id, forma: 'cilindro', c: null, l: 18, a: 16, cor: '#1d1f1e', acet: false, planta: a.p, qtd: 1, kit: false }));
    if (!lista.length) lista = [{ chave: 'a0', forma: 'cilindro', c: null, l: 18, a: 16, cor: '#1d1f1e', acet: false, planta: null, qtd: 1, kit: false }];
  }
  cena.setComposicao(lista, { camadas: D.camadas, ativo: naVitrine() ? 1 : E.n ? E.ativo : 0 });
  cena.setLuz(E.luz, E.semLuz);
  palco.dataset.luz = E.semLuz ? 'sombra' : E.luz;
  // legenda do palco
  let nome, med;
  if (naVitrine()) { nome = 'Composição de exemplo'; med = '3 vasos de concreto com plantas'; }
  else if (E.n) {
    const s = E.slots[E.ativo], v = VASOS[s.vaso];
    nome = (E.n > 1 ? `Vaso ${E.ativo + 1}: ` : '') + nomeVaso(v);
    med = medida(v) + (s.planta ? `, com ${PLANTAS[s.planta].nome}` : '');
    if (cena === nada) $('#palco-foto').src = v.fam.foto;
  } else { const a = avLista(); nome = 'Plantas avulsas'; med = a.length ? `${a.reduce((t, x) => t + x.q, 0)} no pedido` : 'Escolha as plantas na lista'; }
  texto('#palco-nome', nome); texto('#palco-med', med);
  const mostra = (girou || E.tocado) && !naVitrine();
  $('#palco-dica').hidden = mostra; $('#palco-total').hidden = !mostra;
}
cena.aoGirar(() => { if (!girou) { girou = true; pintarCena(); } });
cena.aoEscolher(i => { if (naVitrine() || !E.n || i === E.ativo || i >= E.n) return; E.ativo = i; pintar(); });
function margens() { largo.matches ? cena.setMargem(96, 96) : cena.setMargem(76, 56); }
margens(); largo.addEventListener('change', () => { margens(); observarSecoes(); });

/* ---------- pintura (so atributos e textos) ---------- */
function texto(sel, t) { const el = typeof sel === 'string' ? $(sel) : sel; if (el && el.textContent !== t) el.textContent = t; }
function marcar(grupo, attr, teste) {
  const bs = $$('button', grupo); let idx = -1;
  bs.forEach((b, i) => { const on = teste(b); b.setAttribute(attr, on); if (on) idx = i; });
  if (grupo.classList.contains('seg')) { grupo.style.setProperty('--n', bs.length); grupo.style.setProperty('--i', Math.max(0, idx)); grupo.classList.toggle('sem-escolha', idx < 0); }
}
function abas(grupo) { $$('.aba', grupo).forEach(b => { const i = +b.dataset.slot; b.hidden = i >= E.n; b.setAttribute('aria-selected', i === E.ativo); }); }

function pintarVasos() {
  const s = E.slots[E.ativo], v = VASOS[s.vaso];
  marcar($('#qtd-vasos'), 'aria-checked', b => +b.dataset.n === E.n);
  abas($('#abas-vasos')); $('#abas-vasos').hidden = E.n < 2;
  $$('.fam').forEach(b => b.setAttribute('aria-checked', b.dataset.fam === v.fam.id));
  $$('#tamanhos .chips').forEach(g => { g.hidden = g.dataset.fam !== v.fam.id; });
  $$('#tamanhos .chip').forEach(b => b.setAttribute('aria-checked', b.dataset.vaso === s.vaso));
  marcar($('#acab'), 'aria-checked', b => b.dataset.acab === s.acab);
  $('#pintura').hidden = s.acab !== 'p';
  $$('#cores .amostra').forEach(b => b.setAttribute('aria-checked', +b.dataset.cor === s.cor));
  texto('#cor-nome', D.cores[s.cor].nome);
  marcar($('#fin'), 'aria-checked', b => b.dataset.fin === s.fin);
  texto('#ficha-preco', brl(v.preco)); texto('#ficha-med', medida(v));
  texto('#ficha-estoque', D.estoqueEnc.includes(v.id) ? 'Sob encomenda' : 'Em estoque');
}

function pintarPlantas() {
  marcar($('#luzes'), 'aria-checked', b => b.dataset.luz === E.luz);
  $('#sem-luz').setAttribute('aria-checked', E.semLuz); $('#aviso-luz').hidden = !E.semLuz;
  const modo = E.n ? E.modoPlanta : 'avulsas';
  marcar($('#modo-planta'), 'aria-checked', b => b.dataset.modo === modo);
  $('#bloco-nos-vasos').hidden = modo !== 'vasos';
  const grade = $('#plantas-grade'); grade.dataset.modo = modo;
  const s = E.slots[E.ativo], v = VASOS[s.vaso]; let visiveis = 0;
  abas($('#abas-plantas')); $('#abas-plantas').hidden = E.n < 2;
  $$('.planta', grade).forEach(card => {
    const p = PLANTAS[card.dataset.id], ok = naLuz(p) && (modo === 'avulsas' || cabe(p, v));
    const q = E.avulsas[p.id] || 0, on = modo === 'vasos' ? s.planta === p.id : q > 0;
    card.hidden = !ok; if (ok) visiveis++;
    card.classList.toggle('escolhida', on);
    $('.pl-btn', card).setAttribute('aria-pressed', on);
    texto($('output', card), String(q));
    $('[data-av="-1"]', card).disabled = q < 1; $('[data-av="1"]', card).disabled = q > 8;
  });
  $('#plantas-vazio').hidden = visiveis > 0;
  texto('#filtro-txt', modo === 'vasos'
    ? `${visiveis} de ${D.plantas.length} plantas servem para ${LUZ_NOME[E.luz]} no ${nomeVaso(v)}.`
    : `${visiveis} de ${D.plantas.length} plantas servem para ${LUZ_NOME[E.luz]}.`);
  $('#linha-mudas').hidden = !s.planta; texto('#mudas-n', String(s.qtd));
  $('#mudas-menos').disabled = s.qtd < 2; $('#mudas-mais').disabled = s.qtd > 8;
  $('#sem-planta').disabled = !s.planta;
}

function pintarKit() {
  $$('#kit-linhas .kit-linha').forEach(l => {
    const i = +l.dataset.slot, s = E.slots[i], v = VASOS[s.vaso];
    l.hidden = i >= E.n; texto($('.kit-nome', l), nomeVaso(v)); texto($('.kit-tam', l), 'Kit ' + kitTam(v));
    $('.troca', l).setAttribute('aria-checked', s.kit);
  });
  $('#kit-vazio').hidden = E.n > 0;
  $$('#estrato .camada').forEach(b => b.setAttribute('aria-pressed', b.dataset.cam === camSel));
  const c = D.camadas.find(x => x.id === camSel);
  texto('#camada-desc', c ? c.desc : 'Substrato, drenagem e manta quando indicadas, adubo, acabamento superficial e manual de plantio.');
}

function pintarInst() {
  $('#inst').setAttribute('aria-checked', E.instalacao && E.n > 0); $('#inst').disabled = !E.n;
  texto('#inst-preco', E.n ? `${brl(D.instalacao[E.n])} para ${E.n} ${E.n > 1 ? 'vasos' : 'vaso'}` : 'Disponível para composições com vasos');
  $$('#pilulas .pil').forEach(p => p.classList.toggle('atual', +p.dataset.n === E.n));
}

const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// icones usados so aqui (o build le estes nomes): #i-pencil-simple #i-trash
const ico = n => `<svg class="ic" aria-hidden="true"><use href="#i-${n}"/></svg>`;
function pintarResumo() {
  const itens = slotsOn().map((s, i) => {
    const v = VASOS[s.vaso], p = s.planta && PLANTAS[s.planta];
    return `<article class="item"><h3>Vaso ${i + 1}: ${esc(nomeVaso(v))}</h3><span class="valor">${brl(subSlot(s))}</span>
<p>${medida(v)}, ${esc(acabTxt(s))}${s.acab === 'p' ? ' (pintura a definir)' : ''}. ${p ? `${s.qtd} × ${esc(p.nome)} (${brl(p.preco * s.qtd)})` : 'Sem planta'}${s.kit ? `. Kit de plantio ${kitTam(v)} (preço a definir)` : ''}.</p>
<div class="acoes"><a href="#vasos" data-editar="${i}">${ico('pencil-simple')}Editar</a><button type="button" data-remover="${i}">${ico('trash')}Remover</button></div></article>`;
  });
  const av = avLista();
  if (av.length) itens.push(`<article class="item"><h3>Plantas avulsas</h3><span class="valor">${brl(av.reduce((t, a) => t + a.p.preco * a.q, 0))}</span><p>${av.map(a => `${a.q} × ${esc(a.p.nome)}`).join(', ')}.</p><div class="acoes"><a href="#plantas">${ico('pencil-simple')}Editar</a></div></article>`);
  if (precoInst()) itens.push(`<article class="item"><h3>Instalação</h3><span class="valor">${brl(precoInst())}</span><p>Plantio e posicionamento de ${E.n} ${E.n > 1 ? 'vasos' : 'vaso'} pela equipe Upgreen.</p><div class="acoes"><a href="#instalacao">${ico('pencil-simple')}Editar</a></div></article>`);
  const html = itens.join('') || '<p class="vazio">Seu jardim ainda está vazio. Comece escolhendo um vaso ou uma planta.</p>';
  if (html !== ultimoResumo) { ultimoResumo = html; $('#resumo-lista').innerHTML = html; }
  const t = total();
  texto('#total', brl(t)); texto('#palco-valor', brl(t));
  if (ultimoTotal >= 0 && t !== ultimoTotal && !calmo) { const el = $('#palco-total'); el.classList.remove('pulsa'); void el.offsetWidth; el.classList.add('pulsa'); }
  ultimoTotal = t;
  const cod = codigo(); texto('#codigo', cod);
  $('#zap').href = `https://wa.me/${D.contato.whats}?text=${encodeURIComponent(mensagem(cod, t))}`;
}
function mensagem(cod, t) {
  // texto que chega no WhatsApp da loja: blocos separados por linha em branco, titulos em *negrito*
  const B = [['*PEDIDO GARDEN STUDIO*', 'Olá, Upgreen! Montei meu jardim e quero fechar com vocês.'], [`*Código do jardim:* ${cod}`]];
  slotsOn().forEach((s, i) => {
    const v = VASOS[s.vaso], p = s.planta && PLANTAS[s.planta];
    const b = [`*VASO ${i + 1}: ${nomeVaso(v)}*`, `Medidas: ${medida(v)}`, `Acabamento: ${acabTxt(s)}${s.acab === 'p' ? ' (valor da pintura a definir)' : ''}`, `Vaso: ${brl(v.preco)}`];
    b.push(p ? `Planta: ${s.qtd} x ${p.nome} (${brl(p.preco * s.qtd)})` : 'Planta: sem planta');
    if (s.kit) b.push(`Kit de plantio: tamanho ${kitTam(v)} (preço a definir)`);
    b.push(`Subtotal: ${brl(subSlot(s))}`);
    B.push(b);
  });
  const av = avLista();
  if (av.length) B.push(['*PLANTAS AVULSAS*', ...av.map(a => `${a.q} x ${a.p.nome} (${brl(a.p.preco * a.q)})`), `Subtotal: ${brl(av.reduce((x, a) => x + a.p.preco * a.q, 0))}`]);
  B.push(['*AMBIENTE*', `Luz: ${LUZ_NOME[E.luz]}${E.semLuz ? ', sem luz natural' : ''}`]);
  B.push(['*INSTALAÇÃO*', precoInst() ? `Sim, ${E.n} ${E.n > 1 ? 'vasos' : 'vaso'}: ${brl(precoInst())}` : 'Não incluída']);
  B.push([`*TOTAL ESTIMADO: ${brl(t)}*`, '_Sem frete, kits e pintura, que a Upgreen confirma._']);
  return B.map(b => b.join('\n')).join('\n\n');
}

// o que foi tocado fica parado na tela: se algo acima muda de altura, a rolagem compensa na hora
let ancoras = [];
document.addEventListener('click', e => { ancoras = []; let el = e.target; while (el && el.nodeType === 1 && ancoras.length < 7 && el !== document.body) { ancoras.push([el, el.getBoundingClientRect().top]); el = el.parentElement; } }, true);
function firmar() { for (const [el, y] of ancoras) { if (!el.isConnected || !el.getClientRects().length) continue; const d = el.getBoundingClientRect().top - y; if (Math.abs(d) > 1) window.scrollBy({ top: d, behavior: 'instant' }); break; } ancoras = []; }
function pintar() { pintarVasos(); pintarPlantas(); pintarKit(); pintarInst(); pintarResumo(); pintarCena(); salvar(); firmar(); }
function tocar() { E.tocado = true; if (!E.n) { E.n = 1; E.ativo = 0; E.modoPlanta = 'vasos'; } }

/* ---------- toques ---------- */
const alvo = (e, sel) => e.target.closest(sel);
$('#cores').innerHTML = D.cores.map((c, i) => `<button type="button" class="amostra" role="radio" aria-checked="false" aria-label="${esc(c.nome)}" data-cor="${i}" id="cor-${c.id}" style="--c:${c.hex}"></button>`).join('');
$('#r-cor').insertAdjacentHTML('beforeend', ' <span id="cor-nome"></span>');

$('#qtd-vasos').addEventListener('click', e => { const b = alvo(e, 'button'); if (!b) return; const n = +b.dataset.n, antes = E.n; E.tocado = true; E.n = n; if (!antes) E.modoPlanta = 'vasos'; E.ativo = n > antes ? n - 1 : Math.min(E.ativo, n - 1); pintar(); if (n > antes) cena.saltar(n - 1); });
for (const id of ['#abas-vasos', '#abas-plantas']) $(id).addEventListener('click', e => { const b = alvo(e, '.aba'); if (!b) return; E.ativo = +b.dataset.slot; pintar(); cena.saltar(E.ativo); });
function trocarVaso(id) { tocar(); const s = E.slots[E.ativo]; s.vaso = id; const v = VASOS[id]; if (s.planta && !cabe(PLANTAS[s.planta], v)) s.planta = null; if (s.planta) s.qtd = Math.min(s.qtd, 9); pintar(); }
$('#familias').addEventListener('click', e => { const b = alvo(e, '.fam'); if (!b) return; const f = D.familias.find(x => x.id === b.dataset.fam), atual = VASOS[E.slots[E.ativo].vaso]; if (f.id === atual.fam.id && E.n) return; trocarVaso((f.itens.find(i => i.tam === atual.tam) || f.itens[Math.min(1, f.itens.length - 1)]).id); });
$('#tamanhos').addEventListener('click', e => { const b = alvo(e, '.chip'); if (b) trocarVaso(b.dataset.vaso); });
$('#acab').addEventListener('click', e => { const b = alvo(e, 'button'); if (!b) return; tocar(); E.slots[E.ativo].acab = b.dataset.acab; pintar(); });
$('#cores').addEventListener('click', e => { const b = alvo(e, '.amostra'); if (!b) return; tocar(); E.slots[E.ativo].cor = +b.dataset.cor; pintar(); });
$('#fin').addEventListener('click', e => { const b = alvo(e, 'button'); if (!b) return; tocar(); E.slots[E.ativo].fin = b.dataset.fin; pintar(); });

$('#luzes').addEventListener('click', e => { const b = alvo(e, '.luz'); if (!b) return; E.tocado = true; E.luz = b.dataset.luz; pintar(); });
$('#sem-luz').addEventListener('click', () => { E.tocado = true; E.semLuz = !E.semLuz; pintar(); });
$('#modo-planta').addEventListener('click', e => { const b = alvo(e, 'button'); if (!b) return; E.tocado = true; E.modoPlanta = b.dataset.modo; if (E.modoPlanta === 'vasos' && !E.n) { E.n = 1; E.ativo = 0; } pintar(); });
$('#plantas-grade').addEventListener('click', e => {
  const card = alvo(e, '.planta'); if (!card) return; const id = card.dataset.id, mm = alvo(e, '.mm');
  E.tocado = true;
  if (mm) { E.avulsas[id] = Math.min(9, Math.max(0, (E.avulsas[id] || 0) + +mm.dataset.av)); if (!E.avulsas[id]) delete E.avulsas[id]; }
  else if (!alvo(e, '.pl-btn')) return;
  else if (E.n && E.modoPlanta === 'vasos') { const s = E.slots[E.ativo]; if (s.planta === id) s.planta = null; else { s.planta = id; s.qtd = mudasPadrao(VASOS[s.vaso]); } }
  else if (E.avulsas[id]) delete E.avulsas[id]; else E.avulsas[id] = 1;
  pintar();
});
$('#sem-planta').addEventListener('click', () => { E.slots[E.ativo].planta = null; pintar(); });
$('#mudas-menos').addEventListener('click', () => { const s = E.slots[E.ativo]; s.qtd = Math.max(1, s.qtd - 1); pintar(); });
$('#mudas-mais').addEventListener('click', () => { const s = E.slots[E.ativo]; s.qtd = Math.min(9, s.qtd + 1); pintar(); });
$('#sugerir').addEventListener('click', () => {
  E.tocado = true; const usadas = new Set();
  slotsOn().forEach(s => {
    const v = VASOS[s.vaso], quer = v.a >= 70 ? 'G' : v.a >= 45 ? 'M' : 'P';
    const c = D.plantas.filter(p => naLuz(p) && cabe(p, v)).sort((a, b) => (usadas.has(a.id) - usadas.has(b.id)) || ((a.porte !== quer) - (b.porte !== quer)) || (b.preco - a.preco));
    if (c[0]) { s.planta = c[0].id; s.qtd = mudasPadrao(v); usadas.add(c[0].id); }
  });
  pintar(); cena.saltar();
});

$('#estrato').addEventListener('click', e => { const b = alvo(e, '.camada'); if (!b) return; camSel = camSel === b.dataset.cam ? null : b.dataset.cam; cena.setCamada(camSel); pintarKit(); });
$('#kit-linhas').addEventListener('click', e => { const b = alvo(e, '.troca'); if (!b) return; const i = +b.closest('.kit-linha').dataset.slot; E.tocado = true; E.slots[i].kit = !E.slots[i].kit; E.ativo = i; pintar(); cena.reiniciarKit(); });
$('#kit-todos').addEventListener('click', () => { E.tocado = true; slotsOn().forEach(s => { s.kit = true; }); pintar(); cena.reiniciarKit(); });
$('#kit-nenhum').addEventListener('click', () => { slotsOn().forEach(s => { s.kit = false; }); pintar(); });
$('#inst').addEventListener('click', () => { if (!E.n) return; E.tocado = true; E.instalacao = !E.instalacao; pintar(); if (E.instalacao) cena.saltar(); });

$('#resumo-lista').addEventListener('click', e => {
  const ed = alvo(e, '[data-editar]'), rm = alvo(e, '[data-remover]');
  if (ed) { E.ativo = +ed.dataset.editar; pintar(); return; }
  if (!rm) return;
  E.slots.splice(+rm.dataset.remover, 1); E.slots.push(novoSlot(4)); E.n--; E.ativo = Math.min(E.ativo, Math.max(0, E.n - 1));
  if (!E.n) E.instalacao = false;
  pintar(); $('#t-resumo').focus({ preventScroll: true });
});
function aviso(sel, t, erro) { const el = $(sel); el.textContent = t; el.classList.toggle('erro', !!erro); clearTimeout(el._t); el._t = setTimeout(() => { el.textContent = ''; }, 5000); }
$('#copiar').addEventListener('click', () => {
  const c = codigo(), falha = () => aviso('#copiar-msg', 'Não deu para copiar. Toque e segure o código para copiar.', true);
  if (!navigator.clipboard) return falha();
  navigator.clipboard.writeText(c).then(() => aviso('#copiar-msg', 'Código copiado. Guarde para retomar depois.'), falha);
});
function retomar() {
  const e = lerCodigo($('#retomar-in').value);
  if (!e) return aviso('#retomar-msg', 'Esse código não é válido. Confira e tente de novo.', true);
  E = e; camSel = null; cena.setCamada(null); pintar(); cena.saltar(); $('#retomar-in').value = '';
  aviso('#retomar-msg', 'Jardim carregado. Role para cima para ver.');
}
$('#retomar-btn').addEventListener('click', retomar);
$('#retomar-in').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); retomar(); } });
let armado = 0;
$('#recomecar').addEventListener('click', e => {
  const rot = $('span', e.currentTarget);
  if (Date.now() - armado > 4000) { armado = Date.now(); rot.textContent = 'Toque de novo para apagar tudo'; setTimeout(() => { if (armado) { armado = 0; rot.textContent = 'Começar de novo'; } }, 4000); return; }
  armado = 0; rot.textContent = 'Começar de novo'; E = inicial(); camSel = null; cena.setCamada(null); pintar(); ir('inicio');
});

/* ---------- navegacao ---------- */
function ir(id) { const el = document.getElementById(id); if (el) el.scrollIntoView({ behavior: calmo ? 'auto' : 'smooth', block: 'start' }); }
document.addEventListener('click', e => {
  const a = alvo(e, 'a[href^="#"]'); if (!a) return;
  const id = a.getAttribute('href').slice(1); if (!document.getElementById(id)) return;
  e.preventDefault();
  if (a.id === 'cta-montar' || a.id === 'cta-vasos') { E.tocado = true; if (!E.n) { E.n = 1; E.modoPlanta = 'vasos'; } pintar(); }
  if (a.id === 'cta-plantas') { if (!E.tocado) E.n = 0; E.tocado = true; E.modoPlanta = 'avulsas'; pintar(); }
  ir(id);
  if (a.classList.contains('pular')) $('#conteudo').focus?.();
});

const menu = $('#menu'), ORDEM = ['inicio', 'vasos', 'plantas', 'kit', 'instalacao', 'resumo'];
function ativar(id) {
  if (id === secAtiva) return; secAtiva = id;
  $$('.menu-item', menu).forEach(a => { a.dataset.sec === id ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'); });
  menu.style.setProperty('--prog', ORDEM.indexOf(id) / 5);
  palco.dataset.modo = id; cena.setModo(id); pintarCena();
}
let obs;
function observarSecoes() {
  obs?.disconnect();
  obs = new IntersectionObserver(es => { es.forEach(x => { if (x.isIntersecting) ativar(x.target.id); }); }, { rootMargin: largo.matches ? '-40% 0px -59% 0px' : '-62% 0px -37% 0px' });
  $$('.sec[data-sec]').forEach(s => obs.observe(s));
}

/* ---------- entradas ---------- */
$$('.tit').forEach(t => { let i = 0; t.innerHTML = t.textContent.trim().split(/\s+/).map(w => `<span class="w" style="--i:${i++}">${esc(w)}</span>`).join(' '); });
const entra = new IntersectionObserver(es => { es.forEach(x => { if (x.isIntersecting) { x.target.classList.add('visto'); entra.unobserve(x.target); } }); }, { rootMargin: '0px 0px -8% 0px' });
$$('[data-ent], .tit').forEach(el => entra.observe(el));

/* ---------- inicio ---------- */
carregar();
pintar();
observarSecoes();
