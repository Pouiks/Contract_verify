/**
 * Service de suivi de progression pour l'analyse IA
 * Permet de communiquer l'avancement en temps réel via SSE
 */

export interface AnalysisProgress {
  contractId: string;
  status: 'pending' | 'extracting' | 'analyzing' | 'completed' | 'error';
  currentStep: number;
  totalSteps: number;
  currentCriterion?: string;
  message: string;
  percentage: number;
  estimatedTimeRemaining?: number; // en secondes
  startTime: number;
}

// Store en mémoire pour le suivi de progression
const progressStore = new Map<string, AnalysisProgress>();

// Listeners SSE par contractId
const listeners = new Map<string, Set<(progress: AnalysisProgress) => void>>();

// Timers pour mise à jour automatique du temps restant
const updateTimers = new Map<string, NodeJS.Timeout>();

/**
 * Initialiser une analyse
 */
export function initProgress(contractId: string, totalSteps: number): void {
  const progress: AnalysisProgress = {
    contractId,
    status: 'pending',
    currentStep: 0,
    totalSteps,
    message: 'Analyse en attente...',
    percentage: 0,
    startTime: Date.now(),
  };
  
  progressStore.set(contractId, progress);
  notifyListeners(contractId, progress);
}

/**
 * Mettre à jour la progression
 */
export function updateProgress(
  contractId: string,
  updates: Partial<Omit<AnalysisProgress, 'contractId' | 'startTime'>>
): void {
  const current = progressStore.get(contractId);
  if (!current) return;

  const updated: AnalysisProgress = {
    ...current,
    ...updates,
  };

  // Calculer le pourcentage
  if (updates.currentStep !== undefined) {
    updated.percentage = Math.round((updates.currentStep / updated.totalSteps) * 100);
  }

  // Estimer le temps restant de manière intelligente
  // APPROCHE RULE-BASED : analyse ultra-rapide en 3-5 secondes
  if (updated.currentStep > 0 && updated.status === 'analyzing') {
    // const elapsed = Date.now() - updated.startTime; // Non utilisé avec rule-based
    
    if (updated.currentStep === 1) {
      // Après extraction, estimer 3 secondes pour l'analyse rule-based
      updated.estimatedTimeRemaining = 3;
    } else if (updated.currentStep >= 2) {
      // Pendant l'analyse rule-based (très rapide)
      const criteriaProcessed = Math.max(1, updated.currentStep - 1);
      const criteriaRemaining = updated.totalSteps - updated.currentStep - 1;
      
      if (criteriaProcessed > 0 && criteriaRemaining > 0) {
        // Estimation basée sur ~0.3s par critère
        const avgTimePerCriteria = 300; // 300ms
        updated.estimatedTimeRemaining = Math.max(1, Math.ceil((avgTimePerCriteria * criteriaRemaining) / 1000));
      } else {
        updated.estimatedTimeRemaining = 1;
      }
    }
  }

  progressStore.set(contractId, updated);
  notifyListeners(contractId, updated);
  
  // Démarrer un timer pour mettre à jour le temps restant régulièrement
  // Uniquement si on est en phase d'analyse et qu'on a une estimation
  if (updated.status === 'analyzing' && updated.estimatedTimeRemaining && updated.estimatedTimeRemaining > 0) {
    startAutoUpdate(contractId);
  } else {
    stopAutoUpdate(contractId);
  }
}

/**
 * Obtenir la progression actuelle
 */
export function getProgress(contractId: string): AnalysisProgress | undefined {
  return progressStore.get(contractId);
}

/**
 * Supprimer la progression (après succès ou erreur)
 */
export function clearProgress(contractId: string): void {
  stopAutoUpdate(contractId);
  progressStore.delete(contractId);
  listeners.delete(contractId);
}

/**
 * Démarrer la mise à jour automatique du temps restant
 */
function startAutoUpdate(contractId: string): void {
  // Arrêter l'ancien timer s'il existe
  stopAutoUpdate(contractId);
  
  // Mettre à jour toutes les 2 secondes
  const timer = setInterval(() => {
    const current = progressStore.get(contractId);
    if (!current || current.status !== 'analyzing' || !current.estimatedTimeRemaining) {
      stopAutoUpdate(contractId);
      return;
    }
    
    // Recalculer le temps restant basé sur le temps écoulé
    const elapsed = Date.now() - current.startTime;
    const extractionTime = 2000;
    const analysisTime = elapsed - extractionTime;
    const criteriaAnalyzed = current.currentStep - 1;
    
    if (criteriaAnalyzed > 0) {
      const avgTimePerCriteria = analysisTime / criteriaAnalyzed;
      const criteriaRemaining = current.totalSteps - current.currentStep - 1;
      const newEstimate = Math.max(0, Math.ceil((avgTimePerCriteria * criteriaRemaining) / 1000));
      
      // Mettre à jour seulement si le changement est significatif (>2s de différence)
      if (Math.abs(newEstimate - current.estimatedTimeRemaining) >= 2) {
        const updated: AnalysisProgress = {
          ...current,
          estimatedTimeRemaining: newEstimate,
        };
        
        progressStore.set(contractId, updated);
        notifyListeners(contractId, updated);
      }
    }
  }, 2000); // Toutes les 2 secondes
  
  updateTimers.set(contractId, timer);
}

/**
 * Arrêter la mise à jour automatique
 */
function stopAutoUpdate(contractId: string): void {
  const timer = updateTimers.get(contractId);
  if (timer) {
    clearInterval(timer);
    updateTimers.delete(contractId);
  }
}

/**
 * Ajouter un listener SSE
 */
export function addListener(
  contractId: string,
  callback: (progress: AnalysisProgress) => void
): () => void {
  if (!listeners.has(contractId)) {
    listeners.set(contractId, new Set());
  }
  
  listeners.get(contractId)!.add(callback);

  // Envoyer l'état actuel immédiatement si disponible
  const current = progressStore.get(contractId);
  if (current) {
    callback(current);
  }

  // Retourner une fonction pour se désinscrire
  return () => {
    const set = listeners.get(contractId);
    if (set) {
      set.delete(callback);
      if (set.size === 0) {
        listeners.delete(contractId);
      }
    }
  };
}

/**
 * Notifier tous les listeners
 */
function notifyListeners(contractId: string, progress: AnalysisProgress): void {
  const set = listeners.get(contractId);
  if (!set) return;

  set.forEach(callback => {
    try {
      callback(progress);
    } catch (error) {
      console.error('Error notifying progress listener:', error);
    }
  });
}

