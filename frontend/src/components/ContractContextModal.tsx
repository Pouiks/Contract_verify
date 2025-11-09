'use client';

import { useState, useEffect } from 'react';
import { fetchContractContext } from '@/lib/api';

interface ContractContextModalProps {
  isOpen: boolean;
  onClose: () => void;
  contractId: string;
  criterionCode: string;
  criterionLabel: string;
}

export default function ContractContextModal({
  isOpen,
  onClose,
  contractId,
  criterionCode,
  criterionLabel,
}: ContractContextModalProps) {
  const [loading, setLoading] = useState(true);
  const [fullText, setFullText] = useState('');
  const [extendedContext, setExtendedContext] = useState<any>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;

    const loadContext = async () => {
      try {
        setLoading(true);
        setError('');
        const data = await fetchContractContext(contractId, criterionCode);
        setFullText(data.fullText || '');
        setExtendedContext(data.criterion?.extendedContext);
      } catch (err) {
        console.error('Error fetching contract context:', err);
        setError(err instanceof Error ? err.message : 'Erreur lors de la récupération du contexte');
      } finally {
        setLoading(false);
      }
    };

    loadContext();
  }, [isOpen, contractId, criterionCode]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-6xl h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b">
          <div>
            <h2 className="text-xl font-bold text-gray-900">
              Visualisation du contrat
            </h2>
            <p className="text-sm text-gray-600 mt-1">
              Clause : {criterionLabel}
            </p>
          </div>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 transition-colors"
          >
            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-hidden flex">
          {loading ? (
            <div className="flex items-center justify-center w-full">
              <div className="text-center">
                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600 mx-auto mb-4"></div>
                <p className="text-gray-600">Chargement du contexte...</p>
              </div>
            </div>
          ) : error ? (
            <div className="flex items-center justify-center w-full">
              <div className="text-center text-red-600">
                <p className="font-semibold">Erreur</p>
                <p className="text-sm mt-2">{error}</p>
              </div>
            </div>
          ) : (
            <div className="flex w-full gap-4 p-6 overflow-hidden">
              {/* Texte complet à gauche */}
              <div className="w-1/2 flex flex-col">
                <h3 className="text-sm font-semibold text-gray-700 mb-3 flex items-center gap-2">
                  <svg className="w-5 h-5 text-blue-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                  Texte complet du contrat
                </h3>
                <div className="flex-1 overflow-y-auto bg-gray-50 rounded-lg p-4 border border-gray-200">
                  <pre className="whitespace-pre-wrap font-mono text-xs text-gray-700 leading-relaxed">
                    {fullText}
                  </pre>
                </div>
              </div>

              {/* Contexte étendu à droite */}
              <div className="w-1/2 flex flex-col">
                <h3 className="text-sm font-semibold text-gray-700 mb-3 flex items-center gap-2">
                  <svg className="w-5 h-5 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                  </svg>
                  Contexte étendu de la clause
                </h3>
                <div className="flex-1 overflow-y-auto">
                  {extendedContext ? (
                    <div className="space-y-4">
                      {/* Infos article */}
                      {(extendedContext.articleNumber || extendedContext.articleTitle) && (
                        <div className="bg-blue-50 rounded-lg p-4 border border-blue-200">
                          {extendedContext.articleNumber && (
                            <div className="text-sm font-semibold text-blue-900 mb-1">
                              Article {extendedContext.articleNumber}
                            </div>
                          )}
                          {extendedContext.articleTitle && (
                            <div className="text-sm text-blue-700">
                              {extendedContext.articleTitle}
                            </div>
                          )}
                          {(extendedContext.lineStart || extendedContext.lineEnd) && (
                            <div className="text-xs text-blue-600 mt-2">
                              Lignes {extendedContext.lineStart} - {extendedContext.lineEnd}
                            </div>
                          )}
                        </div>
                      )}

                      {/* Contexte complet */}
                      <div className="bg-yellow-50 rounded-lg p-4 border-l-4 border-yellow-400">
                        <div className="text-xs font-semibold text-yellow-900 mb-2 uppercase">
                          📍 Section pertinente surlignée
                        </div>
                        <div className="text-sm text-gray-900 leading-relaxed whitespace-pre-wrap">
                          {extendedContext.fullContext}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="bg-gray-100 rounded-lg p-4 text-center text-gray-600">
                      <p>Aucun contexte étendu disponible pour cette clause.</p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-gray-200 hover:bg-gray-300 text-gray-800 rounded-lg transition-colors"
          >
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
}

