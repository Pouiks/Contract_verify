/**
 * Client API pour communiquer avec le backend Contrat Guard
 * 
 * SÉCURITÉ : Toutes les communications se font en local (pas d'appels externes)
 */

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

export interface Contract {
  id: string;
  name: string;
  originalFilename: string;
  status: 'UPLOADED' | 'PROCESSING' | 'DONE' | 'ERROR';
  createdAt: string;
  updatedAt?: string;
}

export interface ContractListResponse {
  contracts: Contract[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface AnalysisCriterion {
  code: string;
  label: string;
  status: 'OK' | 'A_NEGOCIER' | 'MANQUANT';
  riskLevel: 'LOW' | 'MEDIUM' | 'HIGH';
  summary: string;
  details: {
    findings: Array<{
      quote: string;
      context: string;
      page?: number;
      lineRange?: string;
      issue: string;
      recommendation: string;
    }>;
    missingClauses?: string[];
    positivePoints?: string[];
  };
}

export interface AnalysisResponse {
  contractId: string;
  overallScore: number;
  criteria: AnalysisCriterion[];
}

export interface ContractTextResponse {
  contractId: string;
  text: string;
  wordCount: number;
  pageCount?: number;
}

/**
 * Récupérer la liste des contrats
 */
export async function fetchContracts(page: number = 1, limit: number = 10): Promise<ContractListResponse> {
  const response = await fetch(`${API_URL}/api/contracts?page=${page}&limit=${limit}`);
  
  if (!response.ok) {
    throw new Error('Failed to fetch contracts');
  }
  
  return response.json();
}

/**
 * Récupérer un contrat spécifique
 */
export async function fetchContract(id: string): Promise<Contract> {
  const response = await fetch(`${API_URL}/api/contracts/${id}`);
  
  if (!response.ok) {
    throw new Error('Failed to fetch contract');
  }
  
  return response.json();
}

/**
 * Uploader un nouveau contrat
 */
export async function uploadContract(name: string, file: File): Promise<Contract> {
  const formData = new FormData();
  formData.append('name', name);
  formData.append('file', file);
  
  const response = await fetch(`${API_URL}/api/contracts`, {
    method: 'POST',
    body: formData,
  });
  
  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || 'Failed to upload contract');
  }
  
  return response.json();
}

/**
 * Récupérer l'analyse d'un contrat
 */
export async function fetchAnalysis(contractId: string): Promise<AnalysisResponse | null> {
  const response = await fetch(`${API_URL}/api/contracts/${contractId}/analysis`);
  
  if (response.status === 202) {
    // Analyse en cours
    return null;
  }
  
  if (!response.ok) {
    throw new Error('Failed to fetch analysis');
  }
  
  return response.json();
}

/**
 * Récupérer le texte d'un contrat
 */
export async function fetchContractText(contractId: string): Promise<ContractTextResponse> {
  const response = await fetch(`${API_URL}/api/contracts/${contractId}/text`);
  
  if (!response.ok) {
    throw new Error('Failed to fetch contract text');
  }
  
  return response.json();
}

/**
 * Récupérer le contexte étendu d'une clause spécifique
 */
export async function fetchContractContext(contractId: string, criterionCode: string): Promise<any> {
  const response = await fetch(`${API_URL}/api/contracts/${contractId}/context?criterionCode=${criterionCode}`);
  
  if (!response.ok) {
    throw new Error('Failed to fetch contract context');
  }
  
  return response.json();
}

/**
 * Obtenir le label de statut en français
 */
export function getStatusLabel(status: Contract['status']): string {
  const labels: Record<Contract['status'], string> = {
    UPLOADED: 'Uploadé',
    PROCESSING: 'En cours d\'analyse',
    DONE: 'Terminé',
    ERROR: 'Erreur',
  };
  return labels[status];
}

/**
 * Obtenir la couleur du statut
 */
export function getStatusColor(status: Contract['status']): string {
  const colors: Record<Contract['status'], string> = {
    UPLOADED: 'bg-gray-100 text-gray-800',
    PROCESSING: 'bg-yellow-100 text-yellow-800',
    DONE: 'bg-green-100 text-green-800',
    ERROR: 'bg-red-100 text-red-800',
  };
  return colors[status];
}

/**
 * Obtenir le label du statut de critère
 */
export function getCriteriaStatusLabel(status: AnalysisCriterion['status']): string {
  const labels: Record<AnalysisCriterion['status'], string> = {
    OK: 'OK',
    A_NEGOCIER: 'À négocier',
    MANQUANT: 'Manquant',
  };
  return labels[status];
}

/**
 * Obtenir la couleur du statut de critère
 */
export function getCriteriaStatusColor(status: AnalysisCriterion['status']): string {
  const colors: Record<AnalysisCriterion['status'], string> = {
    OK: 'bg-green-100 text-green-800',
    A_NEGOCIER: 'bg-orange-100 text-orange-800',
    MANQUANT: 'bg-red-100 text-red-800',
  };
  return colors[status];
}

/**
 * Obtenir la couleur du niveau de risque
 */
export function getRiskLevelColor(riskLevel: AnalysisCriterion['riskLevel']): string {
  const colors: Record<AnalysisCriterion['riskLevel'], string> = {
    LOW: 'text-green-600',
    MEDIUM: 'text-orange-600',
    HIGH: 'text-red-600',
  };
  return colors[riskLevel];
}

/**
 * Supprimer un contrat
 */
export async function deleteContract(contractId: string): Promise<void> {
  const response = await fetch(`${API_URL}/api/contracts/${contractId}`, {
    method: 'DELETE',
  });

  if (!response.ok) {
    throw new Error('Failed to delete contract');
  }
}

