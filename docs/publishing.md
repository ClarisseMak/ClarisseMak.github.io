[首页](../README.md) · [作品编排与 Info](authoring.md) · [配置与维护](maintenance.md)

# 构建与发布

在 Studio 保存项目和 Info 后，点右上角「构建与发布」。窗口会列出选入公开构建的项目及检查结果。

| 操作 | 收录内容 | 结果 |
| --- | --- | --- |
| 本地预览（含草稿） | 所有项目，包含未核准的素材 | 在本机生成审阅版 |
| 本地构建公开版 | 已选项目、核准的引用文件及 Info | 在本机生成公开版 |
| 构建并推送到 portfolio | 重新核验并生成公开版 | 确认后将静态成品推送到目标仓库 |

平时在 5173 端口直接预览即可。要检查真实的静态文件、深层链接和发布范围，可先生成本地公开版。

## 1. 核准内容

1. 进入项目的「公开范围」，把「构建范围」设为「纳入公开构建」。
2. 逐项确认主要作品、过程、文档、封面和指定的视频静帧。检查文件内容、图注、署名、外部链接和使用权限。素材详情也可勾选「允许公开展示此版本」。
3. 核对 Info 中的联系邮箱、教育经历、外部链接和出版物。Info 会随整站公开。PDF 会按原文件复制，发布前请自行检查批注、附件和元数据。
4. 保存更改，再打开「构建与发布」。至少需要一个可公开项目。任何已选项目有未核准文件、原件丢失或编排冲突时，先修正对应项目。

**不要上传含草稿的审阅版。** 构建检查会验证文件、编排和授权标记。影片可见性、外部网址是否有效以及文字中是否有私人信息，仍需人工核对。

## 2. 在本机验收

以下命令均在项目根目录运行。预览命令会启动本机静态服务器，地址为 [127.0.0.1:4173](http://127.0.0.1:4173/)。切换预览版本前先按 Ctrl+C 停止旧预览，再启动对应命令。

| 任务 | 命令 |
| --- | --- |
| 检查公开项目及授权，查看草稿数量 | `pnpm preflight` |
| 构建含草稿的审阅版 | `pnpm build` |
| 预览最近一次成功的审阅版 | `pnpm preview` |
| 构建公开版 | `pnpm build:site` |
| 预览最近一次成功的公开版 | `pnpm preview --site` |

导出结果默认写入 `builds.local/review-*` 或 `builds.local/site-*`。每次生成独立目录，成功后更新对应的 `latest-review.json` 或 `latest-site.json`。导出失败时，预览命令仍可能打开上一次成功的成品，请核对构建结果和目录名。

验收时直接刷新某个 `/work/<slug>/` 页面，再检查首页、Index、Info、折叠区、PDF 下载、视频播放和找不到页面时的 404。确认草稿没有出现在首页、Index 或 Info 的出版物列表。

## 3. 首次连接 GitHub

安装 Git，并确保本机 Git 已登录有目标仓库写入权限的账号。使用自己的用户站仓库，将 `.env.local` 中的 `PORTFOLIO_REPOSITORY` 改为实际的 `owner/owner.github.io`。请将两处 `owner` 替换为相同的账号名。仓库名无需协议、网址前缀或 `.git` 后缀。

保存并重启 Studio。配置会决定发布目标和网站的规范地址。留空时推送按钮禁用，规范地址使用 `example.org` 占位，仍可在本机编辑与构建。当前模板使用域名根目录下的绝对路径。

### 提交署名

网站页首的姓名、Git 登录账号和提交署名可以分别设置。页首读取 `PORTFOLIO_NAME`，登录凭据决定能否推送。Git 记录的作者和提交者由[发布脚本](../scripts/deploy.mjs)在创建提交时指定。

公开模板默认使用 `Portfolio Studio`。在支持自定义署名的本地版本中，打开 `.env.local`，同时设置下面两项并重启 Studio。请把示例替换为自己的用户名和可公开的提交邮箱。

```dotenv
PORTFOLIO_GIT_NAME=ExampleOwner
PORTFOLIO_GIT_EMAIL=owner@example.org
```

邮箱将写进公开的 Git 提交记录。新设置只影响之后生成的提交。若网页内容没有变化，推送会跳过，原提交的署名也会保留。

如果 GitHub 提示 `GH007`，请在 [GitHub 邮箱设置](https://github.com/settings/emails) 查看账号的 `noreply` 地址，将它填入 `PORTFOLIO_GIT_EMAIL` 并重启 Studio。这样可以保留邮箱隐私保护。具体格式见 [GitHub 提交邮箱说明](https://docs.github.com/en/account-and-profile/reference/email-addresses-reference)。

<details>
<summary>从空白模板启用自定义提交署名</summary>

在 `pushSnapshot` 中搜索 `GIT_`，检查作者和提交者的赋值。仍使用固定署名的版本需要把该处的循环替换为以下代码，才能读取上述两项配置。

```js
const name = env.PORTFOLIO_GIT_NAME?.trim()
const email = env.PORTFOLIO_GIT_EMAIL?.trim()
if ((name || email) && (!name || /[<>\r\n]/.test(name) || !/^[^\s<>@]+@[^\s<>@]+$/.test(email || '')))
  throw new Error('请同时填写有效的 Git 姓名和邮箱，或同时留空')
for (const role of ['AUTHOR', 'COMMITTER']) {
  env['GIT_' + role + '_NAME'] = name || 'Portfolio Studio'
  env['GIT_' + role + '_EMAIL'] = email || 'studio@portfolio.invalid'
}
```

</details>

## 4. 推送并确认

1. 在「构建与发布」底部核对仓库名和 `portfolio` 分支。点击「构建并推送到 portfolio」，再次确认项目数量和目标。
2. Studio 会核对本次检查的内容，重新构建公开版，筛选成品文件，然后通过独立的 Git 仓库推送。首次发布创建 `portfolio`。后续沿用远端提交历史，内容相同时跳过提交。
3. 点击结果中的提交链接，核对远端文件。首次配置 Pages 时，在目标仓库的 Pages 设置中选择从分支部署，指定 `portfolio` 和根目录 `/ (root)`。Studio 不会替你变更发布源。
4. 提交成功后，待 Pages 完成部署，再用未登录的浏览器抽查线上首页、项目深链和 Info。

**成品分支每次都由公开快照完整生成。** 在该分支手工添加的文件可能在下一次发布时被移除。请在本机维护内容和源码。公开版不包含 Studio、素材库记录、原始工程目录、本机配置或启动脚本。

## 更正或撤下内容

- 修改文字或替换素材后，重新检查、构建并推送。旧文件若仍被用作封面或静帧，仍然属于公开范围。
- 要撤下某个项目，将其改为「仅本地预览」并保存，再发布其他项目。取消单个在用文件的授权会阻止整次公开构建。
- 当全部项目都设为草稿时，构建会中止，现有线上站点保持原样。
- 新提交会更新当前站点，历史提交中仍可能保留已公开的内容。发布前先确认授权和隐私范围。
