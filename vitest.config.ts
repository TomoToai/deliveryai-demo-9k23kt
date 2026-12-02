import { defineConfig } from 'vitest/config'

// 单元测试只覆盖纯函数（reducer/时间计算/持久化校验），不依赖 DOM 与浏览器 API。
export default defineConfig({
  resolve: { alias: { '@': new URL('./src', import.meta.url).pathname } },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
})
