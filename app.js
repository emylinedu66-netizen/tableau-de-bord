'use strict';
/* =====================================================================
   Mon tableau de bord — application 100 % locale.
   Les données restent sur l'appareil (localStorage + sauvegarde fichier).
   Aucune requête réseau, aucune bibliothèque externe.
   ===================================================================== */

/* ---------- Utilitaires ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = (n) => String(n).padStart(2, '0');
const isoOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const isIso = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
const parseIso = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const todayIso = () => isoOf(new Date());
const addDays = (s, n) => { const d = parseIso(s); d.setDate(d.getDate() + n); return isoOf(d); };
const diffDays = (a, b) => Math.round((parseIso(b) - parseIso(a)) / 864e5); // b − a, en jours
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const MOIS_C = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const JOURS_C = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
const JOURS_L = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const fmtShort = (s) => { const d = parseIso(s); return `${d.getDate()} ${MOIS_C[d.getMonth()]}`; };
const fmtShortY = (s) => { const d = parseIso(s); return `${d.getDate()} ${MOIS_C[d.getMonth()]} ${d.getFullYear()}`; };
const fmtLong = (s) => { const d = parseIso(s); return `${JOURS[d.getDay()]} ${d.getDate()} ${MOIS[d.getMonth()]}`; };
const fmtFr = (s) => { const d = parseIso(s); return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`; };
const fmtTime = (ms) => { const d = new Date(ms); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };

const STATUTS = {
  a_faire: { l: 'À faire', c: 'blue' },
  attente: { l: 'En attente', c: 'yellow' },
  relancer: { l: 'À relancer', c: 'orange' },
  decaler: { l: 'À décaler', c: '' },
  apres_guide: { l: 'Après sortie du guide EI', c: 'green' }
};
const PRIOS = { important: 'Important', normal: 'Normal', bonus: 'Bonus' };
const PRIO_RANK = { important: 0, normal: 1, bonus: 2 };

const MOTTOS = [
  'Une chose après l’autre. Vous avez déjà fait le plus dur : commencer.',
  'Ce que vous tenez aujourd’hui, vous n’aurez pas à le porter demain.',
  'Petit pas, grande constance. 🌼',
  'Pas tout, pas parfait : juste ce qui compte aujourd’hui.',
  'Vous êtes la personne qui fait avancer les choses. Allez-y.',
  'Concentrée sur l’essentiel, le reste attendra.',
  'Chaque case cochée, c’est une tension en moins.',
  'Aujourd’hui, on avance — même doucement, ça compte.',
  'Ce qui n’est pas votre tension n’est pas votre charge. 😉',
  'Respirez, priorisez, cochez.'
];
const BRAVO = ['Journée tenue ! 🌼', 'Bravo, contrat rempli ! ✨', 'Tout est coché. Vous pouvez être fière. 🧡', 'Mission accomplie ! ☀️'];

/* ---------- État & stockage ---------- */
const KEY = 'tableau-de-bord:etat';
const META_KEY = 'tableau-de-bord:meta';
let state;
let meta;
let currentDay = todayIso();
const ui = { view: 'jour', q: '', fEtab: '', fStatut: '', showDone: false, showHidden: false, year: new Date().getFullYear(), selDay: null };

function defaultState() {
  return {
    version: 1,
    etabs: [{ id: 'asso', nom: 'Association', dept: '', note: '' }],
    tasks: [], habits: [], goals: [], jalons: [],
    agenda: { events: [], fileName: '', importedAt: '' },
    settings: { createdAt: todayIso() }
  };
}
function normTask(t) {
  return Object.assign({
    id: uid(), titre: '', etab: 'asso', prio: 'normal', statut: 'a_faire', personne: '', echeance: '',
    jour: '', reports: 0, star: false, verifier: false, note: '', done: false, doneDate: '', cache: false,
    createdAt: todayIso()
  }, t);
}
function normalize(s) {
  const d = defaultState();
  s = Object.assign(d, s && typeof s === 'object' ? s : {});
  ['etabs', 'tasks', 'habits', 'goals', 'jalons'].forEach((k) => { if (!Array.isArray(s[k])) s[k] = []; });
  s.agenda = Object.assign({ events: [], fileName: '', importedAt: '' }, s.agenda || {});
  if (!Array.isArray(s.agenda.events)) s.agenda.events = [];
  s.settings = Object.assign({ createdAt: todayIso() }, s.settings || {});
  if (!s.etabs.some((e) => e.id === 'asso')) s.etabs.push({ id: 'asso', nom: 'Association', dept: '', note: '' });
  s.tasks = s.tasks.map(normTask);
  s.habits = s.habits.map((h) => Object.assign({ id: uid(), nom: '', jours: [1, 2, 3, 4, 5], log: {}, createdAt: todayIso() }, h));
  s.goals = s.goals.map((g) => Object.assign({ id: uid(), titre: '', etab: '', type: 'etapes', etapes: [], actuel: 0, cible: 100, unite: '', echeance: '', star: false, done: false, doneDate: '', note: '', createdAt: todayIso() }, g));
  return s;
}
function load() {
  const raw = localStorage.getItem(KEY);
  try {
    state = normalize(raw ? JSON.parse(raw) : null);
  } catch (e) {
    // Données illisibles : on les met de côté au lieu de les écraser
    localStorage.setItem(KEY + ':illisible:' + Date.now(), raw);
    state = defaultState();
  }
  try { meta = JSON.parse(localStorage.getItem(META_KEY)) || {}; } catch { meta = {}; }
}
function saveMeta() { try { localStorage.setItem(META_KEY, JSON.stringify(meta)); } catch { /* rien */ } }
let saveFlashTimer;
function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    const el = $('#save-status');
    el.textContent = '✓ Enregistré';
    el.classList.add('show');
    clearTimeout(saveFlashTimer);
    saveFlashTimer = setTimeout(() => el.classList.remove('show'), 1200);
  } catch (e) {
    toast('⚠️ Enregistrement impossible : ' + e.message);
  }
  scheduleBackup();
}

/* Report automatique : les tâches du jour non faites passent au lendemain */
function rollover() {
  const t = todayIso();
  let changed = false;
  for (const task of state.tasks) {
    if (!task.done && !task.cache && isIso(task.jour) && task.jour < t) {
      task.jour = t;
      task.reports = (task.reports || 0) + 1;
      changed = true;
    }
  }
  currentDay = t;
  if (changed) save();
}

/* ---------- Helpers métier ---------- */
const etabById = (id) => state.etabs.find((e) => e.id === id);
const etabName = (id) => (etabById(id) || {}).nom || 'Sans établissement';
function etabOrder() {
  const others = state.etabs.filter((e) => e.id !== 'asso');
  return [...others, ...state.etabs.filter((e) => e.id === 'asso')];
}
function bucketOf(date) {
  const d = diffDays(todayIso(), date);
  if (d < 0) return 'retard';
  if (d === 0) return 'auj';
  if (d <= 7) return 'semaine';
  if (d <= 31) return 'bientot';
  return 'plus_tard';
}
function dueLabel(date) {
  const d = diffDays(todayIso(), date);
  if (d < 0) return `En retard · ${fmtShort(date)}`;
  if (d === 0) return 'Aujourd’hui';
  if (d === 1) return 'Demain';
  if (d <= 6) return `${JOURS_C[parseIso(date).getDay()]} ${fmtShort(date)}`;
  return parseIso(date).getFullYear() === new Date().getFullYear() ? fmtShort(date) : fmtShortY(date);
}
function dueChip(date) {
  if (!isIso(date)) return '';
  const b = bucketOf(date);
  const c = { retard: 'red', auj: 'orange', semaine: 'yellow', bientot: 'blue', plus_tard: 'outline' }[b];
  return `<span class="chip ${c}" title="Échéance : ${fmtFr(date)}">⏰ ${esc(dueLabel(date))}</span>`;
}
function sortTasks(a, b) {
  if (a.done !== b.done) return a.done ? 1 : -1;
  const pa = PRIO_RANK[a.prio] ?? 1, pb = PRIO_RANK[b.prio] ?? 1;
  if (pa !== pb) return pa - pb;
  const ea = a.echeance || '9999', eb = b.echeance || '9999';
  if (ea !== eb) return ea < eb ? -1 : 1;
  return a.titre.localeCompare(b.titre, 'fr');
}
function goalPct(g) {
  if (g.type === 'chiffre') {
    const c = Number(g.cible) || 0;
    return c <= 0 ? 0 : Math.max(0, Math.min(100, Math.round((Number(g.actuel) || 0) / c * 100)));
  }
  if (!g.etapes.length) return 0;
  return Math.round(g.etapes.filter((e) => e.done).length / g.etapes.length * 100);
}
function updateGoalDone(g) {
  const full = goalPct(g) >= 100 && (g.type === 'chiffre' || g.etapes.length > 0);
  if (full && !g.done) { g.done = true; g.doneDate = todayIso(); toast(`🏁 Objectif atteint : ${g.titre} !${g.star ? ' Ajouté au rapport ⭐' : ''}`); }
  if (!full && g.done) { g.done = false; g.doneDate = ''; }
}
const isScheduled = (h, iso) => h.jours.includes(parseIso(iso).getDay());
function streak(h) {
  let d = todayIso();
  if (isScheduled(h, d) && !h.log[d]) d = addDays(d, -1);
  let n = 0;
  const start = h.createdAt && h.createdAt < d ? h.createdAt : d;
  for (let i = 0; i < 1500 && d >= addDays(start, -400); i++) {
    if (isScheduled(h, d)) { if (h.log[d]) n++; else break; }
    d = addDays(d, -1);
  }
  return n;
}

/* ---------- Toast ---------- */
let toastTimer;
function toast(msg, undo) {
  const el = $('#toast');
  el.innerHTML = `<span>${esc(msg)}</span>${undo ? '<button type="button" id="toast-undo">Annuler</button>' : ''}`;
  el.classList.add('show');
  if (undo) $('#toast-undo').onclick = () => { undo(); el.classList.remove('show'); };
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), undo ? 6000 : 3200);
}

/* ---------- Navigation ---------- */
const VIEWS = [
  ['jour', 'Aujourd’hui', '☀️'], ['taches', 'Tâches', '✅'], ['habitudes', 'Habitudes', '🔁'],
  ['objectifs', 'Objectifs', '🏁'], ['agenda', 'Agenda', '📅'], ['annee', 'Mon année', '🌼'],
  ['rapport', 'Rapport', '⭐'], ['reglages', 'Réglages', '⚙️']
];
function renderNav() {
  $('#nav').innerHTML = `<div class="brand"><img src="${window.ICONE || 'icons/icon.svg'}" alt="">Mon tableau</div>` +
    VIEWS.map(([id, l, i]) => `<button type="button" data-act="go" data-view="${id}" ${ui.view === id ? 'aria-current="page"' : ''}><span class="ico" aria-hidden="true">${i}</span><span>${l}</span></button>`).join('');
}
function go(view) {
  ui.view = view;
  if (location.hash !== '#' + view) history.replaceState(null, '', '#' + view);
  render();
  window.scrollTo(0, 0);
}
function render() {
  renderNav();
  const fn = { jour: viewJour, taches: viewTaches, habitudes: viewHabitudes, objectifs: viewObjectifs, agenda: viewAgenda, annee: viewAnnee, rapport: viewRapport, reglages: viewReglages }[ui.view] || viewJour;
  $('#main').innerHTML = fn();
  if (ui.view === 'taches') renderTaskList();
}

