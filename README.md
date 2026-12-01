# 钢铁前线 · 坦克对战

一个基于 React、TypeScript 和 Canvas 的响应式坦克对战小游戏。所有战斗逻辑均在浏览器本地运行，无需后端服务。

## 游戏特色

- 键盘移动、鼠标瞄准与点击/空格开火
- 移动端虚拟摇杆和触屏开火键
- 敌军波次、自动追踪、掩体碰撞与装甲生命值
- 维修补给和急速火力随机掉落
- 分数、波次、剩余敌军与装甲状态 HUD
- 暂停、重新开始和可关闭的合成音效

## 本地运行

```bash
npm ci
npm run dev
```

开发服务默认监听 `http://localhost:5173`。

## 验证

```bash
npm run lint
npm run build
PLAYWRIGHT_CHROMIUM_PATH=/path/to/chrome npx playwright test
```

项目的 Playwright 配置会自动启动开发服务。若环境中的 Chromium 不在默认路径，请通过 `PLAYWRIGHT_CHROMIUM_PATH` 指定预装浏览器。

## 操作方式

| 平台 | 移动 | 瞄准 | 开火 | 暂停 |
| --- | --- | --- | --- | --- |
| 桌面端 | `WASD` / 方向键 | 鼠标 | 鼠标点击 / 空格 | `P` / `Esc` |
| 移动端 | 左侧虚拟摇杆 | 点击战场 | 右侧开火键 | 顶部暂停键 |
