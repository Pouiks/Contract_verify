/**
 * Service d'analyse rule-based (rapide, 3-5 secondes)
 * Classification et scoring basés sur des règles juridiques précises
 */

import { AnalysisCriterion } from '../data/analysisCriteria';
import { CriteriaStatus, RiskLevel } from '@prisma/client';
import { 
  ParsedContract, 
  // ContractSection, // Non utilisé dans ce fichier
  extractAmounts, 
  extractDurations, 
  isVague 
} from './contractParser.service';

export interface CriterionAnalysis {
  code: string;
  label: string;
  status: CriteriaStatus;
  riskLevel: RiskLevel;
  summary: string;
  quote: string;
  issue: string;
  recommendation: string;
  foundInSections: string[]; // Numéros d'articles où trouvé
  extendedContext?: {
    fullContext: string;
    articleNumber?: string;
    articleTitle?: string;
    lineStart?: number;
    lineEnd?: number;
  };
}

/**
 * Analyser un contrat avec approche rule-based
 */
export function analyzeContractRuleBased(
  parsedContract: ParsedContract,
  criteria: AnalysisCriterion[]
): CriterionAnalysis[] {
  
  const results: CriterionAnalysis[] = [];

  for (const criterion of criteria) {
    const analysis = analyzeCriterion(criterion, parsedContract);
    results.push(analysis);
  }

  return results;
}

/**
 * AMÉLIORATION PROFESSIONNELLE : Système de scoring de pertinence
 * Calculer un score de confiance pour une section donnée (0 Î  100)
 */
function calculateSectionConfidence(
  section: { type: string; number?: string; title?: string; content: string },
  keywordGroups: { primary: RegExp[]; secondary: RegExp[]; negative: RegExp[] }
): { score: number; reasons: string[] } {
  const reasons: string[] = [];
  let score = 0;
  
  const title = section.title || '';
  const content = section.content || '';
  const fullText = title + ' ' + content;
  
  // 1. TYPE DE SECTION (critique)
  // Ignorer les paragraphes de préambule qui contiennent souvent des adresses
  if (section.type === 'paragraph' && content.length < 100) {
    reasons.push('Section trop courte (probablement préambule/adresse)');
    return { score: 0, reasons };
  }
  
  // Favoriser les articles structurés
  if (section.type === 'article') {
    score += 20;
    reasons.push('Section structurée (Article)');
  }
  
  // 2. TITRE DE SECTION (très important)
  let titleMatches = 0;
  for (const pattern of keywordGroups.primary) {
    if (pattern.test(title)) {
      titleMatches++;
      score += 30;
    }
  }
  
  if (titleMatches > 0) {
    reasons.push(`Titre pertinent (${titleMatches} mot(s)-clé(s) trouvé(s))`);
  }
  
  // 3. MOTS-CLÉS PRIMAIRES dans le contenu
  let primaryMatches = 0;
  for (const pattern of keywordGroups.primary) {
    const matches = content.match(pattern);
    if (matches) {
      primaryMatches += matches.length;
    }
  }
  
  if (primaryMatches >= 3) {
    score += 25;
    reasons.push(`${primaryMatches} occurrences de mots-clés primaires`);
  } else if (primaryMatches >= 1) {
    score += 10;
    reasons.push(`${primaryMatches} occurrence(s) de mots-clés (insuffisant)`);
  }
  
  // 4. MOTS-CLÉS SECONDAIRES (contexte juridique)
  let secondaryMatches = 0;
  for (const pattern of keywordGroups.secondary) {
    if (pattern.test(content)) {
      secondaryMatches++;
    }
  }
  
  if (secondaryMatches >= 2) {
    score += 15;
    reasons.push(`Contexte juridique riche (${secondaryMatches} termes)`);
  }
  
  // 5. LONGUEUR DU CONTENU (clause substantielle)
  const wordCount = content.split(/\s+/).length;
  if (wordCount >= 100) {
    score += 10;
    reasons.push('Contenu substantiel (>100 mots)');
  } else if (wordCount < 30) {
    score -= 20;
    reasons.push('Contenu trop court (<30 mots)');
  }
  
  // 6. FAUX POSITIFS (exclusions)
  for (const pattern of keywordGroups.negative) {
    if (pattern.test(fullText)) {
      score -= 30;
      reasons.push('âš ï¸ Faux positif détecté (adresse/signature/préambule)');
    }
  }
  
  // 7. DENSITÉ DE MOTS-CLÉS JURIDIQUES
  const legalTerms = /\b(clause|article|stipule|convenu|engage|obligation|droit|responsabilité|garantie|contrat|partie)\b/gi;
  const legalMatches = content.match(legalTerms);
  const density = legalMatches ? (legalMatches.length / wordCount) * 100 : 0;
  
  if (density > 5) {
    score += 10;
    reasons.push(`Vocabulaire juridique dense (${density.toFixed(1)}%)`);
  } else if (density < 1 && wordCount > 50) {
    score -= 15;
    reasons.push('Vocabulaire non-juridique (probablement pas une clause)');
  }
  
  // Score final entre 0 et 100
  return { score: Math.max(0, Math.min(100, score)), reasons };
}

/**
 * Filtrer les sections pertinentes avec score de confiance
 * Seuil minimal : 50/100
 */
function findRelevantSectionsWithConfidence(
  sections: Array<{ type: string; number?: string; title?: string; content: string }>,
  keywordGroups: { primary: RegExp[]; secondary: RegExp[]; negative: RegExp[] }
): Array<{ section: { type: string; number?: string; title?: string; content: string }; confidence: number; reasons: string[] }> {
  const results: Array<{ section: { type: string; number?: string; title?: string; content: string }; confidence: number; reasons: string[] }> = [];
  
  for (const section of sections) {
    const { score, reasons } = calculateSectionConfidence(section, keywordGroups);
    
    if (score >= 50) {
      results.push({
        section,
        confidence: score,
        reasons,
      });
    }
  }
  
  // Trier par score de confiance décroissant
  return results.sort((a, b) => b.confidence - a.confidence);
}

/**
 * Analyser un critère spécifique
 */
function analyzeCriterion(
  criterion: AnalysisCriterion,
  contract: ParsedContract
): CriterionAnalysis {
  
  switch (criterion.code) {
    case 'IP_PROPRIETE':
      return analyzeIntellectualProperty(criterion, contract);
    
    case 'RESP_LIMITATION':
      return analyzeResponsibility(criterion, contract);
    
    case 'CONF_NDA':
      return analyzeConfidentiality(criterion, contract);
    
    case 'FIN_TARIFICATION':
      return analyzePricing(criterion, contract);
    
    case 'DUREE_RESILIATION':
      return analyzeDuration(criterion, contract);
    
    case 'RESP_GARANTIE':
      return analyzeWarranties(criterion, contract);
    
    case 'RGPD_DPA':
      return analyzeRGPD(criterion, contract);
    
    case 'DROIT_APPLICABLE':
      return analyzeApplicableLaw(criterion, contract);
    
    default:
      return createDefaultAnalysis(criterion, contract);
  }
}

/**
 * Propriété intellectuelle - VERSION PROFESSIONNELLE
 */