/* ---------- Ligne de tâche ---------- */
function taskRow(t, opts = {}) {
  const st = STATUTS[t.statut] || STATUTS.a_faire;
  const today = todayIso();
  const chips = [];
  if (opts.showEtab) chips.push(`<span class="chip outline">${esc(etabName(t.etab))}</span>`);
  if (t.statut !== 'a_faire') chips.push(`<span class="chip ${st.c}">${esc(st.l)}${t.personne && (t.statut === 'attente' || t.statut === 'relancer') ? ' · ' + esc(t.personne) : ''}</span>`);
  if (!t.done) chips.push(dueChip(t.echeance));
  if (t.done && t.doneDate) chips.push(`<span class="chip green">✓ ${esc(fmtShortY(t.doneDate))}</span>`);
  if (t.jour === today && !opts.inCommit && !t.done) chips.push('<span class="chip ink">📌 Aujourd’hui</span>');
  if (t.reports > 0 && t.jour === today && !t.done) chips.push(`<span class="chip yellow" title="Reportée automatiquement">↻ reportée${t.reports > 1 ? ' ×' + t.reports : ''}</span>`);
  if (t.verifier) chips.push('<span class="chip red">⚠️ À vérifier</span>');
  if (t.prio !== 'normal') chips.push(`<span class="chip ${t.prio === 'important' ? 'orange' : 'green'}">${PRIOS[t.prio]}</span>`);
  const engaged = t.jour === today;
  return `<li class="item prio-${esc(t.prio)}${t.done ? ' done' : ''}" data-id="${esc(t.id)}">
    <button type="button" class="check" data-act="toggle-task" data-id="${esc(t.id)}" aria-pressed="${t.done}" aria-label="${t.done ? 'Marquer comme non faite' : 'Marquer comme faite'} : ${esc(t.titre)}"></button>
    <div class="body">
      <div class="title">${t.star ? '⭐ ' : ''}${esc(t.titre)}</div>
      ${chips.filter(Boolean).length ? `<div class="meta">${chips.join('')}</div>` : ''}
      ${t.note && !opts.compact ? `<div class="note">${esc(t.note)}</div>` : ''}
    </div>
    <div class="row-actions">
      ${t.done || t.cache ? '' : `<button type="button" class="icon-btn${engaged ? ' on' : ''}" data-act="engage" data-id="${esc(t.id)}" title="${engaged ? 'Retirer de mon engagement du jour' : 'Je m’engage à la faire aujourd’hui'}" aria-label="${engaged ? 'Retirer d’aujourd’hui' : 'Faire aujourd’hui'}">📌</button>`}
      <button type="button" class="icon-btn${t.star ? ' on' : ''}" data-act="star" data-id="${esc(t.id)}" title="${t.star ? 'Retirer du rapport' : 'Garder pour mon rapport d’activité'}" aria-label="Étoile rapport">${t.star ? '★' : '☆'}</button>
      <button type="button" class="icon-btn" data-act="edit-task" data-id="${esc(t.id)}" title="Modifier" aria-label="Modifier">✎</button>
      ${t.cache ? `<button type="button" class="tension" data-act="unhide" data-id="${esc(t.id)}">Remettre</button>` : (t.done ? '' : `<button type="button" class="tension" data-act="hide" data-id="${esc(t.id)}" title="Cette tâche n’est pas pour moi : je la retire">Pas ma tension</button>`)}
    </div>
  </li>`;
}

/* ---------- Vue : Aujourd'hui ---------- */
function banners() {
  const out = [];
  if (!state.tasks.length && !meta.importDismissed) {
    out.push(`<div class="banner"><div class="txt"><strong>Bienvenue ! 🌼</strong> Pour démarrer avec vos tâches et établissements, importez votre fichier <em>donnees-initiales.json</em>.</div>
      <button type="button" class="btn primary sm" data-act="import-json">Importer mes données</button>
      <button type="button" class="btn ghost sm" data-act="dismiss-import">Commencer vide</button></div>`);
  }
  if (backup.status === 'prompt') {
    out.push(`<div class="banner warn"><div class="txt">💾 La sauvegarde automatique dans votre dossier attend votre accord (Windows le redemande parfois au démarrage).</div>
      <button type="button" class="btn yellow sm" data-act="backup-reactivate">Réactiver</button></div>`);
  } else if (false && backup.status === 'none' && !meta.backupSetupDismissed) {
    out.push(`<div class="banner"><div class="txt">💾 Choisissez un dossier sur votre ordinateur pour que l’appli y garde automatiquement une copie de sauvegarde.</div>
      <button type="button" class="btn blue sm" data-act="backup-choose">Choisir le dossier</button>
      <button type="button" class="btn ghost sm" data-act="dismiss-backup-setup">Plus tard</button></div>`);
  }
  const since = meta.lastDownload ? meta.lastDownload.slice(0, 10) : (meta.firstUse || todayIso());
  const last = diffDays(since, todayIso());
  if (state.tasks.length && last >= 7) {
    out.push(`<div class="banner warn"><div class="txt">📦 Petit rappel de la semaine : faites une copie de sauvegarde${meta.lastDownload ? ` (la dernière date du ${fmtShortY(meta.lastDownload.slice(0, 10))})` : ''}.</div>
      <button type="button" class="btn yellow sm" data-act="download-backup">Faire une copie de sauvegarde</button></div>`);
  }
  return out.join('');
}

