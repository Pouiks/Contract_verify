/**
 * Service de parsing de contrat
 * Extrait la structure (articles, paragraphes) et les métadonnées
 */

export interface ContractSection {
  type: 'article' | 'paragraph' | 'clause' | 'annexe';
  number?: string; // Numéro d'article (ex: "7")
  title?: string; // Titre (ex: "Responsabilité")
  content: string; // Contenu textuel
  lineStart?: number;
  lineEnd?: number;
}

export interface ContractMetadata {
  parties: string[];
  date?: string;
  totalArticles: number;
  hasAnnexes: boolean;
  annexeReferences: string[];
}

export interface ParsedContract {
  sections: ContractSection[];
  metadata: ContractMetadata;
  fullText: string;
}

/**
 * Parser un contrat en sections structurées
 */
export function parseContract(contractText: string): ParsedContract {
  const sections: ContractSection[] = [];
  const annexeReferences = new Set<string>();
  const parties: string[] = [];
  let date: string | undefined;

  // Normaliser le texte
  const lines = contractText.split('\n').map(l => l.trim()).filter(l => l.length > 0);
  
  // Détecter les parties (ENTRE, ET)
  for (const line of lines) {
    if (/^(ENTRE|ET)\s*:/i.test(line)) {
      const nextLine = lines[lines.indexOf(line) + 1];
      if (nextLine) {
        parties.push(nextLine);
      }
    }
  }

  // Détecter la date
  const dateMatch = contractText.match(/\b(\d{1,2}\s+(?:janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre|january|february|march|april|may|june|july|august|september|october|november|december)\s+\d{4})\b/i);
  if (dateMatch) {
    date = dateMatch[1];
  }

  // Parser les articles avec plusieurs formats possibles
  // Formats supportés :
  // - "ARTICLE 1 - Titre"
  // - "Article 1 : Titre"
  // - "Article 1. Titre"
  // - "1. Titre"
  // - "1 - Titre"
  // - "Article I – Titre" (chiffres romains)
  const articlePatterns = [
    // Format classique : "ARTICLE 1 - Titre" ou "Article 1 – Titre"
    /^(?:ARTICLE|Art\.?|Article)\s+(\d+|[IVXLCDM]+)\s*[–:-]\s*(.+)$/i,
    // Format avec point : "Article 1. Titre"
    /^(?:ARTICLE|Art\.?|Article)\s+(\d+|[IVXLCDM]+)\.\s+(.+)$/i,
    // Format numérique simple : "1. Titre" (au début de ligne, au moins 3 mots après)
    /^(\d+)\.\s+([A-ZÀÂÄÇÉÈÊËÎÏÔÙÛÜ][A-Za-zàâäçéèêëîïôùûüÀÂÄÇÉÈÊËÎÏÔÙÛÜ\s]{10,})$/,
    // Format avec tiret : "1 - Titre" ou "1 – Titre"
    /^(\d+)\s*[–-]\s+([A-ZÀÂÄÇÉÈÊËÎÏÔÙÛÜ][A-Za-zàâäçéèêëîïôùûüÀÂÄÇÉÈÊËÎÏÔÙÛÜ\s]{10,})$/,
  ];
  
  let currentSection: ContractSection | null = null;
  let lineNumber = 0;

  for (const line of lines) {
    lineNumber++;
    
    let articleMatch: RegExpMatchArray | null = null;
    
    // Tester chaque pattern jusqu'à trouver une correspondance
    for (const pattern of articlePatterns) {
      articleMatch = line.match(pattern);
      if (articleMatch) break;
    }
    
    if (articleMatch) {
      // Sauvegarder la section précédente
      if (currentSection && currentSection.content.trim()) {
        sections.push(currentSection);
      }
      
      // Nouvelle section article
      currentSection = {
        type: 'article',
        number: articleMatch[1],
        title: articleMatch[2].trim(),
        content: '',
        lineStart: lineNumber,
      };
    } else if (currentSection) {
      // Ajouter le contenu à la section courante
      currentSection.content += line + '\n';
      
      // Détecter les références aux annexes
      if (/annexe|appendix/i.test(line)) {
        const annexeMatch = line.match(/annexe\s+([A-Z0-9]+|[IVX]+)/i);
        if (annexeMatch) {
          annexeReferences.add(annexeMatch[1]);
        } else {
          annexeReferences.add('NON_SPECIFIEE');
        }
      }
    } else {
      // Contenu avant le premier article (préambule, etc.)
      if (line.length > 20) {
        sections.push({
          type: 'paragraph',
          content: line,
          lineStart: lineNumber,
          lineEnd: lineNumber,
        });
      }
    }
  }

  // Ajouter la dernière section
  if (currentSection && currentSection.content.trim()) {
    currentSection.lineEnd = lineNumber;
    sections.push(currentSection);
  }

  // Si peu ou pas d'articles détectés, essayer de détecter des sections thématiques
  const articleCount = sections.filter(s => s.type === 'article').length;
  if (articleCount < 3) {
    console.log(`⚠️  Seulement ${articleCount} articles détectés, tentative de détection de sections thématiques...`);
    
    // Détecter les sections thématiques (titres en majuscules ou mots-clés juridiques)
    const thematicSections = detectThematicSections(contractText);
    console.log(`✓ ${thematicSections.length} sections thématiques détectées`);
    
    // Fusionner avec les sections existantes
    sections.push(...thematicSections);
  }

  const finalArticleCount = sections.filter(s => s.type === 'article').length;
  console.log(`📊 Parsing terminé: ${finalArticleCount} articles, ${sections.length} sections totales`);

  return {
    sections,
    metadata: {
      parties,
      date,
      totalArticles: finalArticleCount,
      hasAnnexes: annexeReferences.size > 0,
      annexeReferences: Array.from(annexeReferences),
    },
    fullText: contractText,
  };
}

