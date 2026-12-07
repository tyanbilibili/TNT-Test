/* game/journal.js
   本局决策日志（v1.16.0）
   —— 只追加展示用记录，不改玩法数值
   —— 结算页「复盘」直接读 state.journal
*/
import { state, MEMBERS } from '../core/store.js';
import { fmtM, fmtN } from '../core/util.js';

const CAP = 80;

export function journalPush(entry){
  if(!state.journal) state.journal = [];
  const row = Object.assign({ day: state.day, t: Date.now() }, entry);
  state.journal.push(row);
  if(state.journal.length > CAP) state.journal.splice(0, state.journal.length - CAP);
}

export function journalReset(){
  state.journal = [];
}

export function journalRows(){
  return (state.journal || []).slice().reverse();
}

function fmtVal(v){
  if(typeof v === 'number'){
    if(Math.abs(v) >= 10000) return fmtM(v);
    if(Math.abs(v) >= 1000) return fmtN(v);
    return String(v);
  }
  return String(v ?? '');
}

export function journalHtml(limit = 24){
  const rows = journalRows().slice(0, limit);
  if(!rows.length){
    return `<div class="jr-empty">本局尚无关键决策记录。贷款、宣发、基建、发片、对战与周目标都会自动记入。</div>`;
  }
  return `<div class="jr-list">${rows.map(r => {
    const icon = r.icon || '•';
    const delta = r.delta != null ? `<span class="jr-d ${String(r.delta).startsWith('-') || (typeof r.delta === 'number' && r.delta < 0) ? 'neg' : 'pos'}">${typeof r.delta === 'number' ? (r.delta > 0 ? '+' : '') + fmtVal(r.delta) : escLite(r.delta)}</span>` : '';
    return `<div class="jr-row">
      <span class="jr-day">D${r.day}</span>
      <span class="jr-ico">${icon}</span>
      <span class="jr-txt">${escLite(r.text || '')}</span>
      ${delta}
    </div>`;
  }).join('')}</div>`;
}

function escLite(s){
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/* ═══════ 改进建议（基于本局轨迹的启发式） ═══════ */
export function adviceList(){
  const tips = [];
  const tr = state.track || {};
  const journal = state.journal || [];
  const loanDay = journal.find(j => j.kind === 'loan');
  const promo = journal.filter(j => j.kind === 'promo').length;
  const infra = journal.filter(j => j.kind === 'infra').length;
  const battle = journal.filter(j => j.kind === 'battle');
  const battleLost = battle.filter(j => j.ok === false).length;
  const weekFail = journal.filter(j => j.kind === 'week-miss').length;
  const weekWin = journal.filter(j => j.kind === 'week-win').length;
  const contents = journal.filter(j => j.kind === 'content').length;
  const avgStam = MEMBERS.reduce((s,m)=>s+m.stamina,0) / Math.max(1, MEMBERS.length);
  const lowStam = state.day > 1 && avgStam < 40;

  if(tr.hospital > 0) tips.push({ icon:'🏥', text:`本局 ${tr.hospital} 次送医——中段多留 1~2 档休息，巡演前尤其别把体力压到 20 以下。`, tone:'warn' });
  if(tr.loans > 0 && loanDay && loanDay.day > 12) tips.push({ icon:'💳', text:`第 ${loanDay.day} 天才借款，前期扩张偏慢。第 5~8 天若缺宣发/基建本金，可小额短贷。`, tone:'info' });
  if(tr.loans === 0 && state.coins < 50000 && state.day > 15) tips.push({ icon:'🪙', text:'全程零借款但后期现金流紧——困难模式可善用低息短贷买基建。', tone:'info' });
  if(promo === 0 && state.day >= 10) tips.push({ icon:'📣', text:'一次宣发都没投。周目标冲粉丝/名气前 3 天小投一档，性价比很高。', tone:'warn' });
  if(infra === 0 && state.coins > 200000) tips.push({ icon:'🏗️', text:'资金充足却未升基建——练习室/录音棚的永久加成会滚满整局。', tone:'warn' });
  if(weekFail > weekWin && weekFail >= 2) tips.push({ icon:'🎯', text:`周目标失败 ${weekFail} 次——开周先看目标类型再定主轴（冲钱/冲粉/冲练别混着来）。`, tone:'warn' });
  if(battleLost >= 2) tips.push({ icon:'⚔️', text:'对战连败：先读对手风格，落后再交曝光「读破」，别开局就把曝光花光。', tone:'warn' });
  if(contents === 0 && state.day >= 20) tips.push({ icon:'🎬', text:'未接任何内容型档期（剧集/团综/直播季）——它们是名气与黏性粉的长线来源。', tone:'info' });
  if(tr.albums > 0) tips.push({ icon:'🎵', text:'成功发片——注意录音棚等级与发行前宣发，长尾收入会明显抬高财富维。', tone:'good' });
  if(lowStam) tips.push({ icon:'⚡', text:'中后期平均体力偏低——「调整心情」多人档比单人休息更省档期。', tone:'warn' });
  if(!tips.length) tips.push({ icon:'✨', text:'节奏健康。下一局可挑战困难默认或固定种子日更，冲 S 级与成就墙。', tone:'good' });
  return tips;
}