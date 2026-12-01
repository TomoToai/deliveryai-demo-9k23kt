# AGENTS.md

> 供编码 Agent 阅读的仓库事实与约定。测试执行规范见 [docs/agent-testing.md](docs/agent-testing.md)，GitHub Pages 发布核验见 [docs/agent-release.md](docs/agent-release.md)。

## 项目概述

钢铁前线（Steel Front）是一个浏览器端坦克对战小游戏。React 负责页面与 HUD，Canvas 负责战场绘制和逐帧战斗逻辑。游戏无需后端 API，`server/` 仅为历史保留的可选健康检查应用，不参与核心链路。

## 技术栈

React 18 · TypeScript ~5.6 · Vite 6 · Canvas 2D · Tailwind CSS 3.4 · lucide-react · Playwright。

## 核心文件

```text
src/
├── main.tsx       # React 挂载入口
├── App.tsx        # 游戏状态、循环、碰撞、AI、Canvas 绘制与 UI
└── index.css      # 战术主题、HUD、响应式布局和移动端控制器
e2e/
└── tank-battle.spec.ts # 开始/暂停、HUD 与移动端控制 E2E
```

旧火锅演示组件仍保留在仓库中，但不再从主入口引用；修改小游戏时不要顺带清理无关历史文件。

## 实现约定

- 游戏世界坐标固定为 `1400 × 820`，Canvas 根据容器和设备像素比缩放。
- 高频游戏状态放在 `useRef` 中，HUD 以 100ms 节流同步 React state，避免逐帧重渲染。
- 所有常驻事件、动画帧必须在 `useEffect` 清理函数中注销。
- 桌面端支持 `WASD`/方向键、鼠标、空格；移动端交互使用 Pointer Events，并保留 `touch-action: none`。
- 不引入新的游戏引擎或后端 API；音效使用 Web Audio 合成，失败时静默降级。
- 新障碍物必须同步参与绘制和 `canMove` 碰撞判定。

## 验证命令

| 命令 | 作用 |
| --- | --- |
| `npm ci` | 安装锁定依赖 |
| `npm run lint` | ESLint 零警告检查 |
| `npm run build` | TypeScript 与 Vite 生产构建 |
| `npx playwright test` | 全量桌面端和移动端 E2E |

浏览器路径、报告与重跑规范以 `docs/agent-testing.md` 为准。

## 不要做

- 不修改 `server/`，小游戏不依赖服务端。
- 不提交 `dist/`、`node_modules/`、`playwright-report/` 或 `test-results/`。
- 不在 React state 中保存逐帧变化的弹体、粒子或敌军集合。
- 不移除键盘可访问名称和焦点样式。
