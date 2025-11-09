import dotenv from 'dotenv';

dotenv.config();

export const config = {
  port: parseInt(process.env.PORT || '4000', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
  databaseUrl: process.env.DATABASE_URL || '',
  contractsStoragePath: process.env.CONTRACTS_STORAGE_PATH || '/data/contracts',
  
  // Configuration Ollama pour l'analyse IA
  useAiAnalysis: process.env.USE_AI_ANALYSIS === 'true',
  ollamaHost: process.env.OLLAMA_HOST || 'http://ollama:11434',
  ollamaModel: process.env.OLLAMA_MODEL || 'mistral:7b',
};

// Validation des variables critiques
if (!config.databaseUrl) {
  throw new Error('DATABASE_URL environment variable is required');
}

if (!config.contractsStoragePath) {
  throw new Error('CONTRACTS_STORAGE_PATH environment variable is required');
}

