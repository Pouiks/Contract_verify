import { Router } from 'express';
import multer from 'multer';
import {
  uploadContract,
  listContracts,
  getContract,
  getContractAnalysis,
  getContractText,
  getContractContext,
  reanalyzeContract,
  deleteContract,
} from '../controllers/contracts.controller';
import { streamProgress } from '../controllers/progress.controller';

const router = Router();

// Configuration de Multer pour l'upload en mémoire
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 50 * 1024 * 1024, // 50 MB max
  },
});

/**
 * Routes pour la gestion des contrats
 */

// Upload d'un nouveau contrat
router.post('/contracts', upload.single('file'), uploadContract);

// Liste des contrats
router.get('/contracts', listContracts);

// Détail d'un contrat
router.get('/contracts/:id', getContract);

// Résultats d'analyse
router.get('/contracts/:id/analysis', getContractAnalysis);

// Texte extrait du contrat
router.get('/contracts/:id/text', getContractText);

// Contexte étendu pour une clause spécifique
router.get('/contracts/:id/context', getContractContext);

// Suivi de progression en temps réel (SSE)
router.get('/contracts/:id/progress', streamProgress);

// Relancer l'analyse d'un contrat
router.post('/contracts/:id/reanalyze', reanalyzeContract);

// Supprimer un contrat
router.delete('/contracts/:id', deleteContract);

export default router;

