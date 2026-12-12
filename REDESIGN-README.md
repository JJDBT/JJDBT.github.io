# 二次元小站 · 改造说明（方向 C 版式 + 原版配色 + 新功能）

本次改造全部在本地完成，**没有 commit、没有 push、没有部署**，线上仍是旧版。

最终形态是三段式：

1. `redesign.css` —— 方向 C 的版式与可读性修复（药丸导航、玻璃卡片、搜索面板、灯箱……）
2. `cute.css` —— 只做两件事：**把配色换回原版粉蓝紫**、**加新组件**，不动版式
3. `cute.js` —— 新功能的交互层，纯增量

---

## 一、备份在哪

改造前整个主题的完整快照：

```
D:\Blog\_backup\jjdbt-20261201-2310
```

里面有 `_config.yml`、`layout/`、`source/` 三份，是改动前的原样。

## 二、文件清单

| 文件 | 作用 | 行数 |
| --- | --- | --- |
| `themes/jjdbt/source/css/redesign.css` | 版式骨架：顶栏、卡片、搜索、灯箱、目录、响应式 | ~2070 |
| `themes/jjdbt/source/css/cute.css` | 原版粉蓝紫配色回归 + 工具坞 / 锚点 / 阅读时长 / 灯箱翻页 / 站酷快乐体 / 统计卡 / 关于页卡片 | 1651 |
| `themes/jjdbt/source/js/redesign.js` | 主题切换、搜索、灯箱、代码复制、卡片光斑、友人帐头像兜底 | 532 |
| `themes/jjdbt/source/js/cute.js` | 工具坞、字号调节、阅读时长、标题锚点、灯箱翻页 | 314 |
| `themes/jjdbt/source/css/font-lxgw-regular.css` | 霞鹜文楷常规体 @font-face（97 段） | — |
| `themes/jjdbt/source/css/font-lxgw-bold.css` | 霞鹜文楷粗体 @font-face（97 段） | — |
| `themes/jjdbt/source/fonts/lxgw/` | 194 个 woff2 分片，共 9.3 MB | — |

修改的已有文件：

- `themes/jjdbt/layout/layout.ejs` —— 加了字体 CSS、`redesign.css`、`cute.css` 的 `<link>`，`redesign.js`、`cute.js` 的 `<script>`，另加了字体预加载。
- `_config.yml` —— 加了 `search:` 段（`hexo-generator-search` 生成 `/search.json`）。
- `themes/jjdbt/source/js/main.js` —— 看板娘加载加了宽度判断（< 1340px 不下载 11.5MB 模型）。
- `.gitignore` —— 加了 `serve.bat`。

`style.css` 和 `custom.css` **一行没动**。

## 三、`cute.css` 干了什么

### 3.1 配色回归（第 0～8 节）

把 `redesign.css` 的「单一玫瑰 + 中性灰」换回原版三色：

```css
--primary: #ff7eb3;   --secondary: #78c6ff;   --violet: #a78bfa;
--rose-deep: #d4427d; --bg: #fdf6fb;          --paper: rgba(255,255,255,.9);
```

深色：`--bg:#171426; --paper:rgba(38,33,60,.86); --rose:#ff8fc0; --ink:#f2edff`。

具体覆盖：底色柔光 + 40px 点阵、渐变品牌字、药丸导航渐变 hover、阅读进度条三色渐变、
玻璃卡片三色 1px 描边（mask-composite）、`.gradient-text` / `.eyebrow` / 小节标题、
渐变按钮、`.stage-glow` 粉色光环、统计数字渐变、极光加载屏、搜索/目录/灯箱/代码复制按钮、页脚。

### 3.2 新功能样式（第 8～9.5 节）

| 组件 | 类名 | 说明 |
| --- | --- | --- |
| 左下角工具坞 | `.cute-dock` | `left:18px; bottom:24px`，42px 玻璃按钮，返回顶部按钮内嵌 52px 进度环 |
| 标题锚点 | `.anchor-btn` | 绝对定位 `left:-1.35em`，h2/h3/h4 hover 才出现，复制成功变 ✓ |
| 阅读时长 | `.post-read-time` | 圆点 + 文字，挂在 `.post-meta` 末尾 |
| 轻提示 | `.cute-toast` | 底部居中药丸，1.7s 自动收起 |
| 灯箱翻页 | `.lightbox-nav` / `.lightbox-count` | 左右圆形按钮 + 底部计数，窄屏缩到 38px |

