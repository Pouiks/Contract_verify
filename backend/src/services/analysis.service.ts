import { PrismaClient, CriteriaStatus, RiskLevel } from '@prisma/client';
import { getAllCriteria, AnalysisCriterion } from '../data/analysisCriteria';
import { extractTextFromFile } from './textExtraction.service';
import { generateWithOllama, isOllamaAvailable } from './ollama.service';
import { initProgress, updateProgress, clearProgress } from './progress.service';
import { parseContract } from './contractParser.service';
import { analyzeContractRuleBased } from './ruleBasedAnalysis.service';

/**
 * Service d'analyse contractuelle avec Ollama
 * 
 * Ce service utilise Ollama (mistral:7b) pour l'analyse réelle des contrats.
 * Une version simulée est disponible en fallback si Ollama n'est pas disponible.
 * 
 * SÉCURITÉ : Ne JAMAIS logger le contenu complet des contrats
 */

const prisma = new PrismaClient();

// PROMPT D'ANALYSE IA OPTIMISÉ
const AI_ANALYSIS_PROMPT = `Tu es un expert en droit des contrats informatiques (TMA, SaaS, intégration, partenariat, licence logicielle).

Analyse le texte ci-dessous et rédige une évaluation claire et utile pour un collaborateur non-juriste.

### Objectif

Donner un avis juridique synthétique, exploitable en réunion :

- Identifier les clauses essentielles présentes, insuffisantes ou manquantes.
- Évaluer le risque juridique associé (faible / moyen / élevé).
- Fournir des explications courtes mais pédagogiques.
- Donner une recommandation concrète et compréhensible.

### Clauses à vérifier

1. Propriété intellectuelle
2. Confidentialité / NDA
3. Limitation de responsabilité
4. Durée et résiliation
5. Tarification et paiements
6. Garanties et support
7. Données personnelles / RGPD
8. Droit applicable et juridiction

### Format de réponse

Réponds dans un tableau clair :

| Clause | Statut | Risque | Extrait clé | Analyse rapide | Recommandation |
|--------|---------|---------|--------------|----------------|----------------|
| Propriété intellectuelle | Présente / Insuffisante / Absente | Faible / Moyen / Élevé | "..." | Explique en 2 phrases max le problème | Recommandation courte et concrète |

### Contraintes

- Maximum **120 mots par clause**.
- Analyse **argumentée mais concise** (pas de texte juridique brut).
- Si la clause est absente, indique-le et explique les conséquences.
- Termine par une **conclusion générale** avec une appréciation globale du contrat :
  > "Niveau de risque global : ..."
  > "Ce contrat est exploitable / à renégocier / à reformuler avant signature."

### Style attendu

- Ton professionnel, clair et fluide.
- Aucune phrase creuse ni généralité ("clause à améliorer").
- Langage humain : on doit comprendre sans être juriste.

### Entrée à analyser

Contrat :

{contractText}`;

export interface AnalysisResult {
  overallScore: number;
  criteria: CriterionResult[];
}

