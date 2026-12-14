/* 公司成长面板：经营许可点、三棵成长树、玩法解锁与下一局挑战变异 */
import { esc } from '../core/util.js';
import {
  CAREER_MUTATIONS,
  CAREER_STAFF,
  CAREER_TREES,
  availableUnlocks,
  calculateCareerEffects,
  careerLevelInfo,
  nodeLevel,
} from '../data/career-growth.js';
import {
  loadCareerGrowth,
  selectCareerMutation,
  spendLicensePoint,
} from '../persist/careerGrowth.js';
import { toast } from './fx.js';

function unlockList(growth){
  const unlocked = availableUnlocks(growth);
  const items = [
    ['staff_assistant','🧑‍💼 专职助理','行动成本 -5%'],
    ['event_member_voice','🌱 成员心声事件链','解锁成员个人目标剧情'],
    ['staff_doctor','🩺 随队队医','沿用住院折扣与出院恢复'],
    ['commission_advanced','💼 高级委托','品牌整合、音乐节压轴、成长纪录片'],
    ['season_boost','🚀 下一季开局优势','下一季开局资金 +10%'],
    ['staff_legal','🎩 公关顾问 / 法务支持','负面事件损失进一步降低'],
    ['contract_brand','📑 品牌合同事件链','解锁长期品牌合作剧情'],
    ['mutation_focus','🔍 焦点复盘','可在下一局启用挑战变异'],
  ];
  return items.map(([id, name, desc]) => `<div class="hist-row">
    <span class="hr-score">${unlocked.has(id) ? '✅' : '🔒'}</span>
    <span class="hr-meta"><b>${name}</b><br><small>${desc}</small></span>
    <span class="hr-go">${unlocked.has(id) ? '已解锁' : '未解锁'}</span>
  </div>`).join('');
}

function treeHtml(growth){
  return CAREER_TREES.map(tree => `<div class="save-section">
    <div class="save-title">${tree.icon} ${tree.name}</div>
    <div class="hist-list">${tree.nodes.map(node => {
      const level = nodeLevel(growth, tree.id, node.id);
      const cost = node.costs[level] ?? node.costs[node.costs.length - 1];
      const maxed = level >= node.max;
      return `<div class="hist-row">
        <span class="hr-score">${level}/${node.max}</span>
        <span class="hr-meta"><b>${node.name}</b><br><small>${node.desc}</small></span>
        <button class="restart" type="button" data-career-tree="${tree.id}" data-career-node="${node.id}" ${maxed || growth.licensePoints < cost ? 'disabled' : ''}>${maxed ? '已满级' : `投入 ${cost} 点`}</button>
      </div>`;
    }).join('')}</div>
  </div>`).join('');
}

export function openCareerGrowthPanel(){
  if(typeof document === 'undefined') return;
  const root = document.getElementById('modalRoot');
  if(!root) return;
  const home = document.getElementById('home');
  if(home) home.style.display = 'none';
  const growth = loadCareerGrowth();
  const info = careerLevelInfo(growth.pointsEarned);
  const effects = calculateCareerEffects(growth);
  root.innerHTML = `
    <div class="overlay show">
      <div class="modal">
        <button class="cancel" type="button" data-career-close>✕</button>
        <h2>🏢 经纪人公司成长</h2>
        <div class="sub">排位晋升获得经营许可点；许可点投入三条成长树，解锁合同、事件链、员工、高级委托和下一季优势。</div>
        <div class="save-stats">
          <div class="ss-cell"><span>公司等级</span><b>${info.level} · ${esc(info.name)}</b></div>
          <div class="ss-cell"><span>可用许可点</span><b>${growth.licensePoints}</b></div>
          <div class="ss-cell"><span>累计获得</span><b>${growth.pointsEarned}</b></div>
          <div class="ss-cell"><span>生涯季数</span><b>${growth.seasons}</b></div>
        </div>
        <div class="wbar big"><i style="width:${Math.round(info.progress)}%"></i></div>
        <div class="save-hint">下一级需要 ${info.next ? info.next.need : '—'} 点经营许可；当前效果：开局资金 ×${effects.startCoinsMult.toFixed(2)}，训练 ×${effects.trainingMult.toFixed(2)}，负面事件损失 ×${effects.eventLossMult.toFixed(2)}。</div>
        ${treeHtml(growth)}
        <div class="save-section">
          <div class="save-title">玩法解锁</div>
          <div class="hist-list">${unlockList(growth)}</div>
        </div>
        <div class="save-section">
          <div class="save-title">下一局挑战变异</div>
          <div class="hist-list">
            <div class="hist-row">
              <span class="hr-score">${growth.selectedMutation ? '🔍' : '—'}</span>
              <span class="hr-meta"><b>${growth.selectedMutation ? '焦点复盘' : '不启用变异'}</b><br><small>只影响普通生涯局；每日挑战仍保持同日同规则。</small></span>
              <button class="restart" type="button" data-career-mutation="${growth.selectedMutation ? 'off' : 'focus'}">${growth.selectedMutation ? '取消' : '启用'}</button>
            </div>
          </div>
        </div>
        <div class="btnrow"><button class="restart" type="button" data-career-close>返回首页</button></div>
      </div>
    </div>`;
  root.querySelectorAll('[data-career-tree]').forEach(btn => {
    btn.onclick = () => {
      const result = spendLicensePoint(btn.dataset.careerTree, btn.dataset.careerNode);
      if(!result.ok){ toast(result.reason, 'bad'); return; }
      openCareerGrowthPanel();
    };
  });
  const mutationBtn = root.querySelector('[data-career-mutation]');
  if(mutationBtn) mutationBtn.onclick = () => {
    const result = selectCareerMutation(mutationBtn.dataset.careerMutation === 'focus' ? 'focus' : null);
    if(!result.ok){ toast(result.reason, 'bad'); return; }
    openCareerGrowthPanel();
  };
  root.querySelectorAll('[data-career-close]').forEach(btn => {
    btn.onclick = () => {
      root.innerHTML = '';
      const h = document.getElementById('home');
      if(h){
        const skin = document.documentElement.getAttribute('data-skin');
        h.style.display = (skin === 'chunsheng' || skin === 'paperstage' || skin === 'shengxia') ? 'block' : 'flex';
      }
    };
  });
}

let bridgeInstalled = false;

export function installCareerGrowthBridge(){
  if(bridgeInstalled || typeof document === 'undefined') return;
  bridgeInstalled = true;
  const ensureButton = () => {
    const box = document.getElementById('dailyChallenge');
    const inner = box && box.querySelector('.dc-inner');
    if(!inner || inner.querySelector('#dcCareer')) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'dcCareer';
    btn.className = 'dc-copy';
    btn.title = '查看公司成长';
    btn.textContent = '🏢 公司';
    btn.onclick = openCareerGrowthPanel;
    inner.appendChild(btn);
  };
  const observer = new MutationObserver(ensureButton);
  observer.observe(document.body, {subtree:true, childList:true});
  ensureButton();
}
