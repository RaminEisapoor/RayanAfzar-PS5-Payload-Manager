import React, { useMemo, useState } from 'react'
import { Activity, Cpu, Gauge, MemoryStick, Thermometer, WifiOff } from 'lucide-react'

const METRICS = [
  { id: 'fps', label: 'FPS', description: 'Frames per second', metric: 'ps5_fps' },
  { id: 'cpuTemp', label: 'CPU temperature', description: 'CPU sensor temperature', metric: 'ps5_temperature_celsius' },
  { id: 'socTemp', label: 'SoC temperature', description: 'Highest SoC sensor temperature', metric: 'ps5_temperature_celsius' },
  { id: 'fan', label: 'Fan speed', description: 'Fan duty percentage', metric: 'ps5_fan_duty_ratio' },
  { id: 'cpuClock', label: 'CPU frequency', description: 'Current CPU clock', metric: 'ps5_cpu_frequency_hertz' },
  { id: 'cpuUsage', label: 'CPU usage', description: 'CPU utilization, if exposed by exporter', metric: 'ps5_cpu_usage_ratio' },
  { id: 'gpuUsage', label: 'GPU usage', description: 'GPU utilization, if exposed by exporter', metric: 'ps5_gpu_usage_ratio' },
  { id: 'ram', label: 'Memory usage', description: 'Memory usage, if exposed by exporter', metric: 'ps5_memory_used_bytes' },
]

const DEFAULT_VISIBLE = ['cpuTemp', 'socTemp', 'fan', 'cpuClock']

function readPrefs() {
  try {
    const saved = JSON.parse(localStorage.getItem('ra-game-monitor') || '{}')
    return {
      visible: Array.isArray(saved.visible) ? saved.visible : DEFAULT_VISIBLE,
      overlayRequested: saved.overlayRequested === true,
    }
  } catch {
    return { visible: DEFAULT_VISIBLE, overlayRequested: false }
  }
}

function MetricCard({ title, value, unit, icon: Icon, available }) {
  return (
    <article className="rounded-2xl border border-white/10 bg-white/[0.035] p-5 space-y-3">
      <div className="flex items-center justify-between text-zinc-400">
        <span className="text-xs font-bold tracking-widest uppercase">{title}</span>
        {React.createElement(Icon, { className: "w-5 h-5 text-ps-blue" })}
      </div>
      <div className="text-3xl font-black text-white tabular-nums">
        {available ? value : '—'}<small className="ml-1 text-sm text-zinc-400">{available ? unit : ''}</small>
      </div>
      {!available && <p className="text-xs text-zinc-500">Not provided by the current PS5 exporter.</p>}
    </article>
  )
}

export default function GameMonitorView({ metrics, online, updatedAt }) {
  const [prefs, setPrefs] = useState(readPrefs)
  const values = metrics?.values || {}
  const samples = metrics?.labels?.ps5_temperature_celsius || []
  const cpuTemp = samples.find(item => item.sensor === 'cpu')?.value
  const socSamples = samples.filter(item => item.sensor?.startsWith('soc')).map(item => item.value)
  const socTemp = socSamples.length ? Math.max(...socSamples) : null

  const readings = useMemo(() => ({
    fps: { value: values.ps5_fps, unit: 'FPS' },
    cpuTemp: { value: cpuTemp, unit: '°C', format: v => Math.round(v) },
    socTemp: { value: socTemp, unit: '°C', format: v => Math.round(v) },
    fan: { value: values.ps5_fan_duty_ratio, unit: '%', format: v => Math.round(v * 100) },
    cpuClock: { value: values.ps5_cpu_frequency_hertz, unit: 'GHz', format: v => (v / 1e9).toFixed(2) },
    cpuUsage: { value: values.ps5_cpu_usage_ratio, unit: '%', format: v => Math.round(v * 100) },
    gpuUsage: { value: values.ps5_gpu_usage_ratio, unit: '%', format: v => Math.round(v * 100) },
    ram: { value: values.ps5_memory_used_bytes, unit: 'GB', format: v => (v / 1073741824).toFixed(1) },
  }), [values, cpuTemp, socTemp])

  const save = next => {
    setPrefs(next)
    try { localStorage.setItem('ra-game-monitor', JSON.stringify(next)) } catch (error) { console.warn('Could not save game monitor preferences:', error) }
  }

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-xs font-black tracking-[0.25em] text-ps-blue uppercase">RAYAN AFZAR · PERFORMANCE</div>
          <h1 className="mt-2 text-3xl md:text-4xl font-black text-white">Game Monitor</h1>
          <p className="mt-2 text-zinc-400">Live PS5 hardware readings and your personal display preferences.</p>
        </div>
        <div className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-bold ${online ? 'bg-emerald-500/10 text-emerald-300' : 'bg-white/5 text-zinc-400'}`}>
          {online ? <Activity className="w-4 h-4" /> : <WifiOff className="w-4 h-4" />}
          {online ? 'MONITOR CONNECTED' : 'MONITOR OFFLINE'}
        </div>
      </header>

      <section className="rounded-3xl border border-white/10 bg-white/[0.025] p-5 md:p-7 space-y-5">
        <div>
          <h2 className="text-lg font-extrabold text-white">In-app readings</h2>
          <p className="mt-1 text-sm text-zinc-500">Choose which metrics appear in this monitor page. Unavailable sensor values remain blank rather than being estimated.</p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
          {METRICS.map(item => {
            const checked = prefs.visible.includes(item.id)
            return (
              <label key={item.id} className="flex items-start gap-3 rounded-xl border border-white/10 bg-black/20 p-4 cursor-pointer hover:border-ps-blue/50">
                <input type="checkbox" className="mt-1 accent-blue-500" checked={checked} onChange={() => {
                  const visible = checked ? prefs.visible.filter(id => id !== item.id) : [...prefs.visible, item.id]
                  save({ ...prefs, visible })
                }} />
                <span><b className="block text-sm text-white">{item.label}</b><small className="text-xs text-zinc-500">{item.description}</small></span>
              </label>
            )
          })}
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-extrabold text-white">Selected telemetry</h2>
          <span className="text-xs text-zinc-500">{updatedAt ? new Date(updatedAt).toLocaleTimeString() : '—'}</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {METRICS.filter(item => prefs.visible.includes(item.id)).map(item => {
            const reading = readings[item.id]
            const available = online && reading?.value != null && Number.isFinite(Number(reading.value))
            const formatted = available ? (reading.format ? reading.format(Number(reading.value)) : Number(reading.value)) : '—'
            const Icon = item.id.toLowerCase().includes('temp') ? Thermometer : item.id === 'ram' ? MemoryStick : item.id.includes('cpu') || item.id.includes('gpu') ? Cpu : Gauge
            return <MetricCard key={item.id} title={item.label} value={formatted} unit={reading?.unit || ''} icon={Icon} available={available} />
          })}
        </div>
      </section>

      <section className="rounded-3xl border border-amber-400/20 bg-amber-400/[0.04] p-5 md:p-7 space-y-3">
        <h2 className="text-lg font-extrabold text-white">On-screen game overlay</h2>
        <p className="text-sm leading-6 text-zinc-300">The in-game overlay is a separate native PS5 feature. The current exporter supplies readings to Payload Manager, but this build does not yet include a verified system-level overlay renderer. This preference is intentionally not presented as an active switch, so it cannot mislead you.</p>
        <p className="text-xs text-amber-200/80">Overlay: not available in this build · In-app monitoring remains optional and independent.</p>
      </section>
    </div>
  )
}
