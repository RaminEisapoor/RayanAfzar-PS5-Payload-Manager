import React, { useMemo, useState } from 'react'
import { Activity, Cpu, Gauge, MemoryStick, Thermometer, WifiOff } from 'lucide-react'
import { useTranslation } from 'react-i18next'

const METRICS = [
  { id: 'fps', label: 'FPS', description: 'Frames per second', metric: 'ps5_fps', icon: Gauge, max: 120 },
  { id: 'cpuTemp', label: 'CPU temperature', description: 'CPU sensor temperature', metric: 'ps5_temperature_celsius', icon: Thermometer, max: 100 },
  { id: 'socTemp', label: 'SoC temperature', description: 'Highest SoC sensor temperature', metric: 'ps5_temperature_celsius', icon: Thermometer, max: 100 },
  { id: 'fan', label: 'Fan duty', description: 'Fan duty percentage', metric: 'ps5_fan_duty_ratio', icon: Activity, max: 100 },
  { id: 'cpuClock', label: 'CPU frequency', description: 'Current CPU clock', metric: 'ps5_cpu_frequency_hertz', icon: Cpu, max: 4 },
  { id: 'cpuUsage', label: 'CPU usage', description: 'CPU utilization, if exposed by exporter', metric: 'ps5_cpu_usage_ratio', icon: Cpu, max: 100 },
  { id: 'gpuUsage', label: 'GPU usage', description: 'GPU utilization, if exposed by exporter', metric: 'ps5_gpu_usage_ratio', icon: Cpu, max: 100 },
  { id: 'ram', label: 'Memory usage', description: 'Memory usage, if exposed by exporter', metric: 'ps5_memory_used_bytes', icon: MemoryStick, max: 16 },
]

const DEFAULT_VISIBLE = ['cpuTemp', 'socTemp', 'fan', 'cpuClock']
const LABELS = {
  title: ['monitor.title', 'Game Monitor'],
  subtitle: ['monitor.subtitle', 'Live PS5 hardware readings.'],
  connected: ['monitor.connected', 'MONITOR CONNECTED'],
  offline: ['monitor.offline', 'MONITOR OFFLINE'],
  choose: ['monitor.choose', 'Choose which metrics appear on this page. Unsupported readings are shown as unavailable.'],
  readings: ['monitor.readings', 'Live readings'],
  unavailable: ['monitor.unavailable', 'Not provided by the current PS5 exporter.'],
  overlay: ['monitor.overlay', 'In-game overlay'],
  overlayDesc: ['monitor.overlay_desc', 'A true overlay over gameplay requires a separate native PS5 renderer. This build currently displays telemetry inside Payload Manager only.'],
  overlayStatus: ['monitor.overlay_status', 'In-game overlay is not available in this build.'],
  fps: ['monitor.metric_fps', 'Frames per second'],
  cpuTemp: ['monitor.metric_cpu_temp', 'CPU temperature'],
  socTemp: ['monitor.metric_soc_temp', 'SoC temperature'],
  fan: ['monitor.metric_fan', 'Fan duty'],
  cpuClock: ['monitor.metric_cpu_clock', 'CPU frequency'],
  cpuUsage: ['monitor.metric_cpu_usage', 'CPU usage'],
  gpuUsage: ['monitor.metric_gpu_usage', 'GPU usage'],
  ram: ['monitor.metric_ram', 'Memory usage'],
  select: ['monitor.select', 'Select metrics'],
}
const DESCRIPTION_KEYS = {
  fps: ['monitor.desc_fps', 'Frames per second'],
  cpuTemp: ['monitor.desc_cpu_temp', 'CPU sensor temperature'],
  socTemp: ['monitor.desc_soc_temp', 'Highest SoC sensor temperature'],
  fan: ['monitor.desc_fan', 'Fan duty percentage'],
  cpuClock: ['monitor.desc_cpu_clock', 'Current CPU clock'],
  cpuUsage: ['monitor.desc_cpu_usage', 'CPU utilization, if available'],
  gpuUsage: ['monitor.desc_gpu_usage', 'GPU utilization, if available'],
  ram: ['monitor.desc_ram', 'Memory usage, if available'],
}

