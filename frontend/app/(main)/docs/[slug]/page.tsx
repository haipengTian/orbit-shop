import Link from 'next/link';
import { notFound } from 'next/navigation';

export function generateStaticParams() { return [{ slug:'how-to-use' }, { slug:'api' }]; }
export default async function Docs({ params }: { params: Promise<{ slug:string }> }) {
  const { slug } = await params;
  if (!['how-to-use', 'api'].includes(slug)) notFound();
  return <article className="py-6 max-w-3xl space-y-8 text-sm leading-7">
    <h1 className="text-2xl font-bold tracking-tight">{slug === 'api' ? '组件说明与来源' : '开始使用'}</h1>
    {slug === 'how-to-use' ? <>
      <section className="space-y-3"><h2 className="text-base font-semibold border-b pb-2">先体验，再接入自己的数据</h2><p>在<Link className="text-primary mx-1 underline underline-offset-4" href="/projects">项目页</Link>创建、编辑和删除项目。修改会保存在当前浏览器，刷新后继续保留；搜索框支持名称、描述和标签。</p><p>首页的趋势和余额是演示数据。个人资料可以修改侧栏显示名称；外观页可以切换明暗模式与原版配色。</p></section>
      <section className="space-y-3"><h2 className="text-base font-semibold border-b pb-2">表格与排行榜</h2><p><Link className="text-primary underline underline-offset-4" href="/table">数据表格</Link>提供搜索、组合筛选、排序、分页和详情。手机上左右滑动表格查看完整列，右侧操作始终固定。时间筛选以最新示例记录为基准。</p><p><Link className="text-primary underline underline-offset-4" href="/leaderboard">排行榜</Link>沿用 Credit 原版领奖台和渐变积分条，置顶个人名次，向下滚动可载入全部 60 位示例用户。两页的数据入口是 <code>lib/starter/showcase.ts</code>。</p></section>
      <section className="space-y-3"><h2 className="text-base font-semibold border-b pb-2">运行工程</h2><pre className="rounded-xl bg-muted p-4 overflow-x-auto text-xs"><code>{'corepack pnpm install\ncorepack pnpm dev\n\n# http://127.0.0.1:3012'}</code></pre><p>生产预览先执行 <code>corepack pnpm build</code>，再执行 <code>corepack pnpm start</code>。</p></section>
      <section className="space-y-3"><h2 className="text-base font-semibold border-b pb-2">扩展入口</h2><ul className="space-y-2"><li><code>app/(main)</code>：添加页面，自动使用现有侧栏与顶栏。</li><li><code>components/starter</code>：替换示例页面中的业务内容。</li><li><code>contexts/workspace-context.tsx</code>：本地数据层入口，接入自己的 API。</li><li><code>components/layout/sidebar.tsx</code>：增减导航。</li></ul></section>
      <section className="space-y-3"><h2 className="text-base font-semibold border-b pb-2">本地数据</h2><p>项目与资料保存在 localStorage 的 <code>credit-ui:v1</code>。清除本站点存储会恢复初始示例。异常数据不会在读取时覆盖，下次明确保存前会保留原内容到 <code>credit-ui:recovery</code>。</p><p>此工程没有认证后台。接入真实业务时，在服务端实现认证、权限与数据校验。</p></section>
    </> : <>
      <section className="space-y-3"><h2 className="text-base font-semibold border-b pb-2">Credit：布局与基础组件</h2><p>首页双栏构图、玻璃卡片、侧栏与顶栏、图表、按钮、主题系统及 Aurora 背景直接来自 Credit 原前端。保留全局 CSS 与主题文件，替换了品牌、导航与业务数据。</p><pre className="rounded-xl bg-muted p-4 overflow-x-auto text-xs"><code>{'import { Button } from "@/components/ui/button";\n\n<Button onClick={handleSave}>保存</Button>'}</code></pre></section>
      <section className="space-y-3"><h2 className="text-base font-semibold border-b pb-2">CDK：卡片与动效</h2><ul className="space-y-2"><li><code>components/cdk/ProjectCard.tsx</code>：22px 圆角、标签和状态、错峰入场。</li><li><code>surface-dialog.tsx</code>：24px 圆角、95% 缩放与 200ms 过渡。</li><li><code>dialog.tsx</code>：20° 透视翻转，弹簧刚度 200、阻尼 30。</li><li><code>floating-dock.tsx</code>：150px 感应范围，图标容器从 40px 放大至 70px；手机折叠。</li></ul><p>在<Link className="text-primary mx-1 underline underline-offset-4" href="/components">组件与动效</Link>页体验实际效果。</p></section>
      <section className="space-y-3"><h2 className="text-base font-semibold border-b pb-2">开源来源</h2><p><a className="text-primary underline" href="https://github.com/linux-do/credit" target="_blank" rel="noreferrer">Credit · Apache-2.0</a><span className="mx-3">/</span><a className="text-primary underline" href="https://github.com/linux-do/cdk" target="_blank" rel="noreferrer">CDK · MIT</a></p><p>CDK Copyright (c) 2025 linux.do。完整许可位于工程的 <code>licenses/</code>，复制和修改范围见 <code>NOTICE.md</code>。</p></section>
    </>}
  </article>;
}
