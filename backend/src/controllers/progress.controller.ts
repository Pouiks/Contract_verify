/**
 * Contrôleur pour le suivi de progression via SSE
 */

import { Request, Response } from 'express';
import { addListener } from '../services/progress.service';

/**
 * Endpoint SSE pour suivre la progression d'une analyse
 * GET /api/contracts/:id/progress
 */
export async function streamProgress(req: Request, res: Response): Promise<void> {
  const contractId = req.params.id;

  // Configuration SSE
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('Access-Control-Allow-Origin', '*');
  
  // Flush les headers immédiatement
  res.flushHeaders();

  // Envoyer un message de connexion
  res.write(`data: ${JSON.stringify({ type: 'connected', contractId })}\n\n`);

  // S'inscrire aux mises à jour
  const unsubscribe = addListener(contractId, (progress) => {
    res.write(`data: ${JSON.stringify({ type: 'progress', ...progress })}\n\n`);
    
    // Fermer la connexion si terminé ou en erreur
    if (progress.status === 'completed' || progress.status === 'error') {
      setTimeout(() => {
        res.write(`data: ${JSON.stringify({ type: 'close' })}\n\n`);
        res.end();
      }, 1000);
    }
  });

  // Nettoyer lors de la déconnexion du client
  req.on('close', () => {
    unsubscribe();
  });
}

