import { useCallback, useEffect, useRef, useState } from 'react'
import { Crosshair, Gamepad2, Heart, Pause, Play, RotateCcw, Shield, Trophy, Volume2, VolumeX, Zap } from 'lucide-react'

type Point = { x: number; y: number }
type Tank = Point & { angle: number; turret: number; radius: number; speed: number; hp: number; maxHp: number; cooldown: number; color: string }
type Bullet = Point & { vx: number; vy: number; radius: number; owner: 'player' | 'enemy'; life: number }
type Enemy = Tank & { id: number; think: number; strafe: number }
type Particle = Point & { vx: number; vy: number; life: number; maxLife: number; size: number; color: string }
type Pickup = Point & { type: 'repair' | 'rapid'; radius: number; life: number }
type Wall = { x: number; y: number; w: number; h: number }
type GameStatus = 'ready' | 'playing' | 'paused' | 'gameover'

const WORLD = { w: 1400, h: 820 }
const walls: Wall[] = [
  { x: 250, y: 135, w: 210, h: 46 }, { x: 940, y: 135, w: 210, h: 46 },
  { x: 165, y: 350, w: 52, h: 190 }, { x: 1183, y: 350, w: 52, h: 190 },
  { x: 500, y: 320, w: 145, h: 46 }, { x: 755, y: 320, w: 145, h: 46 },
  { x: 500, y: 570, w: 145, h: 46 }, { x: 755, y: 570, w: 145, h: 46 },
  { x: 674, y: 430, w: 52, h: 115 },
]
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
function circleHitsWall(point: Point, radius: number, wall: Wall) { const x = clamp(point.x, wall.x, wall.x + wall.w); const y = clamp(point.y, wall.y, wall.y + wall.h); return Math.hypot(point.x - x, point.y - y) < radius }
function canMove(point: Point, radius: number) { return point.x > radius + 18 && point.x < WORLD.w - radius - 18 && point.y > radius + 18 && point.y < WORLD.h - radius - 18 && !walls.some((wall) => circleHitsWall(point, radius, wall)) }
function roundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r) }

