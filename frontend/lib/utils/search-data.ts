import PinyinMatch from 'pinyin-match'

type MatchResult = [number, number] | false;
type MatchFunction = (input: string, keys: string) => MatchResult;

// Handle CJS/ESM interop for pinyin-match
const match = ((): MatchFunction | null => {
  const p = PinyinMatch as unknown;
  if (!p) return null;

  // Check for .default.match (common in some ESM bundles)
  const withDefault = p as { default?: { match?: MatchFunction } };
  if (typeof withDefault.default?.match === 'function') {
    return withDefault.default.match;
  }

  // Check for .match (defined in its typings)
  const withMatch = p as { match?: MatchFunction };
  if (typeof withMatch.match === 'function') {
    return withMatch.match;
  }

  // Check if it's the function itself
  if (typeof p === 'function') {
    return p as MatchFunction;
  }

  return null;
})();
export interface SearchItem {
  id: string
  title: string
  description: string
  url: string
  category: 'page' | 'feature' | 'setting' | 'admin'
  keywords: string[]
  icon?: string
  matchRange?: [number, number]
}

/**
 * 全局搜索数据源
 * 包含所有可搜索的页面和功能
 */
export const searchData: SearchItem[] = [
  { id:'home', title:'首页', description:'数据面板与近期项目', url:'/home', category:'page', keywords:['home','dashboard','shouye'] },
  { id:'projects', title:'项目', description:'搜索、创建与管理本地项目', url:'/projects', category:'page', keywords:['project','xiangmu'] },
  { id:'table', title:'数据表格', description:'原版活动记录表，筛选、排序与分页', url:'/table', category:'page', keywords:['table','biaoge','活动','订单'] },
  { id:'leaderboard', title:'排行榜', description:'原版领奖台与积分榜单', url:'/leaderboard', category:'page', keywords:['leaderboard','ranking','paihangbang','排名'] },
  { id:'components', title:'组件与动效', description:'按钮、表单、弹窗与 Dock', url:'/components', category:'page', keywords:['components','motion','dongxiao'] },
  { id:'appearance', title:'外观设置', description:'明暗模式与主题配色', url:'/settings/appearance', category:'setting', keywords:['theme','zhuti'] },
  { id:'profile', title:'个人资料', description:'修改本地显示名称', url:'/settings/profile', category:'setting', keywords:['profile','ziliao'] },
  { id:'notifications', title:'通知设置', description:'顶部铃铛显示偏好', url:'/settings/notifications', category:'setting', keywords:['bell','tongzhi'] },
  { id:'docs', title:'使用文档', description:'工程结构、运行与扩展', url:'/docs/how-to-use', category:'page', keywords:['docs','wendang'] },
]

/**
 * 搜索功能
 * @param query 搜索关键词
 * @param isAdmin 是否为管理员
 * @returns 匹配的搜索结果
 */
export function searchItems(query: string, isAdmin: boolean = false): SearchItem[] {
  const trimmedQuery = query.trim()
  
  // 非管理员不能搜索 admin 类别项
  const filteredData = isAdmin 
    ? searchData 
    : searchData.filter(item => item.category !== 'admin')

  if (!trimmedQuery) {
    return filteredData
  }

  return filteredData.map(item => {
    // 优先匹配标题
    const titleMatch = typeof match === 'function' ? match(item.title, trimmedQuery) : null
    if (titleMatch) {
      return { ...item, matchRange: titleMatch as [number, number] }
    }

    // 匹配描述
    if (typeof match === 'function' && match(item.description, trimmedQuery)) {
      return item
    }

    // 匹配关键词
    if (item.keywords.some(keyword => typeof match === 'function' && match(keyword, trimmedQuery))) {
      return item
    }

    return null
  }).filter((item): item is SearchItem => item !== null)
    .sort((a, b) => {
      // 标题匹配优先
      if (a.matchRange && !b.matchRange) return -1
      if (!a.matchRange && b.matchRange) return 1
      
      // 如果都是标题匹配，按匹配位置排序
      if (a.matchRange && b.matchRange) {
        return a.matchRange[0] - b.matchRange[0]
      }
      
      return 0
    })
}
