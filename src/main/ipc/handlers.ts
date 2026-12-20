import type { AttachmentStore } from '../attachments/attachment-store'
import type { DatabaseSync } from 'node:sqlite'
import type { AppInfo, InvokeHandlers } from '@shared/contract'
import type { RemoteStatus } from '@shared/program'
import type { TourPart, TourState } from '@shared/tour'
import type { UpdateCheckResult, UpdateState } from '@shared/updates'
import { appleSyncHandlers, type AppleSyncHandlerDeps } from './apple-sync-handlers'
import { canvaHandlers, type CanvaDeps } from './canva-handlers'
import { projectorHandlers, type ProjectorDeps } from './projector-handlers'
import type { ImportService } from '../import/import-service'
import { getLibraryStats } from '../library/stats'
import type { PlayerSession } from '../session/player-session'
import { libraryHandlers } from './library-handlers'
import { programHandlers } from './program-handlers'
import { tourHandlers } from './tour-handlers'
import { updateHandlers } from './update-handlers'
import type { SettingsStore } from '../settings/settings-store'

export interface Dialogs {
  pickMusic(): Promise<string[]>
  pickAppleLibrary(): Promise<string | null>
  pickPdf(): Promise<string | null>
  pickImage(): Promise<string | null>
}

export interface HandlerDeps {
  db: DatabaseSync
  settings: SettingsStore
  appInfo: () => AppInfo
  importer: Pick<ImportService, 'run' | 'cancel' | 'previewApple' | 'checkPlaylistConflicts'>
  dialogs: Dialogs
  player: PlayerSession
  // Whether a file is on disk (the program pre-check); defaults to the real file system.
  fileExists?: (path: string) => boolean
  // The remote's media keys (spec §7.4); reported off when absent.
  remote?: { status(): RemoteStatus; requestAccess(): RemoteStatus; restart(): void }
  // The projector window (spec §8); reported off when absent.
  projector?: ProjectorDeps
  // A dance's PDF and slide image (0.3.0 spec §3.6, §3.7); attaching fails when absent.
  attachments?: Pick<
    AttachmentStore,
    | 'attachPdf'
    | 'removePdf'
    | 'pdfPath'
    | 'pdfInfo'
    | 'attachImage'
    | 'removeImage'
    | 'imagePath'
    | 'imageInfo'
    | 'slideShows'
    | 'setSlideSource'
    | 'deleteUnreferenced'
  >
  // Opens a file in the system's default application; resolves to an error message, or ''.
  openPath?: (path: string) => Promise<string>
  // Canva decks and slide captures (spec §8.3); adding or linking fails when absent.
  canva?: CanvaDeps
  // Sync with Apple Music (sync spec); reported off when absent.
  appleSync?: AppleSyncHandlerDeps
  // The guided tour's mode (tour spec §4.1): entering and leaving a tour, and the part a window
  // is on. Absent in tests that don't tour: start and leave then do nothing.
  tour?: {
    start(part: TourPart): void
    leave(): void
    state(): TourState
    // False in the end-to-end tests (FDP_TOUR_OFFER=off), so the launch offer doesn't cover the app.
    offerEnabled?: boolean
  }
  // The in-app updater (updates spec §5); idle and unsupported when absent.
  updates?: {
    getState(): UpdateState
    checkNow(): Promise<UpdateCheckResult>
    install(): void
  }
  // Opens the app's page in the Microsoft Store (the Store version's "update"); absent elsewhere.
  openStore?: () => void
  // Called after every change to songs, dances, playlists, favorites or holding.
  onLibraryChanged: () => void
  // Called after every change to programs or their items.
  onProgramsChanged: () => void
}

export function createHandlers(deps: HandlerDeps): InvokeHandlers {
  return {
    'app:getInfo': () => deps.appInfo(),
    'settings:getAll': () => deps.settings.getAll(),
    'settings:set': (key, value) => {
      deps.settings.set(key, value)
      return deps.settings.getAll()
    },
    'import:pickMusic': () => deps.dialogs.pickMusic(),
    'import:pickAppleLibrary': () => deps.dialogs.pickAppleLibrary(),
    'import:previewApple': (xmlPath) => deps.importer.previewApple(xmlPath),
    'import:checkPlaylistConflicts': (ids) => deps.importer.checkPlaylistConflicts(ids),
    'import:start': (request) => deps.importer.run(request),
    'import:cancel': () => deps.importer.cancel(),
    'library:stats': () => getLibraryStats(deps.db),
    ...libraryHandlers(deps),
    ...programHandlers(deps),
    ...tourHandlers(deps),
    ...updateHandlers(deps),
    ...projectorHandlers(deps),
    ...canvaHandlers(deps),
    ...appleSyncHandlers(deps)
  }
}
