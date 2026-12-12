/* Presentation only: the console reads schedule state but never mutates it.
   Mount custom surfaces only while onair is active; keep original controls and handlers. */
import { state } from '../core/store.js';
import { ACTIVITIES } from '../data/activities.js';
import { onSkinApplied } from './skin.js';

const byId = id => document.getElementById(id);
const two = n => String(n).padStart(2, '0');
const trackByActivity = new Map(ACTIVITIES.map(({ id, type }) => [id, type]));
const meter = '<span class="oa-vu" aria-hidden="true">' + '<i></i>'.repeat(12) + '</span>';
let release;

function mount() {
  const nodes = [];
  const add = (where, position, template) => {
    const node = document.createRange().createContextualFragment(template).firstElementChild;
    where.insertAdjacentElement(position, node);
    nodes.push(node);
    return node;
  };

  const home = document.querySelector('#home > .home-inner');
  const title = home.querySelector('.htitle-wrap');
  add(home, 'afterbegin', `<div class="oa-mast">
    <span class="oa-wordmark"><i></i>TNT<span> / </span>STUDIO</span>
    <span>夜间制作 <b>CONTROL ROOM</b></span>
    <span class="oa-mast-edition">皮肤档案 <b>№ 010</b></span>
  </div>`);
  add(title, 'beforeend', `<div class="oa-issue">
    <p class="oa-kicker"><b>TX–07</b><span></span> 第十号限定信号</p>
    <h2 class="oa-title"><span>开播前</span><span>七秒<span class="oa-period">.</span></span></h2>
    <p class="oa-deck">观众看到舞台。<br>你看到舞台亮起之前。</p>
    <div class="oa-issue-foot"><b>−00:07</b><span>SEVEN SECONDS<br>TO TRANSMISSION</span></div>
  </div>`);
  const monitor = add(title, 'afterend', `<figure class="oa-monitor" data-feed="1" aria-label="导播预监">
    <div class="oa-monitor-bus"><span><i></i> <b>PREVIEW</b></span><span>1920 × 1080 <b>25P</b></span></div>
    <div class="oa-picture" role="img" aria-label="空舞台上亮起七束蓝白色追光">
      <span class="oa-reticle" aria-hidden="true"></span>
      <span class="oa-camera">CAM 01 <b> / </b> 舞台全景</span>
      <span class="oa-timecode" aria-hidden="true">00:00:07:00</span>
      <span class="oa-frame-mark" aria-hidden="true">＋</span>
      ${meter}
    </div>
    <figcaption><span>信号预监 <b>INPUT BUS</b></span><div class="oa-channels" aria-label="选择预监信号">
      <button type="button" data-oa-source="1" aria-pressed="true">01 舞台</button>
      <button type="button" data-oa-source="2" aria-pressed="false">02 总控</button>
    </div></figcaption>
  </figure>`);
  monitor.addEventListener('click', e => {
    const key = e.target.closest('[data-oa-source]');
    if (!key) return;
    const feed = key.dataset.oaSource;
    monitor.dataset.feed = feed;
    for (const button of monitor.querySelectorAll('button')) button.setAttribute('aria-pressed', String(button === key));
    monitor.querySelector('.oa-camera').innerHTML = feed === '1' ? 'CAM 01 <b> / </b> 舞台全景' : 'CAM 02 <b> / </b> 总控监看';
    monitor.querySelector('.oa-picture').setAttribute('aria-label', feed === '1' ? '空舞台上亮起七束蓝白色追光' : '深夜的导播台与蓝色监视器墙');
  });
  add(byId('modeGrid'), 'beforebegin', `<div class="oa-section-mark"><b>01</b><span>节目源选择</span><i></i><span>SWITCHER / A–C</span></div>`);

  const board = document.querySelector('#game .board');
  const strip = add(board.firstElementChild, 'afterend', `<div class="oa-rundown" data-live="standby">
    <div class="oa-rundown-copy"><span class="oa-kicker">PROGRAM / 主信号</span>
      <b class="oa-day">DAY 01</b><span class="oa-tally" role="status"><i></i><b>待命</b></span>
    </div>
    <div class="oa-cue" aria-hidden="true"></div>${meter}
  </div>`);
  const slots = byId('slots');
  const topbar = byId('topbar');
  const day = strip.querySelector('.oa-day');
  const tally = strip.querySelector('.oa-tally b');
  const cue = strip.querySelector('.oa-cue');
  function syncRundown() {
    const filled = state.slots.filter(Boolean).length;
    const armed = filled > 0 && filled === state.slotCount;
    const live = state.executing ? 'live' : armed ? 'ready' : 'standby';
    const label = { live:'ON AIR · 播出中', ready:'READY · 就绪', standby:'STANDBY · 待命' }[live];
    strip.dataset.live = live;
    day.textContent = `DAY ${two(state.day)}`;
    if (tally.textContent !== label) tally.textContent = label;
    if (cue.children.length !== state.slotCount) {
      cue.replaceChildren(...Array.from({ length: state.slotCount }, (_, i) => {
        const cell = document.createElement('i');
        cell.textContent = two(i + 1);
        return cell;
      }));
    }
    state.slots.forEach((slot, i) => {
      const track = slot ? trackByActivity.get(slot.actId) : undefined;
      const cell = cue.children[i];
      const frame = slots.children[i];
      for (const item of [cell, frame]) {
        if (track && item) item.dataset.oaTrack = track;
        else item?.removeAttribute('data-oa-track');
      }
    });
  }
  const rundownObserver = new MutationObserver(syncRundown);
  rundownObserver.observe(slots, { childList:true });
  rundownObserver.observe(topbar, { childList:true });
  syncRundown();

  // The standard source is an existing clickable div. Give it a keyboard path
  // while this layout is mounted, even after shared renderHome() replaces it.
  const modes = byId('modeGrid');
  const activate = e => {
    if (e.target === modes.querySelector(':scope > .featured') && ['Enter', ' '].includes(e.key)) {
      e.preventDefault();
      if (!e.repeat) e.target.click();
    }
  };
  const focusSource = () => {
    const card = modes.querySelector(':scope > .featured');
    if (!card || card.hasAttribute('tabindex') || card.hasAttribute('role')) return;
    card.tabIndex = 0;
    card.setAttribute('role', 'button');
    card.setAttribute('data-oa-key', '');
  };
  const modeObserver = new MutationObserver(focusSource);
  modeObserver.observe(modes, { childList:true });
  modes.addEventListener('keydown', activate);
  focusSource();

  // One short, non-modal alignment slate. No focus trap, flashes or input lock.
  let slateTimer;
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const slate = add(document.body, 'beforeend', `<div class="oa-slate" aria-hidden="true">
      <div><small>TNT STUDIO / TX–07</small><b>−07<span>.</span></b><small>ALIGNING SIGNAL / 信号校准</small></div>
    </div>`);
    slateTimer = setTimeout(() => slate.remove(), 1250);
  }
  return () => {
    clearTimeout(slateTimer);
    rundownObserver.disconnect();
    slots.querySelectorAll('[data-oa-track]').forEach(frame => frame.removeAttribute('data-oa-track'));
    modeObserver.disconnect();
    modes.removeEventListener('keydown', activate);
    const card = modes.querySelector('[data-oa-key]');
    for (const attr of ['role', 'tabindex', 'data-oa-key']) card?.removeAttribute(attr);
    nodes.forEach(node => node.remove());
  };
}

export function initOnAir() {
  onSkinApplied(id => {
    if (id === 'onair' && !release) release = mount();
    else if (id !== 'onair' && release) {
      release();
      release = undefined;
    }
  });
}