## 四、`cute.js` 干了什么

1. **字号调节** —— 四档 `0.92 / 1 / 1.08 / 1.16`，写 `--read-scale` 到 `:root`，存 `localStorage["read-scale"]`，到端点自动禁用按钮。
2. **返回顶部 + 进度环** —— `stroke-dasharray: 2π×23 = 144.513`，滚动用 rAF 节流；滚动超 220px 才出现。
3. **阅读时长** —— 中文按字、英文按词 ×1.6，250 字/分钟，最少 1 分钟。
4. **标题锚点复制** —— 优先进剪贴板 API；被拒时退 `execCommand`；再失败弹 prompt 让用户手抄。三级兜底，不会静默失败。
5. **灯箱翻页** —— 记录点开的是第几张，补左右按钮、`1 / 18` 计数、方向键、点图左右半边翻页。

`cute.js` 不碰 Live2D、不碰搜索、不碰主题切换，那些都在 `redesign.js` 里。

## 五、回退方式

### 方式 A：只撤这一层（最快）

编辑 `themes/jjdbt/layout/layout.ejs`，删掉这两行：

```html
<link rel="stylesheet" href="/css/cute.css?v=20261203">
<script src="/js/cute.js?v=20261203" defer></script>
```

然后 `hexo clean && hexo generate`。回到方向 C 原样（版式在、配色是单一玫瑰、新功能消失）。

### 方式 B：连方向 C 一起撤

删掉 `layout.ejs` 里这 7 行：

```html
<link rel="preload" href="/fonts/lxgw/lxgwwenkai-regular-subset-117.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/css/font-lxgw-regular.css?v=20261203">
<link rel="stylesheet" href="/css/font-lxgw-bold.css?v=20261203">
<link rel="stylesheet" href="/css/redesign.css?v=20261203">
<link rel="stylesheet" href="/css/cute.css?v=20261203">
<script src="/js/redesign.js?v=20261203" defer></script>
<script src="/js/cute.js?v=20261203" defer></script>
```

旧的 `style.css` + `custom.css` 立刻接管。

### 方式 C：整个主题退回备份

```bash
cp -r D:/Blog/_backup/jjdbt-20261201-2310/. D:/Blog/my-blog/themes/jjdbt/
```

### 方式 D：git 层面

```bash
cd D:/Blog/my-blog && git checkout -- themes/jjdbt/layout/layout.ejs themes/jjdbt/source/js/main.js _config.yml .gitignore
```

新增的 `redesign.*` / `cute.*` / 字体目录直接删掉即可。

## 六、关键字体：站酷快乐体

新增 `themes/jjdbt/source/fonts/zcool-kuaile.woff2`（710KB），来自 Google Fonts 的站酷快乐体，开源可免费商用。

加载位置：`layout.ejs` 已加 `<link rel="preload">`，`cute.css` 里 `@font-face` 声明。

应用到：
- 首页大标题 `欢迎来到北塔の二次元小站`
- 各页面标题（关于我 / 分类 / 所有文章…）
- 各板块标题（最新文章 / 找到我 / 最喜欢的角色…）
- 品牌字「北塔の二次元小站」
- 统计卡数字（16 / ∞ / Live2D）
- 关于页卡片标题（GitHub 仓库 / 写信给我）
- 分类页卡片名称

正文和代码块仍用霞鹜文楷，保持可读性。

## 七、这一版修掉的问题

