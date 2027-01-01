# kkowl-pet 设计小结与维护约定（§0 设计预检）

## 已定需求与目标
- **谁在用、在哪用**：本机用户个人使用（用户自己养了一只重点色西伯利亚森林猫 / 涅瓦色，壁纸里放的就是它）。希望在聊天输入框旁养一只对应的小猫。
- **外观结论**：用户明确「重点色布偶、暹罗、重点色西伯利亚森林猫这三个属于同一个外观」，并指定**眼睛是蓝色的**。不要为这三个品种拆成三套不同颜色的外观，也不要拆成三个长得一模一样的重复预设按钮——统一为一套「重点色」外观（预设里叫「重点色猫」，花纹里叫「重点色」）。
- **参照**：用户的 Cindy 自定义壁纸（像素插画重点色猫）特征：奶白暖色身体、深巧克力棕耳朵与耳窝偏浅、面罩眼周中棕/鼻梁嘴套深巧克力、额头中央留浅奶毛、爪子和尾巴深棕、灰蓝/天蓝色眼睛。
  - 注意 3D 猫模型是大眼睛萌系比例（`EYE=(±11.6, 3.2)`，眼睑半宽 `7.95`、半高 `8.74`），面罩必须画在眼球四周的外圈与鼻梁嘴套区域，否则会被眼球本身盖住。
- **目录与身份**：源码位于本仓库根目录（独立插件目录，禁止直接改 Host 安装目录里的插件）。插件 `id = "kkowl-pet"`，显示名 `kkowl pet`，`uri = ui://kkowl-pet/...`，内部工具 `pet_profile`（`visibility: ["app"]`，不对 Agent 开放，对话里改宠物不能靠调它）。
- **交付边界**：用户只要求在本地新建项目并放入外观，**没有要求安装到当前 Cindy，也没有要求发布**。`ghost_forge_install` 只在用户明确要求安装/更新时调用。

## 原生入口与可观察结果
- `mcpApps.host.composerPet`：在支持的桌面聊天输入框上方显示宠物（96×96，overhang 24）。
  - 验收：新装首次读取默认配置时显示蓝眼重点色猫；毛色 `#f1dfc2`（暖杏色）、眼睛 `#5d88b5`（灰蓝）、`pattern: "point"`、`collar: "none"`；不闪烁、不抢其它会话焦点。
- `settingsHtml`（`settings.html` → `settings.js`）和视图 `wardrobe`（`wardrobe.html`）：装扮与取名页面，跟随宿主语言和浅/深主题。
  - 验收：预设区 6 项（原 5 项顺序不变 + 末尾「重点色猫」，3 列两行展示），花纹区 5 项（原 4 项 + 「重点色」，5 列一排）。11 种界面语言、656/320 宽度下无横向溢出、卡片文字无省略号。
- 权限与后台：无网络访问、无凭证、无 Node 子进程（纯沙箱 `main.js` + 本机 `/kv` 存取），`minCindyVersion: "0.1.184"`。

## 语言与图标选择
- 清单 `locales`：`en`（必需）、`zh-CN`、`ja`、`ko`（源数据在 `locales.json` 的 `manifest` 字段，`build.mjs` 据此生成 `locales/*.json`；界面内 11 种语言在 `locales.json` 的 `ui` 字段）。
- 图标：已启用自定义重点色猫图标 `assets/icon.png`（512×512 索引色 PNG，约 63 KB，<180 KiB），由 3D 默认重点色猫模型超采样渲染胸像后合成暖杏色背景生成；`ghost.json` 顶层 `"icon": "assets/icon.png"`，`build.mjs` 自动拷入产物。

## 基线与验证
- 源码基线：`kirozeng/cindy-pet` commit `d1e214e`（构建产物与官方仓 `cindy-official-plugins` commit `085f0cb~1` 逐字节一致）。
- 已移植官方仓 #856（commit `085f0cb` 对 `pet.html` 的修复），由 `tests/official-pet.test.mjs`（拷自官方仓 `.tests/cindy-pet.test.mjs`，13 项测试）守护。
- 原有预设前 5 个、花纹前 4 个索引不得改变（`tests/wardrobe3d.mjs` 依赖这些索引；若改变数量需同步更新测试里的 `canvas.still` 总数断言，当前为 11）。

