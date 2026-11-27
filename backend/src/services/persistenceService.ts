import { persistenceRepo } from "../repositories/persistenceRepo";
import type {
  PrivacyPolicyCreateInput, RedactionSessionCreateInput, BenchmarkRunCreateInput,
  StorageBackupCreateInput, SyncEventCreateInput, SyncEventPatchInput, UserPreferenceCreateInput,
} from "../validators";

export const persistenceService = {
  privacyPolicies: {
    create: (userId: string, input: PrivacyPolicyCreateInput) => persistenceRepo.createPrivacyPolicy(userId, input),
    list: (userId: string, limit?: number) => persistenceRepo.listPrivacyPolicies(userId, limit),
  },
  redactionSessions: {
    create: (userId: string, input: RedactionSessionCreateInput) => persistenceRepo.createRedactionSession(userId, input),
    list: (userId: string, limit?: number) => persistenceRepo.listRedactionSessions(userId, limit),
  },
  benchmarkRuns: {
    create: (userId: string, input: BenchmarkRunCreateInput) => persistenceRepo.createBenchmarkRun(userId, input),
    list: (userId: string, limit?: number) => persistenceRepo.listBenchmarkRuns(userId, limit),
  },
  storageBackups: {
    create: (userId: string, input: StorageBackupCreateInput) => persistenceRepo.createStorageBackup(userId, input),
    list: (userId: string, limit?: number) => persistenceRepo.listStorageBackups(userId, limit),
  },
  syncEvents: {
    create: (userId: string, input: SyncEventCreateInput) => persistenceRepo.createSyncEvent(userId, input),
    list: (userId: string, limit?: number, status?: string) => persistenceRepo.listSyncEvents(userId, limit, status),
    patch: (userId: string, id: string, input: SyncEventPatchInput) => persistenceRepo.patchSyncEvent(userId, id, input),
  },
  userPreferences: {
    set: (userId: string, input: UserPreferenceCreateInput) => persistenceRepo.setUserPreference(userId, input),
    get: (userId: string, key: string) => persistenceRepo.getUserPreference(userId, key),
    list: (userId: string, limit?: number) => persistenceRepo.listUserPreferences(userId, limit),
  },
};
