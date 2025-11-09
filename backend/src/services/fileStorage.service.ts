import fs from 'fs/promises';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { config } from '../config/env';

/**
 * Service de gestion du stockage des fichiers de contrats
 * 
 * SÉCURITÉ : Ce service ne doit JAMAIS logger le contenu des fichiers
 */

export interface StorageResult {
  contractId: string;
  storagePath: string;
  originalFilename: string;
}

/**
 * Sauvegarder un fichier de contrat
 */
export async function saveContractFile(
  file: Express.Multer.File
): Promise<StorageResult> {
  const contractId = uuidv4();
  
  // Créer le dossier spécifique au contrat
  const contractDir = path.join(config.contractsStoragePath, contractId);
  await fs.mkdir(contractDir, { recursive: true });

  // Déterminer l'extension du fichier
  const fileExtension = path.extname(file.originalname);
  const fileName = `original${fileExtension}`;
  const filePath = path.join(contractDir, fileName);

  // Sauvegarder le fichier
  await fs.writeFile(filePath, file.buffer);

  // Log sécurisé (sans contenu)
  console.log(`✅ Contract file saved: contractId=${contractId}, size=${file.size} bytes`);

  return {
    contractId,
    storagePath: filePath,
    originalFilename: file.originalname,
  };
}

/**
 * Récupérer le chemin du fichier d'un contrat
 */
export async function getContractFilePath(contractId: string): Promise<string | null> {
  const contractDir = path.join(config.contractsStoragePath, contractId);
  
  try {
    const files = await fs.readdir(contractDir);
    const originalFile = files.find(f => f.startsWith('original'));
    
    if (!originalFile) {
      return null;
    }
    
    return path.join(contractDir, originalFile);
  } catch (error) {
    console.error(`❌ Error reading contract directory: contractId=${contractId}`, error);
    return null;
  }
}

/**
 * Vérifier si un fichier de contrat existe
 */
export async function contractFileExists(storagePath: string): Promise<boolean> {
  try {
    await fs.access(storagePath);
    return true;
  } catch {
    return false;
  }
}

/**
 * Supprimer un fichier de contrat (si nécessaire, pour le nettoyage)
 */
export async function deleteContractFile(contractId: string): Promise<boolean> {
  const contractDir = path.join(config.contractsStoragePath, contractId);
  
  try {
    await fs.rm(contractDir, { recursive: true, force: true });
    console.log(`✅ Contract deleted: contractId=${contractId}`);
    return true;
  } catch (error) {
    console.error(`❌ Error deleting contract: contractId=${contractId}`, error);
    return false;
  }
}

/**
 * Initialiser le système de stockage (créer les dossiers nécessaires)
 */
export async function initializeStorage(): Promise<void> {
  try {
    await fs.mkdir(config.contractsStoragePath, { recursive: true });
    console.log(`✅ Storage initialized: ${config.contractsStoragePath}`);
  } catch (error) {
    console.error('❌ Error initializing storage:', error);
    throw error;
  }
}

