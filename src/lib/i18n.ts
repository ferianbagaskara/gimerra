import type {
  BacklogStatus,
  Language,
  MyRating,
  PlayPriority,
} from '../types/game';

export interface I18nStrings {
  // UX comfort and demo
  tryDemo: string;
  demoTitle: string;
  demoDescription: string;
  exitDemo: string;
  demoBlocked: string;
  demoStorageError: string;
  demoExitError: string;
  demoHint: string;
  temporaryCopy: string;
  temporaryCopyDetail: string;
  browserCopyDetail: string;
  linkedCopyDetail: string;
  diskCopyDetail: string;
  browserCopyUnavailable: string;
  savingFileDetail: string;
  retainedCopyDetail: string;
  backToFileChoices: string;
  preservedRescueHelp: string;
  protectUnsavedTitle: string;
  protectUnsavedHelp: string;
  rescueExportHelp: string;
  rescueUnsupportedHelp: string;
  moreFilters: string;
  filtersAndSort: string;
  activeFilters: string;
  removeFilter: string;
  reviewMissingDetails: string;
  browseUnstarted: string;
  missingDetails: string;
  priorityHelp: string;
  ratingHelp: string;
  purchaseDetails: string;
  purchaseDetailsHint: string;
  priceInvalid: string;
  aiDetailsCount: string;
  playableHelp: string;
  playableGames: string;
  completionHelp: string;
  completionUnavailable: string;
  unplayedHelp: string;
  aiFillHelp: string;
  allDetailsSet: string;
  libraryEmptyHelp: string;
  zeroPriceHelp: string;

  // Navigation tabs
  overview: string;
  library: string;
  insights: string;
  primaryNav: string;

  // Header controls
  saved: string;
  savedToDisk: string;
  localDraft: string;
  browserCopy: string;
  saving: string;
  unsaved: string;
  unsavedChanges: string;
  conflict: string;
  fileConflict: string;
  addGame: string;
  showPrices: string;
  hidePrices: string;
  settings: string;

  // File dropdown
  autoSavingDisk: string;
  localDraftMode: string;
  downloadBackup: string;
  aiSync: string;
  closeSwitchFile: string;

  // Settings popover
  appearance: string;
  light: string;
  dark: string;
  language: string;
  english: string;
  indonesia: string;
  currency: string;
  currencyNote: string;
  manageVocabularies: string;

  // Welcome screen
  skipToMain: string;
  fileActions: string;
  fileStartHelp: string;
  welcomeTitle: string;
  welcomeSubtitle: string;
  openFile: string;
  createNewFile: string;
  loadingLibrary: string;
  resumeSessionTitle: string;
  resumeSessionAction: string;
  discardLocalCopy: string;
  confirmDiscardLocalCopy: string;
  localFirstNote: string;
  localFileTransferNote: string;
  fsaSupportedNote: string;
  fallbackStorageNote: string;
  invalidFileError: string;

  // Vocabulary manager modal
  vocabTitle: string;
  vocabSubtitle: string;
  stores: string;
  experiences: string;
  categories: string;
  addPlaceholder: string;
  add: string;
  rename: string;
  save: string;
  cancel: string;
  delete: string;
  emptyVocab: string;
  defaultStoreProtected: string;

  // Status / placeholder labels for main area
  gamesLoaded: string;
  totalSpent: string;
  needsAiFill: string;
  aiSyncPlaceholder: string;
  addGamePlaceholder: string;
  foundationReady: string;
  dismiss: string;

  // Overview
  playableLibrary: string;
  softwareExcluded: string;
  completionRate: string;
  completedOf: string;
  unplayedBacklog: string;
  unplayedGames: string;
  syncJson: string;
  currentlyPlaying: string;
  currentlyPlayingEmpty: string;
  viewAllInLibrary: string;
  upNextMustPlay: string;
  upNextEmpty: string;
  startPlaying: string;
  replayLater: string;
  replayLaterEmpty: string;

  // Library
  searchPlaceholder: string;
  searchLabel: string;
  gameAddedNotice: string;
  gameAddedFilteredNotice: string;
  allStatuses: string;
  allPriorities: string;
  allRatings: string;
  allExperiences: string;
  allCategories: string;
  allStores: string;
  unanalyzed: string;
  sortBy: string;
  sortUpdated: string;
  sortName: string;
  sortPriceDesc: string;
  sortPriceAsc: string;
  sortPriority: string;
  sortRating: string;
  clearFilters: string;
  showingCount: string;
  colGame: string;
  colStatus: string;
  colPriority: string;
  colRating: string;
  colExperience: string;
  colCategories: string;
  colStore: string;
  colPrice: string;
  noGamesMatch: string;
  noGamesYet: string;
  addFirstGame: string;
  unassigned: string;

  // GameFormModal
  addGameTitle: string;
  editGameTitle: string;
  gameName: string;
  gameNamePlaceholder: string;
  nameRequired: string;
  backlogStatus: string;
  myRating: string;
  boughtPrice: string;
  gameStore: string;
  optionalAiTags: string;
  optionalAiTagsHint: string;
  playPriority: string;
  gameplayExperience: string;
  noneBlank: string;
  selectCategories: string;
  softwareAutoSyncNote: string;
  addGameSubmit: string;
  saveChanges: string;
  deleteGame: string;
  confirmDelete: string;

  // Insights
  excludeSoftware: string;
  softwareHidden: string;
  averagePrice: string;
  paidAvg: string;
  freeGames: string;
  ofLibrary: string;
  backlogHealth: string;
  spendBreakdown: string;
  spendByStatus: string;
  spendByStore: string;
  tasteProfile: string;
  tasteProfileSubtitle: string;
  topExperiences: string;
  topCategories: string;
  tasteProfileEmpty: string;
  noInsightsData: string;
  gamesUnit: string;

  // AiSyncModal
  aiSyncTitle: string;
  aiSharingHelp: string;
  aiOptionalHelp: string;
  step1Export: string;
  step2Import: string;
  gamesNeedFill: string;
  promptPreview: string;
  copyPromptOnly: string;
  downloadJson: string;
  copyPromptAndJson: string;
  copied: string;
  nextImportReview: string;
  pasteOrUploadLabel: string;
  pasteJsonPlaceholder: string;
  uploadJsonFile: string;
  analyzeJson: string;
  invalidJsonError: string;
  enriched: string;
  blocked: string;
  newTags: string;
  autoRejectedTitle: string;
  autoRejectedBanner: string;
  approveNewTagsTitle: string;
  approveNewTagsHint: string;
  approveAll: string;
  clearAll: string;
  proposedFillsTitle: string;
  noFillsFound: string;
  applyApprovedFills: string;
  backToStep1: string;
  tagPendingApproval: string;
  fieldLabel: string;
  originalLabel: string;
  attemptedLabel: string;