1. **文章正文掉回系统黑体** —— 全局 `p, li { font-family: var(--font-ui) }` 盖掉了继承，正文从来没真正显示楷体。已对 `.post-content p/li/dd/dt/blockquote` 显式重设。
2. **代码块复制按钮默认不可见** —— 原本 `opacity: 0`，只有 hover 才出现。改成常态 `0.55`。
3. **搜索结果摘要漏出 Markdown** —— `/search.json` 存渲染前内容，摘要里会冒出 `#####`、表格竖线。已补清洗规则。
4. **看板娘盖住正文** —— 原 `@media (max-width:1279px)` 隐藏的 `.live2d-anchor` 根本不存在；真实节点是 `#oml2d-stage > canvas`。已按真实节点在 1340px 以下关掉。
5. **窄屏白下 11.5MB 模型** —— 模型被 CSS 藏了但 `main.js` 照样全下。现在 < 1340px 直接不加载，拉宽后补加载。
6. **柔光垫底一直不亮** —— `initMoeVeil()` 找 `.oml2d-stage`（class），库里给的是 `id`。已改成轮询真实节点。
7. **`.stat strong` 里 `∞` 显示成豆腐块** —— 霞鹜文楷的 97 个子集里没有一个真包含 `U+221E`，虽然 `unicode-range` 声称覆盖 `U+221d-2220`。三个统计值（`16` / `∞` / `Live2D`）全是拉丁字符，已在 `cute.css` 里把 `.stat strong` 的字体换成 `var(--font-ui)`。
8. **`.gradient-text` 渐变失效** —— `background:` 简写会把 `background-clip` 重置回 `border-box`。已改成 `background-image` + 显式 `background-clip: text`。
9. **导航栏位置不对** —— 方向 C 把品牌、导航、工具按钮三块均匀分布，看起来导航「飘」在中间。已恢复原版排布：品牌靠左、导航和工具按钮一起贴右（`.brand { margin-right: auto }`）。
10. **721–880px 导航消失** —— `redesign.css` 的移动端断点是 880px，比原版的 720px 早得多，导致平板宽度下五个导航项全被收进汉堡菜单，看起来就是「导航栏没了」。已补 `@media (min-width:721px) and (max-width:880px)`：这个区间恢复横排导航、隐藏汉堡、缩小字号，720px 以下才走下拉面板。
11. **手机下拉菜单透字** —— 面板背景是 `--paper`（0.9 透明度），展开后底下正文直接透出来。已加到 0.985 + `blur(20px)` 磨砂，并把移动端选中项换回渐变药丸。
12. **关于页「找到我」失去质感** —— `redesign.css` 把 GitHub / 邮箱两个卡片的图标压成了纯色方块（`--ink` / `--rose`），hover 也没有粉色描边。已在 `cute.css` 恢复原版的深紫渐变 GitHub 图标、粉紫渐变邮箱图标和粉色 hover 描边，并补了深色主题的对应配色。
13. **首页统计卡太平** —— 原来是纯文字排成一行，没有点击反馈。改成三张可点击的小卡片，hover 浮起 + 箭头滑入，分别跳到文章列表、关于我、点一下 Live2D。
14. **关于页卡片太小** —— 图标从 40px 加到 48px，标题改用快乐体，hover 时箭头滑入、阴影加深，点击区域更大。
15. **「找到我」两块太像方块** —— 重做成两个桌面物件：GitHub 是深色代码窗口（红黄绿窗口点、`~/github/JJDBT` 路径 + 闪烁光标、迷你点阵、`</>` 水印），邮箱是手写信纸（斜纹纸面、横线、虚线信框、竖排「北塔」邮票、圆形 BEITA·2026 邮戳、点击复制药丸）。宽度改为 1.12fr / 0.88fr 不等分，hover 各自浮起并轻微旋转。
16. **复制邮箱静默失败** —— 剪贴板 API 被拒绝时原来直接吞掉错误。现在 `writeText` 失败会退回 `execCommand("copy")` 的 textarea 方案。
17. **初音周围泛白** —— 删掉 `.moe-veil` 柔光垫底（节点、CSS、`initMoeVeil` 全清除），模型直接站在页面背景上，不再有一圈白色过渡。
18. **静态立绘兜底彻底移除** —— 删掉 `#moeFallback` 节点、`.moe-fallback` 样式、`useFallback()` 与所有调用；`source/tupian/初音场景.webp` 已移到 `D:\Blog\_backup\removed-moe-fallback\`，`public` 不再生成。
19. **大标题不够大气** —— 首页大标题、页面标题、文章标题统一合成粗体 800，字距收紧；站名整块 `nowrap`，断行从「二次 / 元小站」改成「欢迎来到 / 北塔の二次元小站」。
20. **手机端细节** —— 640 以下工具坞只留返回顶部（字号按钮隐藏）；560 以下角色展台收紧到 560px、两张立绘各 220px 不再互相压住；Live2D 统计卡在手机上改为跳转关于页，桌面上才戳模型。

## 七、验证记录

- `hexo clean && hexo generate` → **495 files in 352 ms**，无报错。
- 字体：woff2 请求全部 200，画布像素哈希与系统字体不同，确认楷体真的渲染。
- 桌面 1440×900：正文右缘 1092，Live2D 画布左缘 1208，不重叠；看板娘 `217×360 @ x=1207,y=540`，柔光 `veilOn:true`。
- 1340 / 1339 边界：1340 显示，1339 隐藏，断点准确。
- 849 / 1200 / 375 宽：`#oml2d-stage` 不存在、Live2D 资源请求数 0、正文宽度正常。
- 29 个代码块全部生成复制按钮。
- 灯箱：18 图文章翻页正常，计数 `1 / 18`，左右按钮换图正确。
- 工具坞进度环：`strokeDasharray 144.513`，滚动时 `strokeDashoffset` 跟随。
- 字号四档到端点后按钮 `disabled`。
- `.stat strong` 三个值在浅色/深色下都完整渲染（`∞` 文本宽度 17.67px，等于 Segoe UI 的真实字宽，不是 22px 的豆腐宽度）。
- 标题锚点复制：本机非安全上下文下剪贴板 API 与 `execCommand` 都被拒，prompt 兜底触发，提示条显示「请手动复制链接」——降级路径可用；HTTPS 线上环境会走第一级直接成功。
- 导航排布（1440 / 1280 / 849 / 821 / 720 宽）：品牌固定在左边缘，导航与工具按钮靠右，`nav.right - tools.x = -18px`（留 18px 间距，无重叠）。
- 断点：821–849px 横排导航可见、汉堡隐藏；720px 汉堡出现、下拉面板 `rgba(255,255,255,.985)` + `blur(20px)`，正文不再透字。
- 关于页 `find-icon`：GitHub 为 `linear-gradient(140deg,#2f2740,#4a3d5c)`，邮箱为 `linear-gradient(140deg,#ff9ec4,#c9a7ff)`，深色主题各有对应渐变。
- 站酷快乐体已加载：首页大标题、页面标题、统计数字、关于页卡片标题均渲染为快乐体。
- 首页统计卡：三张可点击卡片，hover 浮起 + 箭头滑入，分别链接到文章列表 / 关于我 / Live2D。
- 文章页分类筛选：16 篇文章，6 个分类（全部 16 / 二次元 8 / 开发 4 / 工具 2 / 随笔 1 / 网安 1），点击后列表实时过滤，分页按钮自动隐藏。
- 上下页：`/archives/` 有「下一页 →」，`/archives/page/2/` 有「← 上一页」，链接正确。
- 关于页「找到我」（1440 宽）：GitHub 383px、邮箱 301px，两卡并排等高 120px；860 宽以下自动单列满宽 816px。
- 复制邮箱：点击后药丸短暂变「已复制 ✓」，1.8 秒恢复；剪贴板 API 被拒时确认走了 textarea 兜底。
- 深色主题：信纸切到深紫纸面，邮票、邮戳、复制药丸同步换色，两卡文字均可读。
- 浏览器控制台 0 报错，网络面板 0 失败请求（友人帐头像因 raw.githubusercontent.com 被墙失败，有兜底，与本次无关）。
- 1440：初音 canvas 正常出现；`#moeVeil`、`#moeFallback` 节点均不存在；点击 Live2D 统计卡停留在首页并触发气泡。
- 375：Live2D 相关请求 0 条；首页 / 关于 / 归档 / 文章 / 友人帐 / 作品页 `scrollWidth` 均等于 375，无横向溢出。
- 手机工具坞只剩一个 36px 返回顶部按钮；角色展台 560px，两张立绘各 220px、间距 8px。
- 大标题 computed `font-weight: 800`，桌面断行「欢迎来到 / 北塔の二次元小站」；文章标题同为 800。

