import { useCallback, useEffect, useEffectEvent, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { KeyPalette } from '../palette/KeyPalette'
import { createKeySet, DEFAULT_KEY_SET_SETTINGS, isKeySet, isPartPreset } from '../palette/keySets'
import type { KeySetId, KeySetSettings } from '../palette/keySets'
import { keySetPlacing } from '../palette/keySetText'
import type { KeySetPaletteState } from '../palette/KeySetPanel'
import { useKeyPlacement } from '../placement/useKeyPlacement'
import { PlacementPreview } from '../placement/PlacementPreview'
import { useKeyLifecycle } from '../lifecycle/useKeyLifecycle'
import { attachLifecycleShortcuts } from '../lifecycle/shortcuts'
import '../lifecycle/lifecycle.css'
import type { LegendFontRenderSpec } from '../../../core/rendering/types'
import { resolveLegendFontPreset } from '../../../shared/legend-fonts/registry'
import type { LegendFontPreferenceControl, LegendFontPreset } from '../../../shared/legend-fonts/registry'
import type { InspectorTab } from '../inspector/inspectorNavigation'
import { layoutItems } from '../../../core/model/items'
import type { KeyboardLayout } from '../../../core/model/layout'
import { countParts, itemIdsText } from '../../../shared/i18n/itemCount'
import type { SelectionState } from '../../../core/editor/selectionState'
import type { Anchor } from '../../../core/geometry/rect'
import { computeSelectionBounds } from '../../../core/geometry/selection'
import { VIEWPORT_TOKENS as T } from '../../../core/viewport/tokens'
import type { ViewportState } from '../../../core/viewport/types'
import { ballGrainAt } from '../../../core/rendering/partVisual'
import { deriveViewBox, fitViewportToBounds, panViewport, worldPointToViewport, zoomViewportAtWorldPoint } from '../../../core/viewport/viewport'
import { easeOutCubic, selectionRevealShift } from '../phone/revealSelection'
import { PhoneToast } from '../phone/PhoneToast'
import { IconTooltips } from '../../../shared/ui/IconTooltips'
import { DEFAULT_LEGEND_FONT } from '../../../core/rendering/tokens'
import { LayoutArtwork } from '../rendering/LayoutArtwork'
import { screenTextPixels } from '../rendering/textPixels'
import { MarqueeOverlay } from '../selection/MarqueeOverlay'
import { EditorSelectionOverlay } from '../selection/EditorSelectionOverlay'
import { SnapCornerMarker } from '../selection/SnapCornerMarker'
import type { HoverTarget } from '../selection/interactions'
import { useLayoutEditor } from '../editor/useLayoutEditor'
import { EditorControlOverlay } from '../controls/EditorControlOverlay'
import { TransformHudControls } from '../controls/EditorTransformToolbar'
import { KeyInspector } from '../inspector/KeyInspector'
import type { TransformMode } from '../controls/types'
import { GridLayer } from './GridLayer'
import { useViewport } from './useViewport'
import { attachPointerFocusMark } from './pointerFocus'
import './viewport.css'
import './desk.css'
import { DocumentDialog } from '../io/DocumentDialog'
import type { ImportInput, ImportSample } from '../io/importSession'
import { IssueMessage } from '../io/IssueList'
import type { TomlImportIssue } from '../../../core/io/toml/types'
import { ExportDialog } from '../io/ExportDialog'
import { DOCUMENT_ACTION_ICONS, DOCUMENT_ACTIONS, type DocumentAction } from '../io/documentActions'
import { CanvasControlDescription, ControlsCheatList } from './ControlsCheatSheet'
import { AboutPopover, PlaygroundNavActions } from './PlaygroundChrome'
import { useSiteNavSlots } from '../../../shared/ui/siteNavSlots'
import { FloatingSheet } from '../../../shared/ui/FloatingSheet'
import { MenuButton, MenuSection, MobileTopBar, PopupMenu } from '../../../shared/ui/MobileTopBar'
import { StudioIcon } from '../../../shared/ui/StudioIcon'
import { matchesMedia, PHONE_MEDIA_QUERY, useMediaQuery } from '../../../shared/ui/useMediaQuery'
import { AddKeyButton, AddKeyFab, PhoneCanvasToolbar, PlacementBanner, type CanvasTool } from '../phone/PhoneCanvasControls'
import '../phone/phone.css'
import { TemplateDialog } from '../templates/TemplateDialog'
import { createClipboardWriter } from '../io/browserIo'
import type { ExportSnapshot } from '../io/exportSession'
import { useTranslation } from 'react-i18next'
import { useLanguageGuard } from '../../../shared/i18n/languageContext'
import type { UiMessageDescriptor } from '../feedback/uiMessageDescriptor'
import { attachPointerOwnershipCoordinator } from '../pointer/ownership'
import type { PointerOwnershipController, PointerOwnershipState, TouchNavigationCancelReason } from '../pointer/ownership'
import type { CancelablePointerInteractionController } from '../pointer/cancelReason'
import type { EdgeAutoPanStatus, LiveViewportBridge } from './edgeAutoPan'
import { ESCAPE_RANK, useEscapeLayer } from '../../../shared/ui/escapeLayers'

/**
 * What the Playground page gives the editor: the page name and the site's parts of the phone menu, and the
 * About contents (a sheet on a phone, a popover in the PC navigation). With it, the PC layout fills the screen
 * below the site navigation and puts its actions there.
 */
export interface PhoneChrome {
  readonly pageTitle: string
  /** The menu's "Pages" section. */
  readonly pagesMenu: ReactNode
  /** The bottom of the menu: language and external links. */
  readonly menuFooter: ReactNode
  /** Contents of the "About this page" sheet. */
  readonly about: ReactNode
}

type PhoneSheet = 'add' | 'detail' | 'help' | 'about'

/** The file actions as items of the phone menu. */
function DocumentMenuItems({ disabled, onChoose }: { disabled: boolean; onChoose: (action: DocumentAction) => void }) {
  const { t } = useTranslation()
  return <>{DOCUMENT_ACTIONS.map(action => <MenuButton key={action} icon={DOCUMENT_ACTION_ICONS[action]} data-menu-item={action}
    disabled={disabled} data-inspector-navigation="" data-lifecycle-intent=""
    onClick={() => onChoose(action)}>{t(`document.menuItems.${action}`)}</MenuButton>)}</>
}

type DocumentModal = { session: object; token: object
  /** Opened from the phone menu, so Back leads there. */
  fromMenu?: boolean } & (
  | { kind: 'new' | 'import' | 'template'; input?: ImportInput }
  | { kind: 'export'; snapshot: ExportSnapshot })

export function EditorViewport({ layout, initialState, initialSelection, initialHover,
  initialTransformMode, initialAnchor, legendFont, fontPreference, initialInspectorTab,
  exportLegendFont = legendFont, exportFontPreset,
  label, showSelectionStatus = false, showMoveStatus = false, showTransformStatus = false,
  showInspector = false, showLifecycleStatus = false, showTouchStatus = false,
  onLayoutChange, importSamples = [], documentSession, initialImport, initialImportIssues, phone }: {
  documentSession?: object
  /** Enables the phone layout, used while the screen is at most 900px wide (PHONE_MEDIA_QUERY). */
  phone?: PhoneChrome
  /**
   * Opens the Import dialog with this input already validated, so replacing still needs confirmation:
   * on mount, and again whenever a new input object arrives while no dialog is open.
   */
  initialImport?: ImportInput
  /**
   * Issues of a layout that was imported before mount without the Import dialog. The mount then
   * announces the import as the dialog would, with these Warnings, until the next message replaces it,
   * and fits the layout into the canvas once the canvas has its first size, as an import through
   * the dialog does.
   */
  initialImportIssues?: readonly TomlImportIssue[]
  importSamples?: readonly ImportSample[]
  legendFont?: LegendFontRenderSpec
  exportLegendFont?: LegendFontRenderSpec
  exportFontPreset?: LegendFontPreset
  fontPreference?: LegendFontPreferenceControl
  initialInspectorTab?: InspectorTab
  layout: KeyboardLayout
  initialState?: ViewportState
  initialSelection?: SelectionState
  initialHover?: HoverTarget
  initialTransformMode?: TransformMode
  initialAnchor?: Anchor
  label?: string
  showSelectionStatus?: boolean
  showMoveStatus?: boolean
  showTransformStatus?: boolean
  showInspector?: boolean
  showLifecycleStatus?: boolean
  showTouchStatus?: boolean
  onLayoutChange?: (layout: KeyboardLayout) => void
}) {
  const { t } = useTranslation()
  const effectiveLabel = label ?? t('viewport.label')
  const phoneScreen = useMediaQuery(PHONE_MEDIA_QUERY)
  const phoneLayout = !!phone && phoneScreen
  // On a phone the Playground opens fitted to the layout, whatever the stored view was.
  const [phoneAtMount] = useState(() => !!phone && matchesMedia(PHONE_MEDIA_QUERY))
  const id = useId()
  const namespace = 'viewport-' + id
  const [document, setDocument] = useState(() => ({ external: documentSession, layout: structuredClone(layout), token: {}, number: 1 }))
  // External fixture replacement uses the same explicit session boundary; normal edits do not.
  if (document.external !== documentSession) setDocument({ external: documentSession, layout: structuredClone(layout), token: {}, number: document.number + 1 })
  const session = document.token
  const sessionLayout = document.layout
  const liveSession = useRef(session)
  useLayoutEffect(() => { liveSession.current = session }, [session])
  const [modal, setModal] = useState<DocumentModal | undefined>(() => initialImport
    && { kind: 'import', session: document.token, token: {}, input: initialImport })
  const [receivedImport, setReceivedImport] = useState(initialImport)
  if (receivedImport !== initialImport) {
    setReceivedImport(initialImport)
    if (initialImport && !modal) setModal({ kind: 'import', session, token: {}, input: initialImport })
  }
  const [clipboardWriter] = useState(createClipboardWriter)
  const modalLive = useRef(modal)
  if (modal && modal.session !== session) setModal(undefined)
  useLayoutEffect(() => { modalLive.current = modal?.session === session ? modal : undefined }, [modal, session])
  const menuTrigger = useRef<HTMLButtonElement>(null)
  const [initialNotice] = useState(() => initialImportIssues && { message: {
    code: 'document-imported', kind: 'status',
    values: { keys: layout.keys.length, parts: layout.parts.length, groups: layout.groups.length, tags: layout.tags.length },
  } satisfies UiMessageDescriptor, issues: initialImportIssues.filter(issue => issue.severity === 'warning') })
  const [notification, setNotification] = useState<UiMessageDescriptor | undefined>(initialNotice?.message)
  const [imeComposing, setImeComposing] = useState(false)
  const imeComposingLive = useRef(false)
  // The session whose layout has been fitted. A new session from the dialogs is fitted once; the first
  // session is fitted only when it was imported before mount, not when it was restored or given.
  const fittedSession = useRef<object | undefined>(initialImportIssues === undefined && !phoneAtMount ? session : undefined)
  const [draftRevision, setDraftRevision] = useState(0)
  const lifecycleIntent = useRef(false)
  const placementActive = useRef<() => boolean>(() => false)
  const ownershipController = useRef<PointerOwnershipController | undefined>(undefined)
  const [pointerOwnership, setPointerOwnership] = useState<PointerOwnershipState>({
    owner: { kind: 'idle' }, touches: [], driverPointerIds: [],
  })
  const [multiSelectState, setMultiSelectState] = useState(() => ({ session, enabled: false }))
  if (multiSelectState.session !== session) setMultiSelectState({ session, enabled: false })
  const multiSelectMode = multiSelectState.session === session && multiSelectState.enabled
  const multiSelectModeLive = useRef(multiSelectMode)
  useLayoutEffect(() => { multiSelectModeLive.current = multiSelectMode }, [multiSelectMode])
  const getMultiSelectMode = useCallback(() => multiSelectModeLive.current, [])
  const [panToolState, setPanToolState] = useState(() => ({ session, enabled: false }))
  if (panToolState.session !== session) setPanToolState({ session, enabled: false })
  const panTool = panToolState.session === session && panToolState.enabled
  const panToolLive = useRef(panTool)
  useLayoutEffect(() => { panToolLive.current = panTool }, [panTool])
  // The "Move view" tool gives way to key placement, which needs the same press.
  const isPanTool = useCallback(() => panToolLive.current && !placementActive.current(), [])
  const canvasTool: CanvasTool = panTool ? 'pan' : multiSelectMode ? 'multi' : 'select'
  const setCanvasTool = (tool: CanvasTool) => {
    setMultiSelectState({ session, enabled: tool === 'multi' })
    setPanToolState({ session, enabled: tool === 'pan' })
  }
  const [edgeAutoPan, setEdgeAutoPan] = useState<EdgeAutoPanStatus>({ active: false, velocity: { x: 0, y: 0 } })
  const handleEdgeAutoPanChange = useCallback((status: EdgeAutoPanStatus) => setEdgeAutoPan(status), [])
  const ownershipBridge = useMemo(() => ({
    claim: (kind: Parameters<PointerOwnershipController['claim']>[0], pointerId?: number) =>
      ownershipController.current?.claim(kind, pointerId) ?? false,
    release: (kind: Parameters<PointerOwnershipController['release']>[0], pointerId?: number) =>
      ownershipController.current?.release(kind, pointerId),
    canStartDocumentPointer: (pointerId: number, pointerType: string) =>
      ownershipController.current?.canStartDocumentPointer(pointerId, pointerType) ?? false,
  }), [])
  const handleMousePanOwnershipChange = useCallback((pointerId: number, owned: boolean) => {
    if (owned) return ownershipBridge.claim('viewport-mouse-pan', pointerId)
    ownershipBridge.release('viewport-mouse-pan', pointerId)
    return true
  }, [ownershipBridge])
  const handleTouchNavigationCancelRequested = useCallback((reason: TouchNavigationCancelReason) => {
    ownershipController.current?.cancelTouchNavigation(reason)
  }, [])
  const viewport = useViewport(initialState, session, () => !!modalLive.current, {
    onMousePanOwnershipChange: handleMousePanOwnershipChange,
    onTouchNavigationCancelRequested: handleTouchNavigationCancelRequested,
    isPanTool,
  })
  const { svgRef, state, size, measured, update, panAppearance } = viewport
  const viewportBridge = useMemo<LiveViewportBridge>(() => ({
    getState: viewport.getState,
    getSize: viewport.getSize,
    setState: update,
    clientToViewportLocal: viewport.clientToViewportLocal,
    clientToWorld: viewport.clientToWorld,
  }), [update, viewport.clientToViewportLocal, viewport.clientToWorld, viewport.getSize, viewport.getState])
  const viewportInteractionIsActive = viewport.isInteractionActive
  const interactionControllers = useRef<{
    getMove: () => CancelablePointerInteractionController | undefined
    getControl: () => CancelablePointerInteractionController | undefined
  }>({ getMove: () => undefined, getControl: () => undefined })
  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return
    const controller = attachPointerOwnershipCoordinator(svg, window, {
      isPlacementActive: () => placementActive.current(),
      getMoveController: () => interactionControllers.current.getMove(),
      getControlController: () => interactionControllers.current.getControl(),
      getTouchNavigationController: viewport.getTouchNavigationController,
      isPanToolActive: isPanTool,
      onStateChange: setPointerOwnership,
    })
    ownershipController.current = controller
    return () => {
      controller.detach()
      if (ownershipController.current === controller) ownershipController.current = undefined
    }
  }, [isPanTool, session, svgRef, viewport.getTouchNavigationController])
  // Set once the phone sheets' state is known, further down.
  const keyTapLive = useRef<(tap: { readonly pointerType: string; readonly wasSelected: boolean }) => void>(() => {})
  const handleKeyTap = useCallback((tap: { readonly pointerType: string; readonly wasSelected: boolean }) => keyTapLive.current(tap), [])
  const editor = useLayoutEditor(svgRef, sessionLayout, initialSelection, initialHover, onLayoutChange,
    { documentSession: session, pixelsPerU: state.pixelsPerU, initialTransformMode, initialAnchor, legendFont,
      pointerOwnership: ownershipBridge,
      getMultiSelectMode, viewport: viewportBridge, onEdgeAutoPanChange: handleEdgeAutoPanChange, onKeyTap: handleKeyTap,
      isExternallyBlocked: () => !!modalLive.current || placementActive.current() || viewportInteractionIsActive() || isPanTool() })
  const { effectiveLayout, formalLayout, visual, selection, hover, movePhase, history, issues,
    controls, controlGesture, controlHover, interactionActive } = editor
  const lifecycle = useKeyLifecycle(sessionLayout, editor, () => setDraftRevision(value => value + 1), session)
  const placement = useKeyPlacement({ svgRef, documentSession: session, getSettings: () => editor.getLayout().editor,
    isBlocked: () => !!modalLive.current || editor.isOwnInteractionActive() || viewportInteractionIsActive(), commit: lifecycle.add,
    viewport: viewportBridge,
    onOwnershipChange: owned => {
      if (owned) ownershipBridge.claim('placement')
      else ownershipBridge.release('placement')
    },
    onCancel: () => { lifecycleIntent.current = false } })
  // Here rather than in the palette, which goes away when it closes: kept while the page is open.
  const [keySetSettings, setKeySetSettings] = useState(DEFAULT_KEY_SET_SETTINGS)
  const placingItem = placement.appearance.preset
  const placingSet = placingItem && isKeySet(placingItem) ? placingItem : undefined
  const [currentSetId, setCurrentSetId] = useState<KeySetId>('blank')
  if (placingSet && placingSet.id !== currentSetId) setCurrentSetId(placingSet.id)
  const keySets: KeySetPaletteState = { selectedId: placingSet?.id, currentId: currentSetId, settings: keySetSettings, phase: placingSet ? placement.appearance.phase : 'idle',
    onSettingsChange: (next: KeySetSettings) => {
      setKeySetSettings(next)
      if (placingSet) placement.updateItem(createKeySet(placingSet.id, next))
    } }
  const placementBanner = placement.active && placingItem && <PlacementBanner cancel={placement.cancel}
    {...(isKeySet(placingItem) ? { text: keySetPlacing(placingItem, t) }
      : { preset: isPartPreset(placingItem) ? t(`palette.parts.${placingItem.part}`) : placingItem.label })} />
  useLayoutEffect(() => {
    placementActive.current = placement.isActive
    interactionControllers.current = { getMove: editor.getMoveController, getControl: editor.getControlController }
  }, [editor.getControlController, editor.getMoveController, placement.isActive])
  useEffect(() => {
    const svg = svgRef.current
    return svg ? attachPointerFocusMark(svg) : undefined
  }, [session, svgRef])
  const editorInteractionIsActive = editor.isInteractionActive
  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return
    return attachLifecycleShortcuts({ svg, keyboard: window,
      isBlocked: () => editorInteractionIsActive() || viewportInteractionIsActive(),
      copy: lifecycle.copy, paste: lifecycle.paste, remove: lifecycle.remove })
  }, [editorInteractionIsActive, lifecycle.copy, lifecycle.paste, lifecycle.remove, svgRef, viewportInteractionIsActive])
  const viewportInteractionActive = viewport.interaction.kind !== 'idle'
  const busy = interactionActive || placement.active || viewportInteractionActive
  const ioBusy = interactionActive || placement.pointerActive || viewportInteractionActive
  const isOwnInteractionActive = editor.isOwnInteractionActive
  const isPlacementPointerActive = placement.isPointerActive
  const languageGuard = useCallback(() => !!modalLive.current || imeComposingLive.current
    || isOwnInteractionActive() || isPlacementPointerActive() || viewportInteractionIsActive(),
  [isOwnInteractionActive, isPlacementPointerActive, viewportInteractionIsActive])
  useLanguageGuard(ioBusy || !!modal || imeComposing, languageGuard)
  const openDocumentDialog = (kind: DocumentAction, fromMenu = false) => {
    if (modalLive.current || editor.isOwnInteractionActive() || placement.isPointerActive()
      || viewportInteractionIsActive()) return
    placement.cancel()
    setDraftRevision(value => value + 1)
    const next: DocumentModal = kind === 'export'
      ? { kind, session, token: {}, fromMenu, snapshot: { layout: structuredClone(editor.getLayout()), revision: editor.getDocumentRevision() } }
      : { kind, session, token: {}, fromMenu }
    modalLive.current = next
    setModal(next)
  }
  const closeDocumentDialog = () => {
    modalLive.current = undefined
    setModal(undefined)
    requestAnimationFrame(() => {
      if (!modalLive.current && menuTrigger.current?.isConnected) menuTrigger.current.focus({ preventScroll: true })
    })
  }
  useEffect(() => () => { modalLive.current = undefined }, [])
  useEffect(() => {
    const clear = () => { lifecycleIntent.current = false }
    window.addEventListener('pointerup', clear)
    window.addEventListener('pointercancel', clear)
    window.addEventListener('lostpointercapture', clear)
    window.addEventListener('blur', clear)
    return () => {
      window.removeEventListener('pointerup', clear)
      window.removeEventListener('pointercancel', clear)
      window.removeEventListener('lostpointercapture', clear)
      window.removeEventListener('blur', clear)
    }
  }, [])
  // World bounds of every key and part, rotated ones included. Fit layout and the fit after an import share this.
  const { keys: formalKeys, parts: formalParts } = formalLayout
  const bounds = useMemo(() => computeSelectionBounds(layoutItems({ keys: formalKeys, parts: formalParts })), [formalKeys, formalParts])
  const fitLayout = useCallback(() => update(fitViewportToBounds(bounds, size)), [bounds, size, update])
  useEffect(() => {
    // Waits for the canvas's measured size: fitting the placeholder size would centre on the wrong point.
    if (fittedSession.current === session || !measured || size.width <= 0 || size.height <= 0
      || editor.formalSession !== session) return
    fittedSession.current = session
    fitLayout()
  }, [editor.formalSession, fitLayout, measured, session, size])
  const box = deriveViewBox(state, size)
  const zoom = (factor: number) => update(zoomViewportAtWorldPoint(state, state.pixelsPerU * factor, state.centerWorld))
  const controlHoverType = controlHover?.type ?? 'none'
  const resizeCursor = controlHover?.type === 'resize-handle' ? controlHover.handle : 'none'
  const isCurrentModal = (current: DocumentModal) => liveSession.current === session && modalLive.current?.token === current.token
  const replaceFromModal = (current: DocumentModal, next: KeyboardLayout) => {
    if (!isCurrentModal(current)) return false
    // Consume before state updates: stale or duplicate callbacks cannot replace twice.
    modalLive.current = undefined
    const owned = structuredClone(next)
    editor.replaceDocument(owned)
    lifecycle.replaceSession(owned)
    setDocument({ external: documentSession, layout: owned, token: {}, number: document.number + 1 })
    setNotification({ code: current.kind === 'new' ? 'document-new' : current.kind === 'template' ? 'document-template' : 'document-imported', kind: 'status',
      values: { keys: owned.keys.length, parts: owned.parts.length, groups: owned.groups.length, tags: owned.tags.length } })
    onLayoutChange?.(owned)
    return true
  }
  const [menuOpen, setMenuOpen] = useState(false)
  /** The menu item whose screen Back was pressed in: it takes the focus as the menu opens again. */
  const [menuReturn, setMenuReturn] = useState<string>()
  const [moreOpen, setMoreOpen] = useState(false)
  const [sheet, setSheet] = useState<PhoneSheet | undefined>(undefined)
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>(initialInspectorTab ?? 'selection')
  // The PC add-key card. As the old palette did, it opens by itself for a document with nothing on it.
  const [addState, setAddState] = useState(() => ({ session, open: !phoneAtMount && layoutItems(sessionLayout).length === 0 }))
  if (addState.session !== session) setAddState({ session, open: layoutItems(sessionLayout).length === 0 })
  const addOpen = !phoneLayout && addState.session === session && addState.open
  const addButtonRef = useRef<HTMLButtonElement>(null)
  const addCardRef = useRef<HTMLElement>(null)
  const navSlots = useSiteNavSlots()
  // Fine controls: one detail at a time on a phone. While they are open a new selection updates them
  // instead of opening the detail sheet; opening them closes the sheet, and opening the sheet closes them.
  const [fineState, setFineState] = useState(() => ({ session, open: false }))
  if (fineState.session !== session) setFineState({ session, open: false })
  const fineOpen = fineState.session === session && fineState.open
  // The detail sheet follows the selection: a new selection opens it on its first tab, and clearing the
  // selection closes it unless it is showing groups and tags or settings. Clearing it closes the fine controls.
  const selectionKey = selection.selectedKeyIds.join('\n')
  const [seenSelection, setSeenSelection] = useState(selectionKey)
  // Opening waits for the gesture that selected to end, so the sheet never rises under a finger that is
  // still down (a drag, or the click that follows a tap).
  const [detailPending, setDetailPending] = useState(false)
  if (seenSelection !== selectionKey) {
    setSeenSelection(selectionKey)
    if (phoneLayout && selection.selectedKeyIds.length > 0) {
      if (sheet !== 'detail') setDetailPending(true)
    } else {
      setDetailPending(false)
      if (fineOpen) setFineState({ session, open: false })
      if (phoneLayout && sheet === 'detail' && inspectorTab === 'selection') setSheet(undefined)
    }
  }
  // A finger tap on a key that was already selected opens the closed detail sheet again: the selection does
  // not change, so the rule above would not. A drag is not a tap, and the Multi-select tool reports none.
  useLayoutEffect(() => {
    keyTapLive.current = tap => {
      if (tap.pointerType === 'touch' && tap.wasSelected && phoneLayout && sheet !== 'detail') setDetailPending(true)
    }
  })
  const [revealRequest, setRevealRequest] = useState(0)
  if (detailPending && !busy) {
    setDetailPending(false)
    if (fineOpen) setRevealRequest(value => value + 1)
    else if (phoneLayout && sheet !== 'detail') {
      setSheet('detail'); setInspectorTab('selection'); setRevealRequest(value => value + 1)
    }
  }
  const setFineOpen = (open: boolean) => {
    setFineState({ session, open })
    if (!open) return
    setDetailPending(false)
    if (sheet === 'detail') setSheet(undefined)
    setRevealRequest(value => value + 1)
  }
  const detailSheetRef = useRef<HTMLElement>(null)
  const canvasTopRef = useRef<HTMLDivElement>(null)
  const revealFrame = useRef(0)
  // Moves the view, without zooming, so the selection shows between what covers the canvas: the switch
  // (and the fine controls) above, and the detail sheet, or the bottom toolbar, below. It stays put when
  // the selection already shows.
  const revealSelection = useEffectEvent(() => {
    const svg = svgRef.current
    if (!svg) return
    const sheetElement = detailSheetRef.current
    const cover = sheetElement && !sheetElement.hidden ? sheetElement
      : fineOpen ? svg.parentElement?.querySelector('.phone-canvas-toolbar') : undefined
    if (!cover) return
    const selected = new Set(selection.selectedKeyIds)
    const bounds = computeSelectionBounds(layoutItems(editor.getLayout()).filter(item => selected.has(item.id)))
    if (!bounds) return
    const start = viewport.getState()
    const canvasSize = viewport.getSize()
    const canvasTop = svg.getBoundingClientRect().top
    const margin = 12
    const shift = selectionRevealShift({
      top: worldPointToViewport(start, canvasSize, { x: bounds.minX, y: bounds.minY }).y,
      bottom: worldPointToViewport(start, canvasSize, { x: bounds.maxX, y: bounds.maxY }).y,
      visibleTop: Math.max(0, (canvasTopRef.current?.getBoundingClientRect().bottom ?? canvasTop) - canvasTop) + margin,
      visibleBottom: cover.getBoundingClientRect().top - canvasTop - margin,
    })
    if (shift === 0) return
    cancelAnimationFrame(revealFrame.current)
    if (matchesMedia('(prefers-reduced-motion: reduce)')) { update(panViewport(start, { x: 0, y: -shift })); return }
    const began = performance.now()
    const step = (now: number) => {
      // A gesture or a dialog takes over the view: stop where it is.
      if (viewport.isInteractionActive() || editor.isInteractionActive() || modalLive.current) return
      const progress = Math.min(1, (now - began) / 240)
      update(panViewport(start, { x: 0, y: -shift * easeOutCubic(progress) }))
      if (progress < 1) revealFrame.current = requestAnimationFrame(step)
    }
    revealFrame.current = requestAnimationFrame(step)
  })
  useEffect(() => { if (revealRequest > 0) revealSelection() }, [revealRequest])
  useEffect(() => () => cancelAnimationFrame(revealFrame.current), [])
  // Counts the choices in the menu: choosing the sheet that is already open moves the focus to it as well.
  const [menuSheetRequest, setMenuSheetRequest] = useState(0)
  const openSheet = (next: PhoneSheet) => {
    if (sheet === 'add' && next !== 'add') placement.cancel()
    if (next === 'detail' && fineOpen) setFineState({ session, open: false })
    setSheet(next)
  }
  const closeSheet = () => {
    if (sheet === 'add') placement.cancel()
    setSheet(undefined)
  }
  const openMenuSheet = (next: 'help' | 'about') => { setMenuOpen(false); setMenuSheetRequest(value => value + 1); openSheet(next) }
  const chooseDocumentAction = (action: DocumentAction) => { setMenuOpen(false); openDocumentDialog(action, true) }
  const backToMenu = (item: string) => {
    modalLive.current = undefined
    setModal(undefined)
    closeSheet()
    setMenuReturn(item)
    setMenuOpen(true)
  }
  const openInspectorTab = (tab: InspectorTab) => { setInspectorTab(tab); openSheet('detail') }
  const tabLabel = (tab: InspectorTab) => String(t(`inspector.tabs.${tab}`)).replace('\n', '')
  const zoomPercent = Math.round(state.pixelsPerU / T.defaultPixelsPerU * 100)
  const resetZoom = () => update(zoomViewportAtWorldPoint(state, T.defaultPixelsPerU, state.centerWorld))
  const selectedCount = selection.selectedKeyIds.length
  // Both in the heading of the detail card (PC) and sheet (phone): what is selected, right of the title, and what to
  // do with it.
  const selectionText = selectedCount === 1 ? selection.selectedKeyIds[0] : itemIdsText(t, formalLayout, selection.selectedKeyIds)
  const selectionChip = selectedCount > 0 && <span className="phone-sheet-chip" title={selectionText}>{selectionText}</span>
  const partsSelected = countParts(formalLayout, selection.selectedKeyIds)
  /** The names of the actions say what they act on: keys, parts, or both. */
  const actionLabel = (action: 'delete' | 'duplicate' | 'copy') => t(partsSelected === 0 ? `lifecycle.${action}`
    : partsSelected === selectedCount ? `lifecycle.parts.${action}` : `lifecycle.items.${action}`)
  // Delete comes first, away from the sheet's Close.
  const keyActions = <>
    <button type="button" className="mobile-icon-button phone-delete-button" aria-label={actionLabel('delete')}
      data-inspector-navigation="" data-lifecycle-intent="" disabled={busy} onClick={lifecycle.remove}>
      <StudioIcon name="delete" /></button>
    <button type="button" className="mobile-icon-button" aria-label={actionLabel('duplicate')}
      data-inspector-navigation="" data-lifecycle-intent="" disabled={busy} onClick={lifecycle.duplicate}>
      <StudioIcon name="duplicate" /></button>
    <button type="button" className="mobile-icon-button" aria-label={actionLabel('copy')}
      data-inspector-navigation="" data-lifecycle-intent="" disabled={busy} onClick={lifecycle.copy}>
      <StudioIcon name="copy" /></button>
  </>
  const canvasSvg = <svg ref={svgRef} className="editor-viewport-svg" role="img" aria-label={t('viewport.canvas', { label: effectiveLabel })}
    tabIndex={0} aria-describedby={id + '-help'}
    viewBox={[box.x, box.y, box.width, box.height].join(' ')}
    data-placement-active={placement.active} data-pan-active={viewport.interaction.kind === 'mouse-pan'} data-pan-armed={panAppearance.armed}
    data-viewport-interaction={viewport.interaction.kind} data-pointer-owner={pointerOwnership.owner.kind}
    data-canvas-touch-count={pointerOwnership.touches.length}
    data-multi-select-mode={multiSelectMode} data-pan-tool={panTool || undefined}
    data-edge-auto-pan-active={edgeAutoPan.active}
    data-edge-auto-pan-x={edgeAutoPan.velocity.x}
    data-edge-auto-pan-y={edgeAutoPan.velocity.y}
    data-touch-driver-pointer-ids={pointerOwnership.driverPointerIds.join(',')}
    data-viewport-center-x={state.centerWorld.x} data-viewport-center-y={state.centerWorld.y}
    data-viewport-pixels-per-u={state.pixelsPerU}
    data-move-state={movePhase} data-editor-hover={hover?.type ?? 'none'}
    data-control-gesture={controlGesture.kind} data-control-hover={controlHoverType}
    data-resize-cursor={resizeCursor}
    style={{ background: visual.background.value, visibility: measured ? 'visible' : 'hidden' }}>
    {effectiveLayout.editor.showGrid && <GridLayer spacing={effectiveLayout.editor.gridSpacing} pixelsPerU={state.pixelsPerU}
      viewBox={box} background={visual.background.value} patternId={namespace + '-grid'} />}
    <g data-layer="world-artwork"><LayoutArtwork visual={visual} resourceNamespace={namespace} textPixels={screenTextPixels(state.pixelsPerU)} ballGrain={ballGrainAt(state.pixelsPerU)} /></g>
    <EditorSelectionOverlay layout={effectiveLayout} groups={visual.groups} selection={selection} hover={hover}
      pixelsPerU={state.pixelsPerU} anchorKeyId={editor.moveSnap?.anchorKeyId} />
    <MarqueeOverlay bounds={editor.marquee} pixelsPerU={state.pixelsPerU} />
    {!movePhase.endsWith('marquee') && <EditorControlOverlay visual={controls} activeTarget={controlGesture.target}
      invalid={controlGesture.kind === 'resize' && !controlGesture.candidateValid} />}
    <PlacementPreview previewKey={placement.appearance.previewKey} previewPart={placement.appearance.previewPart} setKeys={placingSet?.keys}
      position={placement.appearance.previewPosition} resourceNamespace={namespace + '-placement'} legendFont={legendFont} pixelsPerU={state.pixelsPerU} />
    <SnapCornerMarker corner={editor.moveSnap?.corner ?? placement.appearance.snappedCorner} pixelsPerU={state.pixelsPerU} />
  </svg>
  const dialogBack = phoneLayout && modal?.fromMenu ? () => backToMenu(modal.kind) : undefined
  const dialogs = <>
  {modal && modal.session === session && (modal.kind === 'new' || modal.kind === 'import') && <DocumentDialog kind={modal.kind} session={session} samples={importSamples} initialInput={modal.input}
    isCurrent={() => isCurrentModal(modal)} close={closeDocumentDialog} back={dialogBack} replace={next => replaceFromModal(modal, next)} />}
  {modal && modal.session === session && modal.kind === 'template' && <TemplateDialog legendFont={legendFont}
    isCurrent={() => isCurrentModal(modal)} close={closeDocumentDialog} back={dialogBack} replace={next => replaceFromModal(modal, next)} />}
  {modal && modal.session === session && modal.kind === 'export' && <ExportDialog session={session}
    initialSnapshot={modal.snapshot} revision={editor.documentRevision} clipboardWriter={clipboardWriter}
    exportLegendFont={exportLegendFont ?? legendFont ?? DEFAULT_LEGEND_FONT}
    exportFontPreset={exportFontPreset ?? resolveLegendFontPreset(undefined)}
    getSnapshot={() => ({ layout: structuredClone(editor.getLayout()), revision: editor.getDocumentRevision() })}
    isCurrent={() => liveSession.current === session && modalLive.current?.token === modal.token}
    close={closeDocumentDialog} back={dialogBack} showDiagnostics={showLifecycleStatus} />}
  </>
  const rootHandlers = {
    onCompositionStartCapture: () => { imeComposingLive.current = true; setImeComposing(true) },
    onCompositionEndCapture: () => { imeComposingLive.current = false; setImeComposing(false) },
    onPointerDownCapture: (event: React.PointerEvent) => {
      lifecycleIntent.current = event.target instanceof Element && !!event.target.closest('[data-lifecycle-intent]')
    },
    onPointerUpCapture: () => { queueMicrotask(() => { lifecycleIntent.current = false }) },
    onPointerCancelCapture: () => { lifecycleIntent.current = false },
    onBlurCapture: (event: React.FocusEvent) => { if (lifecycleIntent.current) event.stopPropagation() },
  }
  const importWarnings = initialNotice && notification === initialNotice.message && initialNotice.issues.length > 0 &&
    <ul className="io-notification io-import-warnings" aria-label={t('issue.importHeading')}>
      {initialNotice.issues.map((issue, index) => <li key={index} data-severity={issue.severity}>
        <strong>{t('issue.severity.warning')}</strong> · <IssueMessage issue={issue} compact /></li>)}
    </ul>
  const inspectorProps = { modalBlocked: !!modal, sessionNumber: document.number, layout: formalLayout, selection, issues,
    interactionActive: busy, commit: editor.applyKeyProperty, preview: editor.previewKeyProperty, previewDocument: editor.previewDocument, draftRevision: draftRevision + document.number,
    lifecycleGroups: lifecycle.groupActions, fontPreference, commitBulk: editor.applyBulkKeyProperties,
    commitDocument: lifecycle.commitDocument, setSelection: (next: SelectionState) => editor.selectKeyIds(next.selectedKeyIds) }
  const secondaryControls = <div className="editor-secondary-controls" inert={!!modal}>
  {showLifecycleStatus && <output className="viewport-scale-diagnostic" aria-label={t('viewport.zoomScale')}>{state.pixelsPerU.toFixed(1)} px/u</output>}
  {showSelectionStatus && <output className="selection-status" aria-label="Selection status">
    Selected: {selection.selectedKeyIds.join(', ') || 'none'} · Active: {selection.activeKeyId ?? 'none'} · Hover: {
      hover?.type === 'key' ? hover.keyId : hover?.type === 'group' ? hover.groupId : 'none'}
  </output>}
  {showMoveStatus && <output className="move-status" aria-label="Move status">
    Move: {movePhase} · History: {history.past.length} undo / {history.future.length} redo
  </output>}
  {showTransformStatus && <output className="transform-status" aria-label="Transform status">
    Mode: {editor.transformMode} · Pivot: {editor.anchor} · Gesture: {controlGesture.kind}{
      controlGesture.kind === 'resize' && !controlGesture.candidateValid ? ' (invalid)' : ''}
  </output>}
  {showLifecycleStatus && <div className="lifecycle-diagnostics" aria-label="Lifecycle diagnostics">
    <output>{t('lifecycle.clipboard')}: {lifecycle.clipboardKind
      ? t('lifecycle.clipboardSummary', { kind: t(lifecycle.clipboardKind === 'group' ? 'lifecycle.clipboardGroup' : 'lifecycle.clipboardKeys'), keys: lifecycle.clipboardKeyCount, pastes: lifecycle.pasteCount })
      : t('lifecycle.clipboardEmpty')}</output>
    <output>Document session: {document.number} · Tags: {formalLayout.tags.length}</output>
    <output>Committed document revision: {editor.documentRevision}</output>
    <output>Keys: {formalLayout.keys.length} · Groups: {formalLayout.groups.length} · Issued IDs: {lifecycle.issuedKeyCount} keys / {lifecycle.issuedGroupCount} groups</output>
    <output>Selection: {selection.selectedKeyIds.join(', ') || 'none'} · Active: {selection.activeKeyId ?? 'none'}</output>
    <output>Placement: {placement.appearance.phase} · Paste count: {lifecycle.pasteCount} · Warnings: {issues.filter(issue => issue.severity === 'warning').length}</output>
    <details><summary>Formal key IDs and positions</summary><ul>{formalLayout.keys.map(key => <li key={key.id}>{key.id}: ({key.position.x}, {key.position.y}) · {key.rotation}° · {key.shape.primary.width} × {key.shape.primary.height}u</li>)}</ul></details>
  </div>}
  {showTouchStatus && <div className="touch-diagnostics" aria-label={t('touchDebug.aria')}>
    <output>{t('touchDebug.owner', { value: t(`touchDebug.ownerValue.${pointerOwnership.owner.kind}`) })}</output>
    <output>{t('touchDebug.touchCount', { count: pointerOwnership.touches.length })}</output>
    <output>{t('touchDebug.viewport', { value: t(`touchDebug.viewportValue.${viewport.interaction.kind}`) })}</output>
    <output>{t('touchDebug.drivers', { value: pointerOwnership.driverPointerIds.join(', ') || t('touchDebug.none') })}</output>
    <output>{t('touchDebug.viewportState', {
      x: state.centerWorld.x.toFixed(4), y: state.centerWorld.y.toFixed(4), pixelsPerU: state.pixelsPerU.toFixed(2),
    })}</output>
    <output>{t('touchDebug.multiSelect', { value: t(multiSelectMode ? 'common.on' : 'common.off') })}</output>
    <output>{t('touchDebug.edgeAutoPan', {
      value: t(edgeAutoPan.active ? 'common.on' : 'common.off'),
      x: edgeAutoPan.velocity.x.toFixed(1), y: edgeAutoPan.velocity.y.toFixed(1),
    })}</output>
    <output>{t('touchDebug.controllers', {
      move: t(`touchDebug.moveValue.${movePhase.endsWith('marquee') ? 'idle' : movePhase}`),
      marquee: t(`touchDebug.moveValue.${movePhase.endsWith('marquee') ? movePhase : 'idle'}`),
      control: t(`touchDebug.controlValue.${controlGesture.kind}`),
    })}</output>
    <output>{t('touchDebug.history', { past: history.past.length, future: history.future.length })}</output>
    <output>{t('touchDebug.revision', { revision: editor.documentRevision })}</output>
    <output>{t('touchDebug.selection', {
      ids: selection.selectedKeyIds.join(', ') || t('touchDebug.none'), active: selection.activeKeyId ?? t('touchDebug.none'),
    })}</output>
  </div>}
  <CanvasControlDescription id={id + '-help'} /></div>
  const renderPhone = (chrome: PhoneChrome) => <div className="editor-viewport editor-viewport-phone" role="group"
    aria-label={effectiveLabel} data-icon-tooltips="" {...rootHandlers}>
    {dialogs}
    <IconTooltips />
    <div className="editor-phone-top" inert={!!modal}>
      <MobileTopBar title={chrome.pageTitle} menuOpen={menuOpen} menuTriggerRef={menuTrigger}
        focusItem={menuReturn} onMenuOpenChange={open => { setMenuReturn(undefined); setMenuOpen(open) }}
        menu={<>
          {chrome.pagesMenu}
          <MenuSection label={t('site.menu.file')}>
            <DocumentMenuItems disabled={ioBusy} onChoose={chooseDocumentAction} />
            <MenuButton icon="help" data-menu-item="help" data-inspector-draft-preserve=""
              onClick={() => openMenuSheet('help')}>{t('viewport.cheatSheet.open')}</MenuButton>
            <MenuButton icon="info" data-menu-item="about" data-inspector-draft-preserve=""
              onClick={() => openMenuSheet('about')}>{t('site.menu.about')}</MenuButton>
          </MenuSection>
          {chrome.menuFooter}
        </>}
        actions={<>
          <button type="button" className="mobile-icon-button" aria-label={t('transform.undo')}
            disabled={busy || history.past.length === 0} onClick={editor.undo}><StudioIcon name="undo" /></button>
          <button type="button" className="mobile-icon-button" aria-label={t('transform.redo')}
            disabled={busy || history.future.length === 0} onClick={editor.redo}><StudioIcon name="redo" /></button>
          <PopupMenu label={t('site.menu.more')} open={moreOpen} onOpenChange={setMoreOpen}>
            <MenuButton icon="paste" disabled={busy || !lifecycle.canPaste} data-inspector-navigation="" data-lifecycle-intent=""
              onClick={() => { setMoreOpen(false); lifecycle.paste() }}>{t('lifecycle.paste')}</MenuButton>
            <MenuButton icon="tag" onClick={() => { setMoreOpen(false); openInspectorTab('entities') }}>{tabLabel('entities')}</MenuButton>
            <MenuButton icon="settings" onClick={() => { setMoreOpen(false); openInspectorTab('settings') }}>{tabLabel('settings')}</MenuButton>
          </PopupMenu>
        </>} />
    </div>
    <div className="editor-viewport-main editor-phone-main" inert={!!modal}>
      <div className="canvas-region">
        {canvasSvg}
        <div ref={canvasTopRef} className="phone-canvas-top">
          {placementBanner
            || <TransformHudControls key={document.number} layout={formalLayout} selection={selection}
              mode={editor.transformMode} anchor={editor.anchor} interactionActive={busy}
              setMode={next => {
                editor.setTransformMode(next)
                // The rotation controls are taller than the size fields: keep the selection in view.
                if (fineOpen) setRevealRequest(value => value + 1)
              }} setAnchor={editor.setAnchor} fineOpen={fineOpen} onFineOpenChange={setFineOpen}
              applyNumericResize={editor.applyNumericResize} applyNumericRotation={editor.applyNumericRotation} />}
          <PhoneToast message={notification} persist={!!importWarnings}>{importWarnings}</PhoneToast>
          <PhoneToast message={lifecycle.message} />
        </div>
        <PhoneCanvasToolbar tool={canvasTool} setTool={setCanvasTool} busy={busy} zoom={{
          percent: zoomPercent, disabled: !measured || busy,
          zoomInDisabled: state.pixelsPerU >= T.maxPixelsPerU, zoomOutDisabled: state.pixelsPerU <= T.minPixelsPerU,
          zoomIn: () => zoom(T.zoomFactor), zoomOut: () => zoom(1 / T.zoomFactor), reset: resetZoom, fit: fitLayout,
        }} />
        <AddKeyFab open={sheet === 'add'} disabled={interactionActive || viewportInteractionActive} onClick={() => {
          setDraftRevision(value => value + 1)
          if (sheet === 'add') closeSheet()
          else openSheet('add')
        }} />
      </div>
    </div>
    <div className="editor-phone-sheets" inert={!!modal}>
      <FloatingSheet open={sheet === 'add'} title={t('palette.add')} closeLabel={t('common.actions.close')} onClose={closeSheet}
        className="phone-add-sheet">
        {sheet === 'add' && <KeyPalette variant="sheet" sets={keySets} cancelPlacement={placement.cancel} selectedPresetId={placingItem?.id}
          disabled={interactionActive || viewportInteractionActive}
          legendFont={legendFont} beginPalettePointer={placement.beginPalettePointer}
          handlePresetClick={(preset, event) => { setDraftRevision(value => value + 1); placement.handlePresetClick(preset, event) }} />}
      </FloatingSheet>
      <FloatingSheet open={sheet === 'detail'} title={t('inspector.title')} closeLabel={t('common.actions.close')} onClose={closeSheet}
        className="phone-detail-sheet" sheetRef={detailSheetRef} returnFocus={() => svgRef.current}
        titleExtra={selectionChip}
        actions={selectedCount > 0 && keyActions}>
        <KeyInspector {...inspectorProps} variant="sheet" tab={inspectorTab} onTabChange={setInspectorTab} />
      </FloatingSheet>
      <FloatingSheet open={sheet === 'help'} title={t('viewport.cheatSheet.open')} closeLabel={t('common.actions.close')}
        backLabel={t('common.actions.backToMenu')} onBack={() => backToMenu('help')} menuRequest={menuSheetRequest}
        onClose={closeSheet} className="phone-help-sheet" textOnly><div className="phone-cheat-list"><ControlsCheatList /></div></FloatingSheet>
      <FloatingSheet open={sheet === 'about'} title={t('site.menu.about')} closeLabel={t('common.actions.close')}
        backLabel={t('common.actions.backToMenu')} onBack={() => backToMenu('about')} menuRequest={menuSheetRequest}
        onClose={closeSheet} className="phone-about-sheet">{chrome.about}</FloatingSheet>
    </div>
    {secondaryControls}
  </div>
  const setAddOpen = (open: boolean) => {
    setDraftRevision(value => value + 1)
    if (!open) {
      placement.cancel()
      // Keeps keyboard context when a focused tile is about to disappear.
      if (addCardRef.current?.contains(globalThis.document.activeElement)) addButtonRef.current?.focus({ preventScroll: true })
    }
    setAddState({ session, open })
  }
  // The add-key card is a popup on the Escape stack: Escape closes it and focus goes back to its button.
  useEscapeLayer(addOpen, ESCAPE_RANK.popup, () => setAddOpen(false), () => addButtonRef.current)
  if (phoneLayout && phone) return renderPhone(phone)
  const navActions = <PlaygroundNavActions fileDisabled={ioBusy} fileTriggerRef={menuTrigger} onChoose={openDocumentDialog}
    busy={busy} canUndo={history.past.length > 0} canRedo={history.future.length > 0} undo={editor.undo} redo={editor.redo}
    canPaste={lifecycle.canPaste} paste={lifecycle.paste} />
  const about = phone && <AboutPopover>{phone.about}</AboutPopover>
  // In the site navigation when there is one; otherwise (a showcase) in a bar above the canvas.
  const inNav = !!navSlots.actions
  const chromeActions = inNav
    ? <>{createPortal(<div className="playground-nav-actions" key={document.number} inert={!!modal}>{navActions}</div>, navSlots.actions!)}
      {about && navSlots.brand && createPortal(<div className="playground-nav-about" inert={!!modal}>{about}</div>, navSlots.brand)}</>
    : <div className="editor-desk-bar" key={document.number} inert={!!modal}>{about}{navActions}</div>
  const deskClass = ['editor-viewport', 'editor-viewport-desk', phone ? 'editor-viewport-page' : '',
    showInspector ? 'editor-viewport-desk-with-detail' : ''].filter(Boolean).join(' ')
  return <div className={deskClass} role="group" aria-label={effectiveLabel} data-icon-tooltips="" {...rootHandlers}>
    {dialogs}
    <IconTooltips />
    {chromeActions}
    <div className="editor-viewport-main editor-desk-canvas" inert={!!modal}>
      <div className="canvas-region">
        {canvasSvg}
        <div ref={canvasTopRef} className="phone-canvas-top">
          {placementBanner
            || <TransformHudControls key={document.number} layout={formalLayout} selection={selection}
              mode={editor.transformMode} anchor={editor.anchor} interactionActive={busy}
              setMode={next => {
                editor.setTransformMode(next)
                if (fineOpen) setRevealRequest(value => value + 1)
              }} setAnchor={editor.setAnchor} fineOpen={fineOpen} onFineOpenChange={setFineOpen}
              applyNumericResize={editor.applyNumericResize} applyNumericRotation={editor.applyNumericRotation} />}
          <PhoneToast message={notification} persist={!!importWarnings}>{importWarnings}</PhoneToast>
          <PhoneToast message={lifecycle.message} />
        </div>
        <PhoneCanvasToolbar tool={canvasTool} setTool={setCanvasTool} busy={busy} zoomLayout="inline" zoom={{
          percent: zoomPercent, disabled: !measured || busy,
          zoomInDisabled: state.pixelsPerU >= T.maxPixelsPerU, zoomOutDisabled: state.pixelsPerU <= T.minPixelsPerU,
          zoomIn: () => zoom(T.zoomFactor), zoomOut: () => zoom(1 / T.zoomFactor), reset: resetZoom, fit: fitLayout,
        }} />
        <div className="editor-add-key">
          <section ref={addCardRef} id={id + '-add'} className="editor-add-card phone-floating" role="dialog" aria-modal="false"
            aria-labelledby={id + '-add-title'} hidden={!addOpen}>
            <header className="editor-card-header">
              <h2 id={id + '-add-title'} className="editor-card-title">{t('palette.add')}</h2>
              <button type="button" className="mobile-icon-button" aria-label={t('common.actions.close')}
                data-inspector-navigation="" data-lifecycle-intent="" onClick={() => setAddOpen(false)}><StudioIcon name="close" /></button>
            </header>
            {addOpen && <KeyPalette sets={keySets} cancelPlacement={placement.cancel} selectedPresetId={placingItem?.id}
              disabled={interactionActive || viewportInteractionActive}
              legendFont={legendFont} beginPalettePointer={placement.beginPalettePointer}
              handlePresetClick={(preset, event) => { setDraftRevision(value => value + 1); placement.handlePresetClick(preset, event) }} />}
          </section>
          <AddKeyButton buttonRef={addButtonRef} open={addOpen} disabled={interactionActive || viewportInteractionActive}
            onClick={() => setAddOpen(!addOpen)} />
        </div>
      </div>
    </div>
    {showInspector && <section className="editor-detail-card" aria-labelledby={id + '-detail-title'} inert={!!modal}>
      <header className="editor-card-header">
        <h2 id={id + '-detail-title'} className="editor-card-title">{t('inspector.title')}</h2>
        {selectionChip}
        {selectedCount > 0 && <div className="editor-card-actions">{keyActions}</div>}
      </header>
      <div className="editor-detail-body">
        <KeyInspector {...inspectorProps} variant="card" tab={inspectorTab} onTabChange={setInspectorTab} />
      </div>
    </section>}
    {secondaryControls}
  </div>
}