  // Reliability & Recovery
  storageBlockedTitle: string;
  storageBlockedDesc: string;
  recoveryTitle: string;
  recoveryCorruptedDesc: string;
  recoveryVersionDesc: string;
  recoverySchemaDesc: string;
  downloadRawData: string;
  copyRawData: string;
  discardDraft: string;
  confirmDiscardDraft: string;
  conflictTitle: string;
  conflictDesc: string;
  keepMineOverwrite: string;
  reloadFromDisk: string;
  downloadMyCopy: string;
  permissionLostTitle: string;
  permissionLostDesc: string;
  retrySave: string;
  reauthorizeSave: string;
  migrationNoticeTitle: string;
  assetUpdateBlockedTitle: string;
  assetUpdateBlockedDesc: string;
  reloadNow: string;
  safeCloseTitle: string;
  safeCloseUnsavedDesc: string;
  safeCloseTemporaryDesc: string;
  temporaryResumeToast: string;
  safeCloseLocalDraftDesc: string;
  safeCloseConflictDesc: string;
  keepCopyAndSwitch: string;
  discardAndContinue: string;
  discardAndClose: string;
  savedToDiskToast: string;
  backupDownloadedToast: string;
  aiSyncAppliedToast: string;
  sessionRetainedToast: string;
  aiSyncStaleWarning: string;
  aiSyncLoading: string;
  aiSyncPendingStatus: string;
  aiSyncMemoryStatus: string;
  aiSyncNoExport: string;
  aiSyncNewExportHelp: string;
  aiSyncStartNewExport: string;
  aiSyncClipboardError: string;
  aiSyncContractHint: string;
  aiSyncRevisionLabel: string;
  reloadLocalCopy: string;
  idbConflictTitle: string;
  revisionLimitTitle: string;
  revisionLimitHelp: string;
  saveRecoveryFile: string;
  downloadRecovery: string;
  errorBoundaryTitle: string;
  errorBoundaryDesc: string;
  tryAgain: string;
  technicalDetails: string;
  diskUnsavedBanner: string;
  interruptedSaveNotice: string;
}

