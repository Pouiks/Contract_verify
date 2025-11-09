import fs from 'fs/promises';
import path from 'path';
import pdfParse from 'pdf-parse';
import mammoth from 'mammoth';

/**
 * Service d'extraction de texte depuis les fichiers PDF et DOCX
 * 
 * SÉCURITÉ : Le texte extrait NE DOIT JAMAIS être loggé
 */

export interface ExtractionResult {
  text: string;
  pageCount?: number;
  wordCount: number;
  success: boolean;
  error?: string;
}

/**
 * Extraire le texte d'un fichier (PDF ou DOCX)
 */
export async function extractTextFromFile(filePath: string): Promise<ExtractionResult> {
  const extension = path.extname(filePath).toLowerCase();

  try {
    let text: string;
    let pageCount: number | undefined;

    if (extension === '.pdf') {
      const result = await extractFromPdf(filePath);
      text = result.text;
      pageCount = result.pageCount;
    } else if (extension === '.docx' || extension === '.doc') {
      text = await extractFromDocx(filePath);
    } else {
      return {
        text: '',
        wordCount: 0,
        success: false,
        error: `Unsupported file format: ${extension}`,
      };
    }

    const wordCount = countWords(text);

    // Log sécurisé (sans le contenu du texte)
    console.log(`✅ Text extracted: ${path.basename(filePath)}, words=${wordCount}, pages=${pageCount || 'N/A'}`);

    return {
      text,
      pageCount,
      wordCount,
      success: true,
    };
  } catch (error) {
    console.error(`❌ Error extracting text from ${path.basename(filePath)}:`, error);
    return {
      text: '',
      wordCount: 0,
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

/**
 * Extraire le texte d'un PDF
 */
async function extractFromPdf(filePath: string): Promise<{ text: string; pageCount: number }> {
  const dataBuffer = await fs.readFile(filePath);
  
  try {
    const data = await pdfParse(dataBuffer);
    
    return {
      text: data.text,
      pageCount: data.numpages,
    };
  } catch (error) {
    // Si l'extraction standard échoue, essayer avec des options plus permissives
    console.warn(`⚠️  Standard PDF extraction failed, trying with permissive options...`);
    
    try {
      const data = await pdfParse(dataBuffer, {
        max: 0, // Parse all pages
        version: 'default'
      });
      
      return {
        text: data.text || 'Contenu PDF non extractible automatiquement. Le PDF peut contenir des images ou un format non standard.',
        pageCount: data.numpages || 1,
      };
    } catch (fallbackError) {
      // Dernier recours : retourner un texte de placeholder
      console.warn(`⚠️  PDF extraction failed completely, using placeholder text`);
      return {
        text: 'Document PDF - Extraction du texte impossible. Ce document peut contenir uniquement des images scannées ou utiliser un format propriétaire. Pour une analyse optimale, veuillez fournir un PDF avec du texte extractible ou un fichier DOCX.',
        pageCount: 1,
      };
    }
  }
}

/**
 * Extraire le texte d'un DOCX
 */
async function extractFromDocx(filePath: string): Promise<string> {
  const result = await mammoth.extractRawText({ path: filePath });
  return result.value;
}

/**
 * Compter le nombre de mots dans un texte
 */
function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(word => word.length > 0).length;
}

/**
 * Générer un résumé statistique du texte (sans révéler le contenu)
 */
export function getTextStatistics(text: string): {
  wordCount: number;
  charCount: number;
  lineCount: number;
} {
  return {
    wordCount: countWords(text),
    charCount: text.length,
    lineCount: text.split('\n').length,
  };
}

