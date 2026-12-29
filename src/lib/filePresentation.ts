import type { I18nStrings } from './i18n';
import type { SaveStatus } from '../types/game';

interface FilePresentation {
  status: SaveStatus;
  label: keyof I18nStrings;
  compactLabel: keyof I18nStrings;
  detail: keyof I18nStrings;
}

// Display only. A verified browser copy is not the same as a disk save.
export function getFilePresentation({
  saveStatus,
  hasFileHandle,
  draftPersisted,
  permissionLost,
  workingCopyConflict,
}: {
  saveStatus: SaveStatus;
  hasFileHandle: boolean;
  draftPersisted: boolean;
  permissionLost: boolean;
  workingCopyConflict: boolean;
}): FilePresentation {
  if (saveStatus === 'conflict' || workingCopyConflict) {
    return {
      status: 'conflict',
      label: 'fileConflict',
      compactLabel: 'conflict',
      detail: workingCopyConflict ? 'idbConflictTitle' : 'conflictTitle',
    };
  }
  if (permissionLost) {
    return {
      status: 'unsaved',
      label: 'unsavedChanges',
      compactLabel: 'unsaved',
      detail: 'permissionLostTitle',
    };
  }
  if (saveStatus === 'saving') {
    return {
      status: 'saving',
      label: 'saving',
      compactLabel: 'saving',
      detail: 'savingFileDetail',
    };
  }
  if (saveStatus === 'saved' && hasFileHandle && draftPersisted) {
    return {
      status: 'saved',
      label: 'savedToDisk',
      compactLabel: 'savedToDisk',
      detail: 'diskCopyDetail',
    };
  }
  if (!draftPersisted) {
    return {
      status: 'unsaved',
      label: 'temporaryCopy',
      compactLabel: 'temporaryCopy',
      detail: 'temporaryCopyDetail',
    };
  }
  if (saveStatus === 'unsaved') {
    return {
      status: 'unsaved',
      label: 'unsavedChanges',
      compactLabel: 'unsaved',
      detail: hasFileHandle ? 'linkedCopyDetail' : 'browserCopyDetail',
    };
  }
  return {
    status: 'local-draft',
    label: 'localDraft',
    compactLabel: 'browserCopy',
    detail: hasFileHandle ? 'linkedCopyDetail' : 'browserCopyDetail',
  };
}