export const TRANSLATIONS: Record<Language, I18nStrings> = {
  en: {
    saveRecoveryFile: "Save recovery to new file",
    downloadRecovery: "Download recovery JSON",
    tryDemo: "Try demo",
    demoTitle: "Read-only demo",
    demoDescription: "Explore a sample library. Your own library and files stay unchanged.",
    exitDemo: "Exit demo",
    demoBlocked: "Finish saving or recovering your own library before trying the demo. Resume your session and download a backup if needed.",
    demoStorageError: "The demo could not be started safely in this browser. Your recovery data is unchanged.",
    demoExitError: "The demo could not exit safely. Close this tab to leave it.",
    demoHint: "Explore the app without changing your own data.",
    temporaryCopy: "Temporary copy",
    temporaryCopyDetail: "Not saved in browser. Download a backup before closing.",
    browserCopyDetail: "Recovery only, not saved to your file. Reconnect the original file or save recovery to a new file before editing.",
    linkedCopyDetail: "Changes are not saved to your file. Editing is paused until a verified file save.",
    diskCopyDetail: "Your JSON file was saved and verified. Cloud-folder syncing is separate.",
    browserCopyUnavailable: "Recovery copy could not be saved safely. Check the recovery message or download a backup.",
    savingFileDetail: "Saving your changes…",
    preservedRescueHelp: 'Download the original above. Going back keeps it here; creating a new library returns to this protection screen. Confirmed discard archives it, without changing your file.',
    backToFileChoices: 'Keep copy & go back',
    protectUnsavedTitle: 'Protect unsaved data',
    protectUnsavedHelp: 'An earlier session has data that is not confirmed in a file. Save it before starting another library.',
    rescueExportHelp: 'Download or go back keeps this copy here. Save to a new file verifies it, then open that file to edit.',
    rescueUnsupportedHelp: 'Download your copy before leaving. Reopen it in desktop Chrome or Edge to edit. Discard only if you no longer need this browser copy.',
    retainedCopyDetail: "Recovery is local, not synced. Open your latest file; never overwrite newer data.",
    moreFilters: "More filters",
    filtersAndSort: "Filters & sort",
    activeFilters: "Active filters",
    removeFilter: "Remove filter",
    reviewMissingDetails: "Review games",
    browseUnstarted: "View not started",
    missingDetails: "Missing game details",
    priorityHelp: "P1 is highest priority; P5 is optional. Priority is what you want to play, not your rating.",
    ratingHelp: "Your enjoyment rating, from S (best) to D (lowest). Leave it unrated if you have not played.",
    purchaseDetails: "Purchase details",
    purchaseDetailsHint: "Price and store",
    priceInvalid: "Enter a valid non-negative price with up to 2 decimals that can be stored exactly.",
    aiDetailsCount: "details set",
    playableHelp: "Games only, excluding software.",
    playableGames: "playable games",
    completionHelp: "Completed games out of all playable games.",
    completionUnavailable: "Add a playable game to see completion.",
    unplayedHelp: "Recorded cost of Not Started games.",
    aiFillHelp: "Optional priority, experience or category is missing.",
    allDetailsSet: "No missing game details.",
    libraryEmptyHelp: "Start with a game you own. Only its name is required.",
    zeroPriceHelp: "0 includes both free games and prices not recorded.",
    overview: 'Overview',
    library: 'Library',
    insights: 'Insights',
    primaryNav: 'Primary navigation',

    saved: 'Saved',
    savedToDisk: 'Saved to file',
    localDraft: 'Recovery copy',
    browserCopy: 'Recovery copy',
    saving: 'Saving...',
    unsaved: 'Unsaved',
    unsavedChanges: 'Unsaved changes',
    conflict: 'Conflict',
    fileConflict: 'File conflict',
    addGame: 'Add Game',
    showPrices: 'Show prices',
    hidePrices: 'Hide prices',
    settings: 'Settings',

    autoSavingDisk: 'Auto-saving to disk',
    localDraftMode: 'Recovery only',
    downloadBackup: 'Download backup JSON',
    aiSync: 'AI Sync (Prompt & Merge)',
    closeSwitchFile: 'Close / Switch file',

    appearance: 'Appearance',
    light: 'Light',
    dark: 'Dark',
    language: 'Language',
    english: 'English',
    indonesia: 'Indonesia',
    currency: 'Currency',
    currencyNote: 'Sets the display currency for this library. 100 stays 100; no exchange-rate conversion.',
    manageVocabularies: 'Manage Vocabularies',

    skipToMain: 'Skip to main content',
    fileActions: 'File actions',
    fileStartHelp: 'Open an existing JSON file or create a new one.',
    welcomeTitle: 'Your game library',
    welcomeSubtitle:
      'Track your game collection, what you want to play and what you enjoy.',
    openFile: 'Open existing file',
    createNewFile: 'Create new file',
    loadingLibrary: 'Loading your local library...',
    resumeSessionTitle: 'Recovery copy available',
    resumeSessionAction: 'Return to connected file',
    discardLocalCopy: 'Discard recovery copy',
    confirmDiscardLocalCopy: 'Confirm discard',
    localFirstNote: 'Your data stays in your JSON file. No account or automatic sync.',
    localFileTransferNote: 'To continue on another device, transfer the latest file or wait for cloud sync to finish.',
    fsaSupportedNote: 'After refresh, reopen your file to edit.',
    fallbackStorageNote:
      'Editing needs a browser with direct file access, such as desktop Chrome or Edge. You can still try the read-only demo.',
    invalidFileError: 'Could not read that JSON file. Check that it matches the Gimerra v1 format.',

    vocabTitle: 'Vocabulary Manager',
    vocabSubtitle: 'Manage tags available for stores, experiences, and categories.',
    stores: 'Stores',
    experiences: 'Experiences',
    categories: 'Categories',
    addPlaceholder: 'Add new item...',
    add: 'Add',
    rename: 'Rename',
    save: 'Save',
    cancel: 'Cancel',
    delete: 'Delete',
    emptyVocab: 'No items yet.',
    defaultStoreProtected: 'Default store',

    gamesLoaded: 'Games Loaded',
    totalSpent: 'Total Spent',
    needsAiFill: 'Needs AI Fill',
    aiSyncPlaceholder: 'AI Sync modal will be wired in the next step.',
    addGamePlaceholder: 'Add Game modal will be wired in the next step.',
    foundationReady:
      'Local JSON persistence, state store, i18n, and header controls are active. View modules will plug into this shell.',
    dismiss: 'Dismiss',

    playableLibrary: 'Playable Library',
    softwareExcluded: 'software excluded',
    completionRate: 'Completion Rate',
    completedOf: 'completed of',
    unplayedBacklog: 'Unplayed Backlog',
    unplayedGames: 'unplayed games',
    syncJson: 'Sync JSON',
    currentlyPlaying: 'Currently Playing',
    currentlyPlayingEmpty: 'Nothing in progress right now. Pick a game from Up Next or your Library.',
    viewAllInLibrary: 'View all in Library',
    upNextMustPlay: 'Up Next — Must Play',
    upNextEmpty: 'No Not Started games marked P1 yet. Set game priority yourself or use AI Sync.',
    startPlaying: 'Start Playing',
    replayLater: 'Replay Later',
    replayLaterEmpty: 'Nothing queued for replay. Mark games you want to revisit as Replay Later.',

    searchPlaceholder: 'Search library',
    searchLabel: 'Search library by game, store or tag',
    gameAddedNotice: 'Game added to Library. Check file status.',
    gameAddedFilteredNotice: 'Game added. Active filters may hide it. Check file status.',
    allStatuses: 'All Statuses',
    allPriorities: 'All Priorities',
    allRatings: 'All Ratings',
    allExperiences: 'All Experiences',
    allCategories: 'All Categories',
    allStores: 'All Stores',
    unanalyzed: 'Missing details',
    sortBy: 'Sort',
    sortUpdated: 'Updated (Newest)',
    sortName: 'Name (A–Z)',
    sortPriceDesc: 'Price (High–Low)',
    sortPriceAsc: 'Price (Low–High)',
    sortPriority: 'Priority (P1 → P5)',
    sortRating: 'Rating (S → D)',
    clearFilters: 'Clear filters',
    showingCount: 'Showing',
    colGame: 'Game',
    colStatus: 'Status',
    colPriority: 'Priority',
    colRating: 'Rating',
    colExperience: 'Experience',
    colCategories: 'Categories',
    colStore: 'Store',
    colPrice: 'Price',
    noGamesMatch: 'No games match your current filters.',
    noGamesYet: 'Your library is empty.',
    addFirstGame: 'Add your first game',
    unassigned: 'Unassigned',

    addGameTitle: 'Add Game',
    editGameTitle: 'Edit Game',
    gameName: 'Game Name',
    gameNamePlaceholder: 'e.g., Hollow Knight',
    nameRequired: 'Please enter a game name.',
    backlogStatus: 'Backlog Status',
    myRating: 'My Rating',
    boughtPrice: 'Bought Price',
    gameStore: 'Game Store',
    optionalAiTags: 'Optional AI Tags',
    optionalAiTagsHint: 'Fill these yourself or use AI Sync later. Only blank fields can be filled, after your review.',
    playPriority: 'Play Priority',
    gameplayExperience: 'Gameplay Experience',
    noneBlank: 'None (Blank)',
    selectCategories: 'Categories',
    softwareAutoSyncNote:
      'Software has no game rating or play priority. Saving this status removes game-only tags.',
    addGameSubmit: 'Add Game',
    saveChanges: 'Save Changes',
    deleteGame: 'Delete',
    confirmDelete: 'Confirm Delete',

    excludeSoftware: 'Exclude N/A — Software',
    softwareHidden: 'software hidden',
    averagePrice: 'Average Price',
    paidAvg: 'Paid avg',
    freeGames: 'Zero-price Games',
    ofLibrary: 'of library',
    backlogHealth: 'Backlog Health',
    spendBreakdown: 'Spend Breakdown',
    spendByStatus: 'Spend by Status',
    spendByStore: 'Spend by Store',
    tasteProfile: 'Taste Profile',
    tasteProfileSubtitle: 'S & A rated games — top experiences and categories.',
    topExperiences: 'Top Experiences',
    topCategories: 'Top Categories',
    tasteProfileEmpty: 'Rate a few games S — Best or A — Great to unlock your taste profile.',
    noInsightsData: 'Add games to your library to see insights.',
    gamesUnit: 'games',

    aiSyncTitle: 'AI Sync (Prompt & Merge)',
    aiOptionalHelp: 'Optional: fill blank priority, experience and category fields yourself, or ask an AI tool and review its suggestions.',
    aiSharingHelp: 'Nothing uploads automatically. If shared, your AI provider can read all game names, IDs, status, ratings, priorities, tags, custom tag lists and export IDs. Prices, stores and game timestamps stay out.',
    step1Export: '1. Export & Prompt',
    step2Import: '2. Import & Review',
    gamesNeedFill: 'games with optional details missing',
    promptPreview: 'Prompt preview',
    copyPromptOnly: 'Copy Prompt Only',
    downloadJson: 'Download JSON',
    copyPromptAndJson: 'Copy Prompt + JSON',
    copied: 'Copied',
    nextImportReview: 'Next: Import & Review',
    pasteOrUploadLabel: 'Paste LLM JSON output or upload a .json file',
    pasteJsonPlaceholder: 'Paste raw JSON or ```json ... ``` output from your LLM...',
    uploadJsonFile: 'Upload .json',
    analyzeJson: 'Analyze JSON',
    invalidJsonError: 'Could not parse incoming JSON. Make sure it contains a valid "games" array.',
    enriched: 'Enriched',
    blocked: 'Blocked',
    newTags: 'New Tags',
    autoRejectedTitle: 'Auto-Rejected',
    autoRejectedBanner:
      'Read-only field edits, deletions, or invented records were detected and automatically blocked.',
    approveNewTagsTitle: 'Approve New Vocabulary Tags',
    approveNewTagsHint: 'Unchecked tags will be skipped and not added to your vocabularies.',
    approveAll: 'Approve All',
    clearAll: 'Clear All',
    proposedFillsTitle: 'Proposed Blank-Only Fills',
    noFillsFound: 'No valid blank-to-filled updates were found in the imported JSON.',
    applyApprovedFills: 'Apply Approved Fills',
    backToStep1: 'Back',
    tagPendingApproval: 'Pending approval',
    fieldLabel: 'Field',
    originalLabel: 'Original',
    attemptedLabel: 'Attempted',

    storageBlockedTitle: 'Browser storage is blocked',
    storageBlockedDesc:
      'Browser storage is unavailable. Your current copy may not be saved. Download a JSON backup before closing; file actions may need storage access.',
    recoveryTitle: 'Preserved recovery document',
    recoveryCorruptedDesc:
      'Your stored Gimerra draft contains invalid JSON syntax. It has been preserved intact so you can export or inspect it before discarding.',
    recoveryVersionDesc:
      'Your stored Gimerra draft uses an unsupported newer schema version. It has been preserved intact and was not overwritten.',
    recoverySchemaDesc:
      'Your stored Gimerra draft does not match the expected schema. It has been preserved intact for export or inspection.',
    downloadRawData: 'Download raw JSON',
    copyRawData: 'Copy raw JSON',
    discardDraft: 'Discard preserved draft',
    confirmDiscardDraft: 'Confirm discard',
    conflictTitle: 'External file conflict detected',
    conflictDesc:
      'The JSON file on disk changed outside Gimerra. Your local edits are safe in memory/draft. Choose whether to reload from disk or overwrite it.',
    keepMineOverwrite: 'Overwrite with my copy',
    reloadFromDisk: 'Reload from disk',
    downloadMyCopy: 'Download recovery JSON',
    permissionLostTitle: 'Disk write permission required',
    permissionLostDesc:
      'File write access is disconnected. Editing is paused. Retry with permission or download recovery JSON before closing.',
    retrySave: 'Retry save to disk',
    reauthorizeSave: 'Re-authorize & save',
    migrationNoticeTitle: 'Library migrated safely',
    assetUpdateBlockedTitle: 'Updated app version available',
    assetUpdateBlockedDesc:
      'A deployment asset failed to load. Automatic reload was paused to protect your unrecovered changes. Download a backup first, then reload.',
    reloadNow: 'Reload page',
    safeCloseTitle: 'Save before switching?',
    safeCloseTemporaryDesc: 'Your latest changes are not confirmed in browser storage. Download a backup first. Keeping this copy only guarantees access while this tab remains open.',
    temporaryResumeToast: 'Copy kept in this tab only. Download a backup before closing.',
    safeCloseUnsavedDesc:
      'You have changes that have not finished saving to disk. Download a backup or retry saving before continuing.',
    safeCloseLocalDraftDesc:
      'This recovery is not saved to your file. Download recovery JSON or save to a new file. It cannot be edited until a file is connected.',
    safeCloseConflictDesc:
      'This file has an unresolved external conflict. Download your copy before closing or switching so you do not lose edits.',
    keepCopyAndSwitch: 'Keep recovery & switch',
    discardAndContinue: 'Discard & continue',
    discardAndClose: 'Discard copy & close',
    savedToDiskToast: 'Saved to file.',
    backupDownloadedToast: 'Download requested. Keep the JSON safe; this does not update your linked file.',
    aiSyncAppliedToast: 'Approved AI Sync fills applied.',
    sessionRetainedToast: 'File closed.',
    aiSyncStaleWarning:
      'The library or pending export changed. Use the current export or start a new one.',
    aiSyncLoading: 'Preparing export…',
    aiSyncPendingStatus: 'Pending export saved in this browser. Resume after closing, refreshing or restarting if unchanged.',
    aiSyncMemoryStatus: 'Temporary export only. Keep this page open; applying requires verified browser storage.',
    aiSyncNoExport: 'No current export available.',
    aiSyncNewExportHelp: 'Starting a new export invalidates the previous response.',
    aiSyncStartNewExport: 'Start new export',
    aiSyncClipboardError: 'Clipboard unavailable. Select the prompt text or download the JSON.',
    aiSyncContractHint: 'Export identity',
    aiSyncRevisionLabel: 'Rev',
    reloadLocalCopy: 'Reload local copy',
    idbConflictTitle: 'Working copy changed in another tab',
    revisionLimitTitle: 'This file has reached its revision limit',
    revisionLimitHelp: 'Editing is paused to protect your data. You can view and download a backup of this library; no further changes can be saved.',
    errorBoundaryTitle: 'Something went wrong in Gimerra',
    errorBoundaryDesc:
      'An unexpected error interrupted rendering. Your local draft and disk JSON file were not deleted.',
    tryAgain: 'Try again',
    technicalDetails: 'Technical details',
    diskUnsavedBanner: 'Changes could not be saved to disk yet.',
    interruptedSaveNotice:
      'An interrupted file save was recovered. Editing is paused. Save recovery to a new file or download recovery JSON; no file was updated automatically.',
  },
  id: {
    saveRecoveryFile: "Simpan ke file baru",
    downloadRecovery: "Unduh JSON pemulihan",
    tryDemo: "Coba demo",
    demoTitle: "Demo baca-saja",
    demoDescription: "Jelajahi pustaka contoh. Pustaka dan file Anda tidak berubah.",
    exitDemo: "Keluar dari demo",
    demoBlocked: "Selesaikan penyimpanan atau pemulihan pustaka sebelum mencoba demo. Lanjutkan sesi dan unduh cadangan jika perlu.",
    demoStorageError: "Demo tidak dapat dibuka dengan aman di browser ini. Data pemulihan Anda tidak berubah.",
    demoExitError: "Demo tidak dapat ditutup dengan aman. Tutup tab ini untuk keluar.",
    demoHint: "Jelajahi aplikasi tanpa mengubah data Anda.",
    temporaryCopy: "Salinan sementara",
    temporaryCopyDetail: "Belum tersimpan di browser. Unduh cadangan sebelum menutup.",
    browserCopyDetail: "Hanya untuk pemulihan, belum tersimpan ke file. Hubungkan file atau simpan pemulihan ke file baru sebelum mengedit.",
    linkedCopyDetail: "Perubahan belum tersimpan ke file. Pengeditan dijeda sampai penyimpanan terverifikasi.",
    diskCopyDetail: "File JSON terkait Anda sudah tersimpan.",
    browserCopyUnavailable: "Salinan pemulihan tidak dapat disimpan dengan aman. Lihat pesan pemulihan atau unduh cadangan.",
    savingFileDetail: "Menyimpan perubahan Anda…",
    preservedRescueHelp: 'Unduh data asli di atas. Kembali tetap menyimpannya; membuat koleksi baru membuka perlindungan ini lagi. Konfirmasi hapus mengarsipkannya tanpa mengubah file Anda.',
    backToFileChoices: 'Pertahankan salinan & kembali',
    protectUnsavedTitle: 'Lindungi data yang belum tersimpan',
    protectUnsavedHelp: 'Sesi sebelumnya memiliki data yang belum dikonfirmasi tersimpan ke file. Simpan sebelum membuka pustaka lain.',
    rescueExportHelp: 'Mengunduh atau kembali tetap menyimpan salinan ini. Simpan ke file baru memverifikasi datanya, lalu buka file itu untuk menyunting.',
    rescueUnsupportedHelp: 'Unduh salinan sebelum keluar. Buka di Chrome atau Edge desktop untuk menyunting. Hapus hanya jika salinan browser ini tidak diperlukan lagi.',
    retainedCopyDetail: "Pemulihan lokal, tidak tersinkron. Buka file terbaru; jangan timpa data yang lebih baru.",
    moreFilters: "Filter lainnya",
    filtersAndSort: "Filter & urutkan",
    activeFilters: "Filter aktif",
    removeFilter: "Hapus filter",
    reviewMissingDetails: "Tinjau game",
    browseUnstarted: "Lihat belum dimulai",
    missingDetails: "Detail game belum lengkap",
    priorityHelp: "P1 prioritas tertinggi; P5 opsional. Prioritas adalah urutan bermain, bukan rating Anda.",
    ratingHelp: "Rating kesukaan Anda, dari S (terbaik) hingga D (terendah). Biarkan tanpa rating jika belum bermain.",
    purchaseDetails: "Detail pembelian",
    purchaseDetailsHint: "Harga dan toko",
    priceInvalid: "Masukkan harga non-negatif yang valid dengan maksimal 2 desimal dan dapat disimpan secara tepat.",
    aiDetailsCount: "detail terisi",
    playableHelp: "Hanya game, tidak termasuk software.",
    playableGames: "game yang dapat dimainkan",
    completionHelp: "Game yang tamat dari seluruh game yang dapat dimainkan.",
    completionUnavailable: "Tambahkan game untuk melihat tingkat tamat.",
    unplayedHelp: "Harga tercatat untuk game Belum Dimulai.",
    aiFillHelp: "Detail opsional belum lengkap: prioritas, pengalaman atau kategori.",
    allDetailsSet: "Tidak ada detail game yang kosong.",
    libraryEmptyHelp: "Mulai dengan game yang Anda miliki. Hanya nama yang wajib diisi.",
    zeroPriceHelp: "Nilai 0 mencakup game gratis dan harga yang belum dicatat.",
    overview: 'Ringkasan',
    library: 'Pustaka',
    insights: 'Wawasan',
    primaryNav: 'Navigasi utama',

    saved: 'Tersimpan',
    savedToDisk: 'Tersimpan ke file',
    localDraft: 'Salinan pemulihan',
    browserCopy: 'Salinan pemulihan',
    saving: 'Menyimpan...',
    unsaved: 'Belum simpan',
    unsavedChanges: 'Perubahan belum disimpan',
    conflict: 'Konflik',
    fileConflict: 'Konflik file',
    addGame: 'Tambah',
    showPrices: 'Tampilkan harga',
    hidePrices: 'Sembunyikan harga',
    settings: 'Pengaturan',

    autoSavingDisk: 'Simpan otomatis ke disk',
    localDraftMode: 'Draf lokal browser',
    downloadBackup: 'Unduh cadangan JSON',
    aiSync: 'Sinkron AI (Prompt & Merge)',
    closeSwitchFile: 'Tutup / Ganti file',

    appearance: 'Tampilan',
    light: 'Terang',
    dark: 'Gelap',
    language: 'Bahasa',
    english: 'English',
    indonesia: 'Indonesia',
    currency: 'Mata Uang',
    currencyNote: 'Mengatur mata uang tampilan pustaka ini. 100 tetap 100; tidak ada konversi kurs.',
    manageVocabularies: 'Kelola Kosakata',

    skipToMain: 'Lewati ke konten utama',
    fileActions: 'Tindakan file',
    fileStartHelp: 'Buka file JSON yang ada atau buat file baru.',
    welcomeTitle: 'Pustaka game Anda',
    welcomeSubtitle:
      'Catat koleksi game, rencana bermain, dan game yang Anda sukai.',
    openFile: 'Buka file yang ada',
    createNewFile: 'Buat file baru',
    loadingLibrary: 'Memuat pustaka lokal Anda...',
    resumeSessionTitle: 'Salinan pemulihan',
    resumeSessionAction: 'Kembali ke file terhubung',
    discardLocalCopy: 'Buang salinan pemulihan',
    confirmDiscardLocalCopy: 'Konfirmasi buang',
    localFirstNote: 'Data Anda tetap berada di file JSON. Tanpa akun atau sinkronisasi otomatis.',
    localFileTransferNote: 'Untuk melanjutkan di perangkat lain, pindahkan file terbaru atau tunggu sinkronisasi cloud selesai.',
    fsaSupportedNote: 'Setelah memuat ulang, buka kembali file Anda untuk mengedit.',
    fallbackStorageNote:
      'Untuk mengedit, gunakan browser dengan akses file langsung seperti Chrome atau Edge desktop. Demo hanya-baca tetap tersedia.',
    invalidFileError: 'Gagal membaca file JSON. Pastikan formatnya sesuai Gimerra v1.',

    vocabTitle: 'Kelola Kosakata',
    vocabSubtitle: 'Atur label untuk toko, pengalaman bermain, dan kategori.',
    stores: 'Toko',
    experiences: 'Pengalaman',
    categories: 'Kategori',
    addPlaceholder: 'Tambah item baru...',
    add: 'Tambah',
    rename: 'Ubah nama',
    save: 'Simpan',
    cancel: 'Batal',
    delete: 'Hapus',
    emptyVocab: 'Belum ada item.',
    defaultStoreProtected: 'Toko bawaan',

    gamesLoaded: 'Total Game',
    totalSpent: 'Total Belanja',
    needsAiFill: 'Perlu Isi AI',
    aiSyncPlaceholder: 'Modal Sinkron AI akan dihubungkan pada tahap berikutnya.',
    addGamePlaceholder: 'Modal Tambah Game akan dihubungkan pada tahap berikutnya.',
    foundationReady:
      'Persistensi JSON lokal, state store, i18n, dan kontrol header sudah aktif. Modul tampilan akan masuk ke kerangka ini.',
    dismiss: 'Tutup',

    playableLibrary: 'Pustaka Game',
    softwareExcluded: 'software dikecualikan',
    completionRate: 'Tingkat Tamat',
    completedOf: 'tamat dari',
    unplayedBacklog: 'Backlog Belum Main',
    unplayedGames: 'game belum main',
    syncJson: 'Sinkron JSON',
    currentlyPlaying: 'Sedang Dimainkan',
    currentlyPlayingEmpty: 'Belum ada game yang sedang dimainkan. Pilih dari Wajib Main atau Pustaka.',
    viewAllInLibrary: 'Lihat semua di Pustaka',
    upNextMustPlay: 'Selanjutnya — Wajib Main',
    upNextEmpty: 'Belum ada game berstatus Belum Dimulai dengan prioritas P1. Atur sendiri atau gunakan Sinkron AI.',
    startPlaying: 'Mulai Main',
    replayLater: 'Main Lagi',
    replayLaterEmpty: 'Belum ada game untuk dimainkan ulang. Tandai game yang ingin Anda mainkan lagi.',

    searchPlaceholder: 'Cari di pustaka',
    searchLabel: 'Cari di pustaka berdasarkan game, toko, atau tag',
    gameAddedNotice: 'Game ditambahkan ke Pustaka. Cek status file.',
    gameAddedFilteredNotice: 'Game ditambahkan. Filter aktif bisa menyembunyikannya. Cek status file.',
    allStatuses: 'Semua Status',
    allPriorities: 'Semua Prioritas',
    allRatings: 'Semua Rating',
    allExperiences: 'Semua Pengalaman',
    allCategories: 'Semua Kategori',
    allStores: 'Semua Toko',
    unanalyzed: 'Detail belum lengkap',
    sortBy: 'Urutkan',
    sortUpdated: 'Diperbarui (Terbaru)',
    sortName: 'Nama (A–Z)',
    sortPriceDesc: 'Harga (Tertinggi)',
    sortPriceAsc: 'Harga (Terendah)',
    sortPriority: 'Prioritas (P1 → P5)',
    sortRating: 'Rating (S → D)',
    clearFilters: 'Hapus filter',
    showingCount: 'Menampilkan',
    colGame: 'Game',
    colStatus: 'Status',
    colPriority: 'Prioritas',
    colRating: 'Rating',
    colExperience: 'Pengalaman',
    colCategories: 'Kategori',
    colStore: 'Toko',
    colPrice: 'Harga',
    noGamesMatch: 'Tidak ada game yang cocok dengan filter saat ini.',
    noGamesYet: 'Pustaka Anda masih kosong.',
    addFirstGame: 'Tambah game pertama Anda',
    unassigned: 'Belum Diatur',

    addGameTitle: 'Tambah Game',
    editGameTitle: 'Edit Game',
    gameName: 'Nama Game',
    gameNamePlaceholder: 'mis., Hollow Knight',
    nameRequired: 'Masukkan nama game.',
    backlogStatus: 'Status Backlog',
    myRating: 'Rating Saya',
    boughtPrice: 'Harga Beli',
    gameStore: 'Toko Game',
    optionalAiTags: 'Tag AI Opsional',
    optionalAiTagsHint: 'Isi sendiri atau gunakan Sinkron AI nanti. Hanya kolom kosong yang dapat diisi, setelah Anda meninjau.',
    playPriority: 'Prioritas Main',
    gameplayExperience: 'Pengalaman Bermain',
    noneBlank: 'Kosong',
    selectCategories: 'Kategori',
    softwareAutoSyncNote:
      'Software tidak memiliki rating atau prioritas bermain. Menyimpan status ini akan menghapus tag khusus game.',
    addGameSubmit: 'Tambah Game',
    saveChanges: 'Simpan Perubahan',
    deleteGame: 'Hapus',
    confirmDelete: 'Konfirmasi Hapus',

    excludeSoftware: 'Kecualikan N/A — Software',
    softwareHidden: 'software disembunyikan',
    averagePrice: 'Harga Rata-rata',
    paidAvg: 'Rata-rata berbayar',
    freeGames: 'Game Harga 0',
    ofLibrary: 'dari pustaka',
    backlogHealth: 'Kesehatan Backlog',
    spendBreakdown: 'Rincian Belanja',
    spendByStatus: 'Belanja per Status',
    spendByStore: 'Belanja per Toko',
    tasteProfile: 'Profil Selera',
    tasteProfileSubtitle: 'Game rating S & A — pengalaman dan kategori teratas.',
    topExperiences: 'Pengalaman Teratas',
    topCategories: 'Kategori Teratas',
    tasteProfileEmpty: 'Beri rating S — Terbaik atau A — Hebat pada beberapa game untuk melihat profil selera.',
    noInsightsData: 'Tambahkan game ke pustaka untuk melihat wawasan.',
    gamesUnit: 'game',

    aiSyncTitle: 'Sinkron AI (Prompt & Merge)',
    aiOptionalHelp: 'Opsional: isi prioritas, pengalaman dan kategori yang kosong sendiri, atau gunakan alat AI lalu tinjau sarannya.',
    aiSharingHelp: 'Tidak diunggah otomatis. Jika dibagikan, penyedia AI dapat membaca semua nama game, ID, status, rating, prioritas, label, daftar label khusus dan ID ekspor. Harga, toko dan waktu pencatatan game tidak disertakan.',
    step1Export: '1. Ekspor & Prompt',
    step2Import: '2. Impor & Tinjau',
    gamesNeedFill: 'game dengan detail opsional yang belum lengkap',
    promptPreview: 'Pratinjau prompt',
    copyPromptOnly: 'Salin Prompt Saja',
    downloadJson: 'Unduh JSON',
    copyPromptAndJson: 'Salin Prompt + JSON',
    copied: 'Tersalin',
    nextImportReview: 'Lanjut: Impor & Tinjau',
    pasteOrUploadLabel: 'Tempel output JSON LLM atau unggah file .json',
    pasteJsonPlaceholder: 'Tempel JSON mentah atau blok ```json ... ``` dari LLM Anda...',
    uploadJsonFile: 'Unggah .json',
    analyzeJson: 'Analisis JSON',
    invalidJsonError: 'Gagal membaca JSON. Pastikan berisi array "games" yang valid.',
    enriched: 'Diperkaya',
    blocked: 'Diblokir',
    newTags: 'Tag Baru',
    autoRejectedTitle: 'Ditolak Otomatis',
    autoRejectedBanner:
      'Perubahan kolom baca-saja, penghapusan, atau entri baru terdeteksi dan otomatis diblokir.',
    approveNewTagsTitle: 'Setujui Tag Kosakata Baru',
    approveNewTagsHint: 'Tag yang tidak dicentang akan dilewati dan tidak ditambahkan ke kosakata.',
    approveAll: 'Setujui Semua',
    clearAll: 'Hapus Pilihan',
    proposedFillsTitle: 'Usulan Pengisian Kosong',
    noFillsFound: 'Tidak ditemukan pembaruan kosong-ke-terisi yang valid pada JSON impor.',
    applyApprovedFills: 'Terapkan Isian Disetujui',
    backToStep1: 'Kembali',
    tagPendingApproval: 'Menunggu persetujuan',
    fieldLabel: 'Kolom',
    originalLabel: 'Asli',
    attemptedLabel: 'Percobaan',

    storageBlockedTitle: 'Penyimpanan browser diblokir',
    storageBlockedDesc:
      'Penyimpanan browser tidak tersedia. Salinan aktif Anda mungkin belum tersimpan. Unduh cadangan JSON sebelum menutup; tindakan file mungkin memerlukan akses penyimpanan.',
    recoveryTitle: 'Dokumen pemulihan disimpan',
    recoveryCorruptedDesc:
      'Draf Gimerra tersimpan memiliki sintaks JSON tidak valid. Data asli disimpan utuh agar bisa Anda ekspor atau periksa sebelum dibuang.',
    recoveryVersionDesc:
      'Draf Gimerra tersimpan memakai versi skema lebih baru yang belum didukung. Data asli disimpan utuh dan tidak ditimpa.',
    recoverySchemaDesc:
      'Draf Gimerra tersimpan tidak sesuai skema yang diharapkan. Data asli disimpan utuh untuk diekspor atau diperiksa.',
    downloadRawData: 'Unduh JSON mentah',
    copyRawData: 'Salin JSON mentah',
    discardDraft: 'Buang draf tersimpan',
    confirmDiscardDraft: 'Konfirmasi buang',
    conflictTitle: 'Konflik file eksternal terdeteksi',
    conflictDesc:
      'File JSON di disk berubah di luar Gimerra. Perubahan lokal Anda tetap aman. Pilih muat ulang dari disk atau timpa dengan versi Anda.',
    keepMineOverwrite: 'Timpa dengan versi saya',
    reloadFromDisk: 'Muat ulang dari disk',
    downloadMyCopy: 'Unduh versi saya',
    permissionLostTitle: 'Izin tulis disk diperlukan',
    permissionLostDesc:
      'Akses tulis ke file terputus. Pengeditan dijeda. Coba simpan dengan izin atau unduh JSON pemulihan sebelum menutup.',
    retrySave: 'Coba simpan lagi',
    reauthorizeSave: 'Beri izin & simpan',
    migrationNoticeTitle: 'Pustaka dimigrasi dengan aman',
    assetUpdateBlockedTitle: 'Versi aplikasi baru tersedia',
    assetUpdateBlockedDesc:
      'File aset gagal dimuat. Muat ulang otomatis ditunda demi melindungi perubahan yang belum tersimpan. Unduh cadangan terlebih dahulu, lalu muat ulang.',
    reloadNow: 'Muat ulang halaman',
    safeCloseTitle: 'Simpan sebelum berpindah?',
    safeCloseTemporaryDesc: 'Perubahan terbaru belum terkonfirmasi tersimpan di browser. Unduh cadangan dahulu. Salinan ini hanya dijamin tersedia selama tab terbuka.',
    temporaryResumeToast: 'Salinan hanya ada di tab ini. Unduh cadangan sebelum menutup.',
    safeCloseUnsavedDesc:
      'Ada perubahan yang belum selesai disimpan ke disk. Unduh cadangan atau coba simpan lagi sebelum melanjutkan.',
    safeCloseLocalDraftDesc:
      'Pemulihan ini belum tersimpan ke file. Unduh JSON pemulihan atau simpan ke file baru. Pengeditan hanya tersedia setelah file terhubung.',
    safeCloseConflictDesc:
      'File ini memiliki konflik eksternal yang belum diselesaikan. Unduh versi Anda sebelum menutup atau berpindah.',
    keepCopyAndSwitch: 'Simpan pemulihan & ganti',
    discardAndContinue: 'Buang & lanjutkan',
    discardAndClose: 'Buang salinan & tutup',
    savedToDiskToast: 'Tersimpan ke file.',
    backupDownloadedToast: 'Unduhan diminta. Ini tidak memperbarui file terkait Anda.',
    aiSyncAppliedToast: 'Isian Sinkron AI yang disetujui diterapkan.',
    sessionRetainedToast: 'File ditutup.',
    aiSyncStaleWarning:
      'Pustaka atau ekspor tertunda berubah. Gunakan ekspor saat ini atau mulai ekspor baru.',
    aiSyncLoading: 'Menyiapkan ekspor…',
    aiSyncPendingStatus: 'Ekspor tertunda tersimpan di browser. Lanjutkan setelah menutup atau memuat ulang jika pustaka tidak berubah.',
    aiSyncMemoryStatus: 'Ekspor sementara. Biarkan halaman ini terbuka; penerapan membutuhkan penyimpanan browser terverifikasi.',
    aiSyncNoExport: 'Tidak ada ekspor aktif.',
    aiSyncNewExportHelp: 'Memulai ekspor baru membatalkan respons sebelumnya.',
    aiSyncStartNewExport: 'Mulai ekspor baru',
    aiSyncClipboardError: 'Clipboard tidak tersedia. Pilih teks prompt atau unduh JSON.',
    aiSyncContractHint: 'Identitas ekspor',
    aiSyncRevisionLabel: 'Rev',
    reloadLocalCopy: 'Muat ulang salinan lokal',
    idbConflictTitle: 'Salinan kerja berubah di tab lain',
    revisionLimitTitle: 'File ini telah mencapai batas revisi',
    revisionLimitHelp: 'Pengeditan dijeda untuk melindungi data. Anda dapat melihat dan mengunduh cadangan pustaka ini; perubahan tambahan tidak dapat disimpan.',
    errorBoundaryTitle: 'Terjadi masalah di Gimerra',
    errorBoundaryDesc:
      'Kesalahan tak terduga menghentikan tampilan. Draf lokal dan file JSON disk Anda tidak dihapus.',
    tryAgain: 'Coba lagi',
    technicalDetails: 'Detail teknis',
    diskUnsavedBanner: 'Perubahan belum berhasil disimpan ke disk.',
    interruptedSaveNotice:
      'Draf lokal dipulihkan dari sesi penyimpanan yang terputus. Buka kembali file disk atau unduh cadangan agar tetap sinkron.',
  },
};