export interface CriterionResult {
  code: string;
  label: string;
  status: CriteriaStatus;
  riskLevel: RiskLevel;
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

/**
 * Analyser un contrat de manière asynchrone
 * 
 * Cette fonction :
 * 1. Extrait le texte du contrat
 * 2. Analyse le contrat (version POC : simulée)
 * 3. Sauvegarde les résultats en base
 * 4. Met à jour le statut du contrat
 */
export async function analyzeContract(contractId: string, filePath: string): Promise<void> {
  const startTime = Date.now();
  console.log(`🔍 Starting analysis: contractId=${contractId}`);

  const criteria = getAllCriteria();

  // Initialiser le suivi de progression
  initProgress(contractId, criteria.length + 2); // +2 pour extraction et sauvegarde

  try {
    // Mettre le contrat en statut PROCESSING
    await prisma.contract.update({
      where: { id: contractId },
      data: { status: 'PROCESSING' },
    });

    // Étape 1: Extraction du texte
    updateProgress(contractId, {
      status: 'extracting',
      currentStep: 0,
      message: 'Extraction du texte du contrat...',
    });

    const extraction = await extractTextFromFile(filePath);

    if (!extraction.success) {
      console.warn(`⚠️  Text extraction failed for contractId=${contractId}, continuing with placeholder text`);
    }

    updateProgress(contractId, {
      currentStep: 1,
      message: 'Texte extrait, démarrage de l\'analyse...',
    });

    // Étape 2: Analyser le contrat
    updateProgress(contractId, {
      status: 'analyzing',
      currentStep: 1,
      message: 'Analyse en cours...',
    });

    const analysisResult = await performAnalysis(extraction.text, contractId);

    // Étape 3: Sauvegarder les résultats
    updateProgress(contractId, {
      currentStep: criteria.length + 1,
      message: 'Sauvegarde des résultats...',
    });

    await saveAnalysisResults(contractId, analysisResult);

    // Mettre le contrat en statut DONE
    await prisma.contract.update({
      where: { id: contractId },
      data: { status: 'DONE' },
    });

    updateProgress(contractId, {
      status: 'completed',
      currentStep: criteria.length + 2,
      message: 'Analyse terminée !',
      percentage: 100,
    });

    const duration = Date.now() - startTime;
    console.log(`✅ Analysis completed: contractId=${contractId}, duration=${duration}ms, score=${analysisResult.overallScore}`);

    // Nettoyer après un délai
    setTimeout(() => clearProgress(contractId), 5000);

  } catch (error) {
    console.error(`❌ Analysis failed: contractId=${contractId}`, error);

    updateProgress(contractId, {
      status: 'error',
      message: 'Erreur lors de l\'analyse',
    });

    // Mettre le contrat en statut ERROR
    await prisma.contract.update({
      where: { id: contractId },
      data: { status: 'ERROR' },
    });

    setTimeout(() => clearProgress(contractId), 5000);

    throw error;
  }
}

/**
 * Analyser le contrat avec Ollama (IA RÉELLE) ou rule-based (RAPIDE)
 * 
 * Cette fonction choisit entre l'analyse IA et rule-based selon la configuration.
 */
async function performAnalysis(contractText: string, contractId: string): Promise<AnalysisResult> {
  const criteria = getAllCriteria();

  // Vérifier si l'analyse IA est activée
  const useAI = process.env.USE_AI_ANALYSIS === 'true';

  if (useAI) {
    // Vérifier si Ollama est disponible
    const ollamaAvailable = await isOllamaAvailable();

    if (ollamaAvailable) {
      console.log('🤖 Utilisation de l\'analyse IA (2-3 minutes sur CPU)');
      try {
        return await performAiAnalysis(contractText, criteria, contractId);
      } catch (error) {
        console.error('❌ Erreur lors de l\'analyse IA, fallback sur rule-based:', error);
      }
    } else {
      console.warn('⚠️  Ollama non disponible, fallback sur analyse rule-based');
    }
  }

  // Fallback : Analyse rule-based (3-5 secondes)
  console.log('⚡ Utilisation de l\'analyse rule-based (rapide, 3-5 secondes)');
  return await performRuleBasedAnalysis(contractText, criteria, contractId);
}

/**
 * Analyse Rule-Based (RAPIDE - 3-5 secondes)
 * Parsing + Classification + Scoring algorithmique
 */
async function performRuleBasedAnalysis(
  contractText: string,
  criteria: AnalysisCriterion[],
  contractId: string
): Promise<AnalysisResult> {
  console.log('⚡ Démarrage analyse rule-based...');

  updateProgress(contractId, {
    currentStep: 2,
    message: '📄 Parsing de la structure du contrat...',
  });

  // 1. Parser le contrat (1 seconde)
  const parsedContract = parseContract(contractText);
  console.log(`📊 Contrat parsé : ${parsedContract.sections.length} sections, ${parsedContract.metadata.totalArticles} articles`);

  updateProgress(contractId, {
    message: '🔍 Classification et scoring des critères...',
  });

  // 2. Analyser avec règles (0.5 seconde)
  const ruleBasedResults = analyzeContractRuleBased(parsedContract, criteria);
  console.log(`✅ ${ruleBasedResults.length} critères analysés`);

  // Log détaillé des résultats
  for (const result of ruleBasedResults) {
    console.log(`  ✓ ${result.code}: ${result.status} (${result.riskLevel}) - ${result.summary}`);
  }

  // 3. Convertir au format attendu
  const criteriaResults: CriterionResult[] = ruleBasedResults.map((result, index) => {
    // Mise à jour progressive
    updateProgress(contractId, {
      currentStep: index + 2,
      currentCriterion: result.label,
      message: `✅ ${result.label} : ${result.status}`,
    });

    return {
      code: result.code,
      label: result.label,
      status: result.status,
      riskLevel: result.riskLevel,
      summary: result.summary,
      details: {
        findings: [{
          quote: result.quote,
          context: '',
          page: 1,
          lineRange: result.foundInSections.join(', ') || 'N/A',
          issue: result.issue,
          recommendation: result.recommendation,
        }],
        extendedContext: result.extendedContext, // Préserver le contexte étendu
      },
    };
  });

  const overallScore = calculateOverallScore(criteriaResults);

  console.log(`✅ Analyse rule-based terminée : score ${overallScore}/100`);

  return {
    overallScore,
    criteria: criteriaResults,
  };
}

/**
 * Analyse IA avec Ollama (PRÉCISE mais LENTE - 2-3 minutes)
 * Utilise le prompt optimisé pour une analyse juridique détaillée
 */
async function performAiAnalysis(
  contractText: string,
  criteria: AnalysisCriterion[],
  contractId: string
): Promise<AnalysisResult> {
  console.log('🤖 Démarrage analyse IA avec Ollama...');

  updateProgress(contractId, {
    currentStep: 2,
    message: '🤖 Analyse IA en cours (2-3 minutes)...',
  });

  // Limiter la taille du contrat pour éviter les timeouts (max 15000 tokens ≈ 60000 chars)
  const truncatedText = contractText.length > 60000
    ? contractText.substring(0, 60000) + '\n\n[Contrat tronqué pour raisons de performance]'
    : contractText;

  // Construire le prompt avec le texte du contrat
  const prompt = AI_ANALYSIS_PROMPT.replace('{contractText}', truncatedText);

  try {
    // Appeler Ollama avec limite de tokens pour réponse concise
    const aiResponse = await generateWithOllama(prompt, {
      temperature: 0.3,
      num_predict: 2500, // Réponse limitée pour optimiser le temps
    });

    console.log('✅ Réponse IA reçue, parsing en cours...');

    // Parser la réponse IA (format tableau Markdown)
    const criteriaResults = parseAiTableResponse(aiResponse, criteria, contractId);

    const overallScore = calculateOverallScore(criteriaResults);

    console.log(`✅ Analyse IA terminée : score ${overallScore}/100`);

    return {
      overallScore,
      criteria: criteriaResults,
    };
  } catch (error) {
    console.error('❌ Erreur lors de l\'analyse IA:', error);
    throw error;
  }
}

/**
 * Parser la réponse IA au format tableau Markdown
 */
function parseAiTableResponse(
  aiResponse: string,
  criteria: AnalysisCriterion[],
  contractId: string
): CriterionResult[] {
  const results: CriterionResult[] = [];

  // Extraire les lignes du tableau (ignore header et séparateur)
  const tableLines = aiResponse
    .split('\n')
    .filter(line => line.trim().startsWith('|') && !line.includes('---'))
    .slice(1); // Skip header

  // Mapping des labels pour matcher avec les critères
  const labelMapping: Record<string, string> = {
    'propriété intellectuelle': 'IP_PROPRIETE',
    'confidentialité': 'CONF_NDA',
    'limitation de responsabilité': 'RESP_LIMITATION',
    'durée et résiliation': 'DUREE_RESILIATION',
    'tarification': 'FIN_TARIFICATION',
    'garanties': 'RESP_GARANTIE',
    'données personnelles': 'RGPD_DPA',
    'droit applicable': 'DROIT_APPLICABLE',
  };

  for (const line of tableLines) {
    try {
      // Parser la ligne : | Clause | Statut | Risque | Extrait | Analyse | Recommandation |
      const columns = line.split('|').map(col => col.trim()).filter(col => col);

      if (columns.length < 6) continue;

      const [clauseName, statut, risque, extrait, analyse, recommandation] = columns;

      // Trouver le critère correspondant
      const clauseKey = clauseName.toLowerCase();
      let criterionCode = '';

      for (const [key, code] of Object.entries(labelMapping)) {
        if (clauseKey.includes(key)) {
          criterionCode = code;
          break;
        }
      }

      const criterion = criteria.find(c => c.code === criterionCode);
      if (!criterion) {
        console.warn(`⚠️  Critère non trouvé pour "${clauseName}"`);
        continue;
      }

      // Mapper le statut
      let status: CriteriaStatus = 'MANQUANT'; // Par défaut, considérer comme manquant
      if (statut.toLowerCase().includes('présente') || statut.toLowerCase().includes('ok')) {
        status = 'OK';
      } else if (statut.toLowerCase().includes('insuffisante')) {
        status = 'A_NEGOCIER';
      } else if (statut.toLowerCase().includes('absente') || statut.toLowerCase().includes('manquant')) {
        status = 'MANQUANT';
      }

      // Mapper le risque
      let riskLevel: RiskLevel = 'MEDIUM';
      if (risque.toLowerCase().includes('faible') || risque.toLowerCase().includes('low')) {
        riskLevel = 'LOW';
      } else if (risque.toLowerCase().includes('élevé') || risque.toLowerCase().includes('high')) {
        riskLevel = 'HIGH';
      }

      results.push({
        code: criterion.code,
        label: criterion.label,
        status,
        riskLevel,
        summary: `${statut} - ${risque}`,
        details: {
          findings: [{
            quote: extrait.replace(/^["']|["']$/g, ''), // Enlever les guillemets
            context: '',
            page: 1,
            issue: analyse,
            recommendation: recommandation,
          }],
        },
      });

      updateProgress(contractId, {
        currentCriterion: criterion.label,
        message: `✅ ${criterion.label} : ${statut}`,
      });

    } catch (error) {
      console.warn('⚠️  Erreur parsing ligne tableau:', line, error);
    }
  }

  // Si certains critères n'ont pas été trouvés dans la réponse, les ajouter comme INCONCLUANT
  for (const criterion of criteria) {
    if (!results.find(r => r.code === criterion.code)) {
      results.push({
        code: criterion.code,
        label: criterion.label,
        status: 'MANQUANT',
        riskLevel: 'HIGH',
        summary: 'Critère non analysé par l\'IA',
        details: {
          findings: [{
            quote: 'N/A',
            context: '',
            issue: 'L\'IA n\'a pas analysé ce critère dans sa réponse.',
            recommendation: 'Relancer l\'analyse ou consulter un juriste.',
          }],
        },
      });
    }
  }

  return results;
}

/**
 * Calculer le score global (0-100) basé sur les critères
 * Système STRICT avec pénalités selon le niveau de risque
 */
function calculateOverallScore(criteria: CriterionResult[]): number {
  let totalScore = 0;

  for (const criterion of criteria) {
    let baseScore = 0;

    // Score de base selon le statut
    switch (criterion.status) {
      case 'OK':
        baseScore = 100;
        break;
      case 'A_NEGOCIER':
        baseScore = 50; // Clause présente mais à améliorer
        break;
      case 'MANQUANT':
        baseScore = 0;  // Clause absente
        break;
    }

    // NOUVEAU : Pénalité selon le niveau de risque
    let riskPenalty = 0;
    if (criterion.status === 'OK') {
      // Même si OK, pénaliser selon le risque résiduel
      switch (criterion.riskLevel) {
        case 'HIGH':
          riskPenalty = 30; // OK mais risque élevé = pénalité importante
          break;
        case 'MEDIUM':
          riskPenalty = 10; // OK mais risque moyen = petite pénalité
          break;
        case 'LOW':
          riskPenalty = 0; // OK et risque faible = score complet
          break;
      }
    } else {
      // Pour A_NEGOCIER/MANQUANT, pas de pénalité supplémentaire
      // Ils sont déjà lourdement pénalisés par le baseScore
      riskPenalty = 0;
    }

    const criterionScore = Math.max(0, baseScore - riskPenalty);
    totalScore += criterionScore;
    console.log(`  📌 ${criterion.code}: ${criterion.status} (${criterion.riskLevel}) = ${baseScore} - ${riskPenalty} = ${criterionScore}`);
  }

  const finalScore = Math.round(totalScore / criteria.length);

  console.log(`📊 Score calculation: ${criteria.length} criteria, total=${totalScore}, final score: ${finalScore}/100`);

  return finalScore;
}

/**
 * Sauvegarder les résultats d'analyse en base
 */
async function saveAnalysisResults(contractId: string, result: AnalysisResult): Promise<void> {
  // Créer l'analyse
  const analysis = await prisma.contractAnalysis.create({
    data: {
      contractId,
      overallScore: result.overallScore,
      criteria: {
        create: result.criteria.map(c => ({
          code: c.code,
          label: c.label,
          status: c.status,
          riskLevel: c.riskLevel,
          summary: c.summary,
          details: c.details as any, // Stocker les détails en JSON
        })),
      },
    },
  });

  console.log(`✅ Analysis saved: analysisId=${analysis.id}, criteria count=${result.criteria.length}`);
}

/**
 * Récupérer les résultats d'analyse d'un contrat
 */
export async function getAnalysisResults(contractId: string): Promise<AnalysisResult | null> {
  const analysis = await prisma.contractAnalysis.findUnique({
    where: { contractId },
    include: { criteria: true },
  });

  if (!analysis) {
    return null;
  }

  return {
    overallScore: analysis.overallScore,
    criteria: analysis.criteria.map((c): CriterionResult => ({
      code: c.code,
      label: c.label,
      status: c.status,
      riskLevel: c.riskLevel,
      summary: c.summary,
      details: c.details as any, // Récupérer les détails depuis la base
    })),
  };
}

