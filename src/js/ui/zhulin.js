/* Bamboo folio: decorative surfaces mount only for the equipped zhulin skin. */
import { state } from '../core/store.js';
import { onSkinApplied } from './skin.js';

let unmount;
const digits = '〇一二三四五六七八九';
function dayNumber(day) {
  if (day < 10) return digits[day];
  if (day < 100) return `${day >= 20 ? digits[Math.floor(day / 10)] : ''}十${day % 10 ? digits[day % 10] : ''}`;
  return String(day);
}

function mount() {
  const home = document.querySelector('#home > .home-inner');
  const game = document.getElementById('game');
  const modes = document.getElementById('modeGrid');
  const title = home.querySelector('.htitle-wrap');
  const nodes = [];
  function insert(parent, position, html) {
    const node = document.createRange().createContextualFragment(html).firstElementChild;
    parent.insertAdjacentElement(position,node);
    nodes.push(node);
    return node;
  }
  insert(home,'afterbegin',`<div class="zg-mast"><span><b>竹</b> 时代少年团 · 经纪人模拟器</span><small>水墨限定 / 卷一</small></div>`);
  insert(title,'afterbegin',`<div class="zg-art" aria-hidden="true"><span class="zg-figure"></span><span class="zg-mist"></span><span class="zg-plate">壹 · 幽篁听雨图</span></div>`);
  insert(title,'beforeend',`<div class="zg-cover"><div class="zg-kicker"><i></i> 幽篁小筑　/　卷首</div>
    <h2>竹林<span>幽语</span></h2><p>风过有声，竹影无言。</p><small>在竹影落满一页以前，<br>替七个人写下一天。</small><span class="zg-seal" aria-hidden="true">听<br>竹</span></div>`);
  insert(modes,'beforebegin',`<div class="zg-rule"><b>第一折</b><span>提笔 · 选一段行程</span><i></i><small>01 / OPEN THE FOLIO</small></div>`);
  const banner = insert(game.querySelector('.layout'),'beforebegin',`<div class="zg-ledger">
    <div><div class="zg-kicker"><i></i> 幽篁手记 / DAILY FOLIO</div><b class="zg-day">第 一 日</b></div>
    <div class="zg-ledger-r"><span class="zg-ticks" aria-hidden="true"></span><span class="zg-seal zg-status" role="status">未排完</span></div></div>`);
  const slots = document.getElementById('slots');
  const topbar = document.getElementById('topbar');
  const ticks = banner.querySelector('.zg-ticks');
  const label = banner.querySelector('.zg-status');
  const day = banner.querySelector('.zg-day');
  const sync = () => {
    const cues = state.slots;
    const n = state.slotCount;
    if (ticks.children.length !== n) ticks.replaceChildren(...Array.from({length:n}, () => document.createElement('i')));
    for (let i=0; i<n; i++) ticks.children[i].toggleAttribute('data-written', Boolean(cues[i]));
    const status = state.executing ? 'live' : cues.length && cues.every(Boolean) ? 'ready' : 'draft';
    banner.dataset.folio = status;
    const next = { live:'行程执行中', ready:'档期排满', draft:'档期未排完' }[status];
    if (label.textContent !== next) label.textContent = next;
    day.textContent = `第 ${dayNumber(state.day)} 日`;
  };
  const observer = new MutationObserver(sync);
  observer.observe(slots,{childList:true});
  observer.observe(topbar,{childList:true});
  sync();
  const giveKeyboard = () => {
    const first = modes.querySelector(':scope > .featured');
    if (!first || first.hasAttribute('tabindex') || first.hasAttribute('role')) return;
    first.setAttribute('tabindex','0');
    first.setAttribute('role','button');
    first.setAttribute('data-zg-key','');
  };
  const activate = e => {
    if (!e.target.matches('[data-zg-key]') || !['Enter',' '].includes(e.key)) return;
    e.preventDefault();
    if (!e.repeat) e.target.click();
  };
  const homeObserver = new MutationObserver(giveKeyboard);
  homeObserver.observe(modes,{childList:true});
  modes.addEventListener('keydown',activate);
  giveKeyboard();
  return () => {
    observer.disconnect();
    homeObserver.disconnect();
    modes.removeEventListener('keydown',activate);
    const first = modes.querySelector('[data-zg-key]');
    for (const attr of ['tabindex','role','data-zg-key']) first?.removeAttribute(attr);
    nodes.forEach(node => node.remove());
  };
}

export function initZhulin() {
  onSkinApplied(id => {
    if (id === 'zhulin' && !unmount) unmount = mount();
    else if (id !== 'zhulin' && unmount) { unmount(); unmount = undefined; }
  });
}
