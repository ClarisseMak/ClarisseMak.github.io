[首页](../README.md) · [作品编排与 Info](authoring.md) · [构建与发布](publishing.md)

# 配置与维护

## 本机设置

在项目根目录使用 `.env.local`，参考 [配置样例](../.env.example)。修改配置或源码后重启 `pnpm studio`。在编辑器里保存内容后，刷新已打开的预览页即可。

| 变量 | 默认值 | 作用 |
| --- | --- | --- |
| `PORTFOLIO_NAME` | `Your Name` | 页首署名与浏览器标题。首个空格后的姓名部分使用斜体 |
| `PORTFOLIO_DESCRIPTION` | `Selected work` | 页面没有单独简介时使用的站点描述 |
| `PORTFOLIO_LIBRARY` | `library.local` | 项目记录、原件、Info 和媒体缓存的位置 |
| `PORTFOLIO_BUILDS` | `builds.local` | 静态快照与发布用 Git 目录的位置 |
| `STUDIO_PORT` | `5173` | Studio 和本地动态预览共同使用的端口 |
| `PORTFOLIO_REPOSITORY` | 空 | 用户站仓库，格式为 `owner/owner.github.io` |
| `PORTFOLIO_GIT_PROXY` | 空 | 可选的发布用 Git 代理地址 |

自定义素材库和快照目录时，选择 Git 跟踪范围外的独立目录。请通过本机 Git 管理登录凭据，避免把令牌写在配置或文档中。

## 更换电脑

停止服务，把 `.env.local` 和素材库复制到新电脑。项目需要保留的内容如下。

```text
library.local/
  info.json
  paper-study/
    project.json
    assets/
```

`info.json` 在首次保存 Info 后生成。每个项目一个目录，`project.json` 记录原文件名、排列、文字和公开许可，`assets/` 保存按内容哈希命名的原件。请勿手动覆盖或重命名原件。更换版本时重新导入，核对封面及静帧引用，把旧文件移回「未编排」。

`.cache/` 可以重建。静态成品中的压缩图无法恢复高清原件。新电脑安装依赖后，检查素材库路径，启动 Studio 核对项目数量、Info 和媒体，再运行 `pnpm preflight`。同一个素材库只运行一个写入服务。

## 从旧版迁移

| 原有内容 | 新版处理方式 |
| --- | --- |
| 个人介绍与社交资料 | 将简介、教育、邮箱和外部链接录入 Info。页首名称写入本机配置 |
| 分类和项目清单 | 按项目建档，用「排列顺序」控制顺序，用「媒介或年份」补充背景 |
| 图床图片 | 优先导入手头的原件，将原说明录入图注、素材说明和替代文本 |
| 特别感谢 | 按合作关系填入每个项目的「署名与分工」。全站通用链接可放入 Info |
| 试排页的 JSON 草稿 | 先导入同名文件，再从「项目信息」导入试排草稿。核对未匹配的原件，保存后重新检查公开范围 |
| 旧版发布脚本 | 改用 Studio 的「构建与发布」，按需生成本地快照或推送成品 |

试排导入只接受版本 1 且状态为 `draft` 的试排草稿。旧站项目清单和完整的 `project.json` 不能直接作为试排草稿导入。

## 文件格式与容量

- 单页 JPG、JPEG、PNG、WebP、AVIF、TIF、TIFF 会生成多档 WebP。程序根据原图尺寸限制长边，目标上限约 2400 像素，较小图片不会放大。
- 处理本地 MP4、MOV、WebM 需要 PATH 中可用的 FFmpeg 与 ffprobe。程序生成 H.264 视频和 WebP 静帧。原片有音轨时，第一条音轨会转成 AAC。只用图片配 YouTube 链接时，无需本地转码。
- PDF 保留原始字节。导入单个原件的程序上限为 4 GiB。
- 导出时，单个媒体超过 25 MB 或整站超过 500 MB 会提示。公开版中单个媒体超过 100 MiB 或整站超过 1 GB 时，程序停止构建。这些数值是当前构建脚本的检查条件。

## 代码与排版

| 修改目标 | 入口 |
| --- | --- |
| 导航、项目浏览与列表 | [App.vue](../src/App.vue)、[Home.vue](../src/views/Home.vue) |
| 项目页、媒体显示和播放器 | [ProjectDetail.vue](../src/views/ProjectDetail.vue)、[MediaBlock.vue](../src/components/MediaBlock.vue) |
| 站点视觉 | [style.css](../src/style.css) 控制纸色 `--paper`、文字 `--ink`、次要文字 `--muted`、分隔线 `--rule`、字体与页边距 |
| 本地编辑界面 | [Studio.vue](../studio/Studio.vue)、[studio.css](../studio/studio.css) |
| 原件、引用与授权 | [library.mjs](../scripts/library.mjs)、[media.mjs](../scripts/media.mjs) |
| 本地服务、静态生成与发布 | [studio.mjs](../scripts/studio.mjs)、[site.mjs](../scripts/site.mjs)、[deploy.mjs](../scripts/deploy.mjs) |

本地服务按请求渲染页面。公开构建为每条路由生成 HTML，媒体文件由各页共享。请通过本地服务器检查链接。修改样式后，可在 Work 按 L 切换布局，在单幅模式用左右键切换项目，再检查 Index、长标题、竖图、横图和窄屏布局。运行 `pnpm test` 可在临时 Git 仓库验证发布流程。

## 常见问题

| 现象 | 处理方法 |
| --- | --- |
| 启动后项目列表为空 | 对照 Studio 左下角的素材库路径和原来的目录。修正 `PORTFOLIO_LIBRARY` 后重启 |
| 项目保存时提示已在其他窗口更新 | 先保留未保存的文字，刷新并重新核对最新内容，再修改保存 |
| 预览有项目，公开版没有 | 核对项目状态、引用文件授权和公开版生成时间。确认使用 `pnpm preview --site` |
| 视频只显示图片 | 检查静帧是否编排到主要作品或过程，确认链接已保存且影片允许嵌入 |
| 构建提示原件改变 | 从原库恢复对应版本，或重新导入新版本并核准。直接改哈希文件名无法通过内容校验 |
| 推送按钮不可用 | 先保存编辑，核对仓库配置、公开项目数量和检查结果。修改配置后重启 |
| Git 推送失败 | 检查 Git 登录、写入权限及网络。若远端在发布途中更新，先查看新提交，确认范围后重新构建 |
