import React, { useState, useEffect, useRef } from 'react'
import { CheckCircle2, AlertTriangle, Loader2, Zap } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { cn, parsePayloadName } from '../../utils/helpers'
import { useRepository } from '../../contexts/RepositoryContext'
import PayloadName from '../ui/PayloadName'
import PayloadIcon from '../ui/PayloadIcon'
import { autoloadPhase, autoloadSequenceItems, autoloadDisplay, autoloadDelayDisplay } from '../../utils/autoloadProgress'

function useRemainingTime(sampleMs, key, running) {
  const [clock, setClock] = useState({ key, ms: sampleMs })
  if (clock.key !== key) setClock({ key, ms: sampleMs })
  const remaining = clock.key === key ? Math.min(clock.ms, sampleMs) : sampleMs
  useEffect(() => {
    if (!running) return
    let previous = performance.now(), frame, active = true
    const animate = time => {
      if (!active) return
      const delta = Math.max(0, time - previous)
      previous = time
      setClock(value => ({ key, ms: Math.max(0, Math.min(value.ms, sampleMs) - delta) }))
      frame = requestAnimationFrame(animate)
    }
    frame = requestAnimationFrame(animate)
    return () => { active = false; cancelAnimationFrame(frame) }
  }, [sampleMs, key, running])
  return remaining
}