## 待办 / 可选后续
- [ ] 安装到本机 Cindy（`namespace: "local"`）实机验收：需用户确认后执行 `ghost_forge_install({ dir: "<项目>/dist/official" })`。
- [x] 插件图标已换成本插件的蓝眼重点色猫头像（`assets/icon.png` + `ghost.json` 声明），已接入构建。

## 追加已定决策（0.1.0 后续：尺寸设置与圆滚体型）
- **尺寸 `catSize`**：`Profile.catSize` 为字符串 `'80'`–`'150'`（步进 5，默认 `'100'`）。存字符串是为了兼容 `composer-main.ts` `validatedPatch` 的「仅字符串且规范化后相等」校验；`ghost.json` 的 `pet_profile.patch.properties` 已加 `catSize`（`additionalProperties: false` 必须声明）。
- **画布与热区**：`composerPet` 为 `width:96, height:96, overhang:24`（宿主上限宽高 96、overhang 24；底部 overhang 区始终点击穿透）。`hitArea` 为覆盖 150% 轮廓的 10 点多边形且 `y ≤ 72`。改 `composerPet` 可能触发宿主一次宠物权限重新确认，属正常安全机制。
- **缩放实现**：`pet.tsx` `applySize()` 保持原脚底线 `FOOT_ANCHOR_X`（25 + 41*38/86）与 `bottom:24px` 不动，改 `body` 宽高 left 后 dispatch `resize`（触发 `stage.ts` `refit` 清 `page` 缓存重算 `k`），传入 `player` 的局部坐标除以 `sizeScale()`。100% 时公式逐字退化为原公式。仅 `pet === 'cat'` 生效，狗/鱼保持默认。
- **右键菜单**：`menu` 增加 `size-up`（放大一点，+10%）和 `size-down`（缩小一点，-10%），直接 `host.store.write` 持久化并立即缩放。
- **圆滚体型**：`Animal.girth` 为躯干半径倍率（狗鱼不设则不变），`cat.girth = [1.15, 1.24, 1.12]`（髋/腰/胸），`rig.ts` 构建 `spine` 时按增加半径的 85% 上抬脊柱中心以保持腹部贴地。
- **测试**：新增 `tests/catSize.mjs`（已接入 `npm test`），验证 80/100/150 面积递增、150% 不裁切、body 底边锚点恒定、右键菜单保存。测试里 `tests/locales.mjs` 取色器 slider 断言已限定在 `dialog` 内（页面新增了常驻尺寸 slider）。若默认 headless shell 版本不存在，用 `CHROME_PATH` 指定已安装版本运行。

## 0.4.6 动作所有权与缩放拖拽
- **整段动作所有权**：`mascot.ts` 的 `choreographing` 跨多个捕猎/伸懒腰片段持续存在。原生定时回调不得在这段时间 `react` 或 `reset`；`customStop()` 才释放所有权。开始动作时清理 `lean/peek/hunt/pause/next` 等排队手势，避免旧回调截断新动作。
- **物种切换**：`pet.tsx` 在应用新 profile 前若 `pet` 改变，先 `hunt.interrupt('lost')` 再换装，防止猫的后续片段落到狗/鱼舞台上。
- **缩放拖拽**：`winterCatCarry` 的宿主位移仍用 CSS px，只有身体本地的后颈抓点、旋转支点、力臂按 `scale()` 缩放；100% 数值保持原样。
- **回归**：`tests/motionRegressions.mjs` 已接入 `npm test`，覆盖旧 `lean/peek` 定时器、猫→狗/鱼、80/100/150 静止拎持零漂移与准确落点。

## 0.4.8 / 0.4.9 扑跳高度与 3D 立体围脖
- **腾空高度**：`rig.ts` 新增猫 `leap` 团身姿势（狗 `poses` 用 `get leap()` 兼容类型），`pounceFly(hopScale)` 使用；`pet.tsx` 的 `hopScale()` 按 `sizeScale()` 平滑收敛（150% 下避免耳尖贴画布顶）。
- **3D 立体长毛围脖（`point` 花纹专属）**：
  - 教训：在原有皮面（`bodyCoat`/`faceCoat`）刷高纯度白色会因颈短遮挡不均变成「白癜风」色块；独立围脖网格若不做处理，会被 `postFs` 的深度描边在交界处画一圈黑线，看起来像戴了个项圈/游泳圈。
  - 实现：`rig.ts` 的 `neckRuff` 在脖子 `chest`→`neck` 坐标架（以竖直为主的 `RUFF_VERT` 混合轴）上生成闭合毛簇环网格（`m=0` FUR、`vDetail=5`），身体管身在 `extra.ruff` 时传 `vDetail=6`（几何与原版逐字一致，只改 detail 标签）；`stage.ts` 仅在 `next === feline && profile.pattern === 'point'` 时开启 `ruffOn`。
  - 无黑边接缝：`gl.ts` 把 `vDetail>4.5 && m==0` 的 `oData.b` 标为 `.5`（`b` 通道原本在 `postFs` 闲置），`postFs` 的 `stepAt` 对双方 `b` 都在 `.4~.7` 内时跳过深度描边——围脖与身体无黑圈，但各自外轮廓、与腿/头的边界仍有原描边。非重点色猫/狗 `vDetail=0` 且 `ruffOn=false`，与 0.4.8 逐像素一致（实测差异为 0）。
  - 颜色：`mix(uPal[0], uPal[1], .25)`，只比身体浅一丢丢。
  - 测试：`tests/ruff.test.mjs`（CPU 级网格标记/法线/顶点上限检查），已接入 `npm test`。