const BACKLOG_STATUS_LABELS: Record<Language, Record<BacklogStatus, string>> = {
  en: {
    'Not Started': 'Not Started',
    Playing: 'Playing',
    'On Hold': 'On Hold',
    Completed: 'Completed',
    Abandoned: 'Abandoned',
    'Replay Later': 'Replay Later',
    'N/A — Software': 'N/A — Software',
  },
  id: {
    'Not Started': 'Belum Main',
    Playing: 'Sedang Main',
    'On Hold': 'Ditunda',
    Completed: 'Tamat',
    Abandoned: 'Ditinggalkan',
    'Replay Later': 'Main Lagi',
    'N/A — Software': 'N/A — Software',
  },
};

const MY_RATING_LABELS: Record<Language, Record<MyRating, string>> = {
  en: {
    'S — Best': 'S — Best',
    'A — Great': 'A — Great',
    'B — Good': 'B — Good',
    'C — Bad': 'C — Mixed',
    'D — Trash': 'D — Not for me',
    'N/A — Software': 'N/A — Software',
    'N/A — Not Started': 'N/A — Not Started',
  },
  id: {
    'S — Best': 'S — Terbaik',
    'A — Great': 'A — Hebat',
    'B — Good': 'B — Bagus',
    'C — Bad': 'C — Kurang',
    'D — Trash': 'D — Kurang cocok',
    'N/A — Software': 'N/A — Software',
    'N/A — Not Started': 'N/A — Belum Main',
  },
};

