'use client';

import { useState, useEffect } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import ContractDetail from '@/components/ContractDetail';
import AnalysisResults from '@/components/AnalysisResults';
import ContractText from '@/components/ContractText';
import AnalysisProgressBar from '@/components/AnalysisProgressBar';
import { fetchContract, fetchAnalysis, Contract, AnalysisResponse } from '@/lib/api';

type Tab = 'info' | 'analysis' | 'text';

export default function ContractDetailPage() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const contractId = params.id as string;

  const [contract, setContract] = useState<Contract | null>(null);
  const [analysis, setAnalysis] = useState<AnalysisResponse | null>(null);
  const [activeTab, setActiveTab] = useState<Tab>('info');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [analysisLoading, setAnalysisLoading] = useState(false);

  useEffect(() => {
    loadContract();
    
    // Gérer l'onglet depuis l'URL
    const tabParam = searchParams.get('tab') as Tab | null;
    if (tabParam && ['info', 'analysis', 'text'].includes(tabParam)) {
      setActiveTab(tabParam);
    }
  }, [contractId, searchParams]);

  useEffect(() => {
    // Charger l'analyse si terminée et onglet actif
    if (contract?.status === 'DONE' && activeTab === 'analysis' && !analysis) {
      loadAnalysis();
    }
    
    // Rediriger automatiquement vers l'analyse si en cours de processing
    if (contract?.status === 'PROCESSING' && activeTab === 'info') {
      setActiveTab('analysis');
    }
  }, [contract, activeTab]);

  const loadContract = async () => {
    try {
      const data = await fetchContract(contractId);
      setContract(data);
      // Plus de polling ! Le SSE gère les mises à jour pendant l'analyse
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors du chargement');
    } finally {
      setLoading(false);
    }
  };

  // Callback appelé par AnalysisProgressBar quand l'analyse est terminée
  const handleAnalysisComplete = () => {
    loadContract(); // Recharger pour obtenir le nouveau statut final
  };

  const loadAnalysis = async () => {
    try {
      setAnalysisLoading(true);
      const data = await fetchAnalysis(contractId);
      setAnalysis(data);
    } catch (err) {
      console.error('Erreur lors du chargement de l\'analyse:', err);
    } finally {
      setAnalysisLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div>
      </div>
    );
  }

  if (error || !contract) {
    return (
      <div className="rounded-md bg-red-50 p-4">
        <div className="flex">
          <div className="flex-shrink-0">
            <svg className="h-5 w-5 text-red-400" viewBox="0 0 20 20" fill="currentColor">
              <path
                fillRule="evenodd"
                d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.28 7.22a.75.75 0 00-1.06 1.06L8.94 10l-1.72 1.72a.75.75 0 101.06 1.06L10 11.06l1.72 1.72a.75.75 0 101.06-1.06L11.06 10l1.72-1.72a.75.75 0 00-1.06-1.06L10 8.94 8.28 7.22z"
                clipRule="evenodd"
              />
            </svg>
          </div>
          <div className="ml-3">
            <h3 className="text-sm font-medium text-red-800">{error || 'Contrat non trouvé'}</h3>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Fil d'Ariane */}
      <nav className="flex" aria-label="Breadcrumb">
        <ol className="flex items-center space-x-4">
          <li>
            <Link href="/" className="text-gray-400 hover:text-gray-500">
              Contrats
            </Link>
          </li>
          <li>
            <div className="flex items-center">
              <svg
                className="h-5 w-5 flex-shrink-0 text-gray-300"
                fill="currentColor"
                viewBox="0 0 20 20"
              >
                <path d="M5.555 17.776l8-16 .894.448-8 16-.894-.448z" />
              </svg>
              <span className="ml-4 text-sm font-medium text-gray-700">
                {contract.name}
              </span>
            </div>
          </li>
        </ol>
      </nav>

      {/* En-tête */}
      <div className="md:flex md:items-center md:justify-between">
        <div className="min-w-0 flex-1">
          <h2 className="text-2xl font-bold leading-7 text-gray-900 sm:truncate sm:text-3xl sm:tracking-tight">
            {contract.name}
          </h2>
        </div>
        <div className="mt-4 flex md:ml-4 md:mt-0">
          <button
            type="button"
            onClick={() => router.push('/')}
            className="inline-flex items-center rounded-md bg-white px-3 py-2 text-sm font-semibold text-gray-900 shadow-sm ring-1 ring-inset ring-gray-300 hover:bg-gray-50"
          >
            Retour à la liste
          </button>
        </div>
      </div>

      {/* Onglets */}
      <div className="border-b border-gray-200">
        <nav className="-mb-px flex space-x-8">
          <button
            onClick={() => setActiveTab('info')}
            className={`${
              activeTab === 'info'
                ? 'border-primary-500 text-primary-600'
                : 'border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-700'
            } whitespace-nowrap border-b-2 py-4 px-1 text-sm font-medium`}
          >
            Informations
          </button>
          <button
            onClick={() => setActiveTab('analysis')}
            className={`${
              activeTab === 'analysis'
                ? 'border-primary-500 text-primary-600'
                : 'border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-700'
            } whitespace-nowrap border-b-2 py-4 px-1 text-sm font-medium`}
          >
            Analyse
            {contract.status === 'PROCESSING' && (
              <span className="ml-2 inline-flex items-center rounded-full bg-yellow-100 px-2 py-0.5 text-xs font-medium text-yellow-800 animate-pulse">
                ⚡ En cours
              </span>
            )}
            {contract.status === 'UPLOADED' && (
              <span className="ml-2 inline-flex items-center rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-600">
                En attente
              </span>
            )}
          </button>
          <button
            onClick={() => setActiveTab('text')}
            disabled={contract.status === 'UPLOADED' || contract.status === 'PROCESSING'}
            className={`${
              activeTab === 'text'
                ? 'border-primary-500 text-primary-600'
                : 'border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-700'
            } whitespace-nowrap border-b-2 py-4 px-1 text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed`}
          >
            Texte brut
          </button>
        </nav>
      </div>

      {/* Contenu des onglets */}
      <div className="mt-6">
        {activeTab === 'info' && <ContractDetail contract={contract} />}

        {activeTab === 'analysis' && (
          <>
            {(contract.status === 'UPLOADED' || contract.status === 'PROCESSING') && (
              <AnalysisProgressBar 
                contractId={contractId}
                onComplete={handleAnalysisComplete}
              />
            )}

            {contract.status === 'ERROR' && (
              <div className="bg-red-50 border border-red-200 rounded-lg p-6 text-center">
                <h3 className="text-sm font-medium text-red-800">
                  Erreur lors de l&apos;analyse
                </h3>
                <p className="mt-1 text-sm text-red-700">
                  Une erreur est survenue lors de l&apos;analyse du contrat.
                </p>
              </div>
            )}

            {contract.status === 'DONE' && (
              <>
                {analysisLoading && (
                  <div className="flex items-center justify-center py-12">
                    <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div>
                  </div>
                )}
                {!analysisLoading && analysis && (
                  <AnalysisResults
                    overallScore={analysis.overallScore}
                    criteria={analysis.criteria}
                    contractId={contractId}
                  />
                )}
              </>
            )}
          </>
        )}

        {activeTab === 'text' && <ContractText contractId={contractId} />}
      </div>
    </div>
  );
}