## 0.5.0 昼夜瞳孔与圆润眼形
- 纯函数在 `pupil.ts`：`daylightFactor(hour)`（6:00–8:30 渐亮、17:30–20:00 渐暗，`getHours()` 与测试时钟兼容）和 `colorpointPupil(l, moodW, moodH)`（白天 2.0×2.35，晚上 5.2×5.6，配眼球孔径约 8.23 留出约 2.7–3 单位宽的柔和蓝环，避免 85%+ 纯黑填满导致恐怖谷）。
- `stage.ts` `pointLook`（`next === feline && profile.pattern === 'point'`）下 `uLid` 取 `[wide*1.16, upper*1.055, lower*1.055, open]`（睁眼接近正圆），`uIris` 用 `colorpointPupil` 且在暗光下阻尼 `gaze` 偏移让蓝环居中对称；`pupilLight` 平滑趋近目标，非重点色分支保持原公式。`gl.ts` 仅 `uPattern==5` 减小 `TILT` 外倾角到约 4.3°，并在 `eyes()` 中对 `uPattern==5` 加内圈虹膜提亮（`innerGlow`）、外圈虹膜压深（`outerRing`）和上下双角膜高光（`(-2.6,3.3)` r=1.45 与 `(2.8,-2.5)` r=0.78，画在瞳孔之后）——`uGloss` 对钢蓝眼原为 0 无高光，夜瞳必须带高光才不显空洞。
- 每 20 秒 `pupilTick` 定时器触发重算（纳入 `timers.pupil`，`halt()` 自动清理）；23 点后仍保留上游 `late()` 困倦闭眼逻辑。单测 `tests/pupil.test.mjs` 已接入 `npm test`。

## 0.5.1 优雅踱步（Stroll）与四足步态
- **安全位置机制（绝不重蹈 0.4.x 位置闪跳）**：踱步只发 `{type:'cindy:pet-position', left, lift: 0}`（无 `settled`），宿主 `composerPetSurface` 的 `move()` 即使非 settled 也会更新自己的 `ratio`；同时 `pet.tsx` `moveTo` 内同步调用 `perch.layout(x, maxLeft, 0)` 使 `perch.current` 跟随（`restoreDue=false` 时不触发 restore）。最终**走回精确 `originLeft`**，后端 `/kv` 的 `perch`（`saved.at`）完全不变。
- **守卫**：`pet.tsx` `moveTo` 在 `!active || !origin || carry.busy() || data-carry || reduced` 时直接拒绝发送；触摸/拖拽/cancel 走原有 `hunt.interrupt('touch')` 立即清空 `running` 与 `currentFrame`，中断后不再发任何位置。
- **步态网格支持**：`clips.ts` 新增可选 `otherFoot?: Beat[]`（原有片段不写此字段 -> 后腿第二只脚不驱动 -> 零回归）；`stage.ts` 在 `gestures` 与 `nextChange` 接上 `c.otherFoot`（第二条 tuple 的 `hind` 本来就是另一只后腿 `O.footL/R`）。
- **专用 `walk` 姿势**：`rig.ts` `poses.walk`（躯干 `y≈31–32` 抬高让圆滚肚皮离地、四肢清晰露出；尾巴低垂向后 `z=-25..-75` 舒展，不翘高过头顶）；`dog.ts` 用 `get walk() { return this.stand }` 满足 `Record<PoseName,...>`。注意 `strollWalk` 截取用 `pose` 过渡后要跑够 ~1.5s 弹簧稳定再评判姿态。
- **时间线**：`startStroll` 四步 `[strollLook(460), strollWalk(walkMs), strollPause(1600), strollWalk(backMs)]`（每步 `dur === clip.ms` 严格相等），位移曲线用五次方 `smootherstep`（起停速度加速度均为零，非常柔和），`pace=30px/s`。自动概率 `autoStrollChance` 默认 `0.32`（鼠标距离 55–420px 且在边界内至少能走 22px 时）。
- 测试：`tests/hunt.test.mjs`（方向/往返原点/平滑度/打断/边界单测）+ `tests/strollE2e.mjs`（真实 `pet.html` 模拟宿主 ratio/RAF/2.5s 轮询/layout 注入/触摸打断），均已接入 `npm test`。