/**
 * Détecter des sections thématiques basées sur des mots-clés juridiques
 * Utilisé quand le contrat n'a pas de structure d'articles claire
 */
function detectThematicSections(contractText: string): ContractSection[] {
  const sections: ContractSection[] = [];
  const lines = contractText.split('\n');
  
  // Mots-clés pour identifier des sections importantes
  const thematicKeywords = [
    { keywords: ['propriété intellectuelle', 'droits d\'auteur', 'cession de droits'], title: 'Propriété intellectuelle' },
    { keywords: ['responsabilité', 'limitation de responsabilité', 'indemnisation'], title: 'Responsabilité' },
    { keywords: ['confidentialité', 'secret', 'nda', 'non-divulgation'], title: 'Confidentialité' },
    { keywords: ['tarif', 'prix', 'facturation', 'paiement', 'coût'], title: 'Tarification' },
    { keywords: ['durée', 'résiliation', 'renouvellement', 'terme'], title: 'Durée et résiliation' },
    { keywords: ['garantie', 'sla', 'niveau de service', 'support'], title: 'Garanties et support' },
    { keywords: ['rgpd', 'données personnelles', 'dpa', 'protection des données'], title: 'RGPD / Données personnelles' },
    { keywords: ['droit applicable', 'juridiction', 'compétence', 'litige'], title: 'Droit applicable' },
  ];
  
  let lineNumber = 0;
  for (const line of lines) {
    lineNumber++;
    const lineLower = line.toLowerCase();
    
    // Chercher des correspondances avec les mots-clés
    for (const { keywords, title } of thematicKeywords) {
      for (const keyword of keywords) {
        if (lineLower.includes(keyword)) {
          // Extraire un contexte de ~200 mots autour de cette ligne
          const contextStart = Math.max(0, lineNumber - 10);
          const contextEnd = Math.min(lines.length, lineNumber + 50);
          const contextLines = lines.slice(contextStart, contextEnd);
          const content = contextLines.join('\n');
          
          // Éviter les doublons
          if (!sections.some(s => s.title === title)) {
            sections.push({
              type: 'article',
              title,
              content,
              lineStart: contextStart + 1,
              lineEnd: contextEnd + 1,
            });
          }
          break;
        }
      }
    }
  }
  
  return sections;
}

/**
 * Extraire les montants du texte
 */
export function extractAmounts(text: string): { amount: number; currency: string; context: string }[] {
  const amounts: { amount: number; currency: string; context: string }[] = [];
  
  // Patterns pour montants
  const patterns = [
    /(\d+(?:\s?\d{3})*(?:[,.]?\d{2})?)\s*€/g,
    /(\d+(?:\s?\d{3})*(?:[,.]?\d{2})?)\s*euros?/gi,
    /(\d+(?:\s?\d{3})*(?:[,.]?\d{2})?)\s*EUR/g,
  ];

  for (const pattern of patterns) {
    let match;
    while ((match = pattern.exec(text)) !== null) {
      const amountStr = match[1].replace(/\s/g, '').replace(',', '.');
      const amount = parseFloat(amountStr);
      
      if (!isNaN(amount)) {
        // Contexte (30 caractères avant et après)
        const start = Math.max(0, match.index - 30);
        const end = Math.min(text.length, match.index + match[0].length + 30);
        const context = text.substring(start, end);
        
        amounts.push({ amount, currency: 'EUR', context });
      }
    }
  }

  return amounts;
}

/**
 * Extraire les durées du texte
 */
export function extractDurations(text: string): { value: number; unit: string; context: string }[] {
  const durations: { value: number; unit: string; context: string }[] = [];
  
  const patterns = [
    { regex: /(\d+)\s*an(?:s|née(?:s)?)?/gi, unit: 'years' },
    { regex: /(\d+)\s*mois/gi, unit: 'months' },
    { regex: /(\d+)\s*jour(?:s)?/gi, unit: 'days' },
    { regex: /(\d+)\s*semaine(?:s)?/gi, unit: 'weeks' },
  ];

  for (const { regex, unit } of patterns) {
    let match;
    while ((match = regex.exec(text)) !== null) {
      const value = parseInt(match[1], 10);
      
      if (!isNaN(value)) {
        const start = Math.max(0, match.index - 30);
        const end = Math.min(text.length, match.index + match[0].length + 30);
        const context = text.substring(start, end);
        
        durations.push({ value, unit, context });
      }
    }
  }

  return durations;
}

/**
 * Vérifier si un texte est vague
 */
export function isVague(text: string): { vague: boolean; reasons: string[] } {
  const vaguePatterns = [
    { pattern: /de\s+manière\s+(?:générale|appropriée|raisonnable)/i, reason: 'Formulation vague' },
    { pattern: /selon\s+(?:les\s+)?modalités/i, reason: 'Modalités non précisées' },
    { pattern: /approprié(?:e)?(?:s)?/i, reason: 'Terme "approprié" trop vague' },
    { pattern: /raisonnablement/i, reason: 'Terme "raisonnablement" trop vague' },
    { pattern: /dans\s+la\s+mesure\s+du\s+possible/i, reason: 'Engagement conditionnel vague' },
    { pattern: /si\s+nécessaire/i, reason: 'Condition non définie' },
  ];

  const reasons: string[] = [];
  
  for (const { pattern, reason } of vaguePatterns) {
    if (pattern.test(text)) {
      reasons.push(reason);
    }
  }

  return { vague: reasons.length > 0, reasons };
}

