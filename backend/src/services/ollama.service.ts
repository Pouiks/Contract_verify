/**
 * Service d'intégration avec Ollama pour l'analyse IA des contrats
 */

import { config } from '../config/env';

export interface OllamaGenerateRequest {
  model: string;
  prompt: string;
  stream?: boolean;
  options?: {
    temperature?: number;
    top_p?: number;
    top_k?: number;
    num_predict?: number; // Limite le nombre de tokens générés
  };
}

export interface OllamaGenerateResponse {
  model: string;
  created_at: string;
  response: string;
  done: boolean;
}

/**
 * Vérifier si Ollama est disponible
 */
export async function isOllamaAvailable(): Promise<boolean> {
  try {
    const response = await fetch(`${config.ollamaHost}/api/tags`, {
      method: 'GET',
      signal: AbortSignal.timeout(5000),
    });
    return response.ok;
  } catch (error) {
    console.warn('⚠️  Ollama non disponible:', error instanceof Error ? error.message : 'Unknown error');
    return false;
  }
}

/**
 * Vérifier si un modèle est disponible
 */
export async function isModelAvailable(model: string): Promise<boolean> {
  try {
    const response = await fetch(`${config.ollamaHost}/api/tags`, {
      method: 'GET',
      signal: AbortSignal.timeout(5000),
    });
    
    if (!response.ok) return false;
    
    const data = await response.json() as { models: Array<{ name: string }> };
    const models = data.models || [];
    
    return models.some((m: { name: string }) => 
      m.name === model || m.name.startsWith(`${model}:`)
    );
  } catch (error) {
    return false;
  }
}

/**
 * Générer une réponse avec Ollama
 */
export async function generateWithOllama(
  prompt: string,
  options?: OllamaGenerateRequest['options']
): Promise<string> {
  const requestBody: OllamaGenerateRequest = {
    model: config.ollamaModel,
    prompt,
    stream: false,
    options: {
      temperature: options?.temperature ?? 0.3,
      top_p: options?.top_p ?? 0.9,
      top_k: options?.top_k ?? 40,
      num_predict: options?.num_predict,
    },
  };

  const response = await fetch(`${config.ollamaHost}/api/generate`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(requestBody),
    signal: AbortSignal.timeout(600000), // 10 minutes timeout pour contrats complexes
  });

  if (!response.ok) {
    throw new Error(`Ollama API error: ${response.status} ${response.statusText}`);
  }

  const data = await response.json() as OllamaGenerateResponse;
  return data.response;
}

/**
 * Télécharger un modèle (si pas déjà présent)
 */
export async function pullModel(model: string): Promise<void> {
  console.log(`📥 Téléchargement du modèle ${model}...`);
  
  const response = await fetch(`${config.ollamaHost}/api/pull`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ name: model }),
  });

  if (!response.ok) {
    throw new Error(`Failed to pull model ${model}: ${response.status}`);
  }

  // Le téléchargement est en streaming, on lit jusqu'à la fin
  const reader = response.body?.getReader();
  if (!reader) throw new Error('No response body');

  while (true) {
    const { done } = await reader.read();
    if (done) break;
  }

  console.log(`✅ Modèle ${model} téléchargé avec succès`);
}