## 0.5.1 围脖三角巾化与步态重做补充
- **三角巾围脖（`neckRuff` 开放弧面，非 360° 闭环）**：用户明确「像三角巾、胸前一个小三角，不是纯一圈毛」，参考图为下巴下铺开、两腮下宽、胸前收小毛尖的奶白长毛片。实现要点：
  - 参数域为**倒三角布面**：列参数 `j` 在截面高度比例 `u`（上缘 0 → 下尖 1）下，绕颈方位 `a = (2*j/COLS-1) * span(u)`，`span(u)` 从 `A_TOP≈2.12`（±121°）随 `u^0.86` 收窄到 `A_TIP=.2`，因此下尖自然汇聚于胸前正中，且**只扫前半圈弧形**（下尖两侧收拢到胸前），后颈 `z < -1.5` **零围脖顶点**（`tests/ruff.test.mjs` 有硬断言）。
  - **必须避开两大几何坑**：① 上缘不能埋进大圆头下巴里（下巴底在模型 y≈25.5，上缘要贴在下巴下缘 `hTop` 附近让满宽度立即可见）；② 身体管身在胸高处很鼓，下尖若贴胸壁内收会被圆胸吞掉，要让下尖向胸前披出（`rBot = surfR + tipOut`）并用高斯加权局部平均采样管身表面 `surfR`（**禁止用最大值膨胀采样**，否则下巴/肩宽会污染侧向半径）。
  - 着色（`gl.ts` `uPattern==5 && vDetail∈(4.5,5.5)`）：平涂二值光照下小法线起伏不可见，颜色用中心奶油色 `mix(uPal[0],uPal[1],.78)` 加**四周 `smoothstep` 羽化融进身体色**（无硬白块边、无黑圈描边），叠加低幅细毛丝纹；UV 的 `vUv.x` 传**真实方位角弧度 `sMid.a`**（不要传 `j/COLS`，否则下尖汇聚处高频条纹压成扇形摩尔折纹），归一化横向坐标传在 `vUv.z` 供羽化用。
- **优雅慢走姿态（`walk` + `strollWalk`）**：`poses.walk` 直接用官方 `stand` 的圆润躯干四肢比例（**不要自创拉长 hip/chest 或把后爪 z 写成接近 0**，否则会变成撅屁股腊肠或 O 型腿藏肚下），尾巴改为自然后拖微垂再轻勾弧。步态为真猫**横向四拍序列 lateral walk**（右后 `foot` → 右前 `paw` → 左后 `otherFoot` → 左前 `otherPaw`，相位偏移 `.25/.75/0/.5` 是因为 `u = (t/T - offset)%1` 时 `offset` 是抬腿起点时刻），触地支撑相比例 `1 - SW = 0.64`。位移用梯形速度积分 `paceCurve`（中段匀速）替代 smootherstep（中段过快导致滑步），走段设 `Step.followPointer = false` 避免 `aimAtPointer` 走路中途强行扭头。收尾第 5 步 `strollSettle` 从容坐回原落点再交还控制。

## 0.5.2 伊布同款云朵大围脖
- `rig.ts` `neckRuff` 改为 360° 闭合大毛领（RINGS=24 截面 × COLS=108 周向，8 控制点闭合 Catmull-Rom 凸瓣截面，9 大圆毛瓣，顶点数 2725、整机 8830 < MAX_VERTS 10000）。`RUFF_K=.42, RUFF_VERT=.64`，上内沿藏入头颈、下内沿落在胸口毛上。
- 着色：`uPattern==5 && detail≈5` 用 `vUv=(t, phiFrac, petal)` 调暖奶油色（`mix(uPal[0],uPal[1], lobeTone)`，瓣谷微暗、内侧羽化融身体），不要加高频半径锯齿或竖向正弦条纹（会像百褶裙/拉夫领）。围脖 `detail=5` 与身体 `detail=6` 共享 `oTag=b=0.5` 免内部黑描边。

