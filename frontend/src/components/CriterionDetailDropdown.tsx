'use client';

import { useState } from 'react';
import { AnalysisCriterion } from '@/lib/api';
import ContractContextModal from './ContractContextModal';

interface CriterionDetailDropdownProps {
  criterion: AnalysisCriterion;
  isOpen: boolean;
  contractId?: string;
}

export default function CriterionDetailDropdown({ criterion, isOpen, contractId }: CriterionDetailDropdownProps) {
  const [showContextModal, setShowContextModal] = useState(false);

  if (!criterion.details || !isOpen) return null;

  // Adapter le libellé et la couleur selon le statut
  const getIssueStyle = (status: string) => {
    switch (status) {
      case 'OK':
        return { 
          icon: '✓', 
          label: 'Justification',
          bgColor: 'bg-blue-50',
          borderColor: 'border-blue-400',
          textColor: 'text-blue-800'
        };
      case 'WARNING':
        return { 
          icon: '⚠', 
          label: 'Point d\'attention',
          bgColor: 'bg-orange-50',
          borderColor: 'border-orange-400',
          textColor: 'text-orange-800'
        };
      case 'MISSING':
      case 'CRITICAL':
        return { 
          icon: '⚠', 
          label: 'Problème identifié',
          bgColor: 'bg-red-50',
          borderColor: 'border-red-400',
          textColor: 'text-red-800'
        };
      default:
        return { 
          icon: 'ℹ', 
          label: 'Analyse détaillée',
          bgColor: 'bg-gray-50',
          borderColor: 'border-gray-400',
          textColor: 'text-gray-800'
        };
    }
  };

  const issueStyle = getIssueStyle(criterion.status);

  return (
    <div className="mt-4 space-y-4 pl-4 border-l-2 border-primary-200">
      {/* Findings - Extraits trouvés */}
      {criterion.details.findings.map((finding, idx) => (
        <div key={idx} className="bg-gray-50 rounded-lg p-4 border border-gray-200">
          <div className="flex items-start justify-between mb-3">
            <div className="text-xs font-medium text-gray-600 flex items-center gap-2">
              {finding.page && (
                <span className="inline-flex items-center px-2 py-0.5 rounded bg-blue-100 text-blue-700">
                  📄 Page {finding.page}
                </span>
              )}
              {finding.lineRange && (
                <span className="inline-flex items-center px-2 py-0.5 rounded bg-gray-200 text-gray-700">
                  Mots {finding.lineRange}
                </span>
              )}
            </div>
          </div>

          {/* Citation */}
          <div className="mb-3">
            <div className="text-xs font-semibold text-gray-700 mb-1.5 uppercase tracking-wide flex items-center gap-2">
              <svg className="w-4 h-4 text-blue-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
              Extrait du contrat
            </div>
            <blockquote className="border-l-4 border-blue-500 pl-4 py-3 bg-gradient-to-r from-blue-50 to-blue-50/30 rounded-r shadow-sm">
              <p className="text-sm text-gray-900 leading-relaxed whitespace-pre-wrap font-serif">
                {finding.quote}
              </p>
              <div className="mt-2 text-xs text-gray-500 italic">
                {finding.quote.split(' ').length} mots • 
                Utilisez cet extrait pour vérifier dans le document source
              </div>
            </blockquote>
          </div>

          {/* Bouton pour voir le contexte complet */}
          {contractId && (
            <div className="mb-3">
              <button
                onClick={() => setShowContextModal(true)}
                className="inline-flex items-center gap-2 px-3 py-2 text-sm font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors border border-blue-200"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                </svg>
                📄 Voir dans le document complet
              </button>
            </div>
          )}

          {/* Contexte élargi */}
          {finding.context && finding.context !== finding.quote && (
            <details className="mb-3 group">
              <summary className="text-xs font-semibold text-gray-700 cursor-pointer hover:text-gray-900 flex items-center gap-1">
                <svg className="w-4 h-4 transition-transform group-open:rotate-90" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
                Voir le contexte élargi
              </summary>
              <div className="mt-2 text-xs text-gray-600 bg-white p-3 rounded border border-gray-200 leading-relaxed">
                {finding.context}
              </div>
            </details>
          )}

          {/* Problème/Justification selon le statut */}
          <div className={`mb-3 ${issueStyle.bgColor} border-l-4 ${issueStyle.borderColor} p-3 rounded-r`}>
            <div className={`text-xs font-semibold ${issueStyle.textColor} mb-1.5 uppercase tracking-wide flex items-center gap-1`}>
              <span className="text-base">{issueStyle.icon}</span>
              {issueStyle.label}
            </div>
            <p className={`text-sm ${issueStyle.textColor.replace('800', '700')} leading-relaxed`}>{finding.issue}</p>
          </div>

          {/* Recommandation */}
          <div className="bg-green-50 border-l-4 border-green-400 p-3 rounded-r">
            <div className="text-xs font-semibold text-green-800 mb-1.5 uppercase tracking-wide flex items-center gap-1">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
              </svg>
              Recommandation
            </div>
            <p className="text-sm text-green-700 leading-relaxed">{finding.recommendation}</p>
          </div>
        </div>
      ))}

      {/* Clauses manquantes */}
      {criterion.details.missingClauses && criterion.details.missingClauses.length > 0 && (
        <div className="bg-red-50 rounded-lg p-4 border-l-4 border-red-500">
          <div className="flex items-start">
            <svg className="w-5 h-5 text-red-600 mr-2 flex-shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2m7-2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <div className="flex-1">
              <div className="text-sm font-semibold text-red-800 mb-2">
                Clauses manquantes dans le contrat
              </div>
              <ul className="list-disc list-inside text-sm text-red-700 space-y-1">
                {criterion.details.missingClauses.map((clause, idx) => (
                  <li key={idx}>{clause}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* Points positifs */}
      {criterion.details.positivePoints && criterion.details.positivePoints.length > 0 && (
        <div className="bg-green-50 rounded-lg p-4 border-l-4 border-green-500">
          <div className="flex items-start">
            <svg className="w-5 h-5 text-green-600 mr-2 flex-shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <div className="flex-1">
              <div className="text-sm font-semibold text-green-800 mb-2">
                Points positifs identifiés
              </div>
              <ul className="list-disc list-inside text-sm text-green-700 space-y-1">
                {criterion.details.positivePoints.map((point, idx) => (
                  <li key={idx}>{point}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* Modal de contexte */}
      {contractId && (
        <ContractContextModal
          isOpen={showContextModal}
          onClose={() => setShowContextModal(false)}
          contractId={contractId}
          criterionCode={criterion.code}
          criterionLabel={criterion.label}
        />
      )}
    </div>
  );
}
