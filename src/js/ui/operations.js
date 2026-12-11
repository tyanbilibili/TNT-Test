import { MEMBERS, state } from '../core/store.js';
import { esc, fmtM } from '../core/util.js';
import { commissionOf } from '../data/commissions.js';
import { canStartSeries, commissionProgress } from '../game/operations.js';

export function operationsHtml(){
  const c = state.commission;
  const p = state.production.active;
  const last = state.production.releases.at(-1);
  const def = c && commissionOf(c.id);
  const commission = c ? `<div class="wtag ${c.result === 'success' ? 'done' : ''}">
    <b>${def.icon} ${esc(def.name)} · ${({pending:'进行中', success:'已交付', failed:'到期未达成'})[c.result]}</b>
    <small>${esc(def.objective)} 奖金 ${fmtM(def.reward)}。</small>
    <span class="w-num">${esc(commissionProgress().text)}</span>
  </div>` : '';

  const coverage = p ? new Set(p.shoots.flatMap(s => s.cast)).size : 0;
  const pilot = p?.pilot
    ? `试拍推荐 ${p.pilot.pair.map(i => esc(MEMBERS[i].name)).join('、')}（羁绊 ${p.pilot.bond}）`
    : '先在「演出」中安排团综试拍';
  const project = state.solo != null ? '' : `<div class="wtag">
    <b>📺 团综制作${p ? ` · 第 ${p.deadline} 天播出` : ''}</b>
    ${p ? `
      <small>${pilot}。正片至少拍摄两天，再完成团综宣发。</small>
      <span class="w-num">正片 ${p.shoots.length} 场 · 出镜 ${coverage}/7 · 宣发 ${p.promoted ? '已完成' : '待安排'}</span>
      ${p.pilot ? `<small>制作方案 · ${p.plan === 'fixed' ? '固定搭档' : '轮换小队'}</small>` : `
        <div class="ops-actions">
          <button type="button" class="asset-tab" data-series="fixed" aria-pressed="${p.plan === 'fixed'}">固定搭档</button>
          <button type="button" class="asset-tab" data-series="rotate" aria-pressed="${p.plan === 'rotate'}">轮换小队</button>
        </div>
        <small>固定搭档用试拍推荐组合提高品质，轮换小队让更多成员出镜以增加涨粉。</small>`}
      <div class="ops-actions">
        ${!p.delayed && p.deadline < state.totalDays
          ? `<button type="button" class="asset-tab" data-series="delay">延期 ${Math.min(2, state.totalDays - p.deadline)} 天</button>`
          : ''}
        ${p.shoots.length && !state.slots.some(s => s?.actId.startsWith('series-')) ? '<button type="button" class="asset-tab" data-series="special">先播特辑</button>' : ''}
      </div>
      ${p.shoots.length ? '<small>特辑可以立即结项，品质和报酬按特辑结算。</small>' : ''}
    ` : `
      ${last ? `<small>上次制作 · ${esc(last.summary)}</small>` : '<small>安排试拍、跨日正片和宣发，按成片品质结算播出收益。</small>'}
      ${canStartSeries() ? '<button type="button" class="asset-tab" id="startSeries">接下本周团综</button>' : ''}
    `}
  </div>`;
  return commission + project;
}

export function stagePlanHtml(){
  const w = state.week;
  const plan = w?.stage;
  if(!plan || w.resolved) return '';
  const day = (w.idx + 1) * 7;
  if(day > state.totalDays) return '';
  const {venue, practiced, cast, skip} = plan;
  return `<div class="wtag">
    <b>${venue.emoji} 第 ${day} 天周榜 · ${esc(venue.name)}</b>
    <small>${esc(venue.theme)} · ${esc(venue.note)}。安排${venue.prep === 'vocal' ? '声乐' : '舞蹈'}训练，参赛成员练过即可抵消一次全力失败造成的过劳。</small>
    <span class="w-num">${practiced.length ? `已排练 · ${practiced.map(i => esc(MEMBERS[i].name)).join('、')}` : '尚未排练'}</span>
    ${state.solo == null && !skip ? `<details${cast.length ? ' open' : ''}>
      <summary>指定出战成员（${cast.length}/3）</summary>
      <small>空余位置由系统按表现补齐。</small>
      <div class="ops-actions">
        ${MEMBERS.map((m,i) => `<button type="button" class="asset-tab" data-stage-cast="${i}" aria-pressed="${cast.includes(i)}"${cast.length >= 3 && !cast.includes(i) ? ' disabled' : ''}>${esc(m.name)}</button>`).join('')}
      </div>
    </details>` : ''}
    <button type="button" class="asset-tab" id="toggleStage">${skip ? '恢复参赛' : '本周放弃打榜'}</button>
    ${skip ? '<small>本周不参加周榜，各成员继续正常运营。</small>' : ''}
  </div>`;
}
