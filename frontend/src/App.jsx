import { createRequestScope } from './utils/requestScope'
import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react'
import {
  Settings,
  Cpu,
  LayoutDashboard,
  Database,
  RefreshCw,
  Globe,
  Package,
  Menu,
  Terminal,
  X,
  Star,
  Trash2,
  Wifi,
  Activity,
  ShieldCheck,
  Gauge
} from 'lucide-react'
import { useTranslation } from 'react-i18next'

import './App.css'
import { apiFetch, mutationFetch, saveConfigOnExit } from './utils/mutationRequest'

// Contexts
import { useRepository } from './contexts/RepositoryContext'

// Utilities
import { cn, isPS5, isSystemPayload, parsePayloadName, formatSourceTag } from './utils/helpers'
import { slug, compareVersions } from './utils/versions'
import { resolveSourceDisplayName, isOfficialSource } from './utils/payloadStatus'

// UI Components
import Toast from './components/ui/Toast'
import Modal from './components/ui/Modal'
import NavButton from './components/ui/NavButton'
import PayloadButton from './components/ui/PayloadButton'
import PayloadIcon from './components/ui/PayloadIcon'
import PayloadName from './components/ui/PayloadName'
import LogoIcon from './components/ui/LogoIcon'
import ErrorBoundary from './components/ui/ErrorBoundary'

// Views
import StorageHub from './components/views/StorageHub'
import AutoloadView from './components/views/AutoloadView'
import SettingsView from './components/views/SettingsView'
import AutoloadOverlay from './components/views/AutoloadOverlay'
import MoveFromUsbView from './components/views/MoveFromUsbView'
import LogViewer from './components/views/LogViewer'
import ManageSourcesView from './components/views/ManageSourcesView'
import ActiveProcessesView from './components/views/ActiveProcessesView'
import GameMonitorView from './components/views/GameMonitorView'
import { useHistoryNavigation, getRouteFromHash } from './hooks/useHistoryNavigation'

let toastSeq = 0
const CURRENT_MANAGER_VERSION = '0.8.6'
const OFFICIAL_MANAGER_SOURCE = 'https://raw.githubusercontent.com/RaminEisapoor/RayanAfzar-PS5-Payload-Manager/main/catalog/payloads_v2.json'