## 0.6.0 Cookie 单猫专版与可调围脖
- **只保留重点色长毛猫 Cookie**：`profile.ts` 中 `pet` 恒为 `'cat'`、`pattern` 恒为 `'point'`，Profile 只剩 `nickname/catSize/ruffSize/ruffThick/fur/eyes/pattern/collar/pet`。`profile()` 会把旧 KV 里的 `dog`/`fish`/其它 `pattern` 自动归一到 Cookie；`composer-main.ts` 的 `validatedPatch` 拒绝非规范化值与已删除字段。
- **已删除模块**：`cat3d/dog.ts`、`dogClips.ts`、`dogTasks.ts`、`fish.ts`、`fishStage.ts`、`fishActs.ts`、`fishMoves.ts`、`pets.ts`（及 html）、`Portrait.tsx`，以及过时的多宠物测试脚本 `dogs/fish/fishActs/pets/upgrade/sameCat.mjs`。`stages.ts` 固定创建 `createStage(el, cat)`。`gl.ts` 中的 `#ifdef DOG` / `#ifdef FISH` 着色器分支、`dogFace/dogBody/dogEar/fishBody` 函数以及非重点色 `uPattern` 分支也已全部删除（`createRenderer(canvas)` 不再接收 `define`）；`Animal.shader` 与 `uWorry` 一并移除；`locales.json` 的 `ui` 只保留 32 个猫专版实际使用的键。
- **围脖参数化**：`Extras.ruffSize` / `ruffThick` 为倍率（0.5–1.5，默认 1）。`neckRuff(chest, neck, yaw, ruffSize, ruffThick)` 中 `sk` 缩放相对体表 `rBody` 的外扩余量（`(rOuterDefault - rBody)*sk`），`tk` 缩放毛瓣下垂量与截面厚度；`sk=1, tk=1` 时与原默认几何逐点相等。`stage.wear` 从 `profile.ruffSize/ruffThick` 解析为 `ruffSizeK/ruffThickK`。
- **选项 UI**：`Wardrobe.tsx`（同时用于 `settings.html` 插件详情页与 `wardrobe.html` 右键装扮弹窗）只渲染三条 `Slider`（`catSize` 80–150、`ruffSize` 50–150、`ruffThick` 50–150，步进均 5）+ 毛色/眼睛 Palette + 项圈卡片，无物种按钮、无预设/花纹卡片、无 `Portrait` 静帧（因此只有一个 WebGL context）。i18n 键为 `ui.ruffSize`、`ui.ruffThick`（11 语言已补齐）。

## 0.6.0 追加：慢摆蓄力、跟脚踱步与 180% 尺寸上限
- **蓄力不鬼畜**：`wiggleReady` 的 `wag` 从 `hz:8, power:12` 改为 `hz:2.1, power:5.0, ms:860`（总片段 960ms，`hunt.ts` 步骤 dur 同步改 960）；`stalkLock` 删除 8Hz `swish`（该通道直接晃髋骨 HJ）。单测 `gait.test.mjs` 锁定 `wag.hz<=2.5`、`power<=6`。
- **跟脚踱步（不滑步）**：`cat3d/walkGait.ts` 导出纯函数步态相位与曲线：`progress`（smoothstep 速度斜坡的解析积分，C¹ 平滑起停）、`legSample`（支撑相严格线性后蹬、摆动相余弦前迈 + `sin` 抬爪，`SWING_FRAC=.38, DUTY_FRAC=.62`）、`planStroll`（按精确闭环 `cycles * (2*reach/DUTY)*C === |delta|` 反解 `reach`，钳位也不破坏恒等式）与 `DEFAULT_C_PER_MODEL_Z = .30`（经真实 WebGL 爪块投影标定）。`hunt.ts` 踱步 `frame(u)` 用 `strollProgress(u)` 移动画布，`strollWalk(plan, startTurn, endTurn, compact)` 用 `strollPhase(u, plan)` 生成步态表——同一相位时钟驱动两边。测试 `tests/strollGait.mjs` 用 WebGL 网格跟踪 4 个爪球（`m==3, detail==1`，每块 150 顶点）+ 宿主 `left` 计算世界坐标滑步并断言 `|drift|<1.5px`。
- **尺寸上限 180%**：宿主 `validComposerPet` 限制 `width/height<=96`，清单已是 `96×96`（脚底在 iframe `y=72`）。200% 下 `sit` 耳尖余量仅 ~3.9px 且 `leap` 扑跳必裁耳，故最大 `catSize` 定为 **180%**（`profile.ts`、`pet.tsx` `sizeScale` 与右键菜单、`Wardrobe.tsx` 滑块、描述全部同步到 180）。>150% 时 `compactFactor = (1.5/k)^1.15` 收缩扑跳转角/尾摆、降低扑跳 `hopScale` 屏幕高度目标、给 `deepStretch` 负 `curl` 压尾尖；`strollTurnMid` 随 `compact` 收窄且 `planStroll` 的 `sin(midTurn)` 投影比与之共享。`ghost.json` `hitArea` 同步加宽覆盖大猫（仍在 x<=96、y<=height-overhang=72 协议内）。改 `hitArea` 会改变宿主 `composerPetApproval` 哈希，导入时若弹权限确认属正常。