## 八、本地预览

```bash
cd D:/Blog/my-blog && npx --no-install hexo server -p 4123
```

浏览器开 `http://localhost:4123`。

## 九、部署前要做的

改造只在本机。要上线需要：

```bash
cd D:/Blog/my-blog && git add -A && git commit -m "redesign: 方向C 版式 + 原版配色 + 新功能" && git push
```

GitHub Actions 会自动构建发布到 jjdbt.github.io。**这一步我没有执行。**

---

## 十、2026-12-11 互动模块化升级（桌面手账 × 二次元游戏 UI）

本次升级同样全部在本地完成，**未执行 commit 与 push**。

### 新增与修改文件

- **配置化数据（推荐以后直接改这几个 YAML）**：
  - `source/_data/home.yml` —— 首页两侧角色拍立得贴纸墙（11 位角色档案与台词）+ 首页左侧扇形木栅双开门角色抠图橱窗（惠惠 / 伊蕾娜 / 友利奈绪 / 洛琪希 / 芙宁娜）+ 右侧北塔便签墙动漫角色预设便签
  - `source/_data/works.yml` —— 6 部本命番剧收藏馆（经典官方封面 + 支持直达站内长评）+ 游戏 Top3 Steam 官方封面展柜 + 小暗/阿库娅互动台词
  - `source/_data/about.yml` —— 5 个可点兴趣标签手账 + 菜月昴/佐藤和真双偶像舞台
  - `source/_data/music.yml` —— 右上角旋转瓷碟歌单（以轻松治愈二次元日常曲为主，保留《Call of Silence（钢琴版）》，并接通本地《I Really Want to Stay at Your House》MP3）
