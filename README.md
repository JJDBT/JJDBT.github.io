# 北塔の二次元小站

> 记录我喜欢的动画、角色与生活。

我的个人博客网站，二次元 / 动漫风格，基于 [Hexo](https://hexo.io/) 框架搭建，主题为自创主题 `jjdbt`，部署在 GitHub Pages 上。

🌐 在线访问：https://JJDBT.github.io

## 内容

- 🎬 **动漫随笔**：看番感想、角色与作品记录
- 🔐 **技术笔记**：网络安全自学记录，如经典漏洞复现等
- 🌱 **生活日常**：学习与折腾小项目的点滴

## 特性

- 🎨 **自创主题**：`themes/jjdbt`，二次元动漫风格，布局与样式均为自己设计调整
- 🔍 **站内搜索**：基于 `hexo-generator-search` 生成搜索索引
- 🗂️ **分类 / 标签 / 归档**：文章多维度整理
- 🔢 **字数统计**：`hexo-wordcount` 显示文章字数
- 📝 **Markdown 写作**：文章放在 `source/_posts/`，写完即发布

## 技术栈

| 部分 | 技术 |
| --- | --- |
| 博客框架 | Hexo 7 |
| 主题 | 自创主题 jjdbt（EJS 模板 + Stylus 样式） |
| 文章格式 | Markdown（hexo-renderer-marked） |
| 部署 | GitHub Pages |

## 本地运行

```bash
# 安装依赖
yarn install

# 本地预览（默认 http://localhost:4000）
yarn server

# 生成静态文件到 public/
yarn build

# 清理缓存
yarn clean
```

## 目录结构

```text
.
├── _config.yml          # Hexo 站点配置
├── source/
│   └── _posts/          # 博客文章（Markdown）
├── themes/
│   └── jjdbt/           # 自创主题（layout 模板 + source 静态资源）
├── scaffolds/           # 文章模板
└── package.json
```

## 说明

这是个人博客仓库，文章内容为个人记录与学习笔记。欢迎来逛逛，也欢迎在 GitHub 上交流～