function analyzeIntellectualProperty(
  criterion: AnalysisCriterion,
  contract: ParsedContract
): CriterionAnalysis {
  
  // Définir les groupes de mots-clés avec filtres anti-faux-positifs
  const keywordGroups = {
    primary: [
      /\bpropriété\s+intellectuelle\b/i,
      /\bdroits?\s+(?:d'|d)?auteur\b/i,
      /\bcession\s+(?:de\s+)?droits?\b/i,
      /\btransfert\s+(?:de\s+)?droits?\b/i,
      /\bdroits?\s+patrimoniaux?\b/i,
      /\bconcession\s+de\s+licence\b/i,
    ],
    secondary: [
      /\bexclusif(?:ve)?(?:ité)?\b/i,
      /\bnon-exclusif/i,
      /\bmonde\s+entier\b/i,
      /\bterritoire\b/i,
      /\bdurée\s+(?:de\s+)?protection\b/i,
      /\blivrables?\b/i,
      /\bdéveloppements?\b/i,
      /\bcode\s+source\b/i,
    ],
    negative: [
      /\b(?:demeurant|domicilié|situé|sis)\s+(?:au|Î |en)\s+\d/i, // Adresses
      /\breprésenté(?:e)?\s+par\s+(?:M\.|Mme|Monsieur|Madame)/i, // Représentants légaux
      /\bFait\s+Î \s+.+,\s+le\s+\d/i, // Signatures
      /\bENTRE\s*:/i, // Préambule
      /\bET\s*:/i, // Préambule
    ],
  };
  
  // Recherche avec scoring de confiance
  const relevantResults = findRelevantSectionsWithConfidence(
    contract.sections,
    keywordGroups
  );
  
  // Si aucune section avec confiance >= 50%, clause absente
  if (relevantResults.length === 0) {
    return {
      code: criterion.code,
      label: criterion.label,
      status: 'MANQUANT',
      riskLevel: 'HIGH',
      summary: 'Aucune clause de propriété intellectuelle trouvée',
      quote: 'Aucune section pertinente identifiée avec confiance suffisante dans le contrat.',
      issue: 'L\'absence de clause de propriété intellectuelle expose Î  des litiges sur la titularité des développements.',
      recommendation: 'Ajouter une clause précisant la cession des droits patrimoniaux au client.',
      foundInSections: [],
    };
  }
  
  // Prendre la section avec le score le plus élevé
  const bestMatch = relevantResults[0];
  const section = bestMatch.section;
  const content = section.content;
  
  console.log(`✅ PI détectée avec confiance ${bestMatch.confidence}% : ${bestMatch.reasons.join(', ')}`);
  
  // Analyser même si confiance < 70% (ajout d'un avertissement dans l'issue si confiance < 70%)
  // Analyse normale
  const relevantSections = [section];
  
  // Vérifier si c'est vague
  const vagueCheck = isVague(content);
  
  // Vérifier si référence Î  une annexe absente
  const hasAnnexeRef = /annexe|décrit\s+en\s+annexe/i.test(content);
  const annexeExists = contract.metadata.hasAnnexes;

  // Vérifier précision
  const hasCession = /cession|transfert|cède/i.test(content);
  const hasPrecision = /exclusif|non-exclusif|monde\s+entier|durée/i.test(content);

  let status: CriteriaStatus = 'OK';
  let riskLevel: RiskLevel = 'LOW';
  let issue = 'Conforme : Clause de propriété intellectuelle présente et précise.';

  if (vagueCheck.vague || (hasAnnexeRef && !annexeExists)) {
    status = 'A_NEGOCIER';
    riskLevel = 'MEDIUM';
    issue = `Clause présente mais insuffisante. ${vagueCheck.reasons.join(', ')}. ${hasAnnexeRef && !annexeExists ? 'Annexe mentionnée mais absente.' : ''}`;
  } else if (!hasCession || !hasPrecision) {
    status = 'A_NEGOCIER';
    riskLevel = 'MEDIUM';
    issue = 'Clause présente mais manque de précision sur la cession des droits (exclusivité, étendue géographique, durée).';
  }

  // Extraire un extrait plus long et contextuel
  const contextualQuote = extractContextualQuote(content, relevantSections, 150);
  
  // Extraire contexte étendu pour visualisation
  const extendedCtx = extractExtendedContext(content, relevantSections, 300);
  
  // Analyse détaillée avec explication du risque
  let detailedIssue = issue;
  
  // Ajouter avertissement si confiance < 70%
  if (bestMatch.confidence < 70) {
    detailedIssue = `âš ï¸ ATTENTION : Détection avec confiance moyenne (${bestMatch.confidence}%). Vérification manuelle recommandée.\n\n` + detailedIssue;
  }
  
  if (status !== 'OK') {
    if (!hasCession) {
      detailedIssue = (bestMatch.confidence < 70 ? detailedIssue.split('\n\n')[0] + '\n\n' : '') + `L'absence de clause de cession explicite des droits patrimoniaux signifie que le prestataire conserve juridiquement la propriété du code développé. En cas de litige, le client pourrait ne pas pouvoir exploiter, modifier ou revendre la solution. Risque majeur : impossibilité d'utiliser les livrables sans autorisation du prestataire, blocage des évolutions futures.`;
    } else if (!hasPrecision) {
      detailedIssue = (bestMatch.confidence < 70 ? detailedIssue.split('\n\n')[0] + '\n\n' : '') + `La clause mentionne une cession mais reste floue sur les modalités essentielles : (1) Exclusivité : le client est-il le seul Î  pouvoir exploiter cette solution ? (2) Étendue géographique : monde entier ou France uniquement ? (3) Durée : perpétuelle ou limitée ? Sans ces précisions, le client risque des restrictions d'usage non anticipées et des conflits juridiques sur l'exploitation commerciale.`;
    } else if (vagueCheck.vague || (hasAnnexeRef && !annexeExists)) {
      detailedIssue = (bestMatch.confidence < 70 ? detailedIssue.split('\n\n')[0] + '\n\n' : '') + `La clause renvoie Î  des annexes ou utilise des formulations imprécises ("sous réserve", "Î  définir"). Cette rédaction crée une insécurité juridique : en cas de désaccord, les tribunaux pourraient interpréter défavorablement au client. Les droits de propriété intellectuelle doivent être définis dans le corps du contrat de manière claire et non équivoque.`;
    }
  }
  
  // Recommandation détaillée et concrète
  let detailedRecommendation = status === 'OK' 
    ? 'La clause de propriété intellectuelle est satisfaisante. Elle définit clairement les droits cédés, leur étendue et leurs modalités. Aucune action prioritaire requise sur ce point.'
    : `Ajouter une clause explicite de type : "Le Prestataire cède au Client, Î  titre exclusif et pour le monde entier, l'intégralité des droits patrimoniaux sur les développements réalisés (code source, documentation, livrables), pour la durée légale de protection des droits d'auteur. Cette cession prend effet dès le paiement intégral des prestations." Prévoir une annexe listant précisément les livrables concernés (modules, API, bases de données, documentation technique).`;
  
  return {
    code: criterion.code,
    label: criterion.label,
    status,
    riskLevel,
    summary: status === 'OK' ? 'Clause complète sur la PI' : 'Clause PI insuffisante',
    quote: contextualQuote,
    issue: detailedIssue,
    recommendation: detailedRecommendation,
    foundInSections: relevantSections.map(s => s.number || '?'),
    extendedContext: {
      fullContext: extendedCtx.fullContext,
      articleNumber: extendedCtx.articleNumber,
      articleTitle: extendedCtx.articleTitle,
      lineStart: extendedCtx.lineStart,
      lineEnd: extendedCtx.lineEnd,
    },
  };
}

/**
 * Responsabilité et limitation - VERSION PROFESSIONNELLE
 */
function analyzeResponsibility(
  criterion: AnalysisCriterion,
  contract: ParsedContract
): CriterionAnalysis {
  
  const keywordGroups = {
    primary: [
      /\bresponsabilité\b/i,
      /\blimitation\s+de\s+responsabilité\b/i,
      /\bplafon(?:née|nement)?\b/i,
      /\bexclusion\s+de\s+responsabilité\b/i,
    ],
    secondary: [
      /\bdommages?\b/i,
      /\bindemnité(?:s)?\b/i,
      /\bfaute\s+lourde\b/i,
      /\bdol\b/i,
      /\bpréjudice\b/i,
      /\bmontant(?:s)?\s+(?:versé|payé)/i,
    ],
    negative: [
      /\b(?:demeurant|domicilié)\s+\d/i,
      /\bFait\s+Î /i,
      /\breprésenté(?:e)?\s+par/i,
    ],
  };
  
  const relevantResults = findRelevantSectionsWithConfidence(contract.sections, keywordGroups);
  
  if (relevantResults.length === 0) {
    return {
      code: criterion.code,
      label: criterion.label,
      status: 'MANQUANT',
      riskLevel: 'HIGH',
      summary: 'Aucune clause de responsabilité trouvée',
      quote: 'Aucune section pertinente identifiée avec confiance suffisante.',
      issue: 'Absence de clause de limitation de responsabilité expose Î  des risques financiers illimités.',
      recommendation: 'Ajouter une clause définissant les limites et exclusions de responsabilité.',
      foundInSections: [],
    };
  }

  const bestMatch = relevantResults[0];
  const section = bestMatch.section;
  const content = section.content;
  
  console.log(`✅ Responsabilité détectée avec confiance ${bestMatch.confidence}% : ${bestMatch.reasons.join(', ')}`);
  
  // Analyser même si confiance < 70%
  const relevantSections = [section];
  
  // Détecter limitation au montant payé (potentiellement abusive)
  const limitedToAmount = /limitée?\s+au\s+montant|plafonnée?\s+au\s+montant|montant\s+(?:total\s+)?(?:des\s+)?sommes?\s+versées?/i.test(content);
  
  // Détecter montants précis
  const amounts = extractAmounts(content);
  const hasPreciseAmount = amounts.length > 0;
  
  // Détecter faute lourde/dol
  const hasFauteLourde = /faute\s+lourde|dol(?:osive)?/i.test(content);
  
  // Note : hasExclusionIndirects supprimé (prévu pour future amélioration du scoring)
  
  // Vérifier si vague
  const vagueCheck = isVague(content);

  let status: CriteriaStatus = 'OK';
  let riskLevel: RiskLevel = 'LOW';
  let issue = 'Conforme : Clause de limitation de responsabilité équilibrée.';

  if (limitedToAmount && !hasFauteLourde) {
    status = 'A_NEGOCIER';
    riskLevel = 'HIGH';
    issue = 'Clause potentiellement abusive : limitation au montant payé sans exception pour faute lourde ou dol.';
  } else if (!hasPreciseAmount) {
    status = 'A_NEGOCIER';
    riskLevel = 'MEDIUM';
    issue = 'Clause présente mais aucun montant de limitation précis n\'est spécifié.';
  } else if (vagueCheck.vague) {
    status = 'A_NEGOCIER';
    riskLevel = 'MEDIUM';
    issue = `Clause présente mais formulation vague. ${vagueCheck.reasons.join(', ')}.`;
  }

  // Extrait contextuel
  const contextualQuote = extractContextualQuote(content, relevantSections, 120);
  
  // Extraire contexte étendu pour visualisation
  const extendedCtx = extractExtendedContext(content, relevantSections, 300);
  
  // Analyse détaillée
  let detailedIssue = issue;
  
  // Ajouter avertissement si confiance < 70%
  if (bestMatch.confidence < 70) {
    detailedIssue = `âš ï¸ ATTENTION : Détection avec confiance moyenne (${bestMatch.confidence}%). Vérification manuelle recommandée.\n\n` + detailedIssue;
  }
  if (status !== 'OK') {
    if (limitedToAmount && !hasFauteLourde) {
      detailedIssue = `La clause limite la responsabilité du prestataire au montant des sommes versées (ex: "sur les 6 derniers mois"), ce qui peut être dérisoire par rapport aux dommages réels. En l'absence d'exception pour faute lourde ou dol, même une négligence grave serait couverte. Risque majeur : si un bug critique cause 100k€ de perte et que vous avez payé 5k€, vous ne récupéreriez que 5k€. Cette clause déséquilibrée peut être considérée comme abusive en B2B.`;
    } else if (!hasPreciseAmount) {
      detailedIssue = `La clause ne fixe aucun plafond chiffré de responsabilité, ce qui crée une incertitude totale sur l'engagement financier du prestataire en cas de dommage. Sans montant précis (ex: "plafonné Î  100 000 €"), impossible d'évaluer le risque réel et de souscrire une assurance adéquate. Cette imprécision peut conduire Î  des litiges coûteux pour déterminer l'indemnisation.`;
    } else if (vagueCheck.vague) {
      detailedIssue = `La clause utilise des formulations imprécises ou renvoie Î  des conditions non définies. En droit français, les clauses de limitation de responsabilité doivent être claires et précises pour être opposables. Une rédaction floue pourrait être écartée par le juge, laissant le client sans protection contractuelle en cas de litige.`;
    }
  }
  
  // Recommandation détaillée
  let detailedRecommendation = status === 'OK'
    ? 'La clause de limitation de responsabilité est équilibrée. Elle fixe un plafond précis, préserve les exceptions légales (faute lourde, dol) et reste conforme aux pratiques B2B. Aucune modification urgente nécessaire.'
    : `Rédiger une clause équilibrée de type : "La responsabilité du Prestataire est plafonnée Î  [montant précis, ex: 150% des sommes versées ou 250 000 € maximum]. Cette limitation ne s'applique pas en cas de faute lourde, dol, ou violation des données personnelles. Les dommages indirects (perte d'exploitation, manque Î  gagner) sont exclus sauf faute intentionnelle." Adapter le plafond au risque du projet et vérifier la cohérence avec les polices d'assurance du prestataire.`;
  
  return {
    code: criterion.code,
    label: criterion.label,
    status,
    riskLevel,
    summary: status === 'OK' ? 'Limitation de responsabilité équilibrée' : 'Clause de responsabilité problématique',
    quote: contextualQuote,
    issue: detailedIssue,
    recommendation: detailedRecommendation,
    foundInSections: relevantSections.map(s => s.number || '?'),
    extendedContext: {
      fullContext: extendedCtx.fullContext,
      articleNumber: extendedCtx.articleNumber,
      articleTitle: extendedCtx.articleTitle,
      lineStart: extendedCtx.lineStart,
      lineEnd: extendedCtx.lineEnd,
    },
  };
}

/**
 * Confidentialité - VERSION PROFESSIONNELLE
 */
function analyzeConfidentiality(
  criterion: AnalysisCriterion,
  contract: ParsedContract
): CriterionAnalysis {
  
  const keywordGroups = {
    primary: [
      /\bconfidentialité\b/i,
      /\bNDA\b/i,
      /\bnon-divulgation\b/i,
      /\bsecret\s+(?:professionnel|d'affaires)\b/i,
      /\binformations?\s+confidentielles?\b/i,
    ],
    secondary: [
      /\bobligation\s+de\s+confidentialité\b/i,
      /\bdivulguer/i,
      /\bprotection\s+des\s+informations/i,
      /\bdurée\s+(?:de\s+)?confidentialité/i,
      /\bexceptions?/i,
    ],
    negative: [
      /\b(?:demeurant|domicilié)\s+\d/i,
      /\bFait\s+Î /i,
      /\breprésenté(?:e)?\s+par/i,
    ],
  };
  
  const relevantResults = findRelevantSectionsWithConfidence(contract.sections, keywordGroups);
  
  if (relevantResults.length === 0) {
    return {
      code: criterion.code,
      label: criterion.label,
      status: 'MANQUANT',
      riskLevel: 'HIGH',
      summary: 'Aucune clause de confidentialité trouvée',
      quote: 'Aucune section pertinente identifiée avec confiance suffisante.',
      issue: 'Absence de clause de confidentialité expose les informations sensibles.',
      recommendation: 'Ajouter une clause de confidentialité avec durée et périmètre précis.',
      foundInSections: [],
    };
  }

  const bestMatch = relevantResults[0];
  const section = bestMatch.section;
  const content = section.content;
  
  console.log(`✅ Confidentialité détectée avec confiance ${bestMatch.confidence}% : ${bestMatch.reasons.join(', ')}`);
  
  // Analyser même si confiance < 70%
  const relevantSections = [section];
  
  // Compter les alinéas/phrases
  const paragraphs = content.split(/\.\s+/).filter(p => p.trim().length > 20);
  const hasSufficientDetail = paragraphs.length >= 3;
  
  // Détecter durée
  const durations = extractDurations(content);
  const hasDuration = durations.length > 0;
  
  // Détecter périmètre
  const hasScope = /informations?\s+(?:techniques?|commerciales?|financières?)/i.test(content);
  
  // Vérifier vague
  const vagueCheck = isVague(content);

  let status: CriteriaStatus = 'OK';
  let riskLevel: RiskLevel = 'LOW';
  let issue = 'Conforme : Clause de confidentialité complète avec durée et périmètre définis.';

  if (!hasSufficientDetail) {
    status = 'A_NEGOCIER';
    riskLevel = 'MEDIUM';
    issue = 'Clause présente mais insuffisante (moins de 3 alinéas). Manque de détails sur le périmètre et les obligations.';
  } else if (!hasDuration) {
    status = 'A_NEGOCIER';
    riskLevel = 'MEDIUM';
    issue = 'Clause présente mais aucune durée d\'obligation n\'est précisée.';
  } else if (!hasScope) {
    status = 'A_NEGOCIER';
    riskLevel = 'MEDIUM';
    issue = 'Clause présente mais le périmètre des informations couvertes est flou.';
  } else if (vagueCheck.vague) {
    status = 'A_NEGOCIER';
    riskLevel = 'MEDIUM';
    issue = `Clause présente mais formulation vague. ${vagueCheck.reasons.join(', ')}.`;
  }

  // Extrait contextuel
  const contextualQuote = extractContextualQuote(content, relevantSections, 110);
  
  // Extraire contexte étendu pour visualisation
  const extendedCtx = extractExtendedContext(content, relevantSections, 300);
  // Analyse détaillée
  let detailedIssue = issue;
  if (status !== 'OK') {
    if (!hasSufficientDetail) {
      detailedIssue = `La clause de confidentialité est trop succincte (moins de 3 alinéas détaillés). Elle n'explicite pas suffisamment les obligations des parties : Quelles informations sont confidentielles ? Quelles exceptions (informations publiques, déjÎ  connues) ? Quelles sanctions en cas de violation ? Une clause de confidentialité efficace doit être exhaustive pour être opposable juridiquement et protéger réellement vos secrets d'affaires, données clients et savoir-faire technique.`;
    } else if (!hasDuration) {
      detailedIssue = `La clause ne précise aucune durée d'obligation de confidentialité. Sans limite temporelle claire (ex: "5 ans après la fin du contrat"), l'obligation pourrait être contestée ou considérée comme nulle. À l'inverse, certaines informations stratégiques nécessitent une protection perpétuelle. L'absence de durée crée une insécurité juridique : le prestataire peut-il divulguer vos secrets après 1 an, 10 ans, jamais ?`;
    } else if (!hasScope) {
      detailedIssue = `Le périmètre des informations couvertes est flou. Sans liste précise (données techniques, financières, commerciales, code source, documentation, fichiers clients), chaque partie peut interpréter différemment ce qui est "confidentiel". Risque : vos informations stratégiques ne seraient pas protégées car non explicitement listées. En cas de litige, le juge interprétera restrictivement une clause vague, au détriment de vos intérêts.`;
    } else if (vagueCheck.vague) {
      detailedIssue = `La clause utilise des formulations vagues ("informations sensibles", "sous réserve", "raisonnablement confidentiel"). Ces termes imprécis affaiblissent votre protection juridique. En cas de fuite d'information, le prestataire pourrait argumenter que certaines données ne rentraient pas dans sa compréhension de "sensible". Une clause de confidentialité doit être exhaustive et non équivoque pour être efficace devant les tribunaux.`;
    }
  }
  
  // Recommandation détaillée
  let detailedRecommendation = status === 'OK'
    ? 'La clause de confidentialité est satisfaisante. Elle définit clairement le périmètre des informations protégées, la durée d\'obligation et les modalités de traitement des données sensibles. Elle est conforme aux standards B2B et opposable juridiquement.'
    : `Rédiger une clause exhaustive incluant : (1) Définition précise des informations confidentielles : "Tout document technique, commercial, financier, code source, base de données, fichier client communiqué par le Client" ; (2) Durée : "pendant le contrat et 5 ans après sa fin, perpétuelle pour le code source" ; (3) Exceptions légales : informations publiques, déjÎ  connues, obtenues légalement d'un tiers ; (4) Obligations : non-divulgation, limitation d'accès, mesures de sécurité (chiffrement, accès restreint) ; (5) Sanctions : résiliation immédiate + dommages-intérêts. Prévoir un NDA spécifique si échange de données avant signature.`;
  
  return {
    code: criterion.code,
    label: criterion.label,
    status,
    riskLevel,
    summary: status === 'OK' ? 'Clause de confidentialité complète' : 'Clause de confidentialité insuffisante',
    quote: contextualQuote,
    issue: detailedIssue,
    recommendation: detailedRecommendation,
    foundInSections: relevantSections.map(s => s.number || '?'),
    extendedContext: {
      fullContext: extendedCtx.fullContext,
      articleNumber: extendedCtx.articleNumber,
      articleTitle: extendedCtx.articleTitle,
      lineStart: extendedCtx.lineStart,
      lineEnd: extendedCtx.lineEnd,
    },
  };
}

/**
 * Tarification et paiements - VERSION PROFESSIONNELLE
 */
function analyzePricing(
  criterion: AnalysisCriterion,
  contract: ParsedContract
): CriterionAnalysis {
  
  const keywordGroups = {
    primary: [
      /\bprix\b/i,
      /\btarif(?:s|ication)?\b/i,
      /\bpaiement(?:s)?\b/i,
      /\bfacturation\b/i,
      /\bmontant(?:s)?\b/i,
      /\bcoût(?:s)?\b/i,
    ],
    secondary: [
      /\béchéance(?:s)?\b/i,
      /\bdélai\s+de\s+paiement\b/i,
      /\bpénalités?\s+de\s+retard\b/i,
      /\bacompte\b/i,
      /\bforfait/i,
    ],
    negative: [
      /\b(?:demeurant|domicilié)\s+\d/i,
      /\bFait\s+Î /i,
      /\breprésenté(?:e)?\s+par/i,
    ],
  };
  
  const relevantResults = findRelevantSectionsWithConfidence(contract.sections, keywordGroups);
  
  if (relevantResults.length === 0) {
    return {
      code: criterion.code,
      label: criterion.label,
      status: 'MANQUANT',
      riskLevel: 'HIGH',
      summary: 'Aucune clause de tarification trouvée',
      quote: 'Aucune section pertinente identifiée avec confiance suffisante.',
      issue: 'Absence de conditions financières claires.',
      recommendation: 'Définir les prix, échéances et modalités de paiement.',
      foundInSections: [],
    };
  }

  const bestMatch = relevantResults[0];
  const section = bestMatch.section;
  const content = section.content;
  
  console.log(`✅ Tarification détectée avec confiance ${bestMatch.confidence}% : ${bestMatch.reasons.join(', ')}`);
  
  // Analyser même si confiance < 70%
  const relevantSections = [section];
  
  // Détecter montants
  const amounts = extractAmounts(content);
  const hasPrices = amounts.length > 0;
  
  // Détecter délais de paiement
  const hasPaymentDelay = /\d+\s+jours?|délai\s+de\s+paiement/i.test(content);
  
  // Note : hasPenalties supprimé (prévu pour future amélioration du scoring)
  
  // Vérifier vague
  const vagueCheck = isVague(content);

  let status: CriteriaStatus = 'OK';
  let riskLevel: RiskLevel = 'LOW';
  let issue = 'Conforme : Conditions financières précises avec montants et délais.';

  if (!hasPrices) {
    status = 'A_NEGOCIER';
    riskLevel = 'HIGH';
    issue = 'Clause présente mais aucun montant précis n\'est indiqué.';
  } else if (!hasPaymentDelay) {
    status = 'A_NEGOCIER';
    riskLevel: 'MEDIUM';
    issue = 'Clause présente mais délais de paiement non précisés.';
  } else if (vagueCheck.vague) {
    status = 'A_NEGOCIER';
    riskLevel = 'MEDIUM';
    issue = `Clause présente mais formulation vague. ${vagueCheck.reasons.join(', ')}.`;
  }

  // Extrait contextuel
  const contextualQuote = extractContextualQuote(content, relevantSections, 100);
  
  // Extraire contexte étendu pour visualisation
  const extendedCtx = extractExtendedContext(content, relevantSections, 300);
  // Analyse détaillée
  let detailedIssue = issue;
  if (status !== 'OK') {
    if (!hasPrices) {
      detailedIssue = `Aucun montant précis n'est indiqué dans le contrat (ni prix forfaitaire, ni tarif journalier, ni grille tarifaire). Cette absence de prix ferme expose Î  des litiges sur la facturation. Le prestataire pourrait facturer des montants arbitraires et vous n'auriez aucun référentiel contractuel pour contester. Risque financier majeur : budget incontrôlable, impossibilité de provisionner, conflits sur chaque facture. En droit, un contrat sans prix déterminé ou déterminable peut être annulé.`;
    } else if (!hasPaymentDelay) {
      detailedIssue = `Les délais de paiement ne sont pas précisés (ex: "30 jours fin de mois", "45 jours date de facture"). Sans cette information, la loi Française impose 30 jours par défaut (LME), mais cela crée une ambiguïté sur le point de départ (réception facture ? Fin prestation ?). L'absence de délai clair peut conduire Î  des retards de règlement, tensions de trésorerie et pénalités de retard non anticipées. Préjudiciable Î  la relation commerciale.`;
    } else if (vagueCheck.vague) {
      detailedIssue = `La clause financière utilise des formulations floues ("prix indicatifs", "selon devis", "Î  définir"). Ces imprécisions créent une insécurité juridique totale : impossible d'engager un budget fiable, risque de surcoûts non maîtrisés. En cas de litige, l'absence de prix ferme affaiblit votre position contractuelle. Le prestataire pourrait réviser ses tarifs unilatéralement en cours de projet.`;
    }
  }
  
  // Recommandation détaillée
  let detailedRecommendation = status === 'OK'
    ? 'Les conditions financières sont claires et précises. Les montants, échéances de paiement et modalités de facturation sont définis sans ambiguïté. Cette clause permet un suivi budgétaire fiable et prévient les litiges financiers.'
    : `Ajouter une clause financière exhaustive : (1) Prix : "Forfait global de [montant] € HT" ou "Tarif journalier de [X] € HT/jour, plafonné Î  [Y] jours" avec décomposition par phase/livrable en annexe ; (2) Modalités de paiement : "30% Î  la commande, 30% Î  mi-projet, 40% Î  la recette" ou facturation mensuelle ; (3) Délais : "Paiement Î  30 jours fin de mois date de facture" ; (4) Pénalités de retard : taux légal (3x taux BCE + 10 points) + indemnité forfaitaire de 40€ par facture ; (5) Révision des prix : conditions et limites (ex: indexation annuelle max 3%, sur justificatif). Prévoir une annexe budgétaire détaillée pour les projets >50k€.`;
  
  return {
    code: criterion.code,
    label: criterion.label,
    status,
    riskLevel,
    summary: status === 'OK' ? 'Conditions financières précises' : 'Conditions financières floues',
    quote: contextualQuote,
    issue: detailedIssue,
    recommendation: detailedRecommendation,
    foundInSections: relevantSections.map(s => s.number || '?'),
    extendedContext: {
      fullContext: extendedCtx.fullContext,
      articleNumber: extendedCtx.articleNumber,
      articleTitle: extendedCtx.articleTitle,
      lineStart: extendedCtx.lineStart,
      lineEnd: extendedCtx.lineEnd,
    },
  };
}

/**
 * Durée et résiliation - VERSION PROFESSIONNELLE
 */
function analyzeDuration(
  criterion: AnalysisCriterion,
  contract: ParsedContract
): CriterionAnalysis {
  
  const keywordGroups = {
    primary: [
      /\bdurée\b/i,
      /\brésiliation\b/i,
      /\bterme\b/i,
      /\brenouvellement\b/i,
      /\bdénonciation\b/i,
    ],
    secondary: [
      /\bpréavis\b/i,
      /\bmise\s+en\s+demeure\b/i,
      /\btacite\s+reconduction\b/i,
      /\béchéance\b/i,
    ],
    negative: [
      /\b(?:demeurant|domicilié)\s+\d/i,
      /\bFait\s+Î /i,
      /\breprésenté(?:e)?\s+par/i,
    ],
  };
  
  const relevantResults = findRelevantSectionsWithConfidence(contract.sections, keywordGroups);
  
  if (relevantResults.length === 0) {
    return {
      code: criterion.code,
      label: criterion.label,
      status: 'MANQUANT',
      riskLevel: 'HIGH',
      summary: 'Aucune clause de durée/résiliation trouvée',
      quote: 'Aucune section pertinente identifiée avec confiance suffisante.',
      issue: 'Absence de clause de durée expose Î  un engagement indéterminé.',
      recommendation: 'Définir la durée initiale, conditions de renouvellement et de résiliation.',
      foundInSections: [],
    };
  }

  const bestMatch = relevantResults[0];
  const section = bestMatch.section;
  const content = section.content;
  
  console.log(`✅ Durée/résiliation détectée avec confiance ${bestMatch.confidence}% : ${bestMatch.reasons.join(', ')}`);
  
  // Analyser même si confiance < 70%
  const relevantSections = [section];
  
  // Détecter durée
  const durations = extractDurations(content);
  const hasDuration = durations.length > 0;
  
  // Détecter conditions de résiliation
  const hasTerminationConditions = /résiliation|résilier|mettre\s+fin/i.test(content);
  const hasNotice = /préavis|mise\s+en\s+demeure/i.test(content);
  
  // Vérifier vague
  const vagueCheck = isVague(content);

  let status: CriteriaStatus = 'OK';
  let riskLevel: RiskLevel = 'LOW';
  let issue = 'Conforme : Durée et conditions de résiliation clairement définies.';

  if (!hasDuration) {
    status = 'A_NEGOCIER';
    riskLevel = 'HIGH';
    issue = 'Clause présente mais aucune durée précise n\'est indiquée.';
  } else if (!hasTerminationConditions || !hasNotice) {
    status = 'A_NEGOCIER';
    riskLevel = 'MEDIUM';
    issue = 'Clause de durée présente mais conditions de résiliation floues ou absentes.';
  } else if (vagueCheck.vague) {
    status = 'A_NEGOCIER';
    riskLevel = 'MEDIUM';
    issue = `Clause présente mais formulation vague. ${vagueCheck.reasons.join(', ')}.`;
  }

  // Extrait contextuel
  const contextualQuote = extractContextualQuote(content, relevantSections, 100);
  
  // Extraire contexte étendu pour visualisation
  const extendedCtx = extractExtendedContext(content, relevantSections, 300);
  // Analyse détaillée
  let detailedIssue = issue;
  if (status !== 'OK') {
    if (!hasDuration) {
      detailedIssue = `La durée du contrat n'est pas précisée (ex: "12 mois", "du 01/01/2024 au 31/12/2024"). Sans durée fixe, le contrat est Î  durée indéterminée et peut être résilié Î  tout moment avec un simple préavis raisonnable. Risque majeur : le prestataire peut arrêter brutalement la prestation, laissant votre projet en suspens sans recours contractuel. À l'inverse, vous pourriez être lié indéfiniment. L'absence de durée crée une instabilité totale et empêche toute planification Î  moyen terme.`;
    } else if (!hasTerminationConditions || !hasNotice) {
      detailedIssue = `La durée est mentionnée mais les conditions de résiliation ne sont pas définies : préavis (1 mois, 3 mois ?), modalités (lettre recommandée ?), conséquences financières (indemnités ? remboursement ?), sort des livrables en cours. Sans ces précisions, impossible de sortir proprement du contrat en cas de problème. Risque : blocage juridique si le prestataire refuse la résiliation, ou coûts de sortie prohibitifs non anticipés. Une clause de résiliation claire est essentielle pour préserver votre agilité.`;
    } else if (vagueCheck.vague) {
      detailedIssue = `La clause de durée/résiliation existe mais utilise des formulations floues ("préavis raisonnable", "indemnités équitables", "selon usage"). Ces imprécisions conduiront systématiquement Î  des litiges en cas de rupture. Chaque partie interprétera différemment ce qui est "raisonnable". Une rédaction vague vous prive de la sécurité juridique nécessaire pour gérer sereinement la fin de contrat.`;
    }
  }
  
  // Recommandation détaillée
  let detailedRecommendation = status === 'OK'
    ? 'La clause de durée et résiliation est satisfaisante. Elle définit clairement la période d\'engagement, les conditions de renouvellement et les modalités de résiliation. Cette rédaction équilibrée permet une sortie maîtrisée du contrat si nécessaire.'
    : `Rédiger une clause complète : (1) Durée : "Le contrat est conclu pour une durée de [12/24/36] mois Î  compter du [date]" ; (2) Renouvellement : "Tacite reconduction par périodes de [6/12] mois sauf dénonciation 3 mois avant échéance" ; (3) Résiliation pour convenance : "Chaque partie peut résilier avec préavis de [3] mois par LRAR sans indemnité si hors période initiale" ; (4) Résiliation pour manquement : "Immédiate après mise en demeure restée 30 jours sans effet" ; (5) Conséquences : "Paiement des prestations réalisées, restitution des données sous 15 jours, réversibilité selon annexe". Prévoir des sorties plus souples pour les contrats >3 ans (ex: résiliation annuelle).`;
  
  return {
    code: criterion.code,
    label: criterion.label,
    status,
    riskLevel,
    summary: status === 'OK' ? 'Durée et résiliation claires' : 'Durée/résiliation floues',
    quote: contextualQuote,
    issue: detailedIssue,
    recommendation: detailedRecommendation,
    foundInSections: relevantSections.map(s => s.number || '?'),
    extendedContext: {
      fullContext: extendedCtx.fullContext,
      articleNumber: extendedCtx.articleNumber,
      articleTitle: extendedCtx.articleTitle,
      lineStart: extendedCtx.lineStart,
      lineEnd: extendedCtx.lineEnd,
    },
  };
}

/**
 * Garanties - VERSION PROFESSIONNELLE
 */
function analyzeWarranties(
  criterion: AnalysisCriterion,
  contract: ParsedContract
): CriterionAnalysis {
  
  const keywordGroups = {
    primary: [
      /\bgarantie(?:s)?\b/i,
      /\bsupport\b/i,
      /\bmaintenance\b/i,
      /\bcorrection(?:s)?\b/i,
      /\bSLA\b/i,
    ],
    secondary: [
      /\bbug(?:s)?\b/i,
      /\bdysfonctionnement/i,
      /\bannée(?:s)?\s+de\s+garantie\b/i,
      /\bmois\s+de\s+garantie\b/i,
      /\brecette\b/i,
    ],
    negative: [
      /\b(?:demeurant|domicilié)\s+\d/i,
      /\bFait\s+Î /i,
      /\breprésenté(?:e)?\s+par/i,
    ],
  };
  
  const relevantResults = findRelevantSectionsWithConfidence(contract.sections, keywordGroups);
  
  if (relevantResults.length === 0) {
    return {
      code: criterion.code,
      label: criterion.label,
      status: 'MANQUANT',
      riskLevel: 'MEDIUM',
      summary: 'Aucune clause de garantie trouvée',
      quote: 'Aucune section pertinente identifiée avec confiance suffisante.',
      issue: 'Absence de garantie sur les livrables.',
      recommendation: 'Définir les garanties, durée et niveau de support.',
      foundInSections: [],
    };
  }

  const bestMatch = relevantResults[0];
  const section = bestMatch.section;
  const content = section.content;
  
  console.log(`✅ Garanties détectées avec confiance ${bestMatch.confidence}% : ${bestMatch.reasons.join(', ')}`);
  
  // Analyser même si confiance < 70%
  const relevantSections = [section];
  
  // Détecter durée de garantie
  const durations = extractDurations(content);
  const hasWarrantyDuration = durations.length > 0;
  
  // Note : hasSLA supprimé (prévu pour future amélioration du scoring)
  
  // Vérifier vague
  const vagueCheck = isVague(content);

  let status: CriteriaStatus = 'OK';
  let riskLevel: RiskLevel = 'LOW';
  let issue = 'Conforme : Garanties et support clairement définis.';

  if (!hasWarrantyDuration) {
    status = 'A_NEGOCIER';
    riskLevel = 'MEDIUM';
    issue = 'Clause présente mais durée de garantie non précisée.';
  } else if (vagueCheck.vague) {
    status = 'A_NEGOCIER';
    riskLevel = 'MEDIUM';
    issue = `Clause présente mais formulation vague. ${vagueCheck.reasons.join(', ')}.`;
  }

  // Extrait contextuel
  const contextualQuote = extractContextualQuote(content, relevantSections, 100);
  
  // Extraire contexte étendu pour visualisation
  const extendedCtx = extractExtendedContext(content, relevantSections, 300);
  // Analyse détaillée
  let detailedIssue = issue;
  if (status !== 'OK') {
    if (!hasWarrantyDuration) {
      detailedIssue = `La clause ne précise aucune durée de garantie (ex: "12 mois après recette", "24 mois sur les développements"). Sans période définie, la garantie légale de conformité s'applique par défaut (2 ans article L217-4 Code Conso en B2C, mais débattue en B2B). Cette absence de précision crée un flou : combien de temps le prestataire est-il tenu de corriger les bugs ? Risque : après quelques mois, le prestataire pourrait refuser toute correction gratuite, vous obligeant Î  payer la maintenance. Une garantie explicite protège vos intérêts et évite les litiges sur les corrections de bugs.`;
    } else if (vagueCheck.vague) {
      detailedIssue = `La clause de garantie existe mais reste imprécise : Que couvre-t-elle exactement (bugs bloquants, dysfonctionnements mineurs, erreurs de documentation) ? Quels sont les délais d'intervention et de correction ? Quel niveau de support (hotline, tickets, mail uniquement) ? Une clause vague affaiblit votre position : le prestataire pourrait considérer chaque demande de correction comme une évolution payante. Sans SLA (Service Level Agreement) chiffré, impossible d'exiger une réactivité minimale.`;
    }
  }
  
  // Recommandation détaillée
  let detailedRecommendation = status === 'OK'
    ? 'La clause de garanties et support est satisfaisante. Elle définit clairement la durée de garantie, le périmètre couvert (bugs, conformité) et les modalités de support. Les engagements du prestataire sont précis et mesurables.'
    : `Rédiger une clause exhaustive de garantie : (1) Durée : "Garantie de [12/24] mois Î  compter de la recette définitive sur tous les développements et paramétrages" ; (2) Périmètre : "Correction gratuite de tout bug, non-conformité au cahier des charges, ou dysfonctionnement technique signalé pendant la période de garantie" ; (3) SLA (Service Level Agreement) : "Prise en compte sous 4h ouvrées pour bugs bloquants, 48h pour bugs majeurs, correction sous 5 jours ouvrés selon gravité" ; (4) Support : "Hotline téléphonique et mail 9h-18h jours ouvrés, ticket de support avec suivi" ; (5) Exclusions : "Modifications faites par le Client ou tiers, mauvaise utilisation, environnement non conforme". Prévoir une maintenance post-garantie optionnelle avec tarifs (ex: 15-20% du coût projet/an).`;
  
  return {
    code: criterion.code,
    label: criterion.label,
    status,
    riskLevel,
    summary: status === 'OK' ? 'Garanties et support définis' : 'Garanties floues',
    quote: contextualQuote,
    issue: detailedIssue,
    recommendation: detailedRecommendation,
    foundInSections: relevantSections.map(s => s.number || '?'),
    extendedContext: {
      fullContext: extendedCtx.fullContext,
      articleNumber: extendedCtx.articleNumber,
      articleTitle: extendedCtx.articleTitle,
      lineStart: extendedCtx.lineStart,
      lineEnd: extendedCtx.lineEnd,
    },
  };
}

/**
 * RGPD et données personnelles - VERSION PROFESSIONNELLE
 */
function analyzeRGPD(
  criterion: AnalysisCriterion,
  contract: ParsedContract
): CriterionAnalysis {
  
  const keywordGroups = {
    primary: [
      /\bRGPD\b/i,
      /\bdonnées?\s+personnelles?\b/i,
      /\bDPA\b/i,
      /\bprotection\s+des\s+données\b/i,
      /\btraitement\s+des\s+données\b/i,
      /\bdata\s+processing\s+agreement\b/i,
    ],
    secondary: [
      /\bsous-traitant\b/i,
      /\bresponsable\s+de\s+traitement\b/i,
      /\bmesures?\s+de\s+sécurité\b/i,
      /\bviolation\s+de\s+données\b/i,
      /\bCNIL\b/i,
    ],
    negative: [
      /\b(?:demeurant|domicilié)\s+\d/i,
      /\bFait\s+Î /i,
      /\breprésenté(?:e)?\s+par/i,
    ],
  };
  
  const relevantResults = findRelevantSectionsWithConfidence(contract.sections, keywordGroups);
  
  if (relevantResults.length === 0) {
    return {
      code: criterion.code,
      label: criterion.label,
      status: 'MANQUANT',
      riskLevel: 'HIGH',
      summary: 'Aucune clause RGPD/DPA trouvée',
      quote: 'Aucune section pertinente identifiée avec confiance suffisante.',
      issue: 'Absence de clause RGPD expose Î  des sanctions importantes et non-conformité légale.',
      recommendation: 'Ajouter un DPA (Data Processing Agreement) conforme au RGPD avec responsabilités du sous-traitant.',
      foundInSections: [],
    };
  }

  const bestMatch = relevantResults[0];
  const section = bestMatch.section;
  const content = section.content;
  
  console.log(`✅ RGPD détecté avec confiance ${bestMatch.confidence}% : ${bestMatch.reasons.join(', ')}`);
  
  // Analyser même si confiance < 70%
  const relevantSections = [section];
  
  // Détecter éléments RGPD essentiels
  const hasDPA = /DPA|data\s+processing\s+agreement|accord\s+de\s+traitement/i.test(content);
  const hasResponsable = /responsable\s+de\s+traitement|sous-traitant/i.test(content);
  const hasMesures = /mesures?\s+(?:de\s+)?sécurité|mesures?\s+techniques?/i.test(content);
  const hasViolation = /violation|faille|notification/i.test(content);
  
  // Vérifier vague
  const vagueCheck = isVague(content);

  let status: CriteriaStatus = 'OK';
  let riskLevel: RiskLevel = 'LOW';
  let issue = 'Conforme : Clause RGPD/DPA présente avec éléments essentiels.';

  if (!hasDPA) {
    status = 'MANQUANT';
    riskLevel = 'HIGH';
    issue = 'Clause présente mais aucun DPA formel. Non-conformité RGPD probable.';
  } else if (!hasResponsable || !hasMesures) {
    status = 'A_NEGOCIER';
    riskLevel = 'HIGH';
    issue = 'DPA présent mais incomplet : manque les responsabilités (responsable/sous-traitant) ou mesures de sécurité.';
  } else if (!hasViolation) {
    status = 'A_NEGOCIER';
    riskLevel = 'MEDIUM';
    issue = 'DPA présent mais absence de clause sur la notification des violations de données.';
  } else if (vagueCheck.vague) {
    status = 'A_NEGOCIER';
    riskLevel = 'MEDIUM';
    issue = `Clause RGPD présente mais formulation vague. ${vagueCheck.reasons.join(', ')}.`;
  }

  // Extrait contextuel
  const contextualQuote = extractContextualQuote(content, relevantSections, 110);
  
  // Extraire contexte étendu pour visualisation
  const extendedCtx = extractExtendedContext(content, relevantSections, 300);
  // Analyse détaillée
  let detailedIssue = issue;
  if (status !== 'OK') {
    if (!hasDPA) {
      detailedIssue = `L'absence totale de DPA (Data Processing Agreement) ou de clause RGPD constitue une violation majeure du Règlement Européen 2016/679. Si le prestataire traite des données personnelles pour votre compte (données clients, employés, prospects), vous êtes RESPONSABLE DE TRAITEMENT et lui est SOUS-TRAITANT : un DPA est légalement OBLIGATOIRE (art. 28 RGPD). Risques : (1) Sanctions CNIL jusqu'Î  20M€ ou 4% CA mondial ; (2) Responsabilité personnelle du dirigeant ; (3) Plaintes des personnes concernées ; (4) Impossibilité de transférer des données hors UE. Non-conformité critique et immédiate.`;
    } else if (!hasResponsable || !hasMesures) {
      detailedIssue = `Le DPA existe mais est incomplet : il manque soit la qualification des rôles (responsable de traitement vs sous-traitant), soit les mesures de sécurité techniques et organisationnelles. Un DPA légal doit impérativement définir : nature des traitements, catégories de données, finalités, durée, mesures de protection (chiffrement, pseudonymisation, accès restreints), procédures en cas de violation. Sans ces éléments, le DPA est juridiquement insuffisant et n'offre aucune protection en cas de contrôle CNIL ou de fuite de données. Risque : responsabilité solidaire en cas d'incident.`;
    } else if (!hasViolation) {
      detailedIssue = `Le DPA ne prévoit pas de clause sur la notification des violations de données personnelles. Or l'article 33 RGPD impose au sous-traitant d'informer le responsable "dans les meilleurs délais" (idéalement sous 24h) après avoir eu connaissance d'une fuite. Sans cette clause, vous pourriez manquer le délai légal de 72h pour notifier la CNIL, ce qui entraînerait des sanctions automatiques. Une violation non notifiée peut coûter plusieurs millions d'euros d'amende. Cette omission est un risque juridique majeur.`;
    } else if (vagueCheck.vague) {
      detailedIssue = `La clause RGPD existe mais utilise des formulations vagues ("mesures appropriées", "protection raisonnable", "sous réserve"). Le RGPD exige des engagements PRÉCIS et MESURABLES. Des termes flous ne résisteront pas Î  un audit CNIL : vous devez pouvoir démontrer des mesures concrètes (chiffrement AES-256, authentification multi-facteurs, journalisation des accès, audits annuels, etc.). Une clause imprécise vous expose aux mêmes sanctions qu'une absence totale de DPA.`;
    }
  }
  
  // Recommandation détaillée
  let detailedRecommendation = status === 'OK'
    ? 'La clause RGPD/DPA est conforme au Règlement Européen 2016/679. Elle définit précisément les rôles, responsabilités, mesures de sécurité et obligations du sous-traitant. Le contrat respecte les exigences légales et vous protège en cas de contrôle CNIL.'
    : `URGENT : Ajouter un DPA conforme RGPD incluant OBLIGATOIREMENT : (1) Qualification : "Le Prestataire agit en qualité de sous-traitant au sens de l'art. 28 RGPD" ; (2) Objet et nature des traitements : liste exhaustive (CRM, facturation, support, etc.) ; (3) Catégories de données : identité, coordonnées, données de connexion, etc. ; (4) Mesures de sécurité : chiffrement des données au repos et en transit (TLS 1.3, AES-256), contrôle d'accès (authentification forte, principe du moindre privilège), journalisation, tests de sécurité annuels, plan de reprise d'activité ; (5) Notification des violations : sous 24h maximum ; (6) Droit d'audit : accès aux locaux et systèmes sur demande ; (7) Sous-traitance ultérieure : autorisation préalable écrite ; (8) Suppression des données : sous 30 jours après fin du contrat. Prévoir une annexe listant tous les traitements. Faire valider par votre DPO ou juriste spécialisé RGPD.`;
  
  return {
    code: criterion.code,
    label: criterion.label,
    status,
    riskLevel,
    summary: status === 'OK' ? 'Clause RGPD/DPA conforme' : 'Clause RGPD/DPA insuffisante',
    quote: contextualQuote,
    issue: detailedIssue,
    recommendation: detailedRecommendation,
    foundInSections: relevantSections.map(s => s.number || '?'),
    extendedContext: {
      fullContext: extendedCtx.fullContext,
      articleNumber: extendedCtx.articleNumber,
      articleTitle: extendedCtx.articleTitle,
      lineStart: extendedCtx.lineStart,
      lineEnd: extendedCtx.lineEnd,
    },
  };
}

/**
 * Droit applicable - VERSION PROFESSIONNELLE
 */
function analyzeApplicableLaw(
  criterion: AnalysisCriterion,
  contract: ParsedContract
): CriterionAnalysis {
  
  const keywordGroups = {
    primary: [
      /\bdroit\s+applicable\b/i,
      /\bloi\s+applicable\b/i,
      /\bjuridiction\b/i,
      /\btribunal\s+compétent\b/i,
      /\barbitrage\b/i,
    ],
    secondary: [
      /\bdroit\s+français\b/i,
      /\bloi\s+française\b/i,
      /\btribunal\s+de\s+commerce\b/i,
      /\brèglement\s+amiable\b/i,
      /\blitige\b/i,
    ],
    negative: [
      /\b(?:demeurant|domicilié)\s+\d/i,
      /\bFait\s+Î /i,
      /\breprésenté(?:e)?\s+par/i,
    ],
  };
  
  const relevantResults = findRelevantSectionsWithConfidence(contract.sections, keywordGroups);
  
  if (relevantResults.length === 0) {
    return {
      code: criterion.code,
      label: criterion.label,
      status: 'MANQUANT',
      riskLevel: 'MEDIUM',
      summary: 'Aucune clause de droit applicable trouvée',
      quote: 'Aucune section pertinente identifiée avec confiance suffisante.',
      issue: 'Absence de clause de droit applicable.',
      recommendation: 'Préciser la loi applicable et le tribunal compétent.',
      foundInSections: [],
    };
  }

  const bestMatch = relevantResults[0];
  const section = bestMatch.section;
  const content = section.content;
  
  console.log(`✅ Droit applicable détecté avec confiance ${bestMatch.confidence}% : ${bestMatch.reasons.join(', ')}`);
  
  // Analyser même si confiance < 70%
  const relevantSections = [section];
  
  // Détecter loi
  const hasLaw = /droit\s+français|loi\s+française|droit\s+[a-z]+/i.test(content);
  
  // Détecter tribunal
  const hasCourt = /tribunal|juridiction|cour/i.test(content);
  
  // Vérifier vague
  const vagueCheck = isVague(content);

  let status: CriteriaStatus = 'OK';
  let riskLevel: RiskLevel = 'LOW';
  let issue = 'Conforme : Droit applicable et juridiction clairement définis.';

  if (!hasLaw || !hasCourt) {
    status = 'A_NEGOCIER';
    riskLevel = 'MEDIUM';
    issue = 'Clause présente mais loi applicable ou tribunal compétent non précisés.';
  } else if (vagueCheck.vague) {
    status = 'A_NEGOCIER';
    riskLevel = 'MEDIUM';
    issue = `Clause présente mais formulation vague. ${vagueCheck.reasons.join(', ')}. À préciser pour éviter toute ambiguïté.`;
  }

  // Extrait contextuel
  const contextualQuote = extractContextualQuote(content, relevantSections, 90);
  
  // Extraire contexte étendu pour visualisation
  const extendedCtx = extractExtendedContext(content, relevantSections, 300);
  // Analyse détaillée
  let detailedIssue = issue;
  if (status !== 'OK') {
    if (!hasLaw || !hasCourt) {
      detailedIssue = `L'absence de clause de loi applicable ou de juridiction compétente crée une incertitude juridique majeure en cas de litige. Sans précision, les règles de conflit de lois s'appliquent par défaut (règlement Rome I pour obligations contractuelles), ce qui peut conduire Î  l'application d'un droit étranger défavorable. Sans tribunal désigné, chaque partie pourrait assigner devant "son" tribunal, générant des conflits de compétence coûteux. Risque : procédures longues (1-2 ans pour déterminer le tribunal compétent), frais d'avocats démultipliés, droit étranger inconnu. Une clause claire évite ces écueils.`;
    } else if (vagueCheck.vague) {
      detailedIssue = `La clause existe mais utilise des formulations floues ("droit commun", "juridiction compétente", "selon usage"). Ces imprécisions ouvrent la porte Î  des contestations procédurales : le prestataire pourrait argumenter que "juridiction compétente" signifie celle de son siège social. Un litige commercial peut se bloquer pendant des mois sur des questions de procédure avant même d'examiner le fond. Chaque ambiguïté est source de coûts et retards. Une rédaction précise est indispensable.`;
    }
  }
  
  // Recommandation détaillée
  let detailedRecommendation = status === 'OK'
    ? 'La clause de droit applicable et juridiction est satisfaisante. Elle désigne clairement la loi française et le tribunal compétent, permettant une résolution rapide des litiges. Cette précision offre une sécurité juridique optimale.'
    : `Ajouter une clause explicite : "Le présent contrat est soumis au droit français. En cas de litige, et Î  défaut de règlement amiable dans un délai de [30] jours suivant notification du différend par lettre recommandée avec AR, compétence exclusive est attribuée au Tribunal de Commerce de [ville du siège social du Client], même en cas de pluralité de défendeurs ou d'appel en garantie." Alternative pour litiges complexes : prévoir une clause d'arbitrage : "Tout litige sera tranché définitivement selon le Règlement d'arbitrage de la Chambre de Commerce Internationale par un arbitre unique désigné conformément audit Règlement. Le siège de l'arbitrage sera [Paris]. La langue de l'arbitrage sera le français." L'arbitrage offre confidentialité et rapidité mais coûte plus cher (20-50k€ minimum). Pour contrats <100k€, privilégier le tribunal de commerce.`;
  
  return {
    code: criterion.code,
    label: criterion.label,
    status,
    riskLevel,
    summary: status === 'OK' ? 'Droit applicable et juridiction définis' : 'Droit applicable flou',
    quote: contextualQuote,
    issue: detailedIssue,
    recommendation: detailedRecommendation,
    foundInSections: relevantSections.map(s => s.number || '?'),
    extendedContext: {
      fullContext: extendedCtx.fullContext,
      articleNumber: extendedCtx.articleNumber,
      articleTitle: extendedCtx.articleTitle,
      lineStart: extendedCtx.lineStart,
      lineEnd: extendedCtx.lineEnd,
    },
  };
}

/**
 * Analyse par défaut (fallback)
 */
function createDefaultAnalysis(
  criterion: AnalysisCriterion,
  _contract: ParsedContract // Prévu pour analyse future
): CriterionAnalysis {
  return {
    code: criterion.code,
    label: criterion.label,
    status: 'MANQUANT',
    riskLevel: 'HIGH',
    summary: 'Critère non analysé',
    quote: 'Analyse en cours de développement',
    issue: 'Ce critère nécessite une analyse manuelle.',
    recommendation: 'Consulter un juriste pour ce point spécifique.',
    foundInSections: [],
  };
}

/**
 * Extraire un extrait contextuel plus long et informatif
 * Inclut le numéro d'article et un contexte suffisant
 */
function extractContextualQuote(
  content: string, 
  sections: Array<{ number?: string; title?: string; content: string }>,
  minWords: number = 100
): string {
  if (sections.length === 0) {
    return 'Clause absente du contrat';
  }
  
  const section = sections[0];
  const articleRef = section.number ? `Article ${section.number}` : '';
  const titleRef = section.title ? ` - ${section.title}` : '';
  const header = articleRef || titleRef ? `${articleRef}${titleRef} : ` : '';
  
  // Extraire un extrait significatif (au moins minWords mots)
  const words = content.trim().split(/\s+/);
  const extractWords = Math.min(words.length, Math.max(minWords, 50));
  const extract = words.slice(0, extractWords).join(' ');
  
  // Si le contenu est tronqué, ajouter des points de suspension
  const suffix = words.length > extractWords ? '...' : '';
  
  return `${header}${extract}${suffix}`;
}

/**
 * Extraire le contexte étendu avec métadonnées de position
 * Pour affichage dans le visualiseur de document
 */
function extractExtendedContext(
  content: string,
  sections: Array<{ number?: string; title?: string; content: string; lineStart?: number; lineEnd?: number }>,
  contextWords: number = 300
): {
  shortExcerpt: string;
  fullContext: string;
  articleNumber?: string;
  articleTitle?: string;
  lineStart?: number;
  lineEnd?: number;
} {
  if (sections.length === 0) {
    return {
      shortExcerpt: 'Clause absente du contrat',
      fullContext: 'Aucune section pertinente identifiée.',
    };
  }
  
  const section = sections[0];
  const words = content.trim().split(/\s+/);
  
  // Extrait court (100 mots)
  const shortWords = Math.min(words.length, 100);
  const shortExcerpt = words.slice(0, shortWords).join(' ') + (words.length > shortWords ? '...' : '');
  
  // Contexte complet (300 mots par défaut)
  const fullWords = Math.min(words.length, contextWords);
  const fullContext = words.slice(0, fullWords).join(' ') + (words.length > fullWords ? '...' : '');
  
  return {
    shortExcerpt,
    fullContext,
    articleNumber: section.number,
    articleTitle: section.title,
    lineStart: section.lineStart,
    lineEnd: section.lineEnd,
  };
}