- **本地化官图、去背角色图与二次元意象素材**：
  - `source/tupian/works/` —— 6 部番剧经典封面与 3 款游戏 Steam 官方封面
  - `source/tupian/deco/` —— 全站透明樱花角饰、流云天空底图、半透明羽化草地底饰（`meadow-footer.webp`）与友人帐官方猫咪老师（`nyanko-sensei.webp`）
  - `source/tupian/showcase/` —— 由站主本地角色原图精确去背提取的透明抠图（`cutout-megumin.webp` / `cutout-elaina.webp` / `cutout-nao.webp` / `cutout-roxy.webp` / `cutout-furina.webp`）
  - `source/music/` —— 本地 MP3 音频目录（含已拷贝的 `i-really-want-to-stay-at-your-house.mp3`）
- **样式与交互增量层**：
  - `themes/jjdbt/source/css/playful.css` —— 樱花意象装饰层、首页 Hero 代码标签×二次元元素 3D 分层视差舞台、首页左无方框扇形拱顶小木栅 3D 向外双开门与右倾斜便利贴便签墙、全屏纯色无边框通栏页脚（含半透明草地遮罩与双色平铺小徽章）、右上角旋转瓷碟播放器、3D 翻转作品卡、游戏官图展柜、猫咪老师探头贴边定位、初音悬浮互动菜单
  - `themes/jjdbt/source/js/playful.js` —— 飘落樱花 Canvas、Hero 鼠标分层视差与浮动标签交互、首页随机漫游与贴纸浮卡、扇形木栅双开门切角色、二次元便签墙（角色种子便签、贴星点赞、按钮弹出临时便签与 GitHub 正式留言跳转）、瓷碟歌单播放器、萌宅运行天数动态计算、作品页 3D 翻面与抽卡、关于页标签与偶像切台词、友人帐萤火虫/猫咪老师/契约复制、文末贴纸回应、初音互动菜单
- **模板、配置与 Live2D**：
  - `_config.yml` —— 增加 `archive_generator: { per_page: 0 }`，配合 `archive.ejs` / `main.js` 消除文章页假「下一页」分页，一页展示全部文章并支持秒筛选
  - `themes/jjdbt/layout/layout.ejs`、`index.ejs`、`page.ejs`、`friends.ejs`、`post.ejs`、`archive.ejs`
  - `themes/jjdbt/layout/_partial/works.ejs`、`themes/jjdbt/layout/_partial/about.ejs`
  - `source/works/index.md`、`source/about/index.md`（精简为 front-matter，内容由 `_data/*.yml` 驱动）
  - `source/live2d/miku/miku.model3.json` & `themes/jjdbt/source/js/main.js` —— 注册并唤醒全部 7 种初音表情（`比心` / `脸红` / `唱歌` / `葱` / `QQ人` / `前倾` / `圈圈`），支持页面感知台词与星芒粒子特效
  - `source/live2d/ds-whale-girl` 已移至 `D:\Blog\_backup\removed-ds-whale-girl` 留底，站点仅保留初音未来

### 单层回退方式

若只想关闭本次互动升级，在 `themes/jjdbt/layout/layout.ejs` 中删掉 `/css/playful.css?v=20261211c` 与 `/js/playful.js?v=20261211c` 的引用、以及 `<canvas id="sakuraCanvas">` / `.site-sakura-canopy` 即可。

### 验证摘要

- `hexo generate` 0 报错；`node -c tools/admin.js` 通过；`public/live2d/ds-whale-girl` 不再存在。
- 浏览器实测覆盖桌面端（`1440×900`）与移动端（`375×812`）、浅/深色主题：全页面无破图、无横向溢出，樱花抠图无白边，首页随机漫游与贴纸浮卡、作品页经典官图/3D 翻面/游戏展柜、关于页兴趣手账/偶像台词、友人帐猫咪老师/萤火虫/契约复制、文末贴纸回应及初音悬浮互动菜单均实测通过。

