# Portfolio Studio

这是一个空白作品集模板，包含 Vue 网站、本地编辑器和静态页面构建工具。默认没有项目，不连接任何 GitHub 仓库。

## 本地启动

1. 安装 Node.js 22.20 或更新版本和 pnpm 10.18.2。在项目目录运行 `pnpm install --frozen-lockfile`。
2. 将 `.env.example` 复制为 `.env.local`，填写 `PORTFOLIO_NAME` 和 `PORTFOLIO_DESCRIPTION`。修改配置后重启服务。
3. 运行 `pnpm studio`，打开[本地 Studio](http://127.0.0.1:5173/studio/) 和[作品预览](http://127.0.0.1:5173/)。
4. 新建项目，拖入图片、视频或 PDF，设置封面，编排主要作品与过程，填写署名和图注。可以为静帧添加 YouTube 分享链接。转码本地视频需要安装 FFmpeg 和 ffprobe。
5. 在「Info 个人资料」上传或移除正方形头像，编辑简介、教育经历和链接。保存后刷新预览。上传的头像会居中裁切，原件在素材库的 `.info/assets/` 中，请一并备份。

默认素材库为 `library.local/`，包含原件、项目记录和 Info。请独立备份。可用 `PORTFOLIO_LIBRARY` 指定其他目录。请让素材库、构建目录与本机配置保持在 Git 跟踪范围之外。

## 构建与发布

- `pnpm build` 生成含草稿的本地预览，运行 `pnpm preview` 浏览。
- 将项目设为「纳入公开构建」，为所有引用文件勾选「允许公开」并保存。公开内容包含 Info、折叠区及 PDF 原文件，请先核对授权与隐私。
- `pnpm preflight` 检查公开范围。至少选中一个项目后，运行 `pnpm build:site` 生成公开版，运行 `pnpm preview --site` 检查成品。快照位于 `builds.local/`。
- 可选的 GitHub 发布需要 Git 及本机已登录的写入账号。在 `.env.local` 将 `PORTFOLIO_REPOSITORY` 填为自己的 `owner/owner.github.io`，重启后在 Studio 选择「构建与发布」再确认「构建并推送到 portfolio」。如有需要，用 `PORTFOLIO_GIT_PROXY` 设置本机代理。
- `portfolio` 是成品专用分支。每次完整重建，分支中的手工添加文件可能随下次发布移除。内容相同会跳过提交。GitHub Pages 使用该分支根目录。没有配置仓库时仍可本地编辑和导出，站点地址使用 `example.org` 占位。
- `pnpm test` 在临时仓库中测试发布流程。

公开版和审阅版各保留最近两次成功构建。每次成功后只清理同类型的更早快照。`latest-site.json` 和 `latest-review.json` 中的 `previous` 指向上一版。用 `pnpm preview --site --previous` 查看上一份公开版，或用 `pnpm preview --previous` 查看上一份审阅版。预览不会更改线上版本。

请勿提交令牌、素材库、个人配置或构建快照。