function viewJour() {
  const t = todayIso();
  const now = new Date();
  const hello = now.getHours() < 12 ? 'Bonjour' : now.getHours() < 18 ? 'Bon après-midi' : 'Bonsoir';
  const motto = MOTTOS[(parseIso(t) / 864e5 | 0) % MOTTOS.length];
  const commit = state.tasks.filter((x) => !x.cache && x.jour === t).sort(sortTasks);
  const nDone = commit.filter((x) => x.done).length;
  const pct = commit.length ? Math.round(nDone / commit.length * 100) : 0;
  const allDone = commit.length > 0 && nDone === commit.length;
  const relances = state.tasks.filter((x) => !x.done && !x.cache && x.statut === 'relancer');
  const habitsToday = state.habits.filter((h) => isScheduled(h, t));

  return `
  <header class="page-head hero">
    <div>
      <h1>${hello} ! <span>${esc(cap(fmtLong(t)))}</span></h1>
      <p class="motto muted">${esc(motto)}</p>
    </div>
  </header>
  ${banners()}
  <div class="grid">
    <section class="card accent-orange col-7" aria-labelledby="h-commit">
      <div class="card-head"><h2 id="h-commit">📌 Mon engagement du jour</h2>
        <button type="button" class="btn sm" data-act="pick-tasks">Choisir dans mes tâches</button></div>
      ${commit.length ? `<div class="commit-top"><div class="progress" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100" aria-label="Avancement du jour"><div style="width:${pct}%"></div></div><span class="count">${nDone}/${commit.length}</span></div>` : ''}
      ${allDone ? `<div class="celebrate"><span class="big">🌼</span>${esc(BRAVO[(parseIso(t) / 864e5 | 0) % BRAVO.length])}</div>` : ''}
      ${commit.length ? `<ul class="list">${commit.map((x) => taskRow(x, { showEtab: true, inCommit: true, compact: true })).join('')}</ul>`
        : '<p class="empty">Qu’est-ce que vous vous engagez à tenir aujourd’hui ? Choisissez dans vos tâches (📌) ou ajoutez-en une.</p>'}
      <form class="add-row" data-form="quick-task">
        <input type="text" name="titre" placeholder="Nouvelle tâche pour aujourd’hui…" aria-label="Nouvelle tâche pour aujourd’hui" required>
        <select name="etab" aria-label="Établissement">${etabOptions('asso')}</select>
        <button class="btn primary" type="submit">Ajouter</button>
      </form>
    </section>

    <section class="card accent-yellow col-5" aria-labelledby="h-due">
      <div class="card-head"><h2 id="h-due">⏰ Échéances</h2></div>
      ${deadlinesHtml()}
    </section>

    <section class="card accent-green col-6" aria-labelledby="h-hab">
      <div class="card-head"><h2 id="h-hab">🔁 Mes habitudes</h2><button type="button" class="btn ghost sm" data-act="go" data-view="habitudes">Gérer</button></div>
      ${habitsToday.length ? `<ul class="list">${habitsToday.map((h) => {
        const on = !!h.log[t]; const s = streak(h);
        return `<li class="habit"><button type="button" class="check square" data-act="habit-toggle" data-id="${esc(h.id)}" data-d="${t}" aria-pressed="${on}" aria-label="${esc(h.nom)}"></button>
          <span class="name">${esc(h.nom)}</span><span class="streak" title="Série de jours tenus">${s ? '🔥 ' + s : ''}</span></li>`;
      }).join('')}</ul>` : `<p class="empty">${state.habits.length ? 'Pas d’habitude prévue aujourd’hui. Profitez-en !' : 'Aucune habitude pour l’instant.'}</p>`}
      ${!state.habits.length ? '<button type="button" class="btn sm green" data-act="new-habit">＋ Créer une habitude</button>' : ''}
    </section>

    <section class="card accent-blue col-6" aria-labelledby="h-ag">
      <div class="card-head"><h2 id="h-ag">📅 Agenda du jour</h2><button type="button" class="btn ghost sm" data-act="go" data-view="agenda">Semaine</button></div>
      ${agendaDayHtml(t, true)}
    </section>

    ${relances.length ? `<section class="card col-12" aria-labelledby="h-rel">
      <div class="card-head"><h2 id="h-rel">📣 À relancer</h2></div>
      <ul class="list">${relances.sort(sortTasks).map((x) => taskRow(x, { showEtab: true, compact: true })).join('')}</ul>
    </section>` : ''}
  </div>`;
}

function deadlinesHtml() {
  const t = todayIso();
  const lim = addDays(t, 31);
  const items = [];
  for (const x of state.tasks) {
    if (!x.done && !x.cache && isIso(x.echeance) && x.echeance <= lim) items.push({ date: x.echeance, titre: x.titre, etab: x.etab, kind: 'task', id: x.id, prio: x.prio });
  }
  for (const g of state.goals) {
    if (!g.done && isIso(g.echeance) && g.echeance <= lim) items.push({ date: g.echeance, titre: '🏁 ' + g.titre, etab: g.etab, kind: 'goal' });
  }
  for (const j of state.jalons) {
    if (isIso(j.date) && j.date >= t && j.date <= lim) items.push({ date: j.date, titre: '🏛️ ' + j.titre, etab: j.etab, kind: 'jalon', label: j.label });
  }
  items.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (PRIO_RANK[a.prio] ?? 1) - (PRIO_RANK[b.prio] ?? 1)));
  const groups = { retard: 'En retard', auj: 'Aujourd’hui', semaine: 'Cette semaine', bientot: 'Dans le mois' };
  let html = '';
  for (const [k, label] of Object.entries(groups)) {
    const list = items.filter((i) => bucketOf(i.date) === k);
    if (!list.length) continue;
    const limit = k === 'bientot' && !ui.allDue ? 5 : Infinity;
    const extra = list.length - Math.min(limit, list.length);
    html += `<div class="bucket ${k}"><p class="bucket-title">${label} (${list.length})</p>${list.slice(0, limit).map((i) => `
      <div class="deadline"><span class="when">${i.label ? `<span class="chip outline">${esc(i.label)}</span>` : dueChip(i.date)}</span>
      <span class="what">${i.kind === 'task' ? `<a href="#" data-act="edit-task" data-id="${esc(i.id)}">${esc(i.titre)}</a>` : esc(i.titre)}<br><span class="where">${esc(etabName(i.etab))}</span></span></div>`).join('')}
      ${extra > 0 ? `<button type="button" class="btn ghost sm more-btn" data-act="all-due">Voir les ${extra} autres</button>` : (k === 'bientot' && ui.allDue && list.length > 5 ? '<button type="button" class="btn ghost sm more-btn" data-act="all-due">Réduire</button>' : '')}</div>`;
  }
  if (!html) html = '<p class="empty">Aucune échéance dans le mois. 🌿</p>';
  const next = state.jalons.filter((j) => isIso(j.date) && j.date > lim).sort((a, b) => (a.date < b.date ? -1 : 1)).slice(0, 4);
  if (next.length) html += `<div class="has-row" title="Prochains grands jalons"><span class="small muted">Plus loin :</span>${next.map((j) => `<span class="chip blue" title="${esc(etabName(j.etab))}">🏛️ ${esc(j.titre.replace(/^Évaluations? HAS — /, 'HAS '))} · ${esc(j.label || fmtShortY(j.date))}</span>`).join('')}</div>`;
  return html;
}

function etabOptions(sel, withEmpty) {
  const order = etabOrder();
  let html = withEmpty ? `<option value="">${esc(withEmpty)}</option>` : '';
  let dept = null;
  for (const e of order) {
    const d = e.id === 'asso' ? 'Association' : (e.dept ? 'Département ' + e.dept : 'Autres');
    if (d !== dept) { if (dept !== null) html += '</optgroup>'; html += `<optgroup label="${esc(d)}">`; dept = d; }
    html += `<option value="${esc(e.id)}" ${e.id === sel ? 'selected' : ''}>${esc(e.nom)}</option>`;
  }
  return html + (dept !== null ? '</optgroup>' : '');
}

/* ---------- Vue : Tâches ---------- */
function viewTaches() {
  const nHidden = state.tasks.filter((t) => t.cache).length;
  return `
  <header class="page-head"><div><h1>✅ Mes tâches</h1><p class="muted">Établissement par établissement, puis l’association. 📌 = je m’engage aujourd’hui · ⭐ = pour mon rapport.</p></div>
    <button type="button" class="btn primary" data-act="new-task">＋ Nouvelle tâche</button></header>
  <div class="toolbar">
    <input type="search" id="q" placeholder="Rechercher…" aria-label="Rechercher une tâche" value="${esc(ui.q)}">
    <select id="f-etab" aria-label="Filtrer par établissement">${etabOptions(ui.fEtab, 'Tous les établissements')}</select>
    <select id="f-statut" aria-label="Filtrer par statut"><option value="">Tous les statuts</option>${Object.entries(STATUTS).map(([k, v]) => `<option value="${k}" ${ui.fStatut === k ? 'selected' : ''}>${v.l}</option>`).join('')}<option value="verifier" ${ui.fStatut === 'verifier' ? 'selected' : ''}>⚠️ À vérifier</option></select>
    <label class="checkline" style="margin:0"><input type="checkbox" id="f-done" ${ui.showDone ? 'checked' : ''}> Terminées</label>
    ${nHidden ? `<label class="checkline" style="margin:0"><input type="checkbox" id="f-hidden" ${ui.showHidden ? 'checked' : ''}> « Pas ma tension » (${nHidden})</label>` : ''}
  </div>
  <div id="task-list"></div>`;
}
function renderTaskList() {
  const box = $('#task-list');
  if (!box) return;
  const q = ui.q.trim().toLowerCase();
  const list = state.tasks.filter((t) => {
    if (ui.showHidden) { if (!t.cache) return false; } else if (t.cache) return false;
    if (!ui.showDone && t.done && !ui.showHidden) return false;
    if (ui.fEtab && t.etab !== ui.fEtab) return false;
    if (ui.fStatut === 'verifier') { if (!t.verifier) return false; } else if (ui.fStatut && t.statut !== ui.fStatut) return false;
    if (q && !(t.titre + ' ' + t.note + ' ' + t.personne + ' ' + etabName(t.etab)).toLowerCase().includes(q)) return false;
    return true;
  });
  if (!list.length) { box.innerHTML = `<p class="empty">${state.tasks.length ? 'Aucune tâche ne correspond.' : 'Aucune tâche pour l’instant. Ajoutez-en une, ou importez vos données dans Réglages.'}</p>`; return; }
  let html = '';
  const known = new Set(state.etabs.map((e) => e.id));
  const groups = etabOrder().map((e) => [e, list.filter((t) => t.etab === e.id)]);
  const orphans = list.filter((t) => !known.has(t.etab));
  if (orphans.length) groups.push([{ id: '', nom: 'Sans établissement', dept: '', note: '' }, orphans]);
  for (const [e, ts] of groups) {
    if (!ts.length) continue;
    html += `<section class="group card"><div class="group-head"><h3>${esc(e.nom)}</h3>${e.dept ? `<span class="dept">${esc(e.dept)}</span>` : ''}<span class="muted small">${ts.filter((t) => !t.done).length} en cours</span></div>
      ${e.note ? `<p class="group-note">${esc(e.note)}</p>` : ''}
      <ul class="list">${ts.sort(sortTasks).map((t) => taskRow(t)).join('')}</ul></section>`;
  }
  box.innerHTML = html;
}

/* ---------- Formulaire de tâche ---------- */
function taskForm(t, isNew) {
  openModal(`<form method="dialog" data-form="task" data-id="${esc(t.id)}" data-new="${isNew ? 1 : 0}">
    <h2>${isNew ? 'Nouvelle tâche' : 'Modifier la tâche'}</h2>
    <label class="field"><span>Intitulé</span><input type="text" name="titre" value="${esc(t.titre)}" required></label>
    <div class="field-row">
      <label class="field"><span>Établissement</span><select name="etab">${etabOptions(t.etab)}</select></label>
      <label class="field"><span>Échéance (facultative)</span><input type="date" name="echeance" value="${esc(t.echeance)}"></label>
    </div>
    <div class="field"><span>Priorité</span><div class="radios">${Object.entries(PRIOS).map(([k, l]) => `<label><input type="radio" name="prio" value="${k}" ${t.prio === k ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div></div>
    <div class="field-row">
      <label class="field"><span>Statut</span><select name="statut">${Object.entries(STATUTS).map(([k, v]) => `<option value="${k}" ${t.statut === k ? 'selected' : ''}>${v.l}</option>`).join('')}</select></label>
      <label class="field"><span>Personne (attente / relance)</span><input type="text" name="personne" value="${esc(t.personne)}" placeholder="ex. la directrice"></label>
    </div>
    <label class="field"><span>Notes</span><textarea name="note">${esc(t.note)}</textarea></label>
    <label class="checkline"><input type="checkbox" name="jour" ${t.jour === todayIso() ? 'checked' : ''}> 📌 Je m’engage à la faire aujourd’hui</label>
    <label class="checkline"><input type="checkbox" name="star" ${t.star ? 'checked' : ''}> ⭐ À garder pour mon rapport d’activité</label>
    <label class="checkline"><input type="checkbox" name="verifier" ${t.verifier ? 'checked' : ''}> ⚠️ Date ou info à vérifier</label>
    <div class="field-row">
      <label class="checkline"><input type="checkbox" name="done" ${t.done ? 'checked' : ''}> ✓ Terminée</label>
      <label class="field"><span>Terminée le</span><input type="date" name="doneDate" value="${esc(t.doneDate)}"></label>
    </div>
    <div class="actions">
      ${isNew ? '' : '<button type="button" class="btn danger sm" data-act="delete-task" style="margin-right:auto">Supprimer</button>'}
      <button type="button" class="btn ghost" data-act="close-modal">Annuler</button>
      <button type="submit" class="btn primary">Enregistrer</button>
    </div></form>`);
}
function submitTaskForm(form) {
  const fd = new FormData(form);
  const id = form.dataset.id;
  const isNew = form.dataset.new === '1';
  let t = state.tasks.find((x) => x.id === id);
  if (!t) { t = normTask({ id }); }
  const wasDone = t.done;
  t.titre = String(fd.get('titre') || '').trim() || 'Sans titre';
  t.etab = fd.get('etab') || 'asso';
  t.echeance = fd.get('echeance') || '';
  t.prio = fd.get('prio') || 'normal';
  t.statut = fd.get('statut') || 'a_faire';
  t.personne = String(fd.get('personne') || '').trim();
  t.note = String(fd.get('note') || '').trim();
  t.star = !!fd.get('star');
  t.verifier = !!fd.get('verifier');
  const engage = !!fd.get('jour');
  if (engage && t.jour !== todayIso()) { t.jour = todayIso(); t.reports = 0; }
  if (!engage && t.jour === todayIso()) t.jour = '';
  t.done = !!fd.get('done');
  const dd = fd.get('doneDate');
  if (t.done) t.doneDate = isIso(dd) ? dd : (t.doneDate || todayIso());
  else t.doneDate = '';
  if (isNew) state.tasks.push(t);
  save();
  closeModal();
  render();
  if (t.done && !wasDone && t.star) toast('⭐ Ajoutée à votre rapport d’activité');
}

/* ---------- Choisir les tâches du jour ---------- */
function pickTasks() {
  const t = todayIso();
  const list = state.tasks.filter((x) => !x.done && !x.cache && x.statut !== 'apres_guide').sort((a, b) => {
    const ua = a.echeance ? a.echeance : '9999', ub = b.echeance ? b.echeance : '9999';
    if (ua !== ub) return ua < ub ? -1 : 1;
    return sortTasks(a, b);
  });
  openModal(`<form method="dialog" data-form="pick"><h2>📌 Je m’engage aujourd’hui à…</h2>
    <p class="muted small">Classées par échéance, la plus proche en premier.</p>
    <div class="pick-list">${list.length ? list.map((x) => `<label class="checkline" style="align-items:flex-start;font-weight:500">
      <input type="checkbox" name="ids" value="${esc(x.id)}" ${x.jour === t ? 'checked' : ''} style="margin-top:3px">
      <span><strong>${esc(x.titre)}</strong><br><span class="small muted">${esc(etabName(x.etab))}${x.echeance ? ' · ⏰ ' + esc(dueLabel(x.echeance)) : ''}${x.prio === 'important' ? ' · Important' : ''}</span></span></label>`).join('') : '<p class="empty">Aucune tâche en cours.</p>'}</div>
    <div class="actions"><button type="button" class="btn ghost" data-act="close-modal">Annuler</button><button type="submit" class="btn primary">C’est parti !</button></div></form>`);
}
function submitPick(form) {
  const t = todayIso();
  const ids = new Set(new FormData(form).getAll('ids'));
  for (const x of state.tasks) {
    if (x.done || x.cache) continue;
    if (ids.has(x.id) && x.jour !== t) { x.jour = t; x.reports = 0; }
    if (!ids.has(x.id) && x.jour === t) x.jour = '';
  }
  save(); closeModal(); render();
}

/* ---------- Vue : Habitudes ---------- */
function viewHabitudes() {
  const t = todayIso();
  const days = Array.from({ length: 7 }, (_, i) => addDays(t, i - 6));
  return `<header class="page-head"><div><h1>🔁 Mes habitudes</h1><p class="muted">Cochez chaque jour. 🔥 = nombre de jours prévus tenus d’affilée.</p></div>
    <button type="button" class="btn green" data-act="new-habit">＋ Nouvelle habitude</button></header>
  ${state.habits.length ? `<div class="card"><ul class="list">${state.habits.map((h) => `
    <li class="habit">
      <span class="name">${esc(h.nom)}<br><span class="small muted">${h.jours.length === 7 ? 'Tous les jours' : [1, 2, 3, 4, 5, 6, 0].filter((d) => h.jours.includes(d)).map((d) => JOURS_C[d]).join(' ')}</span></span>
      <span class="streak">${streak(h) ? '🔥 ' + streak(h) : ''}</span>
      <div class="week" role="group" aria-label="7 derniers jours">${days.map((d) => {
        const on = !!h.log[d]; const sc = isScheduled(h, d);
        return `<span class="d">${JOURS_L[parseIso(d).getDay()]}<button type="button" class="cell${sc ? ' sched' : ''}${on ? ' on' : ''}${d === t ? ' today' : ''}" data-act="habit-toggle" data-id="${esc(h.id)}" data-d="${d}" aria-pressed="${on}" aria-label="${esc(h.nom)} — ${esc(fmtLong(d))}"></button></span>`;
      }).join('')}</div>
      <button type="button" class="icon-btn" data-act="edit-habit" data-id="${esc(h.id)}" aria-label="Modifier">✎</button>
    </li>`).join('')}</ul></div>` : `<div class="card"><p class="empty">Aucune habitude. Exemples pour le travail : « Trier mes mails le matin », « Point de fin de journée », « Mettre à jour mes outils ».</p></div>`}`;
}
function habitForm(h, isNew) {
  openModal(`<form method="dialog" data-form="habit" data-id="${esc(h.id)}" data-new="${isNew ? 1 : 0}">
    <h2>${isNew ? 'Nouvelle habitude' : 'Modifier l’habitude'}</h2>
    <label class="field"><span>Habitude</span><input type="text" name="nom" value="${esc(h.nom)}" required placeholder="ex. Point de fin de journée"></label>
    <div class="field"><span>Les jours où elle compte</span><div class="days-pick">${[1, 2, 3, 4, 5, 6, 0].map((d) => `<label title="${JOURS[d]}"><input type="checkbox" name="jours" value="${d}" ${h.jours.includes(d) ? 'checked' : ''}><span>${JOURS_L[d]}</span></label>`).join('')}</div></div>
    <div class="actions">${isNew ? '' : '<button type="button" class="btn danger sm" data-act="delete-habit" style="margin-right:auto">Supprimer</button>'}
      <button type="button" class="btn ghost" data-act="close-modal">Annuler</button><button type="submit" class="btn green">Enregistrer</button></div></form>`);
}

/* ---------- Vue : Objectifs ---------- */
function viewObjectifs() {
  const goals = [...state.goals].sort((a, b) => (a.done !== b.done ? (a.done ? 1 : -1) : (a.echeance || '9999') < (b.echeance || '9999') ? -1 : 1));
  return `<header class="page-head"><div><h1>🏁 Mes objectifs</h1><p class="muted">À étapes ou chiffrés, avec une date limite si vous voulez.</p></div>
    <button type="button" class="btn blue" data-act="new-goal">＋ Nouvel objectif</button></header>
  ${goals.length ? `<div class="goals">${goals.map(goalCard).join('')}</div>` : '<div class="card"><p class="empty">Aucun objectif pour l’instant. Ex. : « Former 10 équipes » (chiffré : 0 / 10), ou « Mettre en place une nouvelle procédure » (à étapes).</p></div>'}`;
}
function goalCard(g) {
  const pct = goalPct(g);
  return `<article class="card goal${g.done ? ' done' : ''}">
    <div class="card-head"><h3>${g.star ? '⭐ ' : ''}${esc(g.titre)}</h3><button type="button" class="icon-btn" data-act="edit-goal" data-id="${esc(g.id)}" aria-label="Modifier">✎</button></div>
    <div class="meta" style="display:flex;gap:5px;flex-wrap:wrap;margin-bottom:10px">${g.etab ? `<span class="chip outline">${esc(etabName(g.etab))}</span>` : ''}${g.done ? `<span class="chip green">🏁 Atteint le ${esc(fmtShortY(g.doneDate))}</span>` : dueChip(g.echeance)}</div>
    <div class="progress goal" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100" aria-label="Progression"><div style="width:${pct}%"></div></div>
    ${g.type === 'chiffre' ? `<div class="num"><span class="big">${esc(g.actuel)}</span><span class="muted">/ ${esc(g.cible)} ${esc(g.unite)}</span>
        <button type="button" class="btn sm" data-act="goal-inc" data-id="${esc(g.id)}" data-n="-1" aria-label="Moins un">−</button>
        <button type="button" class="btn sm blue" data-act="goal-inc" data-id="${esc(g.id)}" data-n="1" aria-label="Plus un">＋</button>
        <input type="number" step="any" value="${esc(g.actuel)}" data-goal-val="${esc(g.id)}" aria-label="Valeur actuelle"></div>`
      : `<ul class="steps">${g.etapes.map((e) => `<li class="${e.done ? 'done' : ''}"><button type="button" class="check square" data-act="step-toggle" data-id="${esc(g.id)}" data-step="${esc(e.id)}" aria-pressed="${e.done}" aria-label="${esc(e.t)}"></button><span>${esc(e.t)}</span><button type="button" class="icon-btn" data-act="step-del" data-id="${esc(g.id)}" data-step="${esc(e.id)}" aria-label="Supprimer l’étape">×</button></li>`).join('')}</ul>
        <form class="add-row" data-form="step" data-id="${esc(g.id)}"><input type="text" name="t" placeholder="Ajouter une étape…" aria-label="Nouvelle étape" required><button class="btn sm" type="submit">＋</button></form>`}
    ${g.note ? `<p class="small muted">${esc(g.note)}</p>` : ''}
  </article>`;
}
function goalForm(g, isNew) {
  openModal(`<form method="dialog" data-form="goal" data-id="${esc(g.id)}" data-new="${isNew ? 1 : 0}">
    <h2>${isNew ? 'Nouvel objectif' : 'Modifier l’objectif'}</h2>
    <label class="field"><span>Objectif</span><input type="text" name="titre" value="${esc(g.titre)}" required></label>
    <div class="field"><span>Type</span><div class="radios">
      <label><input type="radio" name="type" value="etapes" ${g.type === 'etapes' ? 'checked' : ''}><span>À étapes</span></label>
      <label><input type="radio" name="type" value="chiffre" ${g.type === 'chiffre' ? 'checked' : ''}><span>Chiffré</span></label></div></div>
    <div class="field-row">
      <label class="field"><span>Établissement (facultatif)</span><select name="etab">${etabOptions(g.etab, '—')}</select></label>
      <label class="field"><span>Date limite (facultative)</span><input type="date" name="echeance" value="${esc(g.echeance)}"></label>
    </div>
    <div class="field-row" data-only="chiffre">
      <label class="field"><span>Valeur cible</span><input type="number" step="any" name="cible" value="${esc(g.cible)}"></label>
      <label class="field"><span>Unité (facultative)</span><input type="text" name="unite" value="${esc(g.unite)}" placeholder="ex. ESSMS"></label>
    </div>
    <label class="field" data-only="etapes"><span>Étapes (une par ligne)</span><textarea name="etapes">${esc(g.etapes.map((e) => e.t).join('\n'))}</textarea></label>
    <label class="field"><span>Notes</span><textarea name="note">${esc(g.note)}</textarea></label>
    <label class="checkline"><input type="checkbox" name="star" ${g.star ? 'checked' : ''}> ⭐ À garder pour mon rapport d’activité</label>
    <div class="actions">${isNew ? '' : '<button type="button" class="btn danger sm" data-act="delete-goal" style="margin-right:auto">Supprimer</button>'}
      <button type="button" class="btn ghost" data-act="close-modal">Annuler</button><button type="submit" class="btn blue">Enregistrer</button></div></form>`);
  syncGoalType();
}
function syncGoalType() {
  const form = $('#modal form[data-form="goal"]');
  if (!form) return;
  const type = (form.querySelector('input[name="type"]:checked') || {}).value || 'etapes';
  $$('[data-only]', form).forEach((el) => el.classList.toggle('hidden', el.dataset.only !== type));
}
function submitGoalForm(form) {
  const fd = new FormData(form);
  const isNew = form.dataset.new === '1';
  let g = state.goals.find((x) => x.id === form.dataset.id);
  if (!g) g = normalize({ goals: [{ id: form.dataset.id }] }).goals[0];
  g.titre = String(fd.get('titre') || '').trim() || 'Sans titre';
  g.type = fd.get('type') === 'chiffre' ? 'chiffre' : 'etapes';
  g.etab = fd.get('etab') || '';
  g.echeance = fd.get('echeance') || '';
  g.cible = Number(fd.get('cible')) || 0;
  g.unite = String(fd.get('unite') || '').trim();
  g.note = String(fd.get('note') || '').trim();
  g.star = !!fd.get('star');
  const lines = String(fd.get('etapes') || '').split('\n').map((s) => s.trim()).filter(Boolean);
  const old = g.etapes;
  g.etapes = lines.map((l) => old.find((e) => e.t === l) || { id: uid(), t: l, done: false, doneDate: '' });
  if (isNew) state.goals.push(g);
  updateGoalDone(g);
  save(); closeModal(); render();
}

/* ---------- Agenda (.ics) ---------- */
function unescapeIcs(s) { return s.replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1'); }
function parseIcsDate(value, params) {
  const v = value.trim();
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(v);
  if (!m) return null;
  const [, y, mo, d, h, mi, s, z] = m;
  if (!h || /VALUE=DATE(?!-)/i.test(params)) return { ms: new Date(+y, +mo - 1, +d).getTime(), allDay: true };
  // Heure UTC (Z) convertie en heure locale ; sinon heure « murale » (fuseau de l'agenda = le vôtre)
  const ms = z ? Date.UTC(+y, +mo - 1, +d, +h, +mi, +(s || 0)) : new Date(+y, +mo - 1, +d, +h, +mi, +(s || 0)).getTime();
  return { ms, allDay: false };
}
function parseDuration(s) {
  const m = /^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(s.trim());
  if (!m) return 0;
  const sign = m[1] === '-' ? -1 : 1;
  return sign * ((+m[2] || 0) * 7 * 864e5 + (+m[3] || 0) * 864e5 + (+m[4] || 0) * 36e5 + (+m[5] || 0) * 6e4 + (+m[6] || 0) * 1e3);
}
function splitIcsLine(line) {
  let inQ = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') inQ = !inQ;
    else if (c === ':' && !inQ) return [line.slice(0, i), line.slice(i + 1)];
  }
  return [line, ''];
}
function parseICS(text) {
  const lines = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').replace(/\n[ \t]/g, '').split('\n');
  const events = [];
  let ev = null;
  let sub = 0;
  for (const line of lines) {
    if (!line) continue;
    const [left, value] = splitIcsLine(line);
    const semi = left.indexOf(';');
    const name = (semi < 0 ? left : left.slice(0, semi)).toUpperCase();
    const params = semi < 0 ? '' : left.slice(semi + 1);
    if (name === 'BEGIN') {
      if (value.trim().toUpperCase() === 'VEVENT') { ev = { title: '', loc: '', exdates: [], rrule: '', uid: '', start: null, end: null, allDay: false, recurId: null, dur: null, cancelled: false }; sub = 0; } else if (ev) sub++;
      continue;
    }
    if (name === 'END') {
      if (value.trim().toUpperCase() === 'VEVENT' && ev) {
        if (ev.start != null) {
          if (ev.end == null) ev.end = ev.dur != null ? ev.start + ev.dur : ev.start + (ev.allDay ? 864e5 : 0);
          delete ev.dur;
          events.push(ev);
        }
        ev = null;
      } else if (ev && sub > 0) sub--;
      continue;
    }
    if (!ev || sub > 0) continue;
    switch (name) {
      case 'SUMMARY': ev.title = unescapeIcs(value); break;
      case 'LOCATION': ev.loc = unescapeIcs(value); break;
      case 'UID': ev.uid = value.trim(); break;
      case 'DTSTART': { const d = parseIcsDate(value, params); if (d) { ev.start = d.ms; ev.allDay = d.allDay; } break; }
      case 'DTEND': { const d = parseIcsDate(value, params); if (d) ev.end = d.ms; break; }
      case 'DURATION': ev.dur = parseDuration(value); break;
      case 'RRULE': ev.rrule = value.trim(); break;
      case 'EXDATE': value.split(',').forEach((v) => { const d = parseIcsDate(v, params); if (d) ev.exdates.push(d.ms); }); break;
      case 'RECURRENCE-ID': { const d = parseIcsDate(value, params); if (d) ev.recurId = d.ms; break; }
      case 'STATUS': if (value.trim().toUpperCase() === 'CANCELLED') ev.cancelled = true; break;
      default: break;
    }
  }
  return events;
}
const WD = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };
function occKey(ms, allDay) { const d = new Date(ms); return isoOf(d) + (allDay ? '' : `T${pad(d.getHours())}${pad(d.getMinutes())}`); }
function monthCandidates(y, m, rule, dtDay) {
  const nDays = new Date(y, m + 1, 0).getDate();
  let days = [];
  if (rule.BYDAY) {
    for (const tok of rule.BYDAY.split(',')) {
      const mm = /^([+-]?\d+)?([A-Z]{2})$/.exec(tok.trim());
      if (!mm || !(mm[2] in WD)) continue;
      const all = [];
      for (let d = 1; d <= nDays; d++) if (new Date(y, m, d).getDay() === WD[mm[2]]) all.push(d);
      if (mm[1]) { const n = +mm[1]; const pick = n > 0 ? all[n - 1] : all[all.length + n]; if (pick) days.push(pick); } else days.push(...all);
    }
  } else if (rule.BYMONTHDAY) {
    for (const tok of rule.BYMONTHDAY.split(',')) { const n = +tok; const d = n > 0 ? n : nDays + n + 1; if (d >= 1 && d <= nDays) days.push(d); }
  } else if (dtDay <= nDays) days.push(dtDay);
  days = [...new Set(days)].sort((a, b) => a - b);
  if (rule.BYSETPOS) {
    const out = [];
    for (const tok of rule.BYSETPOS.split(',')) { const n = +tok; const v = n > 0 ? days[n - 1] : days[days.length + n]; if (v) out.push(v); }
    days = [...new Set(out)].sort((a, b) => a - b);
  }
  return days.map((d) => new Date(y, m, d));
}
function expandEvent(ev, from, to, overrides, push) {
  const dur = Math.max(0, ev.end - ev.start);
  if (!ev.rrule) { if (ev.start < to && (ev.end > from || (dur === 0 && ev.start >= from))) push(ev.start, ev.end); return; }
  const rule = {};
  ev.rrule.split(';').forEach((p) => { const [k, v] = p.split('='); if (k && v) rule[k.toUpperCase()] = v.toUpperCase(); });
  const freq = rule.FREQ;
  const interval = Math.max(1, parseInt(rule.INTERVAL, 10) || 1);
  const count = rule.COUNT ? parseInt(rule.COUNT, 10) : Infinity;
  const until = rule.UNTIL ? (parseIcsDate(rule.UNTIL, '') || {}).ms : Infinity;
  const s0 = new Date(ev.start);
  const hh = s0.getHours(), mi = s0.getMinutes(), ss = s0.getSeconds();
  const ex = new Set(ev.exdates.map((x) => occKey(x, ev.allDay)));
  const over = overrides.get(ev.uid) || new Set();
  let n = 0;
  const handle = (date) => { // renvoie false pour arrêter
    const st = new Date(date.getFullYear(), date.getMonth(), date.getDate(), hh, mi, ss).getTime();
    if (st < ev.start) return true;
    if (st > until) return false;
    n++;
    if (n > count) return false;
    if (st >= to) return false;
    const k = occKey(st, ev.allDay);
    if (!ex.has(k) && !over.has(k) && st + dur > from) push(st, st + dur);
    return true;
  };
  const MAX = 30000;
  if (freq === 'DAILY') {
    for (let i = 0; i < MAX; i++) {
      const d = new Date(s0.getFullYear(), s0.getMonth(), s0.getDate() + i * interval);
      if (rule.BYDAY && !rule.BYDAY.split(',').some((t) => WD[t.slice(-2)] === d.getDay())) { if (d.getTime() >= to) break; continue; }
      if (!handle(d)) break;
    }
  } else if (freq === 'WEEKLY') {
    const wkst = WD[rule.WKST || 'MO'] ?? 1;
    const days = rule.BYDAY ? rule.BYDAY.split(',').map((t) => WD[t.slice(-2)]).filter((x) => x != null) : [s0.getDay()];
    const off = (s0.getDay() - wkst + 7) % 7;
    const weekStart = new Date(s0.getFullYear(), s0.getMonth(), s0.getDate() - off);
    const sorted = [...new Set(days)].sort((a, b) => ((a - wkst + 7) % 7) - ((b - wkst + 7) % 7));
    outer: for (let i = 0; i < MAX; i++) {
      for (const wd of sorted) {
        const d = new Date(weekStart.getFullYear(), weekStart.getMonth(), weekStart.getDate() + i * 7 * interval + ((wd - wkst + 7) % 7));
        if (!handle(d)) break outer;
      }
    }
  } else if (freq === 'MONTHLY') {
    outer: for (let i = 0; i < MAX; i++) {
      const y = s0.getFullYear(), m = s0.getMonth() + i * interval;
      for (const d of monthCandidates(new Date(y, m, 1).getFullYear(), new Date(y, m, 1).getMonth(), rule, s0.getDate())) if (!handle(d)) break outer;
    }
  } else if (freq === 'YEARLY') {
    const months = rule.BYMONTH ? rule.BYMONTH.split(',').map((x) => +x - 1).sort((a, b) => a - b) : [s0.getMonth()];
    outer: for (let i = 0; i < 400; i++) {
      const y = s0.getFullYear() + i * interval;
      for (const m of months) for (const d of monthCandidates(y, m, rule, s0.getDate())) if (!handle(d)) break outer;
    }
  } else if (ev.start < to && ev.end > from) push(ev.start, ev.end);
}
function eventsBetween(from, to) {
  const out = [];
  const evs = state.agenda.events.filter((e) => !e.cancelled || e.recurId != null);
  const overrides = new Map();
  for (const e of evs) if (e.recurId != null) { if (!overrides.has(e.uid)) overrides.set(e.uid, new Set()); overrides.get(e.uid).add(occKey(e.recurId, e.allDay)); }
  for (const e of evs) {
    if (e.cancelled) continue;
    expandEvent(e, from, to, overrides, (s, en) => out.push({ title: e.title, loc: e.loc, start: s, end: en, allDay: e.allDay }));
  }
  return out.sort((a, b) => (a.allDay !== b.allDay ? (a.allDay ? -1 : 1) : a.start - b.start));
}
function agendaDayHtml(iso, compact) {
  if (!state.agenda.events.length) return `<p class="empty">Aucun agenda importé.</p>${compact ? '<button type="button" class="btn sm blue" data-act="import-ics">Importer mon agenda (.ics)</button>' : ''}`;
  const from = parseIso(iso).getTime(), to = parseIso(addDays(iso, 1)).getTime();
  const evs = eventsBetween(from, to);
  if (!evs.length) return '<p class="empty">Rien de prévu. 🌿</p>';
  const now = Date.now();
  return evs.map((e) => `<div class="event${!e.allDay && e.end < now ? ' past' : ''}${!e.allDay && e.start <= now && e.end > now ? ' now' : ''}">
    <span class="time">${e.allDay ? 'Journée' : `${fmtTime(e.start)}–${fmtTime(e.end)}`}</span>
    <span><span class="ttl">${esc(e.title || '(sans titre)')}</span>${e.loc ? `<br><span class="loc">📍 ${esc(e.loc)}</span>` : ''}</span></div>`).join('');
}
function viewAgenda() {
  const t = todayIso();
  const a = state.agenda;
  return `<header class="page-head"><div><h1>📅 Mon agenda</h1><p class="muted">${a.fileName ? `Importé depuis <strong>${esc(a.fileName)}</strong> le ${esc(fmtShortY(a.importedAt.slice(0, 10)))} à ${esc(a.importedAt.slice(11, 16))}.` : 'Importez un fichier .ics exporté d’Outlook.'}</p></div>
    <div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn blue" data-act="import-ics">${a.fileName ? 'Mettre à jour (.ics)' : 'Importer (.ics)'}</button>
    ${a.fileName ? '<button type="button" class="btn ghost sm" data-act="clear-ics">Effacer l’agenda</button>' : ''}</div></header>
  <div class="grid">
    <section class="card accent-blue col-7">${Array.from({ length: 7 }, (_, i) => addDays(t, i)).map((d, i) => `<h3 class="day-title">${i === 0 ? 'Aujourd’hui — ' : i === 1 ? 'Demain — ' : ''}${esc(cap(fmtLong(d)))}</h3>${agendaDayHtml(d)}`).join('')}</section>
    <section class="card col-5 steps-help"><h2>Exporter depuis Outlook</h2>
      <p class="small"><strong>Outlook classique (installé sur le PC) :</strong></p>
      <ol class="small"><li>Allez dans <strong>Calendrier</strong>.</li><li><strong>Fichier → Enregistrer le calendrier</strong>.</li><li>Cliquez sur <strong>Plus d’options</strong> : choisissez une plage (ex. « Spécifier les dates » sur les 3 prochains mois) et « Détails complets ».</li><li>Enregistrez le fichier <em>.ics</em>, puis importez-le ici.</li></ol>
      <p class="small"><strong>Nouvel Outlook / Outlook dans le navigateur :</strong> l’export en fichier n’existe pas toujours. Le plus simple : ouvrir Outlook classique si vous l’avez. Sinon, dites-le-moi et on trouvera une solution.</p>
      <p class="small muted">Votre agenda est lu sur votre appareil et n’est envoyé nulle part. Réimportez le fichier quand votre agenda change : l’ancien est remplacé.</p></section>
  </div>`;
}
async function importIcs(file) {
  const text = await file.text();
  const events = parseICS(text);
  if (!events.length) { toast('⚠️ Aucun rendez-vous trouvé dans ce fichier.'); return; }
  const keepFrom = Date.now() - 60 * 864e5;
  state.agenda = {
    events: events.filter((e) => e.rrule || e.end >= keepFrom || e.recurId != null),
    fileName: file.name,
    importedAt: `${todayIso()}T${fmtTime(Date.now())}`
  };
  save(); render();
  toast(`📅 Agenda importé : ${events.length} rendez-vous lus.`);
}

