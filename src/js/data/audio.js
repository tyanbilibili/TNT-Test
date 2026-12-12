/* data/audio.js
   音频资产注册表：皮肤 BGM + 系统/对战音效
   —— 纯数据，不导入业务模块
   —— BGM 由 scripts/build-soundtrack.py 写入，SFX 仍由 scripts/build-audio.py 生成
*/

const BGM_BASE = new URL('../../assets/audio/bgm/', import.meta.url);
const SFX_BASE = new URL('../../assets/audio/sfx/', import.meta.url);

function url(base, name){
  /* ogg 优先（无缝 loop 更稳），mp3 作回退由 Audio 元素 source 处理 */
  return {
    ogg: new URL(`${name}.ogg`, base).href,
    mp3: new URL(`${name}.mp3`, base).href,
  };
}

/* 每套皮肤的曲目气质说明（展示用，便于后续换曲） */
export const BGM_TRACKS = {
  neon: { id:'neon', title:'午夜返场', mood:'FM 键盘 · 夜行节拍', vol:0.49 },
  cream: { id:'cream', title:'奶油茶会', mood:'毡钢琴 · 柔弦', vol:0.50 },
  sakura: { id:'sakura', title:'落樱三拍', mood:'筝弦 · 三拍木扣', vol:0.48 },
  ocean: { id:'ocean', title:'潮汐频段', mood:'玻璃泛音 · 深海长音', vol:0.52 },
  autumn: { id:'autumn', title:'橡木唱片', mood:'电钢琴 · 摇摆节拍', vol:0.49 },
  cyber: { id:'cyber', title:'光栅脉冲', mood:'芯片合成 · 机器切分', vol:0.45 },
  guofeng: { id:'guofeng', title:'绯灯入阵', mood:'阮拨 · 低鼓', vol:0.48 },
  zhulin: { id:'zhulin', title:'空山听竹', mood:'气息箫 · 低弦与竹扣', vol:0.51 },
  weilu: { id:'weilu', title:'雪落灯芯', mood:'发条八音盒 · 炉边低音', vol:0.49 },
  skyland: { id:'skyland', title:'云上转场', mood:'竖琴 · 气流和声', vol:0.49 },
  chunsheng: { id:'chunsheng', title:'雾散第一声', mood:'长笛 · 电钢琴', vol:0.49 },
  paperstage: { id:'paperstage', title:'纸偶三步', mood:'拨弦 · 木扣圆舞', vol:0.46 },
  shengxia: { id:'shengxia', title:'日光站台', mood:'木琴 · 夏日律动', vol:0.46 },
  qiufen: { id:'qiufen', title:'第五格余响', mood:'钢琴 · 五拍钟摆', vol:0.48 },
  poster: { id:'poster', title:'错版节拍', mood:'短铜管 · 断奏切分', vol:0.45 },
  mirror: { id:'mirror', title:'残局回声', mood:'玻璃泛音 · 疏拍反射', vol:0.50 },
  enamel: { id:'enamel', title:'釉色回廊', mood:'月琴拨弦 · 磬色泛音', vol:0.47 },
  onair: { id:'onair', title:'还剩七秒', mood:'短波提示音 · 低频脉冲', vol:0.48 },
};

export const SFX_CLIPS = {
  ui_select:   'ui_select',
  ui_confirm:  'ui_confirm',
  ui_error:    'ui_error',
  battle_select:  'battle_select',
  battle_guard:   'battle_guard',
  battle_rush:    'battle_rush',
  battle_cam:     'battle_cam',
  battle_scout:   'battle_scout',
  battle_comeback:'battle_comeback',
  battle_momentum:'battle_momentum',
  battle_win:     'battle_win',
  battle_lose:    'battle_lose',
  battle_draw:    'battle_draw',
};

export function bgmSources(skinId){
  const id = BGM_TRACKS[skinId] ? skinId : 'neon';
  return url(BGM_BASE, id);
}

export function sfxSources(clipId){
  const id = SFX_CLIPS[clipId] || clipId;
  return url(SFX_BASE, id);
}

/* 指令 → 音效映射（对战用） */
export const STANCE_SFX = {
  guard:    'battle_guard',
  rush:     'battle_rush',
  cam:      'battle_cam',
  scout:    'battle_scout',
  comeback: 'battle_comeback',
  /* 其余指令若存在则回落到 select */
};
