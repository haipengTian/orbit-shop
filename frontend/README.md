# Credit × CDK UI Starter

直接基于 Credit 原前端复制改造，复用 CDK 的卡片、弹窗和 Dock。保留原版布局、全局样式、主题和动画，不依赖 OAuth 或业务后台。

## 运行

```powershell
corepack pnpm install
corepack pnpm dev
```

打开 http://127.0.0.1:3012 。生产模式使用 `corepack pnpm build`、`corepack pnpm start`。

## 从这里扩展

- `app/(main)`：工作区路由，沿用 Credit 的侧栏、顶栏与内容布局。
- `components/home`：Credit 原版首页，替换了品牌和文案。
- `components/ui`、`components/animate-ui`：Credit 基础组件与动画。
- `components/credit`：Credit 原版表格容器、固定操作列、领奖台与虚拟滚动榜单。
- `components/cdk`：CDK 项目卡片、两种弹窗、Floating Dock、入场动画。
- `components/starter`：本地示例页面与项目增删改查。
- `lib/starter/model.ts`：本地数据模型；接入自己的 API 时从这里和 workspace context 开始替换。
- `lib/starter/showcase.ts`：表格的 64 条示例记录、60 位排行用户及筛选排序函数。
- `public/style`：原版配色主题。

`/home` 的趋势及余额是固定示例；`/projects` 和个人资料的修改存储于浏览器 `credit-ui:v1`，不会请求原服务。清除该站点数据会恢复示例内容；数据格式异常时，明确保存前备份原始内容到 `credit-ui:recovery`。演示入口不提供身份验证，接入真实业务时需单独实现服务端认证与权限。

`/table` 展示原版密集表格，支持搜索、类型/状态/时间筛选、积分及时间排序、分页和详情；窄屏在表格内部横向滚动，操作列固定。时间范围以最新示例记录为基准。`/leaderboard` 展示金银铜领奖台、置顶的个人名次与渐变积分条，滚动或点击加载更多可查看完整 60 位用户；刷新重置已载入数量。

## 检查

```powershell
corepack pnpm test
corepack pnpm typecheck
corepack pnpm build
```

## 来源和许可

Credit：https://github.com/linux-do/credit （Apache-2.0）  
CDK：https://github.com/linux-do/cdk （MIT）

改造说明见 `NOTICE.md`，原始许可见 `licenses/`。这两个原项目的源码目录未用于本地演示的存储。