/* ---------- Vue : Mon année ---------- */
function activityMap() {
  const map = {};
  const add = (d, label) => { if (!isIso(d)) return; (map[d] = map[d] || []).push(label); };
  for (const t of state.tasks) if (t.done && !t.cache) add(t.doneDate, `✓ ${t.titre}${t.etab ? ' — ' + etabName(t.etab) : ''}`);
  for (const h of state.habits) for (const d of Object.keys(h.log)) if (h.log[d]) add(d, `🔁 ${h.nom}`);
  for (const g of state.goals) {
    for (const e of g.etapes) if (e.done) add(e.doneDate, `🏁 ${g.titre} : ${e.t}`);
    if (g.done) add(g.doneDate, `🏁 Objectif atteint : ${g.titre}`);
  }
  return map;
}
function viewAnnee() {
  const y = ui.year;
  const map = activityMap();
  const t = todayIso();
  const jan1 = new Date(y, 0, 1);
  const start = new Date(y, 0, 1 - ((jan1.getDay() + 6) % 7));
  const cells = [];
  const monthLabels = [];
  let col = 0;
  for (let d = new Date(start); d.getFullYear() <= y; col++) {
    let label = '';
    for (let r = 0; r < 7; r++) {
      const iso = isoOf(d);
      const inYear = d.getFullYear() === y;
      if (inYear && d.getDate() === 1) label = MOIS_C[d.getMonth()];
      const n = inYear ? (map[iso] || []).length : 0;
      const lvl = n === 0 ? '' : n === 1 ? 'l1' : n <= 3 ? 'l2' : n <= 6 ? 'l3' : 'l4';
      cells.push(`<button type="button" class="c ${inYear ? lvl : 'out'}${iso === t ? ' today' : ''}${iso === ui.selDay ? ' sel' : ''}" style="grid-column:${col + 1};grid-row:${r + 2}" ${inYear ? `data-act="day" data-d="${iso}" title="${esc(fmtLong(iso))} : ${n} élément${n > 1 ? 's' : ''}" aria-label="${esc(fmtLong(iso))}, ${n}"` : 'tabindex="-1" aria-hidden="true"'}></button>`);
      d.setDate(d.getDate() + 1);
    }
    monthLabels.push(`<span class="m" style="grid-column:${col + 1}">${label}</span>`);
  }
  const sel = ui.selDay && ui.selDay.startsWith(String(y)) ? ui.selDay : null;
  const selItems = sel ? (map[sel] || []) : [];
  return `<header class="page-head"><div><h1>🌼 Mon année</h1><p class="muted">Chaque case est un jour : plus elle est verte, plus vous avez avancé (tâches, habitudes, étapes).</p></div>
    <div style="display:flex;gap:6px;align-items:center"><button type="button" class="btn sm" data-act="year" data-n="-1" aria-label="Année précédente">←</button><strong style="font-family:var(--display);font-size:1.3rem">${y}</strong><button type="button" class="btn sm" data-act="year" data-n="1" aria-label="Année suivante">→</button></div></header>
  <section class="card"><div class="heat-wrap"><div class="heat">${monthLabels.join('')}${cells.join('')}</div></div>
    <div class="legend">Moins <span class="c" style="background:#EFE5D1"></span><span class="c" style="background:#DCEDD6"></span><span class="c" style="background:#B6D9B4"></span><span class="c" style="background:#8DBE91"></span><span class="c" style="background:#5E9A6C"></span> Plus</div></section>
  <section class="card" style="margin-top:18px">${sel ? `<h2>${esc(cap(fmtLong(sel)))} ${parseIso(sel).getFullYear()}</h2>${selItems.length ? `<ul>${selItems.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>` : '<p class="empty">Rien d’enregistré ce jour-là.</p>'}` : '<p class="empty">Touchez un jour pour voir ce que vous y avez accompli.</p>'}</section>`;
}

