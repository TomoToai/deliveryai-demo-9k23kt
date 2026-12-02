import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ArrowRight, BookOpen, Check, Droplets, Gift, Leaf, Lock, Sparkles, Sprout, Trophy } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { cropById, crops, gardenRewards, gardenTasks, rewardById, type CropId, type GardenRewardId, type GardenTaskId } from '@/data/garden'
import { PLOT_COUNT, isPlotMature, plotReadyAt, taskProgress } from '@/state/gardenReducer'
import type { GardenGame } from '@/hooks/useGardenGame'

interface GardenViewProps {
  game: GardenGame
  onBackToMenu: () => void
  onMessage: (message: string) => void
}

export function GardenView({ game, onBackToMenu, onMessage }: GardenViewProps) {
  const { t } = useTranslation()
  const { state, plant, water, harvest, redeem, claimTask, syncDay } = game
  const [now, setNow] = useState(() => Date.now())
  const [pickerPlot, setPickerPlot] = useState<number | null>(null)

  // 秒级时钟：驱动倒计时与成熟态刷新；同时处理跨天任务重置。
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(Date.now())
      syncDay()
    }, 1000)
    return () => window.clearInterval(timer)
  }, [syncDay])

  const formatSeconds = (totalSeconds: number) => {
    const safe = Math.max(0, Math.ceil(totalSeconds))
    const minutes = Math.floor(safe / 60)
    const seconds = safe % 60
    return minutes > 0 ? t('garden.time_minutes', { minutes, seconds }) : t('garden.time_seconds', { seconds })
  }

  const unlockedCount = crops.filter((crop) => state.harvestCounts[crop.id] > 0).length

  const handlePlant = (cropId: CropId) => {
    if (pickerPlot === null) return
    if (plant(pickerPlot, cropId)) {
      onMessage(t('garden.toast_planted', { crop: t(cropById(cropId).nameKey) }))
    }
    setPickerPlot(null)
  }

  const handleWater = (plotIndex: number) => {
    const plot = state.plots[plotIndex]
    if (!plot) return
    const crop = cropById(plot.cropId)
    const result = water(plotIndex)
    if (result === 'watered') onMessage(t('garden.toast_watered', { crop: t(crop.nameKey) }))
    else if (result === 'maxed') onMessage(t('garden.toast_water_maxed'))
    else if (result === 'mature') onMessage(t('garden.toast_already_mature'))
  }

  const handleHarvest = (plotIndex: number) => {
    const plot = state.plots[plotIndex]
    if (!plot) return
    const crop = cropById(plot.cropId)
    if (harvest(plotIndex) === 'harvested') {
      onMessage(t('garden.toast_harvested', { crop: t(crop.nameKey), points: crop.rewardPoints }))
    }
  }

  const handleRedeem = (rewardId: GardenRewardId) => {
    const reward = rewardById(rewardId)
    const result = redeem(rewardId)
    if (result === 'redeemed') onMessage(t('garden.toast_redeemed', { reward: t(reward.nameKey) }))
    else if (result === 'insufficient') onMessage(t('garden.toast_not_enough'))
  }

  const handleClaim = (taskId: GardenTaskId) => {
    const task = gardenTasks.find((item) => item.id === taskId)
    if (claimTask(taskId) === 'claimed' && task) {
      onMessage(t('garden.toast_claimed', { points: task.reward }))
    }
  }

  return (
    <div className="animate-rise">
      {/* 菜园头图与资产概览 */}
      <section className="relative overflow-hidden rounded-3xl bg-charcoal-900 p-5 text-white shadow-card sm:p-7">
        <div className="absolute -right-10 -top-20 h-56 w-56 rounded-full bg-amber-400/20 blur-3xl" />
        <div className="absolute -bottom-24 -left-10 h-52 w-52 rounded-full bg-chili-500/20 blur-3xl" />
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <span className="flex items-center gap-2 text-xs font-bold text-amber-400"><Sparkles size={14} />{t('garden.badge')}</span>
            <h1 className="mt-2 text-3xl font-extrabold sm:text-4xl">{t('garden.title')}</h1>
            <p className="mt-2 max-w-xl text-sm leading-6 text-rice-200">{t('garden.desc')}</p>
          </div>
          <div className="flex gap-3">
            <div className="rounded-2xl bg-white/10 px-4 py-3 backdrop-blur">
              <p className="text-xs text-rice-200">{t('garden.points')}</p>
              <p className="mt-1 text-2xl font-extrabold text-amber-400">{state.points}</p>
            </div>
            <div className="rounded-2xl bg-white/10 px-4 py-3 backdrop-blur">
              <p className="text-xs text-rice-200">{t('garden.collection_title')}</p>
              <p className="mt-1 text-2xl font-extrabold">{unlockedCount}/{crops.length}</p>
            </div>
          </div>
        </div>
      </section>

      {/* 菜地 */}
      <section className="mt-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-xl font-extrabold text-charcoal-900">{t('garden.plots_title')}</h2>
            <p className="mt-1 text-sm text-charcoal-500">{t('garden.plots_desc', { count: PLOT_COUNT })}</p>
          </div>
          <Button variant="ghost" size="sm" onClick={onBackToMenu}>{t('garden.back_menu')}<ArrowRight size={15} /></Button>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: PLOT_COUNT }, (_, index) => {
            const plot = state.plots[index]
            const crop = plot ? cropById(plot.cropId) : null
            const mature = plot ? isPlotMature(plot, now) : false
            const readyAt = plot ? plotReadyAt(plot) : 0
            const remaining = plot ? Math.max(0, readyAt - now) : 0
            const span = plot ? Math.max(1, readyAt - plot.plantedAt) : 1
            const progress = plot ? Math.min(100, Math.max(0, ((now - plot.plantedAt) / span) * 100)) : 0

            return (
              <article key={index} className={`flex min-h-[232px] flex-col rounded-3xl border bg-white p-4 shadow-card transition ${mature ? 'border-chili-500/40' : 'border-charcoal-900/5'}`}>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-charcoal-500">{t('garden.plot', { index: index + 1 })}</span>
                  {plot && (mature
                    ? <span className="rounded-full bg-chili-500 px-2.5 py-1 text-xs font-bold text-white">{t('garden.mature')}</span>
                    : <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-bold text-charcoal-700">{t('garden.growing')}</span>)}
                </div>

                <div className="mt-3 flex flex-1 flex-col items-center justify-center rounded-2xl bg-gradient-to-b from-rice-50 via-rice-100 to-amber-100/70 p-4">
                  {plot && crop ? (
                    <>
                      <span className={`text-5xl ${mature ? 'animate-bounce' : ''}`} role="img" aria-label={t(crop.nameKey)}>{crop.emoji}</span>
                      <p className="mt-2 font-extrabold text-charcoal-900">{t(crop.nameKey)}</p>
                      {mature ? (
                        <p className="mt-1 text-xs font-bold text-chili-600">{t('garden.reward_points', { points: crop.rewardPoints })}</p>
                      ) : (
                        <>
                          <p className="mt-1 text-xs text-charcoal-500">{t('garden.remaining', { time: formatSeconds(remaining / 1000) })}</p>
                          <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-white">
                            <div className="h-full rounded-full bg-amber-400 transition-all duration-500" style={{ width: `${progress}%` }} />
                          </div>
                          <p className="mt-2 text-[11px] font-semibold text-charcoal-500">{t('garden.water_count', { count: plot.waterCount, max: crop.maxWater })}</p>
                        </>
                      )}
                    </>
                  ) : (
                    <>
                      <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white text-charcoal-500 shadow-sm"><Sprout size={26} /></span>
                      <p className="mt-3 text-sm font-bold text-charcoal-500">{t('garden.empty')}</p>
                      <p className="mt-1 text-[11px] text-charcoal-500">{t('garden.empty_hint')}</p>
                    </>
                  )}
                </div>

                <div className="mt-3">
                  {!plot && (
                    <Button variant="outline" className="w-full" onClick={() => setPickerPlot(index)}><Sprout size={16} />{t('garden.plant')}</Button>
                  )}
                  {plot && !mature && crop && (
                    <Button variant="secondary" className="w-full" disabled={plot.waterCount >= crop.maxWater} onClick={() => handleWater(index)}>
                      <Droplets size={16} />{plot.waterCount >= crop.maxWater ? t('garden.water_maxed') : t('garden.water')}
                    </Button>
                  )}
                  {plot && mature && (
                    <Button className="w-full" onClick={() => handleHarvest(index)}><Leaf size={16} />{t('garden.harvest')}</Button>
                  )}
                </div>
              </article>
            )
          })}
        </div>
      </section>

      {/* 任务 / 图鉴 / 权益 */}
      <div className="mt-6 grid gap-5 lg:grid-cols-3">
        <section className="rounded-3xl bg-white p-5 shadow-card">
          <div className="flex items-center gap-2">
            <span className="rounded-xl bg-amber-100 p-2 text-amber-500"><Trophy size={18} /></span>
            <div><h2 className="font-extrabold text-charcoal-900">{t('garden.tasks_title')}</h2><p className="text-xs text-charcoal-500">{t('garden.tasks_desc')}</p></div>
          </div>
          <div className="mt-4 space-y-3">
            {gardenTasks.map((task) => {
              const progress = Math.min(taskProgress(state, task.id), task.target)
              const claimed = state.daily.claimed.includes(task.id)
              const canClaim = progress >= task.target && !claimed
              return (
                <div key={task.id} className="rounded-2xl bg-rice-100 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-bold text-charcoal-900">{t(task.labelKey, { target: task.target })}</p>
                    {claimed ? (
                      <span className="flex items-center gap-1 text-xs font-bold text-emerald-600"><Check size={13} />{t('garden.claimed')}</span>
                    ) : canClaim ? (
                      <Button size="sm" onClick={() => handleClaim(task.id)}>{t('garden.claim')}</Button>
                    ) : (
                      <span className="text-xs font-semibold text-charcoal-500">{t('garden.task_progress', { current: progress, target: task.target })}</span>
                    )}
                  </div>
                  <div className="mt-2 flex items-center gap-2">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white">
                      <div className="h-full rounded-full bg-amber-400 transition-all duration-500" style={{ width: `${(progress / task.target) * 100}%` }} />
                    </div>
                    <span className="text-xs font-bold text-amber-500">{t('garden.task_reward', { points: task.reward })}</span>
                  </div>
                </div>
              )
            })}
          </div>
        </section>

        <section className="rounded-3xl bg-white p-5 shadow-card">
          <div className="flex items-center gap-2">
            <span className="rounded-xl bg-rice-100 p-2 text-chili-500"><BookOpen size={18} /></span>
            <div><h2 className="font-extrabold text-charcoal-900">{t('garden.collection_title')}</h2><p className="text-xs text-charcoal-500">{t('garden.collection_progress', { count: unlockedCount, total: crops.length })}</p></div>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3">
            {crops.map((crop) => {
              const count = state.harvestCounts[crop.id]
              const unlocked = count > 0
              return (
                <div key={crop.id} className={`rounded-2xl p-3 text-center ${unlocked ? 'bg-rice-100' : 'bg-rice-50'}`}>
                  <span className={`inline-block text-3xl ${unlocked ? '' : 'opacity-40 grayscale'}`} role="img" aria-label={t(crop.nameKey)}>{crop.emoji}</span>
                  <p className={`mt-1 text-sm font-bold ${unlocked ? 'text-charcoal-900' : 'text-charcoal-500'}`}>{t(crop.nameKey)}</p>
                  <p className="flex items-center justify-center gap-1 text-xs text-charcoal-500">
                    {unlocked ? t('garden.collected', { count }) : <><Lock size={11} />{t('garden.locked')}</>}
                  </p>
                </div>
              )
            })}
          </div>
        </section>

        <section className="rounded-3xl bg-white p-5 shadow-card">
          <div className="flex items-center gap-2">
            <span className="rounded-xl bg-chili-50 p-2 text-chili-500"><Gift size={18} /></span>
            <div><h2 className="font-extrabold text-charcoal-900">{t('garden.rewards_title')}</h2><p className="text-xs text-charcoal-500">{t('garden.rewards_desc')}</p></div>
          </div>
          <div className="mt-4 space-y-3">
            {gardenRewards.map((reward) => {
              const affordable = state.points >= reward.cost
              return (
                <div key={reward.id} className="flex items-center gap-3 rounded-2xl bg-rice-100 p-3">
                  <span className="text-2xl" role="img" aria-label={t(reward.nameKey)}>{reward.emoji}</span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-charcoal-900">{t(reward.nameKey)}</p>
                    <p className="text-xs text-charcoal-500">{t(reward.descKey)}</p>
                    <p className="mt-1 text-xs font-bold text-amber-500">{t('garden.reward_cost', { points: reward.cost })}</p>
                  </div>
                  <Button size="sm" variant={affordable ? 'default' : 'outline'} disabled={!affordable} onClick={() => handleRedeem(reward.id)}>
                    {affordable ? t('garden.redeem') : t('garden.insufficient')}
                  </Button>
                </div>
              )
            })}
          </div>
          <div className="mt-4 border-t border-dashed border-charcoal-900/10 pt-4">
            <p className="text-sm font-bold text-charcoal-900">{t('garden.my_benefits')}</p>
            {state.benefits.length > 0 ? (
              <ul className="mt-2 space-y-2">
                {state.benefits.map((benefit) => (
                  <li key={benefit.id} className="flex items-center gap-2 rounded-xl bg-amber-100/70 px-3 py-2 text-xs font-semibold text-charcoal-700">
                    <Gift size={14} className="text-amber-500" />{t(rewardById(benefit.rewardId).nameKey)}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-xs text-charcoal-500">{t('garden.benefits_empty')}</p>
            )}
            {state.benefits.length > 0 && <p className="mt-2 text-[11px] text-charcoal-500">{t('garden.benefit_used_hint')}</p>}
          </div>
        </section>
      </div>

      <p className="mt-6 text-center text-xs text-charcoal-500">{t('garden.tip')}</p>

      {/* 选择作物 */}
      <Dialog open={pickerPlot !== null} onOpenChange={(open) => { if (!open) setPickerPlot(null) }}>
        <DialogContent title={t('garden.select_title')}>
          <p className="mt-2 text-sm text-charcoal-500">{t('garden.select_desc')}</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {crops.map((crop) => (
              <button key={crop.id} onClick={() => handlePlant(crop.id)} className="flex items-center gap-3 rounded-2xl border border-charcoal-900/5 bg-white p-3 text-left transition hover:border-chili-500/30 hover:bg-chili-50">
                <span className="text-3xl" role="img" aria-label={t(crop.nameKey)}>{crop.emoji}</span>
                <span className="min-w-0">
                  <strong className="block text-sm text-charcoal-900">{t(crop.nameKey)}</strong>
                  <small className="block text-xs text-charcoal-500">{t('garden.grow_time', { time: formatSeconds(crop.growSeconds) })}</small>
                  <small className="block text-xs font-bold text-amber-500">{t('garden.reward_points', { points: crop.rewardPoints })}</small>
                </span>
              </button>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
