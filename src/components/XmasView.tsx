import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, Sparkles } from 'lucide-react'
import { BinaryTreeScene } from '@/components/BinaryTreeScene'

interface XmasViewProps {
  onBack: () => void
}

export function XmasView({ onBack }: XmasViewProps) {
  const { t } = useTranslation()
  const [burstKey, setBurstKey] = useState(0)
  const originalBackgroundRef = useRef({ html: '', body: '' })
  const originalThemeColorRef = useRef<string | null>(null)

  // 节日页为深色全屏页面：临时接管 html/body 背景与移动端 theme-color，离开时恢复。
  useEffect(() => {
    const themeMeta = document.querySelector('meta[name="theme-color"]')
    originalBackgroundRef.current = {
      html: document.documentElement.style.backgroundColor,
      body: document.body.style.backgroundColor,
    }
    originalThemeColorRef.current = themeMeta?.getAttribute('content') ?? null
    document.documentElement.style.backgroundColor = '#030a0e'
    document.body.style.backgroundColor = '#030a0e'
    themeMeta?.setAttribute('content', '#030a0e')

    return () => {
      document.documentElement.style.backgroundColor = originalBackgroundRef.current.html
      document.body.style.backgroundColor = originalBackgroundRef.current.body
      if (originalThemeColorRef.current !== null) {
        themeMeta?.setAttribute('content', originalThemeColorRef.current)
      }
    }
  }, [])

  return (
    <main className="relative min-h-[100dvh] overflow-hidden bg-[#030a0e] text-emerald-50">
      <BinaryTreeScene
        burstKey={burstKey}
        ariaLabel={t('xmas.canvas_alt')}
        className="absolute inset-0 h-full w-full cursor-crosshair touch-manipulation"
      />

      <div className="xmas-scanlines pointer-events-none absolute inset-0 z-10" aria-hidden="true" />
      <div className="xmas-vignette pointer-events-none absolute inset-0 z-10" aria-hidden="true" />
      <div className="xmas-scanbeam pointer-events-none absolute inset-x-0 top-0 z-10 h-1/4" aria-hidden="true" />

      <header className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-center justify-between gap-3 px-5 py-5 sm:px-8">
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            className="pointer-events-auto inline-flex items-center gap-2 rounded-full border border-emerald-300/20 bg-black/20 px-3 py-2 font-mono text-[10px] tracking-[0.2em] text-emerald-200/80 backdrop-blur transition hover:border-emerald-300/60 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300/60"
            aria-label={t('xmas.back_aria')}
          >
            <ArrowLeft size={13} />
            {t('xmas.back')}
          </button>

          <div className="hidden flex-col items-start sm:flex">
            <div className="flex items-center gap-2 font-mono text-[10px] tracking-[0.3em] text-emerald-200/60">
              <span className="rounded border border-emerald-300/30 px-1.5 py-0.5 text-emerald-300">0x1A</span>
              {t('xmas.brand')}
            </div>
            <p className="mt-1.5 font-mono text-[8px] tracking-[0.18em] text-emerald-300/25">{t('xmas.binary')}</p>
          </div>
        </div>

        <div className="flex items-center gap-2 font-mono text-[10px] tracking-[0.25em] text-cyan-200/60">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-300 shadow-[0_0_10px_rgba(80,255,170,0.9)] motion-reduce:animate-none" />
          {t('xmas.status')}
        </div>
      </header>

      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-col items-center px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-center">
        <h1 className="bg-gradient-to-r from-emerald-200 via-cyan-100 to-emerald-200 bg-clip-text text-[clamp(2rem,6vw,4rem)] font-extrabold leading-none tracking-[0.12em] text-transparent drop-shadow-[0_0_30px_rgba(80,255,190,0.35)] [@media(max-height:600px)]:text-3xl">
          {t('xmas.title')}
        </h1>
        <p className="mt-3 text-sm font-semibold tracking-[0.5em] text-emerald-100/85 sm:text-base [@media(max-height:600px)]:mt-1 [@media(max-height:600px)]:text-xs">
          {t('xmas.subtitle')}
        </p>
        <p className="mt-2 font-mono text-[9px] tracking-[0.28em] text-cyan-200/40 sm:text-[10px] [@media(max-height:600px)]:hidden">
          {t('xmas.year')}
        </p>
        <button
          onClick={() => setBurstKey((key) => key + 1)}
          aria-label={t('xmas.spark_aria')}
          className="group pointer-events-auto mt-5 inline-flex items-center gap-2 rounded-full border border-emerald-300/30 bg-emerald-400/10 px-5 py-2.5 font-mono text-[10px] font-bold tracking-[0.22em] text-emerald-200 backdrop-blur transition hover:border-emerald-300/70 hover:bg-emerald-400/20 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300/60 [@media(max-height:600px)]:mt-2 [@media(max-height:600px)]:px-4 [@media(max-height:600px)]:py-1.5"
        >
          <Sparkles size={14} className="transition group-hover:rotate-90" />
          {t('xmas.spark')}
        </button>
        <p className="mt-3 font-mono text-[9px] tracking-[0.22em] text-emerald-200/35 [@media(max-height:600px)]:hidden">
          {t('xmas.hint')}
        </p>
      </div>
    </main>
  )
}
