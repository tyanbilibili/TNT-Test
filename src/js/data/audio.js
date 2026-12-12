/* data/audio.js
   音频资产注册表：皮肤 BGM + 系统/对战音效
   —— 纯数据，不导入业务模块
   —— 由 scripts/build-audio.py 生成 src/assets/audio/{bgm,sfx}/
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
  onair:   { id:'onair',   title:'待播底噪',   mood:'模拟合成器 · 七音提示',          vol:0.48 },
  neon:    { id:'neon',    title:'霓虹夜航',   mood:'暗底合成器 · 粉紫脉冲',        vol:0.55 },
  cream:   { id:'cream',   title:'奶油摇篮',   mood:'极低侵入 · 温柔铃音',          vol:0.50 },
  zhulin:  { id:'zhulin',  title:'竹雨点水',   mood:'五声羽调 · 古筝与箫',          vol:0.58 },
  weilu:   { id:'weilu',   title:'炉雪安眠',   mood:'八音盒 · 火焰噼啪底噪',        vol:0.55 },
  skyland: { id:'skyland', title:'金辉回廊',   mood:'明亮大调 · 钟琴上升',          vol:0.58 },
  chunsheng:{id:'chunsheng',title:'晨雾试音',  mood:'暖合成 · 未暖先声',            vol:0.55 },
  paperstage:{id:'paperstage',title:'折页圆舞', mood:'3/4 拨奏 · 木鱼俏皮',         vol:0.56 },
  shengxia:{ id:'shengxia',title:'日光环线',   mood:'游乐园欢快 · 旋转木马',        vol:0.58 },
  qiufen:  { id:'qiufen',  title:'钟铺对时',   mood:'滴答刻度 · 斜阳钢琴',          vol:0.56 },
  poster:  { id:'poster',  title:'三原色纪律', mood:'铜管断奏 · 招贴动势',          vol:0.57 },
  enamel:  { id:'enamel',  title:'金丝流釉',   mood:'琵琶装饰 · 钟磬',              vol:0.57 },
  mirror:  { id:'mirror',  title:'残局微光',   mood:'玻璃钟 · 大混响',              vol:0.54 },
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