function drawTank(ctx: CanvasRenderingContext2D, tank: Tank, enemy = false) {
  ctx.save(); ctx.translate(tank.x, tank.y); ctx.rotate(tank.angle)
  ctx.fillStyle = 'rgba(0,0,0,.26)'; roundedRect(ctx, -23, -13, 46, 36, 9); ctx.fill()
  ctx.fillStyle = '#16251d'; roundedRect(ctx, -25, -19, 50, 11, 5); ctx.fill(); roundedRect(ctx, -25, 8, 50, 11, 5); ctx.fill()
  ctx.fillStyle = tank.color; roundedRect(ctx, -20, -16, 40, 32, 8); ctx.fill(); ctx.strokeStyle = enemy ? '#ffb09b' : '#d9ffc2'; ctx.lineWidth = 2; ctx.stroke(); ctx.restore()
  ctx.save(); ctx.translate(tank.x, tank.y); ctx.rotate(tank.turret); ctx.fillStyle = tank.color; roundedRect(ctx, 4, -5, 32, 10, 4); ctx.fill()
  ctx.beginPath(); ctx.arc(0, 0, 13, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = enemy ? '#48170e' : '#19350d'; ctx.lineWidth = 3; ctx.stroke()
  ctx.fillStyle = '#efffe6'; ctx.beginPath(); ctx.arc(4, -4, 3, 0, Math.PI * 2); ctx.fill(); ctx.restore()
  if (enemy) { ctx.fillStyle = 'rgba(0,0,0,.55)'; roundedRect(ctx, tank.x - 22, tank.y - 33, 44, 5, 3); ctx.fill(); ctx.fillStyle = '#ff7657'; roundedRect(ctx, tank.x - 22, tank.y - 33, 44 * (tank.hp / tank.maxHp), 5, 3); ctx.fill() }
}

function createPlayer(): Tank { return { x: WORLD.w / 2, y: WORLD.h - 95, angle: -Math.PI / 2, turret: -Math.PI / 2, radius: 24, speed: 255, hp: 100, maxHp: 100, cooldown: 0, color: '#9cff57' } }
function spawnEnemy(id: number, wave: number): Enemy {
  const edge = Math.floor(Math.random() * 3)
  const position = edge === 0 ? { x: 70 + Math.random() * (WORLD.w - 140), y: 68 } : edge === 1 ? { x: 68, y: 75 + Math.random() * 290 } : { x: WORLD.w - 68, y: 75 + Math.random() * 290 }
  const hp = 42 + wave * 9
  return { ...position, angle: Math.PI / 2, turret: Math.PI / 2, radius: 23, speed: 78 + wave * 4, hp, maxHp: hp, cooldown: .5 + Math.random(), color: '#ff7657', id, think: 0, strafe: Math.random() > .5 ? 1 : -1 }
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const frameRef = useRef(0)
  const statusRef = useRef<GameStatus>('ready')
  const soundRef = useRef(true)
  const keysRef = useRef(new Set<string>())
  const aimRef = useRef<Point>({ x: WORLD.w / 2, y: 0 })
  const fireRef = useRef(false)
  const joystickRef = useRef<Point>({ x: 0, y: 0 })
  const gameRef = useRef({ player: createPlayer(), bullets: [] as Bullet[], enemies: [] as Enemy[], particles: [] as Particle[], pickups: [] as Pickup[], score: 0, wave: 1, nextEnemyId: 1, spawnTimer: 0, enemiesLeft: 4, rapid: 0, shake: 0 })
  const [status, setStatus] = useState<GameStatus>('ready')
  const [sound, setSound] = useState(true)
  const [hud, setHud] = useState({ score: 0, wave: 1, hp: 100, enemies: 4, rapid: false })
  const setGameStatus = useCallback((value: GameStatus) => { statusRef.current = value; setStatus(value) }, [])
  const resetGame = useCallback(() => { gameRef.current = { player: createPlayer(), bullets: [], enemies: [], particles: [], pickups: [], score: 0, wave: 1, nextEnemyId: 1, spawnTimer: 0, enemiesLeft: 4, rapid: 0, shake: 0 }; setHud({ score: 0, wave: 1, hp: 100, enemies: 4, rapid: false }); setGameStatus('playing') }, [setGameStatus])
  const beep = useCallback((frequency: number, duration: number, volume = .025) => {
    if (!soundRef.current) return
    try { const AudioContextClass = window.AudioContext || window.webkitAudioContext; const audio = new AudioContextClass(); const oscillator = audio.createOscillator(); const gain = audio.createGain(); oscillator.type = 'square'; oscillator.frequency.setValueAtTime(frequency, audio.currentTime); gain.gain.setValueAtTime(volume, audio.currentTime); gain.gain.exponentialRampToValueAtTime(.001, audio.currentTime + duration); oscillator.connect(gain).connect(audio.destination); oscillator.start(); oscillator.stop(audio.currentTime + duration) } catch { /* 音效不可用时静默降级 */ }
  }, [])

  useEffect(() => {
    const down = (event: KeyboardEvent) => { if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(event.code)) event.preventDefault(); if (event.code === 'Space') fireRef.current = true; if (event.code === 'KeyP' || event.code === 'Escape') { if (statusRef.current === 'playing') setGameStatus('paused'); else if (statusRef.current === 'paused') setGameStatus('playing') }; keysRef.current.add(event.code) }
    const up = (event: KeyboardEvent) => { if (event.code === 'Space') fireRef.current = false; keysRef.current.delete(event.code) }
    window.addEventListener('keydown', down, { passive: false }); window.addEventListener('keyup', up)
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up) }
  }, [setGameStatus])

  useEffect(() => {
    const canvas = canvasRef.current; if (!canvas) return
    const ctx = canvas.getContext('2d'); if (!ctx) return
    let last = performance.now(); let hudTimer = 0
    const burst = (x: number, y: number, color: string, count: number) => { const game = gameRef.current; for (let i = 0; i < count; i += 1) { const angle = Math.random() * Math.PI * 2; const speed = 35 + Math.random() * 155; game.particles.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: .3 + Math.random() * .45, maxLife: .75, size: 2 + Math.random() * 7, color }) } }
    const shoot = (tank: Tank, owner: 'player' | 'enemy') => { const game = gameRef.current; const angle = tank.turret; game.bullets.push({ x: tank.x + Math.cos(angle) * 33, y: tank.y + Math.sin(angle) * 33, vx: Math.cos(angle) * (owner === 'player' ? 610 : 335), vy: Math.sin(angle) * (owner === 'player' ? 610 : 335), radius: owner === 'player' ? 5 : 6, owner, life: 2.4 }); burst(tank.x + Math.cos(angle) * 35, tank.y + Math.sin(angle) * 35, owner === 'player' ? '#d9ffc2' : '#ffd1c5', 4); beep(owner === 'player' ? 145 : 90, .08, owner === 'player' ? .018 : .012) }
    const update = (dt: number) => {
      const game = gameRef.current; const player = game.player; if (statusRef.current !== 'playing') return
      game.shake = Math.max(0, game.shake - dt * 20); game.rapid = Math.max(0, game.rapid - dt); player.cooldown = Math.max(0, player.cooldown - dt)
      let dx = 0; let dy = 0; const keys = keysRef.current
      if (keys.has('KeyW') || keys.has('ArrowUp')) dy -= 1; if (keys.has('KeyS') || keys.has('ArrowDown')) dy += 1; if (keys.has('KeyA') || keys.has('ArrowLeft')) dx -= 1; if (keys.has('KeyD') || keys.has('ArrowRight')) dx += 1
      dx += joystickRef.current.x; dy += joystickRef.current.y
      if (dx || dy) { const length = Math.max(1, Math.hypot(dx, dy)); dx /= length; dy /= length; player.angle = Math.atan2(dy, dx); const nextX = { x: player.x + dx * player.speed * dt, y: player.y }; const nextY = { x: player.x, y: player.y + dy * player.speed * dt }; if (canMove(nextX, player.radius)) player.x = nextX.x; if (canMove(nextY, player.radius)) player.y = nextY.y }
      player.turret = Math.atan2(aimRef.current.y - player.y, aimRef.current.x - player.x)
      if (fireRef.current && player.cooldown <= 0) { shoot(player, 'player'); player.cooldown = game.rapid > 0 ? .14 : .32 }
      if (game.enemiesLeft > 0 && game.spawnTimer <= 0 && game.enemies.length < Math.min(3 + game.wave, 7)) { game.enemies.push(spawnEnemy(game.nextEnemyId++, game.wave)); game.enemiesLeft -= 1; game.spawnTimer = Math.max(.35, 1.15 - game.wave * .06) }
      game.spawnTimer -= dt
      for (const enemy of game.enemies) { enemy.cooldown = Math.max(0, enemy.cooldown - dt); enemy.think -= dt; const angleToPlayer = Math.atan2(player.y - enemy.y, player.x - enemy.x); const range = distance(enemy, player); enemy.turret = angleToPlayer; if (enemy.think <= 0) { enemy.think = .55 + Math.random() * .8; if (Math.random() > .55) enemy.strafe *= -1 }; const desired = range > 350 ? angleToPlayer : range < 220 ? angleToPlayer + Math.PI : angleToPlayer + enemy.strafe * Math.PI / 2; enemy.angle = desired; const move = enemy.speed * dt; const nextX = { x: enemy.x + Math.cos(desired) * move, y: enemy.y }; const nextY = { x: enemy.x, y: enemy.y + Math.sin(desired) * move }; if (canMove(nextX, enemy.radius) && distance(nextX, player) > 55) enemy.x = nextX.x; if (canMove(nextY, enemy.radius) && distance(nextY, player) > 55) enemy.y = nextY.y; if (range < 620 && enemy.cooldown <= 0) { shoot(enemy, 'enemy'); enemy.cooldown = 1.15 + Math.random() * 1.25 } }
      for (const bullet of game.bullets) {
        bullet.x += bullet.vx * dt; bullet.y += bullet.vy * dt; bullet.life -= dt
        if (!canMove(bullet, bullet.radius)) { bullet.life = 0; burst(bullet.x, bullet.y, '#ffe59b', 5) }
        if (bullet.owner === 'player') { const hit = game.enemies.find((enemy) => enemy.hp > 0 && distance(bullet, enemy) < bullet.radius + enemy.radius); if (hit) { hit.hp -= 24; bullet.life = 0; burst(bullet.x, bullet.y, '#ff9d83', 9); game.shake = 3; if (hit.hp <= 0) { game.score += 150 + game.wave * 25; burst(hit.x, hit.y, '#ff7657', 28); beep(62, .28, .035); if (Math.random() < .26) game.pickups.push({ x: hit.x, y: hit.y, type: Math.random() > .5 ? 'repair' : 'rapid', radius: 18, life: 10 }) } } }
        else if (distance(bullet, player) < bullet.radius + player.radius) { player.hp = Math.max(0, player.hp - 13); bullet.life = 0; game.shake = 9; burst(bullet.x, bullet.y, '#9cff57', 12); beep(48, .2, .04); if (player.hp <= 0) { burst(player.x, player.y, '#c8ff9e', 45); setGameStatus('gameover') } }
      }
      game.bullets = game.bullets.filter((bullet) => bullet.life > 0); game.enemies = game.enemies.filter((enemy) => enemy.hp > 0)
      for (const particle of game.particles) { particle.x += particle.vx * dt; particle.y += particle.vy * dt; particle.vx *= .95; particle.vy *= .95; particle.life -= dt }
      game.particles = game.particles.filter((particle) => particle.life > 0)
      for (const pickup of game.pickups) { pickup.life -= dt; if (distance(pickup, player) < pickup.radius + player.radius) { if (pickup.type === 'repair') player.hp = Math.min(player.maxHp, player.hp + 32); else game.rapid = 8; pickup.life = 0; game.score += 40; burst(pickup.x, pickup.y, pickup.type === 'repair' ? '#ff6b81' : '#ffe066', 18); beep(520, .16, .025) } }
      game.pickups = game.pickups.filter((pickup) => pickup.life > 0)
      if (game.enemiesLeft === 0 && game.enemies.length === 0) { game.wave += 1; game.enemiesLeft = 3 + game.wave * 2; game.spawnTimer = 1.5; player.hp = Math.min(100, player.hp + 18); game.score += 300 }
      hudTimer -= dt; if (hudTimer <= 0) { hudTimer = .1; setHud({ score: game.score, wave: game.wave, hp: player.hp, enemies: game.enemies.length + game.enemiesLeft, rapid: game.rapid > 0 }) }
    }
    const draw = () => {
      const game = gameRef.current; const rect = canvas.getBoundingClientRect(); const dpr = Math.min(window.devicePixelRatio || 1, 2); const width = Math.max(1, Math.round(rect.width * dpr)); const height = Math.max(1, Math.round(rect.height * dpr)); if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); const scale = Math.min(rect.width / WORLD.w, rect.height / WORLD.h); const offsetX = (rect.width - WORLD.w * scale) / 2; const offsetY = (rect.height - WORLD.h * scale) / 2
      ctx.fillStyle = '#0a1711'; ctx.fillRect(0, 0, rect.width, rect.height); ctx.save(); const shakeX = game.shake ? (Math.random() - .5) * game.shake : 0; const shakeY = game.shake ? (Math.random() - .5) * game.shake : 0; ctx.translate(offsetX + shakeX, offsetY + shakeY); ctx.scale(scale, scale)
      const gradient = ctx.createLinearGradient(0, 0, WORLD.w, WORLD.h); gradient.addColorStop(0, '#14281e'); gradient.addColorStop(.5, '#0f2118'); gradient.addColorStop(1, '#172a20'); ctx.fillStyle = gradient; ctx.fillRect(0, 0, WORLD.w, WORLD.h)
      ctx.strokeStyle = 'rgba(156,255,87,.045)'; ctx.lineWidth = 1; for (let x = 0; x <= WORLD.w; x += 46) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, WORLD.h); ctx.stroke() }; for (let y = 0; y <= WORLD.h; y += 46) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(WORLD.w, y); ctx.stroke() }
      ctx.strokeStyle = 'rgba(156,255,87,.24)'; ctx.lineWidth = 3; ctx.strokeRect(18, 18, WORLD.w - 36, WORLD.h - 36)
      for (const wall of walls) { ctx.fillStyle = 'rgba(0,0,0,.25)'; roundedRect(ctx, wall.x + 7, wall.y + 9, wall.w, wall.h, 9); ctx.fill(); const wallGradient = ctx.createLinearGradient(wall.x, wall.y, wall.x, wall.y + wall.h); wallGradient.addColorStop(0, '#446250'); wallGradient.addColorStop(1, '#253c30'); ctx.fillStyle = wallGradient; roundedRect(ctx, wall.x, wall.y, wall.w, wall.h, 8); ctx.fill(); ctx.strokeStyle = '#607f69'; ctx.lineWidth = 2; ctx.stroke(); ctx.strokeStyle = 'rgba(9,23,16,.45)'; ctx.setLineDash([13,10]); ctx.beginPath(); ctx.moveTo(wall.x + 9, wall.y + wall.h / 2); ctx.lineTo(wall.x + wall.w - 9, wall.y + wall.h / 2); ctx.stroke(); ctx.setLineDash([]) }
      for (const pickup of game.pickups) { const pulse = 1 + Math.sin(performance.now() / 140) * .12; ctx.save(); ctx.translate(pickup.x, pickup.y); ctx.scale(pulse, pulse); ctx.fillStyle = pickup.type === 'repair' ? '#ff6b81' : '#ffe066'; ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 20; ctx.beginPath(); ctx.arc(0, 0, 16, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0; ctx.fillStyle = '#132219'; if (pickup.type === 'repair') { ctx.fillRect(-3,-10,6,20); ctx.fillRect(-10,-3,20,6) } else { ctx.beginPath(); ctx.moveTo(3,-11); ctx.lineTo(-7,2); ctx.lineTo(0,2); ctx.lineTo(-3,12); ctx.lineTo(9,-3); ctx.lineTo(2,-3); ctx.fill() }; ctx.restore() }
      drawTank(ctx, game.player); game.enemies.forEach((enemy) => drawTank(ctx, enemy, true))
      for (const bullet of game.bullets) { ctx.fillStyle = bullet.owner === 'player' ? '#e9ffda' : '#ffd1c5'; ctx.shadowColor = bullet.owner === 'player' ? '#9cff57' : '#ff7657'; ctx.shadowBlur = 15; ctx.beginPath(); ctx.arc(bullet.x, bullet.y, bullet.radius, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0 }
      for (const particle of game.particles) { ctx.globalAlpha = clamp(particle.life / particle.maxLife, 0, 1); ctx.fillStyle = particle.color; ctx.beginPath(); ctx.arc(particle.x, particle.y, particle.size * ctx.globalAlpha, 0, Math.PI * 2); ctx.fill() }; ctx.globalAlpha = 1; ctx.restore()
    }
    const loop = (now: number) => { const dt = Math.min((now - last) / 1000, .033); last = now; update(dt); draw(); frameRef.current = requestAnimationFrame(loop) }
    frameRef.current = requestAnimationFrame(loop); return () => cancelAnimationFrame(frameRef.current)
  }, [beep, setGameStatus])

  const canvasPoint = (clientX: number, clientY: number) => { const rect = canvasRef.current!.getBoundingClientRect(); const scale = Math.min(rect.width / WORLD.w, rect.height / WORLD.h); return { x: (clientX - rect.left - (rect.width - WORLD.w * scale) / 2) / scale, y: (clientY - rect.top - (rect.height - WORLD.h * scale) / 2) / scale } }
  const updateAim = (clientX: number, clientY: number) => { aimRef.current = canvasPoint(clientX, clientY) }
  const setJoystick = (event: React.PointerEvent<HTMLDivElement>) => { const rect = event.currentTarget.getBoundingClientRect(); joystickRef.current = { x: clamp((event.clientX - (rect.left + rect.width / 2)) / (rect.width * .32), -1, 1), y: clamp((event.clientY - (rect.top + rect.height / 2)) / (rect.height * .32), -1, 1) } }
  const toggleSound = () => { soundRef.current = !soundRef.current; setSound(soundRef.current); if (soundRef.current) beep(440, .08) }
  const togglePause = () => setGameStatus(statusRef.current === 'playing' ? 'paused' : 'playing')

  return <main className="game-shell">
    <div className="ambient ambient-one" /><div className="ambient ambient-two" />
    <header className="topbar"><div className="brand"><span className="brand-mark"><Crosshair size={22} /></span><div><strong>钢铁前线</strong><small>STEEL FRONT</small></div></div><div className="top-actions"><span className="online"><i /> 作战频道在线</span><button className="icon-button" onClick={toggleSound} aria-label={sound ? '关闭音效' : '打开音效'}>{sound ? <Volume2 size={19} /> : <VolumeX size={19} />}</button><button className="icon-button" onClick={togglePause} disabled={status === 'ready' || status === 'gameover'} aria-label="暂停游戏">{status === 'paused' ? <Play size={19} /> : <Pause size={19} />}</button></div></header>
    <section className="mission-bar"><div><small>当前任务</small><strong>清扫废弃工业区</strong></div><div className="mission-divider" /><div className="mission-tag"><Shield size={16} /> 坚守阵地 · 消灭全部敌军</div></section>
    <section className="hud-grid" aria-label="战斗状态"><div className="hud-card score-card"><span><Trophy size={17} /> 得分</span><strong>{hud.score.toLocaleString('zh-CN').padStart(5,'0')}</strong></div><div className="hud-card"><span>波次</span><strong>{String(hud.wave).padStart(2,'0')}</strong><small>WAVE</small></div><div className="hud-card"><span>剩余敌军</span><strong>{String(hud.enemies).padStart(2,'0')}</strong><small>TARGETS</small></div><div className="hud-card health-card"><span><Heart size={16} /> 装甲完整度</span><div className="health-row"><strong>{hud.hp}</strong><em>/100</em></div><div className="health-track"><i style={{ width: `${hud.hp}%` }} /></div></div>{hud.rapid && <div className="rapid-badge"><Zap size={15} fill="currentColor" /> 急速火力</div>}</section>
    <section className="arena-wrap">
      <canvas ref={canvasRef} className="battlefield" onPointerMove={(e) => updateAim(e.clientX,e.clientY)} onPointerDown={(e) => { updateAim(e.clientX,e.clientY); fireRef.current = true }} onPointerUp={() => { fireRef.current = false }} onPointerLeave={() => { fireRef.current = false }} aria-label="坦克战场" />
      <div className="corner corner-tl" /><div className="corner corner-tr" /><div className="corner corner-bl" /><div className="corner corner-br" />
      {status !== 'playing' && <div className="game-overlay"><div className="overlay-panel"><span className="eyebrow">{status === 'gameover' ? 'MISSION FAILED' : status === 'paused' ? 'TACTICAL PAUSE' : 'MISSION 01'}</span><h1>{status === 'gameover' ? '战车已损毁' : status === 'paused' ? '战斗已暂停' : <>进入<span>钢铁前线</span></>}</h1><p>{status === 'gameover' ? `本轮得分 ${hud.score.toLocaleString('zh-CN')}，抵达第 ${hud.wave} 波。重整旗鼓，再战一次。` : status === 'paused' ? '战场状态已冻结，准备好后继续推进。' : '驾驶主战坦克穿越掩体，击毁来袭敌军。拾取战场补给，让你的火力持续升级。'}</p><button className="primary-button" onClick={status === 'paused' ? togglePause : resetGame}>{status === 'gameover' ? <><RotateCcw size={19} /> 再战一次</> : status === 'paused' ? <><Play size={19} fill="currentColor" /> 继续战斗</> : <><Gamepad2 size={20} /> 开始战斗</>}</button>{status === 'ready' && <div className="control-hints"><span><kbd>WASD</kbd> 移动</span><span><kbd>鼠标</kbd> 瞄准</span><span><kbd>点击 / 空格</kbd> 开火</span></div>}</div></div>}
      <div className="mobile-controls"><div className="joystick" onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); setJoystick(e) }} onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) setJoystick(e) }} onPointerUp={(e) => { e.currentTarget.releasePointerCapture(e.pointerId); joystickRef.current = { x: 0, y: 0 } }}><i /></div><button className="fire-button" onPointerDown={() => { fireRef.current = true }} onPointerUp={() => { fireRef.current = false }} onPointerLeave={() => { fireRef.current = false }}><Crosshair size={27} /><span>开火</span></button></div>
    </section>
    <footer className="footer-strip"><span><i className="legend player" /> 我方战车</span><span><i className="legend enemy" /> 敌方装甲</span><span><i className="legend repair" /> 维修补给</span><span><i className="legend rapid" /> 火力增幅</span><p>提示：利用掩体阻挡炮弹，波次结束会自动修复少量装甲。</p></footer>
  </main>
}

declare global { interface Window { webkitAudioContext: typeof AudioContext } }