/* ---------- Vue : Rapport ---------- */
function reportItems() {
  const items = [];
  for (const t of state.tasks) if (t.done && t.star && !t.cache && isIso(t.doneDate)) items.push({ date: t.doneDate, etab: t.etab, titre: t.titre, type: 'Tâche', note: t.note });
  for (const g of state.goals) if (g.done && g.star && isIso(g.doneDate)) items.push({ date: g.doneDate, etab: g.etab, titre: g.titre, type: 'Objectif', note: g.note });
  return items.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}
function viewRapport() {
  const items = reportItems();
  const pending = state.tasks.filter((t) => t.star && !t.done && !t.cache).length;
  const byMonth = {};
  for (const i of items) (byMonth[i.date.slice(0, 7)] = byMonth[i.date.slice(0, 7)] || []).push(i);
  return `<header class="page-head"><div><h1>⭐ Mon rapport d’activité</h1><p class="muted">Tout ce qui est marqué ⭐ et terminé est gardé ici, définitivement, avec sa date.${pending ? ` ${pending} tâche${pending > 1 ? 's' : ''} ⭐ en cours le rejoindront une fois terminée${pending > 1 ? 's' : ''}.` : ''}</p></div>
    <div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn ghost sm" data-act="new-done">＋ Ajouter une réalisation</button><button type="button" class="btn primary" data-act="export-xlsx" ${items.length ? '' : 'disabled'}>📊 Exporter en Excel</button></div></header>
  <section class="card">${items.length ? Object.keys(byMonth).map((k) => {
    const [yy, mm] = k.split('-').map(Number);
    return `<div class="month-block"><h3>${MOIS[mm - 1]} ${yy}</h3>${byMonth[k].map((i) => `<div class="report-line"><span class="d">${esc(fmtShort(i.date))}</span><span class="t">${esc(i.titre)}${i.type === 'Objectif' ? ' 🏁' : ''}</span><span class="chip outline">${esc(etabName(i.etab))}</span></div>`).join('')}</div>`;
  }).join('') : '<p class="empty">Rien pour l’instant. Marquez vos grosses tâches d’une ⭐ : une fois terminées, elles apparaîtront ici.</p>'}</section>
  <p class="small muted" style="margin-top:12px">L’export Excel contient deux onglets : la liste complète (date, mois, département, ESSMS, réalisation, notes) et un tableau <em>ESSMS × mois</em> depuis janvier 2026, prêt à relier à votre gros tableau.</p>`;
}

