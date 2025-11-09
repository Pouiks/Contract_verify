import ContractForm from '@/components/ContractForm';

export default function UploadPage() {
  return (
    <div className="max-w-2xl mx-auto">
      <div className="mb-8">
        <h2 className="text-2xl font-bold leading-7 text-gray-900 sm:truncate sm:text-3xl sm:tracking-tight">
          Nouveau contrat
        </h2>
        <p className="mt-1 text-sm text-gray-500">
          Déposez un nouveau contrat pour analyse. Le fichier restera 100% local.
        </p>
      </div>

      <div className="bg-white shadow rounded-lg p-6">
        <ContractForm />
      </div>

      <div className="mt-6 bg-blue-50 border border-blue-200 rounded-lg p-4">
        <div className="flex">
          <div className="flex-shrink-0">
            <svg
              className="h-5 w-5 text-blue-400"
              viewBox="0 0 20 20"
              fill="currentColor"
            >
              <path
                fillRule="evenodd"
                d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a.75.75 0 000 1.5h.253a.25.25 0 01.244.304l-.459 2.066A1.75 1.75 0 0010.747 15H11a.75.75 0 000-1.5h-.253a.25.25 0 01-.244-.304l.459-2.066A1.75 1.75 0 009.253 9H9z"
                clipRule="evenodd"
              />
            </svg>
          </div>
          <div className="ml-3">
            <h3 className="text-sm font-medium text-blue-800">Confidentialité</h3>
            <div className="mt-2 text-sm text-blue-700">
              <ul className="list-disc space-y-1 pl-5">
                <li>Votre contrat ne quitte jamais ce serveur local</li>
                <li>Aucune donnée n&apos;est envoyée vers des services externes</li>
                <li>L&apos;analyse est effectuée localement</li>
                <li>Formats acceptés : PDF et DOCX</li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

