import { simulate, TYPES } from './src/sim.js';

const $ = (id) => document.getElementById(id);
const COLS = [['waiting', 'Waiting'], ['ready', 'Ready'], ['active', 'Active'], ['done', 'Done'], ['dead', 'Dead']];
const ICON = { email: 'em', thumbnail: 'th', report: 'rp', webhook: 'wh' };
let run, playing = null;

function build() {
  const w = +$('workers').value, j = +$('jobs').value; $('wo').textContent = w; $('jo').textContent = j;
  run = simulate({ workers: w, jobs: j, seed: 5 }); $('t').max = run.frames.length - 1; $('t').value = Math.min($('t').value, run.frames.length - 1); draw();
}
function draw() {
  const f = run.frames[+$('t').value]; $('clock').textContent = (f.t / 1000).toFixed(0) + 's';
  $('cols').innerHTML = COLS.map(([k, name]) => {
    const js = f.jobs.filter((x) => x.state === k);
    return `<section class="col" style="--c:var(--${k})"><h3>${name}<span>${js.length}</span></h3><div class="chips">${js.map((x) => `<span class="chip ${x.priority ? 'u' : ''} ${x.attempts > 1 ? 'r2' : ''}" title="${x.type}, attempt ${x.attempts}"><i>${ICON[x.type]}</i>${x.id}</span>`).join('')}</div></section>`;
  }).join('');
  const last = run.frames.at(-1).counts;
  $('sum').innerHTML = `<span>busy workers <b>${f.busy}</b></span><span>finished in <b>${(run.frames.at(-1).t / 1000).toFixed(0)}s</b></span><span>done <b>${last.done}</b></span><span>dead <b>${last.dead}</b></span><span>chip: type code and job id, green edge = urgent, underline = retried</span>`;
}
function stop() { clearInterval(playing); playing = null; $('play').textContent = 'Play'; }
$('play').onclick = () => {
  if (playing) return stop(); if (+$('t').value >= +$('t').max) $('t').value = 0; $('play').textContent = 'Pause';
  playing = setInterval(() => { if (+$('t').value >= +$('t').max) return stop(); $('t').value = +$('t').value + 1; draw(); }, 250);
};
$('t').oninput = draw; $('workers').oninput = $('jobs').oninput = build;
$('theme').onclick = () => { const d = document.documentElement; d.dataset.theme = d.dataset.theme === 'dark' ? '' : 'dark'; };
build(); window.__ready = true; window.__set = (v) => { $('t').value = v; draw(); };
