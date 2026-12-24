# AGENTS.md — allah-utils

> `@allahjs/utils` —— 多环境 TypeScript 工具库（含 `core` / `browser` / `request` / `uniapp` / `form` / `types` / `umijs` 多入口导出，Rollup 构建）。

## 项目结构

```text
src/
├── core/      # 通用纯工具
├── browser/   # 浏览器端工具
├── request/   # 请求封装
├── form/      # 表单工具
├── uniapp/    # UniApp 适配
├── umijs/     # Umi 适配
└── types/     # 共享类型声明
```

## 常用校验

- 类型检查：`pnpm run type-check`
- 代码检查：`pnpm run lint`
- 单元测试：`pnpm run test`
- 构建与导出校验：`pnpm run build && pnpm run check-exports`

## 版本发布（全自动，禁止手动干预）

版本发布由 CI 全自动完成，任何人和 AI 都**不需要也不要**手动发布：

- 推送到 `main` 分支后，由 GitHub Actions `semantic-release`（OIDC）全自动发 npm 包、打 git tag、建 GitHub Release，并同步部署文档到 GitHub Pages。
- 版本号完全由 commit message 决定（Angular 规范）：`fix:` → patch，`feat:` → minor，`BREAKING CHANGE` footer 或 `type!:` → major，其余 type（`chore:` / `docs:` / `style:` 等）不发版。
- 因此：**不要手动改 `package.json` 的 `version`**（CI 会覆盖它）、**不要运行 `npm publish` / `pnpm publish:npm`**、**不要手动打 tag 或建 Release**。
- 即使需求或定版方案中出现 `x.y.z -> x.y+1.0` 等版本表述，也仅代表通过 `feat:` / `fix:` 提交触发 CI 升版，**严禁动手修改 `package.json` 的 `version` 字段**，也**严禁在交付说明中提示用户手动发包**。
- 改依赖后必须跑 `pnpm install` 同步 `pnpm-lock.yaml`（CI 使用 `--frozen-lockfile`）；跨包联动时须先推送本仓 `main` 等 CI 自动发版，再让下游查询 `npm view @allahjs/utils version --registry=https://registry.npmjs.org/ --prefer-online` 填入正式版本号并推送下游 `main`。
- 发布失败（如 CI 报错）时，先用 `gh run list` / `gh run view --log-failed` 检查 commit message 规范与 CI 日志，而不是试图本地发版绕过。

## 参考

- 工作区发包指南：[`../docs/npm-自动化发包指南.md`](../docs/npm-自动化发包指南.md)