/* ---------- Export Excel (.xlsx, généré sur l'appareil) ---------- */
const CRC_TABLE = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(u8) { let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = CRC_TABLE[(c ^ u8[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
function zipStore(files, mime) {
  const enc = new TextEncoder();
  const parts = [], central = [];
  let offset = 0;
  const now = new Date();
  const dTime = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const dDate = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  for (const f of files) {
    const name = enc.encode(f.name);
    const data = typeof f.data === 'string' ? enc.encode(f.data) : f.data;
    const crc = crc32(data);
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, 0, true);
    lh.setUint16(10, dTime, true); lh.setUint16(12, dDate, true); lh.setUint32(14, crc, true);
    lh.setUint32(18, data.length, true); lh.setUint32(22, data.length, true); lh.setUint16(26, name.length, true); lh.setUint16(28, 0, true);
    parts.push(new Uint8Array(lh.buffer), name, data);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(10, 0, true);
    ch.setUint16(12, dTime, true); ch.setUint16(14, dDate, true); ch.setUint32(16, crc, true);
    ch.setUint32(20, data.length, true); ch.setUint32(24, data.length, true); ch.setUint16(28, name.length, true);
    ch.setUint16(30, 0, true); ch.setUint16(32, 0, true); ch.setUint16(34, 0, true); ch.setUint16(36, 0, true); ch.setUint32(38, 0, true); ch.setUint32(42, offset, true);
    central.push(new Uint8Array(ch.buffer), name);
    offset += 30 + name.length + data.length;
  }
  const cdSize = central.reduce((a, c) => a + c.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
  end.setUint32(12, cdSize, true); end.setUint32(16, offset, true);
  return new Blob([...parts, ...central, new Uint8Array(end.buffer)], { type: mime });
}
const xmlEsc = (s) => String(s ?? '').replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
function colName(i) { let s = ''; i++; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; }
function excelSerial(iso) { const [y, m, d] = iso.split('-').map(Number); return (Date.UTC(y, m - 1, d) - Date.UTC(1899, 11, 30)) / 864e5; }
function sheetXml(rows, widths, opts = {}) {
  const lastCol = colName(Math.max(1, ...rows.map((r) => r.length)) - 1);
  const body = rows.map((r, ri) => `<row r="${ri + 1}">${r.map((c, ci) => {
    const ref = colName(ci) + (ri + 1);
    const cell = c && typeof c === 'object' ? c : { v: c };
    const s = cell.s != null ? ` s="${cell.s}"` : '';
    if (cell.date) return `<c r="${ref}" s="3"><v>${excelSerial(cell.date)}</v></c>`;
    if (cell.v === '' || cell.v == null) return cell.s != null ? `<c r="${ref}"${s}/>` : '';
    return `<c r="${ref}" t="inlineStr"${s}><is><t xml:space="preserve">${xmlEsc(cell.v)}</t></is></c>`;
  }).join('')}</row>`).join('');
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheetViews><sheetView workbookViewId="0"><pane ${opts.freezeCols ? `xSplit="${opts.freezeCols}" ` : ''}ySplit="1" topLeftCell="${opts.freezeCols ? colName(opts.freezeCols) : 'A'}2" activePane="${opts.freezeCols ? 'bottomRight' : 'bottomLeft'}" state="frozen"/></sheetView></sheetViews>
<sheetFormatPr defaultRowHeight="15"/>
<cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>
<sheetData>${body}</sheetData>${opts.filter ? `<autoFilter ref="A1:${lastCol}${rows.length}"/>` : ''}
</worksheet>`;
}
function buildXlsx() {
  const items = reportItems().slice().reverse();
  const order = etabOrder();
  const s1 = [[{ v: 'Date', s: 1 }, { v: 'Mois', s: 1 }, { v: 'Département', s: 1 }, { v: 'ESSMS', s: 1 }, { v: 'Réalisation', s: 1 }, { v: 'Type', s: 1 }, { v: 'Notes', s: 1 }]];
  for (const i of items) {
    const e = etabById(i.etab) || {};
    const [y, m] = i.date.split('-').map(Number);
    s1.push([{ date: i.date }, { v: `${y}-${pad(m)} ${MOIS[m - 1]}`, s: 2 }, { v: e.dept || (i.etab === 'asso' ? 'Association' : ''), s: 2 }, { v: etabName(i.etab), s: 2 }, { v: i.titre, s: 2 }, { v: i.type, s: 2 }, { v: i.note || '', s: 2 }]);
  }
  // Tableau ESSMS × mois, de janvier 2026 à décembre de l'année la plus récente (au moins 2027)
  const lastYear = Math.max(2027, ...items.map((i) => +i.date.slice(0, 4)));
  const firstYear = Math.min(2026, ...items.map((i) => +i.date.slice(0, 4)));
  const months = [];
  for (let y = firstYear; y <= lastYear; y++) for (let m = 1; m <= 12; m++) months.push(`${y}-${pad(m)}`);
  const s2 = [[{ v: 'ESSMS', s: 1 }, { v: 'Département', s: 1 }, ...months.map((k) => ({ v: `${MOIS[+k.slice(5) - 1]} ${k.slice(0, 4)}`, s: 1 }))]];
  const rowsFor = [...order];
  const known = new Set(order.map((e) => e.id));
  if (items.some((i) => !known.has(i.etab))) rowsFor.push({ id: '', nom: 'Sans établissement', dept: '', orphan: true });
  for (const e of rowsFor) {
    const mine = items.filter((i) => (e.orphan ? !known.has(i.etab) : i.etab === e.id));
    s2.push([{ v: e.nom, s: 2 }, { v: e.dept || (e.id === 'asso' ? 'Association' : ''), s: 2 }, ...months.map((k) => {
      const list = mine.filter((i) => i.date.startsWith(k)).map((i) => '• ' + i.titre);
      return { v: list.join('\n'), s: 2 };
    })]);
  }
  const files = [
    { name: '[Content_Types].xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>' },
    { name: '_rels/.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>' },
    { name: 'xl/workbook.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Réalisations" sheetId="1" r:id="rId1"/><sheet name="Par ESSMS et par mois" sheetId="2" r:id="rId2"/></sheets><definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">'Réalisations'!$A$1:$G$${s1.length}</definedName></definedNames></workbook>` },
    { name: 'xl/_rels/workbook.xml.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>' },
    { name: 'xl/styles.xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/><family val="2"/></font><font><b/><sz val="11"/><name val="Calibri"/><family val="2"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFCEDBE"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf><xf numFmtId="14" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment vertical="top"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>' },
    { name: 'xl/worksheets/sheet1.xml', data: sheetXml(s1, [12, 18, 13, 34, 60, 10, 40], { filter: true }) },
    { name: 'xl/worksheets/sheet2.xml', data: sheetXml(s2, [34, 13, ...months.map(() => 32)], { freezeCols: 2 }) }
  ];
  return zipStore(files, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
}

/* ---------- Fichiers : téléchargement / partage ---------- */
const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
async function deliverFile(blob, name) {
  if (isIOS() && navigator.canShare) {
    const file = new File([blob], name, { type: blob.type });
    if (navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: name }); return true; } catch (e) { if (e.name === 'AbortError') return false; }
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  return true;
}
const backupPayload = () => ({ app: 'tableau-de-bord', type: 'sauvegarde', version: 1, exportedAt: new Date().toISOString(), state });
async function downloadBackup() {
  const blob = new Blob([JSON.stringify(backupPayload(), null, 1)], { type: 'application/json' });
  const ok = await deliverFile(blob, `tableau-de-bord-sauvegarde-${todayIso()}.json`);
  if (ok) { meta.lastDownload = new Date().toISOString(); saveMeta(); render(); toast('📦 Sauvegarde téléchargée.'); }
}
async function importJson(file) {
  let data;
  try { data = JSON.parse(await file.text()); } catch { toast('⚠️ Ce fichier n’est pas lisible.'); return; }
  if (!data || data.app !== 'tableau-de-bord') { toast('⚠️ Ce fichier ne vient pas de l’appli.'); return; }
  if (data.type === 'sauvegarde') {
    if (!confirm('Restaurer cette sauvegarde ? Les données actuelles de l’appli seront remplacées par celles du fichier.')) return;
    state = normalize(data.state);
    save(); render(); toast('✓ Sauvegarde restaurée.');
    return;
  }
  if (data.type === 'donnees-initiales') {
    const [nE, nT, nJ] = mergeInitial(data);
    save(); render();
    toast(`✓ Importé : ${nE} établissements, ${nT} tâches, ${nJ} échéances.`);
    return;
  }
  toast('⚠️ Type de fichier inconnu.');
}
function mergeInitial(data) {
  {
    let nE = 0, nT = 0, nJ = 0;
    for (const e of data.etabs || []) {
      if (state.etabs.some((x) => x.id === e.id)) continue;
      const i = state.etabs.findIndex((x) => x.id === 'asso');
      state.etabs.splice(i < 0 ? state.etabs.length : i, 0, { id: e.id, nom: e.nom, dept: e.dept || '', note: e.note || '' });
      nE++;
    }
    for (const e of data.etabs || []) { const x = etabById(e.id); if (x && e.note && !x.note) x.note = e.note; }
    for (const t of data.tasks || []) { if (state.tasks.some((x) => x.id === t.id)) continue; state.tasks.push(normTask(t)); nT++; }
    for (const j of data.jalons || []) { if (state.jalons.some((x) => x.id === j.id)) continue; state.jalons.push(j); nJ++; }
    return [nE, nT, nJ];
  }
}

/* ---------- Sauvegarde automatique dans un dossier (Windows, Edge/Chrome) ---------- */
const backup = { status: 'unsupported', dir: null, timer: null };
function idb() {
  return new Promise((res, rej) => {
    const r = indexedDB.open('tableau-de-bord', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function idbGet(k) { const db = await idb(); return new Promise((res, rej) => { const q = db.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); }); }
async function idbSet(k, v) { const db = await idb(); return new Promise((res, rej) => { const tx = db.transaction('kv', 'readwrite'); tx.objectStore('kv').put(v, k); tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); }); }
async function initBackup() {
  if (window.MODE_FICHIER || !('showDirectoryPicker' in window)) { backup.status = 'unsupported'; return; }
  try {
    backup.dir = await idbGet('dossier');
    if (!backup.dir) { backup.status = 'none'; return; }
    const p = await backup.dir.queryPermission({ mode: 'readwrite' });
    backup.status = p === 'granted' ? 'granted' : 'prompt';
    if (backup.status === 'granted') writeBackup();
  } catch { backup.status = 'none'; }
}
async function chooseBackupDir() {
  try {
    const dir = await window.showDirectoryPicker({ id: 'tableau-de-bord', mode: 'readwrite', startIn: 'documents' });
    backup.dir = dir;
    await idbSet('dossier', dir);
    backup.status = 'granted';
    await writeBackup();
    toast(`💾 Sauvegarde automatique activée dans « ${dir.name} ».`);
  } catch (e) { if (e.name !== 'AbortError') toast('⚠️ ' + e.message); }
  render();
}
async function reactivateBackup() {
  if (!backup.dir) return chooseBackupDir();
  try {
    const p = await backup.dir.requestPermission({ mode: 'readwrite' });
    backup.status = p === 'granted' ? 'granted' : 'prompt';
    if (p === 'granted') { await writeBackup(); toast('💾 Sauvegarde automatique réactivée.'); }
  } catch (e) { toast('⚠️ ' + e.message); }
  render();
}
function scheduleBackup() {
  if (backup.status !== 'granted') return;
  clearTimeout(backup.timer);
  backup.timer = setTimeout(writeBackup, 1500);
}
async function writeFileIn(dir, name, text) {
  const fh = await dir.getFileHandle(name, { create: true });
  const w = await fh.createWritable();
  await w.write(text);
  await w.close();
}
async function writeBackup() {
  if (!backup.dir) return;
  try {
    const text = JSON.stringify(backupPayload(), null, 1);
    await writeFileIn(backup.dir, 'tableau-de-bord-sauvegarde.json', text);
    await writeFileIn(backup.dir, `tableau-de-bord-${todayIso()}.json`, text); // une copie par jour
    // On garde les 30 dernières copies journalières
    const daily = [];
    for await (const [name] of backup.dir.entries()) if (/^tableau-de-bord-\d{4}-\d{2}-\d{2}\.json$/.test(name)) daily.push(name);
    daily.sort();
    for (const name of daily.slice(0, Math.max(0, daily.length - 30))) await backup.dir.removeEntry(name);
    meta.lastAutoBackup = new Date().toISOString();
    saveMeta();
  } catch (e) {
    backup.status = 'prompt';
    if (ui.view === 'jour' || ui.view === 'reglages') render();
  }
}

/* ---------- Vue : Réglages ---------- */
function viewReglages() {
  const st = { unsupported: 'Cliquez sur « Faire une copie de sauvegarde » : un fichier est enregistré dans votre dossier Téléchargements.', none: 'Pas encore de dossier choisi.', prompt: `Dossier « ${esc(backup.dir && backup.dir.name)} » : en attente de votre accord.`, granted: `Active dans le dossier « ${esc(backup.dir && backup.dir.name)} »${meta.lastAutoBackup ? ` — dernière copie le ${esc(fmtShortY(meta.lastAutoBackup.slice(0, 10)))} à ${esc(new Date(meta.lastAutoBackup).toTimeString().slice(0, 5))}` : ''}.` }[backup.status];
  return `<header class="page-head"><div><h1>⚙️ Réglages</h1><p class="muted">Vos données sont enregistrées automatiquement sur cet appareil, à chaque modification.</p></div></header>
  <div class="grid">
    <section class="card accent-green col-6"><h2>💾 Sauvegarde</h2>
      <p>${window.MODE_FICHIER ? '' : '<strong>Copie automatique dans un dossier :</strong> '}${st}</p>
      <p class="small muted ${window.MODE_FICHIER ? 'hidden' : ''}">L’appli y écrit <em>tableau-de-bord-sauvegarde.json</em> à chaque modification, plus une copie par jour (les 30 dernières sont gardées).</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px">
        ${backup.status === 'unsupported' ? '' : `<button type="button" class="btn green sm" data-act="backup-choose">${backup.dir ? 'Changer de dossier' : 'Choisir le dossier'}</button>`}
        ${backup.status === 'prompt' ? '<button type="button" class="btn yellow sm" data-act="backup-reactivate">Réactiver</button>' : ''}
      </div>
      <p><strong>Copie manuelle :</strong> ${meta.lastDownload ? `dernière le ${esc(fmtShortY(meta.lastDownload.slice(0, 10)))}` : 'jamais faite'}. Un rappel s’affiche chaque semaine.</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button type="button" class="btn yellow sm" data-act="download-backup">📦 Faire une copie de sauvegarde</button>
        <button type="button" class="btn sm" data-act="import-json">Restaurer une copie de sauvegarde</button>
      </div>
      <p class="small muted">Si un jour vos données disparaissent (navigateur réinitialisé, nouvel ordinateur), cliquez sur « Restaurer » et choisissez votre dernière copie.</p>
    </section>

    ${window.MODE_FICHIER ? `<section class="card accent-blue col-6 steps-help"><h2>🖥️ Icône sur le bureau</h2>
      <ol class="small"><li>Dans l’Explorateur, faites un clic droit sur <strong>Mon-tableau-de-bord.html</strong>.</li>
      <li>Windows 11 : <strong>Afficher d’autres options</strong>, puis <strong>Envoyer vers → Bureau (créer un raccourci)</strong>.</li>
      <li>Double-cliquez sur le raccourci pour ouvrir l’appli.</li></ol>
      <p class="small muted">Vos données sont gardées dans le navigateur de cet ordinateur. Faites une copie de sauvegarde de temps en temps.</p></section>` : `<section class="card accent-blue col-6 steps-help"><h2>📲 Installer l’appli</h2>
      <p class="small"><strong>Sur Windows (Edge) :</strong></p><ol class="small"><li>Menu <kbd>…</kbd> → <strong>Applications</strong> → <strong>Installer cette application</strong>.</li><li>Cochez « Créer un raccourci sur le Bureau ».</li></ol>
      <p class="small"><strong>Sur Windows (Chrome) :</strong> icône d’installation dans la barre d’adresse, ou menu <kbd>⋮</kbd> → <strong>Caster, enregistrer et partager → Installer la page en tant qu’application</strong>.</p>
      <p class="small"><strong>Sur iPhone (Safari) :</strong></p><ol class="small"><li>Bouton <strong>Partager</strong> (carré avec une flèche).</li><li><strong>Sur l’écran d’accueil</strong> → <strong>Ajouter</strong>.</li></ol>
      <p class="small muted">Une fois installée, l’appli marche sans internet. Vos données restent sur chaque appareil.</p>
    </section>`}

    <section class="card col-12"><div class="card-head"><h2>🏢 Établissements</h2><button type="button" class="btn sm" data-act="add-etab">＋ Ajouter</button></div>
      <p class="small muted">Nom · département · note (affichée en haut du groupe). Modifications enregistrées automatiquement.</p>
      ${etabOrder().map((e) => `<div class="etab-row">
        <input type="text" value="${esc(e.nom)}" data-etab="${esc(e.id)}" data-field="nom" aria-label="Nom">
        <input type="text" value="${esc(e.dept)}" data-etab="${esc(e.id)}" data-field="dept" aria-label="Département" placeholder="Dépt">
        <input type="text" class="wide" value="${esc(e.note)}" data-etab="${esc(e.id)}" data-field="note" aria-label="Note" placeholder="Note">
        ${e.id === 'asso' ? '<span></span>' : `<button type="button" class="icon-btn" data-act="del-etab" data-id="${esc(e.id)}" aria-label="Supprimer ${esc(e.nom)}">🗑️</button>`}
      </div>`).join('')}
    </section>

    <section class="card col-12"><div class="card-head"><h2>🏛️ Grandes échéances (évaluations HAS…)</h2><button type="button" class="btn sm" data-act="add-jalon">＋ Ajouter</button></div>
      ${state.jalons.length ? `<ul class="list">${[...state.jalons].sort((a, b) => (a.date < b.date ? -1 : 1)).map((j) => `<li class="item" style="border-left-color:var(--yellow)"><div class="body"><div class="title">${esc(j.titre)}</div><div class="meta"><span class="chip outline">${esc(etabName(j.etab))}</span><span class="chip blue">${esc(j.label || fmtShortY(j.date))}</span></div></div><button type="button" class="icon-btn" data-act="del-jalon" data-id="${esc(j.id)}" aria-label="Supprimer">🗑️</button></li>`).join('')}</ul>` : '<p class="empty">Aucune.</p>'}
    </section>

    <section class="card col-12"><h2>🧹 Tout effacer</h2><p class="small muted">Supprime toutes les données de l’appli sur cet appareil. Téléchargez une sauvegarde avant !</p>
      <button type="button" class="btn danger sm" data-act="reset">Tout effacer sur cet appareil</button></section>
  </div>`;
}
function jalonForm() {
  openModal(`<form method="dialog" data-form="jalon"><h2>Nouvelle grande échéance</h2>
    <label class="field"><span>Intitulé</span><input type="text" name="titre" required placeholder="ex. Évaluation HAS — …"></label>
    <div class="field-row"><label class="field"><span>Établissement</span><select name="etab">${etabOptions('asso')}</select></label>
    <label class="field"><span>Date (approximative si besoin)</span><input type="date" name="date" required></label></div>
    <label class="field"><span>Libellé affiché (facultatif)</span><input type="text" name="label" placeholder="ex. S2 2027"></label>
    <div class="actions"><button type="button" class="btn ghost" data-act="close-modal">Annuler</button><button type="submit" class="btn primary">Ajouter</button></div></form>`);
}

/* ---------- Modale ---------- */
function openModal(html) {
  const m = $('#modal');
  m.innerHTML = html;
  if (!m.open) m.showModal();
  const first = m.querySelector('input[type=text], input:not([type=hidden]), select, textarea');
  if (first) setTimeout(() => first.focus(), 30);
}
function closeModal() { const m = $('#modal'); if (m.open) m.close(); m.innerHTML = ''; }

/* ---------- Gestion des actions ---------- */
let pendingJsonPick = null;
document.addEventListener('click', async (ev) => {
  const el = ev.target.closest('[data-act]');
  if (!el) return;
  const act = el.dataset.act;
  const id = el.dataset.id;
  const task = id ? state.tasks.find((t) => t.id === id) : null;
  if (el.tagName === 'A') ev.preventDefault();
  switch (act) {
    case 'go': go(el.dataset.view); break;
    case 'toggle-task': {
      if (!task) break;
      task.done = !task.done;
      task.doneDate = task.done ? todayIso() : '';
      save(); render();
      if (task.done && task.star) toast('⭐ Terminé et gardé pour votre rapport !');
      else if (task.done) toast('✓ Bien joué !');
      break;
    }
    case 'engage': {
      if (!task) break;
      const t = todayIso();
      if (task.jour === t) { task.jour = ''; toast('Retirée de l’engagement du jour.'); } else { task.jour = t; task.reports = 0; toast('📌 Ajoutée à votre engagement du jour.'); }
      save(); render(); break;
    }
    case 'star': if (task) { task.star = !task.star; save(); render(); } break;
    case 'edit-task': if (task) taskForm(task, false); break;
    case 'new-task': taskForm(normTask({ etab: ui.fEtab || 'asso' }), true); break;
    case 'new-done': taskForm(normTask({ done: true, doneDate: todayIso(), star: true }), true); break;
    case 'delete-task': {
      const form = $('#modal form');
      const t = state.tasks.find((x) => x.id === form.dataset.id);
      if (t && confirm(`Supprimer définitivement « ${t.titre} » ?`)) { state.tasks = state.tasks.filter((x) => x !== t); save(); closeModal(); render(); }
      break;
    }
    case 'hide': {
      if (!task) break;
      task.cache = true;
      if (task.jour === todayIso()) task.jour = '';
      save(); render();
      toast('😮‍💨 Pas votre tension : tâche retirée.', () => { task.cache = false; save(); render(); });
      break;
    }
    case 'unhide': if (task) { task.cache = false; save(); render(); } break;
    case 'pick-tasks': pickTasks(); break;
    case 'close-modal': closeModal(); break;
    case 'habit-toggle': {
      const h = state.habits.find((x) => x.id === id);
      if (!h) break;
      const d = el.dataset.d;
      if (h.log[d]) delete h.log[d]; else h.log[d] = true;
      save(); render(); break;
    }
    case 'new-habit': habitForm({ id: uid(), nom: '', jours: [1, 2, 3, 4, 5], log: {}, createdAt: todayIso() }, true); break;
    case 'edit-habit': { const h = state.habits.find((x) => x.id === id); if (h) habitForm(h, false); break; }
    case 'delete-habit': {
      const fid = $('#modal form').dataset.id;
      if (confirm('Supprimer cette habitude et son historique ?')) { state.habits = state.habits.filter((x) => x.id !== fid); save(); closeModal(); render(); }
      break;
    }
    case 'new-goal': goalForm(normalize({ goals: [{ id: uid() }] }).goals[0], true); break;
    case 'edit-goal': { const g = state.goals.find((x) => x.id === id); if (g) goalForm(g, false); break; }
    case 'delete-goal': {
      const fid = $('#modal form').dataset.id;
      if (confirm('Supprimer cet objectif ?')) { state.goals = state.goals.filter((x) => x.id !== fid); save(); closeModal(); render(); }
      break;
    }
    case 'goal-inc': { const g = state.goals.find((x) => x.id === id); if (g) { g.actuel = Math.round(((Number(g.actuel) || 0) + Number(el.dataset.n)) * 100) / 100; updateGoalDone(g); save(); render(); } break; }
    case 'step-toggle': {
      const g = state.goals.find((x) => x.id === id); const s = g && g.etapes.find((e) => e.id === el.dataset.step);
      if (s) { s.done = !s.done; s.doneDate = s.done ? todayIso() : ''; updateGoalDone(g); save(); render(); }
      break;
    }
    case 'step-del': { const g = state.goals.find((x) => x.id === id); if (g) { g.etapes = g.etapes.filter((e) => e.id !== el.dataset.step); updateGoalDone(g); save(); render(); } break; }
    case 'import-ics': $('#file-ics').value = ''; $('#file-ics').click(); break;
    case 'clear-ics': if (confirm('Effacer l’agenda importé ?')) { state.agenda = { events: [], fileName: '', importedAt: '' }; save(); render(); } break;
    case 'import-json': $('#file-json').value = ''; $('#file-json').click(); break;
    case 'dismiss-import': meta.importDismissed = true; saveMeta(); render(); break;
    case 'dismiss-backup-setup': meta.backupSetupDismissed = true; saveMeta(); render(); break;
    case 'download-backup': downloadBackup(); break;
    case 'backup-choose': chooseBackupDir(); break;
    case 'backup-reactivate': reactivateBackup(); break;
    case 'export-xlsx': {
      const ok = await deliverFile(buildXlsx(), `rapport-activite-${todayIso()}.xlsx`);
      if (ok) toast('📊 Fichier Excel créé.');
      break;
    }
    case 'all-due': ui.allDue = !ui.allDue; render(); break;
    case 'year': ui.year += Number(el.dataset.n); ui.selDay = null; render(); break;
    case 'day': ui.selDay = el.dataset.d; render(); break;
    case 'add-etab': {
      const nom = prompt('Nom du nouvel établissement :');
      if (nom && nom.trim()) {
        const i = state.etabs.findIndex((x) => x.id === 'asso');
        state.etabs.splice(i < 0 ? state.etabs.length : i, 0, { id: 'e-' + uid(), nom: nom.trim(), dept: '', note: '' });
        save(); render();
      }
      break;
    }
    case 'del-etab': {
      const e = etabById(id);
      const n = state.tasks.filter((t) => t.etab === id).length;
      if (e && confirm(`Supprimer « ${e.nom} » ?${n ? ` Ses ${n} tâche(s) passeront dans « Association ».` : ''}`)) {
        state.tasks.forEach((t) => { if (t.etab === id) t.etab = 'asso'; });
        state.goals.forEach((g) => { if (g.etab === id) g.etab = ''; });
        state.jalons.forEach((j) => { if (j.etab === id) j.etab = 'asso'; });
        state.etabs = state.etabs.filter((x) => x.id !== id);
        if (ui.fEtab === id) ui.fEtab = '';
        save(); render();
      }
      break;
    }
    case 'add-jalon': jalonForm(); break;
    case 'del-jalon': if (confirm('Supprimer cette échéance ?')) { state.jalons = state.jalons.filter((j) => j.id !== id); save(); render(); } break;
    case 'reset':
      if (confirm('Tout effacer sur cet appareil ? Cette action est définitive.') && confirm('Vraiment sûre ? Pensez à télécharger une sauvegarde avant.')) {
        state = defaultState(); meta = {}; saveMeta(); save(); render(); toast('Données effacées.');
      }
      break;
    default: break;
  }
});

document.addEventListener('submit', (ev) => {
  const form = ev.target.closest('form[data-form]');
  if (!form) return;
  ev.preventDefault();
  const kind = form.dataset.form;
  if (kind === 'task') submitTaskForm(form);
  else if (kind === 'pick') submitPick(form);
  else if (kind === 'quick-task') {
    const fd = new FormData(form);
    const titre = String(fd.get('titre') || '').trim();
    if (!titre) return;
    state.tasks.push(normTask({ titre, etab: fd.get('etab') || 'asso', jour: todayIso() }));
    save(); render();
    setTimeout(() => { const i = $('form[data-form="quick-task"] input[name="titre"]'); if (i) i.focus(); }, 0);
  } else if (kind === 'habit') {
    const fd = new FormData(form);
    const isNew = form.dataset.new === '1';
    let h = state.habits.find((x) => x.id === form.dataset.id);
    if (!h) h = { id: form.dataset.id, log: {}, createdAt: todayIso() };
    h.nom = String(fd.get('nom') || '').trim() || 'Habitude';
    h.jours = fd.getAll('jours').map(Number);
    if (!h.jours.length) h.jours = [1, 2, 3, 4, 5];
    if (isNew) state.habits.push(h);
    save(); closeModal(); render();
  } else if (kind === 'goal') submitGoalForm(form);
  else if (kind === 'step') {
    const g = state.goals.find((x) => x.id === form.dataset.id);
    const t = String(new FormData(form).get('t') || '').trim();
    if (g && t) { g.etapes.push({ id: uid(), t, done: false, doneDate: '' }); updateGoalDone(g); save(); render(); }
  } else if (kind === 'jalon') {
    const fd = new FormData(form);
    state.jalons.push({ id: 'j-' + uid(), titre: String(fd.get('titre')).trim(), etab: fd.get('etab'), date: fd.get('date'), label: String(fd.get('label') || '').trim() });
    save(); closeModal(); render();
  }
});

document.addEventListener('input', (ev) => {
  const el = ev.target;
  if (el.id === 'q') { ui.q = el.value; renderTaskList(); }
});
document.addEventListener('change', (ev) => {
  const el = ev.target;
  if (el.id === 'f-etab') { ui.fEtab = el.value; renderTaskList(); }
  else if (el.id === 'f-statut') { ui.fStatut = el.value; renderTaskList(); }
  else if (el.id === 'f-done') { ui.showDone = el.checked; renderTaskList(); }
  else if (el.id === 'f-hidden') { ui.showHidden = el.checked; renderTaskList(); }
  else if (el.dataset.etab) {
    const e = etabById(el.dataset.etab);
    if (e) { e[el.dataset.field] = el.value.trim(); if (el.dataset.field === 'nom' && !e.nom) e.nom = 'Sans nom'; save(); }
  } else if (el.dataset.goalVal) {
    const g = state.goals.find((x) => x.id === el.dataset.goalVal);
    if (g) { g.actuel = Number(el.value) || 0; updateGoalDone(g); save(); render(); }
  } else if (el.name === 'type' && el.closest('form[data-form="goal"]')) syncGoalType();
  else if (el.id === 'file-json' && el.files[0]) importJson(el.files[0]);
  else if (el.id === 'file-ics' && el.files[0]) importIcs(el.files[0]).catch((e) => toast('⚠️ Lecture impossible : ' + e.message));
});
$('#modal').addEventListener('click', (ev) => { if (ev.target === $('#modal')) closeModal(); });
$('#modal').addEventListener('close', () => { $('#modal').innerHTML = ''; });

/* Changement de jour pendant que l'appli est ouverte */
function checkDay() { if (todayIso() !== currentDay) { rollover(); render(); } }
setInterval(checkDay, 60 * 1000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkDay(); });
window.addEventListener('hashchange', () => { const v = location.hash.slice(1); if (VIEWS.some(([id]) => id === v) && v !== ui.view) { ui.view = v; render(); } });
// Si les données changent dans un autre onglet, on recharge
window.addEventListener('storage', (e) => { if (e.key === KEY) { load(); render(); } });

/* ---------- Démarrage ---------- */
(async function start() {
  const premiereFois = !localStorage.getItem(KEY);
  load();
  if (premiereFois && window.DONNEES_INITIALES) { mergeInitial(window.DONNEES_INITIALES); meta.importDismissed = true; saveMeta(); save(); }
  if (!meta.firstUse) { meta.firstUse = todayIso(); saveMeta(); }
  rollover();
  const v = location.hash.slice(1);
  if (VIEWS.some(([id]) => id === v)) ui.view = v;
  render();
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  await initBackup();
  render();
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
})();
