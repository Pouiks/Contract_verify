'use client';

import { useState, useEffect } from 'react';
import { fetchContractText, ContractTextResponse } from '@/lib/api';

interface ContractTextProps {
  contractId: string;
}

export default function ContractText({ contractId }: ContractTextProps) {
  const [textData, setTextData] = useState<ContractTextResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const loadText = async () => {
      try {
        const data = await fetchContractText(contractId);
        setTextData(data);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Erreur lors du chargement du texte');
      } finally {
        setLoading(false);
      }
    };

    loadText();
  }, [contractId]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div>
      </div>
    );
  }

  if (error) {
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
            <h3 className="text-sm font-medium text-red-800">{error}</h3>
          </div>
        </div>
      </div>
    );
  }

  if (!textData) {
    return null;
  }

  return (
    <div className="space-y-4">
      {/* Statistiques */}
      <div className="bg-white shadow rounded-lg p-4">
        <div className="flex gap-8 text-sm">
          <div>
            <span className="text-gray-500">Mots :</span>{' '}
            <span className="font-medium text-gray-900">{textData.wordCount.toLocaleString()}</span>
          </div>
          {textData.pageCount && (
            <div>
              <span className="text-gray-500">Pages :</span>{' '}
              <span className="font-medium text-gray-900">{textData.pageCount}</span>
            </div>
          )}
        </div>
      </div>

      {/* Texte extrait */}
      <div className="bg-white shadow rounded-lg p-6">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-lg font-medium text-gray-900">Texte extrait</h3>
          <button
            onClick={() => {
              navigator.clipboard.writeText(textData.text);
              alert('Texte copié dans le presse-papiers');
            }}
            className="inline-flex items-center rounded-md bg-white px-3 py-2 text-sm font-semibold text-gray-900 shadow-sm ring-1 ring-inset ring-gray-300 hover:bg-gray-50"
          >
            <svg
              className="h-4 w-4 mr-2"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"
              />
            </svg>
            Copier
          </button>
        </div>
        <div className="prose prose-sm max-w-none">
          <pre className="whitespace-pre-wrap text-sm text-gray-700 font-sans bg-gray-50 p-4 rounded border border-gray-200 max-h-96 overflow-y-auto">
            {textData.text}
          </pre>
        </div>
      </div>
    </div>
  );
}