## 0.6.0 追加二：身长/瞳孔/踱步距离滑块与真扑到鼠标
- **新增 Profile 字段（全为字符串，满足 `validatedPatch` 的 `clean[field]===value` 约束）**：`bodyLength`（'70'–'160' 步进5，默认 '100'）、`pupilSize`（'50'–'200' 步进5，默认 '100'）、`strollDist`（'40'–'400' px 步进10，默认 '140'）。`ghost.json` `patch.properties` 与 `initial` 键完全一致，`profileSync.mjs` 有键集合恒等断言。
- **身长**：`Extras.bodyLength` 倍率，在 `rig.build` 开头以髋 `H` 为支点、脊柱 `H->C` 单位向量为轴做轴向拉伸（`M/C/N/HEAD/FS` 沿轴向缩放偏移量，前爪 `FP` 只做水平 z 平移保持 `y` 贴地，后爪不动，skull 尺寸不变）；默认 `bodyLengthK=1` 时跳过不拷贝 `c` 数组。
- **瞳孔**：`colorpointPupil(daylight, moodWide, moodHigh, scale)` 第4参数缩放后按 `PUPIL_MAX_X=6.2, PUPIL_MAX_Y=6.5` 截顶；`gl.ts` 内圈亮晕强度乘 `clamp((8.2-k.x)/3., .4, 1.)` 防止大瞳孔蓝环过细像霓虹圈。`stage.ts` `pupilScaleK` 在 `wear` 更新。
- **真扑到鼠标**：`hunt.ts` 扑击步骤在 `pounceFly`（ms=560）里计算固定 `startL` 和 `targetL = clamp(startL + nudged, s0.minLeft, s0.maxLeft)`（`nudged` 取鼠标偏移 `off` 钳在 ±260px），`frame(u)` 在 `e∈[30,450]ms` 滞空窗内以线性 `flyT` 调 `deps.moveTo(startL + dLunge*flyT)`。落点后不再发位置 → 猫停在新位置（`perch.layout` 同步本地 `current`；KV `perch.at` 不变故 `perch.sync` 不会拉回）。前摇两步骤无 `frame` 位移。测试 `tests/pounceE2e.mjs` 模拟完整宿主 RAF 位置应用 + layout + 轮询验证原地前摇、平滑飞行、落点精确（280px）及 8 秒不回跳、零 settled/land。
- **踱步距离**：`hunt.ts` `wantDist = max(40, deps.strollDist?.() ?? 140)` 朝鼠标方向走设定距离并受 `minLeft/maxLeft` 钳位，去回走回原位不变；`walkGait.ts` `planStroll` 改为 `reach` 限在 `[15,23]` 模型单位、`cycles` 严格由距离和步幅反算（绝不再单独钳位 `cycles` 破坏闭环），`periodMs` 随距离在 740–960ms 舒适步频内变化，`dur` 随之决定；滑步实测 `strollGait.mjs` 仍保持平均漂移 <1.5px。
- **设置页滑块顺序**（`Wardrobe.tsx` `data-field`）：`catSize(80-180)`、`bodyLength(70-160)`、`ruffSize(50-150)`、`ruffThick(50-150)`、`pupilSize(50-200)`、`strollDist(40-400, step 10, unit 'px')`；其余单位均为 `%`。`wardrobe3d.mjs` 断言 6 个滑块及各自持久化。
