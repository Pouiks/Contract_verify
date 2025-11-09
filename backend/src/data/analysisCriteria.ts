/**
 * Définition des critères d'analyse contractuelle
 * 
 * Version optimisée avec 7 critères essentiels pour des analyses rapides avec IA.
 * Ces critères couvrent les risques juridiques majeurs.
 */

export interface AnalysisCriterion {
  code: string;
  label: string;
  description: string;
  category: string;
}

// 8 critères essentiels pour analyse rapide (2-5 minutes avec mistral:7b)
export const ANALYSIS_CRITERIA: AnalysisCriterion[] = [
  // 1. Propriété intellectuelle (CRITIQUE)
  {
    code: 'IP_PROPRIETE',
    label: 'Propriété intellectuelle',
    description: 'Vérifier la propriété du code source, des livrables et le transfert des droits au client',
    category: 'Propriété intellectuelle',
  },

  // 2. Responsabilité (CRITIQUE)
  {
    code: 'RESP_LIMITATION',
    label: 'Limitation de responsabilité',
    description: 'Analyser les plafonds de responsabilité et exclusions en cas de dommages',
    category: 'Responsabilité',
  },

  // 3. Confidentialité (IMPORTANT)
  {
    code: 'CONF_NDA',
    label: 'Confidentialité et NDA',
    description: 'Clauses de confidentialité, non-divulgation et protection des données sensibles',
    category: 'Confidentialité',
  },

  // 4. Conditions financières (IMPORTANT)
  {
    code: 'FIN_TARIFICATION',
    label: 'Tarification et paiements',
    description: 'Modalités de paiement, échéances, pénalités de retard et conditions financières',
    category: 'Conditions financières',
  },

  // 5. Durée et résiliation (IMPORTANT)
  {
    code: 'DUREE_RESILIATION',
    label: 'Durée et résiliation',
    description: 'Durée d\'engagement, préavis, conditions et conséquences de la résiliation',
    category: 'Durée et résiliation',
  },

  // 6. Garanties (IMPORTANT)
  {
    code: 'RESP_GARANTIE',
    label: 'Garanties et support',
    description: 'Durée des garanties, correction des bugs, maintenance et niveau de support',
    category: 'Garanties',
  },

  // 7. Données personnelles / RGPD (CRITIQUE)
  {
    code: 'RGPD_DPA',
    label: 'Données personnelles / RGPD',
    description: 'Conformité RGPD, DPA (Data Processing Agreement), traitement des données personnelles',
    category: 'Protection des données',
  },

  // 8. Droit applicable (STANDARD)
  {
    code: 'DROIT_APPLICABLE',
    label: 'Droit applicable et juridiction',
    description: 'Loi applicable, tribunal compétent et modalités de règlement des litiges',
    category: 'Droit applicable',
  },
];

/**
 * Obtenir tous les critères d'analyse
 */
export function getAllCriteria(): AnalysisCriterion[] {
  return ANALYSIS_CRITERIA;
}

/**
 * Obtenir un critère par son code
 */
export function getCriterionByCode(code: string): AnalysisCriterion | undefined {
  return ANALYSIS_CRITERIA.find(c => c.code === code);
}

/**
 * Obtenir les critères par catégorie
 */
export function getCriteriaByCategory(category: string): AnalysisCriterion[] {
  return ANALYSIS_CRITERIA.filter(c => c.category === category);
}
