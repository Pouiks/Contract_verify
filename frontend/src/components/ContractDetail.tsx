'use client';

import { Contract, getStatusLabel, getStatusColor } from '@/lib/api';

interface ContractDetailProps {
  contract: Contract;
}

export default function ContractDetail({ contract }: ContractDetailProps) {
  return (
    <div className="bg-white shadow rounded-lg overflow-hidden">
      <div className="px-6 py-5 border-b border-gray-200">
        <h3 className="text-lg font-medium text-gray-900">Informations du contrat</h3>
      </div>
      <div className="px-6 py-5">
        <dl className="grid grid-cols-1 gap-x-4 gap-y-6 sm:grid-cols-2">
          <div>
            <dt className="text-sm font-medium text-gray-500">Nom</dt>
            <dd className="mt-1 text-sm text-gray-900">{contract.name}</dd>
          </div>
          <div>
            <dt className="text-sm font-medium text-gray-500">Fichier original</dt>
            <dd className="mt-1 text-sm text-gray-900">{contract.originalFilename}</dd>
          </div>
          <div>
            <dt className="text-sm font-medium text-gray-500">Statut</dt>
            <dd className="mt-1">
              <span
                className={`inline-flex rounded-full px-2 py-1 text-xs font-semibold ${getStatusColor(
                  contract.status
                )}`}
              >
                {getStatusLabel(contract.status)}
              </span>
            </dd>
          </div>
          <div>
            <dt className="text-sm font-medium text-gray-500">Date de dépôt</dt>
            <dd className="mt-1 text-sm text-gray-900">
              {new Date(contract.createdAt).toLocaleDateString('fr-FR', {
                day: '2-digit',
                month: 'long',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              })}
            </dd>
          </div>
          <div>
            <dt className="text-sm font-medium text-gray-500">Identifiant</dt>
            <dd className="mt-1 text-sm text-gray-900 font-mono">{contract.id}</dd>
          </div>
          {contract.updatedAt && (
            <div>
              <dt className="text-sm font-medium text-gray-500">Dernière mise à jour</dt>
              <dd className="mt-1 text-sm text-gray-900">
                {new Date(contract.updatedAt).toLocaleDateString('fr-FR', {
                  day: '2-digit',
                  month: 'long',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </dd>
            </div>
          )}
        </dl>
      </div>
    </div>
  );
}

