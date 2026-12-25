/* data/events.js
   随机事件表
   —— v1.6.1 架构重构从单文件拆出，逻辑与 v1.6.0 一致
*/
export const CHOICE_EVENTS = [
  {
    title:'机场遭私生饭围堵', emoji:'🚨',
    desc:'七人落地就被私生饭围得水泄不通，镜头全拍到了，场面一度失控。',
    options:[
      {label:'立刻报警并公开谴责', desc:'强硬果断，但粉丝圈会吵翻天，还要花诉讼费', fans:-15000, coins:-25000, player:+8, mood:-3},
      {label:'加派安保悄悄护送出机场', desc:'破财消灾，谁都不得罪，但钱包大出血', coins:-50000, player:0, stamina:-2},
      {label:'让成员冷脸快速离场', desc:'不花钱，但"黑脸照"全网疯传', fans:-40000, mood:-8, player:-5},
      {label:'硬扛，让粉丝拍个够', desc:'不花钱但观感差', fans:-8000, buffs:[{type:'fans', value:0.6, days:2, label:'涨粉×0.6'}], player:-3}
    ]
  },
  {
    title:'品牌方深夜加塞代言直播', emoji:'📱',
    desc:'大客户临时要求今晚全员加播 2 小时，报酬翻倍，可成员们刚结束一天通告。',
    options:[
      {label:'接下，全员加班直播', desc:'赚得多，但严重透支身体', coins:+50000, stamina:-25, mood:-12, player:-4},
      {label:'婉拒，坚持让成员休息', desc:'以人为本，但错失曝光，品牌方不悦', mood:+6, fame:-3, player:+6},
      {label:'只派状态最好的 3 人上播', desc:'折中方案，兼顾口碑与收入', coins:+45000, stamina:-8, mood:-2, player:+2},
      {label:'只让一人上播', desc:'省力但品牌不满', coins:+15000, buffs:[{type:'income', value:0.7, days:3, label:'演出赚钱×0.7'}], mood:-2, player:-4}
    ]
  },
  {
    title:'成员疑似恋情绯闻上热搜', emoji:'💘',
    desc:'狗仔放出模糊照片，"疑似恋爱"冲上热搜，评论区已经吵起来了。',
    options:[
      {label:'发律师函强硬辟谣', desc:'威慑狗仔，但花大钱、路人不买账', coins:-50000, fans:-12000, player:+6, mood:-2},
      {label:'冷处理，不回应', desc:'不花公关费，但粉丝持续流失', fans:-30000, mood:-5, player:-4},
      {label:'用自黑梗幽默化解', desc:'效果看运气：可能出圈圈粉，也可能翻车',
        outcomes:[
          {label:'自黑梗出圈', fans:+40000, player:+5, mood:+3},
          {label:'翻车遭群嘲', fans:-20000, player:-5, mood:-4}
        ]}
    ]
  },
  {
    title:'师弟团来公司参观求指导', emoji:'🎓',
    desc:'新出道的师弟团来公司拜访，7 位成员要不要放下手头的事去接待？',
    options:[
      {label:'倾囊相授，亲自示范', desc:'前辈人设立住，但很耗精力', stamina:-10, mood:+2, fame:+1, player:+7},
      {label:'各忙各的，简单寒暄', desc:'省事省力，但被拍到态度冷淡', mood:+2, fame:-1, player:-5},
      {label:'借机拍合拍视频发官号', desc:'蹭一波热度赚点流量钱', coins:+40000, fans:+10000, stamina:-8, player:+2}
    ]
  },
  {
    title:'黄牛炒票，粉丝实名举报', emoji:'🎫',
    desc:'见面会门票被黄牛炒到天价，真粉丝买不到票，集体在超话维权。',
    options:[
      {label:'加强实名制+给真粉补票', desc:'口碑拉满，但退款成本高昂', coins:-60000, fans:+30000, mood:+2, player:+7},
      {label:'不作为，静观其变', desc:'不花钱，但粉丝寒心', fans:-25000, mood:-2, player:-6},
      {label:'联合平台搞抽奖补偿', desc:'成本折中，安抚一部分粉丝', coins:-30000, fans:+15000, stamina:-3, player:+2}
    ]
  },
  {
    title:'深夜有成员偷偷加练受伤', emoji:'🩹',
    desc:'某成员凌晨偷偷加练，被发现在练习室扭伤了脚。他恳求你别说出去，继续登台。',
    options:[
      {label:'强制停演，送去医院', desc:'花大钱，但保障健康、赢得人心', coins:-40000, mood:+5, stamina:+8, player:+8},
      {label:'尊重意愿，带伤坚持', desc:'不花钱还能刷"敬业"人设，但风险极大', stamina:-12, skill:+3, mood:-6, player:-6},
      {label:'公开表扬加练，请队医随行', desc:'花点小钱，人设立住，粉丝感动', coins:-15000, fans:+12000, stamina:-3, player:+2}
    ]
  },
  {
    title:'塌房谣言冲上热搜', emoji:'🌀',
    desc:'营销号放出"成员耍大牌"的剪辑视频，真假难辨，热搜挂了一整天。',
    options:[
      {label:'报警辟谣并起诉营销号', desc:'砸钱打官司，杀鸡儆猴', coins:-60000, fans:-10000, mood:-3, player:+8},
      {label:'冷处理不回应', desc:'不花钱，但谣言越传越广', fans:-30000, mood:-8, player:-6},
      {label:'发声明+粉丝抽奖安抚', desc:'折中处理，挽回部分路人缘', coins:-30000, fans:+15000, mood:+3, player:+3},
      {label:'拖延处理', desc:'谣言继续发酵', fans:-15000, buffs:[{type:'income', value:0.6, days:2, label:'演出赚钱×0.6'}], player:-5}
    ]
  },
  {
    title:'爆款舞台视频全网出圈', emoji:'🔥',
    desc:'一段舞台直拍突然爆火，播放量一夜破千万，全网都在刷。',
    options:[
      {label:'趁热买热搜+全平台推广', desc:'烧钱推一波，粉丝暴涨', coins:-50000, fans:+40000, fame:+4, player:+6},
      {label:'顺势发幕后花絮', desc:'低成本接住这波热度', coins:-10000, fans:+15000, mood:+4, player:+2},
      {label:'不操作等自然发酵', desc:'错过最佳热度窗口', fans:+6000, player:-3}
    ]
  },
  {
    title:'代言合作被对家截胡', emoji:'💼',
    desc:'谈了很久的国际大牌代言，临签约被对家以低价截胡，品牌方摇摆不定。',
    options:[
      {label:'加价抢回代言', desc:'烧钱保下大牌资源', coins:-80000, fans:+10000, fame:+5, player:+4},
      {label:'放弃代言改接综艺', desc:'止损转型，换个赛道', coins:+30000, fans:+5000, fame:+3, player:+1},
      {label:'曝光对家压价黑幕', desc:'鱼死网破，风评两败俱伤', fans:-20000, fame:-3, player:-7}
    ]
  },
  {
    title:'成员生日应援募捐', emoji:'🎂',
    desc:'粉丝自发为成员生日组织应援募捐，金额不小，需要公司表态。',
    options:[
      {label:'公司全额出资办生日会', desc:'大投入换死忠粉与好感', coins:-50000, fans:+25000, mood:+10, player:+6},
      {label:'官方祝福+送小礼物', desc:'花小钱表达心意', coins:-10000, fans:+8000, mood:+4, player:+2},
      {label:'不参与让粉丝自行组织', desc:'省事，但伤了粉丝的心', mood:-6, fans:-5000, player:-4}
    ]
  },
  {
    title:'品牌方主动上门续约三年', emoji:'💰',
    desc:'合作多年的金主主动提出续约三年，开出的条件非常优厚，就等签字。',
    options:[
      {label:'直接签约锁定长约', desc:'落袋为安，公司进账一笔', coins:+50000, mood:+5, player:+5},
      {label:'借机再谈更高报价', desc:'贪心一把：谈成血赚，谈崩也不亏太多',
        outcomes:[
          {label:'谈判成功，报价上涨', coins:+50000, player:+7, mood:+4},
          {label:'对方压价，勉强签约', coins:+30000, player:+1, mood:-3}
        ]},
      {label:'婉拒，把档期留给其他通告', desc:'不接长约，保持档期灵活', coins:+30000, fame:+2, player:+2}
    ]
  },
  {
    title:'成员原创单曲意外爆火', emoji:'🎵',
    desc:'成员自创的单曲 demo 被粉丝疯传，播放量飙升，平台纷纷来谈合作。',
    options:[
      {label:'火速发行数字单曲', desc:'趁热变现，收益不错', coins:+50000, fans:+30000, player:+6},
      {label:'先免费试听积累口碑', desc:'放弃短期收益换长期路人缘', coins:+20000, fans:+50000, mood:+5, player:+4},
      {label:'独家授权给音乐平台', desc:'拿一笔独家授权费', coins:+40000, fans:+10000, player:+2}
    ]
  },
  {
    title:'头部综艺高价邀约', emoji:'📺',
    desc:'现象级综艺向团体抛出橄榄枝，通告费是平时的好几倍，但录制很耗时间。',
    options:[
      {label:'全员常驻整季', desc:'曝光和收入双丰收，但很累', coins:+50000, fame:+4, stamina:-15, mood:+4, player:+5},
      {label:'只派 2 人飞行嘉宾', desc:'少赚一点，不占太多档期', coins:+50000, fame:+2, player:+2},
      {label:'要求加价后再上', desc:'搏一把更高的通告费',
        outcomes:[
          {label:'节目组接受加价', coins:+50000, player:+5, fame:+3},
          {label:'被换人，错失机会', coins:-20000, fame:-2, player:-4}
        ]}
    ]
  },
  {
    title:'代言费提前到账', emoji:'💸',
    desc:'品牌方把明年第一季度的代言费提前打款了，公司账户进了一笔横财。',
    options:[
      {label:'收下，作为储备金', desc:'稳一手，后面更从容', coins:+50000, player:+2},
      {label:'立刻分红给成员', desc:'收买人心，但公司没钱了', coins:+20000, mood:+8, player:+3},
      {label:'拿去加仓股票', desc:'钱生钱，也可能打水漂', coins:+50000, player:-2, special:'stockUp'}
    ]
  },
  {
    title:'周边产品卖爆了', emoji:'🧸',
    desc:'新出的应援周边三小时售罄，补货都来不及。',
    options:[
      {label:'紧急加印补货', desc:'趁热多赚一波', coins:+40000, player:+2},
      {label:'限量不补，保值炒作', desc:'饥饿营销，粉丝又爱又恨', fans:+15000, mood:-3, player:+4},
      {label:'加印+抽签名款', desc:'赚了钱还圈粉', coins:+30000, fans:+10000, player:+3}
    ]
  },
  {
    title:'音乐节压轴邀约', emoji:'🎪',
    desc:'知名音乐节邀请团体压轴表演，报酬丰厚但舞台强度大。',
    options:[
      {label:'接下压轴', desc:'大场面大收入，体力告急', coins:+50000, fame:+4, stamina:-18, player:+4},
      {label:'只演下午场', desc:'强度低一些，钱也少一些', coins:+30000, fame:+2, stamina:-8, player:+2},
      {label:'借机谈下一季专场', desc:'把合作谈深', coins:+20000, player:+5, buffs:[{type:'income', value:1.8, days:2, label:'演出赚钱×1.8'}]}
    ]
  },
  {
    title:'直播带货合作找上门', emoji:'🛒',
    desc:'头部主播邀请成员做客直播间，一场能卖很多货。',
    options:[
      {label:'全员上播', desc:'卖得多但累瘫', coins:+50000, stamina:-15, mood:-4, player:+3},
      {label:'派 2 人上播', desc:'兼顾曝光与休息', coins:+25000, stamina:-5, player:+1},
      {label:'要更高的坑位费', desc:'赌一把',
        outcomes:[
          {label:'谈成，坑位费翻倍', coins:+60000, player:+5},
          {label:'谈崩，机会溜走', coins:-10000, player:-3}
        ]}
    ]
  },
  {
    title:'电影主题曲演唱机会', emoji:'🎬',
    desc:'大制作电影想请团体演唱主题曲，录歌不累但宣传期很耗档期。',
    options:[
      {label:'接下并全程宣传', desc:'名气大涨，档期被占', fame:+6, coins:+30000, stamina:-10, player:+4},
      {label:'只录歌不跑宣传', desc:'省事但曝光少', fame:+3, coins:+15000, player:+1},
      {label:'要求署名创作', desc:'有风险但格调更高',
        outcomes:[
          {label:'片方同意', fame:+7, skill:+2, player:+6},
          {label:'片方拒绝', fame:+2, player:-2}
        ]}
    ]
  },
  {
    title:'主题乐园年度代言', emoji:'🎡',
    desc:'大型主题乐园抛来年度代言，签约费很高，但要求全年多次站台。',
    options:[
      {label:'签一年', desc:'细水长流', coins:+50000, fame:+3, stamina:-6, player:+3},
      {label:'签三年长约', desc:'锁死高额代言费', coins:+60000, fame:+5, stamina:-10, player:+5, buffs:[{type:'cost', value:0.5, days:4, label:'活动成本×0.5'}]},
      {label:'只接单次活动', desc:'灵活但钱少', coins:+20000, fame:+2, player:+1}
    ]
  },
  {
    title:'跨年晚会压轴邀请', emoji:'🎆',
    desc:'卫视跨年晚会希望团体压轴表演，排练强度大但全国曝光。',
    options:[
      {label:'压轴演出', desc:'全国曝光，累到虚脱', fame:+7, stamina:-20, mood:-5, player:+4},
      {label:'常规时段演出', desc:'曝光一般，相对轻松', fame:+4, stamina:-10, player:+2},
      {label:'拒绝，专注年末专辑', desc:'放弃曝光保质量', skill:+3, fame:-2, player:+2}
    ]
  },
  {
    title:'杂志封面大片邀约', emoji:'📷',
    desc:'时尚杂志邀约团体拍摄开年刊封面，格调高但拍摄很耗精力。',
    options:[
      {label:'拍摄开年刊封面', desc:'逼格拉满', fame:+5, coins:+20000, stamina:-8, mood:-2, player:+3},
      {label:'只上内页专访', desc:'低成本曝光', fame:+3, coins:+8000, player:+1},
      {label:'蹭热点拍双封面', desc:'加钱加戏份',
        outcomes:[
          {label:'双封面大爆', fame:+7, coins:+30000, player:+4},
          {label:'被喷蹭热度', fame:+1, fans:-5000, player:-3}
        ]}
    ]
  },
  {
    title:'排练室设备被盗', emoji:'🚨',
    desc:'夜里排练室遭窃，音响设备被搬空，监控只拍到一个背影。',
    options:[
      {label:'报案并升级安保', desc:'花钱买平安', coins:-30000, stamina:-3, player:+3},
      {label:'自认倒霉先凑合用', desc:'省下钱但士气低落', mood:-8, stamina:-5, player:-4},
      {label:'借机换全套顶级设备', desc:'一步到位，还能宣传', coins:-30000, skill:+2, buffs:[{type:'train', value:2, days:3, label:'训练效果×2'}], player:+4}
    ]
  },
  {
    title:'成员彩排扭伤', emoji:'🩼',
    desc:'彩排时一名成员从舞台上踩空，脚踝肿得厉害，离演出还有三天。',
    options:[
      {label:'及时治疗，减少他的舞台部分', desc:'健康第一', coins:-20000, stamina:-2, player:+6},
      {label:'打封闭硬撑上台', desc:'敬业人设但风险大', stamina:-15, fame:+2, mood:-8, player:-5},
      {label:'全员重新编排躲过受伤位', desc:'费时费力但稳妥', stamina:-10, coins:-8000, player:+3}
    ]
  },
  {
    title:'直播口误翻车', emoji:'😅',
    desc:'团播时一名成员把品牌名念错成竞品，弹幕瞬间爆炸。',
    options:[
      {label:'火速道歉+补一场直播', desc:'诚恳补救', fans:-5000, coins:-10000, mood:-3, player:+3},
      {label:'用自嘲梗化解', desc:'赌一把观众缘',
        outcomes:[
          {label:'自嘲出圈', fans:+10000, player:+4},
          {label:'被骂不专业', fans:-15000, player:-5}
        ]},
      {label:'冷处理', desc:'不回应，让热度过去', fans:-8000, player:-2}
    ]
  },
  {
    title:'团体名被抢注商标', emoji:'⚖️',
    desc:'有人抢注了团名商标还反向索赔，法务部建议花钱摆平。',
    options:[
      {label:'高价买回商标', desc:'破财消灾', coins:-40000, player:+4},
      {label:'打官司硬刚', desc:'耗时长、费钱多',
        outcomes:[
          {label:'胜诉，赢回商标', coins:-50000, player:+7},
          {label:'败诉，赔偿更多', coins:-70000, player:-5}
        ]},
      {label:'换新名字重新注册', desc:'一劳永逸但伤粉丝感情', fans:-20000, coins:-10000, player:-4}
    ]
  },
  {
    title:'演唱会场地临时违约', emoji:'🏟️',
    desc:'签好的万人场馆突然被更贵的演出抢走，要么换场地要么赔违约金。',
    options:[
      {label:'换小场地硬开', desc:'少赚但如期开唱', coins:-20000, fans:-8000, player:+2},
      {label:'赔违约金换档期', desc:'延期保面子', coins:-50000, fans:-5000, mood:-4, player:+3},
      {label:'加价抢回原场地', desc:'砸钱保场',
        outcomes:[
          {label:'抢回大场馆', coins:-60000, fans:+10000, player:+5},
          {label:'对方加价更狠', coins:-80000, fans:-5000, player:-4}
        ]}
    ]
  },
  {
    title:'经纪人档期排错', emoji:'🗓️',
    desc:'助理把两个通告排到了同一天，两个品牌方都等着给答复。',
    options:[
      {label:'赔付推掉小通告', desc:'损失小', coins:-15000, player:+3},
      {label:'两边都硬撑', desc:'得罪人且状态崩', stamina:-20, mood:-8, player:-6},
      {label:'让成员分成两队赶场', desc:'勉强都满足但很累', stamina:-15, coins:-5000, player:+1}
    ]
  },
  {
    title:'台风取消全部行程', emoji:'🌀',
    desc:'强台风过境，航班停飞，后天之前的行程全部作废。',
    options:[
      {label:'就地休息恢复状态', desc:'被迫放假，因祸得福', stamina:+25, mood:+10, coins:-10000, player:+2},
      {label:'改录线上内容', desc:'减少损失', coins:-5000, fans:+8000, stamina:-5, player:+2},
      {label:'找保险理赔', desc:'能赔多少是多少',
        outcomes:[
          {label:'理赔顺利', coins:+20000, player:+3},
          {label:'保险拒赔', coins:-15000, player:-3}
        ]}
    ]
  },
  {
    title:'流感在团内传染', emoji:'🤒',
    desc:'一名成员发烧了，紧接着又有两人开始咳嗽，眼看要传染开。',
    options:[
      {label:'全员停工隔离', desc:'健康第一，损失可控', stamina:-5, coins:-30000, mood:-3, player:+5},
      {label:'轻症成员带病工作', desc:'不耽误行程但恶化风险', stamina:-15, coins:-15000, mood:-6, player:-4},
      {label:'只隔离病号，其余照常', desc:'折中方案', stamina:-8, coins:-20000, mood:-2, player:+2}
    ]
  },
  {
    title:'粉丝应援团内讧', emoji:'💥',
    desc:'两家粉丝应援团因为应援顺序吵起来了，超话一片乌烟瘴气。',
    options:[
      {label:'官方发声劝和', desc:'主持公道', fans:-3000, mood:+3, player:+4},
      {label:'冷处理', desc:'让她们自己吵完', fans:-10000, player:-2},
      {label:'安排联合应援活动', desc:'花钱转移注意力', coins:-10000, fans:+8000, mood:+3, player:+3}
    ]
  },
  {
    title:'大粉站姐宣布退圈', emoji:'💔',
    desc:'跟了几年的顶流站姐突然宣布退圈，还删光了所有照片，粉丝圈震动。',
    options:[
      {label:'私信挽留', desc:'试试能不能劝回', fans:-5000, mood:-2, player:+2},
      {label:'公开感谢她的付出', desc:'体面送别，稳住其他粉丝', fans:+5000, player:+4},
      {label:'不管，随她走', desc:'冷处理', fans:-12000, player:-3}
    ]
  },
  {
    title:'粉丝公益应援被点赞', emoji:'💝',
    desc:'粉丝以团名捐建的乡村小学落成，公益应援上了热搜，全网好评。',
    options:[
      {label:'官方认领并追加捐款', desc:'做实事换口碑', coins:-20000, fans:+20000, mood:+5, player:+5},
      {label:'低调转发感谢', desc:'不出钱只出力', fans:+8000, player:+2},
      {label:'不回应', desc:'避免被说炒作', fans:-3000, player:-2}
    ]
  },
  {
    title:'路人盘突然暴涨', emoji:'🌈',
    desc:'一段练习室日常被路人疯狂转发，路人好感度直线上升。',
    options:[
      {label:'趁势放送更多日常', desc:'留住路人粉', fans:+20000, stamina:-6, player:+3},
      {label:'保持神秘', desc:'吊胃口，可能流失', fans:+6000, player:-1},
      {label:'安排一次街头快闪', desc:'线下圈粉', fans:+25000, stamina:-10, player:+4, buffs:[{type:'fans', value:1.8, days:2, label:'涨粉×1.8'}]}
    ]
  },
  {
    title:'黑粉剪辑带节奏', emoji:'🎭',
    desc:'有人把成员多年前的旧视频恶意剪辑成"耍大牌"，评论区开始发酵。',
    options:[
      {label:'发完整原视频澄清', desc:'用事实说话', fans:-5000, coins:-8000, player:+4},
      {label:'律师函警告', desc:'杀鸡儆猴', coins:-20000, fans:-3000, player:+3},
      {label:'不管，等热度过去', desc:'省事但掉粉', fans:-15000, player:-4}
    ]
  },
  {
    title:'见面会门票秒空', emoji:'🎟️',
    desc:'新一轮见面会门票开售十秒售罄，超话一片哀嚎求加场。',
    options:[
      {label:'加开一场', desc:'皆大欢喜', coins:+25000, fans:+10000, stamina:-8, player:+3},
      {label:'安排线上直播场', desc:'省事又圈钱', coins:+30000, fans:+8000, player:+2},
      {label:'不加场，保持稀缺', desc:'饥饿营销', fans:-6000, mood:-3, player:-1}
    ]
  },
  {
    title:'成员手写信刷屏', emoji:'✉️',
    desc:'一名成员晒出手写的感谢信，字迹工整情真意切，粉丝直呼破防。',
    options:[
      {label:'官号转发加精选', desc:'把流量接住', fans:+12000, mood:+4, player:+3},
      {label:'让全员都写一封', desc:'集体营业', fans:+20000, stamina:-4, mood:+2, player:+5},
      {label:'不加营销，顺其自然', desc:'真实感更强', fans:+6000, player:+1}
    ]
  },
  {
    title:'海外粉丝暴涨', emoji:'🌍',
    desc:'成员翻唱的外语歌在海外平台爆火，评论区涌入大量外语留言。',
    options:[
      {label:'开海外账号运营', desc:'布局国际市场', coins:-10000, fans:+20000, fame:+4, player:+5},
      {label:'安排海外直播', desc:'和海外粉互动', fans:+15000, stamina:-6, player:+3},
      {label:'先观望', desc:'错过窗口期', fans:+5000, player:-2}
    ]
  },
  {
    title:'成员深夜失眠', emoji:'🌙',
    desc:'一名成员连续几晚失眠，白天排练明显不在状态。',
    options:[
      {label:'安排心理疏导', desc:'治本', coins:-8000, mood:+8, player:+4},
      {label:'放一天假', desc:'休息治愈', mood:+6, stamina:+10, player:+3},
      {label:'硬扛', desc:'压力会累积', stamina:-8, mood:-8, player:-3}
    ]
  },
  {
    title:'成员过劳亮红灯', emoji:'🚦',
    desc:'体检报告显示一名成员多项指标超标，医生建议强制休息。',
    options:[
      {label:'强制休息一周', desc:'健康第一', stamina:+20, coins:-15000, mood:-2, player:+5},
      {label:'减少一半行程', desc:'折中', stamina:+10, coins:-8000, player:+3},
      {label:'无视报告继续冲', desc:'榨干身体换业绩', stamina:-20, coins:+10000, mood:-6, player:-6}
    ]
  },
  {
    title:'成员情绪低谷', emoji:'🌧️',
    desc:'一名成员这几天总是闷闷不乐，问也不说，排练时频频走神。',
    options:[
      {label:'单独谈心', desc:'打开心结', mood:+10, stamina:-2, player:+5},
      {label:'安排他做喜欢的事', desc:'转移注意力', mood:+8, coins:-5000, player:+3},
      {label:'不管，过几天就好', desc:'可能越来越糟', mood:-8, player:-4}
    ]
  },
  {
    title:'成员增肌成功', emoji:'💪',
    desc:'舞蹈担当苦练三个月，身材线条明显，舞台上更有力量感了。',
    options:[
      {label:'安排力量型舞台', desc:'放大优势', skill:+3, fans:+8000, player:+3},
      {label:'低调发育', desc:'藏一手', skill:+2, player:+1},
      {label:'拍健身vlog引流', desc:'健康人设圈粉', fans:+10000, stamina:-4, player:+2}
    ]
  },
  {
    title:'成员嗓音沙哑', emoji:'🗣️',
    desc:'主唱嗓子哑了，医生说是声带小结前兆，建议休声一周。',
    options:[
      {label:'休声一周保嗓子', desc:'长远考虑', stamina:+8, coins:-8000, mood:-3, player:+5},
      {label:'减少高音部分', desc:'带病坚持', stamina:-5, skill:-1, mood:-3, player:+2},
      {label:'强撑全开麦', desc:'风险极大',
        outcomes:[
          {label:'撑过去了，敬业出圈', fans:+8000, fame:+3, player:+3},
          {label:'声带受伤', stamina:-25, skill:-4, mood:-8, player:-6}
        ]}
    ]
  },
  {
    title:'成员吃坏肚子', emoji:'🤢',
    desc:'聚餐后两名成员上吐下泻，明天还有一场重要演出。',
    options:[
      {label:'立即就医', desc:'花钱买平安', coins:-10000, stamina:-5, player:+4},
      {label:'喝点药硬扛', desc:'风险自担', stamina:-12, mood:-5, player:-2},
      {label:'调整舞台走位', desc:'避开剧烈动作', stamina:-4, coins:-5000, player:+2}
    ]
  },
  {
    title:'成员生日惊喜企划', emoji:'🎁',
    desc:'一名成员生日临近，粉丝已经开始自发筹备应援，公司要不要也准备点什么。',
    options:[
      {label:'办小型生日会', desc:'花钱买开心', coins:-20000, mood:+10, fans:+8000, player:+4},
      {label:'全员合拍祝福视频', desc:'低成本暖心', mood:+6, fans:+4000, player:+2},
      {label:'发张合影了事', desc:'略显敷衍', mood:-4, fans:-2000, player:-3}
    ]
  },
  {
    title:'大师课名额', emoji:'🎓',
    desc:'业内传奇编舞师来开三天大师课，名额有限，费用不低。',
    options:[
      {label:'全员报名', desc:'投资未来', coins:-20000, skill:+3, stamina:-8, player:+4, buffs:[{type:'train', value:2, days:3, label:'训练效果×2'}]},
      {label:'只派 2 人参加', desc:'精打细算', coins:-12000, skill:+2, stamina:-4, player:+2},
      {label:'放弃，自己练', desc:'省钱但没长进', skill:-1, player:-2}
    ]
  },
  {
    title:'舞蹈大赛夺冠', emoji:'🏆',
    desc:'团体参加青年舞蹈大赛一路闯进决赛，今晚是总决赛。',
    options:[
      {label:'全力一搏', desc:'压力拉满', stamina:-12, skill:+3, fame:+3, player:+3},
      {label:'编排保守求稳', desc:'求稳不求出彩', stamina:-6, skill:+1, fame:+1, player:+1},
      {label:'临时放大招', desc:'赌一把炸场',
        outcomes:[
          {label:'大招炸场夺冠', fame:+6, skill:+3, fans:+15000, player:+5},
          {label:'失误错失冠军', stamina:-10, mood:-6, fame:-2, player:-4}
        ]}
    ]
  },
  {
    title:'声乐训练遇瓶颈', emoji:'🎵',
    desc:'主唱的高音卡在同一个音上两周了，越练越急，状态下滑。',
    options:[
      {label:'请声乐大师辅导', desc:'砸钱突破', coins:-15000, skill:+3, mood:+2, player:+4},
      {label:'暂停高音改练低音', desc:'曲线救国', skill:+1, stamina:-3, player:+2},
      {label:'死磕到底', desc:'可能突破也可能伤嗓',
        outcomes:[
          {label:'突破瓶颈', skill:+4, player:+3},
          {label:'嗓子疲劳', stamina:-12, skill:-2, mood:-4, player:-3}
        ]}
    ]
  },
  {
    title:'练习室全面升级', emoji:'🛠️',
    desc:'老练习室地板开裂了，趁机大装修，还能装上新设备。',
    options:[
      {label:'豪华装修', desc:'一步到位', coins:-25000, mood:+5, buffs:[{type:'train', value:3, days:2, label:'训练效果×3'}]},
      {label:'简单翻新', desc:'能用就行', coins:-15000, mood:+2, player:+1},
      {label:'只换地板', desc:'最小投入', coins:-8000, stamina:-2, player:+1}
    ]
  },
  {
    title:'知名制作人抛出橄榄枝', emoji:'🎧',
    desc:'拿过格莱美的制作人想给团体做一张专辑，档期和费用都很高。',
    options:[
      {label:'合作一整张专辑', desc:'国际水准', coins:-30000, skill:+4, fame:+5, player:+5, buffs:[{type:'income', value:1.8, days:2, label:'演出赚钱×1.8'}]},
      {label:'先合作一首单曲', desc:'试水', coins:-20000, skill:+2, fame:+3, player:+3},
      {label:'婉拒', desc:'控制预算', coins:+10000, player:-2}
    ]
  },
  {
    title:'成员自作曲被老师称赞', emoji:'✍️',
    desc:'成员写的新 demo 被制作人夸奖"很有灵气"，建议正式发行。',
    options:[
      {label:'正式发行单曲', desc:'让作品见光', coins:-15000, skill:+3, fans:+12000, player:+4},
      {label:'先内部打磨', desc:'慢工出细活', skill:+2, stamina:-4, player:+2},
      {label:'先压着，等好时机', desc:'怕被埋没', mood:-3, player:-2}
    ]
  },
  {
    title:'爆款综艺邀约常驻', emoji:'📺',
    desc:'现象级综艺想请两名成员常驻一季，曝光巨大但每周都要录。',
    options:[
      {label:'安排主力成员常驻', desc:'曝光换人气', fame:+6, coins:+40000, stamina:-15, player:+4},
      {label:'轮流常驻', desc:'雨露均沾', fame:+4, coins:+30000, stamina:-10, player:+3},
      {label:'婉拒，专心音乐', desc:'保作品质量', skill:+2, fame:-2, player:+2, buffs:[{type:'train', value:2, days:3, label:'训练效果×2'}]}
    ]
  },
  {
    title:'全网宣传期启动', emoji:'📣',
    desc:'新专辑进入宣传期，各平台流量倾斜，是圈粉黄金窗口。',
    options:[
      {label:'加大投放', desc:'烧钱买曝光', coins:-20000, fame:+4, player:+3, buffs:[{type:'fans', value:2.2, days:2, label:'涨粉×2.2'}]},
      {label:'精准投放', desc:'性价比优先', coins:-15000, fame:+3, player:+2},
      {label:'自然发酵', desc:'不花钱，看命', fame:+1, player:-1}
    ]
  },
  {
    title:'合作场馆给出优惠', emoji:'🏢',
    desc:'长期合作的场馆主动降价，还愿意在空档期给团体免费用排练。',
    options:[
      {label:'签下优惠套餐', desc:'锁定福利', coins:-6000, player:+2, buffs:[{type:'cost', value:0.5, days:4, label:'活动成本×0.5'}]},
      {label:'只谈单次优惠', desc:'灵活', coins:-5000, player:+1},
      {label:'再压价', desc:'贪心可能谈崩',
        outcomes:[
          {label:'谈到更低', coins:-8000, player:+3, buffs:[{type:'cost', value:0.5, days:4, label:'活动成本×0.5'}]},
          {label:'对方不干了', player:-2}
        ]}
    ]
  },
  {
    title:'营养师随行建议', emoji:'🥗',
    desc:'营养师评估后建议调整饮食，能明显改善成员的体力和状态。',
    options:[
      {label:'全员定制营养餐', desc:'健康投资', coins:-12000, stamina:+8, mood:+3, player:+3, buffs:[{type:'rest', value:2, days:2, label:'休息效果×2'}]},
      {label:'只给重点成员配', desc:'小范围试水', coins:-8000, stamina:+4, player:+2},
      {label:'不信这套', desc:'省下钱', coins:+5000, stamina:-3, player:-2}
    ]
  },
  {
    title:'健身教练特训营', emoji:'🏋️',
    desc:'健身教练提议带全员练一个月体能，能明显提升舞台耐力。',
    options:[
      {label:'全员参训', desc:'痛并快乐着', coins:-10000, stamina:+10, player:+3, buffs:[{type:'train', value:2, days:3, label:'训练效果×2'}]},
      {label:'派 3 人先练', desc:'试试效果', coins:-7000, stamina:+5, player:+2},
      {label:'不参加', desc:'保持现状', stamina:-2, player:-2}
    ]
  },
  {
    title:'品牌热度周期到来', emoji:'📈',
    desc:'多品牌同时进入推广期，广告投放预算充足，正是接单好时候。',
    options:[
      {label:'趁机多接广告', desc:'赚一波', coins:+40000, stamina:-8, player:+3, buffs:[{type:'income', value:1.5, days:3, label:'演出赚钱×1.5'}]},
      {label:'选择性接精品', desc:'挑好的', coins:+25000, fame:+3, player:+2},
      {label:'不追热度', desc:'错过行情', player:-3}
    ]
  },
  {
    title:'媒体空窗期', emoji:'📰',
    desc:'最近没什么新闻热点，媒体想约团体做深度访谈，价格开得很高。',
    options:[
      {label:'接受专访', desc:'钱多事少', coins:+30000, fame:+2, stamina:-3, player:+2},
      {label:'索要更高采访费', desc:'趁火打劫',
        outcomes:[
          {label:'谈成高价', coins:+40000, player:+4},
          {label:'对方放弃', coins:+5000, player:-2}
        ]},
      {label:'婉拒，专注训练', desc:'避开镜头', skill:+2, stamina:-4, player:+1}
    ]
  },
  {
    title:'全员状态大洗牌', emoji:'🔀',
    desc:'风水师朋友开玩笑说"该让全员状态平均一下"，你居然认真考虑了这个建议。',
    options:[
      {label:'全员取平均', desc:'均衡发展', special:'avgAll', player:+2},
      {label:'粉丝也平均一下', desc:'共同富裕', special:'avgFans', player:+2},
      {label:'当没听见', desc:'保持现状', player:-1}
    ]
  },
  {
    title:'神秘股神来信', emoji:'📈',
    desc:'一封匿名邮件声称"明天股市必涨"，还附了一份专业的分析报告。',
    options:[
      {label:'相信他，明天加仓', desc:'赌一把', coins:-30000, player:-1, special:'stockUp'},
      {label:'卖出所有股票避险', desc:'落袋为安', coins:+10000, player:+2},
      {label:'删掉邮件', desc:'不信玄学', player:0}
    ]
  },
  {
    title:'天降神秘投资人', emoji:'🤵',
    desc:'一位神秘富商表示很欣赏团体，想注资，但提出了一些奇怪的条件。',
    options:[
      {label:'接受注资', desc:'资金翻倍，但自由度下降', special:'coinsDouble', fame:+2, player:-3},
      {label:'婉拒并保持独立', desc:'穷但自由', player:+4},
      {label:'讨价还价', desc:'谈崩就啥都没有',
        outcomes:[
          {label:'谈成一半注资', coins:+30000, player:+2},
          {label:'对方拂袖而去', player:-2}
        ]}
    ]
  },
  {
    title:'公司资金告急', emoji:'🆘',
    desc:'财务紧急报告：下月工资快发不出了，必须立刻想办法。',
    options:[
      {label:'出售部分股票', desc:'割肉保工资', coins:+30000, player:-2},
      {label:'全员降薪一个月', desc:'共渡难关', coins:+50000, mood:-8, player:-4},
      {label:'找银行谈过桥贷款', desc:'拆东墙补西墙',
        outcomes:[
          {label:'贷到过桥款', coins:+50000, debt:+30000, player:-3},
          {label:'被银行拒绝', player:-4}
        ]}
    ]
  },
  {
    title:'神秘好运降临', emoji:'🍀',
    desc:'前台捡到一个信封，里面是一张匿名支票和一张纸条："加油，看好你们"。',
    options:[
      {label:'收下支票', desc:'天上掉馅饼', coins:+30000, player:+2},
      {label:'捐给公益', desc:'传递好运', fans:+10000, player:+4, mood:+5},
      {label:'报警处理', desc:'怕有诈', coins:-5000, player:+1}
    ]
  },
  {
    title:'全员满血复活的机会', emoji:'⚡',
    desc:'经纪公司拿到一批顶级理疗师资源，能让全员状态瞬间拉满，但只够用一次。',
    options:[
      {label:'现在就用', desc:'立刻满状态', special:'healAll', coins:-10000, player:+3},
      {label:'留着关键时候用', desc:'储备起来', player:+2},
      {label:'转卖给同行', desc:'变现', coins:+20000, player:-2}
    ]
  },
  {
    title:'圈内前辈突然提携', emoji:'🤝',
    desc:'圈内德高望重的前辈公开夸赞团体"未来可期"，还主动邀约合作。',
    options:[
      {label:'接住人脉', desc:'多多走动', fame:+4, coins:-5000, player:+4, buffs:[{type:'income', value:1.5, days:3, label:'演出赚钱×1.5'}]},
      {label:'发帖感谢', desc:'体面回应', fame:+3, player:+2},
      {label:'低调不回应', desc:'怕被说蹭热度', fame:+1, player:-2}
    ]
  },
  {
    title:'全员名气大涨的好事', emoji:'🌟',
    desc:'团体入选年度青年偶像榜，官方背书，正是宣传的好时机。',
    options:[
      {label:'大张旗鼓宣传', desc:'把荣誉用足', special:'fameBoost', fans:+15000, player:+4},
      {label:'低调感谢', desc:'避免招黑', fame:+3, player:+2},
      {label:'不宣传', desc:'白白浪费', player:-2}
    ]
  },
  {
    title:'一次实力跃升的集训', emoji:'🧗',
    desc:'公司决定安排一次封闭式集训，冲刺下个月的考核。',
    options:[
      {label:'高强度集训', desc:'实力飞跃', special:'skillBoost', stamina:-15, player:+3, buffs:[{type:'train', value:2, days:3, label:'训练效果×2'}]},
      {label:'中等强度', desc:'稳扎稳打', skill:+3, stamina:-8, player:+2},
      {label:'不集训', desc:'保持状态', stamina:-3, player:-2}
    ]
  },
  {
    title:'黑粉网暴升级', emoji:'🌋',
    desc:'恶意剪辑视频被推上热门，评论区和私信开始沦陷，舆情持续升温。',
    options:[
      {label:'砸钱请公关团队', desc:'花钱灭火', coins:-30000, fans:-5000, player:+4},
      {label:'硬扛，等热度过去', desc:'省下公关费但损失收益', buffs:[{type:'fans', value:0.6, days:2, label:'涨粉×0.6'}], fans:-10000, player:-4},
      {label:'反手起诉造谣者', desc:'赌一把',
        outcomes:[
          {label:'胜诉，口碑逆转', fans:+15000, player:+6},
          {label:'取证困难，不了了之', coins:-20000, player:-3}
        ]}
    ]
  },
  {
    title:'行业淡季来袭', emoji:'📉',
    desc:'演出市场进入淡季，通告明显减少，各家都在抢有限的资源。',
    options:[
      {label:'加大营销投入', desc:'淡季抢市场', coins:-20000, buffs:[{type:'income', value:1.5, days:3, label:'演出赚钱×1.5'}], player:+3},
      {label:'硬扛过去', desc:'收益缩水', buffs:[{type:'income', value:0.6, days:2, label:'演出赚钱×0.6'}], player:-2},
      {label:'转型线上内容', desc:'换个赛道', coins:-10000, fans:+8000, buffs:[{type:'income', value:0.7, days:3, label:'演出赚钱×0.7'}]}
    ]
  },
  {
    title:'排练场馆维修', emoji:'🏗️',
    desc:'常去的排练场馆要封闭维修一个月，找新场地的成本不低。',
    options:[
      {label:'花钱租专业新场地', desc:'贵但舒心', coins:-15000, buffs:[{type:'train', value:1.5, days:4, label:'训练效果×1.5'}], player:+2},
      {label:'挤在旧场地凑合', desc:'省钱但效率低', buffs:[{type:'cost', value:1.3, days:3, label:'活动成本×1.3'}], mood:-5, player:-3},
      {label:'延期排练', desc:'拖到场馆修好', stamina:-8, coins:-30000, skill:-1, player:-3}
    ]
  },
  {
    title:'成员状态集体下滑', emoji:'📉',
    desc:'连续高强度工作后，全员体力和心情都在下滑，效率肉眼可见变差。',
    options:[
      {label:'花钱调理身体', desc:'请理疗师+营养餐', coins:-12000, buffs:[{type:'rest', value:1.4, days:3, label:'休息效果×1.4'}], stamina:+5, player:+3},
      {label:'硬扛', desc:'状态会更差', buffs:[{type:'rest', value:0.6, days:2, label:'休息效果×0.6'}], mood:-5, player:-3},
      {label:'全员放假两天', desc:'破财买休整', coins:-20000, stamina:+15, mood:+8, player:+4}
    ]
  },
  {
    title:'演出审批卡壳', emoji:'📄',
    desc:'大演出的审批材料被退回，缺一个文件，不补就赶不上档期。',
    options:[
      {label:'花钱加急办理', desc:'用钱买时间', coins:-20000, player:+2},
      {label:'等正常流程', desc:'可能错过演出', buffs:[{type:'income', value:0.6, days:2, label:'演出赚钱×0.6'}], player:-3},
      {label:'托关系找熟人', desc:'欠人情',
        outcomes:[
          {label:'顺利办下', player:+3},
          {label:'人情不够硬', coins:-10000, buffs:[{type:'income', value:0.6, days:2, label:'演出赚钱×0.6'}], player:-2}
        ]}
    ]
  },
  {
    title:'竞品组团发新歌', emoji:'🎼',
    desc:'对家团体赶在新歌发布前官宣了同风格专辑，正面撞车。',
    options:[
      {label:'砸钱打歌宣传', desc:'正面硬刚', coins:-25000, buffs:[{type:'fans', value:1.8, days:2, label:'涨粉×1.8'}], player:+3},
      {label:'硬扛，正常发布', desc:'可能被分流', buffs:[{type:'fans', value:0.6, days:2, label:'涨粉×0.6'}], player:-3},
      {label:'蹭对方热度炒话题', desc:'剑走偏锋',
        outcomes:[
          {label:'话题出圈', fans:+15000, player:+4},
          {label:'被嘲碰瓷', fans:-10000, player:-4}
        ]}
    ]
  },
  {
    title:'媒体集体唱衰', emoji:'🗞️',
    desc:'几家营销号联动发稿，预测团体"流量见顶"，唱衰文章满天飞。',
    options:[
      {label:'买正面通稿对冲', desc:'用钱洗舆论', coins:-15000, player:+3},
      {label:'硬扛，用成绩说话', desc:'真相最有力', buffs:[{type:'income', value:0.7, days:3, label:'演出赚钱×0.7'}], fans:-8000, player:+1},
      {label:'反向营销自嘲', desc:'黑红也是红',
        outcomes:[
          {label:'自嘲出圈', fans:+12000, player:+4},
          {label:'被说破罐破摔', fans:-8000, player:-3}
        ]}
    ]
  },
  {
    title:'排练场地被占', emoji:'🚧',
    desc:'预定的排练室被别的团队加价抢走，今晚的训练没地方去。',
    options:[
      {label:'临时租高价场地', desc:'破费但训练不断', coins:-10000, buffs:[{type:'train', value:1.5, days:4, label:'训练效果×1.5'}]},
      {label:'硬扛，改到天台练', desc:'艰苦但省心', buffs:[{type:'train', value:0.5, days:2, label:'训练效果×0.5'}], stamina:-6, player:-2},
      {label:'线上视频训练', desc:'效率打折', buffs:[{type:'train', value:0.6, days:3, label:'训练效果×0.6'}]}
    ]
  },
  {
    title:'神秘商人卖好运符', emoji:'🔮',
    desc:'一个神秘人拦下你，说他的"好运符"能让团体演出翻倍，开价不低。',
    options:[
      {label:'买一个试试', desc:'先花钱后见效', coins:-15000, buffs:[{type:'income', value:1.5, days:3, label:'演出赚钱×1.5'}], player:-2},
      {label:'砍价再买', desc:'赌一把',
        outcomes:[
          {label:'半价买到', coins:-8000, buffs:[{type:'income', value:1.5, days:3, label:'演出赚钱×1.5'}], player:-1},
          {label:'对方不卖', player:0}
        ]},
      {label:'不理他', desc:'封建迷信', player:+1}
    ]
  },
  {
    title:'朋友劝你投资新项目', emoji:'📊',
    desc:'圈内朋友拉你投资一个演唱会制作项目，回报高但周期长。',
    options:[
      {label:'投大钱', desc:'高风险高回报', coins:-20000, buffs:[{type:'income', value:1.8, days:2, label:'演出赚钱×1.8'}], player:-1},
      {label:'投小钱', desc:'意思意思', coins:-8000, buffs:[{type:'income', value:1.5, days:3, label:'演出赚钱×1.5'}]},
      {label:'不投', desc:'稳字当头', player:+1}
    ]
  },
  {
    title:'天气之子预兆', emoji:'🌦️',
    desc:'某成员突然很笃定地说"接下来训练会很顺"，还让全员一起冥想。',
    options:[
      {label:'陪他冥想，心情先波动', desc:'先抑后扬', mood:-10, buffs:[{type:'rest', value:2, days:2, label:'休息效果×2'}], player:+2},
      {label:'配合但不认真', desc:'半信半疑', mood:-3, buffs:[{type:'rest', value:1.4, days:3, label:'休息效果×1.4'}]},
      {label:'别搞玄学', desc:'按部就班', buffs:[{type:'cost', value:1.3, days:3, label:'活动成本×1.3'}], player:-2}
    ]
  },
  {
    title:'透支下月广告预算', emoji:'💳',
    desc:'财务建议预支下个月的广告预算补这个月的缺口，下月就得勒紧裤腰带。',
    options:[
      {label:'预支', desc:'先花未来的钱', coins:+30000, buffs:[{type:'income', value:0.6, days:2, label:'演出赚钱×0.6'}], player:-3},
      {label:'预支一半', desc:'折中', coins:+15000, buffs:[{type:'income', value:0.7, days:3, label:'演出赚钱×0.7'}], player:-2},
      {label:'不预支', desc:'自己想办法', player:+2}
    ]
  },
  {
    title:'粉丝流失预警', emoji:'⚠️',
    desc:'数据后台显示近一周活跃粉丝明显减少，再不行动就要被"取关潮"了。',
    options:[
      {label:'砸钱办回馈活动', desc:'花钱留人', coins:-20000, buffs:[{type:'fans', value:1.8, days:2, label:'涨粉×1.8'}], player:+3},
      {label:'硬扛，等风头过去', desc:'流失会加剧', buffs:[{type:'fans', value:0.6, days:2, label:'涨粉×0.6'}], fans:-8000, player:-4},
      {label:'紧急出新物料', desc:'低成本止损', coins:-10000, fans:+8000, player:+1}
    ]
  },
  {
    title:'全员海边拍片晒伤', emoji:'🥵',
    desc:'广告拍摄在海边暴晒一天，全员晒伤，又痒又痛，状态堪忧。',
    options:[
      {label:'花钱做晒后护理', desc:'及时补救', coins:-8000, buffs:[{type:'rest', value:2, days:2, label:'休息效果×2'}], player:+2},
      {label:'硬扛', desc:'又痒又累', stamina:-10, buffs:[{type:'rest', value:0.7, days:3, label:'休息效果×0.7'}], mood:-6, player:-3},
      {label:'停工休整一天', desc:'养伤为主', stamina:+10, coins:-15000, player:+2}
    ]
  },
  {
    title:'录音棚档期冲突', emoji:'🎚️',
    desc:'约好的录音棚被大牌明星临时续约，要么换棚要么等着。',
    options:[
      {label:'花钱换高级棚', desc:'多花点但效率高', coins:-15000, buffs:[{type:'train', value:1.5, days:4, label:'训练效果×1.5'}], player:+1},
      {label:'硬扛等空档', desc:'进度拖慢', buffs:[{type:'train', value:0.5, days:2, label:'训练效果×0.5'}], skill:-1, player:-3},
      {label:'改期录制', desc:'档期全乱', coins:-10000, stamina:-5, player:-2}
    ]
  },
  {
    title:'低价商单找上门', emoji:'🏷️',
    desc:'一个口碑不太好的品牌想低价请团体带货，钱不少但可能伤名声。',
    options:[
      {label:'接单，钱先赚了', desc:'透支口碑', coins:+20000, buffs:[{type:'income', value:0.7, days:3, label:'演出赚钱×0.7'}], fans:-8000, player:-4},
      {label:'婉拒', desc:'保名声', player:+3},
      {label:'要求加价才接', desc:'赌品牌方急用',
        outcomes:[
          {label:'品牌加价', coins:+30000, player:+2},
          {label:'品牌换人', player:-2}
        ]}
    ]
  },
  {
    title:'代言物料拍摄改期', emoji:'📅',
    desc:'品牌方临时把广告拍摄提前了两天，打乱了整周排练计划。',
    options:[
      {label:'协调补拍，加钱保档', desc:'花钱买顺', coins:-10000, buffs:[{type:'income', value:1.5, days:3, label:'演出赚钱×1.5'}], player:+2},
      {label:'硬挤出时间去拍', desc:'两边硬撑', stamina:-8, buffs:[{type:'cost', value:1.3, days:3, label:'活动成本×1.3'}], player:-2},
      {label:'拒绝改期', desc:'守住原计划', buffs:[{type:'train', value:1.5, days:4, label:'训练效果×1.5'}], player:-1}
    ]
  },
  {
    title:'音乐节电子票平台崩了', emoji:'📱',
    desc:'音乐节开票瞬间售票平台全线崩溃，粉丝抢不到票在超话炸锅。',
    options:[
      {label:'官方补偿延期购票', desc:'安抚粉丝', coins:-8000, buffs:[{type:'fans', value:1.5, days:3, label:'涨粉×1.5'}], player:+3},
      {label:'等平台自己修复', desc:'被动挨骂', buffs:[{type:'income', value:0.7, days:3, label:'演出赚钱×0.7'}], fans:-5000, player:-3},
      {label:'联合平台发声明', desc:'甩锅给平台', coins:-5000, buffs:[{type:'fans', value:1.5, days:3, label:'涨粉×1.5'}], player:-1}
    ]
  },
  {
    title:'新专预告片爆火', emoji:'🎬',
    desc:'新专辑预告片发布三小时播放量破千万，全网都在讨论。',
    options:[
      {label:'趁热追加宣发物料', desc:'接住这波流量', coins:-12000, buffs:[{type:'fans', value:1.8, days:2, label:'涨粉×1.8'}], player:+4},
      {label:'追加一支拍摄花絮', desc:'低成本加料', coins:-5000, buffs:[{type:'fans', value:1.5, days:3, label:'涨粉×1.5'}], player:+2},
      {label:'保持神秘不营业', desc:'吊胃口', buffs:[{type:'fans', value:0.7, days:3, label:'涨粉×0.7'}], player:-2}
    ]
  },
  {
    title:'成员口播说错季节', emoji:'🗣️',
    desc:'推广口播里成员把"春季限定"说成了"冬季限定"，弹幕一片问号。',
    options:[
      {label:'重录补拍', desc:'花小钱保口碑', coins:-6000, buffs:[{type:'income', value:1.5, days:3, label:'演出赚钱×1.5'}], player:+3},
      {label:'自嘲玩梗回应', desc:'把失误变梗', buffs:[{type:'fans', value:1.5, days:3, label:'涨粉×1.5'}], player:+2},
      {label:'冷处理', desc:'等热度过去', buffs:[{type:'income', value:0.7, days:3, label:'演出赚钱×0.7'}], player:-3}
    ]
  },
  {
    title:'品牌方追加年度合作', emoji:'🤝',
    desc:'合作品牌对销量非常满意，提出追加一整年的深度合作。',
    options:[
      {label:'签下年度长约', desc:'绑定长期收入', coins:+30000, buffs:[{type:'income', value:1.5, days:3, label:'演出赚钱×1.5'}], player:+4},
      {label:'只接季度合作', desc:'留足自由度', coins:+15000, buffs:[{type:'income', value:1.5, days:3, label:'演出赚钱×1.5'}], player:+2},
      {label:'婉拒，专注内容', desc:'不接商单', buffs:[{type:'train', value:1.5, days:4, label:'训练效果×1.5'}], player:+1}
    ]
  },
  {
    title:'排练时间被场馆压缩', emoji:'⏱️',
    desc:'场馆档期被更贵的演出抢走一半，排练时间只剩原来的一半。',
    options:[
      {label:'加钱延租排练时间', desc:'花钱买时间', coins:-12000, buffs:[{type:'train', value:1.5, days:4, label:'训练效果×1.5'}], player:+2},
      {label:'精简排练内容', desc:'挑重点练', buffs:[{type:'train', value:0.6, days:3, label:'训练效果×0.6'}], player:-2},
      {label:'换到早间低价时段', desc:'早起苦练', stamina:-8, buffs:[{type:'train', value:1.5, days:4, label:'训练效果×1.5'}], player:+1}
    ]
  },
  {
    title:'师兄团邀约合体舞台', emoji:'🎤',
    desc:'人气师兄团主动邀约合体舞台，曝光巨大但要求配合排练。',
    options:[
      {label:'接下合体舞台', desc:'借师兄的流量', buffs:[{type:'fans', value:1.8, days:2, label:'涨粉×1.8'}], stamina:-6, player:+3},
      {label:'谈分成再合作', desc:'条件谈清楚', coins:+20000, buffs:[{type:'income', value:1.5, days:3, label:'演出赚钱×1.5'}], player:+2},
      {label:'婉拒', desc:'专注自身', buffs:[{type:'train', value:1.5, days:4, label:'训练效果×1.5'}], player:-1}
    ]
  },
  {
    title:'舞担旧伤复发', emoji:'🩹',
    desc:'舞蹈担当旧伤复发，医生建议要么手术要么长期保守治疗。',
    options:[
      {label:'手术彻底治疗', desc:'长痛不如短痛', coins:-20000, buffs:[{type:'train', value:2, days:3, label:'训练效果×2'}], stamina:-4, player:+5},
      {label:'保守治疗', desc:'边治边练', buffs:[{type:'train', value:0.6, days:3, label:'训练效果×0.6'}], coins:-8000, player:+2},
      {label:'硬扛着继续跳', desc:'风险很大', stamina:-12, buffs:[{type:'train', value:0.5, days:2, label:'训练效果×0.5'}], player:-5}
    ]
  },
  {
    title:'海外打歌节目邀约', emoji:'🌏',
    desc:'海外一线打歌节目发来邀约，国际化曝光的机会。',
    options:[
      {label:'全团赴海外打歌', desc:'国际舞台', coins:-15000, buffs:[{type:'fans', value:1.8, days:2, label:'涨粉×1.8'}], stamina:-6, player:+4},
      {label:'只谈线上合作', desc:'成本可控', coins:+10000, buffs:[{type:'income', value:1.5, days:3, label:'演出赚钱×1.5'}], player:+1},
      {label:'拒绝，专心国内', desc:'保守', buffs:[{type:'fans', value:0.7, days:3, label:'涨粉×0.7'}], player:-2}
    ]
  },
  {
    title:'机场VIP通道谈崩', emoji:'✈️',
    desc:'机场 VIP 通道续费谈判破裂，下周行程要从普通通道走。',
    options:[
      {label:'加钱续VIP通道', desc:'花钱买清净', coins:-8000, buffs:[{type:'rest', value:1.4, days:3, label:'休息效果×1.4'}], player:+2},
      {label:'走普通通道', desc:'被围堵又累', stamina:-6, buffs:[{type:'rest', value:0.7, days:3, label:'休息效果×0.7'}], player:-2},
      {label:'找合作方分摊费用', desc:'拉赞助', coins:-3000, buffs:[{type:'rest', value:1.4, days:3, label:'休息效果×1.4'}], player:+1}
    ]
  },
  {
    title:'粉丝自发放映会', emoji:'🎞️',
    desc:'粉丝自发组织线下观影会庆祝团体出道周年，规模还不小。',
    options:[
      {label:'官方认领并赞助场地', desc:'花小钱办大事', coins:-8000, buffs:[{type:'fans', value:1.5, days:3, label:'涨粉×1.5'}], player:+4},
      {label:'转发感谢粉丝', desc:'低成本示好', buffs:[{type:'fans', value:1.5, days:3, label:'涨粉×1.5'}], player:+2},
      {label:'不回应', desc:'寒了粉丝的心', buffs:[{type:'fans', value:0.7, days:3, label:'涨粉×0.7'}], player:-3}
    ]
  },
  {
    title:'摄影师临时罢拍', emoji:'📸',
    desc:'约好的封面摄影师因档期纠纷临时罢拍，明天就要拍摄。',
    options:[
      {label:'加钱安抚摄影师', desc:'破财消灾', coins:-10000, buffs:[{type:'income', value:1.5, days:3, label:'演出赚钱×1.5'}], player:+2},
      {label:'紧急换摄影师', desc:'风格要重调', coins:-5000, buffs:[{type:'income', value:0.7, days:3, label:'演出赚钱×0.7'}], player:-1},
      {label:'改期拍摄', desc:'拖延节奏', stamina:-4, buffs:[{type:'cost', value:1.3, days:3, label:'活动成本×1.3'}], player:-2}
    ]
  },
  {
    title:'自制团综招商成功', emoji:'📺',
    desc:'自制团综方案打动了大赞助商，冠名费比预期高出一截。',
    options:[
      {label:'扩大制作规模', desc:'钱都投回去', coins:-15000, buffs:[{type:'income', value:1.5, days:3, label:'演出赚钱×1.5'},{type:'fans', value:1.5, days:3, label:'涨粉×1.5'}], player:+4},
      {label:'稳扎稳打拍完', desc:'落袋为安', coins:+30000, buffs:[{type:'fans', value:1.5, days:3, label:'涨粉×1.5'}], player:+2},
      {label:'推迟到下一季', desc:'时机不等人', buffs:[{type:'income', value:0.7, days:3, label:'演出赚钱×0.7'}], player:-3}
    ]
  },
  {
    title:'金牌录音师被挖走', emoji:'🎚️',
    desc:'合作多年的金牌录音师被对家高薪挖走，新歌录制陷入僵局。',
    options:[
      {label:'高价把人留回来', desc:'舍不得人才', coins:-20000, buffs:[{type:'train', value:1.5, days:4, label:'训练效果×1.5'}], player:+3},
      {label:'启用新人录音师', desc:'给新人机会', buffs:[{type:'train', value:0.6, days:3, label:'训练效果×0.6'}], player:+1},
      {label:'借设备自己录', desc:'省钱但费劲', coins:-5000, buffs:[{type:'train', value:1.5, days:4, label:'训练效果×1.5'}], stamina:-4, player:+1}
    ]
  },
  {
    title:'盲盒联名大卖', emoji:'🎁',
    desc:'与潮玩品牌的盲盒联名上线即售罄，二手市场溢价三倍。',
    options:[
      {label:'加急补货再赚一波', desc:'趁热打铁', coins:+40000, buffs:[{type:'fans', value:1.5, days:3, label:'涨粉×1.5'}], player:+3},
      {label:'限量不补，保值炒作', desc:'饥饿营销', coins:+30000, fans:-3000, player:+2},
      {label:'不加货不宣传', desc:'佛系运营', buffs:[{type:'income', value:0.7, days:3, label:'演出赚钱×0.7'}], player:-2}
    ]
  },
  {
    title:'化妆师集体请辞', emoji:'💄',
    desc:'化妆团队因为加班太多集体递辞呈，明天还有红毯活动。',
    options:[
      {label:'涨薪+加人手挽留', desc:'花钱保团队', coins:-15000, buffs:[{type:'rest', value:1.4, days:3, label:'休息效果×1.4'}], player:+3},
      {label:'临时外包化妆', desc:'风格不稳', buffs:[{type:'rest', value:0.7, days:3, label:'休息效果×0.7'}], mood:-4, player:-2},
      {label:'成员自己化妆', desc:'硬着头皮上', stamina:-6, buffs:[{type:'rest', value:0.6, days:2, label:'休息效果×0.6'}], player:-3}
    ]
  },
  {
    title:'慈善晚会公益邀约', emoji:'🕊️',
    desc:'大型慈善晚会邀约义演，没有出场费但全网直播。',
    options:[
      {label:'免费义演', desc:'口碑拉满', fame:+4, stamina:-4, player:+5},
      {label:'带新歌首唱参演', desc:'既公益又宣传', fame:+3, buffs:[{type:'fans', value:1.5, days:3, label:'涨粉×1.5'}], player:+4},
      {label:'婉拒', desc:'错失口碑', fame:-2, player:-2}
    ]
  },
  {
    title:'周边被仿冒', emoji:'🧸',
    desc:'市面上出现大量仿冒周边，质量粗糙还印着团名，粉丝误购后差评。',
    options:[
      {label:'起诉+官方声明', desc:'维权到底', coins:-15000, buffs:[{type:'income', value:1.5, days:3, label:'演出赚钱×1.5'}], player:+3},
      {label:'官方辟谣+辨别指南', desc:'低成本止损', coins:-5000, buffs:[{type:'fans', value:1.5, days:3, label:'涨粉×1.5'}], player:+2},
      {label:'不管', desc:'差评继续发酵', buffs:[{type:'income', value:0.7, days:3, label:'演出赚钱×0.7'}], fans:-3000, player:-3}
    ]
  },
  {
    title:'制作团队获国际大奖', emoji:'🏆',
    desc:'幕后制作团队凭借一支 MV 拿下国际视觉大奖，全网刷屏。',
    options:[
      {label:'借势宣传制作实力', desc:'把荣誉变现', coins:-8000, buffs:[{type:'train', value:1.5, days:4, label:'训练效果×1.5'},{type:'fans', value:1.5, days:3, label:'涨粉×1.5'}], player:+4},
      {label:'内部庆功', desc:'犒劳团队', coins:-10000, buffs:[{type:'train', value:1.5, days:4, label:'训练效果×1.5'}], mood:+5, player:+3},
      {label:'低调处理', desc:'错过宣传窗口', buffs:[{type:'fans', value:0.7, days:3, label:'涨粉×0.7'}], player:-2}
    ]
  },
  {
    title:'公司服务器被黑', emoji:'🖥️',
    desc:'官网凌晨遭黑客攻击，会员数据页面全部打不开，粉丝急了。',
    options:[
      {label:'紧急修复+加强防护', desc:'花钱保安全', coins:-12000, buffs:[{type:'income', value:1.5, days:3, label:'演出赚钱×1.5'}], player:+3},
      {label:'报案+备份恢复', desc:'按流程走', coins:-5000, buffs:[{type:'income', value:1.5, days:3, label:'演出赚钱×1.5'}], player:+1},
      {label:'拖延修复', desc:'粉丝持续流失', buffs:[{type:'fans', value:0.6, days:2, label:'涨粉×0.6'}], player:-4}
    ]
  },
  {
    title:'资本家的糖果陷阱', emoji:'🍬',
    desc:'一位神秘投资人愿意一次性注资一大笔钱，条件是接下来几天的全部收益都要分他三成。贪还是不贪？',
    options:[
      {label:'签，先拿到钱再说', desc:'巨额现金，但收益大降', coins:+80000, buffs:[{type:'income', value:0.6, days:5, label:'演出赚钱×0.6'}], player:-2},
      {label:'签，但要砍分成', desc:'少要点钱换小分成', coins:+30000, buffs:[{type:'income', value:0.7, days:3, label:'演出赚钱×0.7'}], player:+1},
      {label:'婉拒', desc:'不贪这点钱', fame:+2, player:+3}
    ]
  },
  {
    title:'两面派的广告商', emoji:'🤡',
    desc:'一家广告商给出诱人的演出赚钱加成，但要求你们同时接另一个低俗代言，可能败坏路人缘。',
    options:[
      {label:'双代言都接', desc:'钱多但掉粉', buffs:[{type:'income', value:2.0, days:2, label:'演出赚钱×2.0'}], fans:-15000, player:-2},
      {label:'只接高端代言', desc:'保口碑', buffs:[{type:'income', value:1.5, days:3, label:'演出赚钱×1.5'}], player:+2},
      {label:'都不接', desc:'清净', fame:+1, player:+1}
    ]
  },
  {
    title:'训练营魔鬼教官', emoji:'🥋',
    desc:'一位退役传奇舞者空降当临时教官，训练效果惊人，但他脾气暴躁，成员情绪容易崩溃。',
    options:[
      {label:'全程跟练', desc:'实力暴涨但心情暴跌', buffs:[{type:'train', value:3.0, days:2, label:'训练效果×3.0'}], mood:-12, player:+2},
      {label:'只上半天课', desc:'平衡', buffs:[{type:'train', value:2.0, days:3, label:'训练效果×2.0'}], mood:-5, player:+3},
      {label:'婉拒魔鬼训练', desc:'怕成员受不了', stamina:+5, player:-1}
    ]
  },
  {
    title:'粉丝站姐内斗风波', emoji:'⚔️',
    desc:'两个大粉应援站为争夺组织权吵翻天，放话要带走一半粉丝，除非官方出面调解。',
    options:[
      {label:'官方直播调解', desc:'花钱布置场地，化解矛盾', coins:-20000, buffs:[{type:'fans', value:2.2, days:2, label:'涨粉×2.2'}], player:+4},
      {label:'发联合公告降温', desc:'低成本', buffs:[{type:'fans', value:1.5, days:3, label:'涨粉×1.5'}], player:+1},
      {label:'不插手', desc:'任其发展', buffs:[{type:'fans', value:0.6, days:2, label:'涨粉×0.6'}], player:-4}
    ]
  },
  {
    title:'神秘的夜班通告', emoji:'🌙',
    desc:'一个凌晨两点的神秘通告，报酬极其丰厚，但极伤身体，而且谁去谁倒霉。',
    options:[
      {label:'全团硬上', desc:'赚大钱，全员累瘫', coins:+50000, stamina:-25, mood:-15, player:-3},
      {label:'只派体力最好的 3 人', desc:'折中', coins:+20000, stamina:-12, mood:-6, player:+1},
      {label:'拒绝', desc:'好好睡觉', buffs:[{type:'rest', value:2.0, days:2, label:'休息效果×2.0'}], player:+2}
    ]
  },
  {
    title:'代言的暗雷条款', emoji:'💣',
    desc:'合同里藏着一条"若成员人气下降需双倍赔偿"的条款，签字前你发现了它。',
    options:[
      {label:'重新谈判删掉条款', desc:'费时但安全', coins:-10000, buffs:[{type:'income', value:1.5, days:3, label:'演出赚钱×1.5'}], player:+3},
      {label:'赌人气不会跌', desc:'风险自担', coins:+40000, buffs:[{type:'income', value:1.8, days:2, label:'演出赚钱×1.8'}], player:-3},
      {label:'不签了', desc:'稳妥放弃', player:+1}
    ]
  },
  {
    title:'双刃剑的整容传闻', emoji:'🔪',
    desc:'有营销号造谣成员整容，若强硬回怼会让事件发酵，若沉默则任人说三道四，两难。',
    options:[
      {label:'发律师函强硬辟谣', desc:'杀鸡儆猴', coins:-15000, buffs:[{type:'fans', value:1.5, days:3, label:'涨粉×1.5'}], player:+2},
      {label:'晒体检报告自证', desc:'用证据说话', coins:-8000, buffs:[{type:'train', value:2.0, days:3, label:'训练效果×2.0'}], player:+3},
      {label:'冷处理', desc:'任其发酵', buffs:[{type:'fans', value:0.6, days:2, label:'涨粉×0.6'}], player:-4}
    ]
  },
  {
    title:'高回报的夜场演出', emoji:'🌃',
    desc:'一家顶级夜店开出天价请全员演出，但环境和口碑风险都不小，且收益和风险挂钩。',
    options:[
      {label:'接下豪赌', desc:'高风险高回报',
        outcomes:[
          {label:'观众爆满，大赚', coins:+60000, buffs:[{type:'fans', value:1.5, days:3, label:'涨粉×1.5'}], player:+4},
          {label:'被指掉价，口碑受损', fans:-20000, buffs:[{type:'fans', value:0.6, days:2, label:'涨粉×0.6'}], player:-4}
        ]},
      {label:'只演半场降风险', desc:'稳健', coins:+15000, fame:+2, player:+1}
    ]
  },
  {
    title:'慈善晚会的陷阱', emoji:'🎗️',
    desc:'慈善晚会邀约义演，但主办方希望你们"自愿"捐出三成收入，粉丝会盯着你们怎么选。',
    options:[
      {label:'义演并捐款', desc:'口碑拉满但破财', coins:-25000, buffs:[{type:'fans', value:2.0, days:2, label:'涨粉×2.0'}], player:+4},
      {label:'只义演不捐款', desc:'省钱', buffs:[{type:'fans', value:1.5, days:3, label:'涨粉×1.5'}], player:0},
      {label:'借机宣传新歌', desc:'口碑＋曝光', coins:-15000, buffs:[{type:'income', value:1.5, days:3, label:'演出赚钱×1.5'}], player:+2}
    ]
  },
  {
    title:'训练室的魔咒', emoji:'🔮',
    desc:'有成员迷信训练室某个角落"风水不好"，最近训练总出岔子，你该怎么安抚？',
    options:[
      {label:'安排重新布置', desc:'花小钱换心安', coins:-8000, buffs:[{type:'train', value:1.5, days:4, label:'训练效果×1.5'}], player:+3},
      {label:'请大师开光', desc:'心理安慰', coins:-20000, buffs:[{type:'train', value:3.0, days:2, label:'训练效果×3.0'}], player:-1},
      {label:'斥责迷信', desc:'硬刚迷信', mood:-8, stamina:-5, player:-3}
    ]
  },
  {
    title:'迟到的超长假期', emoji:'🏝️',
    desc:'一个被遗忘的法定年假突然兑现，7 名成员要么集体放假，要么折现成钱，你看着办。',
    options:[
      {label:'集体放假 3 天', desc:'身心俱疲需充电', stamina:+30, buffs:[{type:'rest', value:2.0, days:2, label:'休息效果×2.0'}], player:+4},
      {label:'折现成奖金', desc:'钱落袋', coins:+40000, buffs:[{type:'income', value:1.5, days:3, label:'演出赚钱×1.5'}], player:+1},
      {label:'取消假期拼命工作', desc:'榨干员工', stamina:-20, buffs:[{type:'income', value:2.0, days:2, label:'演出赚钱×2.0'}], mood:-10, player:-5}
    ]
  }
];

