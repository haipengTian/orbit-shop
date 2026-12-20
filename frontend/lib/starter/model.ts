export interface ProjectListItem {
  id: string; name: string; description: string; price: string;
  start_time: string; end_time: string; tags: string[]; total_items: number;
  distribution_type: string; minimum_trust_level: number; risk_level: number; allow_same_ip: boolean;
}
export interface Workspace { version: 1; name: string; bio: string; projects: ProjectListItem[] }
type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem'>;
export const STORAGE_KEY = 'credit-ui:v1';
export const initialWorkspace: Workspace = {
  version: 1, name: 'UI Starter', bio: '把好的界面，变成下一个产品的起点。',
  projects: [
    ['基础组件库', '按钮、表单、标签与反馈组件，沿用 Credit 的基础样式。', '组件,设计系统', 24],
    ['仪表盘模板', '保留原版数据趋势、数字滚动与留白节奏。', '数据,模板', 12],
    ['动效实验室', '来自 CDK 的弹簧弹窗、卡片入场与放大 Dock。', 'Motion,交互', 8],
    ['主题与外观', '明暗模式、主题配色与原版外观预览。', '主题,外观', 16],
    ['个人空间', '使用原侧栏与设置布局搭建轻量个人空间。', '布局,资料', 6],
    ['产品发布页', '原版双栏首页、光晕卡片与分段进入动画。', '首页,展示', 4],
  ].map(([name, description, tags, total_items], i) => ({
    id: `demo-${i + 1}`, name: String(name), description: String(description), tags: String(tags).split(','),
    total_items: Number(total_items), price: '0', distribution_type: i % 2 ? 'random' : 'sequential',
    start_time: i === 4 ? '2099-01-01T00:00:00Z' : '2020-01-01T00:00:00Z',
    end_time: i === 5 ? '2021-01-01T00:00:00Z' : '2099-12-31T00:00:00Z',
    minimum_trust_level: 0, risk_level: 0, allow_same_ip: true,
  })),
};
function isProject(p: unknown): p is ProjectListItem {
  if (!p || typeof p !== 'object') return false;
  const x = p as ProjectListItem;
  return typeof x.id === 'string' && typeof x.name === 'string' && typeof x.description === 'string'
    && typeof x.price === 'string' && Number.isFinite(Number(x.price))
    && Number.isFinite(Date.parse(x.start_time)) && Number.isFinite(Date.parse(x.end_time))
    && Array.isArray(x.tags) && x.tags.every(t => typeof t === 'string')
    && Number.isFinite(x.total_items) && typeof x.distribution_type === 'string'
    && Number.isFinite(x.minimum_trust_level) && Number.isFinite(x.risk_level) && typeof x.allow_same_ip === 'boolean';
}
export function readWorkspace(source: Storage | (() => Storage)): { data: Workspace; warning?: string } {
  try {
    const storage = typeof source === "function" ? source() : source;
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return { data: structuredClone(initialWorkspace) };
    const data = JSON.parse(raw);
    if (data.version !== 1 || typeof data.name !== 'string' || typeof data.bio !== 'string' || !Array.isArray(data.projects) || !data.projects.every(isProject)) throw new Error();
    return { data };
  } catch { return { data: structuredClone(initialWorkspace), warning: '本地数据无法读取，暂时显示示例。请检查浏览器存储权限；原数据不会自动覆盖。' }; }
}
export function updateWorkspace(storage: Storage, update: (data: Workspace) => Workspace): Workspace {
  const current = readWorkspace(storage);
  if (current.warning) {
    const raw = storage.getItem(STORAGE_KEY);
    if (raw) storage.setItem('credit-ui:recovery', raw);
  }
  const next = update(current.data);
  storage.setItem(STORAGE_KEY, JSON.stringify(next));
  return next;
}
export function saveProject(list: ProjectListItem[], project: ProjectListItem): ProjectListItem[] {
  if (!project.name.trim()) throw new Error('请填写项目名称');
  const next = { ...project, name: project.name.trim(), tags: [...new Set(project.tags.map(t => t.trim()).filter(Boolean))] };
  return list.some(p => p.id === project.id) ? list.map(p => p.id === project.id ? next : p) : [next, ...list];
}
export function removeProject(list: ProjectListItem[], id: string) { return list.filter(p => p.id !== id); }
export function filterProjects(list: ProjectListItem[], query: string, status: string, now = Date.now()) {
  return list.filter(p => {
    const state = now < Date.parse(p.start_time) ? 'upcoming' : now > Date.parse(p.end_time) ? 'ended' : 'active';
    return (status === 'all' || state === status) && `${p.name} ${p.description} ${p.tags.join(' ')}`.toLowerCase().includes(query.trim().toLowerCase());
  });
}
