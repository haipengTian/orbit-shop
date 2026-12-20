# 来源与修改

本项目由本地 Credit 前端复制改造，不是 LINUX DO 官方服务。

- Credit: https://github.com/linux-do/credit，Apache-2.0，完整许可见 licenses/CREDIT-APACHE-2.0.txt。保留其全局 CSS、public/style 全部主题、首页构图、侧栏、顶栏、组件库及动画基础。components/credit 复制其表格容器与固定操作列、LeaderboardPodium、LeaderboardTable、RankRowItem；榜单仅替换数据类型来源，表格页面以本地数据复用原活动记录布局与样式。
- CDK: https://github.com/linux-do/cdk，MIT，Copyright (c) 2025 linux.do。完整许可见 licenses/CDK-MIT.txt。复用组件位于 components/cdk，包含 ProjectCard、FloatingDock、MotionEffect 和两种 Dialog。
- 修改：移除原业务路由和代理；新入口不连接原服务、不申请 OAuth、不进行支付。将展示数据与项目管理接到明确的本地演示层；调整导航、品牌文案、键盘可访问性和基础文档。
- 字体及第三方组件按各自依赖包中的许可使用。原始版权声明在复制文件中保留。