/* 多日事件链：第一幕可由普通事件池触发，后续幕只在指定日期回归。
   链条步骤追加到 CHOICE_EVENTS，沿用现有图鉴、存档键与选择结果结算。 */
export const EVENT_CHAINS = [
  {
    id:'rumor',
    name:'旧视频风波',
    steps:[
      {
        title:'成员旧视频被恶意剪辑', emoji:'🎭',
        desc:'一段多年前的练习室视频被重新剪辑，配上误导性字幕，正在粉丝圈快速扩散。',
        options:[
          {label:'发布完整原视频', desc:'用事实回应，但要花时间和法务成本', coins:-8000, fans:-3000, player:+3, chainDelay:1},
          {label:'发律师函警告', desc:'强硬处理，先稳住合作方', coins:-18000, fans:-5000, player:+2, chainDelay:2},
          {label:'先不回应，保留证据', desc:'低调观察，但舆情会继续发酵', fans:-12000, mood:-4, player:-2, chainDelay:1},
        ],
      },
      {
        title:'品牌方发来舆情询问', emoji:'💼',
        desc:'合作品牌要求经纪人说明事件处理进度，明早就要回复。',
        options:[
          {label:'主动提交完整时间线', desc:'成本不高，但能把责任讲清楚', coins:-5000, fame:+2, player:+4, chainDelay:1},
          {label:'承诺尽快说明', desc:'先争取时间，后续还要补材料', mood:-2, player:+1, chainDelay:1},
          {label:'回避品牌问题', desc:'短期省事，长期会失去信任', fans:-10000, player:-4, chainDelay:1},
        ],
      },
      {
        title:'记者会当天，舆论开始转向', emoji:'🎤',
        desc:'原视频的完整版本被媒体拿到，围观者等待团体给出最后回应。',
        options:[
          {label:'让成员亲自说明', desc:'真诚回应，代价是额外曝光和成本', coins:-12000, fans:+18000, fame:+3, player:+5},
          {label:'用新作品转移焦点', desc:'把讨论引回作品本身', coins:-8000, fans:+10000, fame:+2, player:+2},
          {label:'继续保持沉默', desc:'把解释权交给时间', fans:-15000, mood:-5, player:-5},
        ],
      },
    ],
  },
  {
    id:'injury',
    name:'受伤疑云',
    steps:[
      {
        title:'排练室传出受伤传闻', emoji:'🩹',
        desc:'有人拍到成员离开排练室时一瘸一拐，照片已经在粉丝群流传。',
        options:[
          {label:'立即安排检查', desc:'花小钱先确认情况', coins:-8000, mood:+3, player:+4, chainDelay:1},
          {label:'让本人私下处理', desc:'减少曝光，但可能耽误恢复', stamina:-8, mood:-4, player:-1, chainDelay:2},
          {label:'公开否认并继续排练', desc:'稳住行程，风险转到成员身上', stamina:-15, mood:-6, player:-4, chainDelay:1},
        ],
      },
      {
        title:'队医给出巡演调整建议', emoji:'🏥',
        desc:'检查结果显示没有骨折，但连续高强度训练会让伤势反复。',
        options:[
          {label:'减少该成员档期', desc:'短期少赚，长期保住主力', coins:-10000, mood:+6, player:+5, chainDelay:1},
          {label:'只调整训练强度', desc:'折中方案，行程基本不变', stamina:+5, player:+2, chainDelay:1},
          {label:'按原计划推进', desc:'用保险和队医兜底，但状态可能恶化', stamina:-18, mood:-8, player:-4, chainDelay:1},
        ],
      },
      {
        title:'成员带着护具回到舞台', emoji:'🌟',
        desc:'调整后的舞台版本已经准备好，粉丝也在等待他重新登台。',
        options:[
          {label:'安排轻量回归舞台', desc:'让成员完成一个安全的高光时刻', fans:+14000, fame:+3, mood:+5, player:+5},
          {label:'直接恢复满档行程', desc:'把损失赚回来，但可能再次受伤', coins:+18000, stamina:-15, mood:-5, player:-3},
          {label:'继续休整到下一周', desc:'最稳妥，但错过这次曝光', mood:+8, fame:-2, player:+2},
        ],
      },
    ],
  },
  {
    id:'sponsor',
    name:'代言脚本风波',
    steps:[
      {
        title:'品牌方临时修改拍摄脚本', emoji:'📝',
        desc:'距离拍摄只剩两天，品牌希望加入一段高风险的即兴表演。',
        options:[
          {label:'要求保留安全版本', desc:'专业但需要重新谈判', coins:-6000, player:+4, chainDelay:1},
          {label:'接受加拍要求', desc:'换更高报酬，成员要额外消耗', coins:+22000, stamina:-10, mood:-5, player:-1, chainDelay:1},
          {label:'让品牌方承担保险', desc:'折中方案，先不动行程', coins:-2000, player:+2, chainDelay:2},
        ],
      },
      {
        title:'合同出现排他条款', emoji:'⚖️',
        desc:'法务发现品牌要求未来三个月不得接同类代言，范围比最初口头约定更宽。',
        options:[
          {label:'重新谈判缩小范围', desc:'保护后续商务空间', coins:-9000, fame:+2, player:+4, chainDelay:1},
          {label:'接受排他换预付款', desc:'现金流变好，但锁死选择', coins:+30000, player:-2, chainDelay:1},
          {label:'放弃这份代言', desc:'干净离场，错失曝光', fame:-2, player:+1, chainDelay:1},
        ],
      },
      {
        title:'发布会前的最终确认', emoji:'📣',
        desc:'品牌、法务和成员团队都在等你拍板，现场镜头已经架好。',
        options:[
          {label:'按修改后的安全脚本执行', desc:'稳妥完成合作，口碑和收入都不差', coins:+16000, fans:+9000, fame:+2, player:+4},
          {label:'把即兴段落改成团体互动', desc:'保留亮点，也给成员发挥空间', coins:+12000, fans:+15000, mood:+3, player:+5},
          {label:'临时撤掉高风险段落', desc:'最安全，但品牌方可能压价', coins:+4000, player:+2},
        ],
      },
    ],
  },
];

