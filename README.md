# Portfolio Studio

按项目组织作品的静态网站，配备本地编辑器。Work 用图像浏览，Index 按相同顺序列出项目，Info 汇总个人简介、联系方式与出版物。模板从空白素材库开始。

| 你想做什么 | 从这里开始 |
| --- | --- |
| 建立项目、安排封面与首屏、添加影片、署名或论文 | [作品编排与 Info](docs/authoring.md) |
| 检查公开范围、生成静态网页、推送 GitHub Pages | [构建与发布](docs/publishing.md) |
| 更换电脑、迁移旧站、调整排版、定位故障 | [配置与维护](docs/maintenance.md) |

## 第一次运行

使用 Node.js 22.20 或更新版本及 pnpm 10.18.2。在仓库根目录运行以下命令。

```sh
pnpm install --frozen-lockfile
pnpm studio
```

打开 [Studio](http://127.0.0.1:5173/studio/) 和[本地网站](http://127.0.0.1:5173/)。空库首页会显示 `No work to display.`。服务只监听本机，按 Ctrl+C 停止。

1. 在 Studio 点「新建项目」，填写标题和固定地址，例如 `first-work`。
2. 将一张照片拖进「主要作品」。保存更改，刷新本地网站，打开项目查看首屏。
3. 在「Info 个人资料」填写简介。页首名称和网站描述分别由 `PORTFOLIO_NAME` 和 `PORTFOLIO_DESCRIPTION` 控制。首次配置可将 [.env.example](.env.example) 复制为 `.env.local`，已有配置请直接编辑。重启服务后生效。
4. 只需本地预览时，保持「仅本地预览」。准备公开时，按[发布指南](docs/publishing.md)核准项目和素材。

**请单独备份素材库和本机配置。** 默认的 `library.local/` 保存原件、编排、授权记录及 Info。重新下载模板只能恢复程序。

## 仓库分工

| 分支 | 用途 |
| --- | --- |
| `main` | 空白源码模板，包含网站、Studio、构建脚本和测试 |
| `docs/update-documentation` | 基于模板整理的使用与维护文档 |
| `portfolio` | Studio 生成的静态站点，作为 Pages 的发布源 |

日常编辑在本机完成。只有在 Studio 确认「构建并推送到 portfolio」后，程序才会通过 Git 更新成品分支。