function App() {
  const { t } = useTranslation();
  const { getRepoEntry, findRepoEntryById, fetchRemote, clearCache, sources, error: repositoryError } = useRepository()
  const [isInternetOnline, setIsInternetOnline] = useState(() => typeof navigator === 'undefined' || navigator.onLine !== false)
  // Retry the official catalog when connectivity returns; update cards are hidden offline.
  useEffect(() => {
    const refreshWhenOnline = () => {
      const online = typeof navigator === 'undefined' || navigator.onLine !== false
      setIsInternetOnline(online)
      if (online) fetchRemote(false)
    }
    const markOffline = () => setIsInternetOnline(false)
    window.addEventListener('online', refreshWhenOnline)
    window.addEventListener('offline', markOffline)
    const timer = setInterval(refreshWhenOnline, 300000)
    return () => {
      window.removeEventListener('online', refreshWhenOnline)
      window.removeEventListener('offline', markOffline)
      clearInterval(timer)
    }
  }, [fetchRemote])

  const [items, setItems] = useState([])
  const [selfUpdate, setSelfUpdate] = useState(null)
  const [usbPayloads, setUsbPayloads] = useState([])
  const [uploadConflictModal, setUploadConflictModal] = useState({ show: false, file: null, folderName: '' })
  const [conflictPrompt, setConflictPrompt] = useState(null)
  const [externalLinkUrl, setExternalLinkUrl] = useState(null)
  const [installingPayloadId, setInstallingPayloadId] = useState(null)
  const [view, setView] = useState(() => {
    if (typeof window !== 'undefined' && window.location?.hash) {
      const route = getRouteFromHash(window.location.hash)
      if (route.type === 'payload') return 'storage'
      if (route.type === 'move_from_usb' && !route.path) return 'storage'
      return route.type || 'dashboard'
    }
    return 'dashboard'
  })
  const [isFavoriteEditMode, setIsFavoriteEditMode] = useState(false)
  const [isManageMode, setIsManageMode] = useState(false)
  const [selectedPayload, setSelectedPayload] = useState(() => {
    if (typeof window !== 'undefined' && window.location?.hash) {
      const route = getRouteFromHash(window.location.hash)
      if (route.type === 'payload' && route.filename) {
        return { filename: route.filename, srcId: route.srcId }
      }
    }
    return null
  })
  const [autoloadDelayModal, setAutoloadDelayModal] = useState(false)
  const mainRef = useRef(null)

  useEffect(() => {
    if (mainRef.current) {
      mainRef.current.scrollTop = 0
    }
    window.scrollTo(0, 0)
  }, [view])

  const [sidebarExpanded, setSidebarExpanded] = useState(() => {
    const saved = localStorage.getItem('sidebarExpanded')
    return saved !== null ? JSON.parse(saved) : true
  })

  useEffect(() => {
    localStorage.setItem('sidebarExpanded', JSON.stringify(sidebarExpanded))
  }, [sidebarExpanded])
  const [autoloadStatus, setAutoloadStatus] = useState(null)
  const [autoloadStatusReady, setAutoloadStatusReady] = useState(false)
  const [logs, setLogs] = useState([])
  const [payloads, setPayloads] = useState([])
  const [config, setConfig] = useState({})
  const [ip, setIp] = useState('0.0.0.0')
  const [loading, setLoading] = useState(false)
  const [activeLoadingPayload, setActiveLoadingPayload] = useState(null)
  const [launchHistory, setLaunchHistory] = useState([])
  const [toasts, setToasts] = useState([])
  const [loadingPayloads, setLoadingPayloads] = useState(true)
  const [downloadModal, setDownloadModal] = useState({ show: false, name: '', progress: 0 })
  const [confirmModal, setConfirmModal] = useState({ show: false, title: '', message: '', onConfirm: null })
  const [moveFromUsbPath, setMoveFromUsbPath] = useState(() => {
    if (typeof window !== 'undefined' && window.location?.hash) {
      const route = getRouteFromHash(window.location.hash)
      if (route.type === 'move_from_usb') {
        return route.path || null
      }
    }
    return null
  })
  const [storageScrollTarget, setStorageScrollTarget] = useState(null)
  const [showLogs, setShowLogs] = useState(false)
  const payloadMeta = useMemo(() => ({}), [])

  const { navigate, handleSelectPayload, handleClosePayload } = useHistoryNavigation({
    view,
    setView,
    confirmModal,
    setConfirmModal,
    downloadModal,
    setDownloadModal,
    showLogs,
    setShowLogs,
    isManageMode,
    setIsManageMode,
    isFavoriteEditMode,
    setIsFavoriteEditMode,
    selectedPayload,
    setSelectedPayload,
    moveFromUsbPath,
    setMoveFromUsbPath,
    delayModal: autoloadDelayModal,
    setDelayModal: setAutoloadDelayModal,
    uploadConflictModal,
    setUploadConflictModal,
    conflictPrompt,
    setConflictPrompt,
    externalLinkUrl,
    setExternalLinkUrl,
  })
  const [favoritePayloads, setFavoritePayloads] = useState(() => {
    try {
      const parsed = JSON.parse(localStorage.getItem('favoritePayloads') || '[]')
      return Array.isArray(parsed) ? parsed.filter(p => typeof p === 'string') : []
    } catch { return [] }
  })
  const favoritesRef = useRef(favoritePayloads)
  const favoritesRevisionRef = useRef(0)
  const replaceFavorites = useCallback(next => {
    favoritesRef.current = next
    setFavoritePayloads(next)
  }, [])
  const favoritesTimerRef = useRef(null)
  const pendingFavoritesRef = useRef(null)

  const favoritesInFlightRef = useRef(false)
  const favoritesExitKeyRef = useRef(null)
  const savePendingFavorites = useCallback(async () => {
    if (favoritesInFlightRef.current) return
    favoritesInFlightRef.current = true
    try {
      while (pendingFavoritesRef.current !== null) {
        const submitted = pendingFavoritesRef.current
        let success = false
        try {
          const response = await mutationFetch('/set_config', {
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ FAVORITES: submitted.join(',') }), keepalive: true,
          })
          success = response.ok
        } catch (err) { console.warn('Failed to save favorites to backend:', err) }
        if (pendingFavoritesRef.current === submitted) {
          if (success) pendingFavoritesRef.current = null
          break
        }
      }
    } finally { favoritesInFlightRef.current = false }
  }, [])
  const persistFavorites = useCallback((newFavs) => {
    pendingFavoritesRef.current = newFavs
    favoritesExitKeyRef.current = null
    try { localStorage.setItem('favoritePayloads', JSON.stringify(newFavs)) } catch { /* storage may be unavailable */ }
    clearTimeout(favoritesTimerRef.current)
    favoritesTimerRef.current = setTimeout(savePendingFavorites, 250)
  }, [savePendingFavorites])

  useEffect(() => {
    const handleBeforeUnload = () => {
      if (pendingFavoritesRef.current !== null) {
        clearTimeout(favoritesTimerRef.current)
        const body = JSON.stringify({ FAVORITES: pendingFavoritesRef.current.join(',') })
        favoritesTimerRef.current = null
        if (body !== favoritesExitKeyRef.current) {
          saveConfigOnExit(body)
          favoritesExitKeyRef.current = body
        }
      }
    }
    window.addEventListener('beforeunload', handleBeforeUnload)
    window.addEventListener('pagehide', handleBeforeUnload)
    return () => {
      handleBeforeUnload()
      window.removeEventListener('beforeunload', handleBeforeUnload)
      window.removeEventListener('pagehide', handleBeforeUnload)
    }
  }, [])

  const toggleFavorite = (path) => {
    const prev = favoritesRef.current
    const next = prev.includes(path) ? prev.filter(p => p !== path) : [...prev, path]
    favoritesRevisionRef.current++
    replaceFavorites(next)
    persistFavorites(next)
  }
  const moveFavorite = (path, direction) => {
    const prev = favoritesRef.current, idx = prev.indexOf(path), target = idx + direction
    if (idx < 0 || target < 0 || target >= prev.length) return
    const next = [...prev]
    ;[next[idx], next[target]] = [next[target], next[idx]]
    favoritesRevisionRef.current++
    replaceFavorites(next)
    persistFavorites(next)
  }

  useEffect(() => {
    if (!showLogs) return
    const eventSource = new EventSource('/events')
    eventSource.onmessage = (e) => {
      setLogs(prev => [...prev, e.data].slice(-200))
    }
    eventSource.addEventListener('gap', eventSource.onmessage)
    return () => eventSource.close()
  }, [showLogs])
  const [isOffline, setIsOffline] = useState(false)
  const [systemMetrics, setSystemMetrics] = useState(null)
  const [metricsUpdatedAt, setMetricsUpdatedAt] = useState(null)
  const [metricsOnline, setMetricsOnline] = useState(false)
  const [runningProcesses, setRunningProcesses] = useState([])
  const [overlayBusy, setOverlayBusy] = useState(false)
  const [fanTargetSelection, setFanTargetSelection] = useState('80')

  useEffect(() => {
    let active = true
    const readMetrics = async () => {
      if (!ip || ip === '0.0.0.0' || isOffline) {
        if (active) { setMetricsOnline(false); setSystemMetrics(null) }
        return
      }
      try {
        const response = await fetch('http://' + ip + ':9100/metrics', { cache: 'no-store' })
        if (!response.ok) throw new Error('Telemetry unavailable')
        const raw = await response.text()
        const values = {}, labels = {}
        raw.split(/\r?\n/).forEach(line => {
          if (!line || line[0] === '#') return
          const match = line.match(/^([a-zA-Z0-9_]+)(?:\{([^}]*)\})?\s+([-+0-9.eE]+)$/)
          if (!match) return
          const name = match[1], labelText = match[2] || '', value = Number(match[3]), parsed = {}
          labelText.replace(/([a-zA-Z0-9_]+)="((?:\\\\.|[^"])*)"/g, (_, key, val) => { parsed[key] = val })
          if (!labels[name]) labels[name] = []
          labels[name].push({ ...parsed, value })
          if (!labelText) values[name] = value
        })
        if (active) { setSystemMetrics({ values, labels }); setMetricsUpdatedAt(Date.now()); setMetricsOnline(true) }
      } catch { if (active) setMetricsOnline(false) }
    }
    // Never let a rejected telemetry request escape the effect as an
    // unhandled promise rejection (older PS5 browser runtimes are less forgiving).
    void readMetrics().catch(() => {})
    const timer = setInterval(() => { void readMetrics().catch(() => {}) }, 2000)
    return () => { active = false; clearInterval(timer) }
  }, [ip, isOffline])


  const api = useCallback(async (endpoint, options = {}) => {
    try {
      const response = await (options.method === 'POST' ? mutationFetch(endpoint, options) : apiFetch(endpoint, options))
      if (!response.ok) return null
      if (options.method === 'POST') return response.text()
      try {
        const text = await response.text()
        if (text.toLowerCase().includes('<!doctype')) return null
        return JSON.parse(text)
      } catch { return null }
    } catch { return null }
  }, [])

  const showConfirm = (title, message, onConfirm) => {
    setConfirmModal({
      show: true,
      title,
      message,
      onConfirm: () => {
        setConfirmModal({ show: false })
        onConfirm()
      }
    })
  }

  const addToast = useCallback((message, type = 'success') => {
    toastSeq += 1
    const id = `${Date.now()}-${toastSeq}`
    setToasts(prev => [...prev, { id, message, type }])
  }, [])

  const removeToast = (id) => {
    setToasts(prev => prev.filter(t => t.id !== id))
  }

  const dashboardItems = useMemo(() => {
    const list = items
      .filter((it) => it && it.slot && !isSystemPayload(it.filename) && !isSystemPayload(it.name) && it.id !== 'pldmgr')
      .map((it) => ({
        key: it.slot,
        slot: it.slot,
        path: it.path,
        kind: it.kind,
        filename: it.filename,
        id: it.id,
        source_url: it.source_url,
        source_name: it.source_name,
        name: it.name,
        version: it.version,
        isUsb: false,
      }))

    const idCounts = {}
    for (const it of list) {
      if (it.kind === 'repo' && it.id) {
        idCounts[it.id] = (idCounts[it.id] || 0) + 1
      }
    }
    for (const it of list) {
      it.hasDuplicateId = Boolean(it.id && idCounts[it.id] > 1)
    }

    for (const usbPath of usbPayloads) {
      const fn = typeof usbPath === 'string' ? usbPath.split('/').pop() : ''
      list.push({
        key: usbPath,
        slot: null,
        path: usbPath,
        kind: 'usb',
        filename: fn,
        name: fn,
        id: null,
        isUsb: true,
      })
    }

    return list
  }, [items, usbPayloads])

  const overlayRunning = runningProcesses.some((process) => process?.name === "PrefBar.elf")

  const managerUpdateEntry = useMemo(() => {
    if (!isInternetOnline || repositoryError) return null
    const entry = findRepoEntryById('pldmgr', OFFICIAL_MANAGER_SOURCE)
    if (!entry || !entry.version || compareVersions(entry.version, CURRENT_MANAGER_VERSION) <= 0) return null
    return entry
  }, [findRepoEntryById, repositoryError, isInternetOnline])

  const payloadRetryRef = useRef(null)
  const appAliveRef = useRef(false)
  const refreshPayloads = useCallback(async function retryPayloads(retryCount = 0) {
    setLoadingPayloads(true)
    const data = await api('/list_payloads')
    if (!appAliveRef.current) return
    if (data?.items || data?.payloads) {
      // Bundled support ELFs are internal implementation details, not user-installed payloads.
      // Keep them staged for internal features, but omit them from the visible inventory.
      const allItems = data.items || []
      const hiddenBundledPaths = new Set(allItems.filter(item => item?.origin === 'bundled').map(item => item.path).filter(Boolean))
      const rawItems = allItems.filter(item => item?.origin !== 'bundled')
      setItems(rawItems)
      setSelfUpdate(data.self || null)

      const rawUsb = data.usb || (data.payloads ? data.payloads.filter(p => p.startsWith('/mnt/usb')) : [])
      setUsbPayloads(rawUsb)

      const visiblePayloadPaths = (data.payloads || []).filter(path => !hiddenBundledPaths.has(path))
      const sorted = [...visiblePayloadPaths].sort((a, b) => {
        const aIsUsb = a.startsWith('/mnt/usb')
        const bIsUsb = b.startsWith('/mnt/usb')
        if (aIsUsb && !bIsUsb) return 1
        if (!aIsUsb && bIsUsb) return -1
        return a.localeCompare(b)
      })
      setPayloads(sorted)

      // Handle legacy_paths migration for favorites
      if (data.legacy_paths && typeof data.legacy_paths === 'object') {
        const lMap = data.legacy_paths
        const prev = favoritesRef.current
        const mapped = prev.map(fav => typeof lMap[fav] === 'string' ? lMap[fav] :
          typeof lMap[fav.split('/').pop()] === 'string' ? lMap[fav.split('/').pop()] : fav)
        if (mapped.some((fav, i) => fav !== prev[i])) {
          favoritesRevisionRef.current++
          replaceFavorites(mapped)
          persistFavorites(mapped)
        }
      }

      setLoadingPayloads(false)
    } else if (retryCount < 5) {
      clearTimeout(payloadRetryRef.current)
      payloadRetryRef.current = setTimeout(() => retryPayloads(retryCount + 1), 1000)
    } else {
      setItems([])
      setUsbPayloads([])
      setPayloads([])
      setLoadingPayloads(false)
    }
  }, [api, persistFavorites, replaceFavorites])

  const refreshHistory = useCallback(async () => {
    const data = await api('/history_list')
    if (appAliveRef.current && data?.history) {
      setLaunchHistory(data.history)
    }
  }, [api])

  // Keep the integrated service controls in sync with the PS5 process table.
  useEffect(() => {
    let active = true
    const poll = async () => {
      try {
        const data = await api('/processes_list')
        if (!active) return
        if (Array.isArray(data?.processes)) setRunningProcesses(data.processes)
      } catch {
        // Process telemetry is optional; the main dashboard must stay usable
        // if this endpoint is unavailable or the console browser rejects it.
      }
    }
    void poll().catch(() => {})
    const timer = setInterval(() => { void poll().catch(() => {}) }, 3000)
    return () => { active = false; clearInterval(timer) }
  }, [api])

  const refreshConfig = useCallback(async () => {
    const revision = favoritesRevisionRef.current
    const data = await api('/get_config')
    if (!appAliveRef.current) return
    if (data) {
      setConfig(data)
      if (revision !== favoritesRevisionRef.current || pendingFavoritesRef.current !== null) return
      if (data.FAVORITES_INITIALIZED === true && typeof data.FAVORITES === 'string') {
        const backendFavs = data.FAVORITES ? data.FAVORITES.split(',').filter(Boolean) : []
        replaceFavorites(backendFavs)
        try {
          localStorage.setItem('favoritePayloads', JSON.stringify(backendFavs))
        } catch {
          /* ignore storage errors */
        }
      } else if (data.FAVORITES_INITIALIZED === false) {
        try {
          const local = JSON.parse(localStorage.getItem('favoritePayloads') || '[]')
          if (Array.isArray(local) && local.length > 0) {
            persistFavorites(local)
          }
        } catch {
          /* ignore storage errors */
        }
      }
    }
  }, [api, persistFavorites, replaceFavorites])

  const handleAbort = async () => {
    await mutationFetch('/abort').catch(() => { })
    setAutoloadStatus(prev => prev ? { ...prev, remaining: -1 } : null)
    addToast(t("app.toasts.sequence_aborted", "Sequence Aborted"), "error")
  }

  const handleFinish = useCallback(async () => {
    await mutationFetch('/autoload_clear').catch(() => { })
    setAutoloadStatus(null)
    navigate('dashboard')
  }, [navigate])

  const loadPayload = async (slotOrPath, presentation = {}) => {
    if (typeof slotOrPath !== 'string' || !slotOrPath) {
      addToast(t("app.toasts.launch_failed", "Launch failed"), "error")
      return
    }
    const name = presentation.name || slotOrPath.split('/').pop().replace(/\.(elf|bin)$/i, '').replace(/_/g, ' ')
    setLoading(true)
    setActiveLoadingPayload({ ...presentation, key: slotOrPath, name, path: presentation.path || slotOrPath })
    try {
      const safeParam = encodeURI(slotOrPath)
      const res = await mutationFetch(`/loadpayload:${safeParam}`)
      if (!res.ok) throw new Error(`${t("app.toasts.launch_failed", "Launch failed")} (${res.status})`)
      addToast(t("app.toasts.payload_launched", "{{name}} launched", { name }))
      refreshHistory()
    } catch (e) {
      addToast(e.message || t("app.toasts.launch_failed", "Launch failed"), "error")
    }
    setTimeout(() => {
      setLoading(false)
      setActiveLoadingPayload(null)
    }, 1500)
  }

  const handleDelete = (slotOrFilename, customName) => {
    if (!slotOrFilename) return
    const name = customName || slotOrFilename
    showConfirm(
      t("app.modals.delete_payload.title", "Delete Payload"),
      t("app.modals.delete_payload.message", "Are you sure you want to remove {{fileName}}?", { fileName: name }),
      async () => {
        const res = await mutationFetch(`/manage:delete?slot=${encodeURIComponent(slotOrFilename)}`)
        if (!res.ok) {
          addToast(`Delete failed (${res.status})`, 'error')
          return
        }
        refreshPayloads()
        addToast(t("app.toasts.payload_removed", "{{fileName}} removed", { fileName: name }))
      }
    )
  }

  const handleUpload = async (e) => {
    const input = e.target
    const file = input.files?.[0]
    input.value = ''
    if (!file) return

    const ext = file.name.split('.').pop().toLowerCase()
    if (ext !== 'elf' && ext !== 'bin') {
      addToast(
        t("app.toasts.unsupported_file", "Unsupported file type. Only .elf and .bin files are allowed."),
        "error"
      )
      return
    }

    try {
      const res = await apiFetch(`/manage:check?filename=${encodeURIComponent(file.name)}`)
      const data = await res.json()
      if (data?.existing || data?.file_exists || data?.folder_exists) {
        setUploadConflictModal({
          show: true,
          file,
          folderName: data.key || data.folder_name || file.name,
        })
      } else {
        performUpload(file, 'new')
      }
    } catch {
      performUpload(file, 'new')
    }
  }

  const performUpload = async (file, mode = 'new') => {
    setUploadConflictModal({ show: false, file: null, folderName: '' })
    setDownloadModal({ show: true, name: file.name, progress: 20 })
    try {
      const res = await mutationFetch(
        `/manage:upload?filename=${encodeURIComponent(file.name)}&mode=${encodeURIComponent(mode)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/octet-stream' },
          body: file,
        }
      )
      if (!res.ok) throw new Error(`${t("app.toasts.upload_failed", "Upload failed")} (${res.status})`)
      setDownloadModal((prev) => ({ ...prev, progress: 100 }))
      if (/^(pldmgr|payload[-_ ]?manager)(?:[._-].*)?\\.(elf|bin)$/i.test(file.name)) {
        addToast(t("app.toasts.self_update_downloaded", "Manager update staged — it will apply on the next start"))
      } else {
        addToast(t("app.toasts.payload_uploaded", "{{fileName}} uploaded", { fileName: file.name }))
      }
      refreshPayloads()
    } catch (e) {
      addToast(e.message || t("app.toasts.upload_failed", "Upload failed"), "error")
    }
    setTimeout(() => setDownloadModal({ show: false }), 800)
  }


  const handleOverlayToggle = async () => {
    if (overlayBusy) return
    setOverlayBusy(true)
    try {
      const response = await mutationFetch('/overlay_control?enabled=' + (overlayRunning ? '0' : '1'))
      const result = await response.json().catch(() => null)
      if (!response.ok || !result?.ok) throw new Error(result?.message || "Overlay control failed")
      addToast(overlayRunning
        ? t("app.overlay.stopped", "نمایشگر داخل بازی خاموش شد")
        : t("app.overlay.started", "درخواست روشن‌کردن نمایشگر ارسال شد"))
      const processes = await api('/processes_list')
      if (Array.isArray(processes?.processes)) setRunningProcesses(processes.processes)
    } catch (error) {
      addToast(error.message || t("app.overlay.failed", "کنترل نمایشگر ناموفق بود"), "error")
    } finally {
      setOverlayBusy(false)
    }
  }

  const handleInstall = async (p, sourceId, repoUrl, options = {}) => {
    performInstall(p, sourceId, repoUrl, options)
  }

  const performInstall = async (p, sourceId, repoUrl, options = {}) => {
    setConfirmModal({ show: false })
    const displayName = p.name || p.filename
    const payloadId = p.id || slug(p.name || p.filename)
    setInstallingPayloadId(payloadId)
    setDownloadModal({ show: true, name: displayName, progress: 10 })
    try {
      setDownloadModal((prev) => ({ ...prev, progress: 30 }))
      let url = `/repository_install?id=${encodeURIComponent(payloadId)}`
      if (repoUrl) url += `&source_url=${encodeURIComponent(repoUrl)}`
      if (options.mode) url += `&mode=${encodeURIComponent(options.mode)}`
      if (options.replaceSlot) url += `&replace_slot=${encodeURIComponent(options.replaceSlot)}`

      const res = await mutationFetch(url)
      setDownloadModal((prev) => ({ ...prev, progress: 80 }))

      const data = await res.json().catch(() => null)
      if (res.ok && data?.ok) {
        setDownloadModal((prev) => ({ ...prev, progress: 100 }))
        addToast(
          data.self_update ? t("app.toasts.self_update_downloaded", "Update downloaded — applies on next start") : t("app.toasts.payload_installed", "{{fileName}} installed", {
            fileName: displayName,
          })
        )
        await refreshPayloads()
        if (data.refreshed) {
          fetchRemote(true)
        }
      } else if (data?.conflict) {
        setDownloadModal({ show: false, name: '', progress: 0 })
        const conflict = data.conflict
        const thisRepoName = resolveSourceDisplayName({ source_url: repoUrl }, sources)
        setConfirmModal({
          show: true,
          title: t("storage_hub.conflict_title", "Payload Conflict"),
          message: t(
            "storage_hub.conflict_message",
            "\"{{name}}\" is already installed from {{otherSource}} ({{version}}). Install from {{thisSource}} too?",
            {
              name: displayName,
              otherSource: resolveSourceDisplayName(conflict, sources),
              version: conflict.version || "",
              thisSource: thisRepoName,
            }
          ),
          onConfirm: () =>
            performInstall(p, sourceId, repoUrl, {
              mode: 'replace',
              replaceSlot: conflict.slot,
            }),
        })
        return
      } else {
        throw new Error(data?.message || t("app.toasts.install_failed", "Installation failed"))
      }
    } catch (e) {
      addToast(e.message || t("app.toasts.install_failed", "Installation failed"), 'error')
    } finally {
      setInstallingPayloadId(null)
    }
    setTimeout(() => setDownloadModal({ show: false }), 800)
  }

  const handleImportFromUsb = (path) => {
    setMoveFromUsbPath(path)
    navigate('move_from_usb', { path })
  }

  const handleSaveConfig = async (newConfig) => {
    const success = await api('/set_config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newConfig),
      keepalive: true,
    })
    if (success) {
      refreshConfig()
      return true
    } else {
      addToast(t("app.toasts.save_failed", "Save failed"), "error")
      return false
    }
  }

  useEffect(() => {
    appAliveRef.current = true
    const controller = createRequestScope()
    const init = async () => {
      let offline = false
      try {
        const ipRes = await apiFetch('/getip', { signal: controller.signal }).then(r => r.text())
        if (controller.aborted) return
        if (ipRes.toLowerCase().includes('<!doctype')) offline = true
        else setIp(ipRes)
      } catch {
        offline = true
      }

      try {
        const verRes = await apiFetch('/version', { signal: controller.signal }).then(r => r.text())
        if (verRes.toLowerCase().includes('<!doctype')) offline = true
      } catch {
        offline = true
      }

      if (controller.aborted) return
      if (offline) {
        setIsOffline(true)
      } else {
        refreshPayloads()
        refreshConfig()
        refreshHistory()
      }
    }
    void init()
    return () => {
      appAliveRef.current = false
      controller.abort()
      clearTimeout(payloadRetryRef.current)
    }
  }, [refreshConfig, refreshHistory, refreshPayloads])




  useEffect(() => {
    if (view === 'autoload' || view === 'storage') {
      const timer = setTimeout(() => {
        refreshConfig()
        refreshPayloads()
      }, 0)
      return () => clearTimeout(timer)
    }
  }, [view, refreshConfig, refreshPayloads])

  useEffect(() => {
    let statusTimeout
    const controller = createRequestScope()
    async function poll() {
      try {
        const res = await apiFetch('/autoload_status', { signal: controller.signal, cache: 'no-store' })
        if (res.ok) {
          const data = await res.json()
          if (controller.aborted) return
          setAutoloadStatus(data)
          setAutoloadStatusReady(true)

          // Poll as long as autoload is active (remaining >= 0), including DONE state
          // Only stop when remaining goes negative (after /autoload_clear is called)
          const isActive = data && Number.isFinite(data.remaining) && data.remaining >= 0
          if (isActive) {
            const delay = data.remaining > 0 ? 600 : 500
            statusTimeout = setTimeout(poll, delay)
          }
          return
        }
      } catch {
        // network or server transient error
      }
      if (!controller.aborted) statusTimeout = setTimeout(poll, 5000)
    }
    poll()
    return () => { controller.abort(); clearTimeout(statusTimeout) }
  }, [])



  if (isOffline) {
    return (
      <div className="min-h-screen ps5-bg text-zinc-100 font-ps5 flex flex-col items-center justify-center p-4 text-center">
        <div className="max-w-lg p-12 bg-black/40 rounded-3xl border border-white/5">
          <div className="text-7xl font-light text-zinc-400 mb-12 font-mono">:(</div>
          <h1 className="text-2xl font-bold mb-4 text-zinc-300">{t("app.offline.title", "Payload Manager is not running...")}</h1>
          <p className="text-lg text-zinc-400 leading-relaxed">{t("app.offline.message_1", "Please ensure you have loaded")} <strong>pldmgr.elf</strong> {t("app.offline.message_2", "on your PS5 before launching this application.")}</p>
        </div>
      </div>
    )
  }

  // Wait for the first backend status response so an active autoload never flashes the dashboard.
  if (!autoloadStatusReady) {
    return (
      <div className="min-h-screen min-h-[100dvh] ps5-bg text-zinc-100 font-ps5 flex items-center justify-center p-6">
        <div className="text-center">
          <LogoIcon className="w-16 h-16 mx-auto mb-5" />
          <div className="text-xs tracking-[0.35em] text-cyan-300/70">RAYAN AFZAR</div>
          <div className="mt-3 text-sm text-zinc-400">در حال آماده‌سازی Payload Manager…</div>
        </div>
      </div>
    )
  }

  // Keep overlay active while remaining >= 0, including DONE state.
  // The overlay is only dismissed when handleFinish() calls /autoload_clear,
  // which resets remaining to -1 on the backend.
  const isAutoloadActive = autoloadStatus && Number.isFinite(autoloadStatus.remaining) && autoloadStatus.remaining >= 0;

  if (isAutoloadActive) {
    return <AutoloadOverlay autoReturn={config.AUTOLOAD_RETURN_TO_DASHBOARD === true && !(isPS5 && config.AUTOLOAD_RETURN_HOME === true)} status={autoloadStatus} items={items} itemsLoading={loadingPayloads} onCancel={handleAbort} onFinish={handleFinish} isPS5={isPS5} />;
  }

  return (
    <div className={cn(
      "min-h-screen min-h-[100dvh] ps5-bg text-zinc-100 font-ps5 flex",
      isPS5 ? "flex-row overflow-hidden" : "flex-col md:flex-row md:overflow-hidden"
    )}>
      {/* Toast Container */}
      <div data-toast-container className="fixed top-4 right-4 left-4 md:top-8 md:right-8 md:left-auto md:w-[420px] z-[2000] flex flex-col space-y-3 pointer-events-none max-h-[calc(100vh-2rem)] md:max-h-[calc(100vh-4rem)] overflow-y-auto custom-scrollbar">
        {toasts.map(t => (
          <Toast key={t.id} message={t.message} type={t.type} onClose={() => removeToast(t.id)} />
        ))}
      </div>

      {/* Modals */}
      <Modal show={downloadModal.show} title={t("app.modals.installing.title", "Installing Payload")} onClose={() => { }}>
        <div className="space-y-6">
          <div className="flex justify-between items-end">
            <span className="text-ps-blue font-black uppercase italic tracking-tighter text-2xl">{downloadModal.name}</span>
            <span className="text-white font-bold text-xl">{downloadModal.progress}%</span>
          </div>
          <div className="h-4 bg-white/5 rounded-full overflow-hidden border border-white/10 p-0.5">
            <div className="h-full bg-ps-blue rounded-full transition-all duration-500" style={{ width: `${downloadModal.progress}%` }} />
          </div>
        </div>
      </Modal>

      <Modal
        show={confirmModal.show}
        title={confirmModal.title}
        onClose={() => setConfirmModal({ show: false })}
        footer={
          <>
            <button onClick={() => setConfirmModal({ show: false })} className="flex-1 px-8 py-5 rounded-2xl bg-white/5 hover:bg-white/10 text-white font-bold transition-all uppercase tracking-tight">{t("app.buttons.cancel", "Cancel")}</button>
            <button onClick={confirmModal.onConfirm} className="flex-1 px-8 py-5 rounded-2xl bg-red-600 hover:bg-red-500 text-white font-bold transition-all uppercase tracking-tight">{t("app.buttons.confirm", "Confirm")}</button>
          </>
        }
      >
        {confirmModal.message}
      </Modal>

      <Modal
        show={uploadConflictModal.show}
        title={t("app.modals.overwrite.title", "Upload Payload")}
        onClose={() => setUploadConflictModal({ show: false, file: null, folderName: '' })}
        footer={
          <div className="flex flex-col sm:flex-row w-full gap-3">
            <button
              type="button"
              onClick={() => setUploadConflictModal({ show: false, file: null, folderName: '' })}
              className="flex-1 py-3 px-4 rounded-xl bg-white/5 hover:bg-white/10 text-white font-bold uppercase text-sm transition-all"
            >
              {t("app.buttons.cancel", "Cancel")}
            </button>
            <button
              type="button"
              onClick={() => performUpload(uploadConflictModal.file, 'replace')}
              className="flex-1 py-3 px-4 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-black uppercase text-sm transition-all shadow-lg"
            >
              {t("storage_hub.conflict_replace", "Replace")}
            </button>
            <button
              type="button"
              onClick={() => performUpload(uploadConflictModal.file, 'keep_both')}
              className="flex-1 py-3 px-4 rounded-xl bg-ps-blue hover:bg-ps-blue/80 text-white font-black uppercase text-sm transition-all shadow-lg"
            >
              {t("storage_hub.conflict_keep_both", "Keep both")}
            </button>
          </div>
        }
      >
        <p>
          {t(
            "app.modals.overwrite.folder_exists",
            "A version of this payload exists in internal storage ({{folderName}}). Replace the existing version or keep both?",
            { folderName: uploadConflictModal.folderName }
          )}
        </p>
      </Modal>

      <aside className={cn(
        "flex-col bg-black/40 border-r border-white/5 transition-all duration-500 z-[100] h-screen",
        isPS5 ? "flex" : "hidden md:flex",
        sidebarExpanded ? "w-80" : "w-24"
      )}>
        <div className="p-6 flex flex-col h-full">
          <div className="flex items-center mb-12 h-10">
            <button
              onClick={() => setSidebarExpanded(!sidebarExpanded)}
              className="p-3 bg-white/5 hover:bg-ps-blue hover:text-white rounded-xl transition-all mr-4 shrink-0"
            >
              <Menu className="w-6 h-6" />
            </button>
            <div className={cn("flex items-center space-x-3 transition-all duration-500", sidebarExpanded ? "opacity-100 scale-100" : "opacity-0 scale-90 absolute pointer-events-none")}>
              <div className="p-2 bg-orange-500 rounded-xl shadow-lg shadow-orange-500/25">
                <LogoIcon className="w-6 h-6 text-white" />
              </div>
              <div className="flex flex-col leading-none">
                <span className="text-xl font-black tracking-[0.12em] text-white">RAYAN <span className="text-ps-blue">AFZAR</span></span>
                <span className="mt-1 text-[9px] font-bold tracking-[0.22em] text-cyan-100/55 uppercase">PS5 Payload Manager</span>
              </div>
            </div>
          </div>

          <nav className="flex-1 space-y-2">
            <NavButton sidebar sidebarExpanded={sidebarExpanded} active={view === 'dashboard'} onClick={() => navigate('dashboard')} icon={LayoutDashboard} label={t("app.nav.dashboard", "Dashboard")} />
            <NavButton sidebar sidebarExpanded={sidebarExpanded} active={view === 'storage'} onClick={() => navigate('storage')} icon={Database} label={t("app.nav.storage", "Get Payloads")} />
            <NavButton sidebar sidebarExpanded={sidebarExpanded} active={view === 'autoload'} onClick={() => navigate('autoload')} icon={RefreshCw} label={t("app.nav.autoload", "Autoload")} />
            <NavButton sidebar sidebarExpanded={sidebarExpanded} active={view === 'processes'} onClick={() => navigate('processes')} icon={Cpu} label={t("app.nav.processes", "Active Processes")} />
            <NavButton sidebar sidebarExpanded={sidebarExpanded} active={view === 'monitor'} onClick={() => navigate('monitor')} icon={Gauge} label={t("app.nav.monitor", "Game Monitor")} />
            <NavButton sidebar sidebarExpanded={sidebarExpanded} active={view === 'settings'} onClick={() => navigate('settings')} icon={Settings} label={t("app.nav.settings", "Settings")} />
          </nav>

        </div>
      </aside>

      {/* MOBILE BOTTOM NAV */}
      <nav className={cn(
        "fixed bottom-0 inset-x-0 z-[100] bg-black/80 border-t border-white/5 h-[calc(5rem+env(safe-area-inset-bottom))] pb-[env(safe-area-inset-bottom)] flex items-center overflow-x-auto hide-scrollbar",
        isPS5 ? "hidden" : "md:hidden"
      )}>
        <NavButton active={view === 'dashboard'} onClick={() => navigate('dashboard')} icon={LayoutDashboard} label={t("app.nav.dashboard", "Dashboard")} mobileLabel={t("app.nav.home_mobile", "Home")} />
        <NavButton showSeparator active={view === 'storage'} onClick={() => navigate('storage')} icon={Database} label={t("app.nav.storage", "Get Payloads")} mobileLabel={t("app.nav.manage_mobile", "Get")} />
        <NavButton showSeparator active={view === 'autoload'} onClick={() => navigate('autoload')} icon={RefreshCw} label={t("app.nav.autoload", "Autoload")} mobileLabel={t("app.nav.auto_mobile", "Auto")} />
        <NavButton showSeparator active={view === 'processes'} onClick={() => navigate('processes')} icon={Cpu} label={t("app.nav.processes", "Active Processes")} mobileLabel={t("app.nav.processes_mobile", "Processes")} />
        <NavButton showSeparator active={view === 'monitor'} onClick={() => navigate('monitor')} icon={Gauge} label={t("app.nav.monitor", "Game Monitor")} mobileLabel={t("app.nav.monitor", "Monitor")} />
        <NavButton showSeparator active={view === 'settings'} onClick={() => navigate('settings')} icon={Settings} label={t("app.nav.settings", "Settings")} mobileLabel={t("app.nav.settings", "Settings")} />
      </nav>

      {/* MAIN CONTENT AREA */}
      <div className={cn(
        "flex flex-col relative min-w-0",
        isPS5 ? "h-screen flex-1 min-h-0" : "md:h-screen md:flex-1 md:min-h-0"
      )}>
        <header className="ra-topbar shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="ra-topbar-mark"><ShieldCheck className="w-5 h-5" /></div>
            <div className="min-w-0">
              <div className="ra-topbar-title">PS5 PAYLOAD MANAGER</div>
              <div className="ra-topbar-subtitle">RAYAN AFZAR · MISSION CONTROL</div>
            </div>
          </div>
          <div className="ra-network-strip">
            <span className={cn("ra-connection", isOffline ? "is-offline" : "is-online")}>
              <span className="ra-status-dot" />{isOffline ? t("app.mission.offline", "OFFLINE") : t("app.mission.connected", "CONNECTED")}
            </span>
            <span className="ra-network-value"><Wifi className="w-4 h-4" />{ip}</span>
            <span className="ra-network-value"><span className="ra-port-label">{t("app.mission.port", "PORT")}</span><b>8084</b></span>
            {(() => {
              const readings = systemMetrics?.labels?.ps5_temperature_celsius || []
              const cpuTemp = readings.find(x => x.sensor === "cpu")?.value
              const socTemps = readings.filter(x => x.sensor?.startsWith("soc")).map(x => x.value)
              const hottestTemp = socTemps.length ? Math.max(...socTemps) : null
              const shownTemp = hottestTemp == null ? cpuTemp : cpuTemp == null ? hottestTemp : Math.max(cpuTemp, hottestTemp)
              const heatState = shownTemp == null ? "unknown" : shownTemp >= 85 ? "critical" : shownTemp >= 75 ? "warning" : "normal"
              return <span className={"ra-top-temp temp-" + heatState} title="Highest reported CPU / SoC temperature"><Cpu className="w-3.5 h-3.5" /><b>{shownTemp == null ? "—" : Math.round(shownTemp) + "°C"}</b></span>
            })()}
          </div>
        </header>
        <main ref={mainRef} className={cn(
          "custom-scrollbar max-w-[1800px] mx-auto w-full min-w-0 flex flex-col",
          view === 'autoload'
            ? (isPS5
                ? "pt-8 px-12 pb-6 flex-1 min-h-0 overflow-hidden"
                : "pt-6 px-6 pb-24 md:pt-8 md:px-12 md:pb-6 md:flex-1 md:min-h-0 md:overflow-hidden")
            : (isPS5
                ? "pt-16 px-16 pb-12 flex-1 overflow-y-auto"
                : "pt-6 px-6 pb-36 md:pt-16 md:px-16 md:pb-12 md:flex-1 md:overflow-y-auto")
        )}>
          <ErrorBoundary title={t("app.error.view_error", "View Render Error")} canDismiss>
          {view === 'dashboard' && (() => {
            const installedCount = dashboardItems.length;
            const usbCount = dashboardItems.filter(item => item.isUsb).length;
            return (
              <div className="ra-dashboard-intro">
                <div className="ra-hero-heading">
                  <div>
                    <div className="ra-eyebrow"><span className="ra-eyebrow-bars">///</span> {t("app.mission.eyebrow", "SYSTEM OVERVIEW")}</div>
                    <h1>{t("app.mission.title", "MISSION")} <span>{t("app.mission.control", "CONTROL")}</span></h1>
                    <p>{t("app.mission.subtitle", "Manage and deploy your PS5 payloads with precision.")}</p>
                  </div>
                  <div className="ra-hero-symbols" aria-hidden="true">△ ○ × □</div>
                </div>
                <div className="ra-overview-grid">
                  <div className="ra-status-card ra-status-wide">
                    <div className="ra-console-glyph">PS5</div>
                    <div className="ra-status-main">
                      <span>{t("app.mission.console_status", "CONSOLE STATUS")}</span>
                      <strong className={isOffline ? "text-rose-400" : "text-emerald-400"}><i />{isOffline ? t("app.mission.disconnected", "DISCONNECTED") : t("app.mission.ready", "READY")}</strong>
                    </div>
                    <div className="ra-status-divider" />
                    <div className="ra-status-main">
                      <span>{t("app.mission.ip_address", "IP ADDRESS")}</span>
                      <b>{ip}</b>
                    </div>
                    <div className="ra-status-divider" />
                    <div className="ra-status-main">
                      <span>{t("app.mission.network_port", "NETWORK PORT")}</span>
                      <b>8084</b>
                    </div>
                  </div>
                  <div className="ra-metric-card metric-blue">
                    <Package /><span>{t("app.mission.installed_payloads", "INSTALLED PAYLOADS")}</span><strong>{installedCount}</strong>
                  </div>
                  <div className="ra-metric-card metric-violet">
                    <Database /><span>{t("app.mission.usb_payloads", "USB PAYLOADS")}</span><strong>{usbCount}</strong>
                  </div>
                  <div className="ra-metric-card metric-cyan">
                    <Activity /><span>{t("app.mission.activity", "RECENT ACTIVITY")}</span><strong>{launchHistory.length}</strong>
                  </div>
                </div>
                <section className={"ra-telemetry-panel " + (metricsOnline ? "is-live" : "is-unavailable")}>
                  <div className="ra-telemetry-head"><div><div className="ra-eyebrow"><span className="ra-eyebrow-bars">///</span> {t("app.telemetry.eyebrow", "LIVE HARDWARE TELEMETRY")}</div><h2>{t("app.telemetry.title", "SYSTEM MONITOR")}</h2></div>
                    <div className={"ra-telemetry-live " + (metricsOnline ? "live" : "")}><i />{metricsOnline ? t("app.telemetry.live", "LIVE · 2 SEC") : t("app.telemetry.waiting", "WAITING FOR MONITOR")}</div></div>
                  {(() => {
                    const samples = systemMetrics?.labels?.ps5_temperature_celsius || []
                    const cpu = samples.find(x => x.sensor === "cpu")?.value
                    const soc = samples.filter(x => x.sensor?.startsWith("soc")).map(x => x.value)
                    const hottest = soc.length ? Math.max(...soc) : null
                    const fan = systemMetrics?.values?.ps5_fan_duty_ratio
                    const cpuHz = systemMetrics?.values?.ps5_cpu_frequency_hertz
                    const info = systemMetrics?.labels?.ps5_info?.[0]
                    const firmware = info?.firmware || info?.system_version
                    const shownTemp = cpu == null ? hottest : hottest == null ? cpu : Math.max(cpu, hottest)
                    const heatState = shownTemp == null ? "unknown" : shownTemp >= 85 ? "critical" : shownTemp >= 75 ? "warning" : "normal"
                    const heatLabel = heatState === "critical" ? t("app.telemetry.critical", "CRITICAL") : heatState === "warning" ? t("app.telemetry.warning", "HIGH") : shownTemp == null ? t("app.telemetry.no_data", "NO DATA") : t("app.telemetry.normal", "NORMAL")
                    const ringProgress = shownTemp == null ? 0 : Math.max(0, Math.min(100, shownTemp / 100 * 100))
                    return <><div className="ra-temp-grid"><div className={"ra-temp-gauge-card temp-" + heatState}>
                        <div className="ra-temp-gauge" style={{ "--ra-temp-progress": ringProgress + "%" }}><div className="ra-temp-gauge-inner"><strong>{shownTemp == null ? "—" : Math.round(shownTemp)}<small>{shownTemp == null ? "" : "°C"}</small></strong><span>{heatLabel}</span></div></div>
                        <div className="ra-temp-gauge-caption">{t("app.telemetry.highest_temp", "HIGHEST CHIP TEMPERATURE")}</div>
                        <div className="ra-temp-sensor-values"><span>CPU <b>{cpu == null ? "—" : Math.round(cpu) + "°C"}</b></span><span>SoC <b>{hottest == null ? "—" : Math.round(hottest) + "°C"}</b></span></div>
                      </div>
                      <div className="ra-hardware-card"><span>{t("app.telemetry.fan", "FAN DUTY")}</span><strong>{fan == null ? "—" : Math.round(fan * 100)}<small>{fan == null ? "" : "%"}</small></strong><div className="ra-hardware-note">{t("app.telemetry.fan_note", "Cooling system activity")}</div></div>
                      <div className="ra-hardware-card"><span>{t("app.telemetry.cpu_clock", "CPU FREQUENCY")}</span><strong>{cpuHz == null ? "—" : (cpuHz / 1e9).toFixed(2)}<small>{cpuHz == null ? "" : "GHz"}</small></strong><div className="ra-hardware-note">{t("app.telemetry.firmware", "FIRMWARE")} · {firmware || "—"}</div></div></div>
                      <div className="ra-telemetry-foot"><span>{metricsOnline ? t("app.telemetry.source_ok", "PS5 HARDWARE SENSOR · VERIFIED") : t("app.telemetry.source_missing", "SYSTEM MONITOR STARTS AUTOMATICALLY WITH PAYLOAD MANAGER")}</span><span>{metricsUpdatedAt ? new Date(metricsUpdatedAt).toLocaleTimeString() : "—"}</span></div></>
                  })()}
                </section>
                {(() => {
                  const nanoDnsPayload = dashboardItems.find(item => /nanodns\.elf/i.test(item.filename || item.name || ''))
                  const fanTargets = ["65", "70", "75", "80", "85"].map(target => ({
                    target,
                    item: dashboardItems.find(item => new RegExp("fan_target_t" + target + "c\\.elf", "i").test(item.filename || item.name || ""))
                  }))
                  const selectedFanTarget = fanTargets.find(entry => entry.target === fanTargetSelection)
                  const fanResetPayload = dashboardItems.find(item => /fan_target_reset\.elf/i.test(item.filename || item.name || ''))
                  const fanAutoEnabled = config.AUTO_FAN_CONTROL !== false && fanTargets.some(entry => entry.target === '85' && entry.item)
                  const fanProcess = runningProcesses.find(proc => /fan_target(?:_\d+c)?\.elf/i.test(proc.name || ''))
                  const monitorProcess = runningProcesses.find(proc => /ps5-exporter\.elf/i.test(proc.name || ''))
                  const nanoDnsProcess = runningProcesses.find(proc => /nanodns\.elf/i.test(proc.name || ''))
                  const launchService = (item, name) => {
                    if (!item) { navigate('storage'); return }
                    loadPayload(item.slot || item.path, { name, path: item.path || item.slot })
                  }
                  const stopService = async (proc, name) => {
                    if (!proc?.pid) return
                    try {
                      const response = await mutationFetch('/process_kill?pid=' + encodeURIComponent(proc.pid))
                      if (!response.ok) throw new Error('stop failed')
                      addToast(name + ' stopped')
                      const latest = await api('/processes_list')
                      if (Array.isArray(latest?.processes)) setRunningProcesses(latest.processes)
                    } catch {
                      addToast('Could not stop ' + name, 'error')
                    }
                  }
                  return <div className="ra-services-stack">
                    <section className="ra-services-panel ra-fan-panel">
                      <div className="ra-services-heading">
                        <div><div className="ra-eyebrow">/// THERMAL MANAGEMENT</div><h2>FAN CONTROL</h2></div>
                        <span className="ra-services-caption">AUTOMATIC FAN CURVE</span>
                      </div>
                      <div className="ra-service-grid ra-service-grid-single"><article className="ra-service-card ra-fan-service">
                        <div className="ra-service-icon fan-icon"><Activity /></div>
                        <div className="ra-service-main">
                          <div className="ra-service-title">FAN CONTROL CENTER</div>
                          <div className="ra-service-desc">Adjust the automatic cooling target. The PS5 fan controller remains in automatic mode.</div>
                          <div className={'ra-service-state ' + (fanProcess || fanAutoEnabled ? 'service-on' : 'service-off')}><i />{fanProcess ? 'FAN PROFILE ACTIVE' : fanAutoEnabled ? 'AUTO 85°C ON STARTUP' : 'DEFAULT FAN PROFILE'}</div>
                          <select className="ra-fan-select" value={fanTargetSelection} onChange={event => setFanTargetSelection(event.target.value)} aria-label="Fan target temperature">
                            {fanTargets.map(entry => <option key={entry.target} value={entry.target}>{entry.target}°C target{entry.item ? '' : ' · not installed'}</option>)}
                          </select>
                        </div>
                        <button className="ra-service-action" onClick={() => (fanProcess || fanAutoEnabled) ? fanResetPayload ? launchService(fanResetPayload, 'Restore default 91°C fan target') : navigate('storage') : selectedFanTarget?.item ? launchService(selectedFanTarget.item, 'Fan target ' + fanTargetSelection + '°C') : navigate('storage')}>
                          {(fanProcess || fanAutoEnabled) ? fanResetPayload ? 'RESET 91°' : 'ADD RESET' : selectedFanTarget?.item ? 'APPLY' : 'ADD FILE'}
                        </button>
                      </article></div>
                      <p className="ra-services-note">Fan profiles adjust the automatic target temperature (65–85°C); they do not force a fixed RPM. The 91°C profile restores the PS5 default target.</p>
                    </section>
                    <section className="ra-services-panel ra-monitor-panel">
                      <div className="ra-services-heading">
                        <div><div className="ra-eyebrow">/// HARDWARE TELEMETRY</div><h2>PS5 SYSTEM MONITOR</h2></div>
                        <span className="ra-services-caption">LIVE DEVICE METRICS</span>
                      </div>
                      <div className="ra-service-grid ra-service-grid-single"><article className="ra-service-card">
                        <div className="ra-service-icon monitor-icon"><Activity /></div>
                        <div className="ra-service-main">
                          <div className="ra-service-title">PS5 SYSTEM MONITOR</div>
                          <div className="ra-service-desc">Live temperature, fan, clocks, firmware and hardware metrics</div>
                          <div className={'ra-service-state ' + (metricsOnline ? 'service-on' : 'service-off')}><i />{metricsOnline ? 'TELEMETRY ONLINE' : monitorProcess ? 'MONITOR STARTING' : 'AUTO-START ENABLED · WAITING FOR DATA'}</div>
                        </div>
                        <span className="ra-services-caption">BUILT-IN · AUTO START</span>
                      </article></div>
                    </section>
                    <section className="ra-services-panel ra-dns-panel">
                      <div className="ra-services-heading">
                        <div><div className="ra-eyebrow">/// NETWORK SERVICE</div><h2>nanoDNS</h2></div>
                        <span className="ra-services-caption">ONE-TOUCH DNS PROXY</span>
                      </div>
                      <div className="ra-service-grid ra-service-grid-single"><article className="ra-nanodns-card">
                        <button className={'ra-nanodns-toggle ' + (nanoDnsProcess ? 'is-on' : 'is-off')}
                          disabled={!nanoDnsProcess && !nanoDnsPayload}
                          onClick={() => nanoDnsProcess ? stopService(nanoDnsProcess, 'nanoDNS') : launchService(nanoDnsPayload, 'nanoDNS')}>
                          <span className="ra-nanodns-icon"><Globe /></span>
                          <span className="ra-nanodns-label">nanoDNS</span>
                          <span className="ra-nanodns-state"><i />{nanoDnsProcess ? 'ON' : 'OFF'}</span>
                        </button>
                      </article></div>
                    </section>
                  </div>
                })()}
                <div className="ra-section-heading">
                  <div><span className="ra-section-icon"><Package className="w-5 h-5" /></span><div><h2>{t("app.mission.payload_library", "PAYLOAD LIBRARY")}</h2><p>{t("app.mission.library_subtitle", "Your installed tools, ready for deployment")}</p></div></div>
                  <button onClick={() => navigate('storage')} className="ra-outline-action">{t("app.mission.manage_library", "MANAGE LIBRARY")} ↗</button>
                </div>
              </div>
            );
          })()}
          {view === 'dashboard' && (() => {
            const itemMap = new Map()
            for (const d of dashboardItems) {
              if (d && d.key) itemMap.set(d.key, d)
            }
            const activeFavoriteItems = favoritePayloads
              .map(k => itemMap.get(k))
              .filter(Boolean)
            const activeFavoriteKeys = new Set(activeFavoriteItems.map(d => d.key))
            const unfavorited = dashboardItems.filter(d => !activeFavoriteKeys.has(d.key))
            
            // Extract translations to variables for i18next-parser compatibility
            const txtFavorites = t("app.dashboard.favorites", "Favorites")
            const txtOthers = t("app.dashboard.others", "Others")

            const gridCols = cn(
              "grid gap-4 md:gap-6 transition-all",
              isPS5 ? "grid-cols-3 xl:grid-cols-4" : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
            )
            const makeCard = (item) => {
              if (!item) return null
              const itemObj = (typeof item === 'string')
                ? (itemMap.get(item) || {
                    key: item,
                    slot: item,
                    path: item,
                    filename: item.split('/').pop(),
                    name: item.split('/').pop(),
                    kind: 'local',
                    isUsb: item.startsWith('/mnt/usb'),
                  })
                : item

              const isUsb = Boolean(itemObj.isUsb)
              let displayName = itemObj.name || itemObj.filename || ''
              let version = itemObj.version || null
              let author = null
              let icon = null
              let sourceName = null
              let repositoryName = null

              if (isUsb) {
                const parsed = parsePayloadName(itemObj.filename)
                displayName = parsed.displayName
                version = parsed.version
              } else if (itemObj.kind === 'local') {
                const parsed = parsePayloadName(itemObj.filename)
                displayName = parsed.displayName
                version = itemObj.version || parsed.version
                sourceName = t("app.dashboard.other_source_badge", "Other Source")
              } else {
                const repoMeta = getRepoEntry(itemObj.source_url, itemObj.id) || findRepoEntryById(itemObj.id)
                displayName = repoMeta?.name || itemObj.name || itemObj.id || itemObj.filename
                version = itemObj.version || repoMeta?.version || null
                author = repoMeta?.author || itemObj.author || null
                icon = repoMeta?.icon || null
                repositoryName = itemObj.source_name || repoMeta?.source_name || null
                const isOfficial = isOfficialSource(repositoryName, itemObj.source_url || repoMeta?.source_url)
                if (!isOfficial && (itemObj.hasDuplicateId || config.MULTI_SOURCES_ENABLED)) {
                  sourceName = repositoryName
                }
              }

              const pathProp = itemObj.isUsb ? itemObj.path : (itemObj.path || itemObj.filename || itemObj.slot || '')
              const slotOrKey = itemObj.slot || itemObj.key || itemObj.path || ''
              const favIndex = favoritePayloads.indexOf(itemObj.key)
              const isFavorite = favIndex !== -1

              return (
                <PayloadButton
                  key={itemObj.key || slotOrKey}
                  path={pathProp}
                  itemKey={itemObj.key}
                  onClick={() => {
                    if (isManageMode) {
                      if (!isUsb) handleDelete(itemObj.slot || slotOrKey, displayName)
                      return
                    }
                    if (isFavoriteEditMode) toggleFavorite(itemObj.key)
                    else loadPayload(itemObj.isUsb ? itemObj.path : (itemObj.slot || slotOrKey), {
                      name: displayName, path: pathProp, version, icon,
                      sourceName,
                    })
                  }}
                  onDelete={() => handleDelete(itemObj.slot || slotOrKey, displayName)}
                  isLoading={loading && activeLoadingPayload?.key === (itemObj.isUsb ? itemObj.path : (itemObj.slot || slotOrKey))}
                  sourceName={sourceName}
                  version={version}
                  icon={icon}
                  showIcon={config.SHOW_DASHBOARD_ICONS !== false}
                  author={author}
                  displayName={displayName}
                  isFavorite={isFavorite}
                  isLaunched={launchHistory.includes(itemObj.key) || launchHistory.includes(itemObj.path)}
                  isEditMode={isFavoriteEditMode}
                  isManageMode={isManageMode}
                  onMoveFavorite={(dir) => moveFavorite(itemObj.key, dir)}
                  canMoveLeft={isFavorite && favIndex > 0}
                  canMoveRight={isFavorite && favIndex < favoritePayloads.length - 1}
                />
              )
            }
            return (
              <div className={cn(
                "ra-payload-grid space-y-8 md:space-y-12 transition-all",
                isFavoriteEditMode ? "-m-4 md:-m-6 p-4 md:p-6 border-2 border-yellow-400/50 bg-yellow-400/5 rounded-ps-2xl" :
                isManageMode ? "-m-4 md:-m-6 p-4 md:p-6 border-2 border-red-500/50 bg-red-500/5 rounded-ps-2xl" : ""
              )}>
                <div className="flex items-center justify-between">
                  <h2 className={cn(
                    "text-4xl font-extrabold tracking-tight",
                    isFavoriteEditMode ? "text-yellow-400" : isManageMode ? "text-red-500" : "text-white"
                  )}>
                    {isFavoriteEditMode ? (
                      t("app.dashboard.editFavorites", "Edit Favorites")
                    ) : isManageMode ? (
                      t("app.dashboard.removePayload", "Remove Payload")
                    ) : (
                      <>{t("app.dashboard.title_1", "Launch")} <span className="text-ps-blue">{t("app.dashboard.title_2", "Payload")}</span></>
                    )}
                  </h2>
                  <div className="flex items-center space-x-3">
                    <button
                      onClick={() => { setIsManageMode(!isManageMode); setIsFavoriteEditMode(false); }}
                      className={cn(
                        "p-3 rounded-full transition-colors flex items-center justify-center",
                        isManageMode ? "bg-red-600/20 text-red-500" : "bg-white/5 text-zinc-400 hover:text-white hover:bg-white/10"
                      )}
                      title={t("app.dashboard.removePayload", "Remove Payload")}
                    >
                      <Trash2 className={cn("w-6 h-6", isManageMode && "text-red-500")} />
                    </button>
                    <button
                      onClick={() => { setIsFavoriteEditMode(!isFavoriteEditMode); setIsManageMode(false); }}
                      className={cn(
                        "p-3 rounded-full transition-colors flex items-center justify-center",
                        isFavoriteEditMode ? "bg-yellow-400/20 text-yellow-400" : "bg-white/5 text-zinc-400 hover:text-white hover:bg-white/10"
                      )}
                      title={t("app.dashboard.editFavorites", "Edit Favorites")}
                    >
                      <Star className={cn("w-6 h-6", isFavoriteEditMode && "fill-yellow-400")} />
                    </button>
                  </div>
                </div>
                <div className="mb-6 rounded-2xl border border-orange-500/30 bg-orange-500/[0.07] p-5 md:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-orange-300 font-bold">
                      <span>{t("app.overlay.title", "نمایشگر واقعی داخل بازی")}</span>
                    </div>
                    <p className="mt-2 text-sm text-zinc-300">{t("app.overlay.description", "نمایش FPS، دما، CPU/GPU، RAM/VRAM و فن روی تصویر بازی؛ پس از نصب بدون اینترنت کار می‌کند.")}</p>
                    <p className="mt-1 text-xs text-zinc-500">{overlayRunning ? t("app.overlay.status_on", "وضعیت: روشن") : t("app.overlay.status_off", "وضعیت: خاموش — پیش‌فرض")}</p>
                  </div>
                  <button type="button" onClick={handleOverlayToggle} disabled={overlayBusy} className={overlayRunning ? "shrink-0 rounded-xl bg-zinc-700 hover:bg-zinc-600 disabled:opacity-50 px-6 py-3 text-white font-extrabold transition-colors" : "shrink-0 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 px-6 py-3 text-white font-extrabold transition-colors"}>
                    {overlayBusy ? t("app.overlay.working", "در حال اجرا...") : overlayRunning ? t("app.overlay.stop", "خاموش کردن نمایشگر") : t("app.overlay.start", "روشن کردن نمایشگر")}
                  </button>
                </div>
                {managerUpdateEntry && !isManageMode && !isFavoriteEditMode && (
                  <div className="mb-6 rounded-2xl border border-emerald-500/30 bg-emerald-500/[0.07] p-5 md:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-emerald-300 font-bold">
                        <RefreshCw className="w-5 h-5" />
                        <span>{t("app.update.title", "به‌روزرسانی مدیر پیلود")}</span>
                      </div>
                      <p className="mt-2 text-sm text-zinc-300">{t("app.update.available", "نسخه {{version}} از مخزن رسمی RAYAN AFZAR در دسترس است.", { version: managerUpdateEntry.version })}</p>
                      <p className="mt-1 text-xs text-zinc-500">{t("app.update.note", "برای دانلود و نصب به اینترنت متصل شوید؛ به‌روزرسانی در اجرای بعدی اعمال می‌شود.")}</p>
                    </div>
                    <button type="button" onClick={() => handleInstall(managerUpdateEntry, managerUpdateEntry.source_id, managerUpdateEntry.source_url)} disabled={Boolean(installingPayloadId)} className="shrink-0 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed px-6 py-3 text-white font-extrabold shadow-lg shadow-emerald-950/30 transition-colors">
                      {installingPayloadId === 'pldmgr' ? t("app.update.installing", "در حال به‌روزرسانی...") : t("app.update.button", "به‌روزرسانی")}
                    </button>
                  </div>
                )}
                {loadingPayloads ? (
                  <div className={gridCols}>
                    {Array.from({ length: 4 }).map((_, i) => (
                      <div key={i} className="glass-card p-6 rounded-ps-xl flex flex-col space-y-2 border-white/5">
                        <div className="h-7 w-40 bg-white/5 rounded-lg" />
                        <div className="h-3 w-20 bg-white/5 rounded-md opacity-50" />
                      </div>
                    ))}
                  </div>
                ) : dashboardItems.length === 0 ? (
                  <div className={gridCols}>
                    <div className="col-span-full py-20 border-2 border-dashed border-white/5 rounded-ps-xl flex flex-col items-center justify-center space-y-6 bg-white/[0.01]">
                      <Package className="w-16 h-16 text-white/10" />
                      <div className="text-center">
                        <p className="text-white font-extrabold tracking-tight text-2xl">{t("app.dashboard.empty.title", "Empty Library")}</p>
                        <p className="text-zinc-500 font-medium">{t("app.dashboard.empty.message", "Add payloads from the Cloud Hub to get started.")}</p>
                      </div>
                      <button onClick={() => { setStorageScrollTarget('cloud-repository'); navigate('storage'); }} className="px-8 py-3 bg-ps-blue text-white rounded-xl font-bold tracking-tight">{t("app.dashboard.empty.button", "Open Repository")}</button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-8 md:space-y-12">
                    {activeFavoriteItems.length > 0 && (
                      <div className="space-y-4">
                        <div className="flex items-center gap-3">
                          <Star className="w-5 h-5 text-yellow-400 fill-yellow-400" />
                          <span className="text-sm font-bold tracking-widest uppercase text-yellow-400">{txtFavorites}</span>
                        </div>
                        <div className={gridCols}>
                          {activeFavoriteItems.map(makeCard)}
                        </div>
                        <div className="border-t border-white/5 pt-8">
                          <p className="text-sm font-bold tracking-widest uppercase text-zinc-500 mb-4">{txtOthers}</p>
                          <div className={gridCols}>
                            {unfavorited.map(makeCard)}
                          </div>
                        </div>
                      </div>
                    )}
                    {activeFavoriteItems.length === 0 && (
                      <div className={gridCols}>
                        {dashboardItems.map(makeCard)}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )
          })()}

          {view === 'storage' && (
            <StorageHub
              items={items}
              self={selfUpdate}
              payloads={payloads}
              payloadMeta={payloadMeta}
              onInstall={handleInstall}
              onDelete={handleDelete}
              onUpload={handleUpload}
              onImportFromUsb={handleImportFromUsb}
              config={config}
              ip={ip}
              scrollTarget={storageScrollTarget}
              onClearScrollTarget={() => setStorageScrollTarget(null)}
              selectedPayload={selectedPayload}
              onSelectPayload={handleSelectPayload}
              onClosePayload={handleClosePayload}
              conflictPrompt={conflictPrompt}
              setConflictPrompt={setConflictPrompt}
              externalLinkUrl={externalLinkUrl}
              setExternalLinkUrl={setExternalLinkUrl}
              installingPayloadId={installingPayloadId}
            />
          )}

          {view === 'move_from_usb' && moveFromUsbPath && (
            <MoveFromUsbView
              path={moveFromUsbPath}
              onBack={() => navigate('storage')}
              onComplete={() => {
                refreshPayloads()
                navigate('storage')
                setMoveFromUsbPath(null)
              }}
              addToast={addToast}
            />
          )}

          {view === 'autoload' && (
            <AutoloadView
              items={items}
              payloads={payloads}
              config={config}
              onSaveConfig={handleSaveConfig}
              onToast={addToast}
              onRedirect={(v, target) => {
                if (target) setStorageScrollTarget(target)
                navigate(v)
              }}
              delayModal={autoloadDelayModal}
              setDelayModal={setAutoloadDelayModal}
            />
          )}

          {view === 'settings' && (
            <SettingsView
              config={config}
              onSaveConfig={handleSaveConfig}
              isPS5={isPS5}
              logs={logs}
              setLogs={setLogs}
              showLogs={showLogs}
              setShowLogs={setShowLogs}
              onNavigate={(v) => navigate(v)}
              onClearCache={clearCache}
            />
          )}

          {view === 'sources' && (
            <ManageSourcesView
              onBack={() => navigate('settings')}
              ip={ip}
              addToast={addToast}
              showConfirm={showConfirm}
            />
          )}

          {view === 'monitor' && (
            <GameMonitorView metrics={systemMetrics} online={metricsOnline} updatedAt={metricsUpdatedAt} />
          )}

          {view === 'processes' && (
            <ActiveProcessesView
              ip={ip}
              addToast={addToast}
              showConfirm={showConfirm}
            />
          )}

          </ErrorBoundary>
        </main>
      </div>

      {loading && (
        <div className="fixed inset-0 bg-ps-black/95 z-[9999] flex flex-col items-center justify-center px-6 py-10" role="status" aria-live="polite">
          <div className="w-full max-w-xl flex flex-col items-center text-center space-y-6">
            <PayloadIcon
              icon={activeLoadingPayload?.icon}
              name={activeLoadingPayload?.path?.split('/').pop() || activeLoadingPayload?.name}
              className="w-24 h-24 md:w-28 md:h-28 text-4xl shadow-lg"
            />
            <div className="w-full space-y-4">
              <PayloadName
                path={activeLoadingPayload?.path}
                displayName={activeLoadingPayload?.name || t("app.loading.title", "Launching...")}
                version={activeLoadingPayload?.version}
                hideVersion hideIcon centered
                className="text-white text-2xl md:text-4xl leading-snug"
              />
              <div className="flex flex-wrap items-center justify-center gap-2">
                {activeLoadingPayload?.version && (
                  <span className="text-sm text-zinc-400 font-bold bg-white/10 px-3 py-1 rounded-lg">
                    {activeLoadingPayload.version}
                  </span>
                )}
                {activeLoadingPayload?.sourceName && (
                  <span className="inline-flex items-center gap-2 text-sm text-zinc-400 font-medium bg-white/10 px-3 py-1 rounded-lg max-w-full" title={activeLoadingPayload.sourceName}>
                    <Globe className="w-4 h-4 shrink-0" />
                    <span className="truncate">{formatSourceTag(activeLoadingPayload.sourceName)}</span>
                  </span>
                )}
              </div>
            </div>
            <div className="ps5-robust-spinner !w-10 !h-10 !border-4" />
            <p className="text-sm text-ps-blue font-medium tracking-wide">{t("app.loading.subtitle", "LAUNCHING PAYLOAD...")}</p>
          </div>
        </div>
      )}
      {showLogs && (
        <div className="fixed inset-0 z-[9999] bg-[#08080a] flex flex-col animate-in fade-in duration-300">
          <div className="p-6 md:p-8 border-b border-white/10 flex items-center justify-between bg-[#08080a]/95 backdrop-blur-xl sticky top-0 z-10">
            <div className="flex items-center space-x-4">
              <Terminal className="w-8 h-8 text-ps-blue" />
              <h3 className="text-3xl font-black text-white uppercase italic tracking-tighter">{t("app.logs.title", "Logs")}</h3>
            </div>
            <button
              onClick={() => setShowLogs(false)}
              className="p-4 rounded-2xl bg-white/5 hover:bg-red-600 hover:text-white transition-all border border-white/10 group"
            >
              <X className="w-8 h-8 transition-transform group-hover:rotate-90" />
            </button>
          </div>
          <div className="flex-1 overflow-hidden bg-black/20">
            <LogViewer logs={logs} />
          </div>
        </div>
      )}
    </div>
  )
}

export default App