const PLAY_PRIORITY_LABELS: Record<Language, Record<PlayPriority, string>> = {
  en: {
    '': 'Unassigned',
    'P1 — Must Play': 'P1 — Must Play',
    'P2 — High': 'P2 — High',
    'P3 — Medium': 'P3 — Medium',
    'P4 — Low': 'P4 — Low',
    'P5 — Optional': 'P5 — Optional',
    'N/A — Software': 'N/A — Software',
  },
  id: {
    '': 'Belum Diatur',
    'P1 — Must Play': 'P1 — Wajib Main',
    'P2 — High': 'P2 — Tinggi',
    'P3 — Medium': 'P3 — Sedang',
    'P4 — Low': 'P4 — Rendah',
    'P5 — Optional': 'P5 — Opsional',
    'N/A — Software': 'N/A — Software',
  },
};

export function getStrings(lang: Language): I18nStrings {
  return TRANSLATIONS[lang];
}

export function getBacklogStatusLabel(status: BacklogStatus, lang: Language): string {
  return BACKLOG_STATUS_LABELS[lang][status];
}

export function getMyRatingLabel(rating: MyRating, lang: Language): string {
  return MY_RATING_LABELS[lang][rating];
}

export function getPlayPriorityLabel(priority: PlayPriority, lang: Language): string {
  return PLAY_PRIORITY_LABELS[lang][priority];
}
