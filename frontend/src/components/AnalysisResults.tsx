'use client';

import { useState } from 'react';
import { AnalysisCriterion, getCriteriaStatusLabel, getCriteriaStatusColor, getRiskLevelColor } from '@/lib/api';
import CriterionDetailDropdown from './CriterionDetailDropdown';

interface AnalysisResultsProps {
  overallScore: number;
  criteria: AnalysisCriterion[];
  contractId?: string;
}

export default function AnalysisResults({ overallScore, criteria, contractId }: AnalysisResultsProps) {
  const [openCriterion, setOpenCriterion] = useState<string | null>(null);

  const toggleCriterion = (code: string) => {
    setOpenCriterion(openCriterion === code ? null : code);
  };

  // Calculer les statistiques
  const stats = {
    ok: criteria.filter(c => c.status === 'OK').length,
    aNegocier: criteria.filter(c => c.status === 'A_NEGOCIER').length,
    manquant: criteria.filter(c => c.status === 'MANQUANT').length,
  };

  return (
    <div className="space-y-6">
      {/* Score global */}
      <div className="bg-white shadow rounded-lg p-6">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-lg font-medium text-gray-900">Score global</h3>
            <p className="mt-1 text-sm text-gray-500">
              Évaluation globale du contrat basée sur {criteria.length} critères
            </p>
          </div>
          <div className="flex items-center">
            <div className="text-5xl font-bold text-primary-600">{overallScore}</div>
            <div className="ml-2 text-2xl text-gray-400">/100</div>
          </div>
        </div>

        {/* Barre de progression */}
        <div className="mt-4">
          <div className="w-full bg-gray-200 rounded-full h-3">
            <div
              className={`h-3 rounded-full ${
                overallScore >= 75
                  ? 'bg-green-500'
                  : overallScore >= 50
                  ? 'bg-orange-500'
                  : 'bg-red-500'
              }`}
              style={{ width: `${overallScore}%` }}
            ></div>
          </div>
        </div>
      </div>

      {/* Statistiques */}
      <div className="grid grid-cols-3 gap-4">
        <div className="bg-green-50 rounded-lg p-4">
          <div className="text-2xl font-bold text-green-700">{stats.ok}</div>
          <div className="text-sm text-green-600">OK</div>
        </div>
        <div className="bg-orange-50 rounded-lg p-4">
          <div className="text-2xl font-bold text-orange-700">{stats.aNegocier}</div>
          <div className="text-sm text-orange-600">À négocier</div>
        </div>
        <div className="bg-red-50 rounded-lg p-4">
          <div className="text-2xl font-bold text-red-700">{stats.manquant}</div>
          <div className="text-sm text-red-600">Manquant</div>
        </div>
      </div>

      {/* Tableau des critères */}
      <div className="bg-white shadow rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-200">
          <h3 className="text-lg font-medium text-gray-900">Détail des critères</h3>
        </div>
        <div className="divide-y divide-gray-200">
          {criteria.map((criterion) => {
            const isOpen = openCriterion === criterion.code;
            const hasDetails = criterion.details && criterion.details.findings && criterion.details.findings.length > 0;
            
            return (
              <div key={criterion.code} className="transition-colors">
                {/* Section cliquable pour ouvrir/fermer les détails */}
                <div
                  onClick={() => hasDetails && toggleCriterion(criterion.code)}
                  className={`p-6 ${hasDetails ? 'cursor-pointer hover:bg-gray-50' : ''} transition-colors`}
                >
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-3">
                        {/* Icône d'expansion si des détails sont disponibles */}
                        {hasDetails && (
                          <svg
                            className={`w-5 h-5 text-gray-400 transition-transform ${isOpen ? 'rotate-90' : ''}`}
                            fill="none"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                          >
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                          </svg>
                        )}
                        <h4 className="text-sm font-medium text-gray-900">{criterion.label}</h4>
                        <span
                          className={`inline-flex rounded-full px-2 py-1 text-xs font-semibold ${getCriteriaStatusColor(
                            criterion.status
                          )}`}
                        >
                          {getCriteriaStatusLabel(criterion.status)}
                        </span>
                      </div>
                      <p className={`mt-2 text-sm text-gray-600 ${hasDetails ? 'ml-8' : ''}`}>{criterion.summary}</p>
                    </div>
                    <div className="ml-4 flex-shrink-0">
                      <div className={`text-sm font-medium ${getRiskLevelColor(criterion.riskLevel)}`}>
                        {criterion.riskLevel === 'LOW' && '● Risque faible'}
                        {criterion.riskLevel === 'MEDIUM' && '● Risque moyen'}
                        {criterion.riskLevel === 'HIGH' && '● Risque élevé'}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Détails dépliables */}
                {hasDetails && (
                  <div className={`px-6 pb-6 ${hasDetails ? 'ml-8' : ''}`}>
                    <CriterionDetailDropdown 
                      criterion={criterion} 
                      isOpen={isOpen} 
                      contractId={contractId}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