EVENT_CHAINS.push(
  {
    id:'memberVoice',
    name:'成员心声',
    careerUnlock:'event_member_voice',
    steps:[
      {
        title:'成员提交个人发展计划', emoji:'🌱',
        desc:'一位成员认真写下未来想尝试的方向，希望公司给他一次证明自己的机会。',
        options:[
          {label:'安排专项训练', desc:'投入时间帮助他补齐能力', coins:-12000, skill:+4, mood:+4, player:+5, chainDelay:2},
          {label:'先安排小型内容试水', desc:'低成本观察市场反应', coins:+8000, fans:+6000, mood:+2, player:+3, chainDelay:1},
          {label:'让他继续等待合适机会', desc:'稳妥但会消磨热情', mood:-5, player:-3, chainDelay:1},
        ],
      },
      {
        title:'试水内容意外获得好评', emoji:'🌟',
        desc:'短片发布后，粉丝开始期待这位成员的个人舞台，团队也面临新的排班选择。',
        options:[
          {label:'顺势推出个人舞台', desc:'把握热度，但需要额外投入', coins:-18000, fans:+18000, fame:+3, skill:+2, player:+6},
          {label:'把功劳归给全团', desc:'强化团队形象，成员略有失落', fans:+10000, mood:-2, player:+3},
          {label:'暂时压下企划', desc:'保留预算，等待更稳妥的档期', coins:+5000, player:+1},
        ],
      },
    ],
  },
  {
    id:'brandExpansion',
    name:'品牌扩张',
    careerUnlock:'contract_brand',
    steps:[
      {
        title:'品牌方提出长期合作', emoji:'💼',
        desc:'一家新品牌希望把团体纳入年度合作名单，但要求先完成一次整合营销试跑。',
        options:[
          {label:'接下整合营销试跑', desc:'建立长期合作基础', coins:+18000, fans:+8000, player:+4, chainDelay:2},
          {label:'要求先看合同细节', desc:'谨慎但会错过首发窗口', mood:+2, player:+3, chainDelay:1},
          {label:'推荐给其他合作方', desc:'保住现有档期，错失新品牌', coins:+5000, player:+1, chainDelay:1},
        ],
      },
      {
        title:'年度合作名单即将公布', emoji:'🏆',
        desc:'试跑数据被品牌高层看到，团队需要决定是否把这份合作升级为年度重点项目。',
        options:[
          {label:'升级为年度重点项目', desc:'收益可观，但会占用更多档期', coins:+42000, fans:+15000, fame:+3, player:+5},
          {label:'保持季度合作', desc:'灵活安排，收益稳定', coins:+22000, fans:+8000, player:+3},
          {label:'婉拒年度绑定', desc:'保留自由度，品牌方略感遗憾', fame:-1, player:+2},
        ],
      },
    ],
  },
  {
    id:'stageEncore',
    name:'全开麦安可夜',
    steps:[
      {
        title:'深夜练习室的全开麦提议', emoji:'🎤',
        desc:'马嘉祺与丁程鑫带头提出：下一场舞台不放垫音、全员全开麦加练一套新走位。团队士气高涨，但排练时间所剩无几。',
        options:[
          {label:'全力支持全开麦加练', desc:'投入声乐与灯光彩排成本，磨出硬实力', coins:-10000, stamina:-8, skill:+4, mood:+5, player:+5, chainDelay:2},
          {label:'保留半开麦稳妥过渡', desc:'控制风险，减少体力消耗', skill:+2, mood:+1, player:+2, chainDelay:1},
          {label:'否决方案，按原编排演出', desc:'省心省力，但少年们眼神黯了下来', mood:-6, player:-3, chainDelay:1},
        ],
      },
      {
        title:'安可舞台灯光亮起', emoji:'✨',
        desc:'现场数万支灯牌连成海洋，七个人站上延伸台前最后一次对视，等待你确认现场收音推流方案。',
        options:[
          {label:'全程高清直拍同步推流', desc:'把真唱实力交给全网检验，一战出圈', coins:+15000, fans:+26000, fame:+4, mood:+6, player:+6},
          {label:'精选高光片段次日宣发', desc:'稳健运营，口碑持续发酵', coins:+10000, fans:+14000, fame:+2, player:+3},
          {label:'仅保留现场记忆不额外宣传', desc:'给到场粉丝独家体验', mood:+8, fans:+6000, player:+2},
        ],
      },
    ],
  },
  {
    id:'duoChallenge',
    name:'双人默契企划',
    steps:[
      {
        title:'节目组邀约双人合宿直播', emoji:'💞',
        desc:'平台临时发起「少年双人默契夜」特别企划，宋亚轩、刘耀文、严浩翔、贺峻霖等人跃跃欲试，希望在轻松氛围里展现真实日常。',
        options:[
          {label:'策划双人接歌与厨艺挑战', desc:'投入轻策划费，打造高糖高笑点名场面', coins:-6000, fans:+12000, mood:+6, player:+4, chainDelay:1},
          {label:'自由发挥不设脚本', desc:'成本为零，全看少年们的临场接梗', fans:+8000, mood:+4, player:+3, chainDelay:1},
          {label:'把直播改成单人轮流念稿', desc:'绝对安全但少了灵魂', mood:-4, fans:-2000, player:-3, chainDelay:1},
        ],
      },
      {
        title:'双人名场面冲上热搜', emoji:'🔥',
        desc:'昨晚直播里的自然互动被剪成无数二创，评论区都在催更后续合作舞台。',
        options:[
          {label:'趁热拍一支双人练习室花絮', desc:'低成本收割高黏性粉丝', coins:-4000, fans:+20000, fame:+3, mood:+5, player:+5},
          {label:'把热度引流到团体主舞台', desc:'稳固团粉大盘，收益均衡', coins:+12000, fans:+12000, fame:+2, player:+4},
          {label:'冷处理避免过度捆绑', desc:'节奏克制，稳住路人盘', fame:+1, player:+2},
        ],
      },
    ],
  },
);

EVENT_CHAINS.forEach(chain => {
  chain.steps = chain.steps.map((event, index) => ({
    ...event,
    chain: {
      id: chain.id,
      step: index + 1,
      total: chain.steps.length,
      start: index === 0,
      careerUnlock: chain.careerUnlock || null,
    },
  }));
  CHOICE_EVENTS.push(...chain.steps);
});

