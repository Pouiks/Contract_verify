'use client';

import { useEffect, useState } from 'react';

interface ProgressData {
  status: 'pending' | 'extracting' | 'analyzing' | 'completed' | 'error';
  currentStep: number;
  totalSteps: number;
  currentCriterion?: string;
  message: string;
  percentage: number;
  estimatedTimeRemaining?: number;
}

interface AnalysisProgressBarProps {
  contractId: string;
  onComplete?: () => void;
}

export default function AnalysisProgressBar({ contractId, onComplete }: AnalysisProgressBarProps) {
  const [progress, setProgress] = useState<ProgressData>({
    status: 'pending',
    currentStep: 0,
    totalSteps: 9,
    message: 'Démarrage de l&apos;analyse...',
    percentage: 0,
  });
  const [messageHistory, setMessageHistory] = useState<Array<{ message: string; timestamp: number }>>([]);

  useEffect(() => {
    const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
    let eventSource: EventSource | null = null;
    let reconnectTimeout: NodeJS.Timeout | null = null;
    let isConnecting = false;

    const connect = () => {
      // Ne pas se connecter si la page est cachée ou si déjà en train de se connecter
      if (document.hidden || isConnecting) return;
      
      isConnecting = true;
      eventSource = new EventSource(`${API_URL}/api/contracts/${contractId}/progress`);

      eventSource.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          
          if (data.type === 'progress') {
            const newProgress = {
              status: data.status,
              currentStep: data.currentStep,
              totalSteps: data.totalSteps,
              currentCriterion: data.currentCriterion,
              message: data.message,
              percentage: data.percentage,
              estimatedTimeRemaining: data.estimatedTimeRemaining,
            };
            
            setProgress(newProgress);

            // Ajouter le message à l'historique s'il est nouveau et non vide
            if (data.message && data.message.trim()) {
              setMessageHistory(prev => {
                const lastMessage = prev[prev.length - 1];
                // Ne pas ajouter si c'est le même message que le dernier
                if (lastMessage && lastMessage.message === data.message) {
                  return prev;
                }
                // Garder les 10 derniers messages
                const newHistory = [...prev, { message: data.message, timestamp: Date.now() }];
                return newHistory.slice(-10);
              });
            }

            // Si terminé ou erreur, fermer et notifier
            if (data.status === 'completed' || data.status === 'error') {
              setTimeout(() => {
                onComplete?.();
                eventSource?.close();
              }, 1000);
            }
          } else if (data.type === 'close') {
            eventSource?.close();
          }
        } catch (error) {
          console.error('Erreur parsing SSE message:', error);
        }
      };

      eventSource.onerror = () => {
        console.error('Erreur connexion SSE');
        eventSource?.close();
        isConnecting = false;
        
        // Réessayer la connexion si la page est toujours visible et l'analyse pas terminée
        if (!document.hidden && progress.status !== 'completed' && progress.status !== 'error') {
          reconnectTimeout = setTimeout(() => {
            console.log('Reconnexion SSE...');
            connect();
          }, 3000); // Attendre 3s avant de reconnecter
        }
      };

      eventSource.onopen = () => {
        isConnecting = false;
      };
    };

    // Gérer la visibilité de la page
    const handleVisibilityChange = () => {
      if (document.hidden) {
        // Fermer proprement quand l'onglet est caché
        eventSource?.close();
        if (reconnectTimeout) {
          clearTimeout(reconnectTimeout);
          reconnectTimeout = null;
        }
        isConnecting = false;
      } else {
        // Reconnecter quand l'onglet redevient visible (seulement si pas terminé)
        if (progress.status !== 'completed' && progress.status !== 'error') {
          connect();
        }
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    connect(); // Démarrer la connexion initiale

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      eventSource?.close();
      if (reconnectTimeout) {
        clearTimeout(reconnectTimeout);
      }
    };
  }, [contractId, onComplete]);

  const formatTime = (seconds?: number) => {
    if (!seconds || seconds < 0) return '';
    if (seconds < 60) return `~${seconds}s`;
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    if (remainingSeconds === 0) {
      return `~${minutes}min`;
    }
    return `~${minutes}min ${remainingSeconds}s`;
  };

  const getEstimatedEndTime = (seconds?: number) => {
    if (!seconds || seconds < 0) return null;
    const now = new Date();
    const endTime = new Date(now.getTime() + seconds * 1000);
    return endTime.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  };

  const getStatusColor = () => {
    switch (progress.status) {
      case 'extracting':
        return 'bg-blue-500';
      case 'analyzing':
        return 'bg-primary-500';
      case 'completed':
        return 'bg-green-500';
      case 'error':
        return 'bg-red-500';
      default:
        return 'bg-gray-400';
    }
  };

  const getStatusIcon = () => {
    switch (progress.status) {
      case 'extracting':
        return '📄';
      case 'analyzing':
        return '🤖';
      case 'completed':
        return '✅';
      case 'error':
        return '❌';
      default:
        return '⏳';
    }
  };

  return (
    <div className="rounded-lg bg-blue-50 p-6 border-2 border-blue-200">
      <div className="space-y-4">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <span className="text-2xl">{getStatusIcon()}</span>
            <div>
              <h3 className="text-lg font-semibold text-gray-900">
                Analyse en cours...
              </h3>
              <p className="text-sm text-gray-600">{progress.message}</p>
            </div>
          </div>
          
          {progress.status === 'analyzing' && (
            <div className="text-right">
              {progress.estimatedTimeRemaining && progress.estimatedTimeRemaining > 0 ? (
                <>
                  <div className="text-sm font-medium text-gray-700">
                    Terminé vers
                  </div>
                  <div className="text-lg font-semibold text-primary-600">
                    {getEstimatedEndTime(progress.estimatedTimeRemaining)}
                  </div>
                  <div className="text-xs text-gray-500 mt-1">
                    ({formatTime(progress.estimatedTimeRemaining)} restantes)
                  </div>
                </>
              ) : (
                <div className="text-sm text-gray-500 italic flex items-center justify-end gap-2">
                  <svg className="animate-spin h-4 w-4 text-primary-500" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                  Calcul du temps restant...
                </div>
              )}
            </div>
          )}
        </div>

        {/* Progress Bar */}
        <div className="space-y-2">
          <div className="flex justify-between text-sm">
            <span className="font-medium text-gray-700">
              Étape {progress.currentStep} sur {progress.totalSteps}
            </span>
            <span className="font-semibold text-primary-600">
              {progress.percentage}%
            </span>
          </div>
          
          <div className="w-full bg-gray-200 rounded-full h-3 overflow-hidden">
            <div
              className={`h-full ${getStatusColor()} transition-all duration-500 ease-out rounded-full`}
              style={{ width: `${progress.percentage}%` }}
            />
          </div>
        </div>

        {/* Current Criterion */}
        {progress.currentCriterion && (
          <div className="bg-white rounded-md p-3 border border-blue-200">
            <div className="text-xs font-medium text-gray-500 mb-1">
              Critère en cours d&apos;analyse
            </div>
            <div className="text-sm font-semibold text-gray-900 flex items-center">
              <span className="mr-2 animate-pulse">⚖️</span>
              {progress.currentCriterion}
            </div>
          </div>
        )}

        {/* Analysis Steps */}
        <div className="grid grid-cols-3 gap-2 text-xs">
          <div className={`p-2 rounded ${
            progress.currentStep >= 1 ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-500'
          }`}>
            <div className="font-medium">✓ Extraction</div>
          </div>
          <div className={`p-2 rounded ${
            progress.status === 'analyzing' ? 'bg-blue-100 text-blue-800 animate-pulse' : 
            progress.status === 'completed' ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-500'
          }`}>
            <div className="font-medium">
              {progress.status === 'analyzing' ? '⚡ Analyse IA' : '📊 Analyse'}
            </div>
          </div>
          <div className={`p-2 rounded ${
            progress.status === 'completed' ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-500'
          }`}>
            <div className="font-medium">📋 Rapport</div>
          </div>
        </div>

        {/* Message History - Style "Thinking" */}
        {messageHistory.length > 0 && (
          <div className="bg-white rounded-lg border border-gray-200 p-4 shadow-sm">
            <div className="flex items-center mb-2">
              <div className="animate-pulse h-2 w-2 bg-primary-500 rounded-full mr-2"></div>
              <span className="text-xs font-semibold text-gray-700 uppercase tracking-wide">
                Processus en temps réel
              </span>
            </div>
            <div className="space-y-1.5 max-h-48 overflow-y-auto text-xs font-mono">
              {messageHistory.map((item, idx) => (
                <div
                  key={idx}
                  className={`transition-all duration-300 ${
                    idx === messageHistory.length - 1
                      ? 'text-gray-900 font-semibold animate-pulse'
                      : 'text-gray-500'
                  }`}
                >
                  <span className="text-gray-400 mr-2">▸</span>
                  {item.message}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Info */}
        <div className="bg-blue-100 rounded-md p-3 flex items-start space-x-2">
          <svg
            className="h-5 w-5 text-blue-600 flex-shrink-0 mt-0.5"
            fill="currentColor"
            viewBox="0 0 20 20"
          >
            <path
              fillRule="evenodd"
              d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a.75.75 0 000 1.5h.253a.25.25 0 01.244.304l-.459 2.066A1.75 1.75 0 0010.747 15H11a.75.75 0 000-1.5h-.253a.25.25 0 01-.244-.304l.459-2.066A1.75 1.75 0 009.253 9H9z"
              clipRule="evenodd"
            />
          </svg>
          <p className="text-sm text-blue-800">
            Notre système analyse votre contrat selon <strong>7 critères juridiques essentiels</strong> avec notre moteur d&apos;analyse rule-based. 
            Cette analyse prend généralement <strong>3-5 secondes</strong> grâce à notre technologie de classification intelligente.
          </p>
        </div>
      </div>
    </div>
  );
}

