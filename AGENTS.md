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