const AutoloadOverlay = ({ status, items = [], itemsLoading = false, onCancel, onFinish, isPS5, autoReturn = false }) => {
  const { t } = useTranslation()
  const repository = useRepository()
  const metadataLoading = itemsLoading || repository?.repoData === null || repository?.loading
  const phase = autoloadPhase(status)
  const isCountdown = phase === 'waiting' || phase === 'countdown'
  const isExecuting = phase === 'executing'
  const isDone = phase === 'done'
  const entries = autoloadSequenceItems(status)
  const { entry_index: entryIndex, current, done: completed, list } = status
  const listRef = useRef(null)
  const { total, done, progress, delayMs, remainingMs } = autoloadDisplay(status, entries.filter(entry => !entry.isDelay).length)
  const displayedMs = useRemainingTime(remainingMs, phase, phase === 'countdown')
  const entryDelay = autoloadDelayDisplay(status)
  const delayRemaining = useRemainingTime(entryDelay.remainingMs, `${phase}:${status.entry_index}`, isExecuting && status.current === 'DELAY')
  const delayProgress = entryDelay.durationMs ? Math.max(0, Math.min(1, 1 - delayRemaining / entryDelay.durationMs)) : 1
  const ringProgress = isCountdown ? (delayMs ? displayedMs / delayMs : 0) : progress
  const hasIssues = status.failed > 0 || status.skipped > 0

  useEffect(() => {
    if (!autoReturn || !isDone || hasIssues) return
    const timer = setTimeout(onFinish, 3000)
    return () => clearTimeout(timer)
  }, [autoReturn, isDone, hasIssues, onFinish])

  useEffect(() => {
    const scroller = listRef.current
    if (!scroller || (phase !== 'executing' && phase !== 'done')) return
    const processedRows = scroller.querySelectorAll('[data-processed="true"]')
    const row = phase === 'done' ? scroller.lastElementChild
      : scroller.querySelector('[data-active="true"]')
        || (Number.isInteger(entryIndex) && entryIndex >= 0 ? scroller.querySelector(`[data-sequence-index="${entryIndex}"]`) : null)
        || processedRows[processedRows.length - 1]
    if (!row) return
    const containerRect = scroller.getBoundingClientRect(), rowRect = row.getBoundingClientRect()
    scroller.scrollTop += rowRect.top - containerRect.top - (scroller.clientHeight - rowRect.height) / 2
  }, [entryIndex, current, completed, phase, list, metadataLoading, items])

  const metadata = token => {
    const item = items.find(item => item.slot === token || item.path === token || item.filename === token)
    const filename = item?.filename || token
    const parsed = parsePayloadName(item?.filename || token.replace(/^repo\/(.+)@[a-f0-9]{8}$/i, '$1'))
    const repo = item?.source_url && item?.id
      ? repository?.getRepoEntry(item.source_url, item.id) || repository?.findRepoEntryById(item.id)
      : repository?.findRepoEntryByFilename(filename)
    return {
      name: repo?.name || item?.name || parsed.displayName,
      version: item?.version || repo?.version || parsed.version,
      author: repo?.author || item?.author,
      icon: repo?.icon,
      filename,
    }
  }

  return (
    <div className="fixed inset-0 z-[9999] px-5 md:px-10 py-4 overflow-y-auto custom-scrollbar bg-[radial-gradient(ellipse_at_18%_12%,rgba(76,110,210,0.16),transparent_38%),radial-gradient(ellipse_at_85%_82%,rgba(112,73,190,0.12),transparent_42%),linear-gradient(145deg,#080d18_0%,#101a2d_52%,#080d18_100%)]">
      <div className="mx-auto w-full max-w-[1400px] min-h-full flex flex-col justify-center">
        <div className={cn('grid grid-cols-1 gap-8 items-center lg:grid-cols-2', isPS5 ? 'grid-cols-[minmax(0,2fr)_minmax(0,3fr)]' : 'md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]')}>
          <div className="flex flex-col items-center space-y-6 md:space-y-8 w-full min-w-0 max-w-[560px] justify-self-center">
            <div className="text-center space-y-2">
              <h2 className="text-2xl md:text-4xl font-black tracking-tight text-white">
                {isDone ? `${t('autoload_overlay.done_title_1', 'Autoload')} ${t('autoload_overlay.done_title_2', 'Done')}`
                  : isExecuting ? t('autoload_overlay.executing', 'Executing') : t('autoload_overlay.autoloading', 'Autoloading')}
              </h2>
              <p className="text-sm md:text-base text-indigo-100/55 tracking-wide">
                {isDone ? (!hasIssues ? t('autoload_overlay.all_loaded', 'All payloads loaded') : null)
                  : isCountdown ? t('autoload_overlay.waiting', 'Waiting for manual abort...') : t('autoload_overlay.loading', 'Loading Payloads...')}
              </p>
            </div>
            {isDone ? (
              <div className={cn('w-40 h-40 md:w-64 md:h-64 rounded-full flex items-center justify-center border', hasIssues ? 'bg-amber-500/10 border-amber-500/20 text-amber-400' : 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400')}>
                {hasIssues ? <AlertTriangle className="w-20 h-20 md:w-32 md:h-32" /> : <CheckCircle2 className="w-20 h-20 md:w-32 md:h-32" />}
              </div>
            ) : (
              <section className="relative w-full max-w-[470px] overflow-hidden rounded-[32px] border border-violet-200/[0.16] bg-[radial-gradient(ellipse_at_50%_0%,rgba(139,92,246,.16),transparent_48%),linear-gradient(145deg,rgba(30,18,53,.98),rgba(8,10,26,.99))] px-6 py-7 md:px-9 md:py-9 shadow-[0_30px_100px_rgba(0,0,0,.55),inset_0_1px_0_rgba(255,255,255,.07)]">
                <div className="pointer-events-none absolute -right-20 -top-24 h-56 w-56 rounded-full bg-indigo-500/[0.12] blur-3xl" />
                <div className="pointer-events-none absolute -bottom-24 -left-16 h-48 w-48 rounded-full bg-violet-500/[0.10] blur-3xl" />
                <div className="relative flex items-center justify-between gap-3 border-b border-white/[0.08] pb-5">
                  <div className="flex items-center gap-3">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-indigo-300/20 bg-indigo-400/10">
                      <Zap className="h-4 w-4 text-indigo-300" />
                    </div>
                    <div>
                      <div className="text-[10px] font-extrabold tracking-[0.24em] text-indigo-100/45">RAYAN AFZAR / SYSTEM</div>
                      <div className="mt-1 text-sm font-bold tracking-wide text-white">MISSION CONTROL</div>
                    </div>
                  </div>
                  <div className="inline-flex items-center gap-2 rounded-full border border-indigo-300/15 bg-indigo-300/[0.07] px-3 py-1.5">
                    <span className="h-1.5 w-1.5 rounded-full bg-indigo-300 shadow-[0_0_10px_rgba(129,158,255,0.9)] animate-pulse" />
                    <span className="text-[9px] font-black tracking-[0.2em] text-indigo-100/75">{isCountdown ? 'STANDBY' : 'IN PROGRESS'}</span>
                  </div>
                </div>
                <div className="relative py-7 md:py-9 text-center">
                  <div className="text-[10px] md:text-xs font-black tracking-[0.34em] text-violet-100/55">
                    {isCountdown ? 'SEQUENCE STARTS IN' : 'SEQUENCE COMPLETION'}
                  </div>
                  <div className="relative mx-auto mt-5 flex aspect-square w-[min(70vw,290px)] md:w-[320px] items-center justify-center">
                    <div className="absolute inset-0 rounded-full bg-violet-500/[0.09] blur-2xl" />
                    <svg className="absolute inset-0 h-full w-full -rotate-90" viewBox="0 0 220 220" aria-hidden="true">
                      <circle cx="110" cy="110" r="96" fill="none" stroke="rgba(210,190,255,.09)" strokeWidth="5" />
                      <circle cx="110" cy="110" r="96" fill="none" stroke="url(#ra-autoload-ring)" strokeWidth="5" strokeLinecap="round" strokeDasharray={2 * Math.PI * 96} strokeDashoffset={(2 * Math.PI * 96) * (1 - Math.max(0, Math.min(1, ringProgress)))} className="transition-[stroke-dashoffset] duration-300 ease-out" />
                      <defs><linearGradient id="ra-autoload-ring" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stopColor="#e879f9" /><stop offset="52%" stopColor="#8b5cf6" /><stop offset="100%" stopColor="#60a5fa" /></linearGradient></defs>
                    </svg>
                    <div className="absolute inset-[13px] rounded-full border border-violet-200/[0.08] bg-[radial-gradient(circle_at_50%_35%,rgba(139,92,246,.16),rgba(8,10,25,.94)_68%)] shadow-[inset_0_2px_24px_rgba(0,0,0,.4),0_0_45px_rgba(139,92,246,.12)]" />
                    <div className="relative z-10 flex flex-col items-center">
                      <span className="mb-2 text-[9px] font-black tracking-[0.3em] text-violet-200/50">RAYAN AFZAR</span>
                      <span className="font-mono text-[5.5rem] md:text-[6.5rem] font-black leading-none tracking-[-0.09em] tabular-nums text-white drop-shadow-[0_0_28px_rgba(192,132,252,.25)]">
                        {isCountdown ? String(Math.ceil(displayedMs / 1000)).padStart(2, '0') : String(Math.round(progress * 100)).padStart(2, '0')}
                      </span>
                      <span className="mt-1 text-xs font-black tracking-[0.3em] text-fuchsia-200">{isCountdown ? 'SECONDS' : 'PERCENT'}</span>
                    </div>
                  </div>
                  <div className="mt-5 flex items-center justify-center gap-2 text-[10px] font-bold tracking-[0.16em] text-violet-100/45">
                    <span className="h-px w-8 bg-violet-300/25" />
                    {isCountdown ? 'SYSTEM READY · AWAITING SEQUENCE' : `${done} OF ${total} PAYLOADS PROCESSED`}
                    <span className="h-px w-8 bg-violet-300/25" />
                  </div>
                </div>
                <div className="relative">
                  <div className="mb-2 flex items-center justify-between text-[9px] font-bold tracking-[0.2em] text-slate-500">
                    <span>PROGRESS</span>
                    <span className="font-mono text-indigo-200/80 tabular-nums">{Math.round(Math.max(0, Math.min(1, ringProgress)) * 100)}%</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.07]">
                    <div className="h-full rounded-full bg-gradient-to-r from-indigo-400 via-blue-400 to-violet-400 shadow-[0_0_16px_rgba(102,140,255,0.45)] transition-[width] duration-300 ease-out" style={{ width: `${Math.max(0, Math.min(1, ringProgress)) * 100}%` }} />
                  </div>
                  <div className="mt-4 flex items-center justify-between text-[9px] font-semibold tracking-[0.16em] text-slate-500">
                    <span>SECURE TRANSFER</span>
                    <span className="text-indigo-200/65">LIVE STATUS</span>
                  </div>
                </div>
              </section>
            )}
            {isDone && hasIssues && (
              <div className="flex flex-wrap justify-center gap-3 text-sm">
                <span className="text-emerald-400">{t('autoload_overlay.success', 'Success')}: {status.successful || 0}</span>
                {status.failed > 0 && <span className="text-red-400">{t('autoload_overlay.failed', 'Failed')}: {status.failed}</span>}
                {status.skipped > 0 && <span className="text-zinc-400">{t('autoload_overlay.skipped', 'Skipped')}: {status.skipped}</span>}
              </div>
            )}
            <button onClick={isDone ? onFinish : onCancel} autoFocus={!isDone}
              className={cn('w-full py-4 md:py-5 px-4 rounded-2xl text-lg md:text-xl font-extrabold border transition-all shadow-[0_10px_35px_rgba(0,0,0,0.22)]', isDone ? 'bg-gradient-to-r from-indigo-400 to-violet-500 border-indigo-300/50 text-[#03111d] hover:brightness-110' : 'bg-white/[0.04] border-white/10 text-white hover:bg-red-500/15 hover:border-red-400/50 hover:text-red-200')}>
              {isDone ? t('autoload_overlay.return_btn', 'Return to Dashboard') : t('autoload_overlay.abort_btn', 'Abort Autoload')}
            </button>
          </div>

          <div className="min-w-0 w-full rounded-[28px] border border-violet-200/[0.14] bg-[linear-gradient(145deg,rgba(27,17,48,.9),rgba(9,12,30,.94))] px-4 md:px-5 py-4 shadow-[0_24px_80px_rgba(0,0,0,0.32),inset_0_1px_0_rgba(255,255,255,0.04)] backdrop-blur-2xl">
            <div className="flex items-center justify-between mb-4 space-x-3">
              <h3 className="text-lg md:text-xl font-bold text-white">{t('autoload_overlay.payload_list', 'Payload List')}</h3>
              <span className="rounded-full border border-indigo-300/15 bg-indigo-300/[0.08] px-3.5 py-1.5 text-indigo-100 font-bold text-xs tabular-nums shadow-[0_0_20px_rgba(102,140,255,0.09)]">{done} / {total}</span>
            </div>
            <div ref={listRef} className={cn('space-y-2.5 overflow-y-auto custom-scrollbar pr-1', isPS5 ? 'h-[calc(100vh-88px)]' : 'h-[360px] md:h-[calc(100vh-88px)]')}>
              {entries.map(entry => {
                const { token, index, isDelay, active, processed, failed, skipped } = entry
                const outcomeLabel = failed ? t('autoload_overlay.failed', 'Failed') : skipped ? t('autoload_overlay.skipped', 'Skipped') : null
                if (isDelay) {
                  const fill = processed ? 1 : active ? delayProgress : 0
                  return <div key={`${index}:${token}`} data-active={active} data-processed={processed} data-sequence-index={index} data-delay-index={index}
                    className={cn('relative px-3 py-2.5 min-h-[44px] rounded-xl border overflow-hidden', active ? 'border-indigo-300/35 bg-indigo-300/[0.06] shadow-[0_0_22px_rgba(102,140,255,0.08)]' : 'border-white/[0.06] bg-white/[0.025]')}>
                    <div data-delay-fill className={cn('absolute inset-y-0 left-0 pointer-events-none', processed ? 'bg-gradient-to-r from-emerald-400/15 to-emerald-300/5' : 'bg-gradient-to-r from-indigo-400/20 via-violet-400/10 to-transparent')} style={{ width: `${fill * 100}%` }} />
                    <div className="relative flex items-center justify-between space-x-3 text-sm">
                      <div className="flex items-center space-x-2.5 min-w-0">
                        <span className="text-zinc-600 text-xs tabular-nums">{index + 1}</span>
                        <Zap className={cn('w-4 h-4 shrink-0', active ? 'text-indigo-400' : 'text-zinc-500')} />
                        <span className={cn('font-medium truncate', active ? 'text-white' : 'text-zinc-400')}>{t('autoload.delay_item', 'Delay ({{seconds}}s)', { seconds: entry.durationMs / 1000 })}</span>
                      </div>
                      {active ? <span className="text-indigo-400 tabular-nums shrink-0">{(Math.ceil(delayRemaining / 100) / 10).toFixed(1)}s</span>
                        : processed ? <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" /> : null}
                    </div>
                  </div>
                }
                const meta = metadata(token)
                return <div key={`${index}:${token}`} data-active={active} data-processed={processed} data-sequence-index={index} data-payload-index={index}
                  className={cn('relative pl-4 pr-3 py-2.5 rounded-ps-xl border border-l-4 min-h-[72px] md:min-h-[88px] flex items-center justify-between space-x-3',
                    active ? 'bg-gradient-to-r from-indigo-400/[0.12] to-violet-500/[0.04] border-indigo-300/55 shadow-[0_0_26px_rgba(102,140,255,0.09)]' : failed ? 'bg-red-500/10 border-red-400/40' : skipped ? 'bg-white/[0.02] border-white/10' : processed ? 'bg-gradient-to-r from-emerald-400/[0.12] to-emerald-300/[0.03] border-emerald-400/40' : 'bg-white/[0.025] border-white/[0.06]')}>
                  <div className="flex items-center space-x-3.5 min-w-0 flex-1">
                    <div className="relative shrink-0">
                      {metadataLoading && !meta.icon
                        ? <div data-icon-pending className="w-11 h-11 md:w-16 md:h-16 rounded-2xl border border-white/10 bg-white/5" />
                        : <PayloadIcon icon={meta.icon} name={meta.filename.split('/').pop()} className="w-11 h-11 md:w-16 md:h-16 text-xl" />}
                      <span className={cn('absolute -top-1.5 -left-1.5 w-5 h-5 rounded-full border border-black/60 flex items-center justify-center text-[10px] font-bold text-white', processed && !failed && !skipped ? 'bg-emerald-500' : 'bg-indigo-500')}>{index + 1}</span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <PayloadName path={meta.filename} displayName={meta.name} version={meta.version}
                        className="text-white text-xl md:text-3xl leading-snug" versionClassName="text-xs md:text-sm px-2 py-1" />
                      {meta.author && <div className="text-xs md:text-sm text-zinc-500 truncate mt-1">{meta.author}</div>}
                    </div>
                  </div>
                  <div className="shrink-0 flex flex-col items-end space-y-1">
                    {active ? <Loader2 className="w-5 h-5 animate-spin text-indigo-400" /> : failed || skipped ? <AlertTriangle className={cn('w-5 h-5', failed ? 'text-red-400' : 'text-zinc-400')} />
                      : processed ? <CheckCircle2 className="w-7 h-7 text-emerald-400" /> : <div className="w-4 h-4 rounded-full border border-white/10" />}
                    {processed && outcomeLabel && <span className={cn('text-[10px] md:text-xs font-medium', failed ? 'text-red-400' : 'text-zinc-400')}>{outcomeLabel}</span>}
                  </div>
                </div>
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default AutoloadOverlay
