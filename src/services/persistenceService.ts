import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { INITIAL_OPERATOR_SETTINGS } from '../data/metroNetworkSeed';
import {
  OperatorSettings,
  OptimizationReport,
  SimulationScenario,
} from '../types/metro';
import {
  OperationType,
  auth,
  db,
  handleFirestoreError,
} from './firebaseClient';

const LOCAL_SCENARIOS_KEY = 'metromind_custom_scenarios_v1';
const LOCAL_REPORTS_KEY = 'metromind_reports_v1';
const LOCAL_SETTINGS_KEY = 'metromind_operator_settings_v1';

function sanitizeId(raw: string): string {
  const clean = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  return clean || `id_${Date.now()}`;
}

function clampStr(val: string, max: number): string {
  return String(val ?? '').trim().slice(0, max);
}

function clampNum(val: number, min: number, max: number): number {
  const n = Number.isFinite(val) ? val : min;
  return Math.min(max, Math.max(min, n));
}

// Local storage helpers (always available for offline / guest session)
export function loadLocalScenarios(): SimulationScenario[] {
  try {
    const raw = localStorage.getItem(LOCAL_SCENARIOS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalScenarios(scenarios: SimulationScenario[]): void {
  try {
    localStorage.setItem(LOCAL_SCENARIOS_KEY, JSON.stringify(scenarios.slice(0, 30)));
  } catch {
    // ignore storage quota errors
  }
}

export function loadLocalReports(): OptimizationReport[] {
  try {
    const raw = localStorage.getItem(LOCAL_REPORTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalReports(reports: OptimizationReport[]): void {
  try {
    localStorage.setItem(LOCAL_REPORTS_KEY, JSON.stringify(reports.slice(0, 30)));
  } catch {
    // ignore storage quota errors
  }
}

export function loadLocalSettings(): OperatorSettings {
  try {
    const raw = localStorage.getItem(LOCAL_SETTINGS_KEY);
    if (!raw) return INITIAL_OPERATOR_SETTINGS;
    return { ...INITIAL_OPERATOR_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return INITIAL_OPERATOR_SETTINGS;
  }
}

export function saveLocalSettings(settings: OperatorSettings): void {
  try {
    localStorage.setItem(LOCAL_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage quota errors
  }
}

// Firestore persistence helpers (enforcing firebase-blueprint.json boundaries)
export async function loadOperatorSettingsFromCloud(uid: string): Promise<OperatorSettings | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      operatorName: String(d.operatorName ?? INITIAL_OPERATOR_SETTINGS.operatorName),
      roleTitle: String(d.roleTitle ?? INITIAL_OPERATOR_SETTINGS.roleTitle),
      controlCenter: String(d.controlCenter ?? INITIAL_OPERATOR_SETTINGS.controlCenter),
      speedUnit: d.speedUnit === 'mph' ? 'mph' : 'km/h',
      timeFormat: d.timeFormat === '12h' ? '12h' : '24h',
      crowdingThresholdPct: Number(d.crowdingThresholdPct ?? 80),
      riskAlertThresholdPct: Number(d.riskAlertThresholdPct ?? 60),
      autoRecommendStrategies: Boolean(d.autoRecommendStrategies ?? true),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveOperatorSettingsToCloud(
  uid: string,
  settings: OperatorSettings
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const existing = await getDoc(doc(db, 'users', uid));
    const payload = {
      uid: sanitizeId(uid),
      operatorName: clampStr(settings.operatorName || 'Metro Controller', 80),
      roleTitle: clampStr(settings.roleTitle || 'Network Controller', 80),
      controlCenter: clampStr(settings.controlCenter || 'Meridian Metro OCC', 100),
      speedUnit: settings.speedUnit === 'mph' ? 'mph' : 'km/h',
      timeFormat: settings.timeFormat === '12h' ? '12h' : '24h',
      crowdingThresholdPct: clampNum(settings.crowdingThresholdPct, 40, 100),
      riskAlertThresholdPct: clampNum(settings.riskAlertThresholdPct, 20, 100),
      autoRecommendStrategies: Boolean(settings.autoRecommendStrategies),
      updatedAt: serverTimestamp(),
      ...(existing.exists() ? {} : { createdAt: serverTimestamp() }),
    };
    await setDoc(doc(db, 'users', uid), payload, { merge: existing.exists() });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadCloudScenarios(uid: string): Promise<SimulationScenario[]> {
  const path = 'scenarios';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('updatedAt', 'desc'),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        id: docSnap.id,
        name: String(d.name ?? 'Saved Scenario'),
        description: String(d.description ?? ''),
        presetKey: String(d.presetKey ?? 'custom'),
        isBuiltIn: false,
        demandMultiplier: Number(d.demandMultiplier ?? 1),
        startHour: Number(d.startHour ?? 8.25),
        createdAt: d.createdAt?.toDate ? d.createdAt.toDate().toISOString() : new Date().toISOString(),
        updatedAt: d.updatedAt?.toDate ? d.updatedAt.toDate().toISOString() : new Date().toISOString(),
        appliedStrategyIds: Array.isArray(d.appliedStrategyIds) ? d.appliedStrategyIds : [],
        lastMetrics: {
          avgWaitTimeMin: Number(d.avgWaitTimeMin ?? 0),
          networkLoadPct: Number(d.networkLoadPct ?? 0),
          onTimePerformancePct: Number(d.onTimePerformancePct ?? 100),
          highRiskAssetsCount: Number(d.highRiskAssetsCount ?? 0),
        },
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveScenarioToCloud(scenario: SimulationScenario): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const safeId = sanitizeId(scenario.id);
  const path = `scenarios/${safeId}`;
  try {
    const existing = await getDoc(doc(db, 'scenarios', safeId));
    const strategyIds = (scenario.appliedStrategyIds ?? [])
      .slice(0, 12)
      .map((s) => clampStr(s, 64));

    const payload = {
      id: safeId,
      ownerId: sanitizeId(uid),
      name: clampStr(scenario.name || 'Custom Scenario', 100),
      description: clampStr(scenario.description || '', 400),
      presetKey: clampStr(scenario.presetKey || 'custom', 64),
      demandMultiplier: clampNum(scenario.demandMultiplier, 0.2, 3.0),
      startHour: clampNum(scenario.startHour, 0, 24),
      avgWaitTimeMin: clampNum(scenario.lastMetrics?.avgWaitTimeMin ?? 0, 0, 180),
      networkLoadPct: clampNum(scenario.lastMetrics?.networkLoadPct ?? 0, 0, 300),
      onTimePerformancePct: clampNum(scenario.lastMetrics?.onTimePerformancePct ?? 100, 0, 100),
      highRiskAssetsCount: clampNum(scenario.lastMetrics?.highRiskAssetsCount ?? 0, 0, 100),
      appliedStrategyIds: strategyIds,
      updatedAt: serverTimestamp(),
      ...(existing.exists() ? {} : { createdAt: serverTimestamp() }),
    };
    await setDoc(doc(db, 'scenarios', safeId), payload, { merge: existing.exists() });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteScenarioFromCloud(scenarioId: string): Promise<void> {
  const safeId = sanitizeId(scenarioId);
  const path = `scenarios/${safeId}`;
  try {
    await deleteDoc(doc(db, 'scenarios', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveOptimizationReportToCloud(
  report: OptimizationReport,
  scenarioForParent: SimulationScenario
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const safeScenarioId = sanitizeId(report.scenarioId);
  const safeReportId = sanitizeId(report.id);

  // Ensure parent scenario exists in Firestore so Master Gate & orphan rule succeed
  const parentRef = doc(db, 'scenarios', safeScenarioId);
  const parentSnap = await getDoc(parentRef);
  if (!parentSnap.exists()) {
    await saveScenarioToCloud({
      ...scenarioForParent,
      id: safeScenarioId,
    });
  }

  const path = `scenarios/${safeScenarioId}/reports/${safeReportId}`;
  try {
    const payload: Record<string, unknown> = {
      id: safeReportId,
      ownerId: sanitizeId(uid),
      scenarioId: safeScenarioId,
      title: clampStr(report.title || 'Optimization Report', 120),
      baselineWaitMin: clampNum(report.baselineWaitMin, 0, 180),
      optimizedWaitMin: clampNum(report.optimizedWaitMin, 0, 180),
      crowdingReductionPct: clampNum(report.crowdingReductionPct, 0, 100),
      appliedStrategies: report.appliedStrategies.slice(0, 12).map((s) => clampStr(s, 80)),
      createdAt: serverTimestamp(),
    };
    if (report.aiBriefing) {
      payload.aiBriefing = clampStr(report.aiBriefing, 2000);
    }
    await setDoc(doc(db, 'scenarios', safeScenarioId, 'reports', safeReportId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}