function readPrefs() {
  try {
    const saved = JSON.parse(localStorage.getItem('ra-game-monitor') || '{}')
    return { visible: Array.isArray(saved.visible) ? saved.visible : DEFAULT_VISIBLE }
  } catch {
    return { visible: DEFAULT_VISIBLE }
  }
}

function MetricCard({ title, value, unit, icon: Icon, available, percent, unavailableText }) {
  const radius = 43
  const circumference = 2 * Math.PI * radius
  const progress = available ? Math.max(0, Math.min(100, percent)) : 0
  const dashOffset = circumference * (1 - progress / 100)
  return (
    <article className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#151519] p-5 shadow-[0_12px_35px_rgba(0,0,0,0.28)]">
      <div className="flex items-center justify-between gap-3">
        <span className="flex items-center gap-2 text-xs font-bold tracking-wider text-zinc-300">{React.createElement(Icon, { className: "h-4 w-4 text-orange-300" })}{title}</span>
        <span className="grid h-9 w-9 place-items-center rounded-xl border border-orange-400/20 bg-orange-400/10 text-orange-300">
          {React.createElement(Icon, { className: "h-4 w-4" })}
        </span>
      </div>
      <div className="mt-4 flex items-center gap-4">
        <div className="relative h-28 w-28 shrink-0">
          <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90" role="img" aria-label={title}>
            <circle cx="50" cy="50" r={radius} fill="none" stroke="#3f3f46" strokeWidth="8" />
            <circle cx="50" cy="50" r={radius} fill="none" stroke="url(#raGaugeGradient)" strokeWidth="8" strokeLinecap="round" strokeDasharray={circumference} strokeDashoffset={dashOffset} />
            <defs>
              <linearGradient id="raGaugeGradient" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#fb923c" />
                <stop offset="100%" stopColor="#f97316" />
              </linearGradient>
            </defs>
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <strong className="text-2xl font-black tabular-nums text-white">{available ? value : '—'}</strong>
            <small className="text-[10px] font-bold uppercase text-zinc-400">{available ? unit : ''}</small>
          </div>
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xs leading-5 text-zinc-400">{available ? (percent == null ? title : Math.round(progress) + '%') : unavailableText}</p>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-zinc-700">
            <div className="h-full rounded-full bg-orange-400 transition-all duration-500" style={{ width: progress + '%' }} />
          </div>
        </div>
      </div>
    </article>
  )
}

