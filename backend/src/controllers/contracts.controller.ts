import { Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { saveContractFile } from '../services/fileStorage.service';
import { analyzeContract, getAnalysisResults } from '../services/analysis.service';
import { extractTextFromFile } from '../services/textExtraction.service';

const prisma = new PrismaClient();

/**
 * Contrôleur pour les endpoints de gestion des contrats
 * 
 * SÉCURITÉ : Tous les logs respectent la confidentialité (pas de contenu de contrat)
 */

/**
 * POST /api/contracts
 * Upload d'un nouveau contrat
 */
export async function uploadContract(req: Request, res: Response): Promise<void> {
  try {
    const { name } = req.body;
    const file = req.file;

    // Validation
    if (!name || !file) {
      res.status(400).json({
        error: 'Missing required fields: name and file',
      });
      return;
    }

    // Valider le type de fichier
    const allowedTypes = ['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/msword'];
    if (!allowedTypes.includes(file.mimetype)) {
      res.status(400).json({
        error: 'Invalid file type. Only PDF and DOCX files are allowed.',
      });
      return;
    }

    // Sauvegarder le fichier
    const storageResult = await saveContractFile(file);

    // Créer l'entrée en base de données
    const contract = await prisma.contract.create({
      data: {
        id: storageResult.contractId,
        name,
        originalFilename: storageResult.originalFilename,
        storagePath: storageResult.storagePath,
        status: 'UPLOADED',
      },
    });

    // Lancer l'analyse en arrière-plan (sans attendre)
    analyzeContract(contract.id, contract.storagePath)
      .catch(error => {
        console.error(`❌ Background analysis failed: contractId=${contract.id}`, error);
      });

    // Répondre immédiatement
    res.status(201).json({
      id: contract.id,
      name: contract.name,
      originalFilename: contract.originalFilename,
      status: contract.status,
      createdAt: contract.createdAt,
    });

  } catch (error) {
    console.error('❌ Error uploading contract:', error);
    res.status(500).json({
      error: 'Internal server error while uploading contract',
    });
  }
}

/**
 * GET /api/contracts
 * Liste paginée des contrats
 */
export async function listContracts(req: Request, res: Response): Promise<void> {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 10;
    const skip = (page - 1) * limit;

    const [contracts, total] = await Promise.all([
      prisma.contract.findMany({
        select: {
          id: true,
          name: true,
          originalFilename: true,
          status: true,
          createdAt: true,
          updatedAt: true,
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.contract.count(),
    ]);

    res.json({
      contracts,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });

  } catch (error) {
    console.error('❌ Error listing contracts:', error);
    res.status(500).json({
      error: 'Internal server error while listing contracts',
    });
  }
}

/**
 * GET /api/contracts/:id
 * Détail d'un contrat
 */
export async function getContract(req: Request, res: Response): Promise<void> {
  try {
    const { id } = req.params;

    const contract = await prisma.contract.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        originalFilename: true,
        status: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!contract) {
      res.status(404).json({
        error: 'Contract not found',
      });
      return;
    }

    res.json(contract);

  } catch (error) {
    console.error('❌ Error getting contract:', error);
    res.status(500).json({
      error: 'Internal server error while retrieving contract',
    });
  }
}

/**
 * GET /api/contracts/:id/analysis
 * Résultats de l'analyse d'un contrat
 */
export async function getContractAnalysis(req: Request, res: Response): Promise<void> {
  try {
    const { id } = req.params;

    // Vérifier que le contrat existe
    const contract = await prisma.contract.findUnique({
      where: { id },
      select: { id: true, status: true },
    });

    if (!contract) {
      res.status(404).json({
        error: 'Contract not found',
      });
      return;
    }

    // Vérifier le statut
    if (contract.status === 'UPLOADED' || contract.status === 'PROCESSING') {
      res.status(202).json({
        message: 'Analysis is still in progress',
        status: contract.status,
      });
      return;
    }

    if (contract.status === 'ERROR') {
      res.status(500).json({
        error: 'Analysis failed',
      });
      return;
    }

    // Récupérer les résultats
    const results = await getAnalysisResults(id);

    if (!results) {
      res.status(404).json({
        error: 'Analysis results not found',
      });
      return;
    }

    res.json({
      contractId: id,
      overallScore: results.overallScore,
      criteria: results.criteria,
    });

  } catch (error) {
    console.error('❌ Error getting analysis:', error);
    res.status(500).json({
      error: 'Internal server error while retrieving analysis',
    });
  }
}

/**
 * GET /api/contracts/:id/text
 * Texte extrait du contrat
 */
export async function getContractText(req: Request, res: Response): Promise<void> {
  try {
    const { id } = req.params;

    // Vérifier que le contrat existe
    const contract = await prisma.contract.findUnique({
      where: { id },
      select: { id: true, storagePath: true },
    });

    if (!contract) {
      res.status(404).json({
        error: 'Contract not found',
      });
      return;
    }

    // Extraire le texte
    const extraction = await extractTextFromFile(contract.storagePath);

    if (!extraction.success) {
      res.status(500).json({
        error: 'Failed to extract text from contract',
        details: extraction.error,
      });
      return;
    }

    res.json({
      contractId: id,
      text: extraction.text,
      wordCount: extraction.wordCount,
      pageCount: extraction.pageCount,
    });

  } catch (error) {
    console.error('❌ Error getting contract text:', error);
    res.status(500).json({
      error: 'Internal server error while extracting contract text',
    });
  }
}

/**
 * GET /api/contracts/:id/context
 * Obtenir le contexte étendu autour d'une clause spécifique
 */
export async function getContractContext(req: Request, res: Response): Promise<void> {
  try {
    const { id } = req.params;
    const { criterionCode } = req.query;

    // Vérifier que le contrat existe
    const contract = await prisma.contract.findUnique({
      where: { id },
      include: {
        analysis: {
          include: {
            criteria: true,
          },
        },
      },
    });

    if (!contract) {
      res.status(404).json({ error: 'Contract not found' });
      return;
    }

    // Extraire le texte complet
    const extraction = await extractTextFromFile(contract.storagePath);
    
    if (!extraction.success) {
      res.status(500).json({
        error: 'Failed to extract text from contract',
        details: extraction.error,
      });
      return;
    }

    // Si un critère spécifique est demandé
    if (criterionCode && contract.analysis) {
      const criterion = contract.analysis.criteria.find(c => c.code === criterionCode);
      
      if (criterion) {
        const details = criterion.details as any;
        
        res.json({
          contractId: id,
          fullText: extraction.text,
          criterion: {
            code: criterion.code,
            label: criterion.label,
            extendedContext: details.extendedContext || null,
            foundInSections: details.foundInSections || [],
          },
        });
        return;
      }
    }

    // Sinon, renvoyer le texte complet
    res.json({
      contractId: id,
      fullText: extraction.text,
      wordCount: extraction.wordCount,
      pageCount: extraction.pageCount,
    });

  } catch (error) {
    console.error('❌ Error getting contract context:', error);
    res.status(500).json({
      error: 'Internal server error while getting contract context',
    });
  }
}

/**
 * POST /api/contracts/:id/reanalyze
 * Relancer l'analyse d'un contrat
 */
export async function reanalyzeContract(req: Request, res: Response): Promise<void> {
  try {
    const { id } = req.params;

    // Vérifier que le contrat existe
    const contract = await prisma.contract.findUnique({
      where: { id },
      select: { id: true, storagePath: true, status: true },
    });

    if (!contract) {
      res.status(404).json({
        error: 'Contract not found',
      });
      return;
    }

    // Vérifier qu'une analyse n'est pas déjà en cours
    if (contract.status === 'PROCESSING') {
      res.status(409).json({
        error: 'Analysis already in progress',
      });
      return;
    }

    // Réinitialiser le statut
    await prisma.contract.update({
      where: { id },
      data: { status: 'UPLOADED' },
    });

    // Lancer l'analyse en arrière-plan
    analyzeContract(contract.id, contract.storagePath)
      .catch(error => {
        console.error(`❌ Background reanalysis failed: contractId=${contract.id}`, error);
      });

    res.json({
      message: 'Analysis restarted',
      contractId: id,
    });

  } catch (error) {
    console.error('❌ Error reanalyzing contract:', error);
    res.status(500).json({
      error: 'Internal server error while reanalyzing contract',
    });
  }
}

/**
 * DELETE /api/contracts/:id
 * Supprimer un contrat (fichier + données)
 */
export async function deleteContract(req: Request, res: Response): Promise<void> {
  try {
    const { id } = req.params;

    // Vérifier que le contrat existe
    const contract = await prisma.contract.findUnique({
      where: { id },
      select: { id: true, storagePath: true, name: true },
    });

    if (!contract) {
      res.status(404).json({
        error: 'Contract not found',
      });
      return;
    }

    // Supprimer les analyses associées
    // D'abord récupérer l'ID de l'analyse
    const analysis = await prisma.contractAnalysis.findUnique({
      where: { contractId: id },
      select: { id: true },
    });

    if (analysis) {
      // Supprimer les critères de l'analyse
      await prisma.contractAnalysisCriteria.deleteMany({
        where: { analysisId: analysis.id },
      });

      // Supprimer l'analyse elle-même
      await prisma.contractAnalysis.delete({
        where: { id: analysis.id },
      });
    }

    // Supprimer le contrat de la base de données
    await prisma.contract.delete({
      where: { id },
    });

    // Supprimer le fichier physique
    const fs = require('fs').promises;
    try {
      await fs.unlink(contract.storagePath);
      console.log(`🗑️  Fichier supprimé: ${contract.storagePath}`);
    } catch (fileError) {
      console.warn(`⚠️  Impossible de supprimer le fichier: ${contract.storagePath}`, fileError);
      // On continue même si la suppression du fichier échoue
    }

    console.log(`✅ Contrat supprimé: ${contract.name} (${id})`);

    res.json({
      message: 'Contract deleted successfully',
      contractId: id,
    });

  } catch (error) {
    console.error('❌ Error deleting contract:', error);
    res.status(500).json({
      error: 'Internal server error while deleting contract',
    });
  }
}