export default function GameMonitorView({ metrics, online, updatedAt }) {
  const { t } = useTranslation()
  const [prefs, setPrefs] = useState(readPrefs)
  const values = metrics?.values
  const samples = metrics?.labels?.ps5_temperature_celsius || []
  const cpuTemp = samples.find(item => item.sensor === 'cpu')?.value
  const socSamples = samples.filter(item => item.sensor?.startsWith('soc')).map(item => item.value)
  const socTemp = socSamples.length ? Math.max(...socSamples) : null

  const readings = useMemo(() => ({
    fps: { value: values?.ps5_fps, unit: 'FPS', percent: v => v / 120 * 100 },
    cpuTemp: { value: cpuTemp, unit: '°C', format: v => Math.round(v), percent: v => v },
    socTemp: { value: socTemp, unit: '°C', format: v => Math.round(v), percent: v => v },
    fan: { value: values?.ps5_fan_duty_ratio, unit: '%', format: v => Math.round(v * 100), percent: v => v * 100 },
    cpuClock: { value: values?.ps5_cpu_frequency_hertz, unit: 'GHz', format: v => (v / 1e9).toFixed(2), percent: v => v / 4e9 * 100 },
    cpuUsage: { value: values?.ps5_cpu_usage_ratio, unit: '%', format: v => Math.round(v * 100), percent: v => v * 100 },
    gpuUsage: { value: values?.ps5_gpu_usage_ratio, unit: '%', format: v => Math.round(v * 100), percent: v => v * 100 },
    ram: { value: values?.ps5_memory_used_bytes, unit: 'GB', format: v => (v / 1073741824).toFixed(1), percent: v => v / 16 / 1073741824 * 100 },
  }), [values, cpuTemp, socTemp])

  const save = next => {
    setPrefs(next)
    try { localStorage.setItem('ra-game-monitor', JSON.stringify(next)) } catch (error) { console.warn('Could not save game monitor preferences:', error) }
  }
  const tr = ([key, fallback]) => t(key, fallback)

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-xs font-black tracking-[0.25em] text-orange-400 uppercase">RAYAN AFZAR · PERFORMANCE</div>
          <h1 className="mt-2 text-3xl font-black text-white md:text-4xl">{tr(LABELS.title)}</h1>
          <p className="mt-2 text-zinc-400">{tr(LABELS.subtitle)}</p>
        </div>
        <div className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-bold ${online ? 'bg-emerald-500/10 text-emerald-300' : 'bg-white/5 text-zinc-400'}`}>
          {online ? <Activity className="h-4 w-4" /> : <WifiOff className="h-4 w-4" />}
          {online ? tr(LABELS.connected) : tr(LABELS.offline)}
        </div>
      </header>

      <section className="space-y-5 rounded-3xl border border-white/10 bg-[#111115] p-5 md:p-7">
        <div>
          <h2 className="text-lg font-extrabold text-white">{tr(LABELS.select)}</h2>
          <p className="mt-1 text-sm text-zinc-400">{tr(LABELS.choose)}</p>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {METRICS.map(item => {
            const checked = prefs.visible.includes(item.id)
            const label = LABELS[item.id] || [`monitor.metric_${item.id}`, item.label]
            const description = DESCRIPTION_KEYS[item.id]
            return (
              <label key={item.id} className="flex cursor-pointer items-start gap-3 rounded-xl border border-white/10 bg-[#1b1b20] p-4 hover:border-orange-400/50">
                <input type="checkbox" className="mt-1 accent-orange-500" checked={checked} onChange={() => {
                  const visible = checked ? prefs.visible.filter(id => id !== item.id) : [...prefs.visible, item.id]
                  save({ ...prefs, visible })
                }} />
                <span><b className="block text-sm text-white">{tr(label)}</b><small className="text-xs text-zinc-400">{tr(description)}</small></span>
              </label>
            )
          })}
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-extrabold text-white">{tr(LABELS.readings)}</h2>
          <span className="text-xs text-zinc-400">{updatedAt ? new Date(updatedAt).toLocaleTimeString() : '—'}</span>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {METRICS.filter(item => prefs.visible.includes(item.id)).map(item => {
            const reading = readings[item.id]
            const available = online && reading?.value != null && Number.isFinite(Number(reading.value))
            const numeric = available ? Number(reading.value) : 0
            const formatted = available ? (reading.format ? reading.format(numeric) : numeric) : '—'
            const percent = available && reading.percent ? reading.percent(numeric) : 0
            return <MetricCard key={item.id} title={tr(LABELS[item.id] || ['monitor.metric_' + item.id, item.label])} value={formatted} unit={reading?.unit || ''} icon={item.icon} available={available} percent={percent} unavailableText={tr(LABELS.unavailable)} />
          })}
        </div>
      </section>

      <section className="space-y-3 rounded-3xl border border-orange-400/20 bg-orange-400/[0.045] p-5 md:p-7">
        <h2 className="text-lg font-extrabold text-white">{tr(LABELS.overlay)}</h2>
        <p className="text-sm leading-6 text-zinc-300">{tr(LABELS.overlayDesc)}</p>
        <p className="text-xs font-semibold text-orange-200/90">{tr(LABELS.overlayStatus)}</p>
      </section>
    </div>
  )
}
